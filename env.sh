# shellcheck shell=bash
# Source this first. Everything is relative to $GW.
export GW=${GW:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}
export PORT=$GW/port SRC=$GW/src BLD=$GW/build PREFIX=$GW/prefix
mkdir -p $BLD $PREFIX/lib/pkgconfig $PREFIX/include
source $GW/emsdk/emsdk_env.sh >/dev/null 2>&1
export EH="-fwasm-exceptions -sSUPPORT_LONGJMP=wasm"
export OPT="${OPT:--O2} -msimd128"
# Calls through a wrong function type trap in wasm: keep clang's errors about
# incompatible function pointers, implicit declarations and int conversions.
export CFLAGS="$OPT $EH -I$PREFIX/include -Wno-unused-command-line-argument ${WARN--w}"
export CXXFLAGS="$OPT $EH -I$PREFIX/include -Wno-unused-command-line-argument ${WARN--w}"
export LDFLAGS="$EH -L$PREFIX/lib"
export PKG_CONFIG_LIBDIR=$PREFIX/lib/pkgconfig:$PREFIX/share/pkgconfig
export EM_PKG_CONFIG_PATH=$PKG_CONFIG_LIBDIR
export NODE25=$GW/node25/node_modules/node/bin/node
export CHOST=wasm32-unknown-emscripten
export J=${J:-3}
cat > $BLD/cross.ini <<EOF
[binaries]
c = '$PORT/bin/gw-emcc'
cpp = '$PORT/bin/gw-em++'
ar = 'emar'
ranlib = 'emranlib'
strip = 'emstrip'
nm = 'emnm'
pkg-config = 'pkg-config'
exe_wrapper = '$NODE25'
glib-compile-resources = '/usr/bin/glib-compile-resources'
glib-compile-schemas = '/usr/bin/glib-compile-schemas'
glib-mkenums = '/usr/bin/glib-mkenums'
glib-genmarshal = '/usr/bin/glib-genmarshal'
gdbus-codegen = '/usr/bin/gdbus-codegen'
gdk-pixbuf-csource = '/usr/bin/gdk-pixbuf-csource'
gdk-pixbuf-pixdata = '/usr/bin/gdk-pixbuf-pixdata'
rsvg-convert = '/usr/bin/rsvg-convert'
[host_machine]
system = 'emscripten'
cpu_family = 'wasm32'
cpu = 'wasm32'
endian = 'little'
[properties]
needs_exe_wrapper = true
pkg_config_libdir = ['$PREFIX/lib/pkgconfig','$PREFIX/share/pkgconfig']
growing_stack = false
have_c99_vsnprintf = true
have_c99_snprintf = true
have_unix98_printf = true
[built-in options]
c_args = [$(printf "'%s'," $CFLAGS)]
cpp_args = [$(printf "'%s'," $CXXFLAGS)]
c_link_args = [$(printf "'%s'," $LDFLAGS)]
cpp_link_args = [$(printf "'%s'," $LDFLAGS)]
default_library = 'static'
wrap_mode = 'nofallback'
EOF
# Remove one build directory; aborts if either variable is empty.
fresh(){ local n=$1; rm -rf "${BLD:?}"/"${n:?}"; }
mes(){ # mes <srcdir> [meson args]
  local s=$1; shift; local n=$(basename $s); fresh "$n"
  ( unset CFLAGS CXXFLAGS LDFLAGS; meson setup $BLD/$n $SRC/$s --cross-file $BLD/cross.ini --prefix=$PREFIX --libdir=lib --buildtype=plain -Dc_std=gnu17 "$@" && ninja -C $BLD/$n -j$J && meson install -C $BLD/$n --no-rebuild >/dev/null ); }
cm(){ local s=$1; shift; local n=$(basename $s); fresh "$n"
  ( cd $BLD; emcmake cmake -G Ninja -S $SRC/$s -B $BLD/$n -DCMAKE_INSTALL_PREFIX=$PREFIX -DCMAKE_BUILD_TYPE=None -DCMAKE_PREFIX_PATH=$PREFIX -DCMAKE_FIND_ROOT_PATH=$PREFIX -DBUILD_SHARED_LIBS=OFF -DCMAKE_INSTALL_LIBDIR=lib "$@" && ninja -C $BLD/$n -j$J && ninja -C $BLD/$n install >/dev/null ); }
ac(){ # ac <srcdir> [configure args]; build only $AC_TARGETS if set
  local s=$1; shift; local n=$(basename $s); fresh "$n"; mkdir -p $BLD/$n
  ( cd $BLD/$n; export CC=$PORT/bin/gw-emcc CXX=$PORT/bin/gw-em++ AR=emar RANLIB=emranlib NM=emnm STRIP=true PKG_CONFIG=pkg-config GW_LINK=
    $SRC/$s/configure --host=wasm32-unknown-emscripten --prefix=$PREFIX --disable-shared --enable-static "$@" && make -j$J -k $AC_TARGETS && make -k install ${AC_INSTALL} >/dev/null ); }
