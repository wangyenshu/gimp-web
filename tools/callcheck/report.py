#!/usr/bin/env python3
"""report.py <names.json> <log>...: names the functions in callcheck's reports."""
import collections, json, re, sys
N = json.load(open(sys.argv[1])); seen = collections.defaultdict(set)
for f in sys.argv[2:]:
    for c, to, t, is_ in re.findall(r'CALLCHECK (-?\d+)\|(\S+?)\|(-?\d+)\|(\S+)', open(f, errors='replace').read()):
        seen[N.get(t, t), is_, to].add(N.get(c, 'libffi'))
for (t, is_, to), c in sorted(seen.items(), key=lambda x: (sorted(x[1])[0], x[0])):
    print(f"{t} {is_} called as {to} by {', '.join(sorted(c)[:4])}{' ...' if len(c) > 4 else ''}")
print(len(seen), 'functions called through a wrong type'); sys.exit(bool(seen))
