"""Runs funcs over everything the build compiles; writes facts.jsonl."""
import os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from jobs import J
def run(j):
    d, p, a = j; a = [x for x in a if os.path.normpath(os.path.join(d, x)) != p]
    return p, subprocess.run(['./funcs', d, p, *a], capture_output=True, text=True, errors='replace')
pat = sys.argv[1] if len(sys.argv) > 1 else ''; J = [j for j in J if pat in j[1]]; seen = set(); bad = []
with ThreadPoolExecutor(int(os.environ.get('J', 3))) as ex, open('facts.jsonl', 'w') as o:
    for p, r in ex.map(run, J):
        for l in r.stdout.split('\n'):
            if l and hash(l) not in seen: seen.add(hash(l)); o.write(l + '\n')
        if r.returncode: bad.append(p)
print(len(J), 'files read'); print('not readable with this clang:', len(bad), *sorted({os.path.dirname(b) for b in bad})) if bad else None
