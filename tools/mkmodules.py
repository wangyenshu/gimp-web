#!/usr/bin/env python3
"""mkmodules.py <workdir> <out.c> <symbol regex> <spec>...
spec: name=obj1,obj2,...   Namespaces each module's objects into <workdir> and
writes the table that the runtime's dlopen() searches.  Prints the new objects."""
import glob, os, re, subprocess, sys
work, out, rx, *specs = sys.argv[1:]
here = os.path.dirname(os.path.abspath(__file__)); rx = re.compile(rx)
sys.path.insert(0, here)
from checksigs import members, prototype, symbols
decl, tabs, mods, objs = [], [], [], []
for n, spec in enumerate(specs):
    name, files = spec.split('=', 1); files = files.split(',')
    d = os.path.join(work, name); pre = 'gwm_' + re.sub(r'\W', '_', name) + '__'
    os.makedirs(d, exist_ok=True)
    for f in glob.glob(d + '/*.o'): os.unlink(f)
    funcs = subprocess.check_output([sys.executable, here + '/wasmsym.py', pre, d, *files], text=True).split()
    keep = [f for f in funcs if rx.fullmatch(f)]
    types = {s: t for o in glob.glob(d + '/*.o') for _, b in members(o) for s, fl, t in symbols(b) if not fl & 0x10}
    decl += [prototype(pre + f, types[pre + f]) for f in keep]
    tabs.append(f'static const GwSym s{n}[] = {{' + ''.join(f'{{"{f}",(void*){pre}{f}}},' for f in keep) + '{0,0}};')
    mods.append(f'{{"{name}",s{n}}},'); objs += sorted(glob.glob(d + '/*.o'))
open(out, 'w').write('typedef struct { const char *name; void *fn; } GwSym;\ntypedef struct { const char *name; const GwSym *syms; } GwMod;\n'
  + '\n'.join(decl + tabs) + '\nconst GwMod gw_modules[] = {' + '\n'.join(mods) + '{0,0}};\n')
print('\n'.join(objs))
