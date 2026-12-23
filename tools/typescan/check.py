#!/usr/bin/env python3
"""Compares the type of every function whose address is taken with the type it
will be called through. Exits with 1 if anything differs or is unclear."""
import glob, os
from signals import *
S = os.environ['GW'] + '/src/'; bad = []; count = collections.Counter()
SKIP = re.compile(r'/(tests?|examples|demos|tools|app-tools)/|/build/symtab-gimp\.c|/build/modtab\.c|/liblzma/|gl_generated_dispatch')   # not in the program, or generated with the right types; liblzma compares addresses
def where(r): return f"{r[1][0].replace(os.environ['GW'] + '/', '')}:{r[1][2]}"
load(); ui = collections.defaultdict(set)
for f in glob.glob(S + 'gtk-3.24.52/gtk/**/*.ui', recursive=True):
    st = []
    for m in re.finditer(r'<(/?)(object|template)\b([^>]*?)(/?)>|<signal\b([^>]*?)/?>', open(f).read()):
        if m[5] is not None: a = dict(re.findall(r'(\w+)="([^"]*)"', m[5])); ui[a['handler']].add((a['name'], st[-1] if st else ''))
        elif m[1]: st.pop()
        elif not m[4]: a = dict(re.findall(r'([\w-]+)="([^"]*)"', m[3])); st.append(a.get('parent') or a.get('class') or '')
for r in A:
    if SKIP.search(r[1][0]): continue
    if r[14] == 'call' and r[15].startswith('gtk_widget_class_bind_template_callback') and r[2] in ui and r[2] != 'row_activated':
        e = {signal(s, c)[0] for s, c in ui[r[2]]}; t, note = [x and x[0] + 'i:' + x[1] for x in e], 'template signals ' + str(sorted(ui[r[2]]))
        if None in t or len(t) > 1: t = None
    else: t, note = via(r)
    if t is None:
        # void * and back in one typed structure: nothing to compare with
        if r[14] in ('assign', 'op', 'init', 'var', 'CompoundStmt') or r[14] == 'call' and (r[15] == '*create_controller_func' or r[15].startswith('gtk_widget_class_bind_template_callback') and r[2] not in ui): count['stored untyped'] += 1; continue
        if r[14] == 'call' and r[15] in ('qsort', 'g_list_sort'): t = ['ii:i']
        else: bad.append(f'{where(r)}: {r[2]} is {r[4]}, unclear how it is called: {note}'); continue
    if not t: count['typed'] += 1; continue
    if all(x == r[4] for x in t): count['cast, same type'] += 1; continue
    if any(c[1] in CAST_BACK for c in r[9]): count['cast back before the call'] += 1; continue
    bad.append(f'{where(r)}: {r[2]} is {r[4]}, called as {t[-1]}')
for r in P:
    if SKIP.search(r[1][0]) or r[2] in UNTYPED or r[3] in UNTYPED: continue
    if r[5] in CAST_BACK or r[10] == 'call' and f'{r[5]} in {r[11]}' in CAST_BACK: count['cast back before the call'] += 1; continue
    bad.append(f'{where(r)}: {r[7]} is {r[2]}, cast to {r[5]} {r[3]}')
for nm, l in SIG.items():
    for c, e, r in l:
        m = re.search(r'G_STRUCT_OFFSET ?\((\w+), ?(\w+)\)', ' '.join(r[3][:5])) if r else None
        if not m or not e or SKIP.search(r[1][0]): continue
        f = fields.get(m[1].lstrip('_'), {}).get(m[2])
        if f is None: bad.append(f'{where(r)}: no function {m[2]} in {m[1]}')
        elif f != e[0] + ':' + e[1]: bad.append(f'{where(r)}: {m[1]}.{m[2]} is {f}, signal {nm} calls it as {e[0]}:{e[1]}')
        else: count['class functions of signals'] += 1
print(*sorted(set(bad)), sep='\n'); print(dict(count)); print(len(set(bad)), 'mismatches or unclear cases'); sys.exit(bool(bad))
