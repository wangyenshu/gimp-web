#!/usr/bin/env python3
"""Namespace the global symbols of relocatable wasm objects.

  wasmsym.py <prefix> <outdir> <in.o>...

Every strong global defined by the group is renamed to <prefix>sym, in its
definition and in every reference from the same group.  This is what
`objcopy --prefix-symbols` would do if it supported wasm.  Prints the renamed
function symbols, one per line.  (Object format: WebAssembly/tool-conventions,
Linking.md.)

  wasmsym.py <prefix> <outdir> <in.o>... --names-from <in.o>...

limits the renaming to symbols defined by the listed objects."""
import os, sys
UNDEF, WEAK, LOCAL, EXPLICIT, ABS = 0x10, 1, 2, 0x40, 0x200

def leb(b, p):
    r = s = 0
    while True:
        x = b[p]; p += 1; r |= (x & 0x7f) << s; s += 7
        if not x & 0x80: return r, p
def enc(v):
    o = bytearray()
    while True:
        x = v & 0x7f; v >>= 7
        if v: o.append(x | 0x80)
        else: o.append(x); return bytes(o)
def name(b, p):
    n, p = leb(b, p); return bytes(b[p:p+n]), p + n

class Obj:
    def __init__(self, path):
        self.path = path; b = self.b = open(path, 'rb').read()
        assert b[:4] == b'\0asm', path
        self.sections = []; self.imports = {0: [], 1: [], 2: [], 3: [], 4: []}; self.link = None
        p = 8
        while p < len(b):
            sid = b[p]; size, q = leb(b, p + 1)
            self.sections.append([sid, q, q + size])
            if sid == 2: self.read_imports(q)
            if sid == 0:
                n, r = name(b, q)
                if n == b'linking': self.link = len(self.sections) - 1; self.read_linking(r, q + size)
            p = q + size
    def read_imports(self, p):
        b = self.b; n, p = leb(b, p)
        for _ in range(n):
            _, p = name(b, p); f, p = name(b, p); k = b[p]; p += 1
            if k == 0: _, p = leb(b, p); self.imports[0].append(f)
            elif k in (1, 2):
                if k == 1: p += 1
                fl, p = leb(b, p); _, p = leb(b, p)
                if fl & 1: _, p = leb(b, p)
                self.imports[k].append(f)
            elif k == 3: p += 2; self.imports[3].append(f)
            elif k == 4: p += 1; _, p = leb(b, p); self.imports[4].append(f)
            else: raise SystemExit(f'{self.path}: import kind {k}')
    def read_linking(self, p, end):
        b = self.b; self.version, p = leb(b, p); self.subs = []; self.syms = None
        while p < end:
            t = b[p]; size, q = leb(b, p + 1)
            if t == 8:
                n, r = leb(b, q); self.syms = []
                for _ in range(n):
                    kind = b[r]; fl, r = leb(b, r + 1); s = {'k': kind, 'f': fl, 'n': None}
                    if kind in (0, 2, 4, 5):          # function, global, event, table
                        idx, r = leb(b, r); s['i'] = idx
                        if not fl & UNDEF or fl & EXPLICIT: s['n'], r = name(b, r)
                        else:
                            s['imp'] = self.imports[{0: 0, 2: 3, 4: 4, 5: 1}[kind]][idx]
                    elif kind == 1:                   # data
                        s['n'], r = name(b, r); a = r
                        if not fl & UNDEF:
                            for _ in range(3): _, r = leb(b, r)
                        s['rest'] = bytes(b[a:r])
                    elif kind == 3: s['i'], r = leb(b, r)
                    self.syms.append(s)
                self.subs.append((8, None))
            else: self.subs.append((t, bytes(b[q:q+size])))
            p = q + size
    def defined(self):
        return {s['n'] for s in self.syms or [] if s['k'] in (0, 1) and s['n'] and not s['f'] & (UNDEF | WEAK | LOCAL)}
    def functions(self):
        return {s['n'] for s in self.syms or [] if s['k'] == 0 and s['n'] and not s['f'] & (UNDEF | WEAK | LOCAL)}
    def rename(self, names, prefix):
        for s in self.syms or []:
            if s['k'] not in (0, 1) or s['f'] & LOCAL: continue
            cur = s['n'] if s['n'] is not None else s.get('imp')
            if cur in names:
                s['n'] = prefix + cur
                if s['f'] & UNDEF and s['k'] == 0: s['f'] |= EXPLICIT
    def write(self, path):
        o = bytearray(self.b[:8])
        for i, (sid, a, e) in enumerate(self.sections):
            body = self.b[a:e]
            if i == self.link:
                out = bytearray(enc(7) + b'linking' + enc(self.version))
                for t, data in self.subs:
                    if t == 8:
                        d = bytearray(enc(len(self.syms)))
                        for s in self.syms:
                            d.append(s['k']); d += enc(s['f'])
                            if s['k'] in (0, 2, 4, 5):
                                d += enc(s['i'])
                                if not s['f'] & UNDEF or s['f'] & EXPLICIT: d += enc(len(s['n'])) + s['n']
                            elif s['k'] == 1: d += enc(len(s['n'])) + s['n'] + s['rest']
                            elif s['k'] == 3: d += enc(s['i'])
                        data = bytes(d)
                    out.append(t); out += enc(len(data)) + data
                body = bytes(out)
            o.append(sid); o += enc(len(body)) + body
        open(path, 'wb').write(o)

if __name__ == '__main__':
    prefix, outdir, *files = sys.argv[1:]
    # --names-from a.o b.o: rename only what these define, in all objects
    donors = []
    if '--names-from' in files:
        i = files.index('--names-from'); files, donors = files[:i], files[i+1:]
    prefix = prefix.encode(); os.makedirs(outdir, exist_ok=True)
    objs = [Obj(f) for f in files]
    names = set().union(*(o.defined() for o in objs if not donors or o.path in donors))
    funcs = sorted(set().union(*(o.functions() for o in objs)))
    for i, o in enumerate(objs):
        o.rename(names, prefix); o.write(os.path.join(outdir, f'{i:03d}-' + os.path.basename(o.path)))
    sys.stdout.write('\n'.join(f.decode() for f in funcs) + '\n')
