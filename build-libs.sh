#!/bin/bash
# Builds every library, then GIMP and its plug-ins as object files. Usage: build-libs.sh [name...]
set -e; source $(dirname $0)/env.sh; cd $BLD
pc(){ printf 'prefix=%s\nName: %s\nDescription: %s\nVersion: %s\nLibs: -L${prefix}/lib %s\nCflags: -I${prefix}/include\n' $PREFIX $1 $1 $2 "$3" > $PREFIX/lib/pkgconfig/$1.pc; }
b_ffi(){ mkdir -p $BLD/ffi; emcc $CFLAGS -I$PORT/shims/ffi -c $PORT/shims/ffi/ffi.c -o $BLD/ffi/ffi.o; emar rcs $PREFIX/lib/libffi.a $BLD/ffi/ffi.o; cp $PORT/shims/ffi/ffi.h $PREFIX/include/; pc libffi 3.4.6 -lffi; }
b_zlib(){ cm zlib-1.3.2 -DZLIB_BUILD_TESTING=OFF -DZLIB_BUILD_SHARED=OFF; ls $PREFIX/lib/libz*; [ -f $PREFIX/lib/libz.a ] || ln -s libzs.a $PREFIX/lib/libz.a; }
b_bzip2(){ mkdir -p $BLD/bz; (cd $BLD/bz; for f in blocksort huffman crctable randtable compress decompress bzlib; do emcc $CFLAGS -c $SRC/bzip2-1.0.8/$f.c -o $f.o; done; emar rcs $PREFIX/lib/libbz2.a *.o; cp $SRC/bzip2-1.0.8/bzlib.h $PREFIX/include); pc bzip2 1.0.8 -lbz2; }
b_xz(){ cm xz-5.8.3 -DXZ_THREADS=no -DBUILD_TESTING=OFF -DXZ_TOOL_XZ=OFF -DXZ_TOOL_XZDEC=OFF -DXZ_TOOL_LZMADEC=OFF -DXZ_TOOL_LZMAINFO=OFF -DXZ_TOOL_SCRIPTS=OFF -DXZ_NLS=OFF -DXZ_DOC=OFF; }
b_png(){ cm libpng-1.6.58 -DPNG_SHARED=OFF -DPNG_TESTS=OFF -DPNG_TOOLS=OFF -DZLIB_LIBRARY=$PREFIX/lib/libz.a -DZLIB_INCLUDE_DIR=$PREFIX/include; }
b_jpeg(){ cm libjpeg-turbo-3.1.2 -DENABLE_SHARED=OFF -DWITH_SIMD=OFF -DWITH_TURBOJPEG=OFF -DCMAKE_SYSTEM_PROCESSOR=wasm32 -DWITH_TESTS=OFF -DWITH_TOOLS=OFF; }
b_webp(){ cm libwebp-1.6.0 -DWEBP_BUILD_ANIM_UTILS=OFF -DWEBP_BUILD_CWEBP=OFF -DWEBP_BUILD_DWEBP=OFF -DWEBP_BUILD_GIF2WEBP=OFF -DWEBP_BUILD_IMG2WEBP=OFF -DWEBP_BUILD_VWEBP=OFF -DWEBP_BUILD_WEBPINFO=OFF -DWEBP_BUILD_WEBPMUX=OFF -DWEBP_BUILD_EXTRAS=OFF -DWEBP_USE_THREAD=OFF; }
b_tiff(){ cm tiff-4.7.1 -Dtiff-tools=OFF -Dtiff-tests=OFF -Dtiff-contrib=OFF -Dtiff-docs=OFF -Dtiff-cxx=OFF -Dlibdeflate=OFF -Dlerc=OFF -Dzstd=OFF -Dwebp=OFF -Djbig=OFF -DZLIB_LIBRARY=$PREFIX/lib/libz.a -DZLIB_INCLUDE_DIR=$PREFIX/include -DJPEG_LIBRARY=$PREFIX/lib/libjpeg.a -DJPEG_INCLUDE_DIR=$PREFIX/include -DLIBLZMA_LIBRARY=$PREFIX/lib/liblzma.a -DLIBLZMA_INCLUDE_DIR=$PREFIX/include; }
b_lcms(){ mes lcms2-2.17 -Dtests=disabled -Dutils=false -Djpeg=disabled -Dtiff=disabled; }
b_expat(){ cm expat-2.7.3 -DEXPAT_BUILD_TOOLS=OFF -DEXPAT_BUILD_EXAMPLES=OFF -DEXPAT_BUILD_TESTS=OFF -DEXPAT_SHARED_LIBS=OFF; }
b_xml2(){ mes libxml2-2.14.6 -Dminimum=false -Dpython=disabled -Dicu=disabled -Dhttp=disabled -Dthreads=disabled -Dmodules=disabled -Dreadline=disabled -Dhistory=disabled -Dzlib=enabled -Diconv=disabled -Dhtml=enabled -Dsax1=enabled; }
b_pcre2(){ cm pcre2-10.46 -DPCRE2_BUILD_PCRE2GREP=OFF -DPCRE2_BUILD_TESTS=OFF -DPCRE2_SUPPORT_UNICODE=ON; }
b_fribidi(){ mes fribidi-1.0.16 -Ddocs=false -Dbin=false -Dtests=false; }
b_freetype(){ mes freetype-2.13.3 -Dharfbuzz=disabled -Dbrotli=disabled -Dpng=enabled -Dbzip2=disabled -Dzlib=system; }
b_fontconfig(){ mes fontconfig-2.17.1 -Ddoc=disabled -Dtests=disabled -Dtools=disabled -Dcache-build=disabled -Dnls=disabled -Dxml-backend=expat -Ddefault-fonts-dirs=/usr/share/fonts; }
b_glib(){ export WARN="-Wno-counter-extension -Wno-c2y-extensions"; source $PORT/env.sh; mes glib-2.88.1 -Dtests=false -Dintrospection=disabled -Dnls=disabled -Dlibmount=disabled -Dselinux=disabled -Dxattr=false -Dlibelf=disabled -Ddtrace=disabled -Dsystemtap=disabled -Dsysprof=disabled -Dman-pages=disabled -Dglib_debug=disabled -Dglib_assert=true -Dglib_checks=true -Dfile_monitor_backend=auto; }
b_harfbuzz(){ mes harfbuzz-11.5.1 -Dtests=disabled -Ddocs=disabled -Dutilities=disabled -Dbenchmark=disabled -Dglib=enabled -Dgobject=disabled -Dcairo=disabled -Dicu=disabled -Dfreetype=enabled -Dintrospection=disabled; }
b_pixman(){ mes pixman-0.46.4 -Dtests=disabled -Ddemos=disabled -Dgtk=disabled -Dlibpng=disabled -Dopenmp=disabled; }
b_cairo(){ mes cairo-1.18.4 -Dtests=disabled -Dxlib=disabled -Dxcb=disabled -Dfontconfig=enabled -Dfreetype=enabled -Dglib=enabled -Dpng=enabled -Dzlib=enabled -Dspectre=disabled -Dsymbol-lookup=disabled -Dgtk2-utils=disabled -Dtee=enabled; }
b_pango(){ mes pango-1.57.1 -Dintrospection=disabled -Dbuild-testsuite=false -Dbuild-examples=false -Dman-pages=false -Ddocumentation=false -Dxft=disabled -Dlibthai=disabled -Dsysprof=disabled -Dfontconfig=enabled -Dfreetype=enabled -Dcairo=enabled; }
b_pixbuf(){ mes gdk-pixbuf-2.42.12 -Dintrospection=disabled -Dman=false -Dtests=false -Dinstalled_tests=false -Dgtk_doc=false -Ddocs=false -Dgio_sniffing=false -Dbuiltin_loaders=all -Dothers=enabled; }
b_atk(){ mes atk-2.38.0 -Dintrospection=false -Ddocs=false; }
b_jsonglib(){ mes json-glib-1.10.8 -Dintrospection=disabled -Ddocumentation=disabled -Dtests=false -Dman=false -Dnls=disabled -Dconformance=false -Dinstalled_tests=false; }
b_epoxy(){ mes libepoxy-1.5.10 -Degl=no -Dglx=no -Dx11=false -Dtests=false -Ddocs=false; }
b_gtk(){ mes gtk-3.24.52 -Dx11_backend=false -Dwayland_backend=false -Dbroadway_backend=true -Dintrospection=false -Ddemos=false -Dexamples=false -Dtests=false -Dgtk_doc=false -Dman=false -Dcolord=no -Dprint_backends=file -Dbuiltin_immodules=no; }
b_croco(){ ac libcroco-0.6.13 --disable-gtk-doc --disable-Bsymbolic; }
b_rsvg(){ CFLAGS="$CFLAGS -I$PREFIX/include/libxml2 -include libxml/parser.h -include libxml/parserInternals.h" AC_TARGETS=librsvg-2.la AC_INSTALL=-n ac librsvg-2.40.21 --disable-introspection --disable-pixbuf-loader --disable-tools --disable-vala --disable-gtk-doc
  # only the library: the viewer programs want X11
  local b=$BLD/librsvg-2.40.21 s=$SRC/librsvg-2.40.21; mkdir -p $PREFIX/include/librsvg-2.0/librsvg
  cp $b/.libs/librsvg-2.a $PREFIX/lib/ && cp $b/librsvg-2.0.pc $PREFIX/lib/pkgconfig/ && cp $s/rsvg.h $s/rsvg-cairo.h $b/librsvg-features.h $b/librsvg-enum-types.h $PREFIX/include/librsvg-2.0/librsvg/; }
b_jsonc(){ cm json-c-json-c-0.18-20240915 -DBUILD_TESTING=OFF -DBUILD_APPS=OFF -DDISABLE_WERROR=ON -DDISABLE_THREAD_LOCAL_STORAGE=ON -DCMAKE_POLICY_VERSION_MINIMUM=3.5; }
b_mypaint(){ CFLAGS="$CFLAGS $(pkg-config --cflags glib-2.0 | sed s/-pthread//g)" AC_TARGETS=libmypaint.la  ac libmypaint-1.6.1 --disable-introspection --disable-gegl --disable-openmp --disable-i18n --disable-docs; }
b_brushes(){ ac mypaint-brushes-2.0.2; }
b_archive(){ cm libarchive-3.8.1 -DENABLE_TEST=OFF -DENABLE_TAR=OFF -DENABLE_CPIO=OFF -DENABLE_CAT=OFF -DENABLE_UNZIP=OFF -DENABLE_OPENSSL=OFF -DENABLE_LIBXML2=OFF -DENABLE_EXPAT=OFF -DENABLE_ICONV=OFF -DENABLE_ACL=OFF -DENABLE_XATTR=OFF -DENABLE_WERROR=OFF -DZLIB_LIBRARY=$PREFIX/lib/libz.a -DZLIB_INCLUDE_DIR=$PREFIX/include; }
b_exiv2(){ cm exiv2-0.28.7 -DEXIV2_BUILD_SAMPLES=OFF -DEXIV2_BUILD_EXIV2_COMMAND=OFF -DEXIV2_BUILD_UNIT_TESTS=OFF -DEXIV2_ENABLE_INIH=OFF -DEXIV2_ENABLE_BROTLI=OFF -DEXIV2_ENABLE_NLS=OFF -DEXIV2_ENABLE_CURL=OFF -DEXIV2_ENABLE_WEBREADY=OFF -DEXIV2_ENABLE_VIDEO=OFF -DEXIV2_ENABLE_XMP=ON -DEXPAT_LIBRARY=$PREFIX/lib/libexpat.a -DEXPAT_INCLUDE_DIR=$PREFIX/include -DZLIB_LIBRARY=$PREFIX/lib/libz.a -DZLIB_INCLUDE_DIR=$PREFIX/include; }
b_gexiv2(){ mes gexiv2-0.14.6 -Dgtk_doc=false -Dintrospection=false -Dvapi=false -Dpython3=false -Dtools=false; }
b_babl(){ mes babl-0.1.128 -Dwith-docs=false -Denable-gir=false -Denable-vapi=false -Dgi-docgen=disabled -Dwith-lcms=enabled; }
b_gegl(){ mes gegl-0.4.72 --wrap-mode=nodownload -Ddocs=false -Dgtk-doc=false -Dgi-docgen=disabled -Dworkshop=false -Dintrospection=false -Dvapigen=disabled -Doperation-test=false $(for o in graphviz jasper lensfun libav libraw libspiro libv4l libv4l2 lua mrg maxflow openexr openmp poppler pygobject sdl1 sdl2 sdl3 umfpack; do echo -D$o=disabled; done) -Dgexiv2=enabled -Dlibrsvg=enabled; }
b_appstream(){ emcc $CFLAGS $(pkg-config --cflags gio-2.0 | sed s/-pthread//g) -I$PORT/shims/appstream -c $PORT/shims/appstream/appstream.c -o $BLD/appstream.o && emar rcs $PREFIX/lib/libappstream.a $BLD/appstream.o && cp $PORT/shims/appstream/appstream.h $PREFIX/include/ && pc appstream 1.0.4 -lappstream; }
b_resolv(){ emcc $CFLAGS -c $PORT/shims/resolv_stub.c -o $BLD/resolv_stub.o && emar rcs $PREFIX/lib/libresolv.a $BLD/resolv_stub.o; }
b_gimp(){ $PORT/conf-gimp.sh && (
  # a build tool needs this locale to look up the names of the languages
  mkdir -p $BLD/locale; localedef -i en_US -f UTF-8 $BLD/locale/en_US.UTF-8; export LOCPATH=$BLD/locale
  unset PKG_CONFIG_LIBDIR; ninja -C $BLD/gimp-3.2.8 -j$J
  # upstream renders its splash by running the GIMP it has just built; here that was done once, see tools/render-splash.mjs
  cp $PORT/assets/gimp-splash.png $BLD/gimp-3.2.8/gimp-data/images/gimp-splash.png
  meson install -C $BLD/gimp-3.2.8 --no-rebuild >/dev/null ); }
GIMP_OPTS="-Dcheck-update=no -Dshmem-type=none -Dlibunwind=false -Dlibbacktrace=false -Dbash-completion=disabled -Dgi-docgen=disabled -Dheadless-tests=disabled -Dappdata-test=disabled -Denable-console-bin=false -Dprint=false -Dvala=disabled -Djavascript=disabled -Dlinux-input=disabled -Dopenmp=disabled -Dwith-sendmail=no -Dicc-directory=/usr/share/color/icc -Denable-multiproc=false -Drelocatable-bundle=no $(for o in aa alsa fits ghostscript gudev heif jpeg2000 jpeg-xl mng openexr wmf xcursor xpm; do echo -D$o=disabled; done)"
ALL="resolv ffi zlib bzip2 xz png jpeg webp tiff lcms expat xml2 pcre2 fribidi freetype fontconfig glib harfbuzz pixman cairo pango pixbuf atk jsonglib epoxy gtk croco rsvg jsonc mypaint brushes archive exiv2 gexiv2 babl gegl appstream gimp"
[ $# -gt 0 ] || set -- $ALL
for l in "$@"; do
  s=$(date +%s)
  # in the background, because "set -e" does nothing inside an "if"
  ( set -e; b_$l ) > $BLD/$l.log 2>&1 & if wait $!; then echo "OK   $l $(( $(date +%s)-s ))s"; continue; fi
  echo "FAIL $l"; grep -n "error:\|ERROR\|undefined symbol" $BLD/$l.log | head -30; tail -${TAILN:-15} $BLD/$l.log; exit 1
done
