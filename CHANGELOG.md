# Changelog
## 0.13.1

### Bug Fixes 🐛

- Fix darwin binaries' layout when injection grows Mach-O header by @BYK in [#44](https://github.com/BYK/fossilize/pull/44)

## 0.13.0

### New Features ✨

- Resolve lts/latest to a release every platform has a build for by @BYK in [#42](https://github.com/BYK/fossilize/pull/42)

## 0.12.0

### New Features ✨

- Fall back to Node.js unofficial builds for platforms like linuxarm64-musl by @BYK in [#40](https://github.com/BYK/fossilize/pull/40)

## 0.11.0

### New Features ✨

- (assets) Embed directories with key prefixes and every Vite manifest output by @devin-ai-integration in [#37](https://github.com/BYK/fossilize/pull/37)

### Internal Changes 🔧

- (publish) Honour the publish issue's target checklist by @devin-ai-integration in [#35](https://github.com/BYK/fossilize/pull/35)

## 0.10.1

### Bug Fixes 🐛

- Select NODE_OPTIONS constant by NUL-termination (fixes win-x64 / node 24) by @BYK in [#33](https://github.com/BYK/fossilize/pull/33)

## 0.10.0

### New Features ✨

- --ignore-node-options to keep the embedded V8 code cache valid by @BYK in [#31](https://github.com/BYK/fossilize/pull/31)

## 0.9.2

### Bug Fixes 🐛

- Generate SEA code cache with the final signed binary (#28) by @BYK in [#29](https://github.com/BYK/fossilize/pull/29)

## 0.9.1

### Bug Fixes 🐛

- Ad-hoc sign darwin binaries when sign=false by @BYK in [#26](https://github.com/BYK/fossilize/pull/26)

## 0.9.0

### New Features ✨

- Add programmatic API export by @BYK in [#24](https://github.com/BYK/fossilize/pull/24)

## 0.8.1

### Bug Fixes 🐛

- Fix cross-compilation crash: `strip` failure on foreign architectures (e.g., ARM64 binary on x86_64 host) now correctly falls through as non-fatal instead of calling `process.exit()`

## 0.8.0

### New Features ✨

- Add `--hole-punch` flag to zero unused ICU data before signing, reducing compressed binary size by ~24%. Uses [binpunch](https://github.com/BYK/binpunch) internally. Opt-in via `--hole-punch` or `FOSSILIZE_HOLE_PUNCH=y` — drops non-English i18n data, so only enable for English-only CLIs.

## 0.7.0

### New Features ✨

- Strip debug symbols from Node binaries before SEA injection by @BYK in [#16](https://github.com/BYK/fossilize/pull/16)

### Bug Fixes 🐛

- Use client-id instead of deprecated app-id for GitHub App token by @BYK in [#15](https://github.com/BYK/fossilize/pull/15)

## 0.6.0

### New Features ✨

- Enable V8 code cache for host-platform binaries by @BYK in [#8](https://github.com/BYK/fossilize/pull/8)
- Implemenent --asset flag handling by @BYK in [#3](https://github.com/BYK/fossilize/pull/3)

### Bug Fixes 🐛

- Correct workflow name in .craft.yml artifact provider by @BYK in [#13](https://github.com/BYK/fossilize/pull/13)

### Internal Changes 🔧

- Add Craft-based release pipeline by @BYK in [#10](https://github.com/BYK/fossilize/pull/10)

### Other

- 0.6.0 by @BYK in [#9](https://github.com/BYK/fossilize/pull/9)

