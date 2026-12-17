// Network-backed test for injecting into a Mach-O whose header has no room
// for the NODE_SEA load command. Run after `npm run build`.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { fossilize } from "../dist/index.js";

// This release's darwin-x64 binary leaves 128 bytes after its Mach-O header
// and NODE_SEA needs 152, so postject grows __TEXT and moves every section.
const NODE_VERSION = "24.24.0";
const PLATFORM = "darwin-x64";
const FIXED_LOG = "> fixed Mach-O sections moved by injection";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const asset = path.join(testDir, "asset.txt");

let workDir;

before(async () => {
  workDir = await mkdtemp(path.join(tmpdir(), "fossilize-macho-test-"));
});

after(async () => {
  await rm(workDir, { recursive: true, force: true });
});

test("builds a launchable darwin-x64 binary when injection grows the header", async (t) => {
  const log = t.mock.method(console, "log", () => {});
  const outDir = path.join(workDir, "out");
  // fossilize checks the binary's thread-locals and static initializers
  // after injection and rejects when dyld couldn't launch it.
  await fossilize(
    {
      nodeVersion: NODE_VERSION,
      platforms: [PLATFORM],
      outDir,
      cacheDir: path.join(workDir, "cache"),
      assets: [`${asset}=asset.txt`],
      noBundle: true,
      noCodeCache: true,
      sign: false,
      holePunch: false,
      concurrencyLimit: 1,
    },
    path.join(testDir, "sample.cjs")
  );
  const logged = log.mock.calls.map((call) => call.arguments.join(" "));
  assert.ok(logged.includes(FIXED_LOG), logged.join("\n"));

  if (`${process.platform}-${process.arch}` !== PLATFORM) {
    return;
  }
  const { stdout } = await promisify(execFile)(
    path.join(outDir, `sample-${PLATFORM}`),
    { encoding: "utf8" }
  );
  assert.equal(stdout, `${await readFile(asset, "utf8")}\n`);
});
