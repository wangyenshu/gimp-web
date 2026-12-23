#!/bin/bash
# Packs out/ into dist/: a static site that any web server can host.
set -e; PORT=$(cd "$(dirname "$0")"; pwd); GW=${GW:-$(dirname "$PORT")}
O=${OUTDIR:-$GW/out} D=${DISTDIR:-$GW/dist}; rm -rf "${D:?}"; mkdir -p $D
cp $PORT/web/{index.html,app.js,gw-display.js} $O/{gimp.js,gimp.wasm} $D/
python3 -c 'import sys; from PIL import Image; Image.open(sys.argv[1]).resize((1120, 760), Image.LANCZOS).save(sys.argv[2], quality=86)' $PORT/assets/gimp-splash.png $D/splash.jpg   # for the loading screen
python3 -I - $O/system.img $D <<'X'
import json, os, sys, zlib
src, d = sys.argv[1:]
leb = lambda n: bytes([n]) if n < 128 else bytes([n & 127 | 128]) + leb(n >> 7)
c = zlib.compressobj(9, zlib.DEFLATED, -15); data = c.compress(open(src, 'rb').read()) + c.flush()
body = leb(5) + b'files' + data
open(d + '/files.wasm', 'wb').write(b'\0asm\1\0\0\0' + b'\0' + leb(len(body)) + body)   # one custom section
json.dump({n: os.path.getsize(f'{d}/{n}') for n in ('gimp.wasm', 'files.wasm')}, open(d + '/manifest.json', 'w'))
X
ls -la $D
