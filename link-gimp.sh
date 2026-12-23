#!/bin/bash
# Links gimp.js/gimp.wasm (the application). Output in $GW/out.
set -e; source $(dirname $0)/env.sh; source $PORT/link.sh
G=$BLD/gimp-3.2.8; OUT=${OUTDIR:-$GW/out}; mkdir -p $OUT $BLD/mods
nothr(){ sed 's/-Wl,--export-dynamic//g; s/-pthread//g; s/-sPTHREAD[^ ]*//g; s/-lrt\b//g'; }
# ---- modules that upstream loads with dlopen()
specs=()
addmods(){ local d; while read d; do local n=$(basename $d .p); specs+=("$n=$(ls $d/*.o | paste -sd,)"); done; }
addmods < <(find $BLD/babl-0.1.128/extensions -maxdepth 1 -name '*.so.p' | sort)
addmods < <(find $BLD/gegl-0.4.72/operations -name '*.so.p' | sort)
if [ "${NOMODS:-0}" = 0 ]; then addmods < <(find $G/modules -maxdepth 1 -name '*.so.p' | sort); fi
mkdir -p $BLD/svgloader; emcc $CFLAGS $(pkg-config --cflags librsvg-2.0 gdk-pixbuf-2.0 | nothr) -DGDK_PIXBUF_ENABLE_BACKEND -I$BLD/librsvg-2.40.21 -I$SRC/librsvg-2.40.21 -DGETTEXT_PACKAGE='"librsvg"' -c $SRC/librsvg-2.40.21/gdk-pixbuf-loader/io-svg.c -o $BLD/svgloader/io-svg.o
specs+=("libpixbufloader-svg.so=$BLD/svgloader/io-svg.o")
MODS=$(python3 -I $PORT/tools/mkmodules.py $BLD/mods $BLD/modtab.c 'init|destroy|(gegl|gimp)_module_(query|register)|fill_(vtable|info)' "${specs[@]}")
emcc $CFLAGS -c $BLD/modtab.c -o $BLD/modtab.o; emcc $CFLAGS -c $PORT/runtime/gwdl.c -o $BLD/gwdl.o; emcc $CFLAGS -c $PORT/runtime/gwnogl.c -o $BLD/gwnogl.o
# ---- json-c (used only by libmypaint) clashes with json-glib: namespace it
( cd $BLD; mkdir -p jc/c jc/m jc/out; cd jc/c; emar x $PREFIX/lib/libjson-c.a; cd ../m; emar x $PREFIX/lib/libmypaint.a; cd ..
  python3 -I $PORT/tools/wasmsym.py jsonc_ out m/*.o c/*.o --names-from c/*.o >/dev/null )
MYPAINT=$(ls $BLD/jc/out/*.o)
OPLIBS=$(find $BLD/gegl-0.4.72 -name '*.a' | grep -v libgegl-0.4)
# ---- types that GtkBuilder files refer to by name
# (upstream these are shared libraries: take every object, or resources that
# register themselves from constructors get lost)
GL=$(find $G/libgimp{base,color,config,math,module,thumb,widgets} -path '*.a.p/*.o' | grep -v tests)
python3 -I $PORT/tools/mksymtab.py $BLD/symtab-gimp.c '^(gtk|gdk|g|atk|pango|gimp)_.*_get_type$' $PREFIX/lib/lib{gtk-3,gdk-3,gio-2.0,gobject-2.0,atk-1.0,pango-1.0,gdk_pixbuf-2.0}.a $(find $G/libgimpwidgets -name "*.a")
emcc $CFLAGS -c $BLD/symtab-gimp.c -o $BLD/symtab-gimp.o
# ---- plug-ins: linked into the same program, started as separate Workers.
# libgimp and the core define many of the same names, so libgimp gets a prefix
# in every object that belongs to the plug-in side; then each plug-in's own
# globals (main() above all) get a prefix of their own.
SKIP=" screenshot mail file-darktable file-rawtherapee file-another-rawtherapee file-raw-placeholder help busy-dialog "
N=$BLD/ns; mkdir -p $N/lg $N/p; rm -rf "${BLD:?}/ns/lg" "${BLD:?}/ns/p"
LIBGIMP=$(ls $G/libgimp/libgimp-3.0.a.p/*.o $G/libgimp/libgimpui-3.0.a.p/*.o)
PLIST=(); ALLP=()
for d in $(find $G/plug-ins -name '*.js.p' -type d | sort); do n=$(basename $d .js.p); [[ $SKIP == *" $n "* ]] && continue; PLIST+=("$n:$d"); ALLP+=($d/*.o); done
SFU=$(find $G/plug-ins/script-fu -path '*.a.p/*.o')
python3 -I $PORT/tools/plugins.py $N $BLD/plugtab.c "$(echo $LIBGIMP)" "$(echo $SFU)" "${PLIST[@]}" > $BLD/plugin-objs
printf '%s\n' "${PLIST[@]%%:*}" > $BLD/plugin-names
python3 -I $PORT/tools/wasmsym.py gimpapp_ $N/app $G/app/gimp-3.2.js.p/*.o >/dev/null
emcc $CFLAGS -c $BLD/plugtab.c -o $BLD/plugtab.o
DEPS=$(pkg-config --static --libs gtk+-3.0 gegl-0.4 babl-0.1 gexiv2 exiv2 libmypaint librsvg-2.0 libcroco-0.6 json-glib-1.0 lcms2 libarchive appstream harfbuzz pangoft2 gmodule-2.0 gio-unix-2.0 libtiff-4 libwebp libwebpmux libwebpdemux libpng libjpeg liblzma expat libxml-2.0 | nothr | sed "s/-lmypaint//g; s/-ljson-c//g; s/-lepoxy//g")
gw_link $OUT/gimp.js $EXTRA $BLD/plugtab.o $N/app/*.o @$BLD/plugin-objs $(find $G/app -name '*.a' | grep -v tests) $GL $MODS $BLD/modtab.o $BLD/gwdl.o $BLD/gwnogl.o $BLD/symtab-gimp.o $OPLIBS $MYPAINT $DEPS -lbz2 -lc++ -lc++abi
cp $PORT/web/*.js $PORT/web/*.html $OUT/   # dev.html runs GIMP straight from out/
ls -la $OUT
