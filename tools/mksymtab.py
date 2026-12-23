#!/usr/bin/env python3
"""mksymtab.py <out.c> <regex> <archives or objects>...
Writes the sorted name -> address table that g_module_symbol() searches."""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from checksigs import members, prototype, symbols
from wasmsym import LOCAL, UNDEF
out, rx, *files = sys.argv[1:]; rx = re.compile(rx)
found = {n: t for f in files for _, b in members(f) for n, fl, t in symbols(b) if not fl & (UNDEF | LOCAL) and rx.search(n)}
names = sorted(found, key=str.encode)
open(out, 'w').write('\n'.join(prototype(n, found[n]) for n in names)
  + '\ntypedef struct { const char *name; void *symbol; } GwSymbol;\nconst GwSymbol gw_symtab[] = {\n'
  + ''.join(f'{{"{n}",(void*){n}}},\n' for n in names) + f'{{0,0}}}};\nconst unsigned gw_symtab_len = {len(names)};\n')
