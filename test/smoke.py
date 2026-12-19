#!/usr/bin/env python3
"""Week by Week app: checks the app's own parts on the built files (index.html, import.html), with the fake Supabase.
Sign-in, roles (Thiago writes, Rory reads only, a stranger is turned away), an invite link, the account page and
the backup import, and the phone fit of the new screens (375 and 430 px, light and dark).

usage: python3 test/smoke.py [--backup FILE.json] [--shots DIR]
"""
import argparse, json, os, re, sys, threading, http.server, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools')); import build
ap = argparse.ArgumentParser(); ap.add_argument('--backup', default=''); ap.add_argument('--shots', default=''); A = ap.parse_args()
FAKE = open(os.path.join(ROOT, 'test/fake_supabase.js'), encoding='utf-8').read()

# a small made-up household (or the real backup, when given), in the page's own shapes
if A.backup:
    B = json.load(open(A.backup, encoding='utf-8'))
else:
    B = {'app': 'Week by Week', 'kind': 'backup', 'format': 1, 'savedAt': '2026-11-08T18:00:00.000Z',
         'config': {'settings': {'incomeThiago': 300, 'incomeRory': 500, 'transferBills': 390, 'cardWeekly': 100}, 'plan': {'efWeekly': 25}, 'facts': {}, 'advice': {}, 'prep': {}, 'energy': {}, 'health': {}},
         'weeks': {}, 'bills': [{'id': 'rent1', 'name': 'Mortgage', 'amount': 900, 'freq': 'monthly', 'dueDay': 1, 'account': 'bills', 'active': True, 'cat': 'Housing', 'kind': 'debit'}],
         'spending': [{'id': 's1', 'date': '2026-11-07', 'what': 'Aldi', 'amount': 12.5, 'cat': 'Groceries', 'who': 'both', 'paidFrom': 'joint', 'kind': 'need', 'told': 'before'}],
         'cardlog': [], 'wishlist': [], 'changelog': [], 'wise': [], 'checks': [], 'klarna': [], 'loans': [], 'assets': [], 'moves': [], 'compare': [], 'prep': []}
seed = {'config': {k: v for k, v in B['config'].items() if v}, 'weeks': {k: {x: y for x, y in v.items() if x != 'id'} for k, v in B.get('weeks', {}).items()}}
for k, v in B.items():
    if isinstance(v, list): seed[k] = {d['id']: {x: y for x, y in d.items() if x != 'id'} for d in v}

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{srv.server_port}/'
res = []
def check(name, ok, info=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name + (f'  [{str(info)[:240]}]' if info != '' and not ok else ''), flush=True)

with sync_playwright() as p:
    br = p.chromium.launch()
    def open_as(role, path='index.html', width=390, dark=False, hash='', ua=None, init=''):
        ctx = br.new_context(viewport={'width': width, 'height': 860}, color_scheme='dark' if dark else 'light', **({'user_agent': ua} if ua else {}))
        ctx.add_init_script('window.__SEED__ = ' + json.dumps(seed) + '; window.__ROLE__ = ' + json.dumps(role) + ';' + init)
        ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE) else r.abort())     # nothing leaves this machine
        ctx.route('**/app/config.js*', lambda r: r.fulfill(body=FAKE, content_type='text/javascript'))   # the fake Supabase instead of the real one (the later route wins)
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE + path + hash); pg.wait_for_timeout(1200)
        return ctx, pg, errs
    ev = lambda pg, js: pg.evaluate(js)
    gate = lambda pg: ev(pg, "() => { const g = document.getElementById('app-gate'); return g ? g.innerText : ''; }")
    sideways = lambda pg: ev(pg, "() => document.documentElement.scrollWidth > window.innerWidth + 1")
    shot = lambda pg, n: A.shots and pg.screenshot(path=os.path.join(A.shots, n + '.png'), full_page=False)
    if A.shots: os.makedirs(A.shots, exist_ok=True)

    # 0. the app's own styles use names the page never uses, so they can't change a screen of the page
    import re as _re
    css = open(os.path.join(ROOT, 'app/app.css'), encoding='utf-8').read(); page = build.joined()
    ours = {n for n in _re.findall(r'\.([A-Za-z][\w-]*)', _re.sub(r'/\*.*?\*/', '', css, flags=_re.S))} - {'btn', 'bad'}
    clash = sorted(n for n in ours if _re.search(r'(?<![\w-])' + _re.escape(n) + r'(?![\w-])', page))
    check('the app’s own style names never clash with the page’s', not clash and all(n.startswith('app-') for n in ours), clash or sorted(n for n in ours if not n.startswith('app-')))
    # 1. signed out: the sign-in screen, a wrong password, then Thiago signs in
    ctx, pg, errs = open_as('none')
    check('signed out: the sign-in screen shows', 'Sign in' in gate(pg) and 'Password' in gate(pg), gate(pg))
    check('signed out: nothing of ours is loaded', ev(pg, "() => (S.bills || []).length === 0 && !S.db"))
    shot(pg, 'signin-light')
    pg.fill('#gEmail', 'thiago@example.test'); pg.fill('#gPass', 'wrong-password'); pg.click('.app-form button[type=submit]'); pg.wait_for_timeout(500)
    check('a wrong password is refused with a clear line', 'don’t match' in gate(pg), gate(pg))
    pg.fill('#gPass', 'test-password-1'); pg.click('.app-form button[type=submit]'); pg.wait_for_timeout(1200)
    check('Thiago signs in: the sign-in screen goes', gate(pg) == '', gate(pg))
    check('Thiago sees his iPhone-look page with our data', ev(pg, "() => S.canWrite && document.documentElement.dataset.look === 'ios' && S.bills.length === %d" % len(seed.get('bills', {}))))
    check('Today draws clean', not any(s in ev(pg, "() => document.getElementById('view').innerText") for s in ['Something went wrong', 'NaN', 'Invalid Date', 'couldn’t reach its data']))
    check('no errors on the page', not errs, errs)
    ctx.close()

    # 2. Thiago writes: set, update, add, delete reach the database and come back to the screen
    ctx, pg, errs = open_as('editor')
    r = ev(pg, """async () => {
      const out = {};
      await S.db.doc('config/settings').update({smokeA: 1}); await new Promise(r => setTimeout(r, 50)); out.update = S.settings.smokeA === 1;
      await S.db.doc('bills/smoke1').set({name: 'Smoke', amount: 1, frequency: 'monthly', dueDay: 2, account: 'bills', active: false}); await new Promise(r => setTimeout(r, 50));
      out.set = S.bills.some(b => b.id === 'smoke1');
      const a = await S.db.collection('wishlist').add({what: 'Smoke', price: 1}); await new Promise(r => setTimeout(r, 50));
      out.add = S.wishlist.some(w => w.id === a.id) && /^[A-Za-z0-9]{20}$/.test(a.id);
      await S.db.doc('bills/smoke1').delete(); await new Promise(r => setTimeout(r, 50)); out.del = !S.bills.some(b => b.id === 'smoke1');
      try { await S.db.doc('bills/nothere').update({a: 1}); out.missing = false; } catch (e) { out.missing = true; }
      out.writes = window.__writes.map(w => w[0]).join(',');
      return out; }""")
    check('Thiago: a change (update) is saved and shows', r['update'], r)
    check('Thiago: a new bill (set) is saved and shows', r['set'], r)
    check('Thiago: a new item (add) gets an id and shows', r['add'], r)
    check('Thiago: a delete is saved and shows', r['del'], r)
    check('Thiago: changing something that isn’t there is refused', r['missing'], r)
    check('the writes went to the database in order', r['writes'] == 'update,set,add,delete', r['writes'])
    TABS = [('today', None), ('week', None), ('pay', None)] + [('money', x) for x in ['', 'balance', 'bills', 'energy', 'debts', 'spending', 'transfers', 'year']] + \
           [('plan', x) for x in ['', 'plan', 'advisor', 'budget', 'compare', 'ready']] + [('settings', x) for x in ['', 'setup', 'rules', 'health', 'history']]
    bad_tabs = []
    for tab, sub in TABS:   # with the app's own stylesheet loaded, every screen still draws as the page does (nothing of ours covers it)
        r = ev(pg, f"""() => {{ S.tab = '{tab}'; S.todayOpen = ''; {f"S.sub.{tab} = '{sub}';" if sub is not None else ''} render();
          const cover = [...document.querySelectorAll('#view *')].filter(e => getComputedStyle(e).position === 'fixed' && !e.closest('.ios-sheet') && e.getBoundingClientRect().height > innerHeight / 2).length;
          return {{cover, title: !!document.querySelector('#view .ios-title h1'), text: document.getElementById('view').innerText.length}}; }}""")
        if r['cover'] or not r['title'] or r['text'] < 40: bad_tabs.append(f'{tab}/{sub}: {r}')
    check('every screen draws normally inside the app (the app’s styles never cover or change a screen)', not bad_tabs, bad_tabs[:4])
    check('Thiago: Settings → Setup draws (backup panel)', 'Backup' in ev(pg, "() => { S.tab = 'settings'; S.sub.settings = 'setup'; render(); return document.getElementById('view').innerText; }"))
    ctx.close()

    # 3. Rory: his report only, and the database refuses every write
    ctx, pg, errs = open_as('viewer')
    check('Rory: he lands on his report (his own look)', ev(pg, "() => !S.canWrite && document.body.classList.contains('rorymode') && document.documentElement.dataset.look === 'classic'"))
    r = ev(pg, """async () => {
      const out = {}, t = async f => { try { await f(); return 'saved'; } catch (e) { return e.code; } };
      out.update = await t(() => S.db.doc('config/settings').update({hack: 1}));
      out.set = await t(() => S.db.doc('config/settings').set({hack: 1}));
      out.add = await t(() => S.db.collection('spending').add({hack: 1}));
      out.del = await t(() => S.db.doc('bills/' + S.bills[0].id).delete());
      out.still = S.bills.length; out.writes = window.__writes.length; return out; }""")
    check('Rory: a change is refused by the database', r['update'] == 'invalid_argument', r)
    check('Rory: a new document is refused', r['set'] == 'invalid_argument' and r['add'] == 'invalid_argument', r)
    check('Rory: a delete is refused and nothing disappears', r['del'] == 'invalid_argument' and r['still'] == len(seed.get('bills', {})), r)
    check('Rory: nothing reached the data', r['writes'] == 0, r)
    check('no errors on Rory’s page', not errs, errs)
    ctx.close()

    # 4. a stranger who somehow has an account is turned away
    ctx, pg, errs = open_as('none')
    pg.fill('#gEmail', 'stranger@example.test'); pg.fill('#gPass', 'test-password-3'); pg.click('.app-form button[type=submit]'); pg.wait_for_timeout(1000)
    check('a stranger is turned away and sees nothing', 'isn’t one of the two' in gate(pg) and ev(pg, "() => !S.db"), gate(pg))
    ctx.close()

    # 5. Rory's invite link: choose a password, then in
    import base64, time
    b64 = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
    ac = b64({'alg': 'HS256', 'typ': 'JWT'}) + '.' + b64({'sub': '00000000-0000-4000-8000-0000000000b2', 'email': 'rory@example.test', 'role': 'authenticated', 'aud': 'authenticated', 'exp': int(time.time()) + 3600}) + '.sig'
    ctx, pg, errs = open_as('none', hash=f'#access_token={ac}&expires_in=3600&refresh_token=r&token_type=bearer&type=invite')
    check('invite link: “choose your password” shows', 'Choose your password' in gate(pg), gate(pg))
    shot(pg, 'invite-light')
    pg.fill('#gNew', 'short'); pg.fill('#gNew2', 'short'); pg.click('.app-form button[type=submit]'); pg.wait_for_timeout(300)
    check('invite link: a short password is refused', '10 characters' in gate(pg), gate(pg))
    pg.fill('#gNew', 'a-good-long-password'); pg.fill('#gNew2', 'a-good-long-password'); pg.click('.app-form button[type=submit]'); pg.wait_for_timeout(1200)
    check('invite link: after the password Rory is in, on his report', gate(pg) == '' and ev(pg, "() => !S.canWrite && document.body.classList.contains('rorymode')"), gate(pg))
    check('invite link: the address is cleaned (no token left in it)', 'access_token' not in pg.url, pg.url)
    ctx.close()

    # 6. the account page: Thiago brings in a backup (two taps); Rory can't
    bk = os.path.join('/tmp', 'wbw_smoke_backup.json'); json.dump(B, open(bk, 'w'))
    ctx, pg, errs = open_as('editor', 'import.html')
    txt = lambda: ev(pg, "() => document.getElementById('app-acct').innerText")
    check('account page: who is signed in', 'Thiago' in txt() and 'Can change everything' in txt(), txt())
    pg.set_input_files('input[type=file]', bk); pg.wait_for_timeout(400)
    check('account page: the file is read and counted', 'in the file' in txt() and 'Replace everything' in txt(), txt())
    shot(pg, 'import-light')
    pg.click('[data-a=go]'); pg.wait_for_timeout(200)
    check('account page: the first tap only asks again', 'Tap again' in txt() and not ev(pg, "() => window.__writes.some(w => w[0] === 'import')"))
    pg.click('[data-a=go]'); pg.wait_for_timeout(800)
    n = sum(1 for v in B['config'].values() if v) + len(B.get('weeks', {})) + sum(len(v) for v in B.values() if isinstance(v, list))
    check('account page: the second tap brings it all in', f'Done: {n} items' in txt(), txt())
    bad = os.path.join('/tmp', 'wbw_smoke_bad.json'); json.dump({'hello': 1}, open(bad, 'w'))
    pg.set_input_files('input[type=file]', bad); pg.wait_for_timeout(300)
    check('account page: a file that isn’t a backup is refused', 'isn’t a Week by Week backup' in txt() and 'Replace everything' not in txt(), txt())
    check('no errors on the account page', not errs, errs)
    ctx.close()
    ctx, pg, errs = open_as('viewer', 'import.html')
    check('account page for Rory: no import, a clear line', 'Only Thiago' in txt() and not ev(pg, "() => !!document.querySelector('input[type=file]')"), txt())
    ctx.close()

    # 7. the new screens fit the phone (small iPhone and Pro Max, light and dark)
    bad = []
    for w in (375, 430):
        for dark in (False, True):
            for path, role in (('index.html', 'none'), ('import.html', 'editor')):
                ctx, pg, errs = open_as(role, path, w, dark)
                if path == 'import.html': pg.set_input_files('input[type=file]', bk); pg.wait_for_timeout(300)
                if sideways(pg): bad.append(f'{path} {w}px {"dark" if dark else "light"}: scrolls sideways')
                if path == 'index.html':
                    icon = ev(pg, "() => document.querySelector('link[rel=apple-touch-icon]').getAttribute('href')")
                    mark = ev(pg, "() => document.querySelector('.app-mark img').currentSrc.split('/').pop()")
                    want = 'icon-dark-180.png' if dark else 'icon-180.png'
                    if icon != want or mark != want: bad.append(f'{"dark" if dark else "light"}: icon {icon}, mark {mark}, wanted {want}')
                if errs: bad.append(f'{path}: {errs[0]}')
                if dark and w == 375: shot(pg, path.split('.')[0] + '-dark')
                ctx.close()
    check('the sign-in and account screens fit the phone (375 and 430 px, light and dark), with the light or dark Four pots icon', not bad, bad)

    # 8. notifications: an iPhone in a Safari tab is told to open the app from the Home Screen; the service worker shows what is pushed
    IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
    ctx, pg, errs = open_as('viewer', ua=IPHONE, init='delete window.PushManager;')   # Safari in a tab has no PushManager
    pg.wait_for_timeout(600); t = ev(pg, "() => document.getElementById('view').innerText")
    check('notifications: Rory on his iPhone in Safari is told to open the app from the Home Screen first', 'Add to Home Screen' in t and 'Turn on for this phone' not in t and not sideways(pg), t[t.find('Notifications'):][:300] if 'Notifications' in t else t[-300:])
    shot(pg, 'rory-notify-install'); ctx.close()
    ctx, pg, errs = open_as('editor')   # the real service worker in a real browser: it registers for the whole app and starts (what it does with a message: test/sw_test.mjs)
    st = ev(pg, "async () => { await navigator.serviceWorker.register('sw.js', {scope: './'}); const r = await navigator.serviceWorker.ready; return {scope: r.scope, active: !!r.active, state: r.active && r.active.state}; }")
    check('the service worker registers for the whole app and starts', st['active'] and st['scope'] == BASE, st)
    check('no errors with the service worker', not errs, errs)
    ctx.close()

    # 9. opening from the last copy on the phone: at once, then what changed since; a change is never worked out from old numbers
    def again(net='', wait=1200):   # close the app and open it again, against the same server
        ev(pg, "net => { __other.keep(); net ? localStorage.setItem('__net', net) : localStorage.removeItem('__net'); }", net) if not pg.is_closed() else None
        pg.reload(); pg.wait_for_timeout(wait)
    ev = lambda pg, js, *a: pg.evaluate(js, *a)
    pill = lambda: ev(pg, "() => (document.getElementById('app-pill') || {}).textContent || ''")
    saved = lambda: ev(pg, "() => new Promise(ok => { const r = indexedDB.open('week-by-week', 1); r.onupgradeneeded = () => r.result.createObjectStore('copy'); r.onsuccess = () => { const q = r.result.transaction('copy').objectStore('copy').get('last'); q.onsuccess = () => { ok(q.result ? {role: q.result.me.role, n: Object.values(q.result.store).reduce((n, s) => n + Object.keys(s).length, 0)} : null); r.result.close(); }; }; })")
    N = sum(len(v) for v in seed.values())
    ctx, pg, errs = open_as('editor', init='window.__COPY__ = true;')
    pg.wait_for_timeout(1200); c = saved(); check('the copy: after opening, everything is kept on the phone, for who is signed in', c and c['role'] == 'editor' and c['n'] == N, [c, N])
    again('slow', 1000)
    r = ev(pg, "() => ({bills: S.bills.length, can: S.canWrite, calls: __calls.length, text: document.getElementById('view').innerText, gate: !!document.getElementById('app-gate')})")
    check('the copy: with a slow connection the numbers are there before the server has answered anything', r['bills'] == len(seed['bills']) and r['can'] and not r['gate'] and r['calls'] == 0 and 'Joint' in r['text'], {**r, 'text': r['text'][:80]})
    check('the copy: meanwhile a small line says from when the numbers are', re.match(r'Updating · numbers from today \d\d:\d\d$', pill()), pill()); shot(pg, 'copy-updating')
    over = ev(pg, "() => { const a = document.getElementById('app-pill').getBoundingClientRect(), b = document.getElementById('iostabs').getBoundingClientRect(); return a.bottom <= b.top && a.left >= 0 && a.right <= innerWidth; }")
    check('the copy: the line sits above the tab bar and fits the screen', over)
    ev(pg, "() => { __net = ''; }"); pg.wait_for_timeout(4500); check('the copy: the line goes once the server has answered', pill() == '', pill())
    ev(pg, "() => { __other.set('spending', 'sNew', {...S.spending[0], id: undefined, what: 'From elsewhere'}); __other.set('bills', S.bills[0].id, {...S.bills[0], id: undefined, amount: 950}); __other.keep(); }"); again()
    r = ev(pg, "() => ({add: S.spending.some(x => x.id === 'sNew'), amt: S.bills[0].amount})"); check('the copy: what changed while the app was closed arrives by itself', r['add'] and r['amt'] == 950, r)
    ev(pg, "() => { __other.del('spending', 'sNew'); }"); again(); check('the copy: what was deleted while the app was closed goes', ev(pg, "() => !S.spending.some(x => x.id === 'sNew')"))
    reads = ev(pg, "() => __calls.filter(x => /GET .*docs/.test(x) && !/updated_at=gte/.test(x) && !/select=coll%2Cid&/.test(x))"); check('the copy: opening asks only for what changed, never for everything again', not reads, reads[:2])
    # a tap made before the server has answered
    SAVE = "async id => { try { await S.db.doc('weeks/2026-11-02').set({note: id}); return 'saved'; } catch (e) { return e.code; } }"
    again('slow', 700); x = ev(pg, SAVE, 'a'); check('a tap before the server has answered waits for it, and is saved when nothing had changed', x == 'saved' and ev(pg, "() => __store.weeks['2026-11-02'].note") == 'a', x)
    pg.wait_for_timeout(300); ev(pg, "() => { __other.set('bills', S.bills[0].id, {...S.bills[0], id: undefined, amount: 970}); }"); again('slow', 700); x = ev(pg, SAVE, 'b')
    check('a tap worked out from old numbers is refused, nothing is saved, and the new numbers are on the screen', x == 'newer' and ev(pg, "() => __store.weeks['2026-11-02'].note") == 'a' and (pg.wait_for_timeout(200), ev(pg, "() => S.bills[0].amount"))[1] == 970, x)
    ev(pg, "() => { __net = ''; }"); x = ev(pg, SAVE, 'c'); check('and the next tap is saved', x == 'saved', x)
    ev(pg, "() => { const e = new Error('x'); e.code = 'newer'; writeErr(e); }"); check('the refused tap says why', 'Newer numbers' in ev(pg, "() => document.getElementById('toast').textContent"))
    # no connection
    pg.wait_for_timeout(1300); again('off', 9000); check('no connection: the app opens with the last numbers and says so', ev(pg, "() => S.bills.length") == len(seed['bills']) and re.match(r'No connection · numbers from today', pill()) and not gate(pg), [pill(), gate(pg)]); shot(pg, 'copy-off')
    x = ev(pg, SAVE, 'd'); check('no connection: a change is refused and what is on the screen goes back to what is saved', x == 'unavailable' and (pg.wait_for_timeout(100), ev(pg, "() => S.weeks['2026-11-02'].note"))[1] == 'c', x)
    ev(pg, "async () => { await backupDownload(); }"); check('no connection: no backup is made from old numbers', 'Couldn’t load' in ev(pg, "() => document.getElementById('toast').textContent"))
    ev(pg, "() => { __net = ''; window.dispatchEvent(new Event('online')); }"); pg.wait_for_timeout(600); check('the connection comes back: the line goes and changes are saved again', pill() == '' and ev(pg, SAVE, 'e') == 'saved', pill())
    # whose copy it is
    pg.wait_for_timeout(1200); again('out'); check('signed out: the copy is never shown', 'Sign in' in gate(pg) and ev(pg, "() => !(S.bills || []).length"), gate(pg))
    check('signed out: nothing stays on the phone', saved() is None, saved())
    pg.fill('#gEmail', 'rory@example.test'); pg.fill('#gPass', 'test-password-2'); pg.click('.app-form button[type=submit]'); pg.wait_for_timeout(2600); c = saved()
    check('another account on the same phone: it sees its own view and the copy becomes its own', c and c['role'] == 'viewer' and ev(pg, "() => !S.canWrite && document.body.classList.contains('rorymode')"), c)
    check('no errors on the page with the copy', not errs, errs); ctx.close()
    ctx, pg, errs = open_as('editor', init='window.__COPY__ = true;'); pg.wait_for_timeout(1200);
    pg.goto(BASE + 'import.html'); pg.wait_for_timeout(900); pg.click('[data-a=out]'); pg.wait_for_timeout(900); check('signing out deletes the copy from the phone', saved() is None, saved()); ctx.close()
    ctx, pg, errs = open_as('editor', init='window.__COPY__ = true;'); pg.wait_for_timeout(1200); ev(pg, "() => localStorage.setItem('__gone', '1')"); pg.reload(); pg.wait_for_timeout(2500)
    check('an account that isn’t one of us any more: the copy is deleted and the app closes', 'isn’t one of the two' in gate(pg), gate(pg)); check('…and nothing stays on the phone', saved() is None, saved()); ctx.close()
    ctx, pg, errs = open_as('editor', init="window.__COPY__ = true; indexedDB.open = () => ({});"); pg.wait_for_timeout(1500)
    check('a phone that can’t read its copy opens the old way', gate(pg) == '' and ev(pg, "() => S.bills.length") == len(seed['bills']), gate(pg)); ctx.close()

    br.close()
srv.shutdown()
print(f'\n{sum(res)} of {len(res)} passed'); sys.exit(0 if all(res) else 1)
