#!/usr/bin/env python3
"""Every test in one go, with invented data only (what GitHub runs on each change: .github/workflows/check.yml).

usage: python3 test/all.py code              the database's rules, the sender, and the built files (which must match the source)
       python3 test/all.py kit 2027-03-12T18:00   the whole kit at that Dublin time, on the invented household (or: today)
"""
import datetime, json, os, subprocess, sys, tempfile, zoneinfo
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT); PY = sys.executable
def run(name, *cmd):
    r = subprocess.run(cmd, capture_output=True, text=True); out = r.stdout.strip()
    bad = [x for x in out.split('\n') if x.startswith('FAIL')] + (r.stderr.strip().split('\n')[-12:] if r.returncode else [])
    print(('ok    ' if r.returncode == 0 and not bad else 'FAILED ') + name + ': ' + (out.split('\n')[-1] if out else '')[:200], flush=True)
    for x in bad[:40]: print('   ', x[:600])
    return r.returncode == 0 and not bad
what = sys.argv[1]
if what == 'code':
    sql = [f'supabase/{f}' for f in sorted(os.listdir('supabase')) if f.endswith('.sql')]; base = [f for f in sql if not f.startswith(('supabase/004', 'supabase/006', 'supabase/008'))] + ['supabase/008_cheers.sql']
    ok = [run('the built files match the source', 'bash', '-c', f'{PY} tools/build.py && git diff --exit-code --stat -- index.html import.html')]
    ok += [run(t, 'node', f'test/{t}_test.mjs', *base) for t in ('rls', 'answers', 'push', 'years')]
    ok += [run('watch', 'node', 'test/watch_test.mjs', *base[:-1], 'supabase/006_watch.sql', 'supabase/008_cheers.sql'), run('webpush', 'node', 'test/webpush_test.mjs'), run('sw', 'node', 'test/sw_test.mjs'), run('smoke', PY, 'test/smoke.py')]
else:
    now = sys.argv[2] if len(sys.argv) > 2 else 'today'
    if now == 'today': now = datetime.datetime.now(zoneinfo.ZoneInfo('Europe/Dublin')).strftime('%Y-%m-%dT07:45')
    T = tempfile.mkdtemp()
    ok = [run('the page', PY, 'tools/build.py', '--page', f'{T}/page.html'), run('the invented household', PY, 'test/household.py', f'{T}/data', '--now', now), run('the kit', PY, 'test/make_kit.py', f'{T}/kit')]
    ok += [run(f'every check at {now}', PY, f'{T}/kit/wbw_check.py', '--page', f'{T}/page.html', '--data', f'{T}/data', '--kit', f'{T}/kit', '--lib', f'{ROOT}/node_modules', '--now', now, '--out', f'{T}/result.json')]
    ok += [os.path.exists(f'{T}/result.json') and all(x['ok'] for x in json.load(open(f'{T}/result.json'))['results'])]
sys.exit(0 if all(ok) else 1)
