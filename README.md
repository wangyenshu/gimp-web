# GIMP 3.2.8 for WebAssembly

An unofficial port of GIMP, GTK 3 and everything below them to WebAssembly. The
real GTK interface runs in a browser tab, with 95 of GIMP's plug-ins and its stock
settings and artwork. The result is a static site (about 39 MB, 23 MB with gzip) that
needs no server code and no special HTTP headers.

## Build

Linux, x86-64, about 5 GB of disk.

```sh
mkdir work && cp -r <this directory> work/port
work/port/build.sh          # fetches sources and tools, builds, writes work/dist
python3 -m http.server -d work/dist
```

Needs the Debian/Ubuntu packages in `packages.txt`, npm, and Meson 1.6.1 or newer
(Ubuntu 24.04 has an older one: `pip install meson`):

    xargs sudo apt-get install < packages.txt

The path of the build directory ends up in `gimp.wasm` and `files.wasm`. If you publish
a local build, use a directory without your name in it, such as `/tmp/work`.

After a change:

| Changed | Run |
|---|---|
| one library | `./rb.sh gtk-3.24.52 && LOPT=-O2 ./gb.sh && ./dist.sh` |
| GIMP | `LOPT=-O2 ./gb.sh && ./dist.sh` (without `LOPT`: faster link, function names in traces) |
| `rootfs/`, fonts, data | `./stage.sh && ./dist.sh` |
| `web/` | `./dist.sh` |
| the set of plug-ins | also `tests/snapshot-profile.mjs`, which records the plug-in registry that ships in `rootfs/` |

## Deploy to GitHub Pages

Put this directory at the top of a repository. `.github/workflows/deploy.yml` runs
on every push to `main` or `master`, or by hand from the Actions tab. It builds the
site, starts it once in Chrome, and replaces the contents of the `gh-pages` branch
with it; the branch is created if there is none. A change that only touches `web/`
reuses the compiled program.

After the first run, choose the branch once under Settings > Pages > Deploy from a
branch: `gh-pages`, `/ (root)`.

## Browsers

WebAssembly stack switching (JSPI) is required: Chrome and Edge 137, Firefox 153,
Safari 27, or newer. Only Chrome has been tested.

## How it works

**Blocking calls.** GIMP and GTK wait inside `poll()` in many nested main loops.
With JSPI, `poll()` suspends the whole wasm stack until an event arrives. It is
the only import that suspends (`runtime/library_gw.js`, `runtime/gwrt.c`).

**Processes.** Every GIMP plug-in is a separate program that talks to GIMP over
pipes. Here each process is a Web Worker running the same `gimp.wasm`, which
picks its `main()` from `argv[0]`. The page plays the kernel: it starts workers,
carries pipe data and file writes, and reports exits (`Kernel` in
`web/gw-display.js`, `runtime/gw-pre.js`). There is no shared memory, so no
cross-origin isolation headers are needed.

**One binary for 95 programs.** All plug-ins and dlopen modules are linked
statically. Their symbols collide, so `tools/wasmsym.py` renames symbols inside
the wasm object files, giving each plug-in, libgimp and the application a prefix.
`runtime/gwdl.c` answers `dlopen`/`dlsym` from tables made by `tools/mkmodules.py`.

**Function pointers.** wasm traps when a function is called through a pointer of
another type. Native platforms don't mind, so GLib, GTK, GEGL, babl and GIMP do it
in thousands of places: callbacks that leave out the arguments they don't need,
or whose result nobody uses. `patches/` corrects them, so the program is linked
without Emscripten's `EMULATE_FUNCTION_POINTER_CASTS`:

- `G_DEFINE_TYPE()` and its relatives define functions of the exact type around
  the init functions, and `G_IMPLEMENT_INTERFACE()` goes through one in GObject;
- class functions, which get no user data, have a marshaller of their own in
  `gclosure.c`;
- `shims/ffi` makes a tiny wasm module for every signature it is asked to call;
- callbacks got their missing parameters (named `unused`), and library functions
  that are used as callbacks got a wrapper (named `..._cb`).

A mistake here is a crash at run time, so the build and the tests look for them:

- clang's errors about incompatible function pointers, implicit declarations and
  int/pointer conversions stay on for every library (`env.sh`);
- `tools/checksigs.py` compares the types of all functions across all objects
  before each link and stops the build if two objects disagree;
- `tools/typescan/run.sh` compares every function whose address is taken with the
  type it is called through: casts, signal handlers, class functions, templates.
  `known.py` lists what C does not say. Run it after updating a library;
- `tools/callcheck/run.sh` links a program that reports such calls while it runs
  instead of trapping, for use with the tests.

**Display.** GTK's broadway backend is rewritten to talk to the page directly
instead of to an HTTP server. GTK renders in its worker and posts only the
damaged rectangles. `Display` in `web/gw-display.js` composites the windows and
does stacking, focus, grabs, keyboard, stylus pressure, HiDPI and cursors.

**Threads.** There are none. Thread pools run their work inline, and loops that
expected a thread of their own are patched out one by one.

**Files.** `system.img` is read-only and read on demand. Everything written goes
to the page, which passes it to the other processes in order with the pipe data
and keeps the user's files and settings in IndexedDB.

## Layout

    build.sh fetch.sh build-libs.sh link-gimp.sh stage.sh dist.sh   the build
    rb.sh gb.sh conf-gimp.sh                                        incremental builds
    sources.txt sources.sha256   upstream archives
    packages.txt                 packages the build needs from the host
    .github/                     deployment to GitHub Pages
    patches/    changes to GIMP, GTK, GLib, ATK, GEGL, babl, Pango, GdkPixbuf, librsvg,
                libmypaint and Exiv2
    runtime/    processes, poll, pipes, files, dlopen
    shims/      libffi, a minimal AppStream reader, SSE to wasm SIMD, qoi.h
    tools/      wasm object rewriting, module tables, file system image, type checks
    web/        the page
    rootfs/     settings and first-run profile that go into the image
    tests/      browser tests (Chrome through puppeteer-core)
    test-gtk.c  a small GTK program, for testing the backend alone (build-test.sh)

Run a test with `node25/node_modules/node/bin/node port/tests/files.mjs`:

    files.mjs           the file system that all processes share
    memory.mjs          the display when the heap has grown past 2 GB
    clipboard.mjs       selection, copy and paste in both directions
    export-formats.mjs  exports to 20 formats and XCF
    handlers.mjs        plug-in windows whose signal handlers were corrected
    tools.mjs           every tool, the tool options and the docks
    menus.mjs [0 [10]]  every item of the menus and around in the dialogs (an hour)
    batch.mjs X.scm     Script-Fu without a window: all-gegl-operations.scm,
                        all-plug-ins.scm

## What differs from stock GIMP on purpose

- The main window has no title bar and fills the tab.
- Two page buttons sit at the right end of the menu bar, because a browser page
  cannot reach the computer's files by itself: "Open from computer" and
  "My files" (what was saved or exported, to download).
- `(num-processors 1)` in the system gimprc. Everything else there is upstream's.
- `assets/gimp-splash.png` is upstream's splash, rendered from its XCF with this
  build (`tools/render-splash.mjs`), because the build cannot run GIMP midway.

## Left out

- PDF, PostScript, HEIF/AVIF, JPEG XL, JPEG 2000, OpenEXR, XPM, FITS and WMF import, and camera
  raw files: their decoders are not built. For AVIF, HEIC and JPEG XL the page
  asks the browser to decode the file and hands GIMP a PNG.
- Python plug-ins, including OpenRaster (.ora). Script-Fu works.
- Translations, the offline help, printing, scanning, screenshots, e-mail.
- OpenCL and multithreading.
- Text copied inside GIMP does not reach the system clipboard. Images do, where
  the browser allows it.

## Licences

GIMP is GPL-3.0-or-later, and so is `gimp.wasm` as a whole. GTK, GLib, Pango,
GEGL, babl and others are LGPL. A patch carries the licence of the file it
changes; the rest of this directory is GPL-3.0-or-later. `shims/qoi.h` is MIT.
Whoever passes on `dist/` must offer this directory, or an equivalent, as the
corresponding source.

This build is not made or endorsed by the GIMP developers. The GIMP logo shown inside the program is part of GIMP.
