#!/usr/bin/env python3
"""checksigs.py <linker arguments>: function types across object files.

Compares the wasm type under which every object refers to a function with the
type it is defined with.  A direct call with the wrong type traps at run time;
the linker only warns about those, and says nothing when the address is taken.
Takes the same .o, .a, @file, -L and -l arguments as the link; exits with 1 if
anything differs."""
import collections, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wasmsym import UNDEF, LOCAL, leb, name
VT = {0x7f: 'i32', 0x7e: 'i64', 0x7d: 'f32', 0x7c: 'f64', 0x7b: 'v128', 0x70: 'funcref', 0x6f: 'externref', 0x69: 'exnref'}

def symbols(b):
    """yields (name, flags, type) for every function symbol of an object"""
    types, imp, funcs, p = [], [], [], 8
    while p < len(b):
        sid = b[p]; size, q = leb(b, p + 1); end = q + size
        if sid == 1:
            n, q = leb(b, q)
            for _ in range(n):
                assert b[q] == 0x60; q += 1; t = []
                for _ in range(2):
                    k, q = leb(b, q); t.append(tuple(VT[x] for x in b[q:q + k])); q += k
                types.append(tuple(t))
        elif sid == 2:
            n, q = leb(b, q)
            for _ in range(n):
                _, q = name(b, q); f, q = name(b, q); k = b[q]; q += 1
                if k == 0: t, q = leb(b, q); imp.append((f, t))
                elif k == 3: q += 2
                elif k == 4: q += 1; _, q = leb(b, q)
                else:
                    if k == 1: q += 1
                    fl, q = leb(b, q); _, q = leb(b, q)
                    if fl & 1: _, q = leb(b, q)
        elif sid == 3:
            n, q = leb(b, q)
            for _ in range(n): t, q = leb(b, q); funcs.append(t)
        elif sid == 0:
            nm, q = name(b, q)
            if nm == b'linking':
                _, q = leb(b, q)
                while q < end:
                    t = b[q]; size, q = leb(b, q + 1); nxt = q + size
                    if t == 8:
                        n, q = leb(b, q)
                        for _ in range(n):
                            kind = b[q]; fl, q = leb(b, q + 1)
                            if kind in (0, 2, 4, 5):
                                i, q = leb(b, q); s = None
                                if not fl & UNDEF or fl & 0x40: s, q = name(b, q)
                                if kind == 0:
                                    ty = imp[i][1] if i < len(imp) else funcs[i - len(imp)]
                                    yield (s or imp[i][0]).decode(), fl, types[ty]
                            elif kind == 1:
                                _, q = name(b, q)
                                if not fl & UNDEF:
                                    for _ in range(3): _, q = leb(b, q)
                            elif kind == 3: _, q = leb(b, q)
                    q = nxt
        p = end

def members(path):
    b = open(path, 'rb').read()
    if b[:4] == b'\0asm': yield path, b
    if b[:8] != b'!<arch>\n': return
    p, long = 8, b''
    while p + 60 <= len(b):
        n = b[p:p + 16].decode().strip(); size = int(b[p + 48:p + 58]); d = b[p + 60:p + 60 + size]
        if n == '//': long = d
        elif d[:4] == b'\0asm':
            if n[1:].isdigit(): i = int(n[1:]); n = long[i:long.index(b'/', i)].decode()
            yield f'{os.path.basename(path)}({n.rstrip("/")})', d
        p += 60 + size + (size & 1)

def prototype(n, t):
    """a C declaration that has the given wasm type"""
    c = {'i32': 'int', 'i64': 'long long', 'f32': 'float', 'f64': 'double'}
    return f"extern {c[t[1][0]] if t[1] else 'void'} {n} ({', '.join(c[x] for x in t[0]) or 'void'});"

def main(argv):
    args, dirs, files = [], [], []
    for a in argv: args += open(a[1:]).read().split() if a[0] == '@' else [a]
    for a in args:
        if a.startswith('-L'): dirs.append(a[2:])
    for a in args:
        if a.startswith('-l'): files += [f for f in (f'{d}/lib{a[2:]}.a' for d in dirs) if os.path.exists(f)][:1]
        elif a.endswith(('.o', '.a')): files.append(a)
    defs, refs, count = collections.defaultdict(dict), collections.defaultdict(dict), 0
    for f in dict.fromkeys(files):
        for where, b in members(f):
            count += 1
            for n, fl, ty in symbols(b):
                if not fl & LOCAL: (refs if fl & UNDEF else defs)[n].setdefault(ty, where)
    def show(t): return f"({', '.join(t[0])}) -> {', '.join(t[1]) or 'nothing'}"
    bad = 0
    for n in sorted(refs.keys() | defs.keys()):
        d, r = defs.get(n, {}), refs.get(n, {})
        if len(set(d) | set(r)) < 2: continue
        bad += 1; print(f'function type mismatch: {n}')
        for k, m in (('defined', d), ('used', r)):
            for ty, where in m.items(): print(f'  {k} as {show(ty)} in {where}')
    print(f'{count} objects, {len(defs)} functions defined, {bad} with more than one type')
    return bad > 0

if __name__ == '__main__': sys.exit(main(sys.argv[1:]))
