#!/bin/bash
# run.sh: links out-check/, a copy of the program that reports calls through a
# wrong function type while it runs. Run the tests with
#   export OUTDIR=$GW/out-check DISTDIR=$GW/dist-check GW_LOG=<file>
# and then report.py out-check/names.json <file>
source "$(dirname "$0")/../../env.sh"; T=$PORT/tools/callcheck; C=$BLD/callcheck; mkdir -p "$C"
g++ -O2 -std=c++17 "$T/instrument.cpp" -o "$C/instrument" || exit 1
emcc $CFLAGS -DGW_CALLCHECK -I"$PORT/shims/ffi" -c "$PORT/shims/ffi/ffi.c" -o "$C/ffi.o" || exit 1
printf 'int gw_callcheck(int, int, int);\n__attribute__((used, constructor)) static void keep(void) { if (__builtin_wasm_memory_size(0) == 0) gw_callcheck(0, 0, 0); }\n' > "$C/keep.c"
emcc $CFLAGS -c "$C/keep.c" -o "$C/keep.o" || exit 1
OUTDIR=$GW/out-check EXTRA="$C/ffi.o $C/keep.o --js-library $T/callcheck.js" LOPT="-O1 --profiling-funcs" "$PORT/link-gimp.sh" > "$C/link.log" 2>&1 || { tail -20 "$C/link.log"; exit 1; }
cd "$GW/out-check" || exit 1
"$C/instrument" gimp.wasm gimp2.wasm types.json && mv gimp2.wasm gimp.wasm
python3 - <<'P'
import json
d = json.load(open('types.json')); names = d.pop('names'); json.dump(names, open('names.json', 'w'))
s = open('gimp.js').read(); open('gimp.js', 'w').write('var GW_CALLCHECK = ' + json.dumps(d) + ';\n' + s)
P
cp "$GW/out/system.img" . || exit 1
OUTDIR=$GW/out-check DISTDIR=$GW/dist-check "$PORT/dist.sh" > /dev/null && echo "linked out-check/ and dist-check/"
