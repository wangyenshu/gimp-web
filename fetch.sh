#!/bin/bash
# Gets everything the build needs into $GW: Emscripten, Node 25, the pinned
# sources (checked against sources.sha256), and applies patches/.
set -e
export GW=${GW:?set GW to an empty working directory}; PORT=$(cd "$(dirname "$0")"; pwd)
[ "$PORT" = "$GW/port" ] || { echo "put this directory at \$GW/port"; exit 1; }
mkdir -p "$GW"/{dl,src,prefix/include,prefix/lib/pkgconfig,prefix/share/pkgconfig}; cd "$GW/dl"
while read -r url name; do f=${name:-$(basename "$url")}; [ -f "$f" ] || { curl -fL --retry 3 -o "$f.part" "$url" && mv "$f.part" "$f"; }; done < "$PORT/sources.txt"
sha256sum -c --quiet "$PORT/sources.sha256"
while read -r _ f; do
  n=$(tar tf "$f" | sed -n '1{s,^\./,,;s,/.*,,;p}'); d=$GW/src/$n
  [ -d "$d" ] && continue   # delete a directory to get it back as patched
  rm -rf "$GW/src/.new"; mkdir "$GW/src/.new"; tar xf "$f" -C "$GW/src/.new"
  if [ -f "$PORT/patches/$n.patch" ]; then patch -d "$GW/src/.new/$n" -p1 -s < "$PORT/patches/$n.patch"; fi
  case $n in libcroco-*|librsvg-*|libmypaint-*|mypaint-brushes-*) cp /usr/share/misc/config.{sub,guess} "$GW/src/.new/$n/";; esac # theirs do not know wasm32-emscripten
  mv "$GW/src/.new/$n" "$d"
done < "$PORT/sources.sha256"
rm -rf "$GW/src/.new"
# headers of our own, and two packages of plain data taken from the host
cp "$PORT"/shims/{gw-sse.h,qoi.h} "$PORT/runtime/gwrt.h" "$GW/prefix/include/"
cp /usr/share/pkgconfig/{shared-mime-info,iso-codes}.pc "$GW/prefix/share/pkgconfig/"
if [ -z "$SOURCES_ONLY" ]; then
  [ -d "$GW/emsdk" ] || git clone -q https://github.com/emscripten-core/emsdk "$GW/emsdk"
  "$GW/emsdk/emsdk" install 7.0.5; "$GW/emsdk/emsdk" activate 7.0.5
  npm install --prefix "$GW/node25" node@25.9.0 puppeteer-core@26.3.0
fi
