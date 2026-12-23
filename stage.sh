#!/bin/bash
# Assembles the read-only system image out/system.img.
set -e; source $(dirname $0)/env.sh; S=$GW/stage/root; OUT=$GW/out
rm -rf "${GW:?}/stage/root"; mkdir -p $S/usr/{share,lib,bin} $S/etc $S/tmp $S/home/user/{Pictures,.config,.cache}
P=$PREFIX/share
cp -r $P/gimp $S/usr/share/; cp -r $P/mypaint-data $S/usr/share/; cp -r $PREFIX/etc/gimp $S/etc/; mkdir $S/etc/fonts; cp $PREFIX/etc/fonts/fonts.conf $S/etc/fonts/; mkdir $S/etc/fonts/conf.d; for f in $PREFIX/etc/fonts/conf.d/*.conf; do cp $PREFIX/share/fontconfig/conf.avail/$(basename $f) $S/etc/fonts/conf.d/; done; cp -r $P/fontconfig $S/usr/share/
rm -rf $S/usr/share/gimp/3.0/file-raw
# modules: only their names matter, the code is linked in (runtime/gwdl.c)
for d in babl-0.1 gegl-0.4; do mkdir -p $S/usr/lib/$d; for f in $PREFIX/lib/$d/*.so; do : > $S/usr/lib/$d/$(basename $f); done; cp $PREFIX/lib/$d/*.json $S/usr/lib/$d/ 2>/dev/null || true; done
mkdir -p $S/usr/lib/gimp/3.0/{modules,plug-ins,environ,interpreters}
for f in $PREFIX/lib/gimp/3.0/modules/*.so; do : > $S/usr/lib/gimp/3.0/modules/$(basename $f); done
# plug-ins: one multi-call program, dispatched on the file name
[ -f $BLD/plugin-names ] && while read n; do mkdir -p $S/usr/lib/gimp/3.0/plug-ins/$n; echo "see plugins.wasm" > $S/usr/lib/gimp/3.0/plug-ins/$n/$n; chmod +x $S/usr/lib/gimp/3.0/plug-ins/$n/$n; done < $BLD/plugin-names
[ -d $PREFIX/lib/gimp/3.0/environ ] && cp $PREFIX/lib/gimp/3.0/environ/*.env $S/usr/lib/gimp/3.0/environ/ 2>/dev/null || true
# SVG support for GdkPixbuf
mkdir -p $S/usr/lib/gdk-pixbuf-2.0; cat > $S/usr/lib/gdk-pixbuf-2.0/loaders.cache <<'X'
"/usr/lib/gdk-pixbuf-2.0/libpixbufloader-svg.so"
"svg" 6 "gdk-pixbuf" "Scalable Vector Graphics" "LGPL"
"image/svg+xml" "image/svg" "image/svg-xml" "image/vnd.adobe.svg+xml" "text/xml-svg" "image/svg+xml-compressed" ""
"svg" "svgz" "svg.gz" ""
" <svg" "*    " 100
" <!DOCTYPE svg" "*             " 100

X
: > $S/usr/lib/gdk-pixbuf-2.0/libpixbufloader-svg.so
# schemas, MIME types, fonts, icons
mkdir -p $S/usr/share/glib-2.0/schemas $S/usr/share/mime $S/usr/share/fonts $S/usr/share/icons/hicolor $S/usr/share/icons/Adwaita
glib-compile-schemas --targetdir=$S/usr/share/glib-2.0/schemas $P/glib-2.0/schemas
cp /usr/share/mime/{mime.cache,globs2,magic,subclasses,aliases,generic-icons,icons} $S/usr/share/mime/
cp /usr/share/fonts/truetype/dejavu/DejaVuSans{,-Bold}.ttf /usr/share/fonts/truetype/liberation/Liberation{Sans,Serif,Mono}-*.ttf $S/usr/share/fonts/
cp $PORT/assets/fonts/*.ttf $S/usr/share/fonts/ # emoji and arrows GIMP's dialogs use
find /usr/share/fonts -name 'Cantarell*' -exec cp {} $S/usr/share/fonts/ \;
python3 - $SRC/adwaita-icon-theme-43 $S/usr/share/icons/Adwaita/index.theme <<'X'
import os,sys
src,out=sys.argv[1:]; b=src+'/Adwaita/scalable'; ds=sorted(d for d in os.listdir(b) if os.path.isdir(b+'/'+d))
open(out,'w').write('[Icon Theme]\nName=Adwaita\nComment=Symbolic icons\nInherits=hicolor\nDirectories='+','.join('scalable/'+d for d in ds)+'\n'+''.join(f'[scalable/{d}]\nContext={d.title()}\nSize=16\nMinSize=8\nMaxSize=512\nType=Scalable\n' for d in ds))
X
cp -r $SRC/adwaita-icon-theme-43/Adwaita/scalable $S/usr/share/icons/Adwaita/
printf '[Icon Theme]\nName=Hicolor\nComment=Fallback\nDirectories=48x48/apps\n[48x48/apps]\nSize=48\nType=Threshold\n' > $S/usr/share/icons/hicolor/index.theme
printf '[Settings]\ngtk-font-name=Cantarell 10\ngtk-icon-theme-name=Adwaita\n' > $S/etc/gtk-settings.ini; mkdir -p $S/etc/xdg/gtk-3.0; cp $S/etc/gtk-settings.ini $S/etc/xdg/gtk-3.0/settings.ini
# paths compiled into the binaries
mkdir -p $S$(dirname $PREFIX); ln -s /usr $S$PREFIX
[ -d $PORT/rootfs ] && cp -r $PORT/rootfs/. $S/
mkdir -p $S/home/user/.config/GIMP/3.2/{CrashLog,backups,brushes,curves,dynamics,environ,filters,fonts,fractalexplorer,gfig,gflare,gimpressionist,gradients,icons,interpreters,levels,modules,palettes,patterns,plug-ins,scripts,templates,themes,tmp,tool-options,tool-presets}
du -sh $S/usr/share/* | sort -h | tail -8; python3 -I $PORT/tools/mkimage.py $S $OUT/system.img
