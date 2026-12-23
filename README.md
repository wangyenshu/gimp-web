# GIMP 3.2.8 for WebAssembly

This is an unofficial port of GIMP 3.2.8 to WebAssembly. It includes GTK 3 and
the other libraries GIMP depends on, and runs the GTK user interface in a browser
tab. 95 plug-ins are included.

The build output is a static site of about 39 MB (22 MB with gzip). It does not
need server-side code or special HTTP headers.

## Browser support

The browser must support WebAssembly JavaScript Promise Integration (JSPI):

| Browser | Minimum version | Tested |
|---|---|---|
| Chrome, Edge | 137 | Chrome only |
| Firefox | 153 | No |
| Safari | 27 | No |

## Building

### Requirements

- Linux on x86-64, with about 5 GB of free disk space
- The Debian/Ubuntu packages listed in `packages.txt`
- npm
- Meson 1.6.1 or later. Ubuntu 24.04 provides 1.3.2, so install it with pip.

```sh
xargs sudo apt-get install < packages.txt
python3 -m pip install --break-system-packages meson
```

### Full build

The scripts expect this directory to be named `port` inside a working directory:

```sh
mkdir work
cp -r <this directory> work/port
work/port/build.sh
python3 -m http.server -d work/dist
```

`build.sh` downloads the sources, Emscripten and Node.js into `work`, builds
everything, and writes the site to `work/dist`.

The path of the working directory is embedded in `gimp.wasm` and `files.wasm`. If
you publish a local build, use a path that does not contain your user name.

### Incremental builds

Run these commands in `work/port`:

| Changed | Command |
|---|---|
| A Meson-built library, for example GTK | `./rb.sh gtk-3.24.52 && LOPT=-O2 ./gb.sh && ./dist.sh` |
| GIMP | `LOPT=-O2 ./gb.sh && ./dist.sh` |
| `rootfs/`, `assets/fonts/` | `./stage.sh && ./dist.sh` |
| `web/` | `./dist.sh` |

Without `LOPT=-O2`, `gb.sh` links faster and keeps function names for stack traces.

If the set of plug-ins changes, also run `tests/snapshot-profile.mjs` to update the
plug-in registry in `rootfs/`.

## Deploying to GitHub Pages

1. Copy the contents of this directory, including `.github`, to the root of a
   GitHub repository.
2. Push to `main` or `master`, or start the "Deploy to gh-pages" workflow from the
   Actions tab.
3. After the first run, open Settings > Pages, select "Deploy from a branch", and
   choose `gh-pages` and `/ (root)`.

The workflow builds the site, runs `tests/files.mjs` in Chrome, and pushes the
result to the `gh-pages` branch. It creates the branch if necessary. Each
deployment replaces the entire contents of the branch, except for a `CNAME` file.

The compiled program is cached. Changes that only affect `web/` do not trigger a
full rebuild.

## Differences from upstream

- The main window has no title bar and fills the browser tab. The default session
  opens it maximized.
- The menu bar has two additional buttons. "Open from computer" opens a local
  file. "My files" lists saved and exported files for download.
- The system `gimprc` sets `(num-processors 1)`.
- `assets/gimp-splash.png` is the upstream splash image, exported from its XCF
  file with `tools/render-splash.mjs`.

## Limitations

- These formats cannot be imported: PDF, PostScript, JPEG 2000, OpenEXR, XPM,
  FITS, WMF and camera raw files.
- AVIF, HEIC and JPEG XL files are decoded by the browser and passed to GIMP as
  PNG. They can only be opened if the browser supports the format.
- Python plug-ins are not available. This includes OpenRaster (`.ora`) support.
  Script-Fu is available.
- Translations, offline help, printing, scanning, screenshots and e-mail are not
  included.
- OpenCL and multithreading are not supported.
- Text copied in GIMP is not placed on the system clipboard. Images are, if the
  browser allows it.

## Directory layout

| Path | Contents |
|---|---|
| `build.sh` | Runs the full build |
| `fetch.sh`, `build-libs.sh`, `link-gimp.sh`, `stage.sh`, `dist.sh` | Build steps, in order |
| `rb.sh`, `gb.sh`, `conf-gimp.sh` | Incremental builds |
| `env.sh`, `link.sh` | Compiler and linker settings used by the other scripts |
| `sources.txt`, `sources.sha256` | URLs and checksums of the upstream archives |
| `packages.txt` | Debian/Ubuntu packages required for the build |
| `.github/` | GitHub Pages workflow |
| `assets/` | Splash image and additional fonts |
| `bin/` | Compiler wrappers |
| `patches/` | Patches for GIMP and its dependencies |
| `rootfs/` | Settings and initial user profile |
| `runtime/` | Processes, `poll()`, pipes, files and `dlopen()` |
| `shims/` | Replacements for libffi and AppStream, SSE to WebAssembly SIMD mapping, `qoi.h` |
| `tests/` | Browser tests |
| `tools/` | Object file rewriting, module tables, file system image, type checks |
| `web/` | Web page and display code |
| `test-gtk.c`, `test.html`, `build-test.sh` | GTK test program, independent of GIMP |

## Implementation

### Blocking calls

GIMP and GTK block in `poll()`, often in nested main loops. `poll()` is implemented
as a JSPI import that suspends the WebAssembly stack until an event arrives. No
other import suspends. See `runtime/library_gw.js` and `runtime/gwrt.c`.

### Processes

GIMP runs each plug-in as a separate process and communicates with it over pipes.
In this port, each process is a Web Worker that runs `gimp.wasm` and selects its
`main()` function from `argv[0]`. The page starts the workers, transfers pipe data
and file changes between them, and reports when they exit. See `Kernel` in
`web/gw-display.js`, and `runtime/gw-pre.js`.

Workers do not share memory, so cross-origin isolation headers are not required.

### Static linking

All plug-ins and loadable modules are linked into `gimp.wasm`. To avoid symbol
conflicts, `tools/wasmsym.py` adds a prefix to the symbols of each plug-in, libgimp
and the application. `runtime/gwdl.c` implements `dlopen()` and `dlsym()` using
tables generated by `tools/mkmodules.py`.

### Function pointer types

WebAssembly traps when a function is called through a pointer of a different type.
GLib, GTK, GEGL, babl and GIMP contain many such calls, for example callbacks that
omit unused parameters. The patches correct them, and the program is linked without
`EMULATE_FUNCTION_POINTER_CASTS`:

- `G_DEFINE_TYPE()` and related macros generate wrappers with the correct type for
  the init functions. `G_IMPLEMENT_INTERFACE()` uses a wrapper in GObject.
- `gclosure.c` in GObject has a separate marshaller for class functions, which do
  not receive user data.
- `shims/ffi` generates a small WebAssembly module for each call signature.
- Callbacks declare all parameters. Added parameters are named `unused`. Library
  functions that are used as callbacks have a wrapper with the suffix `_cb`.

The following checks detect mismatches:

| Check | When it runs |
|---|---|
| Compiler errors for incompatible function pointers, implicit declarations and int/pointer conversions (`env.sh`) | Every compilation |
| `tools/checksigs.py` compares function types across all object files | Every link |
| `tools/typescan/run.sh` compares each function whose address is taken with the type it is called through | Manually, after updating a library |
| `tools/callcheck/run.sh` builds a version that logs mismatched calls instead of trapping | Manually, together with the tests |

`tools/typescan/run.sh` requires the packages `clang-18`, `libclang-18-dev` and
`llvm-18-dev`.

### Display

The port uses a modified version of GTK's Broadway backend that communicates with
the page directly instead of through an HTTP server. GTK renders in its worker and
sends the changed rectangles to the page. `Display` in `web/gw-display.js` handles
compositing, stacking, focus, grabs, keyboard and stylus input, HiDPI and cursors.

### Threads

Threads are not used. Thread pools run their tasks synchronously, and code that
relied on dedicated threads is patched.

### Files

`system.img` contains the read-only system files, which are loaded on demand. Files
written by GIMP are sent to the page, which forwards them to the other processes and
stores user files and settings in IndexedDB.

## Tests

The tests require Google Chrome at `/usr/bin/google-chrome`. Run them in the working
directory after a build:

```sh
node25/node_modules/node/bin/node port/tests/files.mjs
```

| Test | Description |
|---|---|
| `files.mjs` | File system shared between processes |
| `memory.mjs` | Display, pipes and polling with a heap larger than 2 GB |
| `clipboard.mjs` | Selection, copy and paste |
| `export-formats.mjs` | Export to 20 formats and XCF |
| `handlers.mjs` | Plug-in dialogs with corrected signal handlers |
| `tools.mjs` | All tools, tool options and docks |
| `menus.mjs [first [last]]` | All menu items and the dialogs they open. Takes about an hour. |
| `batch.mjs <file.scm>` | Script-Fu without a user interface. Use with `all-gegl-operations.scm` or `all-plug-ins.scm`. |

## License

GIMP is licensed under GPL-3.0-or-later, which also applies to `gimp.wasm` as a
whole. GTK, GLib, Pango, GEGL, babl and other libraries are licensed under the LGPL.
Each patch has the license of the file it modifies. `shims/qoi.h` is licensed under
the MIT license. All other files in this directory are licensed under
GPL-3.0-or-later.

If you distribute `dist/`, you must also provide the corresponding source, for
example this directory.

This project is not affiliated with or endorsed by the GIMP developers. The GIMP
logo shown in the program is part of GIMP.
