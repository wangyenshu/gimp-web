#!/bin/bash
set -e; source $(dirname $0)/env.sh; source $PORT/link.sh
O=$GW/t/web; S=$GW/stage/test; mkdir -p $O $S/usr/share/fonts $S/etc $S/home/user/.config $S/tmp $S/usr/share/glib-2.0/schemas $S/usr/share/icons $S/usr/bin
emcc $CFLAGS $(pkg-config --cflags gtk+-3.0 | sed 's/-pthread//g') -c $PORT/test-gtk.c -o $BLD/test-gtk.o
L=$(pkg-config --static --libs gtk+-3.0 gmodule-2.0 | sed 's/-pthread//g; s/-sPTHREAD[^ ]*//g; s/-lrt//g')
python3 -I $PORT/tools/mksymtab.py $BLD/symtab-test.c "^(gtk|gdk|g|atk|pango)_.*_get_type$" $PREFIX/lib/lib{gtk-3,gdk-3,gio-2.0,gobject-2.0,atk-1.0,pango-1.0,gdk_pixbuf-2.0}.a; emcc $CFLAGS -c $BLD/symtab-test.c -o $BLD/symtab-test.o
LOPT="-O1 --profiling-funcs" gw_link $O/app.js $BLD/test-gtk.o $BLD/symtab-test.o $L -lbz2
cp -r $PREFIX/etc/fonts $S/etc/ 2>/dev/null || true; cp -r $PREFIX/share/fontconfig $S/usr/share/ 
cp /usr/share/fonts/truetype/dejavu/DejaVuSans.ttf /usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf $S/usr/share/fonts/
glib-compile-schemas --targetdir=$S/usr/share/glib-2.0/schemas $PREFIX/share/glib-2.0/schemas
python3 $PORT/tools/mkimage.py $S $O/root.img; cp $PORT/web/gw-display.js $PORT/test.html $O/; ls -la $O
