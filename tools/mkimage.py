#!/usr/bin/env python3
"""mkimage.py <staged root> <out.img>: pack a directory tree for gw-display.js."""
import json, os, struct, sys
root, out = sys.argv[1].rstrip('/'), sys.argv[2]
MTIME = 1700000000000
files, blobs, off = [], [], 0
for d, dirs, names in os.walk(root):
    dirs.sort()
    rel = d[len(root):]
    if rel:
        files.append({'p': rel, 'd': 1})
    for x in list(dirs):
        if os.path.islink(os.path.join(d, x)):
            dirs.remove(x); files.append({'p': rel + '/' + x, 'l': os.readlink(os.path.join(d, x))})
    for n in sorted(names):
        p = os.path.join(d, n)
        if os.path.islink(p):
            files.append({'p': rel + '/' + n, 'l': os.readlink(p)}); continue
        s = os.path.getsize(p)
        e = {'p': rel + '/' + n, 's': s, 'o': off}
        if os.access(p, os.X_OK): e['x'] = 1
        files.append(e); blobs.append(p); off += s
meta = json.dumps({'files': files, 'mtime': MTIME}, separators=(',', ':'), ensure_ascii=False).encode()
with open(out, 'wb') as f:
    f.write(struct.pack('<I', len(meta))); f.write(meta)
    for p in blobs: f.write(open(p, 'rb').read())
print(f'{out}: {len(files)} entries, {(4+len(meta)+off)/1e6:.1f} MB')
