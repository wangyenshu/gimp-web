"""The types of all signals, and which one a g_signal_connect() means."""
import collections, json, re, sys
from known import *
norm = lambda t: re.sub(r'\b(const|struct|volatile)\b|\*', '', t).strip().lstrip('_')
snake = lambda c: re.sub(r'(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])', '_', c).lower()
GENERIC = {'gpointer', 'void', 'GObject', 'GTypeInstance', 'gconstpointer', 'GClosure', ''}
UNTYPED = {':v', 'K:v', 'K:i', '?'}   # void (*)(void), GCallback, gpointer
A, P, N, parent, fields, SIG = [], [], [], {}, collections.defaultdict(dict), collections.defaultdict(list)
def letter(g):
    g = re.sub(r'\|\s*G_SIGNAL_TYPE_STATIC_SCOPE', '', g).strip()
    return {'G_TYPE_NONE': '', 'G_TYPE_DOUBLE': 'd', 'G_TYPE_FLOAT': 'f', 'G_TYPE_INT64': 'l', 'G_TYPE_UINT64': 'l'}.get(g, 'i')
def load(path='facts.jsonl'):
    seen = set()
    for l in open(path, errors='replace'):
        r = json.loads(l); k = r[0]
        if k in 'AP':
            key = json.dumps(r[1:3] + r[9:10] + r[14:17] if k == 'A' else r)
            if key not in seen: seen.add(key); (A if k == 'A' else P).append(r)
        elif k == 'N' and str(r[1][:2]) not in seen: seen.add(str(r[1][:2])); N.append(r)
        elif k == 'R': parent[norm(r[1])] = norm(r[2])
        elif k == 'C':
            for n in {norm(r[1]), r[2].lstrip('_')}: fields[n][r[3]] = r[4]
    by = {snake(c).upper(): c for c in parent}
    for r in N:
        a = r[3]; m = re.match(r'^(?:(?:I_|g_intern_static_string) ?\()?"([^"]+)"\)?$', a[0]); nm = m[1].replace('_', '-') if m else '?' + a[0]
        c = re.sub(r'(Class|Interface|Iface)$', '', norm(r[5])); m = re.search(r'\b([A-Z]+)_TYPE_([A-Z0-9_]+)', a[1])
        if m and (c in GENERIC or c[0].islower()): x = m[1] + '_' + m[2]; c = by.get(x) or ''.join(w.capitalize() for w in x.split('_'))
        if r[2] == 'g_signal_newv': e = NEWV.get(nm)
        else: n = int(a[8]) if a[8].isdigit() else len(a) - 9; e = ('i' + ''.join(letter(x) for x in a[9:9 + n]), letter(a[7]) or 'v')
        SIG[nm].append((c, e, r))
    SIG['notify'].append(('GObject', ('ii', 'v'), None))
    for c in set(parent) | {c for v in SIG.values() for c, _, _ in v}: CLASS[snake(c)] = c
CLASS = {}
def ancestors(c):
    out = [c]
    while c in parent and parent[c] != c and len(out) < 40: c = parent[c]; out.append(c)
    return out
def signal(nm, *types):
    """type of signal nm for an instance that could be any of types; None and why if unclear"""
    if not nm: return None, 'signal name made at run time'
    nm = nm.split('::')[0].replace('_', '-'); c = [(a, b) for a, b, _ in SIG.get(nm, []) if b]
    if not c: return None, 'unknown signal ' + nm
    if nm == 'changed' and set(types) & {'GtkEntry', 'GtkSpinButton', 'GtkSearchEntry'}: return ('i', 'v'), ''   # GtkEditable
    if not any(t.startswith('Atk') for t in types): c = [x for x in c if not x[0].startswith('Atk')] or c
    if len({b for _, b in c}) == 1: return c[0][1], ''
    for t in types:
        if t in GENERIC: continue
        up = ancestors(t); d = [(a, b) for a, b in c if a in up or t in ancestors(a)]
        if len({b for _, b in d}) == 1: return d[0][1], ''
        d = sorted((up.index(a), b) for a, b in d if a in up)
        if d: return d[0][1], ''
    return None, 'which class? ' + nm
TEXT = {}
def text(f):
    if f not in TEXT: TEXT[f] = open(f, encoding='latin-1', newline='').read()
    return TEXT[f]
def origin(r, t):
    """class of the expression t, from the cast macros around it or the constructor that made it"""
    t = t.strip()
    while True:
        m = re.match(r'^([A-Z][A-Z0-9_]+) ?\((.*)\)$', t, re.S)
        if not m: break
        c = CLASS.get(m[1].lower()); t = m[2].strip()
        if c and c not in GENERIC and c not in ('GtkWidget', 'GtkContainer'): return c
    m = re.match(r'^([a-z_0-9]+?)(?:_new\w*|_get_default) ?\(', t)
    if m and m[1] in CLASS: return CLASS[m[1]]
    s = text(r[1][0])[max(0, r[1][1] - 6000):r[1][1]]; found = list(re.finditer(r'(?<![\w>.])' + re.escape(t) + r'\s*=\s*([^;=][^;]*);', s))
    if found:
        for w in re.findall(r'\b([a-z][a-z_0-9]+) *\(', found[-1][1]):
            while '_' in w:
                w = w.rsplit('_', 1)[0]
                if w in CLASS and CLASS[w] not in ('GObject', 'GtkWidget'): return CLASS[w]
        m = re.search(r'\b([A-Z]+)_TYPE_([A-Z0-9_]+)', found[-1][1])
        if m: return CLASS.get((m[1] + '_' + m[2]).lower(), '')
    return ''
def via(r):
    """[type] that a function reference gets called through, [] if its own type is all there is, None if unclear"""
    casts = [c[0] for c in r[9] if c[0] not in UNTYPED]
    if casts: return casts, ''
    if r[14] == 'call' and r[15] in TAGS: return [], ''
    t = T.get(f"{r[2]}:{r[1][0].split('/')[-1]}") or T.get(r[2])
    if t and (r[9] or r[14] == 'call' and r[20] == '...'): return [t], ''
    if r[14] == 'call' and r[15] in VARIADIC: return [VARIADIC[r[15]]], ''
    if r[14] == 'call' and re.match(r'^g_signal_handlers?_|^gimp_rectangle_options_disconnect$', r[15]): return [], ''
    if r[14] == 'call' and r[15] == 'babl_conversion_new': return [BABL[r[19][r[16] - 1]]], ''
    if r[14] == 'call' and not r[9] and r[20] == '...' and r[1][0].endswith('.c') and not r[15].startswith('*') and r[15] not in ('g_object_connect', 'g_object_disconnect'): return None, 'variadic ' + r[15]
    if not r[9]: return [], ''
    if r[14:16] == ['init', 'GOptionEntry']: return ['iiii:i'], ''   # GOptionArgFunc
    if r[14] != 'call': return None, ' '.join(map(str, r[14:16]))
    fn, k, args, bare, strs = r[15:20]; own = [norm(p[0]) for p in r[6]] or ['']
    j = lambda e, n, data=True: ([e[0] + ('i:' if data else ':') + e[1]], '') if e else (None, n)
    name = lambda i: strs[i] or (re.search(r'"([^"]+)"', args[i]) or [None, None])[1]
    if fn in ('g_signal_connect_data', 'g_signal_connect_object') and k == 2:
        swapped = 'SWAPPED' in args[-1] or re.search(r'connect_swapped\s*\([^;]*$', text(r[1][0])[max(0, r[1][1] - 500):r[1][1]])
        types = (own[-1] if swapped and len(own) > 1 else '' if swapped else own[0], norm(bare[0]))
        e, n = signal(name(1), *types)
        if not e: e, n = signal(name(1), origin(r, args[0]))
        if not e and n[:5] == 'which':
            u = USUAL.get(n.split()[-1]); return ([u], '') if u else (None, n)
        return j(e, n + ' ' + args[1][:60])
    if (fn, k) in VIA: nm, c = VIA[fn, k]; return j(*signal(nm, c))
    if fn == MONITOR: return ['ii:v'], ''
    if fn in ('gimp_container_add_handler', 'gimp_tree_handler_connect'): return j(*signal(name(1), 'GimpObject', own[0]))
    if fn == 'g_signal_new_class_handler':
        e = {e for c, e, x in SIG[name(0).replace('_', '-')] if x and x[1][0] == r[1][0] and e}; return j(e.pop() if len(e) == 1 else None, 'class handler', False)
    if fn == 'g_signal_override_class_handler': return j(*signal(name(0), own[0]), False)
    return None, f'{fn}() argument {k}'
