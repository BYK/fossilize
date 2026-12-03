# Fossilize

![NPM Version][1] ![Build Status][2]

Create self-contained binaries for all platforms supported by Node.js using [Node SEA][3].

## Usage

### With `npx`

In the root of your Node.js project

```shell
npx fossilize
```

or just give it your entrypoint file

```shell
npx fossilize main.js
```

### As a dev dependency

It is also possible to use fossilize as a dev dependency. Add it to your project first:

```shell
npm add --save-dev fossilize
```

and then add a `compile` script to your project referencing fossilize:

```json
{
   "scripts": {
      "compile": "fossilize -a some.html -n lts"
   }
}
```

### Programmatic API

You can also use fossilize as a library in your build scripts:

```ts
import { fossilize } from "fossilize";

await fossilize(
  {
    nodeVersion: "lts",
    platforms: ["darwin-arm64", "linux-x64", "win-x64"],
    outDir: "./dist-bin",
    cacheDir: ".node-cache",
    noBundle: false,
    sign: false,
    holePunch: false,
    concurrencyLimit: 3,
  },
  "./src/main.ts",
);
```

### Supported Environment Variables

- `FOSSILIZE_SIGN`
- `FOSSILIZE_NODE_VERSION`
- `FOSSILIZE_CACHE_DIR`
- `FOSSILIZE_PLATFORMS` (comma separated)
- `FOSSILIZE_CONCURRENCY_LIMIT`

### Platforms

Pass target platforms with `-p` (or `FOSSILIZE_PLATFORMS`) using the names from
the Node.js release archives, such as `darwin-arm64`, `linux-x64`,
`linux-arm64`, `linux-x64-musl` or `win-x64`. The default is the host's
`<os>-<arch>`, which never picks a `-musl` build, so pass those explicitly.

Fossilize downloads each platform's Node.js build from [nodejs.org][9]. When
nodejs.org has no build for a platform, it falls back to the Node.js
[unofficial builds][10], which is where `linux-arm64-musl` comes from. Every
download is checked against that release's `SHASUMS256.txt`. The unofficial
builds publish each release later than nodejs.org and skip some, so `lts`,
`latest`, or a partial version such as `24` resolves to the newest matching
release that one of the two sources has for every platform. With an exact
version, the build fails with the URLs it tried when neither source has the
platform.

The musl binaries need `libstdc++` and `libatomic` at runtime. On Alpine:
`apk add libstdc++ libatomic`.

## What is it?

Fossilize is a tool to create Node SEAs (Single Executable Applications)
for different platforms. It bundles your Node.js application and its dependencies
into a single CJS file using `esbuild`. Then creates a self-contained binary from
that using the [Node SEA][3] feature.

It also supports embedding assets either file by file, from a directory, or
through a Vite manifest.

### Embedding assets

Assets are read back at runtime with [`sea.getRawAsset(key)`][8].

```shell
# a single file, key is the path as given: getRawAsset("asset.txt")
fossilize -a asset.txt main.js

# a file under a different key: getRawAsset("data/hello.txt")
fossilize -a build/hello.txt=data/hello.txt main.js

# a whole directory, recursively: getRawAsset("dist/ui/index.html"),
# getRawAsset("dist/ui/assets/index-abc123.js"), ...
fossilize -a dist/ui main.js

# the same tree under a shorter key prefix: getRawAsset("ui/index.html")
fossilize -a dist/ui=ui main.js

# ... or at the root of the asset namespace: getRawAsset("index.html")
fossilize -a dist/ui= main.js

# everything a Vite build produced (build.manifest: true in vite.config):
# each chunk, the CSS and static assets it references, index.html, and the
# manifest itself as getRawAsset("manifest.json")
fossilize -m dist/.vite/manifest.json main.js
```

Directory keys always use `/` as the separator, regardless of the host OS.
Files from Vite's `public/` directory are not listed in the manifest — embed
them with `-a dist/favicon.svg=favicon.svg` or by passing the whole `dist`
directory with `-a dist=`. Later `-a` specs win when keys collide.

## Why?

Long version: [https://byk.im/posts/fossilize/](https://byk.im/posts/fossilize/)

### Why would I want a single-executable Node.js application?

If you are building a CLI application using Node.js, it becomes a challenge to
distribute it. You may rely on `npx` which requires Node.js but you'd also need
to make sure your app works with many Node.js versions. Your tool being written
in JS does not necessarily mean it is for Node.js users but it would require
Node.js on their system. With Node SEA, you just give them a self-contained
binary without any other system requirements (except for `libc`) and you are
done.

Alternatively, you might be developing a server application that you want to
distribute and deploy using Docker. Now you need to maintain a Docker image
build pipeline, optimize the image building process based on dependencies,
learn how to minimize image size by deleting package manager caches etc.
On the other hand, if you distribute your application as a Node SEA, then
all you need to do is copy a single binary into a base Linux distro image
that has `libc` (or `musl` with the `*-musl` platforms) and you are good to go.

### Why do I need `fossilize`?

If you go check the documentation for Node SEA, not only you'd see that it is
marked as "under active development", you'd also realize that there are these
manual and hand-wavy steps that you need to follow to build a Node SEA binary.
Just the macOS signing part is a big discovery journey itself whereas if you
are using [Deno][5] for instance, it is just [`deno compile`][6].

_Yes, we can improve the docs and we probably should but an automated tool is still better._

### Why is `fossilize` itself not a Node SEA?

Oh the irony! I actually tried but there are two main blockers right now:

1. I want to include a bundler and both `esbuild` and `rollup` have native
   components. They do support and have WASM so this is still possible but
   I just didn't have that time to work on this yet.
2. [postject][7], the library we use to inject your app into the Node.js binary
   gets confused if you try to inject itself (or some code contains itself).
   This is most probably solvable with a pull request but that requires time
   like the item above, which I've yet to spend.

## Notes

Currently, it supports signing macOS binaries which is required for them to run
on any system. It uses [`rcodesign`][4] for this through the following env variables:

- `APPLE_TEAM_ID`
- `APPLE_CERT_PATH`
- `APPLE_CERT_PASSWORD`
- `APPLE_API_KEY_PATH`

Further documentation will be added about how to obtain and use these.

[1]: https://img.shields.io/npm/v/fossilize
[2]: https://github.com/BYK/fossilize/actions/workflows/build.yml/badge.svg?branch=main
[3]: https://nodejs.org/api/single-executable-applications.html#single-executable-applications
[4]: https://github.com/indygreg/apple-platform-rs/releases
[5]: https://deno.com/
[6]: https://docs.deno.com/runtime/reference/cli/compile/
[7]: https://www.npmjs.com/package/postject
[8]: https://nodejs.org/api/single-executable-applications.html#seagetrawassetkey
[9]: https://nodejs.org/dist/
[10]: https://unofficial-builds.nodejs.org/download/release/
