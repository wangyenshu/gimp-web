#!/usr/bin/env python3
"""plugins.py <workdir> <table.c> "<libgimp objects>" "<script-fu library objects>" name:dir...
Namespaces libgimp and every plug-in; prints a response file with the objects."""
import glob, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wasmsym import Obj
work, table, lib, sfu, *plug = sys.argv[1:]
lib = [Obj(f) for f in lib.split()]
libnames = set().union(*(o.defined() for o in lib))
out = []
def emit(o, d, i):
    os.makedirs(d, exist_ok=True); p = f'{d}/{i:03d}-{os.path.basename(o.path)}'; o.write(p); out.append(p)
for i, o in enumerate(lib): o.rename(libnames, b'lg_'); emit(o, work + '/lg', i)
mains = []
for spec in plug:
    name, d = spec.split(':', 1); files = sorted(glob.glob(d + '/*.o')) + (sfu.split() if name == 'script-fu' else [])
    objs = [Obj(f) for f in files]; own = set().union(*(o.defined() for o in objs)); pre = b'p_' + name.replace('-', '_').encode() + b'__'
    if b'__main_argc_argv' not in own: sys.exit(f'{name}: no main()')
    for i, o in enumerate(objs):
        o.rename(libnames - own, b'lg_'); o.rename(own, pre); emit(o, f'{work}/p/{name}', i)
    mains.append((name, pre.decode()))
mains.sort()
with open(table, 'w') as f:
    f.write('#include <string.h>\n#include <stdio.h>\n')
    f.write('extern int gimpapp___main_argc_argv (int, char **);\n' + ''.join(f'extern int {p}__main_argc_argv (int, char **);\n' for _, p in mains))
    f.write('static const struct { const char *name; int (*main) (int, char **); } plug[] = {\n' + ''.join(f'  {{ "{n}", {p}__main_argc_argv }},\n' for n, p in mains) + '};\n')
    f.write("""int main (int argc, char **argv) {
  const char *base = strrchr (argv[0], '/');
  base = base ? base + 1 : argv[0];
  if (strstr (argv[0], "/plug-ins/")) {
    for (unsigned i = 0; i < sizeof plug / sizeof *plug; i++)
      if (!strcmp (plug[i].name, base)) return plug[i].main (argc, argv);
    fprintf (stderr, "no such plug-in: %s\\n", argv[0]);
    return 127;
  }
  return gimpapp___main_argc_argv (argc, argv);
}
""")
print('\n'.join(out))
