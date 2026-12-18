"""A household that has used the app for years, to see how the app ages: the data repeated in blocks of 8 weeks (then play it N * 56 days ahead).
Used by the kit's speed check (wbw_check.py) and by perf.py. On its own: python3 test/grow_data.py DATA OUT N. Never commit data."""
import copy, datetime as D, glob, json, os, re, shutil, sys

def grow(seed, n):
    """{coll: {id: data}} → the same household n blocks of 8 weeks later"""
    def sh(s, k):
        def f(m):
            try: return (D.date.fromisoformat(m.group(0)) + D.timedelta(days=56 * k)).isoformat()
            except ValueError: return m.group(0)
        return re.sub(r'20\d\d-\d\d-\d\d', f, s)
    out = copy.deepcopy(seed)
    for c in ('spending', 'checks', 'weeks', 'cardlog', 'moves', 'changelog', 'wise'):
        for i, x in seed.get(c, {}).items():
            s, dt = json.dumps(x), str(x.get('date') or i)
            if not re.match(r'20\d\d', dt) or dt < '2026-10-24': continue
            for k in range(1, n + 1): out[c][sh(i, k) if c == 'weeks' else f'{i}x{k}'] = json.loads(sh(s, k))
    for b in out.get('bills', {}).values():
        if b.get('history'): b['history'] = b['history'] + [json.loads(sh(json.dumps(h), k)) for h in b['history'] for k in range(1, n + 1)]
    return out

if __name__ == '__main__':
    src, to, n = sys.argv[1], sys.argv[2], int(sys.argv[3])
    seed = {os.path.basename(d): {os.path.basename(p)[:-5]: json.load(open(p)) for p in glob.glob(d + '/*.json')} for d in glob.glob(src + '/*')}
    shutil.rmtree(to, ignore_errors=True)
    for c, docs in grow(seed, n).items():
        os.makedirs(f'{to}/{c}', exist_ok=True)
        for i, x in docs.items(): json.dump(x, open(f'{to}/{c}/{i}.json', 'w'))
