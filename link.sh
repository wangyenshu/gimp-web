# shellcheck shell=bash
# source after env.sh.  gw_link <out.js> <objects/archives...>
RT=$PORT/runtime
RTFLAGS="--js-library $RT/library_gw.js --pre-js $RT/gw-pre.js -sJSPI -sALLOW_TABLE_GROWTH=1 \
 -sFORCE_FILESYSTEM=1 -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=${GW_MEM:-64MB} -sMAXIMUM_MEMORY=4GB -sSTACK_SIZE=2MB -sEXIT_RUNTIME=1 -sENVIRONMENT=worker \
 -sERROR_ON_UNDEFINED_SYMBOLS=${GW_STRICT:-1} -sALLOW_UNIMPLEMENTED_SYSCALLS=1 -sDEFAULT_LIBRARY_FUNCS_TO_INCLUDE=\$FS,\$MEMFS,\$PATH,\$UTF8ToString,\$ENV,\$PATH_FS -Wl,--error-limit=60"
gw_link(){
  local out=$1 sys=$GW/emsdk/upstream/emscripten/cache/sysroot/lib/wasm32-emscripten; shift
  # A call through the wrong function type traps at run time, so it is an error here.
  python3 -I $PORT/tools/checksigs.py "$@" $sys/libc.a $sys/libclang_rt.builtins.a || return 1
  emcc -c $CFLAGS -I$RT $RT/gwrt.c -o $BLD/gwrt.o && emcc ${LOPT:--O1} $EH $RTFLAGS $BLD/gwrt.o -Wl,--start-group "$@" -Wl,--end-group -o $out; }
