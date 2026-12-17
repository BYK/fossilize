/**
 * Mach-O fixes and checks around postject's SEA injection.
 *
 * When the NODE_SEA load command doesn't fit after the Mach-O header (Node
 * v24.24.0's darwin-x64 binary leaves 128 bytes, the command needs 152), LIEF
 * grows __TEXT by a page and moves every section after it. It updates most
 * addresses, but leaves three pointing at the old layout:
 *
 * - S_THREAD_LOCAL_ZEROFILL sections (__thread_bss) keep their old address,
 *   so they sit before __thread_data and dyld aborts with "unsupported
 *   thread-local, larger than 4GB".
 * - __init_offsets keeps the old image offsets of the static initializers,
 *   so dyld calls into the wrong code and crashes.
 * - __unwind_info keeps the old function offsets, so unwinding breaks.
 *
 * `fixShiftedSections` moves each by the distance its section moved, and
 * `assertLayout` refuses to ship a binary dyld can't launch.
 */

const MH_MAGIC_64 = 0xfeedfacf;
const LC_SEGMENT_64 = 0x19;
const LC_FUNCTION_STARTS = 0x26;
const S_THREAD_LOCAL_REGULAR = 0x11;
const S_THREAD_LOCAL_ZEROFILL = 0x12;
const S_INIT_FUNC_OFFSETS = 0x16;
const UNWIND_SECOND_LEVEL_REGULAR = 2;

type Section = {
  name: string;
  /** File offset of the section header's `addr` field. */
  addrOffset: number;
  addr: bigint;
  size: bigint;
  fileOffset: number;
  segmentAddr: bigint;
  type: number;
};

type Image = {
  view: DataView;
  /** Address of __TEXT, which image offsets are relative to. */
  base: bigint;
  sections: Map<string, Section>;
  /** Image offsets of every function, from LC_FUNCTION_STARTS. */
  functionStarts: Set<number>;
};

/** Read a NUL-padded 16-byte Mach-O name. */
function readName(bytes: Uint8Array, offset: number): string {
  const raw = bytes.subarray(offset, offset + 16);
  const end = raw.indexOf(0);
  return Buffer.from(raw.subarray(0, end === -1 ? 16 : end)).toString(
    "latin1"
  );
}

/** Decode LC_FUNCTION_STARTS: ULEB128 deltas, ending at a zero delta. */
function readFunctionStarts(
  bytes: Uint8Array,
  start: number,
  size: number
): Set<number> {
  const starts = new Set<number>();
  let offset = 0;
  let delta = 0;
  let shift = 0;
  for (const byte of bytes.subarray(start, start + size)) {
    delta += (byte & 0x7f) * 2 ** shift;
    shift += 7;
    if (byte & 0x80) {
      continue;
    }
    if (delta === 0) {
      break;
    }
    offset += delta;
    starts.add(offset);
    delta = 0;
    shift = 0;
  }
  return starts;
}

/** The sections of a thin 64-bit little-endian Mach-O, or null for anything else. */
function readImage(bytes: Uint8Array): Image | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 32 || view.getUint32(0, true) !== MH_MAGIC_64) {
    return null;
  }
  const image: Image = {
    view,
    base: 0n,
    sections: new Map(),
    functionStarts: new Set(),
  };
  let cmdOffset = 32;
  for (let i = 0; i < view.getUint32(16, true); i++) {
    const cmd = view.getUint32(cmdOffset, true);
    if (cmd === LC_SEGMENT_64) {
      const segmentName = readName(bytes, cmdOffset + 8);
      const segmentAddr = view.getBigUint64(cmdOffset + 24, true);
      if (segmentName === "__TEXT") {
        image.base = segmentAddr;
      }
      for (let s = 0; s < view.getUint32(cmdOffset + 64, true); s++) {
        const offset = cmdOffset + 72 + s * 80;
        const name = `${segmentName},${readName(bytes, offset)}`;
        image.sections.set(name, {
          name,
          addrOffset: offset + 32,
          addr: view.getBigUint64(offset + 32, true),
          size: view.getBigUint64(offset + 40, true),
          fileOffset: view.getUint32(offset + 48, true),
          segmentAddr,
          // The low byte of flags is the section type.
          type: view.getUint32(offset + 64, true) & 0xff,
        });
      }
    } else if (cmd === LC_FUNCTION_STARTS) {
      image.functionStarts = readFunctionStarts(
        bytes,
        view.getUint32(cmdOffset + 8, true),
        view.getUint32(cmdOffset + 12, true)
      );
    }
    cmdOffset += view.getUint32(cmdOffset + 4, true);
  }
  return image;
}

/**
 * Fix, in place, the addresses postject left stale in `after` when it grew
 * the header of `before`. Returns whether anything moved. Does nothing when
 * the header had room, or for anything but a thin 64-bit Mach-O.
 */
export function fixShiftedSections(
  before: Uint8Array,
  after: Uint8Array
): boolean {
  const original = readImage(before);
  const image = readImage(after);
  if (!original || !image) {
    return false;
  }
  const { view } = image;

  const moves: { start: bigint; end: bigint; delta: bigint }[] = [];
  for (const [name, section] of image.sections) {
    const old = original.sections.get(name);
    if (old && section.addr !== old.addr) {
      moves.push({
        start: old.addr,
        end: old.addr + old.size,
        delta: section.addr - old.addr,
      });
    }
  }
  if (moves.length === 0) {
    return false;
  }

  // New image offset of an old one. An offset at the very end of a section,
  // such as the last __unwind_info index entry, moves with that section.
  const shift = (offset: number): number => {
    const addr = original.base + BigInt(offset);
    const move =
      moves.find((m) => addr >= m.start && addr < m.end) ??
      moves.find((m) => addr === m.end);
    return move ? offset + Number(move.delta) : offset;
  };
  const shiftAt = (offset: number) =>
    view.setUint32(offset, shift(view.getUint32(offset, true)), true);

  for (const [name, section] of image.sections) {
    const old = original.sections.get(name);
    if (old && section.type === S_THREAD_LOCAL_ZEROFILL) {
      view.setBigUint64(
        section.addrOffset,
        old.addr + (section.segmentAddr - old.segmentAddr),
        true
      );
    }
    if (section.type === S_INIT_FUNC_OFFSETS) {
      for (let offset = 0; offset < Number(section.size); offset += 4) {
        shiftAt(section.fileOffset + offset);
      }
    }
  }

  const unwind = image.sections.get("__TEXT,__unwind_info");
  if (unwind) {
    const base = unwind.fileOffset;
    const header = (field: number) => view.getUint32(base + field * 4, true);
    const personalities = header(3);
    const personalityCount = header(4);
    const indexStart = header(5);
    const indexCount = header(6);
    for (let i = 0; i < personalityCount; i++) {
      shiftAt(base + personalities + i * 4);
    }
    for (let i = 0; i < indexCount; i++) {
      const entry = base + indexStart + i * 12;
      shiftAt(entry);
      const page = view.getUint32(entry + 4, true);
      // Regular pages hold image offsets. Compressed pages hold offsets from
      // their index entry, which already moved.
      if (
        page !== 0 &&
        view.getUint32(base + page, true) === UNWIND_SECOND_LEVEL_REGULAR
      ) {
        const entries = base + page + view.getUint16(base + page + 4, true);
        for (let e = 0; e < view.getUint16(base + page + 6, true); e++) {
          shiftAt(entries + e * 8);
        }
      }
    }
    if (indexCount > 0) {
      // LSDA entries are (function offset, LSDA offset) pairs, both image
      // offsets, between the first and last index entries' LSDA pointers.
      const lsdaStart = view.getUint32(base + indexStart + 8, true);
      const lsdaEnd = view.getUint32(
        base + indexStart + (indexCount - 1) * 12 + 8,
        true
      );
      for (let offset = lsdaStart; offset < lsdaEnd; offset += 4) {
        shiftAt(base + offset);
      }
    }
  }
  return true;
}

const hex = (value: bigint | number): string => `0x${value.toString(16)}`;

/**
 * Throw when a Mach-O binary has a layout dyld can't launch:
 *
 * - Thread-locals out of order. dyld builds each thread's copy from one
 *   template that runs from the start of the initialized section
 *   (S_THREAD_LOCAL_REGULAR) to the end of the zero-filled one
 *   (S_THREAD_LOCAL_ZEROFILL), and aborts when the latter starts first.
 * - Static initializers that aren't function starts. dyld calls every image
 *   offset in __init_offsets at launch; a stale one crashes in dyld.
 */
export function assertLayout(bytes: Uint8Array): void {
  const image = readImage(bytes);
  if (!image) {
    throw new Error("Not a thin 64-bit little-endian Mach-O binary");
  }
  const sections = [...image.sections.values()];
  const initialized = sections.filter((s) => s.type === S_THREAD_LOCAL_REGULAR);
  const zerofill = sections.filter((s) => s.type === S_THREAD_LOCAL_ZEROFILL);
  for (const data of initialized) {
    const dataEnd = data.addr + data.size;
    for (const bss of zerofill) {
      if (bss.addr < dataEnd) {
        throw new Error(
          `${bss.name} starts at ${hex(bss.addr)}, before ${data.name} ends at ${hex(dataEnd)}; dyld will refuse to launch this binary`
        );
      }
    }
  }
  for (const section of sections) {
    if (section.type !== S_INIT_FUNC_OFFSETS) {
      continue;
    }
    for (let i = 0; i < Number(section.size); i += 4) {
      const target = image.view.getUint32(section.fileOffset + i, true);
      if (!image.functionStarts.has(target)) {
        throw new Error(
          `${section.name} entry ${i / 4} points at ${hex(target)}, which is not the start of a function; dyld will crash running it`
        );
      }
    }
  }
}
