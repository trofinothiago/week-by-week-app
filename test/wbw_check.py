#!/usr/bin/env python3
"""Week by Week weekly system check (the app's copy: the page plays through the app's own data connection and the fake Supabase in test/fake_supabase.js; test/make_kit.py builds its mock.js).
Plays the page on a COPY of the live data (in-memory mock database: nothing reaches the real one) and checks that
every screen draws, every connection works and Rory's report and PDF are made.

usage: python3 wbw_check.py --page week-by-week.html --data DATA_DIR --kit KIT_DIR [--lib NODE_MODULES] [--now 2026-11-02T07:45:00] [--out result.json]
DATA_DIR holds one folder per collection (config, bills, cardlog, spending, weeks, checks, moves, wise, loans, klarna, wishlist, assets, changelog)
with one <id>.json per document, exactly as ArtifactData list ... out_dir writes them.
NODE_MODULES must contain jspdf@2.5.1 and html2canvas@1.4.1 (npm install) for the PDF check; without it the PDF check is skipped.
"""
import argparse, glob, json, os, sys, time, datetime, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from grow_data import grow
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--page', required=True); ap.add_argument('--data', required=True); ap.add_argument('--kit', default=os.path.dirname(os.path.abspath(__file__)))
ap.add_argument('--lib', default=''); ap.add_argument('--now', default=''); ap.add_argument('--out', default='result.json'); ap.add_argument('--shots', default='')
A = ap.parse_args()

# ---- build the test page: the live page with the mock database and a copy of the data ----
seed = {}
for d in glob.glob(os.path.join(A.data, '*')):
    if os.path.isdir(d): seed[os.path.basename(d)] = {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob(d + '/*.json')}
for k in ['klarna', 'assets', 'wishlist', 'moves', 'loans', 'wise', 'checks', 'weeks', 'cardlog', 'spending', 'changelog', 'bills', 'brazil']: seed.setdefault(k, {})
html = open(A.page, encoding='utf-8').read()
mock = open(os.path.join(A.kit, 'mock.js'), encoding='utf-8').read()
assert '<body>' in html, 'page has no <body>'
TEST = os.path.join(os.path.dirname(os.path.abspath(A.out)), '_wbw_test.html')
def make(path, docs): open(path, 'w', encoding='utf-8').write(html.replace('<body>', '<body><script>window.__SEED__ = ' + json.dumps(docs) + ';\n' + mock + '</script>', 1))
make(TEST, seed)

NOW = datetime.datetime.fromisoformat(A.now) if A.now else datetime.datetime.now()
iso = lambda d: d.strftime('%Y-%m-%dT%H:%M:%S')
results, notes = [], {}
def check(name, ok, info=''):
    results.append({'name': name, 'ok': bool(ok), 'info': str(info)[:400]}); print(('PASS ' if ok else 'FAIL ') + name + (f'  [{str(info)[:200]}]' if info != '' else ''), flush=True)

TABS = [('today', None), ('week', None)] + [('money', x) for x in ['', 'balance', 'bills', 'energy', 'debts', 'spending', 'transfers', 'year']] + \
       [('plan', x) for x in ['', 'wayout', 'plan', 'budget', 'compare', 'brazil', 'ready']] + [('settings', x) for x in ['', 'setup', 'rules', 'health', 'history']]
# phone fit: nothing past the edge, squeezed into a narrow column, or drawn on top of other text
PROBE = r"""() => {
  const W = document.documentElement.clientWidth, out = [];
  if (document.documentElement.scrollWidth > W + 1) out.push('PAGE scrolls sideways: ' + document.documentElement.scrollWidth);
  const scrollerOf = el => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return p; } return null; };
  const desc = el => (el.className && typeof el.className === 'string' ? el.tagName.toLowerCase() + '.' + el.className.split(' ').join('.') : el.tagName.toLowerCase()) + ' "' + (el.innerText || '').replace(/\s+/g, ' ').slice(0, 60) + '"';
  const root = document.querySelector('.ios-sheet') || document.getElementById('view');
  const seen = new Set();
  for (const el of root.querySelectorAll('*')) {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const sc = scrollerOf(el);
    if (r.right > W + 1 && !sc) { const k = 'EDGE ' + desc(el); if (!seen.has(k)) { seen.add(k); out.push(k + ' right=' + Math.round(r.right)); } }
    if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 2 && !el.matches('.iostabs,.seg,.chips,.ios-quick')) out.push('SCROLLS ' + desc(el) + ' ' + el.scrollWidth + '>' + el.clientWidth);
    // squeezed text: a box with its own text, narrow, many lines
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 2);
    if (own && r.width < 150 && !el.matches('svg *,button,.iostabs *')) {
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3, lines = Math.round(r.height / lh);
      const words = (el.innerText || '').trim().split(/\s+/).length;
      if ((lines >= 3 && r.width < 120 && words >= 3) || (lines >= 4 && words / lines < 3)) out.push('SQUEEZED ' + desc(el) + ' w=' + Math.round(r.width) + ' lines=' + lines);
    }
  }
  // overlapping text: two text boxes drawn on top of each other
  const fixedAnc = el => { for (let p = el; p && p !== document.body; p = p.parentElement) { const ps = getComputedStyle(p).position; if (ps === 'fixed' || ps === 'sticky') return true; } return false; };
  const leaves = [];
  for (const el of root.querySelectorAll('*')) {
    if (el.closest('svg')) continue;
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.fontSize) < 2) continue;
    if (fixedAnc(el) || !(el.innerText || '').trim()) continue;
    { let op = 1; for (let q = el; q && q !== document.body; q = q.parentElement) op *= parseFloat(getComputedStyle(q).opacity); if (op < .05) continue; }
    for (const n of el.childNodes) { if (n.nodeType !== 3 || !n.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(n); const cut = cs.overflowX === 'hidden' ? el.getBoundingClientRect().right : Infinity; for (const q of rg.getClientRects()) { const r = {left: q.left, right: Math.min(q.right, cut), top: q.top, bottom: q.bottom}; if (r.right - r.left > 1 && q.height > 1) leaves.push({el, r}); } }   // a line cut with … ends at its own edge
  }
  for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) {
    const a = leaves[i].r, b = leaves[j].r; if (leaves[i].el === leaves[j].el) continue;
    const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (ox > 3 && oy > 4) { const k = 'OVERLAP ' + desc(leaves[i].el) + ' × ' + desc(leaves[j].el); if (!seen.has(k)) { seen.add(k); out.push(k); } }
  }
  return out;
}"""
# since 18 Dec 2026 most cards are one line that opens with a tap: the kit reads them open (f_layout checks them closed, as they really start)
OPEN = r"""() => { let o = {}; Object.defineProperty(S, 'eOpen', {configurable: true, set: v => { o = v || {}; },
  get: () => new Proxy(o, {get: (t, k) => k in t ? t[k] : window.__closed ? undefined : /^(fold|today):/.test(String(k)) || undefined})});
  let m = kept.v; const keep = x => { const set = x.set.bind(x); x.set = (k, v) => set(k, window.__freeze(v)); m = x; }; Object.defineProperty(kept, 'v', {configurable: true, get: () => m, set: keep}); kept.v = new Map();   // a kept sum is never changed by whoever reads it
  render(); }"""
BAD = ['Something went wrong', 'NaN', 'undefined', 'Invalid Date']

def lib_route(r):
    u = r.request.url
    if A.lib and 'jspdf' in u: return r.fulfill(path=os.path.join(A.lib, 'jspdf/dist/jspdf.umd.min.js'), content_type='text/javascript')
    if A.lib and 'html2canvas' in u: return r.fulfill(path=os.path.join(A.lib, 'html2canvas/dist/html2canvas.min.js'), content_type='text/javascript')
    return r.abort() if u.startswith('http') else r.continue_()

with sync_playwright() as p:
    br = p.chromium.launch()
    pg = br.new_page(viewport={'width': 390, 'height': 900}, reduced_motion='reduce'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.route('**/*', lib_route)
    ev = pg.evaluate; w = lambda ms=400: pg.wait_for_timeout(ms)
    view = lambda: ev("() => document.getElementById('view').innerText")
    rview = lambda: ev("() => { document.querySelectorAll('#view details').forEach(d => d.open = true); return document.getElementById('view').innerText; }")   # Rory's report: each part of the details is one line that opens; read it all open
    def load(t):
        pg.clock.set_fixed_time(iso(t)); pg.goto('file://' + TEST); pg.wait_for_timeout(1000); ev(OPEN)
    def early(t):   # the data goes past this moment (a money check later on payday): it isn't known yet
        ev(f"""async () => {{ const T = new Date('{iso(t)}').toISOString(); for (const c of S.checks.filter(c => (c.at || '') > T)) await S.db.doc('checks/' + c.id).delete(); for (const e of S.cardlog.filter(e => e.type === 'balance' && (e.at || '') > T)) await S.db.doc('cardlog/' + e.id).delete(); }}"""); w(300)
    def at(t): pg.clock.set_fixed_time(iso(t)); ev("() => render()"); w(150)
    def pick(a, v):   # choose from a list that acts on change (the country in Ready)
        ev(f"""() => {{ const x = document.querySelector('select[data-act={a}]'); x.value = {json.dumps(v)}; x.dispatchEvent(new Event('change', {{bubbles: true}})); }}"""); w(500)
    def act(a, **d):
        ev(f"""() => {{ const x = document.createElement('button'); x.dataset.act = {json.dumps(a)}; Object.assign(x.dataset, {json.dumps(d)}); document.getElementById('view').appendChild(x); x.click(); }}"""); w(500)
    def rory_answer(kind, ref, ans, words):   # act as Rory: only his own account can answer (the fake server lets the kit sign in as him)
        ev(f"() => {{ window.__as = 'viewer'; S.canWrite = false; S.canAnswer = true; S.f.ans = {{...(S.f.ans || {{}}), [{json.dumps(ref)}]: {json.dumps(words)}}}; render(); }}")
        act('roryAnswer', k=kind, id=ref, v=ans); w(500)
        out = ev("() => ({err: S.err, view: document.getElementById('view').innerText})")
        ev("() => { window.__as = null; S.canWrite = true; S.canAnswer = false; S.err = ''; render(); }")
        return out
    fit = []
    def sweep(label):
        bad = []
        for tab, sub in TABS:
            ev(f"() => {{ S.tab = '{tab}'; S.todayOpen = ''; {f'S.sub.{tab} = {json.dumps(sub)};' if sub is not None else ''} render(); }}")
            v = view()
            for s in BAD:
                if s in v: bad.append(f'{tab}/{sub}: {s}')
            if ev("() => document.documentElement.scrollWidth > window.innerWidth + 1"): bad.append(f'{tab}/{sub}: scrolls sideways')
            if label == 'now': fit.extend(f'{tab}/{sub}: {x}' for x in ev(PROBE))
        check(f'{label}: all {len(TABS)} sections draw clean', not bad, bad)
        if label == 'now': check('now: every section fits the phone screen (nothing squeezed, overlapping or past the edge)', not fit, fit[:8])
    def step(name, fn):
        try: fn()
        except Exception as e: check(name + ' (ran without error)', False, ''.join(traceback.format_exception_only(type(e), e)).strip())

    # ---- 0. code hygiene: no dead code, no duplicates, no patches (runs on the page's source, no browser) ----
    def f_hygiene():
        import re as _re
        a = html.index('<style>\n') + 8; z = html.index('</style>', a); css = html[a:z]
        s0 = html.index('<script>', z) + 8; s1 = html.rindex('</script>'); js = html[s0:s1]; rest = html[:a] + html[z:]
        # top-level definitions: a line that starts with function/async function/const/let/var NAME
        defs = [(m.group(2), m.start()) for m in _re.finditer(r'(?m)^(?:async\s+)?(function\s*\*?\s*|const\s+|let\s+|var\s+)([A-Za-z_$][\w$]*)', js)]
        names = [n for n, _ in defs]
        dup = sorted({n for n in names if names.count(n) > 1})
        check('code: no function or constant is defined twice (a later copy would silently replace the first)', not dup, dup[:10])
        def end_of(p):   # a definition runs until the next line that starts a new statement at the left edge (closing brackets belong to it)
            for m in _re.finditer(r'\n(?=[^\s}\])])', js[p:]): return p + m.start()
            return len(js)
        starts = sorted(p for _, p in defs) + [len(js)]
        def refs(n, text):   # the name used as itself: not a property like x.name (a spread ...name counts)
            return sum(1 for m in _re.finditer(r'(?<![\w$])' + _re.escape(n) + r'(?![\w$])', text) if not (m.start() and text[m.start() - 1] == '.' and text[max(0, m.start() - 3):m.start()] != '...'))
        dead = []
        for i, (n, p) in enumerate(defs):
            nxt = min([q for q in starts if q > p] or [len(js)])
            body = js[p:min(end_of(p), nxt)]
            if refs(n, js) - refs(n, body) <= 0: dead.append(n)
        check('code: nothing is defined that nothing uses (no dead code left behind by a change)', not dead, dead[:12])
        # the code stays easy to change: small functions (prepAction is a list, one line per button), and no error that nobody ever hears about
        long = [f'{n} {min(end_of(p), min([q for q in starts if q > p] or [len(js)])) - p}' for n, p in defs if js.startswith(('function', 'async function'), p) and n != 'prepAction' and min(end_of(p), min([q for q in starts if q > p] or [len(js)])) - p > 5500]
        check('code: no function is over 5,500 characters (a screen is drawn in parts, each its own function)', not long, long[:8])
        silent = [js[max(0, m.start() - 70):m.end()] for m in _re.finditer(r'catch\s*(?:\(\w*\))?\s*\{\s*\}', js)]
        check('code: no error is swallowed in silence (every catch says or does something)', not silent, silent[:4])
        # CSS: every class is used, no selector twice in the same place, no styles injected from JavaScript
        css2 = _re.sub(r'/\*.*?\*/', '', css, flags=_re.S); rules = []
        def parse(block, ctx=''):
            i = 0
            while i < len(block):
                j = block.find('{', i)
                if j < 0: break
                sel = block[i:j].strip()
                if sel.startswith('@'):
                    d, k = 1, j + 1
                    while d: d += {'{': 1, '}': -1}.get(block[k], 0); k += 1
                    parse(block[j + 1:k - 1], ctx + ' ' + sel); i = k
                else: k = block.find('}', j); rules.append((ctx.strip(), sel)); i = k + 1
        parse(css2)
        twice = sorted({f'{c} {x}'.strip() for c, x in rules if rules.count((c, x)) > 1})
        check('styles: no selector is written twice in the same place (one rule each)', not twice, twice[:8])
        prefixes = set(_re.findall(r'([A-Za-z][\w-]*-)\$\{', rest))   # classes built in code, like c-${...}
        classes = sorted({m for _, x in rules for m in _re.findall(r'\.([A-Za-z_][\w-]*)', x)})
        unused = [c for c in classes if not _re.search(r'(?<![\w.-])' + _re.escape(c) + r'(?![\w-])', rest) and not any(c.startswith(p) for p in prefixes)]
        check('styles: every class in the stylesheet is used by the page', not unused, unused[:12])
        patches = [t for t, pat in [('a <style> written from JavaScript', r'<style>\$\{|<style>[^<]*\{[^<]*</style>'), ('console.log', r'console\.log\('), ('debugger', r'\bdebugger\b'),
                   ('the retired Classic look (S.look)', r'S\.look\b'), ('the retired weekly budgets (kind budget)', r"kind\s*[!=]==\s*'budget'"), ('a patch marker', r'(?i)\b(patch_v?\d|monkey.?patch|_orig[A-Z(])'), ('a condition that can never change (&& false, || true)', r'&&\s*false\b|\|\|\s*true\b'), ('a leftover of the page inside Claude', r'window\.claude|shared store|inside Claude|claude:viewport')] if _re.search(pat, js)]
        check('code: no patch leftovers (styles from JavaScript, console.log, retired features, patch markers)', not patches, patches)
        acts = set(_re.findall(r'data-act="([A-Za-z]\w*)"', js)); missing = sorted(x for x in acts if f"case '{x}'" not in js and not _re.search(r"\b(a|act)\s*===\s*'" + x + "'", js))
        check('code: every button the page draws has an action that handles it', not missing, missing[:10])
        handled = set(_re.findall(r"case '([A-Za-z]\w*)':", js))   # an action no screen can trigger: its name appears nowhere but its own case
        orphan = sorted(x for x in handled if len(_re.findall(r"['\"]" + x + r"['\"]", js)) + len(_re.findall(r'data-act="' + x + '"', js)) < 2)
        check('code: every action the page handles can be reached from a screen (no dead handlers)', not orphan, orphan[:10])
        seenL = {}   # the same long piece of code written twice: it belongs in one shared helper
        for ln in js.split('\n'):
            t = ln.strip()
            if len(t) >= 160 and not t.startswith('//'): seenL[t] = seenL.get(t, 0) + 1
        twiceL = [t[:90] for t, c in seenL.items() if c > 1]
        rep = [x for x in _re.findall(r'=> `(<[^`$]{0,40}(?:\$\{[^{}]*\}[^`$]{0,60}){4,}?)`', js)]
        repT = sorted({x[:90] for x in rep if len(x) >= 140 and rep.count(x) > 1})
        check('code: no long piece of code is written out twice (shared helpers instead)', not twiceL and not repT, (twiceL + repT)[:6])
        SH = {'font': ['font-size', 'font-weight', 'font-family', 'line-height', 'font-style'], 'margin': ['margin-top', 'margin-bottom', 'margin-left', 'margin-right'], 'padding': ['padding-top', 'padding-bottom', 'padding-left', 'padding-right'], 'background': ['background-color'], 'border': ['border-color', 'border-width', 'border-style']}
        over = []
        for m in _re.finditer(r'([^{}]+)\{([^{}]*)\}', css2):
            props = [q.split(':', 1)[0].strip() for q in m.group(2).split(';') if ':' in q]
            over += [f"{m.group(1).strip()[-50:]}: {q}" for q in {q for q in props if props.count(q) > 1}]
            over += [f"{m.group(1).strip()[-50:]}: {sh} then {l}" for sh, ls in SH.items() if sh in props for l in ls if l in props[props.index(sh) + 1:]]
        check('styles: no property is set twice in one rule (no overrides stacked on top)', not over, over[:6])
        notes['codeSize'] = {'bytes': len(html.encode('utf-8')), 'definitions': len(defs), 'cssRules': len(rules)}
    step('hygiene', f_hygiene)

    # ---- 1. the page as it is now ----
    load(NOW)
    notes['version'] = ev("() => typeof APP_VERSION !== 'undefined' ? APP_VERSION : '?'")
    check('page loads and draws', 'Something went wrong' not in view() and ev("() => !!document.getElementById('view')"))
    sc = ev("() => typeof selfCheck === 'function' ? selfCheck() : null"); notes['selfCheck'] = sc
    check('in-page self-check: nothing that needs fixing', sc is not None and sc['st'] != 'bad', [x for x in (sc or {}).get('items', []) if x['st'] == 'bad'])
    scr = ev("() => typeof screenCheck === 'function' ? screenCheck() : null"); notes['screenCheck'] = scr
    check('in-page screen check: every section and Rory\'s report', scr is not None and not scr['bad'], (scr or {}).get('bad'))
    sweep('now')
    ev("() => { S.tab = 'today'; S.todayOpen = ''; render(); }")
    if A.shots: pg.screenshot(path=os.path.join(A.shots, 'today.png'), full_page=True)
    TOAST = "() => { toast('Sent: it arrives in a few seconds'); const t = document.getElementById('toast'), r = t.getBoundingClientRect(), tabs = document.querySelector('.iostabs'), b = tabs ? tabs.getBoundingClientRect() : null; return {clear: !b || r.bottom <= b.top, top: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === t}; }"
    tt = ev(TOAST); check('the toast shows above the tab bar, never under it', tt['clear'] and tt['top'], tt)
    for sheet in ['check', 'log', 'add']:
        ev(f"() => {{ S.tab = 'today'; S.todayOpen = '{sheet}'; render(); }}")
        check(f'Today sheet "{sheet}" opens', ev("() => !!document.querySelector('.ios-sheet')") and not any(s in view() for s in BAD))
    ts = ev(TOAST); check('the toast shows over an open sheet too', ts['top'], ts)
    ev("() => { S.todayOpen = ''; S.tab = 'week'; render(); }")
    check('Week: report for Rory on the page', 'Download PDF' in view() or 'PDF' in view())
    wk = ev("() => { const p = document.querySelector('#view .preview'), d = p && p.closest('details'); return {steps: [...document.querySelectorAll('#view .fold > summary')].map(x => x.querySelector('.chip') ? x.innerText : '').join(' '), folded: !!d && !d.open, old: /The Joint account this week|Monday morning/.test(document.getElementById('view').innerText), screens: document.documentElement.scrollHeight / window.innerHeight}; }")
    check('Week (cleaner): the three steps show at the top, each on its line with its state, Rory’s report is folded behind one tap, the old Joint-only box is gone', all(x in wk['steps'].lower() for x in ['transfers', 'money check', 'report for rory']) and wk['folded'] and not wk['old'], wk)
    ev("() => { document.querySelector('#view .preview').closest('details').open = true; }"); check('Week: the folded report opens and draws', 'What we owe' in view() and not any(s in view() for s in BAD))
    tw = ev("""() => { const ps = [...document.querySelectorAll('#view .panel')], p = ps.find(x => /Transfers/.test(x.querySelector('h2')?.innerText || '')), d = p && p.querySelector('details'), td = ps.find(x => x.querySelector('h2')?.innerText === 'To do today');
      const nav = [...document.querySelectorAll('#iostabs button[data-to]')].map(b => b.dataset.to); S.tab = 'pay'; render(); const routed = S.tab === 'week'; return {folded: !!d && !d.open && !!d.querySelector('[data-act=wkToggle]'), today: !!td && !td.closest('details.fold'), nav, routed}; }""")
    check('Week: what to pay or move today is the first card, open; the transfer list is folded (each is confirmed on its day); Pay is no longer a tab, and its old address opens Week', tw['folded'] and tw['today'] and 'pay' not in tw['nav'] and tw['routed'], tw)
    sy = ev(r"""() => { const keep = S.health; S.health = {...(keep || {}), at: '2026-11-09T07:45:00Z', tests: '150 of 150 checks passed', checks: [{st: 'ok', area: 'Pay', t: 'kit row'}], fixes: [{t: 'kit fix'}],
        suggestions: [{id: 'a', title: 'Kit idea one', status: 'proposed'}, {id: 'b', title: 'Kit idea built', status: 'built'}, {id: 'c', title: 'Kit idea three', status: 'proposed'}]};
      S.tab = 'settings'; S.sub.settings = 'health'; render(); const v = document.getElementById('view'), t = v.innerText, ds = [...v.querySelectorAll('details')];
      const r = {one: /1\. Kit idea one/.test(t), three: /3\. Kit idea three/.test(t), built: t.includes('Kit idea built'), rowHidden: ds.some(d => d.matches('.fold') && d.innerHTML.includes('kit row')), newsFolded: ds.some(d => d.matches('.fold') && /What’s new/.test(d.querySelector('summary').innerText)), selfCheck: t.includes('System health')};
      S.health = {...(keep || {}), suggestions: []}; render(); r.noIdeas = !document.getElementById('view').innerText.includes('Ideas waiting'); S.health = keep; S.tab = 'week'; render(); return r; }""")
    hw = ev("() => { S.tab = 'settings'; S.sub.settings = 'setup'; render(); const t = document.getElementById('view').innerText, r = {gone: !/How it works|What updates on its own/.test(t), setup: t.includes('Save setup') && t.includes('Backup')}; S.tab = 'week'; render(); return r; }")
    check('Setup (cleaner): the two long explanations are gone; the setup form and the backup stay', hw['gone'] and hw['setup'], hw)
    tp = ev("() => { S.tab = 'money'; S.sub.money = 'transfers'; render(); const t = document.getElementById('view').innerText, r = {gone: !/Set up in Revolut and AIB|How money moves between our accounts/.test(t), kept: ['Add money', 'Move money', 'Money to move before a bill', 'Transfers to Brazil'].every(x => t.includes(x))}; S.tab = 'week'; render(); return r; }")
    check('Transfers (cleaner): the set-up table and the money map are gone; Add money, moves, money before a bill and Brazil stay', tp['gone'] and tp['kept'], tp)
    tr5 = ev("""() => { const r = {}; S.tab = 'plan'; render(); r.noTrends = !document.querySelector('[data-act=sub][data-v=trends]');
      S.tab = 'week'; render(); const list = () => [...document.querySelectorAll('#view details')].find(x => /Every money check/.test(x.querySelector('summary').innerText)), d = list(); r.checks = !!d && !d.open;
      for (let i = 0; d && i < 3 && !list().querySelector('.eline'); i++){ const f = [...list().querySelectorAll('.eweek')].find(x => !x.open); if (!f) break; S.eOpen[f.dataset.fold] = true; render(); } r.checks &&= !S.canWrite || !!list().querySelector('[data-act=chkDel]');
      S.tab = 'money'; S.sub.money = 'spending'; render(); r.cats = document.getElementById('view').innerText.includes('Spending by category');
      S.sub.money = 'balance'; render(); r.debt = document.getElementById('view').innerText.includes('Debt at the end of each month') || sortedChecks().length < 2;
      S.tab = 'week'; render(); return r; }""")
    check('Trends (cleaner): gone from Plan; every money check (with Delete) folds into Week, debt by month into Balance, categories into Spending', all(tr5.values()), tr5)
    for wpx in (375, 430):
        pg.set_viewport_size({'width': wpx, 'height': 860})
        l6 = ev("""() => { S.tab = 'plan'; S.sub.plan = 'plan'; render(); const bar = !document.querySelector('[data-act=sub][data-v=million]'), p = [...document.querySelectorAll('#view .panel')].find(x => /^Later/.test(x.querySelector('h2')?.innerText || '')), ds = p ? [...p.querySelectorAll(':scope > details')] : [];
          const closed = ds.length === 3 && ds.every(d => !d.open); ds.forEach(d => d.open = true); const t = p ? p.innerText : ''; return {bar, closed, has: ['Pensions for both of us', 'The gates', 'Our first million'].every(x => t.includes(x))}; }""")
        f6 = ev(PROBE)
        check(f'Plan (cleaner, {wpx}px): €1M leaves the section bar; pensions, investing and the €1M road fold into "Later", and open fitting the phone', l6['bar'] and l6['closed'] and l6['has'] and not f6, {**l6, 'fit': f6[:6]})
    pg.set_viewport_size({'width': 390, 'height': 860}); ev("() => { S.tab = 'week'; render(); }")
    r7 = {}
    for where, sub, v in (('spending', 'spending', 'log'), ('transfers', 'transfers', 'add')):
        r7[where] = ev(f"""() => {{ S.tab = 'money'; S.sub.money = '{sub}'; S.todayOpen = ''; render(); const v = document.getElementById('view'), noForm = !v.querySelector('#f_spend_what, #f_add_amount'), b = v.querySelector('[data-act=todayOpen][data-v={v}]');
          if (!b) return {{noForm, btn: false}}; b.click(); const sh = document.querySelector('.ios-sheet'); const r = {{noForm, btn: true, tab: S.tab, sheet: !!sh && !!sh.querySelector('{'#f_spend_what' if v == 'log' else '#f_add_amount'}')}}; S.todayOpen = ''; S.tab = 'week'; render(); return r; }}""")
    check('Repeated forms (cleaner): Spending and Transfers have no form of their own; their button opens the one Today sheet', all(x['noForm'] and x['btn'] and x['tab'] == 'today' and x['sheet'] for x in r7.values()), r7)
    q8 = ev("""() => { const line = (sub, re) => { S.tab = 'money'; S.sub.money = sub; S.eOpen = {}; S.err = ''; render(); const d = [...document.querySelectorAll('#view > .stack > .fold')].find(x => re.test(x.querySelector('summary b').innerText)); return d ? d.querySelector('summary small')?.innerText || '' : 'missing'; };
        const r = {};
        const kl = S.klarna, as = S.assets;
        S.klarna = []; S.assets = []; r.klNone = line('debts', /Klarna/); r.asNone = line('balance', /Long-term things/);
        S.klarna = [{id: 'kitkl', what: 'Kit phone', total: 300, n: 3, date: iso(today()), first: iso(today()), who: 'thiago'}]; r.klBusy = line('debts', /Klarna plans/);
        S.assets = [{id: 'kitas', name: 'Kit pension', kind: 'pension', value: 1000, date: iso(today()), side: 'own'}]; r.asBusy = line('balance', /Long-term things/);
        S.klarna = kl; S.assets = as;
        r.br = line('transfers', /Transfers to Brazil/);
        S.tab = 'week'; render(); return r; }""")
    check('Quiet cards: Klarna, Long-term things and Brazil are one line like every other, and the line says what is in it', q8['klNone'] == 'None running' and q8['klBusy'].startswith('€') and 'still to pay' in q8['klBusy'] and q8['asNone'] == q8['asBusy'] == 'The home, pensions, money abroad' and ('logged' in q8['br'] or 'none yet' in q8['br']), q8)
    cb = ev("""() => { const bl = S.bills, d2 = addDays(today(), -2); S.bills = bl.concat([{id: 'kitcardbill', name: 'Kit card bill', account: 'card', amount: 22.14, freq: 'monthly', dueDay: d2.getDate(), active: true, cat: 'Apps & cloud'}]);
        S.f.chk = {...(S.f.chk || {}), date: iso(today()), card: '1000'}; S.tab = 'week'; render(); const I = cardPendItems('chk'), it = I.buys.find(x => /Kit card bill/.test(x.n));
        const r = {listed: !!it, shown: document.getElementById('view').innerText.includes('Kit card bill')}; if (it){ S.f.chk['p_' + it.id] = true; r.owed = cardOwedFrom('chk', 'card').owed; }
        S.bills = bl; S.f.chk = {date: iso(today())}; render(); return r; }""")
    check('Money check: a bill charged to the card in the last 7 days (Claude) can be ticked as still pending, and counts in what we really owe', cb.get('listed') and cb.get('shown') and abs(cb.get('owed', 0) - 1022.14) < .005, cb)
    jt = ev(r"""() => { S.tab = 'today'; S.todayOpen = ''; render(); const J = jointShow(weekStartOf(today())), w = jointWait(J), wo = !!woNow(), fm = wo ? m0 : money, before = !!route() && /until payday/.test(document.querySelector('#view .ios-hero .hn').innerText);   // with the way out running, the Joint is the hero's first figure, in whole euros
        const tileT = wo && !before ? ([...document.querySelectorAll('#view .ios-hero .hs button')].find(b => /Joint/.test(b.innerText)) || {innerText: ''}).innerText : document.querySelector('#view .ios-hero .hn').innerText;
        const r = {wo, wait: w, tile: tileT.replace(/\s+/g, ' '), now: J.now, still: J.still, v: J.v}, real = J.now != null, free = v => v < -.005 ? fm(-v) + ' short' : fm(v) + ' free', T = tileT.replace(/\s+/g, ' ');
        r.ok = before ? T.includes(money(J.now)) && T.includes(money(route().left)) && J.now < route().left : !real ? !T.includes('In the Joint now') : T.includes('In the Joint now') && T.includes(fm(J.now)) && (w ? T.includes(fm(Math.abs(J.after))) && /after payday/.test(T) : J.still > .005 ? T.includes(free(J.v) + ' after ' + fm(J.still) + ' for the shop') : T.includes(free(J.v)));
        S.canWrite = false; S.tab = 'week'; render(); const rv = document.getElementById('view').innerText; r.rory = !real || (/in the joint now/i.test(rv) && rv.includes(m0(J.now)) && (w ? /after payday/i.test(rv) : J.still > .005 ? /for the shop/.test(rv) : true)); S.canWrite = true; render(); return r; }""")
    check('Joint tile: always the money really in the Joint now (on Today’s top, or its first figure while the way out runs); before payday what will be free after it (or, with a route ahead, what it leaves to live on), after payday what the shop still needs and what is free (or short), on Today and in Rory’s report', jt['ok'] and jt['rory'], jt)
    check('System (cleaner): the self-check stays; Claude’s check is one line with the detail folded; only ideas waiting show, keeping their number; What’s new folded', sy['one'] and sy['three'] and not sy['built'] and sy['rowHidden'] and sy['newsFolded'] and sy['selfCheck'] and sy['noIdeas'], sy)
    ev("() => render()")
    ev("() => { S.canWrite = false; render(); }"); rv = rview()
    rfit = ev(PROBE); check("Rory's view fits the phone screen", not rfit, rfit[:8])
    check("Rory's view: the report only, no forms (but the box for his own answers and his notification choices)", not ev("() => [...document.querySelectorAll('#view input, #view select')].some(x => !x.closest('.cmpans, .ntf'))") and not any(s in rv for s in BAD))
    if A.shots: pg.screenshot(path=os.path.join(A.shots, 'rory.png'), full_page=True)
    ev("() => { S.canWrite = true; S.tab = 'week'; render(); }")
    # Rory's report, friendly (asked by Rory, 14 Nov 2026): the answer first, only what matters on page 1, every part of the details one line that opens with a tap; the PDF keeps it all open
    rr = ev("""() => { S.canWrite = false; S.tab = 'week'; S.eOpen = {}; render(); const V = document.getElementById('view'), B = [...V.querySelectorAll('.board')].find(x => x.querySelector('.bk')), tx = B.innerText;   // the report, not the card with a question waiting for his answer above it
        const folds = [...V.querySelectorAll('.bdetail details.bfold')], ws = weekStartOf(today()), D = reportData(ws), owe = potOwed('bills').owe;
        const pdf1 = reportBoard(ws, true, D), pdf2 = reportDetails(ws, true, D), tmp = document.createElement('div'); tmp.innerHTML = pdf1 + pdf2;
        const r = {why: !!B.querySelector('.bwhy') === (trendLight(D.td, D.sig).st !== 'idle'), kpis: B.querySelectorAll('.bk').length, heads: B.querySelectorAll('.bheads li').length - B.querySelectorAll('.bcard:not(:has(.bnext)) h3 + .bheads li').length + B.querySelectorAll('.bgrid .bheads li').length,
          headsN: [...B.querySelectorAll('.bgrid .bcard')].find(c => /Heads-up/.test(c.innerText)).querySelectorAll('li').length, next: /Next 7 days/.test(tx), owe: /What we owe/.test(tx), planLine: /Our plan/.test(tx) && /step \\d of 6/.test(tx),
          oweShown: owe <= .005 || tx.includes('still to put back in the Bills Pocket'), noGrid: !V.querySelector('.bsteps'), nFolds: folds.length, closed: folds.every(d => !d.open),
          titled: folds.every(d => d.querySelector('summary b') && d.querySelector('summary b').textContent.trim().length > 2), ntf: !S.ntf || (!!V.querySelector('details.bfold.ntf') && V.querySelector('details.bfold.ntf').open === (S.ntf.state !== 'on')),
          pdfOpen: !tmp.querySelector('details') && /Money moves/.test(tmp.innerText) && /Purchases/.test(tmp.innerText) && /Each month’s money/.test(tmp.innerText)};
        S.canWrite = true; render(); return r; }""")
    check("Rory's report: the verdict and why first, the four numbers, at most 3 heads-up (money owed back to the Bills Pocket always there), the next 7 days, what we owe and the plan in one line; every detail one line that opens (closed at first; notifications open only while they're off); the PDF has it all open", rr['why'] and rr['kpis'] == 4 and rr['headsN'] <= 3 and rr['next'] and rr['owe'] and rr['planLine'] and rr['oweShown'] and rr['noGrid'] and rr['nFolds'] >= 6 and rr['closed'] and rr['titled'] and rr['ntf'] and rr['pdfOpen'], rr)
    ry = ev("""() => { S.canWrite = false; S.f.rory = {tab: 'year', y: ''}; S.eOpen = {}; render(); const V = document.getElementById('view'), r = {why: !!V.querySelector('.bwhy'), folds: V.querySelectorAll('details.bfold').length, closed: [...V.querySelectorAll('details.bfold')].every(d => !d.open)};
        S.f.rory = {tab: 'week', y: ''}; S.canWrite = true; render(); return r; }""")
    check("Rory's year: one plain sentence first, the details one line each that opens", ry['why'] and ry['folds'] == 3 and ry['closed'], ry)
    if A.lib:
        try:
            pg.click('button[data-act="pdf"]', timeout=5000)
            for _ in range(40):
                if ev("() => window.__saved.length"): break
                w(500)
            check('PDF for Rory is made', ev("() => window.__saved.some(x => /\\.pdf$/.test(x.name))"), ev("() => window.__saved"))
        except Exception as e: check('PDF for Rory is made', False, e)
    else: notes['pdf'] = 'skipped: no PDF libraries given'
    num = lambda js: ev(f"() => {{ const v = {js}; return typeof v === 'number' ? Math.round(v * 100) / 100 : v; }}")
    step('core numbers', lambda: check('core numbers are numbers (Joint, Bills Pocket, card, forecast, review, advisor)', all(isinstance(x, (int, float)) for x in ev("""() => { const ws = weekStartOf(today()), A = dueAdvice(), R = pocketReview(), F = enForecast();
      return [jointStart().v, jointShow(ws).v, pocketStart().v, cardState() ? cardState().bal : 0, A ? A.base.min.v : 0, R && R.safe != null ? R.safe : 0, F ? F.cost : 0, flow().free]; }""")) and bool(ev("() => advisor() && advisor().head"))))

    # ---- 2. a purchase from the Joint account, and undo ----
    def f_purchase():
        load(NOW); j0 = num('jointStart().v')
        ev(f"() => {{ S.f.spend = {{date: '{NOW.date()}', what: 'Kit test shop', amount: '12.34', cat: 'Groceries', paidFrom: 'joint', who: 'both', kind: 'need', told: 'before', note: ''}}; }}"); ev("async () => { await spendSave(); }"); w()
        j1 = num('jointStart().v'); check('purchase from Joint: Joint −€12.34', abs(j0 - 12.34 - j1) < .01, f'{j0} -> {j1}')
        check('a purchase logged after a money check on the same day counts in the next money check', ev("() => { const c = sortedChecks().filter(chkComplete).pop(); if (!c || !c.at) return true; return flowRows(addDays(pd(c.date), -1), today(), 0, {sA: c.at, sZ: new Date(Date.now() + 6e4).toISOString()}).some(x => x.name === 'Kit test shop'); }"))
        check('purchase shows in the week and the report', ev("() => weekSpending(weekStartOf(today())).some(x => x.what === 'Kit test shop')"))
        sid = ev("() => S.spending.find(x => x.what === 'Kit test shop').id"); act('spendDel', id=sid); act('spendDel', id=sid)
        check('deleting it puts Joint back', abs(num('jointStart().v') - j0) < .01)
    step('purchase', f_purchase)

    # ---- 2b. the quick check: after an entry, the accounts it changed, against the bank ----
    def f_quick():
        load(NOW); Q = "() => { const q = document.querySelector('.ios-qc'); return q ? q.innerText : ''; }"
        check('Quick check: nothing is asked before an entry', ev(Q) == '')
        j0, v0, n0 = num('jointStart().v'), num('vaultStart().v'), ev("() => S.changelog.length")
        ev(f"() => {{ S.f.spend = {{date: '{NOW.date()}', what: 'Kit quick', amount: '5', cat: 'Groceries', paidFrom: 'joint', who: 'both', kind: 'need', told: 'before', note: ''}}; }}"); act('spendSave')
        t = ev(Q); check('Quick check: a purchase asks about the Joint only, at what it should hold now', 'Joint' in t and 'Vault' not in t and 'Bills Pocket' not in t and ev(f"() => document.querySelector('.ios-qc .qr b').textContent === money({j0 - 5})"), t)
        act('qcOpen'); ev(f"() => {{ S.f.qc = {{joint: String({j0 - 5 - 4.5:.2f})}}; render(); }}")
        check('Quick check: a lower real amount says what isn’t logged', '€4.50 left' in ev(Q), ev(Q))
        ev("() => document.querySelector('[data-act=qcFix]').click()"); w(300)
        check('Quick check: “Log a purchase” opens the form with the missing amount and account', ev("() => S.todayOpen === 'log' && S.f.spend.amount === '4.50' && S.f.spend.paidFrom === 'joint'") and ev(Q) == '')
        ev("() => { S.todayOpen = ''; render(); }")
        ev(f"() => {{ S.f.mv = {{date: '{NOW.date()}', from: 'joint', to: 'vaults', amount: '3', note: 'kit quick', kind: 'extra', bill: ''}}; }}"); act('mvSave')
        check('Quick check: a move asks about both accounts, and the Vault holds it', all(x in ev(Q) for x in ('Joint', 'Vault')) and abs(num('vaultStart().v') - v0 - 3) < .01, ev(Q))
        n1 = ev("() => S.changelog.length"); act('qcOk'); check('Quick check: “It matches” closes it and writes nothing', ev(Q) == '' and ev("() => S.changelog.length") == n1)
        ev("() => { S.canWrite = false; S.qc = {from: {joint: 0}, day: iso(today())}; render(); }"); check('Quick check: Rory never sees it', ev(Q) == ''); ev("() => { S.canWrite = true; S.qc = null; render(); }")
        for x in ev("() => S.moves.filter(m => m.note === 'kit quick').map(m => m.id)"): act('mvUndo', id=x)
        sid = ev("() => S.spending.find(x => x.what === 'Kit quick').id"); act('spendDel', id=sid); act('spendDel', id=sid)
        check('Quick check: undoing it all leaves every account as it was', abs(num('jointStart().v') - j0) < .01 and abs(num('vaultStart().v') - v0) < .01)
        ev("() => { S.tab = 'money'; S.sub.money = ''; render(); }"); act('qcAll'); ok2 = "() => !!document.querySelector('.ios-qc [data-act=qcOk]')"
        check('Compare with the banks: every account, with a button to confirm', ev(ok2) and ev("() => document.querySelectorAll('.ios-qc .qr').length === Object.values(accNow()).filter(v => v != null).length"), ev(Q))
        act('qcOpen'); none = ev(ok2); ev("() => { S.f.qc = {joint: accNow().joint.toFixed(2)}; render(); }"); same = ev(ok2); ev("() => { S.f.qc.bills = (accNow().bills + 1).toFixed(2); render(); }"); diff = ev(ok2)
        check('Compare with the banks: typed amounts can be confirmed only when none is different', not none and same and not diff, [none, same, diff])
        act('qcClose')
    step('quick check', f_quick)

    # ---- 2d. the payday route: every transfer in one order, one tap each, and the same money everywhere (28 Dec 2026) ----
    def f_route():
        load(NOW); mon = NOW.date() - datetime.timedelta(days=NOW.weekday()); day = ev("() => iso(cardPayday(weekStartOf(today())))"); T = datetime.datetime.fromisoformat(f'{day}T19:00:00')
        load(T); early(T); due = (T.date() + datetime.timedelta(days=1)).isoformat()
        ev(f"""async () => {{ const at = new Date(Date.now() - 6e4).toISOString();
          await S.db.doc('config/plan').update({{wayOut: {{ref: 'kit', start: '{mon}', steps: 8, cardTo: 80, title: 'kit', agreedOn: '{mon}'}}}}); await S.db.doc('weeks/{mon}').set({{}}); await S.db.doc('weeks/{mon - datetime.timedelta(days=7)}').set({{transfers: {{rory: true, thiago: true, bills: true, vaults: true, ef: true}}}});
          for (const m of S.moves.filter(m => m.step || (m.to === 'card' && m.date >= '{mon}'))) await S.db.doc('moves/' + m.id).delete();
          for (const e of S.cardlog.filter(e => e.type === 'payment' && e.date >= '{mon}')) await S.db.doc('cardlog/' + e.id).delete();
          for (const x of S.spending.filter(x => x.paidFrom === 'card' && x.date >= '{mon}')) await S.db.doc('spending/' + x.id).delete();
          await S.db.doc('bills/kitgap').set({{name: 'Kit gap', amount: 30, freq: 'annual', anchor: '{due}', account: 'card', vault: true, active: true, kind: 'debit', saved: 12, savedOn: '{mon}', savedAt: at, createdAt: at}});
          await S.db.doc('spending/kitneed').set({{date: '{mon}', what: 'Kit need', amount: 5, cat: 'Groceries', paidFrom: 'card', who: 'both', kind: 'need', told: 'before', at}});
          await S.db.doc('spending/kitwant').set({{date: '{mon}', what: 'Kit want', amount: 3, cat: 'Gaming', paidFrom: 'card', who: 'both', kind: 'planned', told: 'before', at}}); }}"""); w(900)
        G = "() => { const R = route(); return {acc: accNow(), left: R ? R.left : woNow().left, limit: woNow().w.limit, start: R && R.start, steps: R ? R.steps.map(s => ({id: s.id, wsI: s.wsI, from: s.from, to: s.to, amt: s.amt, extra: s.extra, done: s.done})) : null, plan: Object.fromEntries(stepsFor(weekStartOf(today())).map(x => [x.id, x.amount])), step: woCardFor(weekStartOf(today()))}; }"
        a = ev(G); st = a['steps'] or []; ids = [x['id'] for x in st if x['id'] in ('rory', 'thiago', 'bills', 'vaults', 'aib', 'ef') or 'kitgap' in x['id']]; by = {x['id']: x for x in st}
        want = [i for i in ('rory', 'thiago', 'bills', 'vaults', f'due-kitgap-{due}', 'aib', 'ef') if i in ids]
        check('Route: the pays, the bills, what a pot is short of, the bill out of the Vault, the card, then the fund', ids == want and {'bills', 'vaults', 'aib', f'due-kitgap-{due}'} <= set(ids), ids)
        if 'vaults' not in by or 'aib' not in by: return
        fits = ev("() => { const N = woNow(); return N.w.limit + vaultFill().reduce((t, g) => t + g.amt, 0) - N.r.spent >= vaultGaps().reduce((t, g) => t + g.amt, 0); }")   # a week with no money for it leaves the bill short, and says so
        if not fits: check('Route: with no money for it this week, the Vault bill shows short', ev("() => woCover().rows.find(x => x.name === 'Kit gap').ok") is False)
        else: check('Route: a Vault bill with no payday left gets exactly what it’s missing (30 less the 12 it has)', by['vaults']['amt'] >= a['plan']['vaults'] + 18 - .01 and by['vaults']['extra'] >= 18 - .01, by['vaults'])
        room = a['start'] - sum(x['amt'] for x in st if x['from'] == 'Joint')
        check('Route: a need bought on the card is paid back with the week’s payment, a want isn’t, and never with the money to live on', a['step'] - .01 <= by['aib']['amt'] <= a['step'] + 5 + .01 and (by['aib']['amt'] > a['step'] + 4.99 or room <= max(0, a['left']) + .01), [by['aib'], a['step'], room, a['left']])
        ev("() => { S.tab = 'today'; render(); }"); check('Route: Today shows it with one button, and fits the phone', ev("() => document.querySelectorAll('[data-act=routeDone]').length") == 1 and not ev(PROBE), ev(PROBE)[:3])
        ev("() => { S.tab = 'week'; render(); }"); check('Route: Week shows the same next step, never the same transfer twice', ev("() => document.querySelectorAll('[data-act=routeDone]').length === 1 && !document.querySelector('[data-act=stepDone]')") and not ev(PROBE), ev(PROBE)[:3])
        n1 = ev("() => route().steps.filter(s => !s.done).length"); ev("() => { const c = () => document.querySelector('[data-act=routeDone]')?.click(); c(); c(); setTimeout(c, 150); setTimeout(c, 400); }"); w(1300)
        check('Route: tapping Done several times fast confirms one transfer, never the next one', ev("() => route().steps.filter(s => !s.done).length") == n1 - 1, n1)
        for _ in range(12):
            if not ev("() => !!route() && !!document.querySelector('[data-act=routeDone]')"): break
            ev("() => document.querySelector('[data-act=routeDone]').click()"); w(850)
        b = ev(G); d = lambda k: round(b['acc'][k] - a['acc'][k], 2); s = lambda f: round(sum(x['amt'] for x in st if f(x)), 2); name = {'joint': 'Joint', 'bills': 'Bills Pocket', 'vaults': 'Vault', 'ef': 'Emergency fund'}
        off = {k: [d(k), s(lambda x: x['to'] == n) - s(lambda x: x['from'] == n)] for k, n in name.items() if b['acc'][k] is not None and abs(d(k) - s(lambda x: x['to'] == n) + s(lambda x: x['from'] == n)) > .011}
        check('Route: after the last tap every account holds exactly what the route said, and the card owes that much less', b['steps'] is None and not off and abs(d('card') + s(lambda x: x['to'] == 'AIB card')) < .011, [off, d('card'), b['steps']])
        check('Route: doing it doesn’t change the money to live on', abs(b['left'] - a['left']) < .011 or abs(b['limit'] - a['limit']) < .011, [a['left'], b['left'], a['limit'], b['limit']])
        if fits: check('Route: the Vault bill has all its money', ev("() => vaultStatus(S.bills.find(b => b.id === 'kitgap')).est") >= 29.99 and ev("() => !vaultGaps().length"))
        ev(f"async () => {{ for (const [ws, id] of {json.dumps([[x['wsI'], x['id']] for x in st])}) if ((S.weeks[ws].transfers || {{}})[id]) await weekUpdate(ws, {{transfers: {{[id]: false}}}}); }}"); w(900)
        c = ev(G); check('Route: undoing the transfers takes back what went with them too', all(c['acc'][k] is None or abs(c['acc'][k] - a['acc'][k]) < .011 for k in a['acc']) and ev("() => !S.moves.some(m => m.step)"), [a['acc'], c['acc']])
        sh = ev("""() => { const keep = S.spending, d = iso(today()), at = new Date().toISOString(), ws = weekStartOf(today()), one = (id, cat, paidFrom, amount) => ({id, date: d, at, what: id, amount, cat, paidFrom, who: 'both', kind: 'need', told: 'before'});
            const f0 = freeLeft(ws), j0 = jointLeft(ws); S.spending = keep.concat([one('kitcs', 'Groceries', 'card', 20)]); const f1 = freeLeft(ws), stay = j0 - f0 >= 20 && dayDiff(today(), addDays(ws, 6)) > 0;
            S.spending = keep.concat([one('kitbig', 'Other', 'joint', 5000), one('kitcs', 'Groceries', 'card', 20)]); const R = route(), b = R && R.steps.find(s => s.id === 'aib' && !s.done); S.spending = keep; return {f0, f1, stay, back: b ? b.extra : 0, next: !R || !!R.next}; }""")
        check('Route: a shop on the card changes the free money by nothing (bought, but its money goes back to the card), and with no money in the Joint nothing is asked for it', (not sh['stay'] or abs(sh['f0'] - sh['f1']) < .011) and sh['back'] == 0 and sh['next'], sh)
        pay = ev("""() => { const keep = S.checks, c = sortedChecks().filter(x => x.bills != null && x.bills !== '').pop(); S.checks = keep.map(x => x.id === c.id ? {...x, bills: num(x.bills) - pocketStart().v - 3000} : x);
            const R = route(), out = R ? R.steps.filter(s => !s.done && s.from === 'Joint').reduce((t, s) => t + s.amt, 0) : 0, P = R && R.steps.find(s => s.id === 'bills'); const o = {out, start: R && R.start, extra: P ? P.extra : 0, left: R && R.left}; S.checks = keep; return o; }""")
        check('Route: a hole in the Bills Pocket bigger than the week is never ordered from the Joint', pay['start'] is None or pay['extra'] < 1000 and (pay['left'] >= -.011 or a['left'] < 0), pay)
        big = ev("() => { const keep = S.bills; S.bills = keep.map(b => b.id === 'kitgap' ? {...b, amount: 5000} : b); const R = route(), v = R && R.steps.find(s => s.id === 'vaults'), r = woCover().rows.find(x => x.name === 'Kit gap'); const o = {extra: v ? v.extra : 0, ok: r && r.ok}; S.bills = keep; return o; }")
        check('Route: a gap this week’s money can’t fill is never ordered, and the bill still shows short', big['extra'] < 4000 and big['ok'] is False, big)
        ev(f"async () => {{ await S.db.doc('weeks/{mon}').set({{transfers: {{bills: true}}}}); }}"); w(500); at(T + datetime.timedelta(days=7 - T.weekday()))
        lw = ev("() => todoList().find(x => x.act === 'wkLast') || null"); left7 = ev(f"() => stepsFor(pd('{mon}')).filter(x => x.amount > 0 && !['bills', 'aib', 'card'].includes(x.id)).length") + (0 if ev(f"() => !!weekCardPay('{mon}')") else 1); hid = ev("() => { S.tab = 'today'; render(); return !!document.querySelector('#view .route-l'); }");
        check('Route: transfers left unconfirmed last week are said on Monday, the confirmed ones aren’t', bool(lw) and lw['txt'] == f"Confirm last week’s transfers first: {left7} are still open. Until then the balances here aren’t right. One that wasn’t made: save it as 0." and not hid, [lw, left7, hid])
        act('wkLast'); check('Route: its button opens last week', ev(f"() => S.tab === 'week' && S.reportWeek === '{mon}'")); ev("() => { S.reportWeek = null; }"); at(T)
        ev("() => { S.canWrite = false; render(); }"); check('Route: Rory’s view never shows it', ev("() => route() === null && !document.querySelector('[data-act=routeDone]')")); ev("() => { S.canWrite = true; }")
    def f_benefit():   # the benefit's yearly rise: said before it lands, changed with one tap when it lands, never counted as extra money (28 Dec 2026, asked by Thiago)
        load(NOW); mon = NOW.date() - datetime.timedelta(days=NOW.weekday()); T = datetime.datetime.fromisoformat(ev("() => iso(cardPayday(weekStartOf(today())))") + 'T19:00:00'); load(T); early(T)
        frm = (T.date() + datetime.timedelta(days=1)).isoformat()
        ev(f"""async () => {{ await S.db.doc('config/plan').update({{wayOut: {{ref: 'kit', start: '{mon}', steps: 8, cardTo: 80, title: 'kit', agreedOn: '{mon}'}}}}); await S.db.doc('weeks/{mon}').set({{}}); await S.db.doc('weeks/{mon - datetime.timedelta(days=7)}').set({{transfers: {{rory: true, thiago: true, bills: true, vaults: true, ef: true}}}});
          await S.db.doc('config/settings').update({{typeThiago: 'welfare', freqThiago: 'weekly', incomeThiago: 254}}); await S.db.doc('config/facts').set({{...(S.facts || {{}}), illnessBenefit: {{...fact('illnessBenefit'), v: 254, next: {{v: 264, from: '{frm}'}}}}}}); }}"""); w(900)
        if not ev("() => !!payDate('thiago', weekStartOf(today()))"): return
        at(T.replace(hour=8) - datetime.timedelta(days=1)); ev("() => { S.tab = 'today'; render(); }"); v0 = view(); at(T); v1 = view()
        check('Benefit: before and on payday Today says to wait for the first payment at the new amount', all('Don’t change it yet' in v for v in (v0, v1)) and not ev(PROBE), [v1[:200], ev(PROBE)[:3]])
        ev("async () => { await S.db.doc('config/facts').set({...S.facts, illnessBenefit: {...fact('illnessBenefit'), v: 264, next: null}}); }"); w(500)
        check('Benefit: the notice stays when the Sunday review has already moved the new rate in', 'Don’t change it yet' in view())
        for _ in range(3):
            if ev("() => route().next.id === 'thiago'"): break
            act('routeDone', id=ev("() => route().next.id")); w(800)
        v2 = view(); check('Benefit: on payday the pay asks which amount landed, the old one or the new one', all(ev(f"() => money({a} - num(st().keepThiago)) + ' is in'") in v2 for a in (254, 264)) and not ev(PROBE), ev(PROBE)[:3])   # less what he keeps, as every pay
        b = ev("() => ({j: accNow().joint, x: (woExtra() || {left: 0}).left, sent: Object.fromEntries(Object.entries(S.weeks).filter(([k, w]) => (w.transfers || {}).thiago).map(([k, w]) => [k, stepSent(k, transferSteps().find(y => y.id === 'thiago'))]))})")
        w(700); act('benefitDone'); w(900)
        c = ev(f"() => ({{inc: num(st().incomeThiago), j: accNow().joint, x: (woExtra() || {{left: 0}}).left, tick: !!(S.weeks['{mon}'].transfers || {{}}).thiago, note: !!benefitRise(), log: S.changelog.some(l => l.kind === 'settings' && /254.00 → €264.00/.test(l.text)), sent: Object.fromEntries(Object.entries(S.weeks).filter(([k, w]) => (w.transfers || {{}}).thiago && k !== '{mon}').map(([k, w]) => [k, stepSent(k, transferSteps().find(y => y.id === 'thiago'))]))}})")
        keep = ev("() => num(st().keepThiago)")
        check('Benefit: one tap puts the new amount in Setup and confirms the pay at it; past weeks keep theirs and nothing counts as extra money', c['inc'] == 264 and c['tick'] and not c['note'] and c['log'] and (b['j'] is None or abs(c['j'] - b['j'] - 264 + keep) < .011) and abs(c['x'] - b['x']) < .011 and c['sent'] == b['sent'], [b, c])
    def f_oneplan():   # the Way out's three answers, "I need money", and the rule agreed on 28 Dec 2026: Vault money counts as back when each bill has its money by its date
        load(NOW); mon = NOW.date() - datetime.timedelta(days=NOW.weekday()); t = NOW.date().isoformat()
        ev(f"async () => {{ await S.db.doc('config/plan').update({{wayOut: {{ref: 'kit', start: '{mon}', steps: 8, cardTo: 80, title: 'kit', agreedOn: '{mon}'}}}}); }}"); w(600)
        ev("() => { S.tab = 'plan'; S.sub.plan = 'wayout'; render(); }"); v = view()
        need = ev("() => vaultBills().map(b => vaultStatus(b)).filter(v => v.next).reduce((t, v) => t + Math.max(0, v.amt - v.est), 0)"); gap = ev("() => vaultBills().map(b => vaultStatus(b)).filter(v => v.next && v.weekly === 0 && v.atOut < v.amt - .005).reduce((t, v) => t + v.amt - v.atOut, 0)")
        m = lambda x: ev(f"() => money({x})")
        check('One plan: Way out splits what we owe from our own money for the bills, and what comes in by itself from what is missing', ev("() => money(debts().total)") in v and m(round(need, 2)) in v and (need - gap < .01 or m(round(need - gap, 2)) in v) and 'The next paydays' in v and 'The whole road' in v and not ev(PROBE), [need, gap, ev(PROBE)[:3]])
        check('One plan: this week’s payday says the same money to live on as Today', ev("() => { const R = route(), a = R ? R.left : woNow().left; return document.getElementById('view').innerText.includes(money(a)); }"))
        lim0 = ev("() => woNow().w.limit"); o0 = ev("() => potOwed('bills').owe"); j0 = ev("() => route() && route().left"); al = ev("() => S.moves.map(m => m.id)")
        ev(f"() => {{ S.f.mv = {{date: '{t}', from: 'vaults', to: 'joint', amount: '4', note: 'kit raid', kind: 'extra', bill: ''}}; }}"); act('mvSave')
        check('One plan (rule 2): money taken from the Vault stays written down, and isn’t asked for by hand a second time', ev("() => potOwed('vaults').owe") >= 4 and not ev("() => todoList().some(x => /back in the Vault/.test(x.txt))"))
        if ev("() => !!route() && !((S.weeks[iso(weekStartOf(today()))] || {}).transfers || {}).bills && route().left > 60"):
            ev(f"() => {{ S.f.mv = {{date: '{t}', from: 'bills', to: 'joint', amount: '10', note: 'kit raid', kind: 'extra', bill: ''}}; }}"); act('mvSave')
            r = ev("() => ({owe: potOwed('bills').owe, step: route().steps.find(s => s.id === 'bills'), todo: todoList().some(x => /back in the Bills Pocket/.test(x.txt) && /route/.test(x.txt)), limit: woNow().w.limit})")
            check('One plan (rule 1): money taken from the Bills Pocket goes back in this week’s route, and To do says so', abs(r['owe'] - o0 - 10) < .01 and r['step']['extra'] >= 10 - .01 and r['todo'], r)
        for x in ev("() => S.moves.filter(m => m.note === 'kit raid').map(m => m.id)"): act('mvUndo', id=x)
        def ask(a, k): ev(f"() => {{ S.tab = 'today'; S.todayOpen = 'need'; S.f.need = {{amount: '{a}', kind: '{k}'}}; render(); }}"); return ev("() => document.querySelector('.ios-sheet').innerText")
        n0 = ev("() => S.changelog.length"); a1, a2, a3 = ask(9000, 'need'), ask(5, 'want'), ask(5, 'urgent'); fit = ev(PROBE)
        check('I need money: an amount no week can pay is never “wait until payday”; a want waits; an emergency is the fund’s', 'more than one week can pay' in a1 and 'It’s a want' in a2 and 'emergency fund' in a3 and all(x in a1 for x in ('Bills Pocket', 'Vault', 'Emergency fund', 'AIB card')) and not any(b in a1 + a2 + a3 for b in BAD) and not fit, [a1[:300], fit[:3]])
        check('I need money: asking writes nothing', ev("() => S.changelog.length") == n0 and ev("() => S.moves.length") == len(al)); ev("() => { S.todayOpen = ''; render(); }")
    step('route', f_route)
    step('one plan', f_oneplan)
    step('benefit', f_benefit)

    # ---- 2c. every entry moves the right accounts, by the right amount, and the money check would agree (27 Dec 2026) ----
    def f_accounts():
        load(NOW); T = NOW.date()
        R = ev("""async () => { const T = iso(today()), r2 = v => Math.round(v * 100) / 100, W = () => new Promise(r => setTimeout(r, 80)), out = [], ids = {};
            const c = sortedChecks().filter(chkComplete).pop(); if (!c) return null;
            const pool = n => n.joint + n.bills + n.vaults + num(n.ef) + n.aib - n.card, flowed = () => flowRows(pd(c.date), today(), c.card, {billA: pd(c.date), billZ: today(), sA: chkAt(c), sZ: new Date(Date.now() + 6e4).toISOString()}).reduce((t, r) => t + r.amt, 0);
            const run = async (name, exp, go) => { for (const k of ['spending', 'moves', 'cardlog', 'wise']) ids[k] = new Set(S[k].map(x => x.id)); S.err = ''; const a = accNow(), f = flowed(); await go(); await W(); const b = accNow(), d = {}; for (const k in a) if (Math.abs(b[k] - a[k]) > .004) d[k] = r2(b[k] - a[k]);
              const bad = Object.keys({...d, ...exp}).some(k => r2(d[k] || 0) !== r2(exp[k] || 0)), gap = r2(pool(b) - pool(a) - (flowed() - f)); if (bad || Math.abs(gap) > .005 || S.err) out.push([name, d, gap, S.err]);
              for (const m of S.moves.filter(x => !ids.moves.has(x.id))) await moveDel(m.id); for (const k of ['spending', 'cardlog', 'wise']) for (const x of S[k].filter(x => !ids[k].has(x.id))) await S.db.doc(k + '/' + x.id).delete(); await W();
              const z = accNow(); if (Object.keys(a).some(k => Math.abs(num(z[k]) - num(a[k])) > .004)) out.push([name, 'no way back']); };
            const buy = from => () => { S.f.spend = {date: T, what: 'Kit', amount: '10', cat: 'Other', paidFrom: from, who: 'both', kind: 'need', told: 'before', note: ''}; return spendSave(); };
            await run('buy Joint', {joint: -10}, buy('joint')); await run('buy card', {card: 10}, buy('card')); await run('buy Bills Pocket', {bills: -10}, buy('bills')); await run('buy own money', {}, buy('thiago'));
            for (const a of ['joint', 'bills', 'vaults', 'ef', 'aib']) for (const b of ['joint', 'bills', 'vaults', 'ef', 'aib', 'card', 'thiago']) if (a !== b) await run(`move ${a} to ${b}`, {[a]: -10, ...(b === 'thiago' ? {} : {[b]: b === 'card' ? -10 : 10})}, () => { S.f.mv = {date: T, from: a, to: b, amount: '10', note: 'kit', kind: 'extra', bill: ''}; return moveSave(); });
            for (const k of ['joint', 'bills', 'ef', 'aib']) await run('add to ' + k, {[k]: 10}, () => { S.f.add = {date: T, amount: '10', to: k, who: 'rory', how: 'own', note: ''}; return addSave(); });
            await run('extra card payment', {joint: -10, card: -10}, () => { S.f.pay = {date: T, amount: '10', note: '', from: 'joint'}; return cardAdd('payment', 'pay'); });
            await run('card refund', {card: -10}, () => { S.f.pay = {date: T, amount: '10', note: ''}; return cardAdd('refund', 'pay'); });
            for (const [k, e] of [['joint', {joint: -10}], ['bills', {bills: -10}], ['thiago', {}]]) await run('to Brazil from ' + k, e, () => { S.f.wise = {date: T, eur: '10', fee: '1', brl: '50', purpose: 'Kitgift', from: k}; return wiseSave(); });
            return out; }""")
        if R is not None: check('Every entry moves the right accounts by the right amount, the money check would agree, and undoing it puts them back', not R, R)
        P = ev("""() => { const k = S.moves, m = (from, to, amount, n) => { const t = iso(addDays(today(), -n)); return {id: 'k' + n + from, date: t, from, to, amount, note: 'kit', at: `${t}T09:00:00.000Z`}; }; S.moves = [m('bills', 'joint', 10, 3), m('joint', 'bills', 50, 2), m('joint', 'bills', 5, 1), m('bills', 'vaults', 5, 1), m('bills', 'joint', 20, 0)]; const b = S.spending; S.spending = b.filter(x => x.paidFrom !== 'bills'); kept.v.clear(); const o = potOwed('bills').owe; S.moves = k; S.spending = b; kept.v.clear(); return o; }""")
        check('Money put back in excess never hides the next time a pot is used', P == 20, P)
        ev("() => { S.tab = 'money'; S.sub.money = ''; render(); }"); v = view(); n = ev("() => Object.entries(accNow()).filter(([, v]) => v != null).map(([, v]) => money(Math.abs(v)))")
        check('Money opens with every account now, each at the same number the rest of the app uses', all(x in v for x in n) and ev("() => accNow().card === Math.round(cardState().bal * 100) / 100"), n)
        load(NOW)   # 31 Dec 2026: Vault money sent to the card for its bill was missing from the money check's list, so the check saved the card too high
        U = ev("""async () => { const T = iso(today()), W = () => new Promise(r => setTimeout(r, 150)), b = vaultBills().find(x => x.account === 'card'); if (!b || !cardState()) return null;
            const at = new Date(Date.now() - 6e4).toISOString(), due = addDays(today(), 2), ws = iso(weekStartOf(today())), id = `due-${b.id}-${iso(due)}`;
            await S.db.doc('bills/' + b.id).update({anchor: iso(due), charge: 'any', saved: num(b.amount), savedOn: iso(addDays(today(), -1)), savedAt: iso(addDays(today(), -1)) + 'T12:00:00.000Z'}); await W();
            const was = accNow(); await weekUpdate(ws, {transfers: {[id]: true}}, true); await W(); const n = accNow();
            S.f.chk = {date: T, joint: String(n.joint), bills: String(n.bills), vaults: String(n.vaults), ef: String(n.ef || 0), aib: String(n.aib || 0), card: String(was.card), kwh: ''};
            const listed = cardPendItems('chk').pays.some(x => x.id === id); S.f.chk['u_' + id] = true; const owed = cardOwedFrom('chk', 'card').owed; await chkSave(); await W();
            const c = sortedChecks().pop(), kept = S.bills.find(x => x.id === b.id).saved, rest = vaultBills().filter(x => x.id !== b.id).reduce((t, x) => t + num(x.saved), 0);
            return {listed, owed: Math.abs(owed - n.card) < .005, card: Math.abs(c.card - n.card) < .005, live: Math.abs(accNow().card - n.card) < .005, kept: kept === num(b.amount), rest: Math.abs(rest - n.vaults) < .015, S: S.err}; }""")
        if U is not None: check('Vault money sent to the card is on the money check’s list, the card is saved right and the rest of the Vault is split among the other bills', all(U[k] for k in ('listed', 'owed', 'card', 'live', 'kept', 'rest')) and not U['S'], U)
    step('accounts', f_accounts)

    # ---- 2c-2. the money to live on (31 Dec 2026): each euro counted once, and what's done stays as it was ----
    def f_once():
        load(NOW); mon = NOW.date() - datetime.timedelta(days=NOW.weekday())
        ev(f"""async () => {{ await S.db.doc('config/plan').update({{wayOut: {{ref: 'kit', start: '{mon}', steps: 8, cardTo: 80, title: 'kit', agreedOn: '{mon}'}}}}); for (const m of S.moves.filter(m => m.to === 'bills' && m.date >= '{mon}')) await S.db.doc('moves/' + m.id).delete(); }}"""); w(500)
        r = ev("""async () => { const W = () => new Promise(r => setTimeout(r, 150)), T = iso(today()), ws = weekStartOf(today()), N = () => woNow().left, a = N(), f0 = freeLeft(ws), room = essentialsLearned().amount;
            S.f.spend = {date: T, what: 'Kit pocket', amount: '5', cat: 'Other', paidFrom: 'bills', who: 'both', kind: 'need', told: 'before', note: ''}; await spendSave(); await W(); const b = N(), f1 = freeLeft(ws);
            S.f.mv = {date: T, from: 'joint', to: 'bills', amount: '5', note: 'kit', kind: 'extra', bill: ''}; await moveSave(); await W(); return {bought: a - b, back: a - N(), free: [f0 - f1, f0 - freeLeft(ws)]}; }""")
        near = lambda x, y: abs(x - y) < .011
        check('Money to live on: a purchase the Bills Pocket paid counts once, before and after it’s put back', near(r['bought'], 5) and near(r['back'], 5) and all(near(x, 5) for x in r['free']), r)
        load(NOW); ev(f"""async () => {{ await S.db.doc('config/plan').update({{wayOut: {{ref: 'kit', start: '{mon}', steps: 8, cardTo: 80, title: 'kit', agreedOn: '{mon}'}}}}); }}"""); w(400)
        r = ev("""async () => { const W = () => new Promise(r => setTimeout(r, 200)), ws = iso(weekStartOf(today())), L = () => woTrack().weeks.find(x => x.now).limit;
            for (const id of ['rory', 'thiago', 'bills', 'vaults', 'ef'].filter(k => transferSteps().some(x => x.id === k))) await weekUpdate(ws, {transfers: {[id]: true}, ...(id === 'vaults' ? {vaultSplit: Object.fromEntries(vaultBills().map(b => [b.id, vaultStatus(b).weekly]))} : {})}); await W(); const was = L();
            S.f.set = setFormFrom(st()); S.f.set.incomeThiago = String(num(S.f.set.incomeThiago) + 10); await setSave(); await W(); const pay = L();
            const b = vaultBills()[0]; if (b) await S.db.doc('bills/' + b.id).update({amount: num(b.amount) + 400}); await W(); return [was, pay, L()]; }""")
        check('Money to live on: once a week’s transfers are made, a new pay or a dearer Vault bill never changes that week’s limit', max(r) - min(r) < .011, r)
        load(NOW); day = ev("() => iso(cardPayday(addDays(weekStartOf(today()), 7)))"); load(datetime.datetime.fromisoformat(f'{day}T08:00:00'))
        r = ev("""async () => { const ws = weekStartOf(today()), due = addDays(cardPayday(addDays(ws, 7)), -1), s = pocketSim(), p = s.pts.filter(x => x.d <= due).pop(), a = woR(p.v + 15); if (s.first || a <= 0) return null;
            await S.db.doc('config/plan').update({wayOut: {ref: 'kit', start: iso(ws), steps: 8, cardTo: 80, title: 'kit', agreedOn: iso(ws)}}); await S.db.doc('bills/kitdip').set({name: 'Kit dip', amount: a, freq: 'annual', anchor: iso(due), account: 'bills', active: true, kind: 'debit', charge: 'any', createdAt: iso(ws) + 'T00:00:00.000Z'});
            await new Promise(r => setTimeout(r, 300)); const T = pocketNext(), w = woTrack().weeks.find(x => x.now); return {n: T && T.days.length, top: woPocketTop(ws), room: w.limit - w.real.spent}; }""")
        if r is None: notes['once'] = 'the Bills Pocket already has a dip on this data: the one-payday dip not tried'
        else: check('Route: a dip with only one payday left before it goes out with that payday’s transfer', r['n'] == 1 and r['top'] >= min(15, r['room']) - .011, r)
    step('each euro once', f_once)

    # ---- 2d. what's confirmed stays confirmed (28 Dec 2026): a new plan never rewrites the past, and quick taps on a slow connection all count ----
    TICK = "const W = ms => new Promise(r => setTimeout(r, ms)), ws = iso(weekStartOf(today())), ids = ['rory', 'thiago', 'bills', 'vaults', 'ef'].filter(k => transferSteps().some(x => x.id === k));"
    def f_past():
        load(NOW)
        r = ev("async () => { " + TICK + """ for (const id of ids) await weekUpdate(ws, {transfers: {[id]: true}}); await W(150);
            snap = () => JSON.stringify([accNow(), paydayRows(addDays(today(), -120), today()).filter(r => r.done).map(r => [iso(r.d), r.who, Math.round(r.amt * 100)])]), was = snap(), bad = [];
            const go = async (name, f) => { S.err = ''; await f(); await W(150); if (S.err || snap() !== was) bad.push([name, S.err, was, snap()]); };
            await go('Setup: a pay', () => { S.f.set = setFormFrom(st()); S.f.set.incomeThiago = String(num(S.f.set.incomeThiago) + 10); return setSave(); });
            await go('Setup: the Bills Pocket', () => { S.f.set = setFormFrom(st()); S.f.set.transferBills = String(num(S.f.set.transferBills) + 20); return setSave(); });
            await go('Our plan: the fund', () => { S.f.plan = planFormFrom(PL()); S.f.plan.efWeekly = String(num(PL().efWeekly) + 5); return planSave(); });
            return bad; }""")
        check('A new pay or transfer in Setup or the plan never changes the weeks already confirmed', not r, r)
        load(NOW)
        r = ev("async () => { " + TICK + """ for (const id of ids) await weekUpdate(ws, {transfers: {[id]: false}}); await W(150); const o = S.db.doc.bind(S.db);
            S.db.doc = p => { const d = o(p); return p.startsWith('weeks/') ? {...d, set: async b => { await W(200); return d.set(b); }} : d; };
            for (const id of ids){ stepSave(ws, id, true); await W(110); } await W(1200); const lost = ids.filter(id => !S.weeks[ws].transfers[id]);
            S.db.doc = p => { const d = o(p); return p.startsWith('weeks/') ? {...d, set: async () => { throw new Error('kit'); }} : d; }; await weekUpdate(ws, {transfers: {bills: false}}); const back = S.weeks[ws].transfers.bills; S.db.doc = o; return {lost, back}; }""")
        check('Transfers confirmed one after the other on a slow connection all stay, and one that can’t be saved goes back', not r['lost'] and r['back'] is True, r)
    step('the past', f_past)

    # ---- 2e. every other button that saves: it saves what it says, writes History, and its Delete or Undo takes it back ----
    def f_rest():
        load(NOW); T = str(NOW.date()); D = lambda n: str((NOW + datetime.timedelta(days=n)).date())
        F = lambda form, d: ev(f"() => {{ S.err = ''; S.f.{form} = {{...(S.f.{form} || {{}}), ...{json.dumps(d)}}}; }}")
        errs0 = len(errs); bad = []
        def ok(name, cond, note=None):
            if not cond: bad.append([name, note, ev("() => S.err")])
        # long-term things
        F('as', {'name': 'Kit pension', 'kind': 'cash', 'value': '100', 'side': 'own', 'date': T}); act('asSave'); ok('long-term: added', ev("() => S.assets.some(a => a.name === 'Kit pension' && a.value === 100)"))
        F('as', {'name': 'Kit pension', 'kind': 'cash', 'value': '120', 'side': 'own', 'date': T}); act('asSave'); ok('long-term: updated, not doubled', ev("() => S.assets.filter(a => a.name === 'Kit pension').map(a => a.value).join()") == '120')
        i = ev("() => S.assets.find(a => a.name === 'Kit pension').id"); act('asDel', id=i); act('asDel', id=i); ok('long-term: removed', ev(f"() => !S.assets.some(a => a.id === '{i}')"))
        # Klarna and a loan: the debts go up by what's left, and Delete takes it back
        d0 = num('debts().total')
        F('kl', {'what': 'Kit kl', 'total': '90', 'date': T, 'first': D(20), 'n': '3', 'every': 'month', 'paidFrom': 'joint', 'who': 'both'}); act('klSave'); ok('Klarna: €90 owed', abs(num('debts().total') - d0 - 90) < .01, num('debts().total') - d0)
        ok('Klarna: €30 a month counts each week', abs(num("klarnaWeekly(S.klarna.find(k => k.what === 'Kit kl'))") - 30 * 12 / 52) < .01)
        i = ev("() => S.klarna.find(a => a.what === 'Kit kl').id"); act('klDel', id=i); act('klDel', id=i); ok('Klarna: deleted', abs(num('debts().total') - d0) < .01)
        F('ln', {'what': 'Kit loan', 'lender': 'Kit', 'financed': '120', 'instalment': '10', 'n': '12', 'every': 'month', 'first': D(10), 'paidFrom': 'bills', 'who': 'both'}); act('lnSave'); ok('Loan: 12 × €10 owed', abs(num('debts().total') - d0 - 120) < .01, num('debts().total') - d0)
        i = ev("() => S.loans.find(a => a.what === 'Kit loan').id"); act('lnDel', id=i); act('lnDel', id=i); ok('Loan: deleted', abs(num('debts().total') - d0) < .01)
        # bills: a payment plan, then removed; Rory's word is needed both times
        act('billNew'); F('bill', {'name': 'Kit plan', 'amount': '120', 'freq': 'instal', 'n': '3', 'anchor': D(15), 'account': 'bills', 'cat': 'Other', 'agree': 'yes'}); act('billSave')
        ok('Payment plan: 3 × €40', ev("() => { const b = S.bills.find(b => b.name === 'Kit plan'); return !!b && b.amount === 40 && b.cycles.length === 1 && instList(b).length === 3; }"))
        i = ev("() => (S.bills.find(b => b.name === 'Kit plan') || {}).id")
        if i:
            act('billEdit', id=i); act('billDelete'); act('billDelete'); ok('Remove a bill: asks about Rory first', ev(f"() => S.bills.some(b => b.id === '{i}')")); F('bill', {'agree': 'yes'}); act('billDelete'); ok('Remove a bill: gone, with its History line', ev(f"() => !S.bills.some(b => b.id === '{i}')") and ev("() => S.changelog.some(h => h.text.startsWith('Removed Kit plan'))"))
        # a receipt split, a card payment of the week and its undo
        n0 = ev("() => S.spending.length"); j0 = num('jointStart().v'); F('spend', {'date': T, 'what': 'Kit split', 'amount': '20', 'sCig': '8', 'sDrink': '5', 'sOther': '', 'paidFrom': 'joint', 'who': 'both', 'kind': 'need', 'told': 'before', 'split': 'yes'}); act('splitSave')
        ok('Receipt split: 3 lines, €20', ev("() => S.spending.length") == n0 + 3 and abs(num('jointStart().v') - j0 + 20) < .01)
        ws = ev("() => iso(weekStartOf(today()))"); ev(f"async () => {{ await cardWkDel('{ws}'); }}"); w(300); c0, j0 = num('cardState().bal'), num('jointStart().v')
        ev(f"async () => {{ await cardWkSave('{ws}', '25'); }}"); w(300); ok('The week’s card payment: card and Joint both −€25', abs(num('cardState().bal') - c0 + 25) < .01 and abs(num('jointStart().v') - j0 + 25) < .01, [num('cardState().bal') - c0, num('jointStart().v') - j0])
        act('cardWkDel', w=ws); ok('The week’s card payment: undone', abs(num('cardState().bal') - c0) < .01 and abs(num('jointStart().v') - j0) < .01)
        # the plan's own buttons
        for k in ('prsiOk', 'roryReliefOk'):
            v0 = ev(f"() => PL().{k} || null"); act('planTog', k=k); ok('Plan: tick ' + k, bool(ev(f"() => PL().{k} || null")) != bool(v0)); act('planTog', k=k); ok('Plan: untick ' + k, bool(ev(f"() => PL().{k} || null")) == bool(v0))
        q = "() => [num(st().cardWeekly), num(PL().efWeekly)]"; a = ev(q); act('planExtra', x=5); b = ev(q); ok('Plan: €5 more on the card', b == [a[0] + 5, a[1]], [a, b])
        if b[1] > 0: act('planEfToCard'); w(900); c = ev(q); ok('Plan: the fund’s money to the card', c == [b[0] + b[1], 0], c)
        act('planCardToEf'); c2 = ev(q); ok('Plan: the card’s money to the fund', c2[0] == 0 and abs(c2[1] - b[0] - b[1]) < .01, c2)
        # electricity: a reading, a bill and the tariff, each saved and taken back
        if ev("() => enOn()"):
            e0 = ev("() => JSON.stringify([EN().bills.length, EN().readings.length, EN().tariff.day])"); y = NOW - datetime.timedelta(days=1)
            if y.month == NOW.month and ev(f"() => !EN().readings.some(r => r.upTo >= '{NOW.strftime('%Y-%m')}-01')"):
                F('en', {'upTo': str(y.date()), 'kwh': str(5 * y.day), 'eur': '', 'month': 'this'}); act('enRead'); ok('Electricity: a reading', ev(f"() => EN().readings.some(r => r.upTo === '{y.date()}')")); act('enDelRead', d=str(y.date())); act('enDelRead', d=str(y.date()))
            la = ev("() => { const l = EN().bills.slice().sort((a, b) => a.to.localeCompare(b.to)).pop(); return l ? l.to : null; }")
            if la and la < D(-2):
                F('enb', {'from': la, 'to': D(-1), 'day': '100', 'night': '50', 'peak': '20', 'total': '80', 'takeOn': D(12), 'billDate': T}); act('enBill'); ok('Electricity: the real bill sets the amount', ev("() => EN().bills.some(b => b.total === 80)"))
                act('enBillDel', d=D(-1)); act('enBillDel', d=D(-1)); ok('Electricity: the bill removed', ev("() => !EN().bills.some(b => b.total === 80)"))
            t0 = ev('() => EN().tariff.day'); F('ent', {'day': str(round(t0 + .01, 4))}); act('enTariff'); ok('Electricity: a new price', abs(ev('() => EN().tariff.day') - t0 - .01) < .0001); F('ent', {'day': str(t0)}); act('enTariff')
            e1 = ev("() => JSON.stringify([EN().bills.length, EN().readings.length, EN().tariff.day])"); ok('Electricity: all as it was', e1 == e0, [e0, e1])
        # a transfer to Brazil becomes a bill: the form opens filled in
        F('wise', {'date': T, 'eur': '41', 'fee': '1', 'brl': '240', 'purpose': 'Kit Brazil', 'from': 'joint'}); act('wiseSave'); i = ev("() => (S.wise.find(x => x.purpose === 'Kit Brazil') || {}).id"); act('wiseToBill', id=i)
        ok('Brazil: “Add it as a bill” fills the form', ev("() => !!S.f.bill && S.f.bill.name === 'Kit Brazil' && S.f.bill.amount === '45' && S.f.bill.account === 'nubank' && S.billOpen")); act('billCancel'); act('wiseDel', id=i); act('wiseDel', id=i)
        # the Bills Pocket review: down when there's more than its bills need, up when they cost more
        ev("async () => { await S.db.doc('config/settings').update({transferBills: Math.ceil(flow().needBills) + 200, holdBills: false, pocketReview: null}); }"); w(300); R = ev("() => { const R = pocketReview(); return R && {offer: R.offer, safe: R.safe}; }")
        if R and R['offer']: act('prApply'); ok('Bills Pocket review: two taps', num('st().transferBills') != R['safe']); act('prApply'); ok('Bills Pocket review: lowered to what its bills need', abs(num('st().transferBills') - R['safe']) < .01, R)
        ev("async () => { await S.db.doc('config/settings').update({transferBills: 50}); }"); w(300); R = ev("() => { const R = pocketReview(); return R && {raise: R.raise, safe: R.safe}; }")
        if R and R['raise'] > 0: act('prRaise'); act('prRaise'); ok('Bills Pocket review: raised to what its bills cost', abs(num('st().transferBills') - R['safe']) < .01, R)
        # each thing in To do today opens its form; a pay every month or every 2 weeks draws every screen
        load(NOW); r = ev("() => { const bad = []; S.tab = 'week'; for (const x of payToDo()){ S.payOpen = x.key; render(); if (/NaN|undefined|Something went wrong/.test(document.getElementById('view').innerText)) bad.push(x.key); } S.payOpen = null; return bad; }"); ok('To do today: every form opens', not r, r)
        for q, x in (('monthly', {'mdayRory': 'last'}), ('fortnightly', {'anchorRory': D(-3)})):
            ev(f"() => {{ S.f.set = {{...setFormFrom(st()), freqRory: '{q}', ...{json.dumps(x)}}}; }}"); act('setSave'); w(1500); ok(f'Setup: Rory paid {q}', ev("() => st().freqRory") == q)
            r = ev("() => { const bad = []; for (const [t, s] of [['today'], ['week'], ...['money', 'plan', 'settings'].flatMap(k => [[k, ''], ...SUBS[k].map(y => [k, y[0]])])]){ S.tab = t; if (s != null) S.sub[t] = s; render(); if (/NaN|undefined|Infinity|Something went wrong/.test(document.getElementById('view').innerText)) bad.push(t + '/' + s); } S.tab = 'today'; render(); return bad; }"); ok(f'Rory paid {q}: every screen draws', not r, r)
        ok('no script error', len(errs) == errs0, errs[errs0:][:3])
        check('Every other button that saves does what it says, with its way back', not bad, bad)
    step('every other button', f_rest)

    # ---- 3. Add money, and undo ----
    def f_add():
        load(NOW); j0 = num('jointStart().v'); ws = "weekStartOf(today())"
        ev(f"() => {{ S.f.add = {{date: '{NOW.date()}', amount: '25', to: 'joint', who: 'thiago', how: 'cash', note: 'kit'}}; }}"); act('addSave')
        check('Add money: saved with who and where from', ev("() => S.moves.some(m => m.added && m.note === 'kit')"), ev("() => S.err"))
        check('Add money: Joint +€25', abs(num('jointStart().v') - j0 - 25) < .01)
        check('Add money: in the report heads-up', ev(f"() => headsUp({ws}, reportData({ws}), true).some(x => x.t.startsWith('Money added'))"))
        mid = ev("() => S.moves.find(m => m.note === 'kit').id"); act('mvDel', id=mid); act('mvDel', id=mid)
        check('Add money: Undo takes it back', abs(num('jointStart().v') - j0) < .01 and not ev("() => S.moves.some(m => m.note === 'kit')"))
    step('add money', f_add)

    # ---- 4. Pay: confirm a bill on its day, and undo ----
    def f_pay():
        load(NOW)
        for k in range(0, 21):
            d = NOW + datetime.timedelta(days=k); at(d.replace(hour=12, minute=0))
            it = ev("() => { const x = payToDo().find(y => y.kind === 'bill' && y.b && y.key && !y.b.variable); return x ? {key: x.key, id: x.b.id, name: x.b.name} : null; }")
            if it: break
        if not it: notes['pay'] = 'no bill due in the next 3 weeks'; return
        h0 = ev(f"() => (S.bills.find(b => b.id === '{it['id']}').history || []).length")
        ev(f"async () => {{ await ppSave({json.dumps(it['key'])}, true); }}"); w(600)
        h = ev(f"() => S.bills.find(b => b.id === '{it['id']}').history || []")
        check(f"Pay: confirming {it['name']} writes its history", len(h) == h0 + 1)
        last = max(h, key=lambda x: x.get('at', ''))
        act('ppUndo', id=it['id'], at=last['at'])
        check(f"Pay: Undo puts {it['name']} back", len(ev(f"() => S.bills.find(b => b.id === '{it['id']}').history || []")) == h0 and any(x['key'] == it['key'] for x in ev("() => payToDo().map(x => ({key: x.key}))")))
        ev("() => { const k = iso(weekStartOf(today())), x = S.weeks[k] || {}; S.weeks = {...S.weeks, [k]: {...x, transfers: {...x.transfers, vaults: true}, amounts: {}, vaultSplit: {a: 30, b: 17.31}}}; }")
        check("Pay: “Done this week” shows the Vault amount that really went (the week's split), not today's plan", ev("() => loggedThisWeek().replace(/<[^>]+>/g, ' ')").count('€47.31') == 1)
    step('pay', f_pay)

    # ---- 5. a whole week: transfers on payday, card payment, the Sunday money check, delete it ----
    def f_week():
        load(NOW)
        info = ev("""() => { for (let i = 0; i < 4; i++){ const ws = addDays(weekStartOf(today()), 7 * i), tr = (S.weeks[iso(ws)] || {}).transfers || {};
            const steps = stepsFor(ws).filter(x => x.amount != null && x.id !== 'card'); if (steps.some(x => !tr[x.id])) return {ws: iso(ws), pay: iso(cardPayday(ws)), ids: steps.map(x => x.id)}; } return null; }""")
        if not info: notes['week'] = 'no open week in the next 4'; return
        pdy = datetime.datetime.fromisoformat(info['pay']).replace(hour=19); at(pdy)
        for sid in info['ids']:
            if sid == 'aib': continue
            if not ev(f"() => !!((S.weeks['{info['ws']}'] || {{}}).transfers || {{}})['{sid}']"): act('stepDone', w=info['ws'], id=sid)
        plan = ev("() => num(st().cardWeekly)") or 100
        act('cardWk', w=info['ws'], v=str(plan))
        tr = ev(f"() => (S.weeks['{info['ws']}'] || {{}}).transfers || {{}}")
        check(f"week of {info['ws']}: every transfer ticked on payday", all(tr.get(x) for x in info['ids']) and tr.get('card'), tr)
        check('card payment logged with the week', bool(ev(f"() => weekCardPay('{info['ws']}')")))
        # a pay ticked at 19:00 landed after a money check at 13:00 the same day and before one at 20:00 (the kit states the rule itself)
        pays = ev(f"""() => {{ const ws = pd('{info['ws']}'), day = '{info['pay']}', w = S.weeks['{info['ws']}'] || {{}}, am = w.amounts || {{}};
            const c0 = sortedChecks().filter(c => ['joint','bills','vaults','ef','aib','card'].every(k => has(c[k]))).pop(); if (!c0 || c0.date >= day) return null;
            const inAt = h => reconcile(c0, {{date: day, at: `${{day}}T${{h}}:00:00.000Z`}}).inSum;
            const due = ['rory', 'thiago'].filter(id => (w.transfers || {{}})[id] && payDate(id, ws) && iso(payDate(id, ws).d) === day && (!(w.transfersAt || {{}})[id] || String((w.transfersAt || {{}})[id]).slice(0, 10) === day));   // a pay ticked on another day (an early Christmas payment) landed that day, not on its payday
            const want = due.reduce((t, id) => t + (am[id] && has(am[id].a) ? num(am[id].a) : am[id] && has(am[id].p) ? num(am[id].p) : toJointPay(id)), 0);
            return {{due, want: Math.round(want * 100) / 100, got: Math.round((inAt('20') - inAt('13')) * 100) / 100}}; }}""")
        if pays is None: notes['payTime'] = 'no complete money check before the payday'
        else: check(f"money check: a pay ticked at 19:00 counts after a 13:00 check, not before ({', '.join(pays['due']) or 'no pay due that day'})", abs(pays['got'] - pays['want']) < .02, pays)
        check('Pay has no transfers left for the week', not ev(f"() => payToDo().some(x => x.kind === 'step' || x.kind === 'card')"))
        check('Joint tile: no "once the pays are in" after everything is done', not ev(f"() => jointShow(pd('{info['ws']}')).pending"))
        sun = datetime.datetime.fromisoformat(info['ws']) + datetime.timedelta(days=6, hours=20); at(sun)
        # the balances to type: the last complete check plus everything logged since. The kit states the rule itself, so a reconcile that
        # stops following it fails here: purchases and moves count by the time they were logged, after the last check and up to now
        # (one logged after a check on the same day counts), and a check done before noon comes before that day's bills
        c = ev("""() => { const c0 = sortedChecks().filter(c => ['joint','bills','vaults','ef','aib','card'].every(k => has(c[k]))).pop(); if (!c0) return null;
            const a = pd(c0.date), rows = flowRows(a, today(), c0.card, {billA: chkEarly(c0) ? addDays(a, -1) : a, sA: chkAt(c0), sZ: new Date().toISOString()});
            const sum = rows.reduce((t, r) => t + r.amt, 0), card = cardState() ? cardState().bal : num(c0.card);
            const tol = Math.max(15, rows.reduce((t, r) => t + Math.abs(r.amt), 0) * 0.02);
            const joint = Math.round((poolOf(c0) + sum - (num(c0.bills) + num(c0.vaults) + num(c0.ef) + num(c0.aib)) + card) * 100) / 100;
            return {joint, bills: num(c0.bills), vaults: num(c0.vaults), ef: num(c0.ef), aib: num(c0.aib), card: Math.round(card * 100) / 100, cardBefore: card, tol}; }""")
        if not c: notes['check'] = 'no complete money check to start from'; return
        def save_check(joint):
            ev(f"() => {{ S.f.chk = {{date: iso(today()), joint: '{joint}', bills: '{c['bills']}', vaults: '{c['vaults']}', ef: '{c['ef']}', aib: '{c['aib']}', card: '{c['card']}', kwh: '', note: ''}}; S.tab = 'week'; render(); }}"); act('chkSave'); w(600)
            return ev("() => { const r = latestRec(); return r && {ok: r.ok, diff: Math.round((r.diff ?? r.gap ?? 0) * 100) / 100}; }")
        def del_check():
            cid = ev("() => S.checks.slice().sort((a, b) => (a.at || '').localeCompare(b.at || '')).pop().id"); act('chkDel', id=cid); act('chkDel', id=cid)
            return cid
        r = save_check(c['joint'])
        check('Sunday money check: adds up with everything logged', r and r['ok'] and abs(r['diff']) < .02, r)
        check('the check sets the card balance', abs(num('cardState().bal') - c['card']) < .01)
        cid = del_check()
        check('deleting the check undoes it', not ev(f"() => S.checks.some(x => x.id === '{cid}')") and abs(num('cardState().bal') - c['cardBefore']) < .01)
        off = round(c['tol'] + 50, 2)   # money missing from the Joint account, more than the check allows for
        r = save_check(round(c['joint'] - off, 2))
        check(f"Sunday money check: €{off:.2f} missing from the Joint account doesn't add up", r and not r['ok'] and abs(r['diff'] + off) < .02, r)
        act('gapLog', id=ev("() => latestRec().c1.id"))
        check('a money check with money missing: "It was a purchase" opens Log a purchase, filled in with the amount', ev(f"() => S.tab === 'today' && S.todayOpen === 'log' && !!document.querySelector('.ios-sheet [data-act=spendSave]') && Math.abs(num(S.f.spend.amount) - {off}) < .02"))
        ev("() => { Object.assign(S.f.spend, {what: 'Kit: found by the check', who: 'both', cat: 'Other'}); }")
        j0 = ev("() => { const c = sortedChecks().pop(); return c.joint; }"); act('spendSave'); w(400)
        r2 = ev("() => ({joint: jointStart().v, ok: latestRec().ok, gap: Math.round(latestRec().gap * 100) / 100})")
        check('money a check found missing, logged as a purchase: the gap closes and the Joint keeps the balance of the check (it had already left)', r2['ok'] and abs(r2['gap']) < .02 and abs(r2['joint'] - j0) < .01, [r2, j0])
        ev("async () => { const x = S.spending.find(y => y.what === 'Kit: found by the check'); if (x) await S.db.doc('spending/' + x.id).delete(); }"); w(200)
        act('gapUnk', id=ev("() => latestRec().c1.id")); w(400)
        r3 = ev("() => ({joint: jointStart().v, ok: latestRec().ok})")
        check('money a check found missing, logged as unexplained: the gap closes and the Joint keeps the balance of the check', r3['ok'] and abs(r3['joint'] - j0) < .01, [r3, j0])
        ev("async () => { const c = sortedChecks().pop(), x = S.spending.filter(y => y.cat === 'Unexplained' && y.date === c.date).sort((p, q) => p.at.localeCompare(q.at)).pop(); if (x) await S.db.doc('spending/' + x.id).delete(); }"); w(200)
        ev("() => { S.todayOpen = ''; S.f.spend = {}; }")
        del_check()
        ev("() => { S.tab = 'week'; render(); }")
        check("the week's report draws after the whole week", not any(s in view() for s in BAD))
    step('week', f_week)

    # ---- 4b. a transfer to Brazil sent weeks before it's due, logged in Money -> Transfers, pays its bill once; the Vault never gives a bill more than it costs ----
    def f_wise_early():
        load(NOW)
        r = ev("""async () => { const w = ms => new Promise(r => setTimeout(r, ms)), t = today(), due = addDays(t, 24);
          await S.db.doc('bills/kitbr').set({name: 'Kitbrazil', amount: 100, freq: 'bimonthly', anchor: iso(due), account: 'nubank', vault: true, saved: 40, savedOn: iso(addDays(t, -3)), active: true, kind: 'debit', history: [], createdAt: iso(addDays(t, -90)) + 'T09:00:00.000Z'}); await w(80);
          const B = () => S.bills.find(b => b.id === 'kitbr'), n0 = S.wise.length;
          S.f.wise = {date: iso(addDays(t, -1)), eur: '98.50', fee: '2', brl: '600', purpose: 'Kitbrazil'}; await wiseSave(); await w(120);
          const out = {hist: (B().history || []).map(h => [h.due === iso(due), h.amount, !!h.wiseId]), n: S.wise.length - n0, next: iso(vaultStatus(B()).next) === iso(addMonthsClamp(due, 2)), asked: payItems(addDays(t, 10), addDays(t, 30)).filter(x => x.b.id === 'kitbr' && !x.logged).length};
          const wd = S.wise.find(x => x.purpose === 'Kitbrazil'), h = B().history[0]; await ppUndo('kitbr', h.at); await w(120); out.undone = (B().history || []).length === 0 && !S.wise.some(x => x.id === wd.id);
          await S.db.doc('bills/kitbr').delete(); await w(80); return out; }""")
        check('a transfer to Brazil sent early and logged in Transfers goes into its bill once; the Vault starts on the next one, Pay doesn’t ask again, and Undo takes both back', r['hist'] == [[True, 98.5, True]] and r['n'] == 1 and r['next'] and r['asked'] == 0 and r['undone'], r)
        r = ev("""async () => { const w = ms => new Promise(r => setTimeout(r, ms)), vb = vaultBills(); if (vb.length < 2) return {skip: true};
          const tot = vb.reduce((a, b) => a + occAmount(b, vaultStatus(b).next), 0), give = Math.round(tot * .6 * 100) / 100;
          S.f.chk = {date: iso(today()), vaults: String(give), joint: '', bills: '', ef: '', aib: '', card: '', kwh: '', note: ''}; await chkSave(); await w(200);
          const b2 = vaultBills(), c = sortedChecks().pop(), out = {over: b2.filter(b => num(b.saved) > occAmount(b, vaultStatus(b).next) + .005).map(b => b.name), sum: Math.round(b2.filter(b => !vaultDue().some(x => x.b.id === b.id && iso(x.d) === iso(nextDue(b)))).reduce((a, b) => a + num(b.saved), 0) * 100) / 100, give};   // a bill whose money already left keeps its own part
          out.id = c.id; return out; }""")
        if not r.get('skip'):
            check('the Vault’s balance in a money check is shared out whole, and no bill gets more than it costs', not r['over'] and abs(r['sum'] - r['give']) < .02, r)
            act('chkDel', id=r['id']); act('chkDel', id=r['id'])
    step('wise early', f_wise_early)

    # ---- 5a. free money: all the shop, cigarettes and drinks still need this week is kept back until the last day (the kit states the rule itself) ----
    def f_free():
        load(NOW)
        mon = (NOW - datetime.timedelta(days=NOW.weekday())).replace(hour=20, minute=0, second=0, microsecond=0)
        for d, label in [(mon + datetime.timedelta(days=3), 'mid-week'), (mon + datetime.timedelta(days=6), 'on Sunday')]:
            at(d)
            r = ev("""() => { const ws = weekStartOf(today()), z = addDays(ws, 6), L = essentialsLearned().amount; if (L == null) return null;
                const run = S.plan.wayOut && iso(ws) >= S.plan.wayOut.start, inW = x => pd(x.date) >= ws && pd(x.date) <= z, add = a => a.reduce((t, x) => t + num(x.amount), 0), cardNeed = run ? S.spending.filter(x => inW(x) && x.paidFrom === 'card' && x.kind === 'need' && !x.emergency) : [];   // a need that went on the card: already bought, and its money goes back to the card this week
                const back = Math.max(0, add(cardNeed) - add(S.cardlog.filter(e => inW(e) && e.type === 'refund')) - (run ? add(S.moves.filter(m => inW(m) && m.from === 'joint' && m.to === 'card')) : 0)) * (run ? 1 : 0) + potOwed('bills').owe, bought = add(S.spending.filter(x => inW(x) && ['joint', 'bills'].includes(x.paidFrom) && ESS_CATS.includes(x.cat)).concat(cardNeed.filter(x => ESS_CATS.includes(x.cat))));
                const left = jointLeft(ws), want = iso(today()) === iso(z) ? left - back : left - back - Math.max(0, L - bought);
                return {left, need: Math.round(Math.max(0, L - bought) * 100) / 100, free: freeLeft(ws), want: Math.round(want * 100) / 100}; }""")
            if r is None: notes['freeMoney'] = 'the shop is not learned yet'; return
            check(f"free money {label}: what's left less what goes back to the card and {'nothing else' if label == 'on Sunday' else 'all the shop, cigarettes and drinks still need'}", abs(r['free'] - r['want']) < .02, r)
            j = ev("""() => { const ws = weekStartOf(today()), z = addDays(ws, 6), L = essentialsLearned().amount, s0 = jointStart(); if (!s0.known) return null;
                const run = S.plan.wayOut && iso(ws) >= S.plan.wayOut.start, inW = x => pd(x.date) >= ws && pd(x.date) <= z, add = a => a.reduce((t, x) => t + num(x.amount), 0), cardNeed = run ? S.spending.filter(x => inW(x) && x.paidFrom === 'card' && x.kind === 'need' && !x.emergency) : [];   // a need that went on the card: already bought, and its money goes back to the card this week
                const back = Math.max(0, add(cardNeed) - add(S.cardlog.filter(e => inW(e) && e.type === 'refund')) - (run ? add(S.moves.filter(m => inW(m) && m.from === 'joint' && m.to === 'card')) : 0)) * (run ? 1 : 0) + potOwed('bills').owe, bought = add(S.spending.filter(x => inW(x) && ['joint', 'bills'].includes(x.paidFrom) && ESS_CATS.includes(x.cat)).concat(cardNeed.filter(x => ESS_CATS.includes(x.cat)))), need = iso(today()) === iso(z) ? back : back + Math.max(0, L - bought);
                const tr = (S.weeks[iso(ws)] || {}).transfers || {}; let pin = 0, pout = 0;
                for (const x of stepsFor(ws)) if (x.amount != null && !tr[x.id]){ if (STEP_IN[x.id]) pin += x.amount; else if (x.fc === 'joint') pout += x.amount; }
                for (const x of accOut('joint', addDays(today(), 1), z)) pout += x.amt;
                const r2 = v => Math.round(v * 100) / 100, J = jointShow(ws);
                return {real: s0.v, need: r2(need), pin, pout, v: J.v, after: J.after, wantV: r2(Math.min(s0.v, s0.v + pin - pout) - need), wantAfter: r2(s0.v + pin - pout - need)}; }""")
            if j: check(f"Joint tile {label}: free money starts from the money really in the Joint (what was there on Monday included), never from the week's plan alone", abs(j['v'] - j['wantV']) < .02 and abs(j['after'] - j['wantAfter']) < .02, j)
    step('free money', f_free)

    # ---- 5b. lists that only grow: one short line per entry, this week open, older weeks folded, and what was opened stays open ----
    def f_lists():
        load(NOW)
        for tab, sub, name, key in [('money', 'spending', 'purchases', 'buys'), ('money', 'debts', 'card log', 'card'), ('money', 'transfers', 'moves', 'moves'), ('money', 'transfers', 'transfers to Brazil', 'wise'), ('money', 'energy', 'readings', 'reads'), ('week', 'week', 'money checks', 'checks'), ('settings', 'history', 'History', 'hist')]:
            ev(f"() => {{ S.eOpen = {{}}; S.tab = '{tab}'; S.sub.{tab} = '{sub}'; render(); window.__elist = '{key}'; }}")
            r = ev("""() => { const el = () => document.querySelector(`#view .elist[data-list="${window.__elist}"]`); let L = el(); if (!L) return null; const now = iso(weekStartOf(today()));
                const weeks = [...L.querySelectorAll('.eweek')], wrong = weeks.filter(d => d.open !== d.dataset.fold.endsWith(':' + now)).map(d => d.dataset.fold);
                for (let i = 0; i < 3 && !L.querySelector('.eline'); i++){ const f = [...L.querySelectorAll('.eweek')].find(x => !x.open); if (!f) break; S.eOpen[f.dataset.fold] = true; render(); L = el(); }   // nothing this week: open the newest fold, whose lines are only drawn then
                const line = L.querySelector('.eline'), r = {weeks: weeks.length, lines: L.querySelectorAll('.eline').length, wrong, table: !!L.closest('section').querySelector('table')};
                if (line) { line.open = true; line.dispatchEvent(new Event('toggle')); render(); r.kept = !!document.querySelector(`#view .eline[data-fold="${line.dataset.fold}"]`)?.open; }
                return r; }""")
            if r is None: notes[f'list {name}'] = 'nothing logged'; continue
            check(f"{name}: one short line per entry, this week open, older weeks folded, a line opened stays open", r['lines'] and not r['wrong'] and not r['table'] and r.get('kept', True), r)
        # the folds by month and year: the kit makes its own entries and states the rule itself
        r = ev("""() => { const t = today(), y = t.getFullYear(), ws = weekStartOf(t), cut = weekStartOf(monthStart(t)), d = (Y, M, D) => new Date(Y, M, D);
            const days = [t, addDays(cut, 1), d(y, 0, 15), d(y - 1, 11, 10), d(y - 1, 2, 3), d(y - 3, 5, 20)].filter((x, i) => i < 2 || x < cut);
            const rows = days.map((x, i) => ({id: 'k' + i, d: x, sum: 1, draw: () => ({what: 'kit', amt: '€1.00', body: 'kit'})}));
            S.eOpen = {}; const box = document.createElement('div'); box.innerHTML = entryWeeks('kit', rows); const L = box.firstElementChild, top = [...L.children];
            const want = []; const wk = new Set(days.filter(x => x >= cut).map(x => iso(weekStartOf(x)))); [...wk].sort().reverse().forEach(k => want.push(k));
            const mo = new Set(days.filter(x => x < cut && x.getFullYear() === y).map(x => iso(x).slice(0, 7))); [...mo].sort().reverse().forEach(k => want.push(k));
            const yr = new Set(days.filter(x => x < cut && x.getFullYear() < y).map(x => String(x.getFullYear()))); [...yr].sort().reverse().forEach(k => want.push(k));
            const got = top.map(x => x.dataset.fold.slice(4)), opened = top.filter(x => x.open).map(x => x.dataset.fold.slice(4));
            const folded = top.filter(x => !x.open).every(x => !x.querySelector('.eline') && 'later' in x.dataset);   // a folded line costs nothing: its entries are drawn when it's opened
            S.eOpen = new Proxy({}, {get: () => true, has: () => true}); box.innerHTML = entryWeeks('kit', rows); top.splice(0, top.length, ...box.firstElementChild.children); S.eOpen = {};
            const inYears = top.filter(x => /^kit:\\d{4}$/.test(x.dataset.fold)).map(x => [...x.children].filter(c => c.classList.contains('eweek')).map(c => c.dataset.fold.slice(4)));
            const counts = top.map(x => x.querySelectorAll('.eline').length).reduce((a, b) => a + b, 0);
            return {got, want, opened, folded, now: iso(ws), inYears, counts, n: rows.length}; }""")
        check("lists that only grow: this month by week (this week open), each earlier month of this year one folded line, each earlier year one folded line with its months inside, nothing lost", r['got'] == r['want'] and r['opened'] == [r['now']] and r['folded'] and all(len(m) >= 1 and all(len(k) == 7 for k in m) for m in r['inYears']) and r['counts'] == r['n'], r)
        # opening a folded week draws its entries, and they stay
        ev("() => { S.eOpen = {}; S.tab = 'money'; S.sub.money = 'spending'; render(); }"); n = ev("() => { const d = document.querySelector('#view .elist .eweek[data-later]'); if (!d) return -1; window.__f = d.dataset.fold; d.querySelector('summary').click(); return d.querySelectorAll('.eline').length; }"); w(300)
        if n >= 0: check('lists that only grow: a tap on a folded week draws its entries', n == 0 and ev("() => { const d = document.querySelector(`#view .eweek[data-fold=\"${window.__f}\"]`); return d.open && d.querySelectorAll('.eline, .eweek').length > 0; }"))
    step('lists', f_lists)

    # ---- 5b-2. the speed that lasts (18 Dec 2026): the big sums are kept until a document or the day changes, only what's needed is read, and 3 years of data stay quick ----
    ALL = "const all = () => { const k = {...S.sub}; for (const [t, s] of " + json.dumps(TABS) + ") { S.tab = t; if (s != null) S.sub[t] = s; render(); } S.canWrite = false; render(); S.canWrite = true; S.sub = k; S.tab = 'today'; render(); }, dump = () => Object.fromEntries([...kept.v].map(([k, v]) => [k, JSON.stringify(v)])), off = (a, b) => Object.keys(a).filter(k => k in b && a[k] !== b[k]);"
    def f_kept():
        load(NOW.replace(hour=0, minute=5))
        a = ev("() => { " + ALL + " kept.v.clear(); all(); window.__a = dump(); const m = kept.v; all(); return {n: kept.v.size, same: kept.v === m}; }")
        check('kept sums: going through every screen again works nothing out twice', a['same'] and a['n'] > 20, a)
        pg.clock.set_fixed_time(iso(NOW.replace(hour=23, minute=55)))
        b = ev("() => { " + ALL + " const h = S.changelog; kept.v.clear(); S.changelog = []; all(); const x = off(window.__a, dump()); S.changelog = h; return x; }")
        check('kept sums: none of them reads the time of day or History', not b, b)
        # after a purchase, its Undo and a ticked transfer, what's kept is what would be worked out again from nothing
        at(NOW); ev("() => { S.f.spend = {date: iso(today()), what: 'Kit kept', amount: '12.34', cat: 'Groceries', paidFrom: 'joint', who: 'both', kind: 'need', told: 'before', note: ''}; }"); c = []
        fresh = lambda: ev("() => { " + ALL + " all(); const x = dump(); kept.v.clear(); all(); return off(x, dump()); }")
        ev("() => { " + ALL + " all(); window.__j = jointNow().v; }"); ev("async () => { await spendSave(); }"); w(400); c += fresh(); j1 = ev("() => jointNow().v - window.__j")
        sid = ev("() => S.spending.find(x => x.what === 'Kit kept').id"); act('spendDel', id=sid); act('spendDel', id=sid); c += fresh(); j2 = ev("() => jointNow().v - window.__j")
        ev("async () => { const k = iso(weekStartOf(today())), t = !((S.weeks[k] || {}).transfers || {}).ef; await weekUpdate(k, {transfers: {ef: t}}); }"); w(400); c += fresh()
        check('kept sums: a purchase, its Delete and a transfer each change them at once, and what’s kept is what a fresh sum gives', not c and abs(j1 + 12.34) < .01 and abs(j2) < .01, [c, j1, j2])
        at(NOW + datetime.timedelta(days=1)); check('kept sums: a new day works them out again', ev("() => kept.on === iso(today())") and not fresh())
    step('kept', f_kept)

    def f_load():   # what's read when the app opens, when the phone wakes up, and when older History is asked for
        load(NOW); first = ev("() => S.db.history.from()"); want = (NOW.replace(day=1) - datetime.timedelta(days=1)).replace(day=1).date().isoformat()
        old = [k for k, c in seed['changelog'].items() if c['date'] < want and not c.get('rory') or c.get('tell') == 'wins']; n = ev("() => S.changelog.filter(x => x.tell !== 'wins').length")   # the app's own line for a new milestone or surprise, written on opening, is new
        check('opening: History comes from last month on, with every decision; nothing else is left out', first == want and n == len(seed['changelog']) - len(old) and ev("() => DATA_COLLS.filter(k => k !== 'changelog').every(k => Object.keys(S[k] || {}).length === Object.keys(window.__store[k] || {}).length)"), [first, want, n, len(old)])
        wake = lambda: (ev("() => { window.__calls.length = 0; window.dispatchEvent(new Event('online')); }"), w(500), ev("() => window.__calls.filter(x => /docs/.test(x)).length"))[2]
        ev("() => { window.__b = {bills: S.bills, spending: S.spending, checks: S.checks}; }")
        c0 = wake(); check('waking up with nothing new: two small questions, and no sum is thrown away', c0 == 2 and ev("() => S.bills === window.__b.bills && S.spending === window.__b.spending && S.checks === window.__b.checks"), c0)
        ev("() => { const b = S.bills[0], s = S.spending[0]; window.__del = s.id; window.__bid = b.id; const {id, ...d} = b; __other.set('bills', id, {...d, note: 'Kit: from the other phone'}); __other.set('spending', 'kitother', {date: iso(today()), what: 'Kit other phone', amount: 5, who: 'both', cat: 'Groceries', kind: 'need', told: 'before', paidFrom: 'joint', at: new Date().toISOString()}); __other.del('spending', s.id); }")
        wake(); r = ev("() => ({bill: S.bills.find(b => b.id === window.__bid).note, add: S.spending.some(x => x.id === 'kitother'), gone: !S.spending.some(x => x.id === window.__del), same: S.checks === window.__b.checks, all: DATA_COLLS.filter(k => k !== 'changelog').every(k => JSON.stringify(Object.keys(S[k] || {}).length) === JSON.stringify(Object.keys(window.__store[k] || {}).length))})")
        check('waking up: what the other phone changed, added and deleted meanwhile is here, and only that is drawn from new', r['bill'] == 'Kit: from the other phone' and r['add'] and r['gone'] and r['same'] and r['all'], r)
        ev("() => { S.tab = 'settings'; S.sub.settings = 'history'; render(); }"); btn = ev("() => !!document.querySelector('#view [data-act=histAll]')")
        if btn: act('histAll')
        check('History: a tap brings the older lines, then the button goes', btn and ev("() => S.changelog.length === Object.keys(window.__store.changelog).length && !document.querySelector('#view [data-act=histAll]')"))
        load(NOW); ev("async () => { await backupDownload(); }"); w(300)
        check('backup: it holds the whole History, the older lines too', ev("() => backupData().changelog.length === Object.keys(window.__store.changelog).length") and ev("() => window.__saved.length") == 1)
        load(NOW); ev("() => { S.canWrite = false; render(); }"); k = 0
        while ev("() => !S.reportWeek || S.reportWeek >= S.db.history.from()") and k < 12 and ev("() => !!S.db.history.from()"): act('wkPrev'); k += 1
        w(300); check('Rory’s report: a week older than the History on the phone brings the rest of it', ev("() => S.db.history.from() === null"), k); ev("() => { S.canWrite = true; S.reportWeek = null; }")
    step('load', f_load)

    def f_speed():   # the same household 3 years on: every screen drawn from nothing, and again with its sums kept; against today's size on the same machine, so a slow computer doesn't matter
        cdp = pg.context.new_cdp_session(pg); cdp.send('Performance.enable'); ms = lambda: next(m['value'] for m in cdp.send('Performance.getMetrics')['metrics'] if m['name'] == 'TaskDuration') * 1000
        def play(path, when):
            pg.clock.set_fixed_time(iso(when)); pg.goto('file://' + path); pg.wait_for_function("() => S.got.years && S.got.prep", timeout=60000); w(3000); first, again = {}, {}
            for tab, sub in TABS:
                ev(f"() => {{ S.tab = '{tab}'; {f'S.sub.{tab} = {json.dumps(sub)};' if sub is not None else ''} }}"); t0 = ms(); ev("() => { kept.v.clear(); render(); }"); t1 = ms(); ev("() => render()"); t2 = ms()
                first[f'{tab}/{sub or ""}'] = round(t1 - t0); again[f'{tab}/{sub or ""}'] = round(t2 - t1)
            return first, again
        BIG = TEST.replace('.html', '_big.html'); make(BIG, grow(seed, 20)); f0, a0 = play(TEST, NOW); f3, a3 = play(BIG, NOW + datetime.timedelta(days=1120)); os.remove(BIG)
        worst = lambda d: sorted(d.items(), key=lambda x: -x[1])[:3]; tot = {'first': [sum(f0.values()), sum(f3.values())], 'again': [sum(a0.values()), sum(a3.values())]}
        notes['speed'] = {'now': {'first': f0, 'again': a0}, 'years3': {'first': f3, 'again': a3}}
        check('speed: with 3 years of data the screens take at most 4 times what they take today, and none takes over a second (so a version that gets slower as the data grows can’t be published)', tot['first'][1] <= 4 * tot['first'][0] and tot['again'][1] <= 4 * max(tot['again'][0], 200) and max(f3.values()) < 1000, {'totals ms, now and in 3 years': tot, 'worst': worst(f3), 'worst again': worst(a3)})
    step('speed', f_speed)

    # ---- 5c. Today: where we're heading (the kit states the rules itself) ----
    def f_trend():
        load(NOW)
        r = ev("""() => { const c = sortedChecks().pop(), td = trendData(), sig = signals(), L = trendLight(td, sig);
            const ours = c ? num(c.joint) + num(c.ef) + num(c.aib) - num(c.card) - otherDebtAt(c.date) : null;
            const debt = sig.filter(x => ['card', 'debt'].includes(x.k) && x.st !== 'idle');
            const want = td.state === 'none' && !debt.length ? 'idle' : td.state === 'down' || debt.some(x => x.st === 'bad') ? 'bad' : td.state === 'up' && !debt.some(x => x.st === 'warn') ? 'ok' : 'warn';
            S.tab = 'money'; S.sub.money = 'balance'; S.todayOpen = ''; render();
            const st = [...document.querySelector('#view .stack').children], card = st.find(x => x.matches('details.fold') && /Where we’re heading/.test(x.querySelector('summary b').innerText)) || null;
            return {last: td.src === 'net' && td.pts.length ? Math.round(td.pts[td.pts.length - 1].v * 100) / 100 : null, ours: ours == null ? null : Math.round(ours * 100) / 100, src: td.src,
              light: L.st, want, lit: card ? [...card.querySelectorAll('.tlight')].map(x => x.className) : [], second: !!card && st[0].matches('section.panel') && st[1] === card,
              bad: card ? card.querySelectorAll('.tline.bad').length : -1, good: card ? card.querySelectorAll('.tline.ok').length : -1,
              costs: card ? [...card.querySelectorAll('.tline.bad')].every(x => /a month/.test(x.innerText)) : false, today: (S.tab = 'today', render(), !document.querySelector('#view .tlight'))}; }""")
        if r['src'] == 'net': check("the trend counts only what's ours (the Bills Pocket and the Vault are left out)", r['last'] is not None and abs(r['last'] - r['ours']) < .02, r)
        check("Balance: the traffic light is red when we're worse off or a debt is going up, green only when both go the right way", r['light'] == r['want'] and r['lit'] == [f"tlight {r['want']}"], r)
        check("Balance: where we're heading is the first line under where we stand, with at most 2 lines sinking us (each with its cost) and 2 working; Today no longer shows it", r['second'] and 0 <= r['bad'] <= 2 and 0 <= r['good'] <= 2 and r['costs'] and r['today'], r)
    step('trend', f_trend)

    # ---- 5c-2. the layout (18 Dec 2026, from Bite by Bite): one number first, one solid button, everything else one tap away and nothing lost ----
    def f_layout():
        load(NOW)
        ev("() => { window.__closed = true; S.eOpen = {}; }")   # as the app really starts: closed
        r = ev("""() => { const V = document.getElementById('view'), out = {}, J = jointShow(weekStartOf(today())), vis = e => e.getClientRects().length > 0;
          S.tab = 'today'; S.todayOpen = ''; render();
          { const N = woNow(), H = document.querySelector('.ios-hero'); const R = route(); out.route = !!R; out.hero = R && !R.ready && R.now < R.left ? H.querySelector('.hn b').textContent === money(R.now) : N ? H.querySelector('.hn b').textContent === money(weekLeft()) && H.querySelector('.hs').innerText.includes(m0(J.now != null ? J.now : J.v)) : H.querySelector('.hn b').textContent === money(J.now != null ? J.now : J.v); } out.solid = V.querySelectorAll('.ios-go').length;
          out.todayClosed = [...V.querySelectorAll('.ios-list.folds > details')].length >= 2 && [...V.querySelectorAll('.ios-list.folds > details')].every(d => !d.open); out.h = Math.round(V.getBoundingClientRect().height - ((V.querySelector('.route-l') || {closest: () => null}).closest('.panel')?.getBoundingClientRect().height || 0));
          const todos = todoList(), used = V.querySelector('.ios-go') ? iosNext(todos).used : 0; const flat = s => s.toLowerCase().replace(/[^\\p{L}\\p{N}€.%]/gu, ''); S.todoAll = true; render(); const txt = flat(V.textContent); out.lost = todos.slice(used).filter(x => !txt.includes(flat(x.txt))).length; S.todoAll = false;   // a line is drawn in two parts, what to do and its detail: every word and figure is still there
          out.hubs = {}; for (const k of ['money', 'plan', 'settings']){ S.tab = k; S.sub[k] = ''; render(); const b = [...V.querySelectorAll('[data-act=sub]')]; out.hubs[k] = b.length === SUBS[k].length && b.every(x => vis(x) && !/—|NaN|undefined/.test(x.innerText)) && !V.querySelector('.ios-back'); }
          out.bad = []; for (const [tab, sub] of [['week'], ...['money', 'plan', 'settings'].flatMap(k => SUBS[k].map(x => [k, x[0]]))]){
            S.tab = tab; if (sub) S.sub[tab] = sub; S.eOpen = {}; render();
            const f = [...V.querySelectorAll('.fold')], root = V.querySelector('.stack'), direct = [...root.children].filter(x => x.matches('section.panel') && x.querySelector(':scope > header > h2'));
            if (f.some(d => d.open && !d.querySelector(':scope > [data-open]')) || direct.length > 1 || f.some(d => !d.querySelector('summary b').textContent.trim()) || (sub && !V.querySelector('.ios-back'))) out.bad.push(`${tab}/${sub || ''}`); }
          return out; }""")
        check('Layout: Today shows the way out’s week first while it runs (else the real money), with the real money in the Joint in its first figure, then the payday route while there is one, one solid button (none when the route is all there is), then the rest folded; no To do line is lost', r['hero'] and (r['solid'] == 1 or (r['route'] and r['solid'] == 0)) and r['todayClosed'] and r['lost'] == 0 and r['h'] < 1070, r)   # 1000 until “I need money” got its own line (28 Dec 2026)
        al = ev("""() => { const V = document.getElementById('view'), L = e => Math.round(e.getBoundingClientRect().left), R = e => Math.round(e.getBoundingClientRect().right), one = a => new Set(a).size === 1, q = s => [...V.querySelectorAll(s)];
          S.tab = 'today'; S.todayOpen = ''; S.eOpen = {'today:head': true, 'today:todo': true, 'today:out': true, 'today:more': true}; render();
          const wide = q('.ios-hero, .ios-title.root').every(x => L(x) === 0 && R(x) === document.documentElement.clientWidth);   // the blue and the week's number go from edge to edge; what's in them starts and ends with the cards
          const r = {wide, hero: q('.ios-hero .ios-row .txt').map(L), text: [...q('.ios-list .ios-row .txt'), ...q('.ios-go .txt')].map(L), card: [...q('.ios-hero .hn, .ios-hero .hs'), ...q('.ios-go'), ...q('.ios-list'), ...q('.ios-title h1')].map(L), right: [...q('.ios-hero .hn, .ios-hero .hs'), ...q('.ios-go'), ...q('.ios-list'), ...q('.ios-iconbtn:last-child')].map(R),
            tap: q('button, summary').filter(b => b.getBoundingClientRect().height - (b.matches('.linkbtn') ? 2 * parseFloat(getComputedStyle(b, '::after').top) : 0) < 43.5).map(b => b.innerText.slice(0, 30)), twoLine: q('.ios-list.folds > details > summary .txt > b').filter(b => b.getClientRects().length > 1).map(b => b.innerText)};
          S.eOpen = {}; render(); return {ok: wide && one(r.hero) && one(r.text) && one(r.card) && one(r.right) && !r.tap.length && !r.twoLine.length, ...r}; }""")
        check('Layout: on Today every text starts on the same line, every card and the title share the same edges, the line titles fit one line, and every button is big enough to tap', al['ok'], al)
        wk = ev("""() => { const V = document.getElementById('view'), q = s => [...V.querySelectorAll(s)], R = e => { const g = document.createRange(); g.selectNodeContents(e); return Math.round(g.getBoundingClientRect().right); }, one = a => new Set(a).size <= 1, out = {};
          S.tab = 'week'; S.reportWeek = null; S.eOpen = {}; render(); out.dates = q('.weekbar b').length === 1 && !document.querySelector('.ios-title p'); out.state = q('.fold').filter(d => /Transfers|Money check|Report/.test(d.querySelector('summary b').textContent)).map(d => !!d.querySelector('summary .chip'));
          document.querySelector('[data-act=wkPrev]').click(); out.past = document.querySelector('.ios-title h1').textContent === 'Past week' && document.getElementById('iosnav').textContent === 'Past week'; S.reportWeek = null;
          S.tab = 'pay'; render(); out.undo = q('.paidlist .linkbtn').map(R); out.sums = q('.paidlist .mono').map(R); out.main = q('.payacts .btn').map(b => Math.round(b.getBoundingClientRect().height));
          S.tab = 'money'; S.sub.money = 'bills'; render(); out.bar = document.getElementById('iosnav').textContent; S.sub.money = ''; render();
          out.ok = out.dates && out.state.length === 3 && out.state.every(Boolean) && out.past && one(out.undo) && one(out.sums) && out.main.every(h => h >= 44) && out.bar === 'Bills'; return out; }""")
        check('Layout: Week shows its dates once and each step its own state; in Pay the amounts and the Undo each end on one line and the buttons are 44 px; the small bar on top says the name of the screen', wk['ok'], wk)
        mn = ev("""() => { const V = document.getElementById('view'), q = s => [...V.querySelectorAll(s)], L = e => Math.round(e.getBoundingClientRect().left), R = e => Math.round(e.getBoundingClientRect().right), one = a => new Set(a).size <= 1, out = {bad: []}, bad = (c, t) => { if (!c) out.bad.push(t); };
          for (const [s] of SUBS.money){ S.tab = 'money'; S.sub.money = s; S.eOpen = {}; render();
            bad(one(q('.stack > .fold > summary b').map(L)) && one(q('.stack > .fold > summary > svg').map(R)), `${s}: lines`);
            bad(!q('.fold > summary b').some(b => b.getClientRects().length > 1 && b.textContent.length < 34), `${s}: a title on two lines`);
            q('details').forEach(d => d.open = true);
            bad(!q('.fold > .panel > header > .mono').some(m => m.offsetParent), `${s}: a figure left alone under its title`);
            bad(one(q('.hbars').map(h => new Set([...h.querySelectorAll('.ht')].map(L)).size)) , `${s}: bars`);
            bad(q('div.seg').every(g => { const b = [...g.children]; return Math.abs(Math.max(...b.map(R)) - R(g)) <= 3; }), `${s}: choices do not fill their line`);
            bad(q('.vsave input').every(i => i.clientWidth > 120), `${s}: the Vault box`);
            bad(q('svg.chart').filter(c => !c.closest('.preview')).every(c => { const k = c.getBoundingClientRect().width / c.viewBox.baseVal.width; return [...c.querySelectorAll('text')].every(t => !t.textContent || parseFloat(t.getAttribute('font-size')) * k >= 8.5); }), `${s}: letters of a chart too small`); }
          const b = document.createElement('div'); b.className = 'ios-tile'; b.style.width = '165px'; b.innerHTML = '<b>€110,451.90</b>'; document.querySelector('#view > .stack').append(b); iosCards(document.getElementById('view')); bad(b.firstChild.getClientRects().length && b.firstChild.offsetHeight < 34, 'a big amount breaks in a tile');
          S.eOpen = {}; S.sub.money = ''; render(); return out; }""")
        check('Layout: in Money every line starts and ends in one column with its figure on it, choices fill their line, bars share one column, charts can be read and a big amount stays on one line', not mn['bad'], mn['bad'])
        fm = ev("""() => { const V = document.getElementById('view'), out = new Set(), box = e => e.getBoundingClientRect(), vis = e => box(e).width > 1 && !e.closest('.preview,svg'), W = innerWidth;
          const look = n => { for (const e of V.querySelectorAll('input:not([type=checkbox]),select,textarea,.btn,.chip,.acc,p,small,span,b,label,h2,h3')){ if (!vis(e)) continue; const r = box(e), c = getComputedStyle(e);
              if (e.matches('input,select,textarea') && r.height < 40) out.add(`${n}: a low box ${e.id}`);
              if (e.matches('.fld > :is(input,select,textarea)')){ const p = box(e.parentElement); if (Math.abs(r.left - p.left) > 1 || Math.abs(r.right - p.right) > 1) out.add(`${n}: a box not as wide as its line ${e.id}`); }
              if (e.matches('select') && c.appearance !== 'none') out.add(`${n}: a menu with the phone's own arrow`);
              if (e.matches('.chip,.acc') && !e.closest('.gate') && c.textTransform === 'uppercase') out.add(`${n}: a label in capitals`);
              if ((r.left < 15 || r.right > W - 15) && e.textContent.trim()) out.add(`${n}: text on the edge "${e.textContent.trim().slice(0, 24)}"`); } };
          S.canWrite || out.add('not Thiago'); S.err = ''; S.todayOpen = '';
          for (const [t, u] of [['week'], ...['money', 'plan', 'settings'].flatMap(k => SUBS[k].map(x => [k, x[0]]))]){ S.tab = t; if (u) S.sub[t] = u; S.eOpen = {}; render(); V.querySelectorAll('details').forEach(d => d.open = true); look(`${t}/${u || ''}`); }
          S.tab = 'today'; for (const v of ['log', 'check', 'add']){ S.todayOpen = v; render(); look(v); } S.todayOpen = ''; for (const k of ['money', 'plan', 'settings']) S.sub[k] = ''; render(); return [...out]; }""")
        check('Layout: on every screen the boxes to type in fill their line at one height with the same arrow, the labels are in normal letters and no text sits on the edge of the screen', not fm, fm)
        pn = ev("""() => { const V = document.getElementById('view'), q = s => [...V.querySelectorAll(s)], L = e => Math.round(e.getBoundingClientRect().left), R = e => Math.round(e.getBoundingClientRect().right), one = a => new Set(a).size <= 1, out = {bad: []}, bad = (c, t) => { if (!c) out.bad.push(t); };
          for (const [s] of SUBS.plan){ S.tab = 'plan'; S.sub.plan = s; S.eOpen = {}; S.err = ''; render();
            bad(one(q('.stack > .fold > summary b').map(L)) && one(q('.stack > .fold > summary > svg').map(R)), `${s}: lines`);
            bad(!q('.fold > summary small').some(b => b.offsetHeight > 24), `${s}: a line's note on two lines`);
            q('details').forEach(d => d.open = true);
            bad(q('svg.chart').every(c => { const k = c.getBoundingClientRect().width / c.viewBox.baseVal.width; return [...c.querySelectorAll('text')].every(t => !t.textContent || parseFloat(t.getAttribute('font-size')) * k >= 8.5); }), `${s}: letters of a chart too small`);
            bad(!q('.panel').some(p => /-€/.test(p.innerText)), `${s}: two kinds of minus`);
            bad(q('.rung').every(r => R(r) === R(r.lastElementChild)), `${s}: the dates of the stages`); }
          S.sub.plan = 'budget'; S.f.wiRm = {}; render(); const pk = () => V.querySelector('[data-fold="pick:wi"]'), b = pk().querySelector('button'), name = b.querySelector('.txt').textContent;
          b.click(); bad(pk().querySelector('summary').textContent.includes(name) && pk().querySelector('[aria-pressed="true"]') && !!V.querySelector('.verdict') && pk().open, 'a bill chosen in What if'); S.f.wiRm = {};
          S.sub.plan = 'compare'; cmpNewForm(); render(); bad(q('.stack > .panel').length === 1 && !!V.querySelector('#cmpPanel') && !q('[data-act=cmpNew]').length, 'a comparison opens on its own'); S.f.cmp = null;
          S.eOpen = {}; S.sub.plan = ''; render(); return out; }""")
        check('Layout: in Plan the notes fit one line, the stages and their dates each share a column, charts can be read, the bills to choose from are a list, and a comparison opens on its own', not pn['bad'], pn['bad'])
        sn = ev("""() => { const V = document.getElementById('view'), q = s => [...V.querySelectorAll(s)], L = e => Math.round(e.getBoundingClientRect().left), R = e => Math.round(e.getBoundingClientRect().right), one = a => new Set(a).size <= 1, out = {bad: []}, bad = (c, t) => { if (!c) out.bad.push(t); };
          for (const [s] of SUBS.settings){ S.tab = 'settings'; S.sub.settings = s; S.eOpen = {}; S.err = ''; render(); const T = V.querySelector('h1')?.innerText;
            bad(one(q('.stack > .fold > summary b').map(L)) && !q('.stack .stack').length, `${s}: lines`);
            bad(!q('.panel h2').some(h => h.innerText === T), `${s}: the title twice`);
            q('details').forEach(d => d.open = true);
            bad(!q('.panel .form > .fld :is(input:not([type=checkbox]),select,textarea)').some(e => R(e) !== R(e.closest('.form'))), `${s}: a field not as wide as the form`); }
          S.sub.settings = 'setup'; render(); bad(/Plan settings.*Backup.*Notifications/s.test(q('.stack > .fold').map(f => f.innerText).join(' ')), 'Setup: the three lines');
          S.sub.settings = 'history'; render(); q('details').forEach(d => d.open = true); bad(!q('.elist[data-list=hist] .eline > summary').some(x => x.offsetHeight > 40), 'History: a line on two lines');
          S.sub.settings = 'health'; render(); bad(!q('.todo li').some(x => '!•✓✕'.includes(x.innerText.trim()[0])), 'System: a sign on its own');
          S.eOpen = {}; S.sub.settings = ''; S.tab = 'today'; render(); return out; }""")
        check('Layout: in Settings no title shows twice, the lines share one column, fields are as wide as the form and each change in History is one line', not sn['bad'], sn['bad'])
        check('Layout: Money, Plan and Settings open on an overview with every section in it, each with its number', all(r['hubs'].values()), r['hubs'])
        check('Layout: in every section the first card is open and each other card is one line that opens (open from the start only when the screen says so: data-open), with the way back on top', not r['bad'], r['bad'])
        f = ev("""() => { S.tab = 'money'; S.sub.money = ''; S.eOpen = {}; render(); document.querySelector('#view [data-v=debts]').click(); const a = S.sub.money === 'debts';
          const d = document.querySelector('#view .fold'); d.querySelector('summary').click(); return a; }"""); w(200)
        g = ev("() => { render(); const d = document.querySelector('#view .fold'), open = d.open; document.querySelector('#view .ios-back').click(); return {open, back: S.sub.money === '' && !!document.querySelector('#view .ios-tile.hub')}; }")
        check('Layout: a tile opens its section, an opened line stays open after the screen is drawn again, and the way back returns to the overview', f and g['open'] and g['back'], g)
        ev("() => document.querySelector('.iostabs .fab').click()"); w(200)
        p = ev("() => { const s = document.querySelector('.ios-sheet'); return s ? [...s.querySelectorAll('.ios-row')].map(x => (x.dataset.v || x.dataset.to)) : null; }")
        check('Layout: the + opens Log a purchase, Check a purchase, Add money, Pay (in Week) and Money check (in Week)', p == ['log', 'check', 'add', 'week', 'week'], p)
        o = ev("() => { const out = []; for (const v of ['log', 'check', 'add']){ S.tab = 'today'; S.todayOpen = 'plus'; render(); document.querySelector(`.ios-sheet [data-v=${v}]`).click(); out.push(S.todayOpen === v && !!document.querySelector('.ios-sheet input')); } S.todayOpen = ''; render(); return out; }")
        check('Layout: each of them opens its form', all(o), o)
        ev("() => { window.__closed = false; S.eOpen = {}; }")
    step('layout', f_layout)

    # ---- 5c-3. motion (28 Dec 2026): what moves ends exactly as it was drawn, leaves nothing behind, and the eye hides every amount without touching the data ----
    def f_motion():
        load(NOW); GO = [('today', ''), ('week', ''), ('money', ''), ('money', 'bills'), ('money', ''), ('plan', ''), ('plan', 'wayout'), ('settings', ''), ('today', '')]
        go = "([t, s]) => { S.tab = t; if (SUBS[t]) S.sub[t] = s; S.todayOpen = ''; render(); }"; txt = "() => document.getElementById('view').textContent"
        still = []
        for x in GO: ev(go, list(x)); still.append(ev(txt))
        pg.emulate_media(reduced_motion='no-preference'); moved, mid, left = [], 0, []
        for x in GO:
            ev(go, list(x)); w(60); mid += ev("() => document.getAnimations().length"); w(1500); moved.append(ev(txt))
            left.append(ev("() => document.querySelectorAll('.motion-old,.motion-sheet').length + document.getAnimations().filter(a => a.playState === 'running').length"))
        check('Motion: screens move, and every one ends with the very same text as without motion, with nothing left behind', mid > 0 and moved == still and not any(left), {'mid': mid, 'differ': [GO[i] for i in range(len(GO)) if moved[i] != still[i]], 'left': left})
        ev("() => { S.tab = 'today'; render(); document.querySelector('.iostabs .fab').click(); }"); w(700); up = ev("() => document.querySelectorAll('#view .ios-sheet').length")
        ev("() => document.querySelector('.ios-sheet .shh button').click()"); w(60); going = ev("() => [document.querySelectorAll('#view .ios-sheet').length, document.querySelectorAll('.motion-sheet').length]"); w(700)
        check('Motion: a sheet slides away when closed and is gone', up == 1 and going == [0, 1] and ev("() => document.querySelectorAll('.ios-sheet').length") == 0 and not ev("() => document.body.classList.contains('sheet-open')"), [up, going])
        ev("() => { S.tab = 'today'; window.__closed = true; S.eOpen = {}; render(); }"); w(900)
        def tap(): ev("() => document.querySelector('#view .folds summary').click()"); w(700); return ev("() => document.querySelector('#view .folds details').open")
        a, b = tap(), tap(); check('Motion: a line opens with a tap and closes with the next', a is True and b is False, [a, b])
        n0 = ev("() => S.changelog.length"); shows = []
        for x in GO:
            ev(go, list(x)); ev("() => { if (!S.hide) document.querySelector('[data-act=hide]').click(); }"); w(900)
            shows += ev("() => document.getElementById('view').innerText.match(/€\\s?\\d[\\d.,]*/g) || []")
        ev("() => { S.tab = 'today'; render(); document.querySelector('[data-act=hide]').click(); }"); w(1500)
        check('The eye hides every amount on every screen, brings them all back, and writes nothing', not shows and ev(txt) == still[-1] and ev("() => S.changelog.length") == n0 and not ev("() => S.hide"), shows[:8])
        pg.emulate_media(reduced_motion='reduce')
    step('motion', f_motion)

    # ---- 5c-4. typing (28 Dec 2026): the box being typed in is never replaced, no letter or cursor is lost, the screen waits for a pause, and a screen patched in place is the same as one drawn from nothing ----
    def f_typing():
        load(NOW); fresh = "() => { const a = document.getElementById('view').cloneNode(true), v = [...document.querySelectorAll('#view :is(input,select,textarea)')].map(x => [x.value, x.checked]); shown = null; render(); const b = document.getElementById('view'), z = [...b.querySelectorAll('input,select,textarea')].map(x => [x.value, x.checked]); return a.isEqualNode(b) && JSON.stringify(v) === JSON.stringify(z); }"
        out = {}
        for name, go, key, text in (('Check a purchase', "S.tab = 'today'; S.todayOpen = 'check'; S.f.check = {}", 'check.what', 'headphones'), ('its amount', "S.tab = 'today'; S.todayOpen = 'check'; S.f.check = {what: 'x'}", 'check.price', '125'), ('a new bill', "S.tab = 'money'; S.sub.money = 'bills'; S.f.bill = {}; go('bills')", 'bill.name', 'kit gym'), ('the money check', "S.tab = 'week'; S.eOpen = {}", 'chk.joint', '512.35')):
            ev("() => { %s; render(); }" % go); w(200)
            if name == 'a new bill': ev("() => [...document.querySelectorAll('#view button')].find(b => /Add a bill/.test(b.textContent)).click()"); w(300)
            if not ev("k => { const e = document.querySelector(`#view [data-f=\"${k}\"]`); if (!e) return false; for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; e.value = ''; e.focus(); window.__el = e; window.__n = 0; if (!window.__draw){ window.__draw = render; render = function(){ window.__n++; return window.__draw(); }; } return true; }", key): out[name] = 'no field'; continue
            for ch in text: pg.keyboard.type(ch); w(40)
            during = ev("() => window.__n"); w(600)
            pg.keyboard.press('ArrowLeft'); pg.keyboard.type('7'); w(600); want = text[:-1] + '7' + text[-1]
            r = ev("k => { const e = document.querySelector(`#view [data-f=\"${k}\"]`), [f, ...x] = k.split('.'); return {kept: e === window.__el, on: document.activeElement === e, v: e.value, s: String(S.f[f][x.join('.')]), n: window.__n}; }", key)
            if not (r['kept'] and r['on'] and r['v'] == want == r['s'] and during == 0 and 1 <= r['n'] <= 3 and ev(fresh)): out[name] = [r, during, want]
        check('Typing: every letter stays, in its box and with its cursor, and the screen follows after a pause', not out, out)
        diff = []
        for t, s in ev("() => [['today', ''], ['week', ''], ...['money', 'plan', 'settings'].flatMap(k => [[k, ''], ...SUBS[k].map(y => [k, y[0]])])]"):
            ev("([t, s]) => { S.f = {}; S.todayOpen = ''; S.tab = t; if (SUBS[t]) S.sub[t] = s; render(); S.hide = true; render(); S.hide = false; render(); }", [t, s])
            if not ev(fresh): diff.append(f'{t}/{s}')
        check('Every screen patched in place is the same as one drawn from nothing', not diff, diff)

        # what's typed in a long box or chosen in a list stays when the screen is drawn again in the middle (a save, or news from the other phone)
        kept = ev("""() => { const out = [], put = (e, v) => { e.focus(); e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); };
          for (const [t, s, open] of [['week', ''], ['today', '', 'log'], ['today', '', 'add'], ['plan', 'ready'], ['money', 'energy'], ['money', 'debts'], ['money', 'transfers'], ['settings', 'setup']]){
            S.f = {}; S.tab = t; if (SUBS[t]) S.sub[t] = s; S.todayOpen = open || ''; render();
            for (const e of [...document.querySelectorAll('#view textarea[data-f],#view select[data-f]')]){ if (!e.isConnected) continue; const v = e.tagName === 'SELECT' ? e.options[e.options.length - 1].value : 'kit: two words'; put(e, v); render();
              const n = document.querySelector(`#view [data-f="${CSS.escape(e.dataset.f)}"]`); if (n && n.value !== v) out.push([t, s, e.dataset.f, n.value]); } }
          S.f = {}; S.tab = 'money'; S.sub.money = 'energy'; render(); const other = document.getElementById('f_ent_night').value; put(document.getElementById('f_ent_day'), '0.5'); render();
          if (!other || document.getElementById('f_ent_night').value !== other) out.push('the other electricity prices left their boxes'); S.f = {}; return out; }""")
        check('A long text, a choice and the other prices stay in their boxes when the screen is drawn again', not kept, kept)
        twice = ev("""() => { const out = []; for (const [t, s] of [['today', ''], ['week', ''], ...['money', 'plan', 'settings'].flatMap(k => [[k, ''], ...SUBS[k].map(y => [k, y[0]])])]){ S.tab = t; if (SUBS[t]) S.sub[t] = s; S.todayOpen = ''; render();
          for (const [sel, id] of [['[id]', x => x.id], ['#view details[data-fold]', x => x.dataset.fold]]){ const all = [...document.querySelectorAll(sel)].map(id), d = all.filter((x, i) => all.indexOf(x) !== i); if (d.length) out.push([t, s, d.slice(0, 3)]); } } return out; }""")
        check('No two boxes or lines on a screen share a name', not twice, twice)
    step('typing', f_typing)

    # ---- 5b. two money checks on the same day: the later one is the one that counts ----
    def f_sameday():
        load(NOW)
        c = ev("() => { const c0 = sortedChecks().filter(c => ['joint','bills','vaults','ef','aib','card'].every(k => has(c[k]))).pop(); return c0 ? {joint: num(c0.joint), bills: num(c0.bills), vaults: num(c0.vaults), ef: num(c0.ef), aib: num(c0.aib), card: num(c0.card)} : null; }")
        if not c: return
        for k in range(2):
            ev(f"() => {{ S.f.chk = {{date: iso(today()), joint: '{c['joint'] + k}', bills: '{c['bills']}', vaults: '{c['vaults']}', ef: '{c['ef']}', aib: '{c['aib']}', card: '{c['card']}', kwh: '', note: ''}}; S.tab = 'week'; render(); }}"); act('chkSave'); w(400)
            pg.clock.set_fixed_time(iso(NOW + datetime.timedelta(minutes=5 * (k + 1)))); 
        last = ev("() => { const r = latestRec(); return r ? num(r.c1.joint) : null; }")
        check('two money checks on the same day: the later one counts', last is not None and abs(last - (c['joint'] + 1)) < .01, last)
    step('same-day checks', f_sameday)

    # ---- 6. Bills Pocket touched by hand, and put back ----
    def f_rule1():
        load(NOW); ev("async () => { for (const m of S.moves.filter(m => m.to === 'bills' && m.date === iso(today()))) await S.db.doc('moves/' + m.id).delete(); }"); w(300); o0 = num("potOwed('bills').owe")   # what went in earlier the same day would pay for it
        ev(f"() => {{ S.f.mv = {{date: '{NOW.date()}', from: 'bills', to: 'joint', amount: '10', note: 'kit', kind: 'extra', bill: ''}}; }}"); act('mvSave')
        check('Bills Pocket by hand: €10 more to put back', abs(num("potOwed('bills').owe") - o0 - 10) < .01 and ev("() => todoList().some(x => x.txt.startsWith('Put '))"))
        ev(f"() => {{ S.f.mv = {{date: '{NOW.date()}', from: 'joint', to: 'bills', amount: '10', note: 'kit back', kind: 'extra', bill: ''}}; }}"); act('mvSave')
        check('put back: owed goes back to where it was', abs(num("potOwed('bills').owe") - o0) < .01, ev("() => S.err"))
    step('rule 1', f_rule1)

    # ---- 7. electricity: a lower month-to-date and a future day are refused ----
    def f_energy():
        load(NOW)
        check('electricity: a day that hasn\'t happened is refused', bool(ev(f"() => enReadCheck('{(NOW + datetime.timedelta(days=3)).date()}', 50)")))
        last = ev("() => { const r = (EN().readings || []).filter(x => x.upTo).sort((a, b) => a.upTo.localeCompare(b.upTo)).pop(); return r || null; }")
        if last and num(f"pd('{last['upTo']}') <= today() ? 1 : 0"):
            nxt = ev(f"() => {{ const d = addDays(pd('{last['upTo']}'), 1); return d <= today() && iso(d).slice(0, 7) === '{last['upTo'][:7]}' ? iso(d) : null; }}")
            if nxt and float(last.get('kwh') or 0) > 1: check('electricity: a lower month-to-date is refused', bool(ev(f"() => enReadCheck('{nxt}', {float(last['kwh']) - 1})")))
            if nxt and float(last.get('kwh') or 0) > 1: check('electricity: the same kWh for a later day is refused (the app hadn’t added that day yet)', 'same as' in (ev(f"() => enReadCheck('{nxt}', {float(last['kwh'])})") or ''))
    step('energy', f_energy)

    # ---- 7b. electricity month by month: the app shows one month at a time, counting from the 1st ----
    def f_energy2():
        load(NOW)
        if not ev("() => typeof enMonths === 'function'"): notes['energy2'] = 'no month-by-month view in this version'; return
        F0 = ev("() => { const F = enForecast(); return {used: F.used, kwh: F.kwh, cost: F.cost}; }")
        ms = ev("() => { const F = enForecast(); return enMonths(F).reduce((a, x) => a + x.inKwh, 0); }")
        check('electricity: the months add up to the whole bill period', abs(ms - F0['kwh']) < 1.5, f"{round(ms, 1)} vs {round(F0['kwh'], 1)}")
        usual = ev("() => enUsualRate('')")
        d1 = (NOW.replace(day=1) + datetime.timedelta(days=1)).date()
        if d1 < NOW.date():
            big = round(usual * 31, 1)
            msg = ev(f"() => enReadCheck('{d1}', {big})")
            check("electricity: last month's total saved as this month is refused, and the message says which month", bool(msg) and 'month' in msg, msg)
        lastday = ev("() => enUpTo('last', '')")
        check("electricity: choosing last month saves it as that month's final total", lastday == ev("() => iso(addDays(enMonthStart(today()), -1))"), lastday)
        # a new number for the same month replaces the old one: only the difference counts
        mk = ev("() => iso(today()).slice(0, 7)")
        cur = ev(f"() => {{ const r = EN().readings.filter(x => x.upTo && x.upTo.slice(0, 7) === '{mk}').sort((a, b) => a.upTo.localeCompare(b.upTo)).pop(); return r || null; }}")
        y = (NOW - datetime.timedelta(days=1)).date()
        if cur and cur['upTo'] < str(y):
            u0 = ev("() => enForecast().used")
            ok = ev(f"async () => !!(await enReadSave('{y}', {float(cur['kwh']) + 10}))"); w(500)
            u1 = ev("() => enForecast().used")
            check('electricity: a new reading adds only what changed (+10 kWh), never the whole number again', ok and abs(u1 - u0 - 10) < .6, f'{round(u0, 1)} -> {round(u1, 1)}')
        elif not cur and NOW.day >= 3:
            u0 = ev("() => enForecast().used")
            ok = ev(f"async () => !!(await enReadSave('{y}', {round(usual * (y.day), 1)}))"); w(500)
            ok2 = ev(f"async () => !!(await enReadSave('{y}', {round(usual * (y.day), 1) + 10}))"); w(500)
            u1 = ev("() => enForecast().used")
            check('electricity: saving the same day twice replaces it, never adds both', ok and ok2 and abs(u1 - u0 - round(usual * y.day, 1) - 10) < 1, f'{round(u0, 1)} -> {round(u1, 1)}')
        check('self-check: no reading looks like the wrong month', not ev("() => enSuspect().length"), ev("() => enSuspect().map(x => x.r.upTo + ' ' + x.r.kwh)"))
        ev("() => { S.tab = 'money'; S.sub.money = 'energy'; render(); }")
        v = view()
        check('Electricity tab: month by month and the reading form with the month choice', 'The bill, month by month' in v and 'Which month does the app show?' in v and not any(s in v for s in BAD))
        # the card reads answer first (14 Nov 2026, asked by Thiago): the estimated bill big, the period's kWh as a bar, one tidy row per month that opens its numbers
        mb = ev("""() => { const sec = [...document.querySelectorAll('#view section.panel')].find(x => x.querySelector('h2') && x.querySelector('h2').textContent === 'The bill, month by month'); if (!sec) return null;
            const F = enForecast(), MS = enMonths(F); sec.querySelectorAll('details').forEach(d => d.open = true);
            const rows = [...sec.querySelectorAll('.ios-list > details > summary.ios-row')];
            return {big: (sec.querySelector('.bighead > b') || {}).textContent, want: money(F.cost), bar: !!sec.querySelector('.bbar i'), rows: rows.length, months: MS.length,
              ends: rows.map(r => r.querySelector('.end').textContent), names: rows.map(r => r.querySelector('.txt').firstChild.textContent), monthNames: MS.map(x => x.name),
              bodies: [...sec.querySelectorAll('.rowbody .kv')].length, inline: [...sec.querySelectorAll('[style]')].filter(e => !e.matches('.bbar i')).length}; }""")
        check('Electricity, the bill month by month: the estimated bill first, the period as a bar, one row per month (its kWh in this bill), its numbers one tap away, no fixed style="…"', mb and mb['big'] == mb['want'] and mb['bar'] and mb['rows'] == mb['months'] == mb['bodies'] and mb['names'] == mb['monthNames'] and all('kWh' in e for e in mb['ends']) and mb['inline'] == 0, mb)
        pf = [x for x in ev(PROBE) if 'month' in x.lower() or 'kWh' in x or 'bill' in x.lower()]
        check('Electricity, the bill month by month: fits the phone with every month opened', not pf, pf[:4])
    step('energy month by month', f_energy2)

    # ---- 8. change how a bill is paid, from a date ----
    def f_change():
        load(NOW)
        b = ev("() => { const x = S.bills.find(b => b.active !== false && (b.freq || 'monthly') === 'monthly' && num(b.dueDay) >= 1 && num(b.dueDay) <= 26 && b.id !== 'electricity' && !b.endsOn && !b.startsOn && !(b.was || []).some(w => w.until >= iso(today()))); return x ? {id: x.id, day: num(x.dueDay), was: (x.was || []).length, n: S.bills.length} : null; }")
        if not b: notes['change'] = 'no monthly bill to try'; return
        ev("() => { S.tab = 'money'; S.sub.money = 'bills'; render(); }"); act('billEdit', id=b['id'])
        nd = b['day'] + 2; pg.fill('#f_bill_dueDay', str(nd)); w()
        if ev("() => !!document.getElementById('f_bill_chFrom')"): pg.fill('#f_bill_chFrom', str(NOW.date())); w()
        pg.click('button[data-act="billSave"]'); w(700)
        x = ev(f"() => {{ const x = S.bills.find(b => b.id === '{b['id']}'); return {{day: num(x.dueDay), was: (x.was || []).length, n: S.bills.length, after: occurrences(x, addDays(today(), 1), addDays(today(), 40)).map(d => d.getDate())}}; }}")
        check('bill change from a date: same bill, old way kept, new day after', x['day'] == nd and x['was'] == b['was'] + 1 and x['n'] == b['n'] and all(d == nd or d >= 28 for d in x['after']), x)
    step('bill change', f_change)

    # ---- 9. backup ----
    def f_backup():
        load(NOW); n = ev("() => { const d = backupData(); return Object.keys(d).length; }")
        check('backup file has everything', n >= 10, n)
        miss = ev("() => typeof DATA_COLLS === 'undefined' ? [] : DATA_COLLS.filter(k => !(k in backupData()))")
        check('backup holds every collection the page loads (new ones included)', not miss, miss)
    step('backup', f_backup)

    # ---- 9b. Compare: which plan to take (verdict colours, must-haves, apply with Undo, a free trial, yearly on the card, electricity, phone fit, not in Rory's report) ----
    def f_compare():
        load(NOW)
        if not ev("() => typeof vCompare === 'function'"): notes['compare'] = 'no Compare in this version'; return
        K = "S.compare.find(c => c.name === 'Kit Plus')"
        ev("() => { S.tab = 'today'; S.todayOpen = 'check'; render(); }")
        check('Check a purchase has a "Compare plans" button', ev("() => !!document.querySelector('.ios-sheet [data-act=cmpFromCheck]')"))
        rp = ev("""() => { const xs = activeBills().filter(b => b.account === 'bills' && !b.vault && (b.freq || 'monthly') === 'monthly' && b.id !== 'electricity' && num(b.amount) >= 5 && num(b.amount) < 60).slice(0, 2); return {ids: xs.map(b => b.id), m: xs.reduce((a, b) => a + monthlyEq(b), 0)}; }""")
        if not rp['ids']: notes['compare'] = 'no monthly Bills Pocket bills to replace'; return
        today_m = rp['m']; fam = round(today_m - 2, 2); ind = round(max(1, today_m - 10), 2); nom = round(max(1, today_m - 5), 2)
        D = str(NOW.date())
        SD = [D]   # the start date the test comparisons use (moved with the free-trial moment)
        def setup(trial='', rate=True, name='Kit Plus'):
            ev(f"""() => {{ cmpNewForm({{name: '{name}'}}); const f = S.f.cmp; f.users = '2'; f.account = 'bills'; f.start = '{SD[0]}'; f.use = {json.dumps({'music': 'need', 'tv': 'never', 'storage': 'some'} if rate else {})};
                f.rm = Object.fromEntries({json.dumps(rp['ids'])}.map(id => [id, true]));
                const k0 = f.plans[0]; S.f['cp_' + k0] = {{name: 'Individual', price: '{ind}', per: 'month', covers: '1', feats: 'Music, 50GB'}};
                const k1 = cmpKey(), k2 = cmpKey(); S.f['cp_' + k1] = {{name: 'Family', price: '{fam}', per: 'month', covers: '5', feats: 'Music, TV, 200GB', trial: '{trial}'}};
                S.f['cp_' + k2] = {{name: 'No music', price: '{nom}', per: 'month', covers: '5', feats: 'TV, 200GB'}}; f.plans.push(k1, k2);
                S.tab = 'plan'; S.sub.plan = 'compare'; S.todayOpen = ''; render(); }}""")
        def agree(pid, words='OK, go ahead'):   # ask Rory, then Rory says yes from his own account, in his words
            act('cmpAsk', k=pid); w(300)
            rory_answer('compare', ev(f"() => (S.compare.filter(c => c.rory && c.rory.plan === {json.dumps(pid)} && !c.applied).sort((x, y) => y.rory.asked.localeCompare(x.rory.asked))[0] || {{}}).id"), 'yes', words)   # the open question about this plan
        # how much we use each service comes first: no answer, no question to Rory, until every one is rated
        setup(rate=False)
        u0 = ev("() => { const E = cmpEval(cmpFromForm()); return {h: E.rec.h, n: E.unrated.length}; }"); ev("() => render()")
        check('Compare: until every service is rated (we need it, sometimes, never), there is no verdict and Rory can’t be asked', u0['n'] == 3 and u0['h'].startswith('First: how much') and not ev("() => !!document.querySelector('[data-act=cmpAsk]')"), u0)
        setup()
        E = ev("() => { const E = cmpEval(cmpFromForm()); return E && {rows: E.rows.map(r => ({n: r.p.name, st: r.st, why: r.why.map(w => w.t), m: r.k.monthly, d: r.diff})), rec: E.rec.h, now: E.now.monthly}; }")
        V = {r['n']: r for r in (E or {}).get('rows', [])}
        check('Compare: a plan for 1 when 2 of us use it is red', V.get('Individual', {}).get('st') == 'bad' and any('covers' in w for w in V['Individual']['why']), V.get('Individual'))
        check('Compare: a plan without something we need is red', V.get('No music', {}).get('st') == 'bad' and any('need' in w for w in V['No music']['why']), V.get('No music'))
        check('Compare: cheaper than what it replaces, with every must-have: not red, and recommended', V.get('Family', {}).get('st') in ('ok', 'warn') and 'Family' in E['rec'], {'fam': V.get('Family'), 'rec': E and E['rec']})
        check('Compare: today\'s cost is the bills it replaces', abs(E['now'] - today_m) < .01 and abs(V['Family']['d'] - (fam - today_m)) < .01, E['now'])
        ok = ev("async () => !!(await cmpSave())"); w(400)
        check('Compare: the comparison is saved', ok and ev("() => S.compare.filter(c => c.name === 'Kit Plus').length === 1 && S.compare.find(c => c.name === 'Kit Plus').plans.length === 3"))
        ev("() => { S.tab = 'plan'; S.sub.plan = 'compare'; render(); }"); v = view()
        cf = ev(PROBE)
        check('Compare: the page draws with the answer on top, and fits the phone screen', 'Which one?' in v and 'Take Family' in v and not any(s in v for s in BAD) and not cf, cf[:8])
        if A.shots: pg.screenshot(path=os.path.join(A.shots, 'compare.png'), full_page=True)
        n0 = num('flow().needBills'); nb0 = ev("() => S.bills.length")
        fid = ev("() => S.compare.find(c => c.name === 'Kit Plus').plans.find(p => p.name === 'Family').id")
        act('cmpApply', k=fid); act('cmpApply', k=fid); w(500)
        _dbg = ev("() => ({st: " + K + ".status, btn: [...document.querySelectorAll('.cmpcard [data-act=cmpApply]')].map(b => b.outerHTML.slice(0, 160))})"); check('Compare: nothing is applied before Rory is asked', _dbg['st'] == 'open' and not _dbg['btn'], _dbg)
        act('cmpAsk', k=fid); w(400)
        q = ev("() => { const c = " + K + "; return {asked: !!(c.rory && c.rory.asked), plan: c.rory && c.rory.planName, log: S.changelog.some(x => x.step === 'ask' && x.cmp === c.id)}; }")
        ws_ = "weekStartOf(today())"
        hu = ev(f"() => headsUp({ws_}, reportData({ws_}), true).map(x => x.t)"); td = ev("() => todoList().map(x => x.txt)")
        ev("() => { S.canWrite = false; render(); }"); rv = rview(); rf = ev(PROBE); ev("() => { S.canWrite = true; S.tab = 'plan'; S.sub.plan = 'compare'; render(); }")
        check('Compare: "Ask Rory" puts the question at the top of his report, in the heads-up and in History, and the To do list waits for his answer', q['asked'] and q['plan'] == 'Family' and q['log'] and 'Thiago is asking you' in rv and 'Kit Plus · Family' in rv and any(t.startswith('Thiago asks') for t in hu) and any('Waiting for Rory' in t for t in td) and not rf, {'q': q, 'hu': hu[:3], 'fit': rf[:4]})
        cid0 = ev("() => " + K + ".id")
        r0 = rory_answer('compare', cid0, 'yes', '')
        check('Compare: Rory’s answer needs his words', not ev("() => (cmpRory(" + K + ") || {}).answer") and 'a few words' in (r0['err'] or ''), r0['err'])
        ra = ev("async () => { const c = " + K + "; try { await S.db.collection('answers').add({kind: 'compare', ref: c.id, asked: c.rory.asked, plan: c.rory.plan, answer: 'yes', said: 'Thiago typing'}); return 'saved'; } catch (e) { return e.code; } }")
        check('Compare: Thiago can’t answer for Rory: the database refuses it', ra == 'invalid_argument' and not ev("() => (cmpRory(" + K + ") || {}).answer"), ra)
        ev("() => { S.canWrite = false; S.canAnswer = true; render(); }"); rv = rview(); rf = ev(PROBE); ev("() => { S.canWrite = true; S.canAnswer = false; S.tab = 'plan'; S.sub.plan = 'compare'; render(); }")
        check('Compare: Rory sees Yes / No and a box for his own words, fitting the phone', 'Your answer, in your words' in rv and 'Only your account can answer' in rv and not rf, rf[:4])
        rory_answer('compare', cid0, 'yes', 'Fine, Family only')
        check('Compare: Rory’s yes comes from his own account, in his words, and the database writes it in History', ev("() => cmpRory(" + K + ").answer") == 'yes' and ev("() => S.changelog.some(x => x.step === 'answer' && /from his own account/.test(x.text) && /Family only/.test(x.text))"))
        r1 = rory_answer('compare', cid0, 'no', 'Changed my mind')
        check('Compare: one answer per question: no quiet second answer', ev("() => cmpRory(" + K + ").answer") == 'yes' and ev("() => S.answers.filter(a => a.ref === " + K + ".id).length") == 1, r1['err'])
        act('cmpApply', k=fid); act('cmpApply', k=fid); w(500)
        a = ev("() => { const c = S.compare.find(c => c.name === 'Kit Plus'), b = c.applied && S.bills.find(x => x.id === c.applied.billId); return {st: c.status, b: b && {name: b.name, startsOn: b.startsOn, amount: b.amount}, ends: " + json.dumps(rp['ids']) + ".map(id => S.bills.find(x => x.id === id).endsOn), log: S.changelog.some(x => /Compare, Kit Plus/.test(x.text || ''))}; }")
        check('Compare: "We both agree" (two clicks) adds the plan as a bill from its first charge and ends the bills it replaces from the start date', a['st'] == 'applied' and a['b'] and a['b']['startsOn'] == D and all(e == D for e in a['ends']) and a['log'], a)
        n1 = num('flow().needBills')
        rd = ev(f"() => reportDetails({ws_}, false, reportData({ws_})).replace(/<[^>]+>/g, ' ')")
        check('Rory’s report: the Decisions card shows the question, his answer as written, and the choice', 'Decisions' in rd and 'Thiago asks: Kit Plus' in rd and 'Fine, Family only' in rd and 'Applied: Kit Plus' in rd, rd[rd.find('Decisions'):][:300] if 'Decisions' in rd else '')
        check('Compare: the weekly bills follow the choice', abs((n1 - n0) - (fam - today_m) * 12 / 52) < .05, f'{n0} -> {n1}')
        ev("() => { S.tab = 'money'; S.sub.money = 'bills'; render(); }"); vb = view()
        check('Bills: the replaced bills show as ended', 'Ended' in vb and not any(s in vb for s in BAD))
        ev("() => { S.canWrite = false; render(); }"); rv = rview()
        check("Compare stays out of Rory's report; the plan applied shows there like any bill", 'Compare plans' not in rv and 'Which one?' not in rv and 'We both agree' not in rv and 'Kit Plus · Family' in rv)
        ev("() => { S.canWrite = true; S.tab = 'plan'; S.sub.plan = 'compare'; render(); }")
        cid = ev("() => S.compare.find(c => c.name === 'Kit Plus').id"); act('cmpUndo', id=cid); act('cmpUndo', id=cid); w(500)
        u = ev("() => ({st: S.compare.find(c => c.name === 'Kit Plus').status, n: S.bills.length, ends: " + json.dumps(rp['ids']) + ".map(id => S.bills.find(x => x.id === id).endsOn || null)})")
        check('Compare: Undo takes it all back', u['st'] == 'open' and u['n'] == nb0 and all(e is None for e in u['ends']) and abs(num('flow().needBills') - n0) < .01, u)
        # deleting comparisons we don't need any more: from the list, with the bin (two taps)
        ev("() => { S.f.cmp = null; S.tab = 'plan'; S.sub.plan = 'compare'; render(); }")
        cid = ev("() => " + K + ".id")
        check('Compare: every saved comparison has a delete button in the list', ev(f"() => !!document.querySelector('[data-act=cmpDel][data-id=\"{cid}\"]')") and ev("() => document.querySelectorAll('.cmpdel').length === S.compare.length"))
        act('cmpDel', id=cid); cf = ev(PROBE)
        check('Compare: the first tap asks, and the list still fits the phone screen', ev(f"() => S.compare.some(c => c.id === '{cid}')") and 'Tap Delete again' in view() and not cf, cf[:6])
        act('cmpDel', id=cid); w(400)
        check('Compare: the second tap deletes it and History says so', not ev(f"() => S.compare.some(c => c.id === '{cid}')") and ev("() => S.changelog.some(x => /Comparison deleted: Kit Plus/.test(x.text || ''))"))
        at(NOW + datetime.timedelta(minutes=1))   # a minute on: a new comparison and a new question, as in real life (the page clock is fixed)
        setup(); ev("async () => { await cmpSave(); }"); w(300)
        fid = ev("() => " + K + ".plans.find(p => p.name === 'Family').id"); ev("() => { S.tab = 'plan'; S.sub.plan = 'compare'; render(); }")
        agree(fid); act('cmpApply', k=fid); act('cmpApply', k=fid); w(500)
        ap = ev("() => { const c = " + K + "; return {id: c.id, bill: c.applied.billId, n: flow().needBills}; }")
        act('cmpDel', id=ap['id']); act('cmpDel', id=ap['id']); w(500)
        dl = ev(f"() => ({{gone: !S.compare.some(c => c.id === '{ap['id']}'), bill: S.bills.some(b => b.id === '{ap['bill']}' && b.active !== false), ends: " + json.dumps(rp['ids']) + f".map(id => S.bills.find(x => x.id === id).endsOn), n: flow().needBills, open: !!S.f.cmp}})")
        check('Compare: deleting an applied comparison keeps the plan as a bill and the replaced bills ended', dl['gone'] and dl['bill'] and all(e == D for e in dl['ends']) and abs(dl['n'] - ap['n']) < .01 and not dl['open'], dl)
        # the real data: an applied comparison whose bill was removed by hand is flagged, and can be deleted
        stale = ev("() => S.compare.filter(c => c.applied && c.applied.billId && !S.bills.some(b => b.id === c.applied.billId)).map(c => ({id: c.id, name: c.name}))")
        if stale:
            sc2 = ev("() => { return selfCheck().items.filter(x => x.area === 'Compare').map(x => x.t); }")
            check('self-check: an applied comparison whose bill is gone is flagged', all(any(x['name'] in t for t in sc2) for x in stale), sc2)
            nb = ev("() => S.bills.length")
            for x in stale: act('cmpDel', id=x['id']); act('cmpDel', id=x['id']); w(400)
            check('Compare: it deletes cleanly, and no bill changes', not ev("() => S.compare.some(c => " + json.dumps([x['id'] for x in stale]) + ".includes(c.id))") and ev("() => S.bills.length") == nb and not ev("() => { return selfCheck().items.some(x => x.area === 'Compare' && x.st !== 'idle'); }"))
        load(NOW)
        # a free trial: the To do list reminds us before it turns into a bill; "We cancelled it" takes it back.
        # It runs at the first moment (now, or up to 3 mornings later) when the test plan isn't red on this data: on a Sunday with the week's transfers not ticked in the copy, the Bills Pocket can look short.
        TT = NOW
        for k in range(4):
            TT = NOW if k == 0 else (NOW + datetime.timedelta(days=k)).replace(hour=9, minute=0, second=0); SD[0] = str(TT.date()); load(TT); setup(trial='10')
            if ev("() => { const E = cmpEval(cmpFromForm()); const r = E && E.rows.find(x => x.p.name === 'Family'); return !!r && r.st !== 'bad'; }"): break
        notes['trialMoment'] = iso(TT)
        load(TT); setup(trial='10'); ev("async () => { await cmpSave(); }"); w(300)
        fid = ev("() => S.compare.find(c => c.name === 'Kit Plus').plans.find(p => p.name === 'Family').id"); ev("() => { S.tab = 'plan'; S.sub.plan = 'compare'; render(); }")
        agree(fid); act('cmpApply', k=fid); act('cmpApply', k=fid); w(500)
        tr = ev("() => { const c = S.compare.find(c => c.name === 'Kit Plus'), b = c.applied && S.bills.find(x => x.id === c.applied.billId); return {ends: c.applied && c.applied.trialEnds, start: b && b.startsOn}; }")
        at(TT + datetime.timedelta(days=7))
        td = ev("() => todoList().filter(x => x.act === 'cmpTrialCancel').map(x => x.txt)")
        check('Compare: a free trial is in the To do list days before it ends, and the bill starts after it', bool(td) and tr['start'] == tr['ends'] and (tr['ends'] or '') > SD[0], {'todo': td, **tr, 'at': iso(TT)})
        act('cmpTrialCancel', id=ev("() => S.compare.find(c => c.name === 'Kit Plus').id")); w(500)
        check('Compare: "We cancelled it" removes the bill and brings back what it replaced', not ev("() => S.bills.some(b => /^Kit Plus/.test(b.name))") and all(e is None for e in ev("() => " + json.dumps(rp['ids']) + ".map(id => S.bills.find(x => x.id === id).endsOn || null)")))
        at(TT + datetime.timedelta(minutes=1)); setup(trial='10'); ev("async () => { await cmpSave(); }"); w(300)   # a minute on: a new comparison and a new question, as in real life (the page clock is fixed)
        KF = "S.compare.find(c => c.id === S.f.cmp._id)"   # the comparison on the form (the cancelled one is still in the list)
        fid = ev("() => " + KF + ".plans.find(p => p.name === 'Family').id"); ev("() => { S.tab = 'plan'; S.sub.plan = 'compare'; render(); }")
        agree(fid); act('cmpApply', k=fid); act('cmpApply', k=fid); w(500)
        tb = ev("() => { const c = " + KF + "; return c && c.applied ? c.applied.billId : null; }"); cid = ev("() => " + KF + ".id"); act('cmpDel', id=cid); act('cmpDel', id=cid); w(500)
        at(TT + datetime.timedelta(days=7))
        td = ev("() => todoList().filter(x => x.act === 'cmpTrialBill').map(x => x.id)")
        if tb: act('cmpTrialBill', id=tb); w(500)
        check('Compare: a free-trial reminder stays after its comparison is deleted, and "We cancelled it" pauses the bill and brings back what it replaced', td == [tb] and bool(tb) and ev(f"() => (S.bills.find(b => b.id === '{tb}') || {{}}).active === false") and all(e is None for e in ev("() => " + json.dumps(rp['ids']) + ".map(id => S.bills.find(x => x.id === id).endsOn || null)")), td)
        at(NOW); SD[0] = D
        # yearly: never on the card while it owes; the Vault needs time
        y = ev(f"""() => {{ const base = {{name: 'Kit yearly', kind: 'sub', users: 1, account: 'card', day: null, start: '{D}', must: [], leaveFee: 0, replaces: [], plans: [{{id: 'y1', name: 'Yearly', price: 99, per: 'year', covers: 1, feats: []}}]}};
            const c1 = cmpEval(base), c2 = cmpEval({{...base, account: 'bills', start: iso(addDays(today(), 10))}}); return {{card: c1.rows[0], bal: cardState() ? cardState().bal : 0, soon: c2.rows[0]}}; }}""")
        check('Compare: a yearly plan on the AIB card while it owes is red', y['bal'] <= .005 or (y['card']['st'] == 'bad' and any('AIB card' in w['t'] for w in y['card']['why'])), y['card']['why'] if y.get('card') else y)
        check('Compare: a yearly plan the Vault can’t save in time is red', y['soon']['st'] == 'bad' and any('Vault' in w['t'] for w in y['soon']['why']))
        # electricity: our real kWh with each offer's rates
        en = ev(f"""() => {{ const T = EN().tariff, base = {{name: 'Kit power', kind: 'energy', users: 2, account: 'bills', day: null, start: '{D}', must: [], leaveFee: 0, replaces: [],
            plans: [{{id: 'e1', name: 'Same rates', standing: T.standing, day: T.day, night: T.night, peak: T.peak, disc: T.discount, feats: []}}, {{id: 'e2', name: 'Dearer', standing: T.standing * 1.2, day: T.day * 1.2, night: T.night * 1.2, peak: T.peak * 1.2, disc: T.discount, feats: []}}]}};
            const E = cmpEval(base); return {{now: E.now.monthly, a: E.rows[0].k.monthly, b: E.rows[1].k.monthly, sa: E.rows[0].st, sb: E.rows[1].st, rec: E.rec.h}}; }}""")
        check('Compare: electricity offers are priced with our real use (same rates = same cost; dearer rates cost more)', en['now'] > 20 and abs(en['a'] - en['now']) < .02 and en['b'] > en['now'] + 5 and en['sa'] == 'ok', en)
        at(NOW + datetime.timedelta(minutes=2))   # a new comparison a little later: its own id and its own question (the page clock is fixed)
        ev("() => { const T = EN().tariff; cmpNewForm({name: 'Kit power', kind: 'energy'}); const k = S.f.cmp.plans[0]; S.f['cp_' + k] = {name: 'Same rates', standing: String(T.standing), day: String(T.day), night: String(T.night), peak: String(T.peak), disc: String(T.discount), promoMonths: '12', lock: '12', feats: 'Smart tariff'}; S.f.cmp.use = {'smart tariff': 'need'}; S.tab = 'plan'; S.sub.plan = 'compare'; render(); }")
        v = view(); ef = ev(PROBE)
        check('Compare: the electricity form and its answer fit the phone screen', 'kWh a day' in v and 'Which one?' in v and not any(s in v for s in BAD) and not ef, ef[:8])
        if A.shots: pg.screenshot(path=os.path.join(A.shots, 'compare_energy.png'), full_page=True)
        # applying a switch on a later date: the new rates take over on that day; Undo takes it back
        sw = (NOW + datetime.timedelta(days=20)).date()
        ev(f"() => {{ S.f.cmp.start = '{sw}'; render(); }}"); ok = ev("async () => !!(await cmpSave())"); w(300)
        k0 = ev("() => S.f.cmp.plans[0]"); agree(k0); act('cmpApply', k=k0); act('cmpApply', k=k0); w(500)
        sup0 = ev("() => EN().tariff.supplier"); at(NOW + datetime.timedelta(days=21)); sup1 = ev("() => EN().tariff.supplier")
        at(NOW); cid = ev("() => S.compare.find(c => c.kind === 'energy').id"); act('cmpUndo', id=cid); act('cmpUndo', id=cid); w(500)
        check('Compare: an electricity switch on a later date takes over on that day, and Undo takes it back', ok and sup0 != 'Same rates' and sup1 == 'Same rates' and not ev("() => !!(S.energy || {}).tariffNext") and ev("() => S.compare.find(c => c.kind === 'energy').status") == 'open', [sup0, sup1])
        at(NOW + datetime.timedelta(minutes=3)); ev("() => { const c = S.compare.find(c => c.kind === 'energy'); cmpFormFrom(c); }"); k0 = ev("() => S.f.cmp.plans[0]")   # asked again a minute later
        agree(k0); act('cmpApply', k=k0); act('cmpApply', k=k0); w(500)
        ev("() => { S.tab = 'money'; S.sub.money = 'energy'; render(); }"); ve = view(); ef = ev(PROBE)
        act('enSwitchCancel'); act('enSwitchCancel'); w(500)
        check('Electricity: a switch agreed in Compare shows with its date, fits the phone, and "Cancel the switch" takes it back', 'Switching to Same rates' in ve and not ef and not ev("() => !!(S.energy || {}).tariffNext") and ev("() => S.compare.find(c => c.kind === 'energy').status") == 'open', ef[:6])
        # a bigger bundle only for things we don't use; a bigger storage size covers a smaller one
        ub = ev(f"""() => {{ const base = {{name: 'Kit bundle', kind: 'sub', users: 2, account: 'bills', day: null, start: '{D}', must: [], leaveFee: 0, replaces: {json.dumps(rp['ids'])},
            use: {{music: {{lvl: 'need'}}, games: {{lvl: 'never'}}, icloud: {{lvl: 'need', min: 200}}}},
            plans: [{{id: 'a', name: 'Basic', price: {round(today_m - 8, 2)}, per: 'month', covers: 5, feats: ['Music', 'iCloud 200GB']}}, {{id: 'b', name: 'Big', price: {round(today_m - 3, 2)}, per: 'month', covers: 5, feats: ['Music', 'iCloud 2TB', 'Games']}}, {{id: 'c', name: 'Small', price: {round(today_m - 12, 2)}, per: 'month', covers: 5, feats: ['Music', 'iCloud 50GB']}}]}};
            const E = cmpEval(base), E2 = cmpEval({{...base, use: {{...base.use, games: {{lvl: 'some'}}}}}}), f = (E, n) => {{ const r = E.rows.find(x => x.p.name === n); return {{st: r.st, why: r.why.map(w => w.t)}}; }};
            return {{basic: f(E, 'Basic'), big: f(E, 'Big'), small: f(E, 'Small'), big2: f(E2, 'Big'), rec: E.rec.h}}; }}""")
        check('Compare: a bigger plan only for things we never use is red, and says how much a year it would cost', ub['big']['st'] == 'bad' and any('never use' in t and 'a year' in t for t in ub['big']['why']) and ub['rec'] == 'Take Basic', ub)
        check('Compare: if the extra is something we use sometimes, it is amber (worth it only if we really use it)', ub['big2']['st'] == 'warn' and any('sometimes' in t for t in ub['big2']['why']), ub['big2'])
        check('Compare: storage sizes: 2TB covers a 200GB need, 50GB doesn’t', ub['small']['st'] == 'bad' and any('Missing something we need' in t for t in ub['small']['why']) and not any('Missing' in t for t in ub['big']['why']), ub['small'])
        # a plan that costs more waits 48 hours after Rory is asked, even with his yes
        load(NOW); setup(name='Kit Dearer'); ev(f"() => {{ const k = S.f.cmp.plans[1]; S.f['cp_' + k].price = '{round(today_m + 3, 2)}'; render(); }}")
        dr = ev("() => { const c = cmpFromForm(), r = cmpEval(c).rows[1]; return {st: r.st, pid: r.p.id, d: r.diff}; }")
        if dr['st'] != 'bad':
            ev("async () => { await cmpSave(); }"); w(300); ev("() => { S.tab = 'plan'; S.sub.plan = 'compare'; render(); }")
            agree(dr['pid']); act('cmpApply', k=dr['pid']); act('cmpApply', k=dr['pid']); w(400)
            early = ev("() => S.compare.find(c => c.name === 'Kit Dearer').status")
            at(NOW + datetime.timedelta(hours=49)); ev("() => { const c = S.compare.find(c => c.name === 'Kit Dearer'); cmpFormFrom(c); S.tab = 'plan'; S.sub.plan = 'compare'; render(); }")
            act('cmpApply', k=dr['pid']); act('cmpApply', k=dr['pid']); w(500)
            late = ev("() => S.compare.find(c => c.name === 'Kit Dearer').status")
            st49 = ev(f"() => {{ const c = S.compare.find(c => c.name === 'Kit Dearer'), r = cmpEval(c).rows.find(x => x.p.id === '{dr['pid']}'); return r ? r.st : '?'; }}")
            if late != 'applied' and st49 == 'bad': notes['48h'] = 'the dearer test plan turned red by +49h (the money changed): only the wait was checked'
            check('Compare: a plan that costs more waits 48 hours after Rory is asked, even with his yes', early == 'open' and (late == 'applied' or st49 == 'bad'), [early, late, st49])
            cid = ev("() => S.compare.find(c => c.name === 'Kit Dearer').id"); act('cmpUndo', id=cid); act('cmpUndo', id=cid); w(400); at(NOW)
        else: notes['wait48'] = 'the dearer plan is red with this data (no new bills): the 48-hour rule is not reached'
        # Rory says no: the plan is red, it can't be applied, and it can't be asked again for a week
        load(NOW); setup(name='Kit No'); ev("async () => { await cmpSave(); }"); w(300); ev("() => { S.tab = 'plan'; S.sub.plan = 'compare'; render(); }")
        nid = ev("() => S.compare.find(c => c.name === 'Kit No').plans.find(p => p.name === 'Family').id")
        act('cmpAsk', k=nid); w(300); rory_answer('compare', ev("() => S.compare.find(c => c.name === 'Kit No').id"), 'no', 'No, not now')
        act('cmpApply', k=nid); act('cmpApply', k=nid); act('cmpAsk', k=nid); w(400)
        no = ev("() => { const c = S.compare.find(c => c.name === 'Kit No'), r = cmpEval(cmpFromForm()).rows.find(x => x.p.id === c.rory.plan); return {st: r.st, why: r.why.map(w => w.t), status: c.status, ans: cmpRory(c).answer}; }")
        check('Compare: Rory’s no makes the plan red, stops it being applied, and it can’t be asked again for a week', no['st'] == 'bad' and any('Rory said no' in t for t in no['why']) and no['status'] == 'open' and no['ans'] == 'no', no)
        # the plan changes after Rory was asked: he has to be asked again
        load(NOW); setup(name='Kit Stale'); ev("async () => { await cmpSave(); }"); w(300); ev("() => { S.tab = 'plan'; S.sub.plan = 'compare'; render(); }")
        sid = ev("() => S.compare.find(c => c.name === 'Kit Stale').plans.find(p => p.name === 'Family').id")
        act('cmpAsk', k=sid); w(300); ev(f"() => {{ S.f['cp_{sid}'].price = '{round(fam - 1, 2)}'; }}")
        st_ = ev("() => { const c = cmpFromForm(), D = cmpDecision(c, cmpEval(c)); return {stale: D.stale, waiting: D.waiting}; }")
        check('Compare: if the plan or its price changes after Rory was asked, he has to be asked again', st_['stale'] and not st_['waiting'], st_)
        # a bill added by hand: "Did you decide this with Rory?" is asked, and "Not yet" shows in his report
        load(NOW); n0b = ev("() => S.bills.length")
        ev("() => { S.tab = 'money'; S.sub.money = 'bills'; S.billOpen = true; S.f.bill = {freq: 'monthly', account: 'bills', kind: 'debit', active: true, cat: 'TV & streaming', name: 'Kit stream', amount: '9.99', dueDay: '12'}; render(); }")
        box = 'Did you decide this with Rory?' in view(); act('billSave'); w(500)
        e1 = ev("() => S.err") or ''; n1b = ev("() => S.bills.length")
        ev("() => { S.f.bill.agree = 'no'; }"); act('billSave'); w(700)
        hu2 = ev(f"() => headsUp({ws_}, reportData({ws_}), true).map(x => x.t)"); td2 = ev("() => todoList().map(x => x.txt)")
        check('Bills: a new bill asks "Did you decide this with Rory?"; without an answer it isn’t saved; "Not yet" shows in Rory’s report and the To do list', box and 'Rory' in e1 and n1b == n0b and ev("() => S.bills.length") == n0b + 1 and ev("() => S.changelog.some(x => x.kind === 'bill' && x.rory === 'no' && /Kit stream/.test(x.text))") and any(t.startswith('Decided without Rory') for t in hu2) and any('without Rory' in t for t in td2), {'err': e1, 'hu': hu2[:3]})
        # a comparison saved: every screen still draws a month ahead
        at(NOW + datetime.timedelta(days=35)); ev("() => { S.tab = 'plan'; S.sub.plan = 'compare'; render(); }"); v = view()
        check('Compare: draws clean 5 weeks ahead', not any(s in v for s in BAD))
    step('compare', f_compare)

    # ---- 9c. Ready: our emergency kit for 2, cash at home, official updates (Plan → Ready) ----
    def f_ready():
        load(NOW)
        if not ev("() => typeof vReady === 'function'"): notes['ready'] = 'no Ready in this version'; return
        if not ev("() => S.prep.length"): notes['ready'] = 'no kit items in the data'; return
        T = lambda: ev("() => todoList().map(x => x.txt)")
        ev("() => { S.tab = 'plan'; S.sub.plan = 'ready'; render(); }"); v = view(); rf = ev(PROBE)
        check('Ready: Plan → Ready draws the kit for 2, cash at home, Starlink and power, and fits the phone', all(x in v for x in ['Ready for emergencies', '72 hours for 2', 'Cash at home', 'Starlink and power', 'Why the warnings']) and not rf and not any(s in v for s in BAD), rf[:6])
        # tick an item, undo it
        act('prepHave', id='p2radio'); h1 = num("S.prep.find(y => y.id === 'p2radio').have")
        act('prepUndo', id='p2radio'); h1b = num("S.prep.find(y => y.id === 'p2radio').have"); act('prepUndo', id='p2radio'); h2 = num("S.prep.find(y => y.id === 'p2radio').have")
        check('Ready: "Already have it" ticks an item; Undo needs two taps and takes it back; History says so', h1 == 1 and h1b == 1 and h2 == 0 and ev("() => S.changelog.some(c => c.kind === 'ready' && /undone/.test(c.text))"), [h1, h1b, h2])
        # bought it: a need under Home (not the shop), with its use-by date; undo removes both
        n0 = num("S.spending.length"); sh0 = num("essentialsLearned().amount || 0")
        act('prepBuy', id='p2water'); ev("() => { S.f.ppb_p2water.amount = '5.40'; S.f.ppb_p2water.exp = '2027-10-01'; }"); act('prepBuySave', id='p2water')
        sp = ev("() => { const x = S.prep.find(y => y.id === 'p2water'), s = S.spending.find(y => y.id === x.spendId); return s ? {cat: s.cat, kind: s.kind, amt: s.amount, have: x.have, exp: x.exp} : null; }")
        check('Ready: "Bought it" logs the purchase as a need under Home (not the shop) with its use-by date', bool(sp) and sp['cat'] == 'Home' and sp['kind'] == 'need' and abs(sp['amt'] - 5.4) < .01 and sp['have'] == 4 and sp['exp'] == '2027-10-01' and abs(num("essentialsLearned().amount || 0") - sh0) < .01, sp)
        act('prepUndo', id='p2water'); act('prepUndo', id='p2water')
        check('Ready: Undo on a bought item removes its purchase too', num("S.spending.length") == n0 and num("S.prep.find(y => y.id === 'p2water').have") == 0)
        # something about to expire: To do and Rory's report
        soon = (NOW + datetime.timedelta(days=10)).date().isoformat()
        ev(f"async () => {{ await S.db.doc('prep/p2milk').update({{have: 3, exp: '{soon}'}}); }}"); w()
        ev("() => { S.canWrite = false; S.tab = 'week'; render(); }"); rv = rview(); rfit = ev(PROBE); ev("() => { S.canWrite = true; render(); }")
        check("Ready: food about to expire goes on the To do list and in Rory's report (his Ready card fits the phone)", any('UHT milk' in t and 'expires' in t for t in T()) and 'Ready for emergencies' in rv and 'UHT milk' in rv and not rfit, rfit[:4])
        # cash at home: waits for Rory; once agreed, a step moves emergency-fund money to cash at home without changing the month or the Joint
        if ev("() => prepAgreed()"): ev("async () => { await S.db.doc('config/prep').update({agreed: null}); }"); w()
        check("Ready: the cash steps wait for Rory's agreement", not any('Cash at home: take out' in t for t in T()) and any('show Rory the emergency plan' in t for t in T()))
        ev("() => { S.f.ppag = {ag: 'yes', said: 'Grand, small steps'}; }"); act('prepAgree')
        dec = ev("() => weekDecisions(weekStartOf(today())).some(x => x.kind === 'ready' && x.rory === 'yes')")
        check("Ready: Rory's agreement is recorded in his words and shows in his Decisions card", ev("() => PC().agreed && PC().agreed.rory === 'yes' && PC().agreed.said === 'Grand, small steps'") and dec)
        # the cash step itself, on a day the money allows it (Ready follows the money: the week's plan fits, no tighten week, the fund keeps €250 after the step)
        if num("efSeries().amount") < 310:
            ev(f"() => {{ S.f.add = {{date: iso(today()), amount: '{310 - num('efSeries().amount'):.2f}', to: 'ef', who: 'both', how: 'gift', note: 'kit'}}; }}"); ev("async () => { await addSave(); }"); w()
        first = datetime.datetime.fromisoformat(ev("() => PC().cash.first") + 'T10:00:00'); at(max(NOW, first))
        ev("() => { const A0 = advisor, F0 = flow; advisor = () => ({...A0(), mode: 'steady'}); flow = () => ({...F0(), free: 20}); kept.v.clear(); render(); }")
        e0, j0, m0 = num("efEstimate().amount"), num("jointStart().v"), num("(monthResult(today()) || {}).net || 0")
        due = any('Cash at home: take out' in t for t in T())
        act('prepCash')
        e1, j1, m1, c1 = num("efEstimate().amount"), num("jointStart().v"), num("(monthResult(today()) || {}).net || 0"), num("cashHomeAt()")
        check('Ready: on its day, a cash step puts €50 at home from the emergency fund; the fund still counts it (rule 8); the Joint and the month result don’t change', due and c1 == 50 and abs(e1 - e0) < .01 and abs(j1 - j0) < .01 and abs(m1 - m0) < .01, [due, c1, e0, e1, j0, j1, m0, m1])
        rows = ev("() => flowRows(addDays(today(), -1), today(), 0).filter(r => r.kind === 'cash').map(r => r.amt)")
        check('Ready: the money check counts the cash taken out (so it still adds up), and it isn’t called “emergency fund used” or “moved to a personal account”', rows == [-50] and not any('Refill the emergency fund' in t for t in T()) and not ev("() => S.moves.filter(mvOut).some(m => m.to === 'cash')"), rows)
        nxt = ev("() => cashPlan().next ? iso(cashPlan().next) : null")
        check('Ready: the next cash step comes 4 weeks later, and nothing is due before then', nxt == (max(NOW, first) + datetime.timedelta(days=28)).date().isoformat() and not any('Cash at home: take out' in t for t in T()), nxt)
        mid = ev("() => S.moves.find(m => m.to === 'cash').id"); act('mvDel', id=mid); act('mvDel', id=mid)
        check('Ready: undoing the cash step takes it back everywhere', num("cashHomeAt()") == 0 and abs(num("efEstimate().amount") - e0) < .01)
        load(NOW)
        # official updates: a source not on the list is hidden and flagged
        ev("async () => { const a = (S.prepCfg.alerts || []).concat([{id: 'kitwiki', date: iso(today()), level: 'act', t: 'Kit test from a wiki', url: 'https://en.wikipedia.org/wiki/Test'}]); await S.db.doc('config/prep').update({alerts: a}); }"); w()
        ev("() => { S.tab = 'plan'; S.sub.plan = 'ready'; render(); }"); v = view(); sc = ev("() => selfCheck().items.filter(x => x.area === 'Ready' && x.st === 'bad').map(x => x.t)")
        check('Ready: an update from a source not on the list (Wikipedia) is hidden and the system check flags it', 'Kit test from a wiki' not in v and not any('Kit test from a wiki' in t for t in T()) and any('wikipedia' in t for t in sc), sc)
        ev("async () => { const a = (S.prepCfg.alerts || []).filter(x => x.id !== 'kitwiki').concat([{id: 'kitmet', date: iso(today()), level: 'act', t: 'Kit test: Status Red wind warning for Wexford', url: 'https://www.met.ie/warnings'}]); await S.db.doc('config/prep').update({alerts: a}); }"); w()
        t0 = ev("() => todoList()[0].txt")
        ev("() => { S.tab = 'today'; render(); }"); vt = view(); tf = ev(PROBE)
        ev("() => { S.canWrite = false; S.tab = 'week'; render(); }"); rv = rview(); rfit = ev(PROBE); ev("() => { S.canWrite = true; render(); }")
        check("Ready: an official warning to act on goes first on the To do list, shows on Today and in Rory's report, all fitting the phone", t0.startswith('Official warning: Kit test') and 'Kit test: Status Red' in vt and 'Kit test: Status Red' in rv and not tf and not rfit, [t0[:60], tf[:3], rfit[:3]])
        ev("async () => { await S.db.doc('config/prep').update({alerts: (S.prepCfg.alerts || []).filter(x => x.id !== 'kitmet')}); }"); w()
        # sources: only official ones can raise a warning; news from outside the list is hidden; a warning goes at its end time; old dates show the year
        if ev("() => typeof prepOfficial === 'function'"):
            past = (NOW - datetime.timedelta(hours=1)).strftime('%Y-%m-%dT%H:%M:%SZ')
            ev(f"""async () => {{ const a = (S.prepCfg.alerts || []).concat([{{id: 'kitmedia', date: iso(today()), level: 'act', t: 'Kit test media act', url: 'https://www.gbnews.com/news/test'}}, {{id: 'kitmediainfo', date: iso(today()), level: 'info', t: 'Kit test media background', url: 'https://www.gbnews.com/news/test2'}}, {{id: 'kitleft', date: iso(today()), level: 'info', t: 'Kit test off-list outlet', url: 'https://www.irishtimes.com/x'}}, {{id: 'kitover', date: iso(today()), level: 'watch', t: 'Kit test warning already over', url: 'https://www.met.ie/warnings', until: '{past}'}}]); const w = (S.prepCfg.why || []).slice(0, 3).concat([{{date: '2025-03-26', t: 'Kit test old reason', url: 'https://ec.europa.eu/x'}}]); await S.db.doc('config/prep').update({{alerts: a, why: w}}); }}"""); w()
            ev("() => { S.tab = 'plan'; S.sub.plan = 'ready'; render(); }"); v = view(); T0 = ev("() => todoList().map(x => x.txt)")
            sc = ev("() => selfCheck().items.filter(x => x.area === 'Ready').map(x => x.st + ' ' + x.t)")
            check('Ready: only an official source can raise a warning (a news “act” is hidden and flagged); news shows only as background, with the outlet named', 'Kit test media act' not in v and not any('Kit test media act' in t for t in T0) and any(t.startswith('warn') and 'GB News' in t for t in sc) and 'Kit test media background' in v and 'GB News' in v, sc[:4])
            check('Ready: an outlet that isn’t on the list is hidden and flagged', 'Kit test off-list outlet' not in v and any('irishtimes.com' in t for t in sc))
            check('Ready: a warning with an end time disappears when it ends; a date from another year shows the year', 'Kit test warning already over' not in v and 'Kit test old reason' in v and '2025' in v)
            ev("async () => { await S.db.doc('config/prep').update({alerts: (S.prepCfg.alerts || []).filter(x => !String(x.id).startsWith('kit')), why: (S.prepCfg.why || []).filter(x => !String(x.t).startsWith('Kit test'))}); }"); w()
        # medicines: kept to 7 days spare
        ev("() => { S.f.ppmed = {name: 'Kit test tablets', who: 'thiago', days: '3'}; }"); act('prepMedAdd')
        low = any('Kit test tablets' in t and '3 days spare' in t for t in T())
        mid2 = ev("() => (S.prep.find(x => x.name === 'Kit test tablets') || {}).id"); act('prepMedDays', id=mid2); ev("() => { S.f.ppmd = {days: '10'}; }"); act('prepMedDaysSave', id=mid2)
        check('Ready: a regular medicine under 7 days spare goes on the To do list, and updating it clears it', low and not any('Kit test tablets' in t for t in T()))
        act('prepDrop', id=mid2); act('prepDrop', id=mid2)
        # big items go on the wishlist; the Starlink plan goes through Compare
        act('prepWish', id='p4station'); wl = ev("() => { const x = S.prep.find(y => y.id === 'p4station'), w = S.wishlist.find(y => y.id === x.wishId); return w ? {k: w.kind, p: w.price, pid: w.prepId} : null; }")
        check('Ready: a big item (power station) goes on the wishlist as a need, linked to the kit', bool(wl) and wl['k'] == 'need' and wl['p'] == 699 and wl['pid'] == 'p4station', wl)
        act('prepCompare'); cp = ev("() => ({n: S.f.cmp && S.f.cmp.plans.length, sub: S.sub.plan, ask: !!document.querySelector('[data-act=cmpAsk]')})")
        check('Ready: "Compare the Starlink plans" opens Compare with the plans, no verdict until every service is rated', cp['n'] == 3 and cp['sub'] == 'compare' and not cp['ask'], cp)
        # the backup holds the kit and the Ready settings
        check('Ready: the backup holds the kit and config/prep', ev("() => { const d = backupData(); return (d.prep || []).length > 0 && !!(d.config.prep || {}).cash; }"))
    step('ready', f_ready)

    # ---- 9c. what looks after the app: Met Éireann's warnings (config/weather) and the morning check (config/watch), both written by the database ----
    def f_watch():
        load(NOW); Z = lambda d: d.strftime('%Y-%m-%dT%H:%M:%SZ'); H = lambda h: Z(NOW + datetime.timedelta(hours=h))
        def wx(lst, at0=0): ev(f"() => {{ S.weather = {{at: '{H(at0)}', alerts: {json.dumps(lst)}}}; render(); }}")
        W = lambda **o: {**{'id': 'kitwx', 'level': 'orange', 'type': 'Wind', 't': 'Status Orange - Wind warning for Cork, Wexford', 'what': 'Kit very strong winds.\n• Kit fallen trees', 'from': H(5), 'until': H(11), 'issued': H(-1), 'home': True}, **o}
        ready = lambda: (ev("() => { S.tab = 'plan'; S.sub.plan = 'ready'; render(); }"), view())[1]
        todo = lambda: ev("() => todoList().map(x => x.txt)"); rep = lambda: ev("() => { const ws = weekStartOf(today()); return reportFull(ws, reportData(ws)).replace(/<[^>]+>/g, ' '); }")
        wx([]); v = ready()
        check('Weather: with no warning, Ready says so and names Met Éireann', 'no warning for Wexford. Met Éireann’s own warnings' in v, v[-900:])
        wx([W()]); v = ready(); fit = ev(PROBE); T = todo()
        check('Weather: an orange warning for Wexford shows in Met Éireann’s own words, with its times and its source, and fits the phone', all(x in v for x in ['Status Orange - Wind warning for Cork, Wexford', 'Kit very strong winds.', '• Kit fallen trees', 'met.ie', 'Act now']) and not fit, fit[:4])
        check('Weather: it goes first on the To do list and into Rory’s report, in one short line', T and T[0].startswith('Official warning: Orange wind warning, ') and 'Orange wind warning, ' in rep(), T[:1])
        wx([W(level='yellow', t='Status Yellow - Wind warning for Wexford')]); v = ready()
        check('Weather: a yellow one is “keep an eye on it”, never on the To do list', 'Keep an eye on it' in v and not any('wind warning' in t for t in todo()))
        wx([W(home=False, level='red', t='Status Red - Wind warning for Mayo')]); v = ready()
        check('Weather: a warning for somewhere else is background only', 'Status Red - Wind warning for Mayo' in v and 'no warning for Wexford' in v and not any('wind warning' in t for t in todo()) and 'wind warning' not in rep())
        wx([W(until=H(-1), **{'from': H(-6)})])
        check('Weather: a warning that ended goes by itself', 'Status Orange' not in ready() and not any('wind warning' in t for t in todo()))
        area = lambda: ev("() => selfCheck().items.filter(x => x.area === 'What looks after the app').map(x => x.t)")
        def wt(at0, items, saved): ev(f"() => {{ S.watch = {{at: '{H(at0)}', items: {json.dumps(items)}}}; S.advice = {{...S.advice, at: '{H(saved)}'}}; S.facts = {{...S.facts, checkedAt: '{H(saved)}'}}; S.prepCfg = {{...S.prepCfg, checkedAt: '{H(saved)}'}}; render(); }}")
        wt(-2, [], -20); a0 = area()
        wt(-2, [{'id': 'sunday', 't': 'Kit the review didn’t save.'}, {'id': 'push', 't': 'Kit 1 notification'}], -20); a1 = area()
        wt(-2, [{'id': 'sunday', 't': 'Kit the review didn’t save.'}, {'id': 'push', 't': 'Kit 1 notification'}], -1); a2 = area()
        check('Morning check: nothing wrong says nothing; what it found shows in System; a review saved since then clears its line', a0 == [] and a1 == ['Kit the review didn’t save.', 'Kit 1 notification'] and a2 == ['Kit 1 notification'], [a0, a1, a2])
        wt(-72, [], -300); a3 = area()
        check('Morning check: when it stops, the page says so and looks at the Sunday review itself', len(a3) == 2 and 'morning check hasn’t run' in a3[0] and 'the money review, the rules and rates, the preparedness news' in a3[1], a3)
        ev("() => { S.tab = 'settings'; S.sub.settings = 'health'; render(); }"); v = view(); fit = ev(PROBE)
        check('System: what looks after the app is listed with when it last ran, and fits the phone', all(x in v for x in ['Every 30 minutes', 'Every morning', 'Every Sunday, 21:57', 'Every change to the app']) and 'Every Monday' not in v and not fit, fit[:4])
        check('Backup: the weather and the morning check stay out of it (they’re not ours to keep)', ev("() => { const c = backupData().config; return !('weather' in c) && !('watch' in c); }"))
        ev(f"async () => {{ await S.db.collection('spending').add({{date: '{NOW.date()}', what: 'Kit cash', amount: 5, cat: 'Health', who: 'both', kind: 'need', told: 'before', paidFrom: 'cash'}}); }}"); w()
        check('Self-check: a purchase paid from the cash at home is a known account', not ev("() => selfCheck().items.some(x => /unknown account/.test(x.t))"))
    step('watch', f_watch)

    # ---- 9d. a bill paid early by hand: it leaves on the day it was paid, once, and Undo takes it back ----
    def f_early():
        load(NOW)
        if not ev("() => typeof payEarly === 'function'"): notes['early'] = 'no paid-early in this version'; return
        at(NOW + datetime.timedelta(days=1))
        it = ev("() => { const x = payEarlyList().find(y => y.b.account === 'bills' && !y.b.variable && y.d > today()); return x ? {key: x.key, id: x.b.id, due: iso(x.d), amt: Math.round(x.amount * 100) / 100} : null; }")
        if not it: notes['early'] = 'no Bills Pocket bill due in the next 31 days'; return
        p0 = num("pocketStart().v")
        ev("() => { S.tab = 'pay'; S.payOpen = 'early'; render(); }"); v = view(); pf = ev(PROBE)
        check('Paid early: Pay has “A bill, paid early” with every bill still to pay, and the form fits the phone', 'A bill, paid early' in v and 'Which bill' in v and not pf, pf[:4])
        ev(f"() => {{ S.f.pe = {{key: '{it['key']}', date: iso(today()), amount: '', out: 'no'}}; }}"); act('payEarly'); w(600)
        p1 = num("pocketStart().v")
        outs = ev(f"() => accOut('bills', today(), addDays(pd('{it['due']}'), 2)).filter(o => o.id === '{it['id']}').map(o => iso(o.d))")
        gone = ev(f"() => !payEarlyList().some(x => x.key === '{it['key']}')")
        check('Paid early: the Bills Pocket goes down on the day it was paid, the bill is counted once (not again on its due day), and Pay no longer waits for it', abs(p0 - it['amt'] - p1) < .01 and gone and outs.count(ev("() => iso(today())")) == 1 and it['due'] not in outs, [p0, p1, it, outs])
        hat = ev(f"() => {{ const b = S.bills.find(x => x.id === '{it['id']}'); const h = (b.history || []).find(x => x.due === '{it['due']}'); return h ? h.at : null; }}")
        if hat: act('ppUndo', id=it['id'], at=hat)
        check('Paid early: Undo takes it back (the Bills Pocket and the due day as before)', abs(num("pocketStart().v") - p0) < .01 and ev(f"() => payEarlyList().some(x => x.key === '{it['key']}')"))
    step('paid early', f_early)

    # ---- 9e. any bill can be paid ahead (18 Dec 2026, asked by Thiago): the kit pays each one, tonight, after the day's money check, and compares the household with and without it ----
    def f_ahead_pay():
        load(NOW)
        ev("""() => { const c = sortedChecks().pop(); S.checks = S.checks.filter(x => x.date !== iso(today())).concat([{...c, id: 'kitchk', date: iso(today()), at: new Date(Date.now() - 60000).toISOString()}]); render(); }""")
        L = ev("() => payEarlyList().map(x => ({key: x.key, id: x.b.id, name: x.name, due: iso(x.d), amt: Math.round(x.amount * 100) / 100, pot: x.b.account === 'bills' && !x.b.vault}))")
        every = ev("() => activeBills().filter(b => !billOff(b) && nextDue(b) && payOn(b, nextDue(b)) > today()).map(b => b.id)")
        check('Paid ahead: every active bill can be paid ahead (Brazil, electricity and the yearly ones too)', set(every) <= {x['id'] for x in L}, [len(L), [i for i in every if i not in {x['id'] for x in L}]])
        SNAP = """(id, due) => { const r2 = v => Math.round(v * 100) / 100, m0 = monthStart(today()), d = pd(due), rows = billsInRange(addDays(monthStart(today()), -31), addDays(d, 25)).filter(x => x.b && x.b.id === id), mon = [];
            for (let m = m0; m <= d; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) mon.push(r2(S.bills.filter(b => b.id === id).flatMap(billViews).flatMap(b => billDues(b, m, monthEnd(m))).reduce((v, o) => v + o.amt, 0)));
            const R = monthResult(today()); return {pot: pocketStart().v, end: r2(pocketSim({days: 60 + dayDiff(today(), d)}).end), n: rows.length, sum: r2(rows.reduce((v, x) => v + itemAmt(x), 0)), mon, month: r2(monthEnding(R)), next: nextDue(S.bills.find(b => b.id === id)) ? iso(nextDue(S.bills.find(b => b.id === id))) : null}; }"""
        snap = lambda x: ev(f"() => ({SNAP})({json.dumps(x['id'])}, '{x['due']}')"); bad = []
        e0 = ev("""async () => { const x = payEarlyList()[0]; S.f.pe = {key: x.key, date: iso(today()), amount: ''}; await payEarly(); const r = {err: S.err, asks: payEarlyForm().includes('Was this already paid by then?')}; S.err = ''; return r; }""")
        check('Paid ahead on the day of a money check: it asks if the money had already gone, and waits for the answer', 'money check' in e0['err'] and e0['asks'], e0)
        for x in L:
            a = snap(x); ev(f"async () => {{ S.f.pe = {{key: {json.dumps(x['key'])}, date: iso(today()), amount: '{x['amt']}', out: 'no'}}; await payEarly(); }}"); w(60); b = snap(x)
            if S_err := ev("() => S.err"): bad.append([x['name'], S_err]); ev("() => { S.err = ''; }"); continue
            if abs(a['pot'] - b['pot'] - (x['amt'] if x['pot'] else 0)) > .01: bad.append([x['name'], 'the Bills Pocket today', a['pot'], b['pot']])
            if abs(a['end'] - b['end']) > .01 and x['id'] != 'electricity': bad.append([x['name'], 'the Bills Pocket after its due day', a['end'], b['end']])
            if a['n'] != b['n'] and x['id'] != 'electricity': bad.append([x['name'], 'counted', a['n'], b['n']])
            if a['mon'] != b['mon'] and x['id'] != 'electricity': bad.append([x['name'], 'its month', a['mon'], b['mon']])
            if abs(a['month'] - b['month']) > (num(f"S.bills.find(b => b.id === '{x['id']}').account === 'card' ? 1 : 0") or .01): bad.append([x['name'], 'this month’s result', a['month'], b['month']])   # one charged to the card sooner adds a few cents to the interest estimate
            if not b['next'] or (a['next'] == x['due'] and b['next'] <= x['due']) or (a['next'] != x['due'] and b['next'] != a['next']):   # one due today is still to be paid when a later one is paid ahead
                bad.append([x['name'], 'still says it’s next', b['next']])
            at0 = ev(f"() => S.bills.find(b => b.id === {json.dumps(x['id'])}).history.find(h => h.due === '{x['due']}').at"); ev(f"async () => {{ await ppUndo({json.dumps(x['id'])}, '{at0}'); }}"); w(60); c = snap(x)
            if abs(c['pot'] - a['pot']) > .01 or c['n'] != a['n']: bad.append([x['name'], 'Undo', a, c])
        check(f'Paid ahead: {len(L)} bills, each paid tonight: the Bills Pocket goes down now and only once, its month and this month’s result don’t change, the next one is the one after, and Undo takes it back', not bad, bad[:5])
        x = next((x for x in L if x['pot'] and x['id'] != 'electricity'), None)
        if x:
            a = snap(x); ev(f"async () => {{ S.f.pe = {{key: {json.dumps(x['key'])}, date: iso(today()), amount: '', out: 'yes'}}; await payEarly(); }}"); w(60); b = snap(x)
            check('Paid ahead: a payment the money check already saw isn’t taken off again', abs(a['pot'] - b['pot']) < .01, [a['pot'], b['pot']])
        p = ev("""() => { const b = S.bills.find(b => b.active !== false && b.account === 'bills' && !b.vault && !billOpen(b, monthStart(today()), today()).length && billHist(b).some(h => pd(h.date) >= addDays(monthStart(today()), -31))), m = new Date(today().getFullYear(), today().getMonth() - 1, 1), keep = S.bills;
            const n0 = [monthResult(m), monthResult(today())].map(r => r && Math.round(r.net * 100)); S.bills = S.bills.map(x => x === b ? {...b, active: false} : x); const n1 = [monthResult(m), monthResult(today())].map(r => r && Math.round(r.net * 100)), soon = accOut('bills', addDays(today(), 1), addDays(today(), 60)).some(o => o.id === b.id); S.bills = keep; return {n0, n1, soon}; }""")
        check('A paused bill: what it already paid stays in its months, and nothing more is expected', p['n0'] == p['n1'] and not p['soon'], p)
    step('paid ahead', f_ahead_pay)

    # ---- 9f. the Bills Pocket rule (18 Dec 2026): the average is the weekly amount; a dip is filled once; only bills that cost more raise it ----
    def f_pocket_rule():
        load(NOW)
        r = ev("""() => { const keepS = S.settings, keepB = S.bills, keepC = S.checks, keepM = S.moves, r2 = v => Math.round(v * 100) / 100, up5 = v => Math.ceil((v - .001) / 5) * 5, out = {};
            S.moves = S.moves.filter(m => m.from !== 'bills'); S.spending = S.spending.filter(x => x.paidFrom !== 'bills');
            const need = flow().needBills; S.settings = {...S.settings, transferBills: up5(need), holdBills: false}; const c = sortedChecks().pop();
            const bal = v => { S.checks = keepC.filter(x => x.date !== iso(today())).concat([{...c, id: 'kitchk', date: iso(today()), at: new Date().toISOString(), bills: v}]); };
            bal(3000); out.rich = {top: pocketTop(), raise: pocketReview().raise, offerUp: pocketReview().safe <= up5(need)};
            const low = dueAdvice().base.min.v; bal(3000 - low - 120); const T = pocketTop(), R = pocketReview(); out.dip = {amt: T && T.amt, raise: R.raise, safe: R.safe, tB: R.tB, days: T && T.days.length, each: T && T.each, by: T && T.by < T.first.d, todo: todoList().filter(x => /^Put .* in the Bills Pocket/.test(x.txt)).length, raiseTodo: todoList().some(x => /Raise the Bills Pocket/.test(x.txt))};
            S.moves = S.moves.concat([{id: 'kittop', date: iso(today()), at: new Date(Date.now() + 1000).toISOString(), from: 'joint', to: 'bills', amount: T ? T.amt : 0}]); out.filled = pocketTop(); S.moves = S.moves.filter(m => m.id !== 'kittop');
            const b = S.bills.filter(x => x.active !== false && x.account === 'bills' && !x.vault && x.freq === 'monthly').sort((p, q) => num(q.amount) - num(p.amount))[0]; S.settings = {...S.settings, pocketReview: {on: iso(today())}}; S.bills = S.bills.map(x => x.id === b.id ? {...x, amount: num(x.amount) + 100} : x);
            const R2 = pocketReview(); out.dearer = {raise: R2.raise, want: up5(need + 100 * 12 / 52) - up5(need), names: pocketUp().map(x => x.b.name), b: b.name, panel: reviewPanel().includes('The bills cost more now')};
            S.settings = keepS; S.bills = keepB; S.checks = keepC; S.moves = keepM; return out; }""")
        check('Bills Pocket rule: with money in it, no top-up and no raise', r['rich']['top'] is None and r['rich']['raise'] == 0 and r['rich']['offerUp'], r['rich'])
        check('Bills Pocket rule: a dip ahead asks for one top-up, by the day before it (and in equal parts over the paydays), and never raises the weekly amount', r['dip']['amt'] and 118 <= r['dip']['amt'] <= 123 and r['dip']['raise'] == 0 and r['dip']['safe'] == r['dip']['tB'] and r['dip']['by'] and r['dip']['each'] * r['dip']['days'] >= (r['dip']['amt'] if r['dip']['days'] > 1 else 0) and r['dip']['todo'] <= 1 and not r['dip']['raiseTodo'], r['dip'])
        check('Bills Pocket rule: once the top-up is in, every bill finds its money', r['filled'] is None, r['filled'])
        check('Bills Pocket rule: a bill that costs more raises the average, says which one it was, and waits for both of us', r['dearer']['raise'] == r['dearer']['want'] and r['dearer']['b'] in r['dearer']['names'] and r['dearer']['panel'], r['dearer'])
        load(NOW)
        if ev("() => !!pocketTop()"):
            act('prTop'); m = ev("() => ({tab: S.sub.money, amt: num(S.f.mv.amount), T: pocketTop().amt, to: S.f.mv.to})"); p0 = num("pocketStart().v"); fitT = ev(PROBE); ev("async () => { await moveSave(); }"); w(500)
            check('Bills Pocket rule: “Log the move” opens Transfers filled in, and saving it fills the dip', m['tab'] == 'transfers' and m['amt'] == m['T'] and m['to'] == 'bills' and abs(num("pocketStart().v") - p0 - m['amt']) < .01 and ev("() => !pocketTop()") and not fitT, [m, fitT[:3], ev("() => S.err")])
    step('pocket rule', f_pocket_rule)

    # ---- 9d. the way out (20 Dec 2026, asked by Thiago, with Rory's yes from his own account): the card frozen, a limit a week, one step a week ----
    def f_wayout():
        load(NOW)
        if not ev("() => flow().configured && essentialsKnown() && !!cardState()"): check('Way out: needs incomes, two weeks of purchases and the card', False, 'kit data'); return
        ev("async () => { await planWrite({wayOut: null, wayAsk: null}, []); render(); }"); w(400)   # the copy may hold a way out already running: the kit plays it from the question, on its own copy
        P = ev("""() => { const P = woState(woProposal()), fl = flow(); return {n: P.weeks.length, steps: P.W.steps, cards: P.weeks.map(w => w.card), steps0: P.weeks.map(w => w.card - (w.minUp || 0)), jb: P.weeks.map(w => w.jb || 0), base: P.weeks.map(w => Math.round((w.limit + (w.topUp || 0)) * 100) / 100),
            cap: Math.round((fl.jointIn - fl.tB - fl.tV - fl.tE) * 100) / 100, to: num(st().cardWeekly), start: P.W.start, ws: iso(weekStartOf(today())), paid: !!weekCardPay(iso(weekStartOf(today()))) || cardPayday(weekStartOf(today())) < today()}; }""")
        n = P['steps']; want = [int(P['to'] * k / n + .5) for k in range(1, n + 1)]   # as JS rounds
        check('Way out: 8 steps, the card payment rises by an eighth of the agreed payment each step, to the agreed payment', n == 8 and P['n'] == n and P['steps0'] == want and all(c >= s for c, s in zip(P['cards'], P['steps0'])), P)
        check('Way out: each week’s money to live on is what stays after the Bills Pocket, the Vault and the emergency fund, less that week’s card payment (and Joint bills)', all(abs(b - (P['cap'] - c - j)) < .01 for b, c, j in zip(P['base'], P['cards'], P['jb'])), P)
        Mg = ev("""() => { const W = {...woProposal(), steps: 40}, T = woTrack(W), out = [];   // a slow plan (40 steps of €2): the AIB minimum still has to be in by its day
            for (const c of cardCycles().list.filter(c => c.D)){ const by = addDays(c.D, -6), ws = T.weeks.filter(w => cardPayday(w.ws) > c.S && cardPayday(w.ws) <= by);
              if (!ws.length || cardPayday(addDays(T.weeks[T.weeks.length - 1].ws, 7)) <= by) continue;   // only the statements the plan's weeks cover from start to end
              const before = S.cardlog.filter(e => e.type === 'payment' && e.date > iso(c.S) && e.date < W.start).reduce((a, e) => a + num(e.amount), 0);
              const e = S.cardlog.find(x => x.type === 'interest' && x.stmt === iso(c.S)), b = balanceAt(iso(c.S)), bal = Math.max(0, e && e.bal != null && e.bal !== '' ? num(e.bal) : b && c.S <= today() ? num(b.amount) : cardState().bal);   // the statement's own New balance when typed
              const min = e && e.min != null && e.min !== '' ? num(e.min) : Math.ceil(bal * 5) / 100, ten = Math.ceil(bal * 10) / 100;
              out.push({S: iso(c.S), min, ten, want: Math.max(min, ten), paid: Math.round((before + ws.reduce((a, w) => a + w.card, 0)) * 100) / 100}); }
            return out; }""")
        check('Way out: whatever the steps, every AIB statement gets at least 10% of its balance (or its minimum, if more) by 6 days before its due date', Mg and all(x['paid'] >= x['want'] - .01 for x in Mg), Mg)
        check('Way out: it starts with the first week whose card payment isn’t out yet', P['start'] == ((datetime.date.fromisoformat(P['ws']) + datetime.timedelta(days=7)).isoformat() if P['paid'] else P['ws']), P)
        ev("() => { S.tab = 'plan'; S.sub.plan = 'wayout'; render(); }")
        v = view(); fit0 = ev(PROBE)
        check('Way out: before it starts, the screen says why we’re stuck and asks Rory first', 'Why we’re stuck' in v and 'Ask Rory to start it' in v and not fit0, fit0[:3])
        act('woAsk'); q = ev("() => S.plan.wayAsk || null"); L = ev("() => S.changelog.filter(x => x.wo).sort((a, b) => a.at.localeCompare(b.at)).pop() || {}")
        check('Way out: asking Rory saves the question and tells him (asks)', q and q['ref'] and L.get('step') == 'ask' and L.get('tell') == 'asks' and L.get('wo') == q['ref'], [q, L])
        act('woStart')
        check('Way out: it can’t start before Rory’s yes', ev("() => !S.plan.wayOut"))
        rv = ev("() => { window.__as = 'viewer'; S.canWrite = false; S.canAnswer = true; render(); const t = document.getElementById('view').innerText; window.__as = null; S.canWrite = true; S.canAnswer = false; render(); return t; }")
        check('Way out: Rory sees the question at the top of his report, with the first week in numbers', 'Our way out' in rv and 'Nothing more on the AIB card' in rv, rv[:300])
        r0 = rory_answer('plan', q['ref'], 'yes', 'Let’s try it')
        A = ev(f"() => roryAns('plan', {json.dumps(q['ref'])}, {json.dumps(q['asked'])})")
        La = ev(f"() => S.changelog.find(x => x.wo === {json.dumps(q['ref'])} && x.step === 'answer') || {{}}")
        check('Way out: Rory answers from his own account; the History line tells Thiago', A and A['answer'] == 'yes' and La.get('tell') == 'answers', [A, La, r0['err']])
        act('woStart'); W = ev("() => S.plan.wayOut || null"); Ls = ev("() => S.changelog.filter(x => x.wo && x.step === 'apply').pop() || {}")
        check('Way out: after his yes, Thiago starts it; History says it was decided together and tells Rory', W and W['ref'] == q['ref'] and Ls.get('tell') == 'decided' and Ls.get('rory') == 'yes', [W, Ls])
        S1 = datetime.datetime.fromisoformat(W['start'] + 'T10:00:00')
        ev("() => { const a = S.plan.wayOut.start; S.spending = S.spending.filter(x => (x.date || '') < a); S.moves = S.moves.filter(m => (m.date || '') < a || !mvBreak(m)); render(); }")   # the kit's own clean week, whatever the real one was like
        at(S1 + datetime.timedelta(days=1))
        T1 = ev("""() => { const ws = weekStartOf(today()), w = woTrack().weeks.find(x => iso(x.ws) === iso(ws));
            const pay = payNow().find(x => x.kind === 'card' && iso(x.ws) === iso(ws)); return {k: w.k, card: w.card, tC: flow().tC, cardFor: woCardFor(ws), step: stepsFor(ws).find(x => x.id === 'aib').amount, pay: pay ? pay.amount : w.card}; }""")
        check('Way out: in its first week every part of the app asks for step 1’s card payment (flow, the transfers, Pay)', T1['k'] == 1 and T1['tC'] == T1['card'] == T1['cardFor'] == T1['step'] == T1['pay'] == P['cards'][0], T1)
        ev("() => { S.tab = 'today'; render(); }"); tv = view()
        check('Way out: Today shows the step and what’s left this week (or, until payday, what the Joint holds and what’s left after it)', 'Way out · step 1 of 8' in tv or ('In the Joint until payday' in tv and 'to live on until Sunday' in tv), tv[:400])
        ev("() => { S.spending = S.spending.concat([{id: 'kitwo1', date: iso(today()), what: 'Kit way out shop', amount: 10, cat: 'Groceries', paidFrom: 'joint', who: 'both', kind: 'need', told: 'before', at: new Date().toISOString()}]); render(); }")
        ev("() => { S.f.check = {price: '5', paidFrom: 'card', who: 'both', need: 'yes', told: 'yes'}; }"); cv = ev("() => checkVerdict()")
        check('Way out: Check a purchase stops anything on the card, a need too', cv and cv['cls'] == 'bad' and 'frozen' in cv['h'], cv)
        ev("() => { S.f.check = {}; }")
        at(S1 + datetime.timedelta(days=8))
        T2 = ev("() => { const ws = weekStartOf(today()), w = woTrack().weeks.find(x => iso(x.ws) === iso(ws)), prev = woTrack().weeks.find(x => iso(x.ws) === iso(addDays(ws, -7))); return {k: w.k, card: w.card - (w.minUp || 0), clean: prev.clean, tC: flow().tC - (w.minUp || 0)}; }")
        check('Way out: a clean week moves one step: a bit less to live on, the same more to the card', T2['clean'] and T2['k'] == 2 and T2['card'] == T2['tC'] == P['steps0'][1], T2)
        ev("() => { S.spending = S.spending.concat([{id: 'kitwo2', date: iso(today()), what: 'Kit way out takeaway', amount: 12, cat: 'Takeaway', paidFrom: 'card', who: 'both', kind: 'planned', told: 'before', at: new Date().toISOString()}]); render(); }")
        hv = ev("() => headsUp(weekStartOf(today()), reportData(weekStartOf(today())), true).map(x => x.t)")
        check('Way out: Rory’s report says this week repeats its step, and why', any('Way out: step 2 repeats' in x and 'card' in x for x in hv), hv)
        at(S1 + datetime.timedelta(days=15))
        T3 = ev("() => { const ws = weekStartOf(today()), w = woTrack().weeks.find(x => iso(x.ws) === iso(ws)); return {k: w.k, card: w.card - (w.minUp || 0)}; }")
        check('Way out: a slip repeats the step, it never starts over', T3['k'] == 2 and T3['card'] == P['steps0'][1], T3)
        # emergencies, refunds and extra money (20 Dec 2026, asked by Thiago): everything talks, nothing goes missing
        E = ev("""() => { const keepS = S.spending, keepM = S.moves, d = iso(today()), base = woWeek(weekStartOf(today()));
            S.spending = keepS.concat([{id: 'kitem', date: d, what: 'Kit treatment', amount: 50, cat: 'Health', paidFrom: 'card', who: 'rory', kind: 'need', told: 'before', emergency: true, at: new Date().toISOString()}]);
            const e1 = woWeek(weekStartOf(today()));
            S.moves = keepM.concat([{id: 'kitref', date: d, at: new Date().toISOString(), from: 'outside', to: 'joint', amount: 4, added: {who: 'both', how: 'refund'}}]); const e2 = woWeek(weekStartOf(today()));
            S.moves = keepM.filter(m => !isAdd(m) && m.from !== 'joint').concat([{id: 'kitgift', date: d, at: new Date().toISOString(), from: 'outside', to: 'joint', amount: 100, note: 'Kit gift', added: {who: 'both', how: 'gift'}}]); const X = woExtra();
            const todo = todoList().some(x => /extra came in/.test(x.txt)); S.spending = keepS; S.moves = keepM;
            return {base, e1, e2, X: X && {left: X.left, plan: X.plan.map(p => [p.name, p.amt])}, todo}; }""")
        check('Way out: a real emergency on the card isn’t a slip and isn’t in the limit; it shows apart', E['e1']['card'] == E['base']['card'] and E['e1']['spent'] == E['base']['spent'] and E['e1']['emerg'] == 50 and E['e1']['emergCard'] == 50, E)
        # the route changed (22 Dec 2026, asked by Thiago): after a real emergency the app works the route out again and says so, in one place, with one refill line
        RC = ev("""() => { const keepS = S.spending, keepM = S.moves, d = iso(today()); kept.v.clear(); const c0 = cardState().bal, none = woRoute();
            S.spending = keepS.concat([{id: 'kitrc', date: d, what: 'Kit route treatment', amount: 300, cat: 'Health', paidFrom: 'card', who: 'rory', kind: 'need', told: 'before', emergency: true, at: new Date().toISOString()}]);
            S.moves = keepM.concat([{id: 'kitrcm', date: d, at: new Date().toISOString(), from: 'ef', to: 'joint', amount: 40, note: 'Kit route fund'}]); kept.v.clear();
            const c1 = cardState().bal, R = woRoute(), c2 = cardState().bal, html = woRoutePanel(woState()), todo = todoList().map(x => x.txt);
            S.spending = keepS; S.moves = keepM; kept.v.clear();
            return {none: !!none, c0, c1, c2, card: R && R.card, fund: R && R.fund, later: R && R.weeksLater, box: /The route changed/.test(html) && /AIB card at €0/.test(html),
              route: todo.filter(t => /The route changed/.test(t)).length, refill: todo.filter(t => /Refill the emergency fund/.test(t)).length}; }""")
        # milestones (23 Dec 2026, asked by Thiago, like Puff by Puff and Bite by Bite): counted from the data, the total never resets, new for 3 days, shown to Thiago only
        MS = ev("""() => { const keepL = S.cardlog, keepS = S.spending, d = iso(today()); kept.v.clear();
            const ids = () => achReached().map(a => a.id), base = ids(), days = [...new Set(sortedChecks().map(c => c.date))].length, told = S.spending.filter(x => x.told === 'before' && pd(x.date)).length;
            const marks = (g, n) => ACH_BY[g].marks.filter(m => m <= n).map(m => `${g}.${m}`);
            const firstBelow = m => { const e = S.cardlog.filter(x => x.type === 'balance' && pd(x.date)).sort((a, b) => a.date.localeCompare(b.date)).find(x => num(x.amount) < m); return e ? e.date : null; };
            const mk = ACH_BY.card.marks.find(m => !base.includes(`card.${m}`));   // the next mark the data hasn't reached (none: the card is at €0 already)
            if (mk == null) return {chk: true, told: true, c2000: true, newCard: true, today: true, rory: true, gone: true};
            S.cardlog = keepL.concat([{id: 'kitach', type: 'balance', date: d, amount: Math.max(0, mk - 100), at: new Date().toISOString()}]); kept.v.clear();
            const withBal = ids(), nw = achNew().map(a => a.id); S.canWrite = true; const card = achTodayCard(); S.canWrite = false; const rory = achTodayCard(); S.canWrite = true;
            S.cardlog = keepL; kept.v.clear(); const after = ids();
            return {chk: marks('chk', days).every(id => base.includes(id)) && !base.includes(`chk.${ACH_BY.chk.marks.find(m => m > days)}`), told: marks('told', told).every(id => base.includes(id)),
              c2000: !firstBelow(2000) || achReached().find(a => a.id === 'card.2000').at.getTime() === pd(firstBelow(2000)).getTime(),
              mk, newCard: withBal.includes(`card.${mk}`) && ACH_BY.card.marks.filter(m => m >= mk).every(m => withBal.includes(`card.${m}`) || m < mk) && nw.includes(`card.${mk}`), today: /New milestone: |Surprise unlocked: /.test(card) && nw.length > 0, rory: rory === '', gone: !after.includes(`card.${mk}`)}; }""")
        check('Milestones: counted from the data (the n-th money check day reaches mark n, the purchases told before buying, the card’s first real balance below a mark)', MS['chk'] and MS['told'] and MS['c2000'], MS)
        check('Milestones: a money check with the card below its next mark reaches a new milestone at once, Today shows it to Thiago (not to Rory), and it comes from the data only', MS['newCard'] and MS['today'] and MS['rory'] and MS['gone'], MS)
        MS4 = ev("() => { kept.v.clear(); const t = today(), nw = new Set(achNew().map(a => a.id)); return achReached().every(a => nw.has(a.id) === (Math.round((t - a.at) / 864e5) < 3)); }")
        check('Milestones: a new one shows for 3 days, then stays in the list without the card on Today', MS4, MS4)
        # rewards (option A, 23 Dec 2026): a surprise, free; the list stays hidden until a reward is unlocked; Done and Undo keep it in config/plan with a quiet History line
        ev("() => { S.tab = 'plan'; S.sub.plan = 'wayout'; S.canWrite = true; render(); document.querySelectorAll('#view details').forEach(d => d.open = true); }")
        RH = ev("() => { const v = document.getElementById('view').innerText, open = new Set(rwData().map(r => r.t)); return Object.values(RW_ACH).concat(RW_WEEK).filter(t => !open.has(t) && v.includes(t)); }")
        check('Rewards: the list stays a surprise: no reward that isn’t unlocked shows anywhere on the way out', RH == [], RH)
        RK = ev("() => { const base = achReached().map(a => a.id); return ['card.1500', 'card.1000', 'card.500', 'card.0'].find(id => !base.includes(id)) || null; }")
        if RK:
            mk = int(RK.split('.')[1])
            ev(f"async () => {{ await S.db.doc('cardlog/kitrw').set({{type: 'balance', date: iso(today()), amount: {max(0, mk - 100)}, at: new Date().toISOString()}}); }}"); w(600)
            R1 = ev(f"() => {{ kept.v.clear(); const r = rwData().find(x => x.id === '{RK}'); S.canWrite = true; return {{r: r && r.t === RW_ACH['{RK}'], nw: rwNew().some(x => x.id === '{RK}'), today: /Surprise unlocked: /.test(achTodayCard())}}; }}")
            ev(f"async () => {{ await rwAction('rwUse', '{RK}'); }}"); w(600)
            R2 = ev(f"() => {{ kept.v.clear(); const h = S.changelog.filter(x => /Reward enjoyed: /.test(x.text || '')).pop(); return {{used: !!(PL().rewardsUsed || {{}})['{RK}'], quiet: !!h && !h.tell, still: rwData().some(x => x.id === '{RK}' && x.used)}}; }}")
            ev(f"async () => {{ await rwAction('rwUndo', '{RK}'); await S.db.doc('cardlog/kitrw').delete(); }}"); w(600)
            R3 = ev(f"() => {{ kept.v.clear(); return {{back: !(PL().rewardsUsed || {{}})['{RK}'], gone: !rwData().some(x => x.id === '{RK}')}}; }}")
            check('Rewards: a milestone that holds a surprise unlocks it at once and Today shows it; Done keeps it as enjoyed with a quiet History line; Undo takes it back', R1['r'] and R1['nw'] and R1['today'] and R2['used'] and R2['quiet'] and R2['still'] and R3['back'] and R3['gone'], [R1, R2, R3])
        # step 3 (with Rory's yes): Thiago's app tells Rory's phone once about a new milestone or surprise; Rory sees them and cheers a milestone from his own account
        ev("() => { kept.v.clear(); render(); }"); w(800)
        AN = ev("() => { const ids = [...achNew().map(a => a.id), ...rwNew().map(r => r.id)], said = PL().achSaid || {}; return {ids, said: ids.every(id => said[id]), lines: S.changelog.filter(x => x.tell === 'wins').length}; }")
        ev("() => { render(); }"); w(800); AN2 = ev("() => S.changelog.filter(x => x.tell === 'wins').length")
        check('Milestones: a new milestone or surprise gets one History line for Rory’s phone (tell wins), and opening again doesn’t repeat it', (not AN['ids'] or (AN['said'] and AN['lines'] >= 1)) and AN2 == AN['lines'], [AN, AN2])
        CH = ev("() => { kept.v.clear(); const a = achReached().filter(x => Math.round((today() - x.at) / 864e5) <= 60).pop(); return a ? {id: a.id, recent: Math.round((today() - a.at) / 864e5) < 7} : null; }")
        if CH:
            rv0 = ev("() => { window.__as = 'viewer'; S.canWrite = false; S.canAnswer = true; render(); return {t: document.getElementById('view').innerText, card: roryWinsCard()}; }")
            ev(f"async () => {{ await roryCheer('{CH['id']}'); }}"); w(800)
            ev(f"async () => {{ await roryCheer('{CH['id']}'); }}"); w(400)
            rv1 = ev("() => { render(); return roryWinsCard(); }")
            ev("() => { window.__as = null; S.canWrite = true; S.canAnswer = false; render(); }"); w(300)
            C2 = ev(f"() => {{ const h = S.changelog.filter(x => x.rory === 'cheer'); return {{ans: S.answers.filter(a => a.kind === 'cheer' && a.ref === '{CH['id']}').length, tell: h[0] && h[0].tell, kind: h[0] && h[0].kind, lines: h.length, panel: /Rory cheered/.test(achPanel()) || !achReached().filter(a => a.g === '{CH['id'].split('.')[0]}').pop() || achReached().filter(a => a.g === '{CH['id'].split('.')[0]}').pop().id !== '{CH['id']}'}}; }}")
            recent_ok = ('Well done this week' in rv0['t'] and 'Cheer' in rv0['t'] and 'You cheered' in rv1) if CH['recent'] else (rv0['card'] == '' or 'Well done this week' in rv0['t'])
            check('Rory: his report shows the week’s milestones with a Cheer; his cheer comes from his own account, once, and tells Thiago (Rory cheered on the milestone)', recent_ok and C2['ans'] == 1 and C2['lines'] == 1 and C2['tell'] == 'answers' and C2['kind'] == 'plan' and C2['panel'], [CH, C2])
        check('Way out: after a real emergency, “The route changed” works it all out again (card €0 later, the fund to refill) without changing any number, with one To do line and one refill line',
              not RC['none'] and abs(RC['c1'] - RC['c0'] - 300) < .01 and abs(RC['c2'] - RC['c1']) < .01 and RC['card'] == 300 and RC['fund'] == 40 and RC['later'] >= 1 and RC['box'] and RC['route'] == 1 and RC['refill'] <= 1, RC)
        check('Way out: a refund takes its purchase back', abs(E['e2']['spent'] - max(0, E['base']['spent'] - 4)) < .01, E['e2'])
        order = ['the emergency fund', 'the Bills Pocket', 'the Vault', 'the AIB card']
        check('Extra money: never money to live on; it goes to the emergency fund it refills, then what’s owed to the Bills Pocket and the Vault, then the card', E['X'] and E['X']['left'] == 100 and abs(sum(p[1] for p in E['X']['plan']) - 100) < .01 and [p[0] for p in E['X']['plan']] == [n for n in order if n in [p[0] for p in E['X']['plan']]] and E['todo'], E['X'])
        ev("() => { S.f.spend = {date: iso(today()), what: 'Kit urgent dentist', amount: '30', cat: 'Health', paidFrom: 'joint', who: 'rory', kind: 'need', told: 'before', emergency: 'yes'}; }"); ev("async () => { await spendSave(); }"); w(400)
        Em = ev("() => ({doc: !!S.spending.find(x => x.what === 'Kit urgent dentist' && x.emergency === true), log: (S.changelog.filter(x => /Kit urgent dentist/.test(x.text || '')).pop() || {}).text || ''})")
        check('Log a purchase: “a real emergency” is saved with it and History says so', Em['doc'] and 'real emergency' in Em['log'], Em)
        ev("() => { S.spending = S.spending.filter(x => x.what !== 'Kit urgent dentist'); }")
        ev("() => { S.tab = 'plan'; S.sub.plan = 'wayout'; render(); }"); v2 = view(); fit1 = ev(PROBE)
        check('Way out: the running screen draws clean and fits the phone', 'left to live on this week' in v2 and not any(s in v2 for s in BAD) and not fit1, fit1[:3])
        # every bill covered (20 Dec 2026, asked by Thiago): each bill's money complete the day before it's due (a Vault's, the day it leaves); priorities when money is short
        V = ev("""() => vaultBills().map(b => { const v = vaultStatus(b); if (!v.next) return null; const out = addDays(v.next, b.account === 'nubank' || b.account === 'card' ? -3 : -1), ws = weekStartOf(today()), tr = (S.weeks[iso(ws)] || {}).transfers || {};
            let n = 0; for (let w = ws; cardPayday(w) <= out; w = addDays(w, 7)) n++; const left = Math.max(0, n - (tr.vaults ? 1 : 0)), last = (b.history || []).filter(h => num(h.amount) > 0).sort((x, y) => x.date.localeCompare(y.date)).pop();
            const need = Math.max(num(b.amount), b.account === 'nubank' && last ? num(last.amount) : 0); return {n: b.name, at: Math.round((v.est + v.weekly * left) * 100) / 100, need, left}; }).filter(Boolean)""")
        check('Every bill covered: each Vault bill has all its money by the day it leaves the Vault (abroad: what the last transfer really cost)', all(x['at'] >= x['need'] - .01 or x['left'] == 0 for x in V), V)
        Pr = ev("""() => ({home: billPrio({name: 'Mortgage', cat: 'Housing'}), ess: billPrio({name: 'Electricity', cat: 'Utilities'}), health: billPrio({name: 'Psychologist', cat: 'Health'}), sub: billPrio({name: 'Paramount Plus', cat: 'TV & streaming'}),
            own: billPrio({name: 'TV License', cat: 'TV & streaming', prio: 2}), auto: billPrio({name: 'Sky Broadband', cat: 'auto'})})""")
        check('Every bill covered: priorities: home 1, essentials 2, health 4, subscriptions 5; a bill’s own priority wins', Pr == {'home': 1, 'ess': 2, 'health': 4, 'sub': 5, 'own': 2, 'auto': 2}, Pr)
        S0 = ev("""() => { const keep = S.bills, b = vaultBills().find(x => x.account !== 'nubank'); if (!b) return null; const d = addDays(today(), 3); S.bills = S.bills.map(x => x.id === b.id ? {...x, amount: num(x.amount) + 500, freq: 'annual', anchor: iso(d)} : x);
            const C = woCover(), r = C.rows.find(x => x.name === b.name), todo = todoList().some(x => x.to === 'wayout' && /wouldn’t have all its money/.test(x.txt)); S.bills = keep; return {short: r ? r.short : null, ok: r ? r.ok : null, todo, by: r ? iso(r.by) : null, want: iso(addDays(d, -1))}; }""")
        check('Every bill covered: a Vault bill that won’t have its money by the day before shows short, with how much, and in To do', S0 is None or (S0['ok'] is False and S0['short'] >= 400 and S0['todo'] and S0['by'] <= S0['want']), S0)
        Pz = ev("""() => { const P = woState(), w = P.weeks.find(x => !x.past && x.topUp > 0); if (!w) return null; const X0 = woPause({...P, need: w.limit + 40});
            const C = woCover(), until = C.T ? C.T.first.d : addDays(w.ws, 13), can = C.rows.filter(r => r.prio >= 4 && r.from === 'Bills Pocket' && r.due <= until).length;
            return X0 && {prios: X0.bills.map(r => r.prio), from: X0.bills.map(r => r.from), enough: X0.enough, gap: X0.gap, sum: X0.bills.reduce((a, r) => a + r.amt, 0), can}; }""")
        check('Every bill covered: when a top-up would leave less than the shop needs, it suggests pausing Bills Pocket bills, the least important first, never home, essentials or debts', Pz is None or (Pz['can'] == 0 and not Pz['prios']) or (Pz['prios'] and all(p >= 4 for p in Pz['prios']) and Pz['prios'] == sorted(Pz['prios'], reverse=True) and all(f == 'Bills Pocket' for f in Pz['from'])), Pz)
        bid = ev("() => (S.bills.find(b => b.active !== false && b.freq === 'monthly' && /streaming/.test(b.cat || '')) || {}).id")
        if bid:
            act('billEdit', id=bid); ev("() => { S.f.bill.prio = '2'; }"); ev("async () => { await billSave(); }"); w(400)
            Pb = ev(f"() => ({{prio: (S.bills.find(b => b.id === {json.dumps(bid)}) || {{}}).prio, log: (S.changelog.filter(x => x.kind === 'bill').sort((a, b) => a.at.localeCompare(b.at)).pop() || {{}}).text}})")
            act('billEdit', id=bid); ev("() => { S.f.bill.prio = ''; }"); ev("async () => { await billSave(); }"); w(400)
            check('Every bill covered: a bill’s priority is chosen in its form and History says it', Pb['prio'] == 2 and 'priority 2 Essentials' in (Pb['log'] or '') and ev(f"() => !(S.bills.find(b => b.id === {json.dumps(bid)}) || {{}}).prio"), Pb)
        ev("() => { S.tab = 'plan'; S.sub.plan = 'wayout'; render(); }"); v3 = view()
        check('Every bill covered: the way out shows the bills with the day each one’s money has to be complete', 'Every bill covered' in v3 and 'by ' in v3, v3[:300])
        act('woStop'); Lx =ev("() => S.changelog.filter(x => x.wo && x.step === 'stop').pop() || {}")
        check('Way out: stopping it is a way back: the card goes back to the agreed payment, and Rory is told', ev("() => !S.plan.wayOut && flow().tC === num(st().cardWeekly)") and Lx.get('tell') == 'decided', Lx)
        ev("() => { S.spending = S.spending.filter(x => !/^kitwo/.test(x.id)); }")
    step('way out', f_wayout)

    # ---- 13b. the old debts in Brazil (29 Dec 2026): in second place, whatever happens. Played on the invented household, on a payday after the card is at €0 ----
    def f_brazil():
        import subprocess, tempfile
        T = tempfile.mkdtemp(); subprocess.run([sys.executable, os.path.join(A.kit, 'household.py'), T, '--now', '2027-08-06T15:00'], check=True, capture_output=True)
        D = {os.path.basename(d): {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob(d + '/*.json')} for d in glob.glob(T + '/*')}
        def play(change=None):   # card at €0, the fund past its starter, every step of the way out done, one money check
            s = json.loads(json.dumps(D)); k = max(s['checks'], key=lambda x: s['checks'][x]['at']); s['checks'] = {k: {**s['checks'][k], 'card': 0, 'cardApp': 0, 'ef': 1300}}
            s['cardlog'] = {'b' + k: {'type': 'balance', 'date': s['checks'][k]['date'], 'at': s['checks'][k]['at'], 'amount': 0, 'note': ''}}
            s['spending'] = {i: x for i, x in s['spending'].items() if x['paidFrom'] != 'card' and x['kind'] != 'impulse'}; s['bills'] = {i: x for i, x in s['bills'].items() if x.get('account') != 'card'}
            W = {'ref': 'k', 'start': '2027-07-19', 'steps': 1, 'cardTo': s['config']['settings']['cardWeekly'], 'title': 'k'}; s['config']['plan'].update(wayAsk={**W, 'asked': '2027-07-01T10:00:00Z'}, wayOut={**W, 'agreedOn': '2027-07-18', 'at': '2027-07-18T10:00:00Z'})
            for i in ('bra', 'brb'): s['brazil'][i]['checks'] = {c: '2027-07-20' for c in ('mine', 'court', 'owner', 'whole')}
            if change: change(s)
            make(TEST, s); pg.clock.set_fixed_time('2027-08-06T15:00:00'); pg.goto('file://' + TEST); w(1000); ev(OPEN)
        G = "() => { const R = route(); return {live: weekLeft(), limit: woNow().w.limit, kept: brKept(), acc: accNow(), pots: st().transferBills, steps: R ? Object.fromEntries(R.steps.map(s => [s.id, [s.amt, s.done]])) : {}, wait: brTurn() && brTurn().wait}; }"
        def tap(n=12):
            for _ in range(n):
                i = ev("() => { const R = route(); return R && R.next && !R.next.go ? R.next.id : ''; }")
                if not i: break
                act('routeDone', id=i); w(800)
        try:
            play(); a = ev(G); order = ev("() => route().steps.map(s => s.id)")
            check('Brazil: after the last step of the way out, the payday route goes on', a['steps'] and order[-1] == 'br' and order.index('ef') < order.index('br'), order)
            check('Brazil: the card’s old money is split between the fund and Brazil, never more', round(a['steps']['br'][0] + a['steps']['ef'][0], 2) == round(80 + 30, 2) and 0 < a['steps']['br'][0] < 80, a['steps'])
            none = lambda s: s['brazil'].clear(); play(none); z = ev(G)
            check('Brazil: the money to live on is the same with and without these debts', z['live'] == a['live'] and z['limit'] == a['limit'] and 'br' not in z['steps'], [z['live'], a['live']])
            play(); tap(); b = ev(G)
            check('Brazil: setting it aside leaves it in the Joint, and it isn’t free', b['kept'] == a['steps']['br'][0] and b['live'] == a['live'] and 'brpay' in b['steps'], b)
            ev("() => { S.tab = 'plan'; S.sub.plan = 'brazil'; S.f.br_bra = {eur: '3.10', fee: '1', brl: '12'}; render(); }"); act('brPay', id='bra'); w(600); c = ev(G)
            check('Brazil: paying one leaves the Joint, comes out of what was set aside, touches no pot and not the money to live on', round(b['acc']['joint'] - c['acc']['joint'], 2) == 3.1 and round(b['kept'] - c['kept'], 2) == 3.1 and all(b['acc'][k] == c['acc'][k] for k in ('bills', 'vaults', 'ef', 'card')) and c['live'] == a['live'], [b['acc'], c['acc']])
            check('Brazil: the next one waits', c['wait'] and 'brpay' not in c['steps'] and ev("() => wiseUnlinked().length === 0 || !wiseUnlinked().some(x => x.debt)"), c['wait'])
            act('brPay', id='brb'); check('Brazil: a second one can’t be paid the same week', ev("() => S.wise.filter(x => x.debt).length") == 1)
            i = ev("() => S.wise.find(x => x.debt).id"); act('wiseDel', id=i); w(600); d = ev(G)
            check('Brazil: deleting the transfer takes it all back', d['acc'] == b['acc'] and d['kept'] == b['kept'] and ev("() => !S.brazil.find(x => x.id === 'bra').paid"), d)
            act('brBack'); w(400); check('Brazil: home can take the money back', ev("() => brKept()") == 0)
            for nm, ch in {'the card owes': lambda s: [x.update(amount=300) for x in s['cardlog'].values()] + [x.update(card=300, cardApp=300) for x in s['checks'].values()], 'the starter fund isn’t full': lambda s: [x.update(ef=900) for x in s['checks'].values()], 'a bill is short': lambda s: [x.update(bills=0) for x in s['checks'].values()],
                           'Rory hasn’t agreed': lambda s: s['config']['brazil'].pop('agreed'), 'a want went on the card': lambda s: s['spending'].update(kitw={'date': '2027-08-01', 'at': '2027-08-01T10:00:00.000Z', 'what': 'K', 'amount': 5, 'cat': 'Other', 'who': 'both', 'kind': 'planned', 'paidFrom': 'card', 'told': 'before', 'note': ''})}.items():
                play(ch); x = ev(G); check(f'Brazil waits by itself when {nm}', 'br' not in x['steps'] and x['wait'] == 'Home comes first', x)
            play(lambda s: s['brazil']['bra'].update(inCourt=True)); check('Brazil: one in court is never next', ev("() => brTurn().d.id") == 'brb')
            play(); ev("() => { S.canWrite = false; render(); }"); v = rview(); check('Brazil: Rory’s report says it all, the big one apart too, and gives him no button', 'Old debts in Brazil' in v and 'The big one' in v and not ev("() => document.querySelector('#view [data-act^=br]')"))
        finally:
            make(TEST, seed); load(NOW)
    step('brazil', f_brazil)

    # ---- 9e. when a bill is charged (14 Nov 2026, asked by Thiago): App Store and card charges go on their day, direct debits only on working days, some by hand; the app learns it from Pay ----
    def f_charge():
        load(NOW)
        if not ev("() => typeof billLeaves === 'function'"): notes['charge'] = 'no charge days in this version'; return
        R = ev("""() => { const sat = d => { let x = addDays(d, 0); while (x.getDay() !== 6) x = addDays(x, -1); return x; }, s1 = sat(addDays(today(), -1)), mon = nextWorkingDay(s1);
            const mk = (charge, manual) => ({name: 'Kit charge', amount: 10, freq: 'ndays', everyDays: 28, anchor: iso(s1), account: 'bills', kind: 'debit', active: true, ...(charge ? {charge} : {}), ...(manual ? {manual: true} : {})});
            const days = b => billDays(b, s1, addDays(s1, 4)).map(o => iso(o.d));
            return {sat: iso(s1), mon: iso(mon), work: days(mk('work')), any: days(mk('any')), none: days(mk('')), hand: days(mk('work', true)),
              xmas: iso(billLeaves(mk('work'), new Date(2026, 11, 25))), stephen: iso(billLeaves(mk('work'), new Date(2026, 11, 26))), weekday: iso(billLeaves(mk('work'), new Date(2026, 11, 23)))}; }""")
        check('When it’s charged: a working-days bill due on a weekend leaves the next working day (Christmas and St Stephen’s Day: Tue 29 Dec); an any-day bill, one not known yet and one paid by hand stay on their day', R['work'] == [R['mon']] and R['any'] == [R['sat']] and R['none'] == [R['sat']] and R['hand'] == [R['sat']] and R['xmas'] == R['stephen'] == '2026-12-29' and R['weekday'] == '2026-12-23', R)
        # a real bill in the store: Pay, the Bills Pocket and the one-tap buttons, then the app learns it
        ev(f"""async () => {{ await S.db.doc('bills/kitcharge').set({{name: 'Kit charge', amount: 10, freq: 'ndays', everyDays: 28, anchor: '{R['sat']}', account: 'bills', kind: 'debit', active: true, charge: 'work', cat: 'Other', history: [], createdAt: new Date().toISOString()}}); }}"""); w(600)
        P = ev(f"""() => {{ const it = payNow().find(x => x.b && x.b.id === 'kitcharge' && iso(x.d) === '{R['sat']}'); const out = accOut('bills', pd('{R['sat']}'), addDays(pd('{R['sat']}'), 4)).filter(o => o.id === 'kitcharge').map(o => iso(o.d));
            S.tab = 'pay'; render(); const btns = [...document.querySelectorAll('#view button[data-act=ppQuick]')].filter(x => x.dataset.k.includes('kitcharge')).map(x => x.textContent);
            const wk = billsInRange(pd('{R['sat']}'), addDays(pd('{R['sat']}'), 4)).filter(i => i.b && i.b.id === 'kitcharge').map(i => [iso(i.d), itemAmt(i)]);
            return {{on: it ? iso(it.on) : null, out, btns, wk}}; }}""")
        pf = [x for x in ev(PROBE) if 'Kit charge' in x or 'Left' in x]
        mon_in = 0 <= (NOW.date() - datetime.date.fromisoformat(R['mon'])).days <= 2   # a direct debit shows in Pay from its day for 3 days
        check('When it’s charged: Pay, the Bills Pocket and “going out” expect it on the next working day, and Pay asks the day it left with one tap (fits the phone)', P['on'] == (R['mon'] if mon_in else None) and P['out'] == [R['mon']] and P['wk'] == [[R['mon'], 10]] and (not mon_in or (len(P['btns']) >= 2 and any('Left' in b for b in P['btns']))) and not pf, [P, pf[:3]])
        # two weekend payments in a row that left on their day teach the bill: it becomes an any-day bill, with one History line
        L = ev(f"""async () => {{ const s1 = pd('{R['sat']}'), s0 = addDays(s1, -28), drawn = () => new Promise(r => setTimeout(r, 400));   // what was saved reaches the page a moment later
            await ppSave('b:kitcharge:' + iso(s0), true, iso(s0)); await drawn(); const b1 = S.bills.find(x => x.id === 'kitcharge'), c1 = b1.charge;
            await ppSave('b:kitcharge:' + iso(s1), true, iso(s1)); await drawn(); const b2 = S.bills.find(x => x.id === 'kitcharge');
            return {{c1, c2: b2.charge, left: (b2.history || []).map(h => [h.due, h.date, h.left]), log: S.changelog.filter(x => /Kit charge: learned/.test(x.text || '')).map(x => [x.text, x.tell]),
              next: billDays(b2, addDays(s1, 28), addDays(s1, 32)).map(o => iso(o.d)), want: iso(addDays(s1, 28))}}; }}"""); w(400)
        check('When it’s charged: two weekend payments in a row that left on their day make it an any-day bill (one History line, nobody told), and the next one is expected on its day', L['c1'] == 'work' and L['c2'] == 'any' and all(h[2] == 'due' for h in L['left']) and len(L['log']) == 1 and not L['log'][0][1] and L['next'] == [L['want']], L)
        # the bill form: "When it's charged", with "I pay it by hand" as one of its choices
        ev("() => { S.tab = 'money'; S.sub.money = 'bills'; render(); }"); act('billEdit', id='kitcharge'); w(300)
        F = ev("() => { const x = document.getElementById('f_bill_charge'); return x ? {opts: [...x.options].map(o => o.value), v: x.value, manualBox: !!document.getElementById('f_bill_manual')} : null; }")
        pf = ev(PROBE)
        check('When it’s charged: the bill form has the choice (any day, working days only, by hand, not sure yet), the old “paid by hand” box is gone, and it fits the phone', F and F['opts'] == ['', 'any', 'work', 'hand'] and F['v'] == 'any' and not F['manualBox'] and not pf, [F, pf[:3]])
        ev("() => { S.f.bill.charge = 'hand'; }"); act('billSave'); w(500)
        H = ev("() => { const b = S.bills.find(x => x.id === 'kitcharge'); return {manual: !!b.manual, charge: b.charge || null, auto: autoBill(b)}; }")
        check('When it’s charged: “I pay it by hand” makes it a bill paid by hand (Pay waits for it until it’s logged)', H['manual'] and not H['auto'] and not H['charge'], H)
        ev("async () => { await S.db.doc('bills/kitcharge').delete(); }"); w(300)
    step('charge days', f_charge)

    # ---- 9c. the AIB card as the bank has it: real interest from the statement, and what's still pending ----
    def f_card():
        load(NOW)
        if not ev("() => typeof cardIntSave === 'function'"): notes['card'] = 'no real card interest in this version'; return
        if not ev("() => !!cardState() && cardStmtsPast().length > 0"): notes['card'] = 'no card balance or statement out yet'; return
        T = lambda: ev("() => todoList().map(x => x.txt)")
        ev("() => { S.tab = 'money'; S.sub.money = 'debts'; render(); }"); v = view(); pf = ev(PROBE)
        check('Card: Money → Debts has “Interest from the statement” and the balance with what’s still pending, and fits the phone', 'Interest from the statement' in v and 'Balance in the app' in v and not pf, pf[:4])
        stI = ev("() => iso(cardStmtsPast()[0].S)")
        for e in ev(f"() => S.cardlog.filter(e => e.type === 'interest' && e.stmt === '{stI}').map(e => e.id)"): ev(f"async () => {{ await S.db.doc('cardlog/{e}').delete(); }}"); w(200)
        rows = lambda: ev(f"() => {{ const r = flowRows(addDays(pd('{stI}'), -1), addDays(pd('{stI}'), 3), cardState().bal); return r.filter(x => /Card interest/.test(x.name)).map(x => [x.name, Math.round(x.amt * 100) / 100]); }}")
        r0 = rows(); bal0 = num("cardState().bal")
        todo0 = any('type the interest it charged' in t for t in T()) if ev(f"() => dayDiff(pd('{stI}'), today()) <= 20") else True
        check('Card interest: until it’s typed, the To do list asks for it and the money uses an estimate', todo0 and len(r0) == 1 and 'estimate' in r0[0][0], [r0, T()[:6]])
        ev(f"() => {{ S.f.ci = {{stmt: '{stI}', amount: '19.52'}}; }}"); act('cardInt'); w(500)
        r1 = rows(); e1 = ev(f"() => cardIntFor('{stI}')")
        ok_bal = abs(num("cardState().bal") - bal0) < .01 if ev(f"() => cardState().last.date > iso(addDays(pd('{stI}'), 1)) || (cardState().last.date === iso(addDays(pd('{stI}'), 1)))") else abs(num("cardState().bal") - bal0 - 19.52) < .01
        check('Card interest: the real amount replaces the estimate (once, the day after the statement), the To do goes, History says so', bool(e1) and r1 == [[f"Card interest on the {ev(f'() => dshort(pd(\'{stI}\'))')} statement", -19.52]] and not any('type the interest it charged' in t for t in T()) and ev("() => S.changelog.some(c => c.kind === 'card' && /interest on the/.test(c.text))") and ok_bal, [r1, e1])
        rate = num("cardRateY()"); apr = num("num(st().cardApr) / 100")
        check('Card interest: the next estimates use the rate the statement really charged (never above 1.5 × the APR)', rate > 0 and rate <= apr * 1.5 + 1e-9 and ev("() => cardRateFromStmt()"), [rate, apr])
        if ev("() => typeof cardIntPanel === 'function'"):
            ev("() => { S.tab = 'money'; S.sub.money = 'debts'; render(); }"); v = view(); pf = ev(PROBE)
            L = ev("() => cardIntMonths().map(x => ({v: x.v == null ? null : Math.round(x.v * 100) / 100, real: !!x.real, est: !!x.est}))")
            check('Card interest chart: Money → Debts shows the interest month by month (the real one from the statement, the next one estimated), and fits the phone', 'Card interest, month by month' in v and any(x['real'] and x['v'] == 19.52 for x in L) and (sum(1 for x in L if x['est']) <= 1) and 'Average a month' in v and not pf, [L, pf[:3]])
        # typed again for the same statement: replaced, not doubled
        ev(f"() => {{ S.f.ci = {{stmt: '{stI}', amount: '19.50'}}; }}"); act('cardInt'); w(400)
        check('Card interest: typed again for the same statement, it replaces the first (never counted twice)', ev(f"() => S.cardlog.filter(e => e.type === 'interest' && e.stmt === '{stI}').length") == 1 and num(f"cardIntFor('{stI}').amount") == 19.5)
        ev(f"() => {{ S.f.ci = {{stmt: '{stI}', amount: '19.50', bal: '2000', min: '100'}}; }}"); act('cardInt'); w(400)
        M = ev(f"() => {{ const c = cardCycles().list.find(x => iso(x.S) === '{stI}'), M = cardMinFor(c); return {{bal: cardIntFor('{stI}').bal, min: M.min, ten: M.ten, due: M.due}}; }}")
        ev(f"() => {{ S.f.ci = {{stmt: '{stI}', amount: '19.50', bal: '2000', min: '250'}}; }}"); act('cardInt'); w(400)
        M2 = ev(f"() => {{ const c = cardCycles().list.find(x => iso(x.S) === '{stI}'); return cardMinFor(c).due; }}")
        check('Card: a statement’s New balance is saved with its interest, and we pay 10% of it, or its minimum when that is more (2,000 with a 100 minimum: 200; with a 250 minimum: 250)', M['bal'] == 2000 and M['min'] == 100 and M['ten'] == 200 and M['due'] == 200 and M2 == 250, [M, M2])
        # self-check: two for the same statement
        ev(f"async () => {{ await S.db.collection('cardlog').add({{type: 'interest', stmt: '{stI}', date: iso(addDays(pd('{stI}'), 1)), amount: 1, at: '{stI}T00:00:00.000Z'}}); }}"); w(300)
        check('Card interest: the self-check flags interest logged twice for one statement', ev("() => { return selfCheck().items.some(x => /logged twice/.test(x.t)); }"))
        for e in ev(f"() => S.cardlog.filter(e => e.type === 'interest' && e.stmt === '{stI}' && num(e.amount) === 1).map(e => e.id)"): ev(f"async () => {{ await S.db.doc('cardlog/{e}').delete(); }}"); w(200)
        # a later statement, after the last balance: the interest goes onto the card
        nx = ev("() => { const cc = cardCycles(); const c = cc.list.find(x => x.S > today()); return c ? iso(c.S) : null; }")
        if nx:
            at(datetime.datetime.fromisoformat(nx) + datetime.timedelta(days=2, hours=10))
            b0 = num("cardState().bal")
            ev(f"() => {{ S.f.ci = {{stmt: '{nx}', amount: '20.00'}}; }}"); act('cardInt'); w(400)
            check('Card interest: a statement after the last card balance adds its interest to what the card owes', abs(num("cardState().bal") - b0 - 20) < .01, [b0, num("cardState().bal")])
            idn = ev(f"() => cardIntFor('{nx}').id"); act('cardDel', id=idn); w(400)
            check('Card interest: deleting it takes it back (the balance and the estimate as before)', abs(num("cardState().bal") - b0) < .01 and not ev(f"() => !!cardIntFor('{nx}')"))
            at(NOW)
        # the money check: the app's number plus what's still pending = what we really owe
        load(NOW)
        it = ev("() => { S.f.chk = {date: iso(today()), joint: '', bills: '', vaults: '', ef: '', aib: '', card: '', note: '', kwh: ''}; const I = cardPendItems('chk'); return I.buys.slice(0, 2).map(x => ({id: x.id, a: x.a})); }")
        if not it: notes['cardPend'] = 'no card purchases in the last 7 days'; return
        owe = num("cardState().bal"); pend = round(sum(x['a'] for x in it), 2); app = round(owe - pend, 2)
        ev(f"() => {{ S.f.chk.card = '{app}'; S.tab = 'week'; render(); }}"); v0 = view()
        ev("() => { " + ''.join(f"S.f.chk['p_{x['id']}'] = true; " for x in it) + "render(); }"); v1 = view(); pf = ev(PROBE)
        check('Card check: the money check takes the app’s number, lists the card purchases to tick as Pending, says when it’s the same as the system, and fits the phone', 'Still pending in the AIB app?' in v1 and 'same as the system' in v1.lower() and 'less than the system expects' in v0 and not pf, pf[:4])
        c = ev("() => { const c0 = sortedChecks().filter(c => ['joint','bills','vaults','ef','aib'].every(k => has(c[k]))).pop(); return c0 ? {joint: num(c0.joint), bills: num(c0.bills), vaults: num(c0.vaults), ef: num(c0.ef), aib: num(c0.aib)} : null; }")
        if c: ev("() => { " + ''.join(f"S.f.chk.{k} = '{c[k]}'; " for k in c) + "}")
        act('chkSave'); w(500)
        last = ev("() => { const x = sortedChecks().pop(); return {card: num(x.card), app: num(x.cardApp), pend: num(x.cardPend)}; }")
        check('Card check: the check saves what we really owe (app + pending), keeps the app’s number, and the card balance follows', abs(last['card'] - owe) < .01 and abs(last['app'] - app) < .01 and abs(last['pend'] - pend) < .01 and abs(num("cardState().bal") - owe) < .01, [last, owe, app, pend])
        # Debts → Log the balance works the same way
        ev(f"() => {{ S.f.bal = {{date: iso(today()), amount: '{app}', p_{it[0]['id']}: true}}; S.tab = 'money'; S.sub.money = 'debts'; render(); }}"); pf = ev(PROBE)
        act('cardBal'); w(400)
        lb = num("sortedCardlog().filter(e => e.type === 'balance').pop().amount")
        check('Card check: Debts → Log the balance adds the ticked pending purchases too, and fits the phone', abs(lb - round(app + it[0]['a'], 2)) < .01 and not pf, [lb, pf[:3]])
    step('card interest and pending', f_card)

    # ---- 10. the week ahead and a month ahead ----
    # ---- 9d. the clean-up of 8 Nov 2026: one check for each fix, so none comes back ----
    def f_cleanup():
        load(NOW)
        if not ev("() => typeof cmpSaved === 'function' && typeof sinceCheck === 'function'"): notes['cleanup'] = 'before the clean-up'; return
        y = ev("""() => { const c = cmpSaved({name: 'Kit Yard', kind: 'sub', users: 2, account: 'bills', start: iso(addDays(today(), 10)), replaces: [], leaveFee: 0, use: {music: {lvl: 'need', min: null}}, plans: [
            {id: 'm', name: 'Monthly', price: 5, per: 'month', covers: 5, feats: ['Music']}, {id: 'y', name: 'Yearly', price: 48, per: 'year', covers: 5, feats: ['Music']}]});
          const E = cmpEval(c), g = id => E.rows.find(r => r.p.id === id); return {y: g('y').st, m: g('m').why.map(w => w.t)}; }""")
        check('Compare: a yearly plan that is red on its own (the Vault can’t save it in time) isn’t the yardstick for the others', y['y'] == 'bad' and not any('more than Yearly' in t for t in y['m']), y)
        g = ev("""() => { const c = cmpSaved({name: 'Kit Store', kind: 'sub', users: 2, account: 'bills', start: iso(addDays(today(), 10)), replaces: [], leaveFee: 0, use: {music: {lvl: 'need', min: null}, storage: {lvl: 'need', min: 200}}, plans: [
            {id: 's', name: 'Small', price: 5, per: 'month', covers: 5, feats: ['Music', '50GB']}, {id: 'b', name: 'Big', price: 6, per: 'month', covers: 5, feats: ['Music', '2TB']}]});
          const E = cmpEval(c), g = id => E.rows.find(r => r.p.id === id); return {svc: cmpServices(c).map(x => x.key), small: g('s').missNeed, big: g('b').missNeed}; }""")
        check('Compare: a storage size with no name ("2TB") is one Storage service, and a bigger size covers a smaller need', g['svc'] == ['music', 'storage'] and g['small'] and not g['big'], g)
        j = ev("""() => { const out = []; for (const b of activeBills().filter(x => x.account === 'joint' && x.vault)){ const d = occurrences(b, today(), addDays(today(), 400))[0]; if (!d) continue; const ws = weekStartOf(d), we = addDays(ws, 6);
            out.push({b: b.name, inOut: accOut('joint', ws, we).some(x => x.name === b.name)}); } return out; }""")
        if j: check('Joint account: a Joint bill kept in the Vault is paid by the Vault, not taken from the Joint’s week', all(not x['inOut'] for x in j), j)
        else: notes['cleanupJointVault'] = 'no Joint bill kept in the Vault'
        e = ev("""async () => { const t = today(); let d = null; for (let k = 1; k <= 31 && !d; k++){ const x = addDays(t, k); if (accOut('bills', x, x).length) d = x; } if (!d) return null;
            const c = sortedChecks().filter(x => has(x.bills)).pop();
            await S.db.collection('checks').add({...c, id: undefined, vaultPrev: undefined, date: iso(d), at: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 8).toISOString(), bills: 500});
            return {d: iso(d), due: accOut('bills', d, addDays(d, 1)).reduce((s2, x) => s2 + x.amt, 0)}; }""")
        if e:
            w(300); at(datetime.datetime.fromisoformat(e['d']) + datetime.timedelta(days=1, hours=12))
            v = num('pocketStart().v')
            check('Bills Pocket: a money check before noon on a bill day comes before that day’s bills (they leave once, the day after too)', abs(v - round(500 - e['due'], 2)) < .01, {'v': v, 'expected': round(500 - e['due'], 2), 'day': e['d']})
        load(NOW)
        v0 = num('pocketStart().v')
        ev("""async () => { const y = iso(addDays(today(), -1)); await S.db.collection('spending').add({what: 'Kit late Bills Pocket buy', amount: 9.99, date: y, at: new Date().toISOString(), paidFrom: 'bills', cat: 'Other', kind: 'need', who: 'both', told: 'before'}); }"""); w(300)
        c5 = ev("() => { const c = sortedChecks().filter(x => has(x.bills)).pop(); return {check: c.date, after: c.date >= iso(addDays(today(), -1))}; }")
        v1 = num('pocketStart().v')
        if c5['after']: check('Bills Pocket: a purchase from before the last money check, logged later, isn’t counted again', abs(v1 - v0) < .01, {'before': v0, 'after': v1, **c5})
        else: check('Bills Pocket: a purchase after the last money check, logged later, comes off once', abs((v0 - v1) - 9.99) < .01, {'before': v0, 'after': v1, **c5})
        load(NOW)
        sc = ev("() => screenCheck()")
        check('"Check every screen now" draws the iPhone Today, the overviews, the four sheets and both pages of Rory’s report', ev("() => VIEWS.today === vTodayIOS") and sc['n'] == len(TABS) - 1 + 4 + 2 and not sc['bad'], sc)
        vs = ev("""() => Object.entries(S.weeks).filter(([k, w]) => (w.transfers || {}).vaults && w.vaultSplit && !((w.amounts || {}).vaults || {}).a).map(([k, w]) => ({k, split: Object.values(w.vaultSplit).reduce((t, y) => t + num(y), 0), row: (weekMoves(pd(k)).find(x => /Vault/.test(x.n) && !x.extra) || {}).real}))""")
        if vs: check('Rory’s report: a ticked Vault transfer shows what was really sent that week (its Vault split), not today’s plan', all(x['row'] is not None and abs(x['row'] - x['split']) < .01 for x in vs), vs[:4])
        ows = ev("""() => { const ws = weekStartOf(today()), D = reportData(ws), o = potOwed('bills').owe, used = pocketBuys().some(x => inWeek(x.date, ws)) || movesIn(ws, addDays(ws, 6)).some(m => mvBreak(m) === 1); return {o, used, hu: headsUp(ws, D, true).map(x => x.t).filter(t => /Bills Pocket used/.test(t))}; }""")
        if ows['used'] and ows['o'] > .005: check('Rory’s report: when the Bills Pocket was used and money is still owed, the heads-up says how much is still to put back', any('still to put back' in t for t in ows['hu']), ows)
        else: notes['cleanupOwed'] = 'nothing owed to the Bills Pocket this week'
    step('cleanup', f_cleanup)

    # ---- 9e. where we are: Ready follows the country; the money and Rory's report stay home ----
    def f_where():
        load(NOW)
        if not ev("() => typeof placeNow === 'function'"): notes['where'] = 'no "where we are" in this version'; return
        ev("""async () => { const c = S.prepCfg || {}; await S.db.doc('config/prep').update({where: {country: 'IE', place: 'Wexford', since: iso(today()), by: 'chat'}, alerts: (c.alerts || []).concat([
            {id: 'kw1', date: iso(today()), level: 'act', t: 'Kit home warning', url: 'https://www.met.ie/warnings', what: 'test'},
            {id: 'kw2', date: iso(today()), level: 'act', t: 'Kit UK warning', url: 'https://www.gov.uk/guidance/kit', what: 'test', country: 'GB'},
            {id: 'kw3', date: iso(today()), level: 'act', t: 'Kit UK news act', url: 'https://www.bbc.co.uk/news/kit', what: 'test', country: 'GB'},
            {id: 'kw4', date: iso(today()), level: 'info', t: 'Kit unknown country', url: 'https://www.gov.ie/kit', what: 'test', country: 'XX'}])}); }"""); w(400)
        ev("() => { S.tab = 'plan'; S.sub.plan = 'ready'; render(); }"); v = view(); fit = ev(PROBE)
        check('Ready: "Where we are" shows the country, its emergency numbers and the choice of country, and fits the phone screen', 'Where we are' in v and 'Ireland, Wexford' in v and '112 or 999' in v and ev("() => document.querySelectorAll('select[data-act=prepWhere] option').length") == ev("() => Object.keys(PLACES).length") and not fit, fit[:6])
        pl = ev("""() => { const doms = {}, bad = []; for (const [k, p] of Object.entries(PLACES)){ if (!/^[A-Z]{2}$/.test(k) || !REGIONS.includes(p.r) || !p.name || !p.emergency || !p.sources || !(p.official || []).length) bad.push(k); for (const d of p.official || []){ if (doms[d] && doms[d] !== k) bad.push(`${k}: ${d} also ${doms[d]}`); doms[d] = k; } }
            return {n: Object.keys(PLACES).length, regions: REGIONS.filter(r => Object.values(PLACES).some(p => p.r === r)).length, groups: document.querySelectorAll('select[data-act=prepWhere] optgroup').length, bad}; }""")
        check('Where we are: every country on the list has its region, emergency numbers and its own official sources, grouped by region in one list', pl['n'] >= 50 and pl['regions'] == 7 and pl['groups'] == 7 and not pl['bad'], pl)
        home = ev("() => ({mine: prepAlerts().map(a => a.t), todo: todoList().filter(x => /Official warning/.test(x.txt)).map(x => x.txt)})")
        check('Ready at home: the warnings for another country stay hidden', 'Kit home warning' in home['mine'] and not any('Kit UK' in t for t in home['mine']) and not any('UK' in t for t in home['todo']), home)
        m0 = ev("() => [flow().free, pocketStart().v, jointShow(weekStartOf(today())).v]")
        pick('prepWhere', 'GB'); w(400)
        ev("() => { S.tab = 'plan'; S.sub.plan = 'ready'; render(); }"); v = view(); fit = ev(PROBE)
        away = ev(r"""() => ({w: (S.prepCfg || {}).where, log: S.changelog.some(x => x.kind === 'ready' && /Where we are: the UK \(set by hand/.test(x.text || '')), mine: prepAlerts().map(a => a.t), todo: todoList().filter(x => /Official warning/.test(x.txt)).map(x => x.txt),
            rory: prepAlerts('home').map(a => a.t), heads: headsUp(weekStartOf(today()), reportData(weekStartOf(today())), true).map(x => x.t), m: [flow().free, pocketStart().v, jointShow(weekStartOf(today())).v]})""")
        check('Ready away (the UK, set by hand): its official warning shows and goes on the To do list, a news "act" stays hidden, home warnings stay, and History says so', away['w'] and away['w']['country'] == 'GB' and away['w']['by'] == 'hand' and away['log'] and 'Kit UK warning' in away['mine'] and 'Kit home warning' in away['mine'] and 'Kit UK news act' not in away['mine'] and any('in the UK' in t for t in away['todo']) and 'The UK' in v and '999 or 112' in v and not fit, {k: away[k] for k in ['w', 'mine', 'todo']})
        check('Away from home: Rory’s report keeps the home warnings only, and no money number changes', 'Kit UK warning' not in away['rory'] and 'Kit home warning' in away['rory'] and not any('Kit UK' in t for t in away['heads']) and all(abs(a - b) < .005 for a, b in zip(m0, away['m'])), {'rory': away['rory'], 'm0': m0, 'm': away['m']})
        ev("() => { S.canWrite = false; render(); }"); rv = rview(); ev("() => { S.canWrite = true; render(); }")
        check('Away from home: Rory’s view has no country switch and no warning from the other country', 'Kit UK' not in rv and 'Where we are' not in rv)
        ev("""async () => { const c = S.prepCfg || {}; await S.db.doc('config/prep').update({alerts: (c.alerts || []).concat([{id: 'kw5', date: iso(today()), level: 'act', t: 'Kit Japan warning', url: 'https://www.jma.go.jp/kit', what: 'test', country: 'JP'}])}); }"""); w(300)
        ev("() => { S.tab = 'plan'; S.sub.plan = 'ready'; render(); }"); pick('prepWhere', 'JP'); w(400)
        ev("() => { S.tab = 'plan'; S.sub.plan = 'ready'; render(); }"); v = view(); fit = ev(PROBE)
        jp = ev("() => ({c: placeNow().code, mine: prepAlerts().map(a => a.t), sel: document.querySelector('select[data-act=prepWhere]').value})")
        check('Where we are: a country far away (Japan) picked from the list shows its emergency numbers and its own official warning, the UK one goes, and it fits the phone screen', jp['c'] == 'JP' and jp['sel'] == 'JP' and 'Kit Japan warning' in jp['mine'] and not any('Kit UK' in t for t in jp['mine']) and '110 police, 119 fire and ambulance' in v and not fit, {'jp': jp, 'fit': fit[:4]})
        pick('prepWhere', 'IE'); w(400)
        back = ev("() => ({c: placeNow().code, mine: prepAlerts().map(a => a.t)})")
        check('Back home: Ready shows Ireland again and the other countries’ warnings go', back['c'] == 'IE' and not any('Kit UK' in t or 'Kit Japan' in t for t in back['mine']), back)
        sc = ev("() => { return selfCheck().items.filter(x => x.area === 'Ready').map(x => x.t); }")
        check('self-check: a warning for a country that isn’t on the list is flagged (and hidden)', any('isn’t on the list' in t and 'XX' in t for t in sc) and 'Kit unknown country' not in back['mine'], sc[:4])
    step('where', f_where)

    def f_ahead():
        load(NOW)
        for label, dt in [('next payday', None), ('next Sunday evening', NOW + datetime.timedelta(days=(6 - NOW.weekday()) % 7, hours=20 - NOW.hour)), ('in 5 weeks', NOW + datetime.timedelta(days=35))]:
            if dt is None:
                pdy = ev("() => iso(cardPayday(weekStartOf(today())))"); dt = datetime.datetime.fromisoformat(pdy).replace(hour=18)
                if dt < NOW: dt = datetime.datetime.fromisoformat(ev("() => iso(cardPayday(addDays(weekStartOf(today()), 7)))")).replace(hour=18)
            at(dt); sweep(label)
    # ---- 12. the wishlist: a want over the limit waits for Rory's yes, from his own account ----
    def f_answers():
        load(NOW)
        th = ev("() => num(st().ruleThreshold) || 20")
        def wish(what, price, kind='want'):
            ev(f"() => {{ S.f.wish = {{what: {json.dumps(what)}, price: '{price}', who: 'both', kind: '{kind}', prio: '2', told: 'yes'}}; }}"); act('wishSave'); w(400)
            return ev(f"() => (S.wishlist.find(x => x.what === {json.dumps(what)}) || {{}}).id")
        vd = lambda i: ev(f"() => wishVerdict(S.wishlist.find(x => x.id === '{i}'))")
        big = wish('Kit headphones', th + 30); v0 = vd(big)
        check('Wishlist: a want over the limit waits for Rory’s yes, and the question is in History', v0['v'] == 'Waiting for Rory' and ev(f"() => S.changelog.some(x => x.step === 'ask' && x.wish === '{big}')"), v0)
        hu = ev("() => headsUp(weekStartOf(today()), reportData(weekStartOf(today())), true).map(x => x.t)")
        ev("() => { S.canWrite = false; S.canAnswer = true; render(); }"); rv = rview(); rf = ev(PROBE); ev("() => { S.canWrite = true; S.canAnswer = false; render(); }")
        check('Wishlist: Rory sees it at the top of his report, with Yes / No, in the heads-up, fitting the phone', 'Thiago is asking you' in rv and 'Kit headphones' in rv and 'Your answer, in your words' in rv and any('Kit headphones' in t for t in hu) and not rf, {'hu': hu[:3], 'fit': rf[:4]})
        small = wish('Kit socks', max(1, th - 5)); v1 = vd(small)
        check('Wishlist: a want under the limit works as before (Rory knows, no question)', v1['v'] != 'Waiting for Rory' and not ev(f"() => S.changelog.some(x => x.step === 'ask' && x.wish === '{small}')"), v1)
        ra = ev(f"async () => {{ const w = S.wishlist.find(x => x.id === '{big}'); try {{ await S.db.collection('answers').add({{kind: 'wish', ref: w.id, asked: w.asked, answer: 'yes', said: 'Thiago typing'}}); return 'saved'; }} catch (e) {{ return e.code; }} }}")
        check('Wishlist: Thiago can’t answer for Rory', ra == 'invalid_argument' and vd(big)['v'] == 'Waiting for Rory', ra)
        rory_answer('wish', big, 'yes', 'Go on, you deserve it'); v2 = vd(big)
        check('Wishlist: Rory’s yes, from his account, moves it on (the 48 hours and the money still decide), and History says so', v2['v'] not in ('Waiting for Rory', 'Rory said no') and ev(f"() => S.changelog.some(x => x.step === 'answer' && x.wish === '{big}' && /from his own account/.test(x.text) && /you deserve it/.test(x.text))"), v2)
        rd = ev("() => reportDetails(weekStartOf(today()), false, reportData(weekStartOf(today()))).replace(/<[^>]+>/g, ' ')")
        check('Wishlist: Rory’s Decisions card shows the question and his answer as he wrote it', 'Thiago asks: Kit headphones' in rd and 'you deserve it' in rd, rd[rd.find('Decisions'):][:300] if 'Decisions' in rd else '')
        no = wish('Kit speaker', th + 60); rory_answer('wish', no, 'no', 'Not this month'); v3 = vd(no)
        ev("() => { S.tab = 'plan'; S.sub.plan = 'plan'; render(); }"); btn0 = ev(f"() => !!document.querySelector('[data-act=wishAskAgain][data-id=\"{no}\"]')")
        check('Wishlist: Rory’s no, in his words, stops it, and it can’t be asked again for a week', v3['v'] == 'Rory said no' and 'Not this month' in v3['why'] and not btn0, v3)
        at(NOW + datetime.timedelta(days=8)); ev("() => { S.tab = 'plan'; S.sub.plan = 'plan'; render(); }")
        btn1 = ev(f"() => !!document.querySelector('[data-act=wishAskAgain][data-id=\"{no}\"]')"); act('wishAskAgain', id=no); w(400)
        check('Wishlist: a week later it can be asked again, and it waits for a new answer', btn1 and vd(no)['v'] == 'Waiting for Rory' and ev(f"() => S.changelog.filter(x => x.step === 'ask' && x.wish === '{no}').length") == 2)
        av = view(); af = ev(PROBE); at(NOW)
        check('Wishlist: Our plan (with the wishlist) draws clean and fits the phone', not any(s in av for s in BAD) and not af, af[:4])
    step('answers', f_answers)
    # ---- 13. notifications (step 2b): every History line says who is told; each of us chooses on our own phone ----
    def f_notify():
        load(NOW)
        last = lambda: ev("() => S.changelog.slice().sort((a, b) => (a.at || '').localeCompare(b.at || '')).pop() || {}")
        def buy(what, cat, frm, amt='9.80'):
            ev(f"() => {{ S.f.spend = {{date: '{NOW.date()}', what: {json.dumps(what)}, amount: '{amt}', cat: '{cat}', paidFrom: '{frm}', who: 'both', kind: 'need', told: 'before', note: ''}}; }}"); ev("async () => { await spendSave(); }"); w(300)
            return last(), ev(f"() => (S.spending.find(x => x.what === {json.dumps(what)}) || {{}}).id")
        L, sid = buy('Kit ntf shop', 'Groceries', 'joint')
        check('Tell: the shop from the Joint account waits for Rory’s evening summary, with its total', L.get('tell') == 'shop' and (L.get('cats') or {}).get('Groceries') == 9.8, L)
        L2, sid2 = buy('Kit ntf card shop', 'Drinks', 'card')
        check('Tell: the shop on the card is told right away (a card purchase)', L2.get('tell') == 'buys' and 'cats' not in L2, L2)
        L3, sid3 = buy('Kit ntf pocket', 'Home', 'bills', '4.00')
        check('Tell: a purchase from the Bills Pocket card is told as a pot used', L3.get('tell') == 'pots', L3)
        for i in (sid, sid2, sid3): act('spendDel', id=i); act('spendDel', id=i)
        check('Tell: deleting a purchase is told (nothing disappears silently)', last().get('tell') == 'edits' and last().get('text', '').startswith('Deleted'), last())
        ev(f"() => {{ S.f.mv = {{date: '{NOW.date()}', from: 'joint', to: 'ef', amount: '3', note: 'kit ntf move', kind: 'extra'}}; }}"); ev("async () => { await moveSave(); }"); w(300)
        Lm = last(); mid = ev("() => (S.moves.find(m => m.note === 'kit ntf move') || {}).id")
        check('Tell: an extra move between our accounts is a money move', Lm.get('tell') == 'moves' and 'kit ntf move' in Lm.get('text', ''), {'last': Lm, 'err': ev("() => S.err")})
        ev(f"() => {{ S.f.mv = {{date: '{NOW.date()}', from: 'bills', to: 'joint', amount: '2', note: 'kit ntf pot', kind: 'extra'}}; }}"); ev("async () => { await moveSave(); }"); w(300)
        Lp = last(); pid = ev("() => (S.moves.find(m => m.note === 'kit ntf pot') || {}).id")
        check('Tell: money taken from the Bills Pocket by hand is told as a pot used (rule 1)', Lp.get('tell') == 'pots' and 'rule 1' in Lp.get('text', ''), {'last': Lp, 'err': ev("() => S.err")})
        if pid: act('mvDel', id=pid); act('mvDel', id=pid)
        if mid: act('mvDel', id=mid); act('mvDel', id=mid)
        check('Tell: undoing it is told as undone', last().get('tell') == 'edits', last())
        ev("async () => { await logChangeAg('no', 'bill', 'Added Kit ntf bill'); }"); Lb = last()
        check('Tell: a bill decided without Rory is a decision, with the short line he reads', Lb.get('tell') == 'decided' and Lb.get('rory') == 'no' and Lb.get('short') == 'Added Kit ntf bill', Lb)
        act('wkSent'); w(300)
        check('Tell: the weekly report marked as sent tells Rory it’s ready', last().get('tell') == 'report', last())
        TELLS = {'buys', 'shop', 'moves', 'pots', 'asks', 'decided', 'edits', 'report', 'answers', 'wins'}
        bad = ev("() => S.changelog.filter(x => x.tell && !['buys', 'shop', 'moves', 'pots', 'asks', 'decided', 'edits', 'report', 'answers', 'wins'].includes(x.tell)).map(x => x.text.slice(0, 60))")
        quiet = ev("() => S.changelog.filter(x => x.tell && /^(Electricity reading|Money check|Backup downloaded|AIB card interest)/.test(x.text)).map(x => x.text.slice(0, 60))")
        check('Tell: every tell is one the database knows (an empty one tells nobody); readings, money checks, backups and statement interest tell nobody', not bad and not quiet, bad + quiet)
        # Thiago's phone, in Settings → Setup
        ev("() => { S.tab = 'settings'; S.sub.settings = 'setup'; render(); }"); v0 = view()
        check('Notifications: Thiago’s card in Settings → Setup, off on this phone, only Rory’s answers to choose', 'Notifications' in v0 and 'Off on this phone.' in v0 and 'Turn on for this phone' in v0 and 'Rory’s answers' in v0 and 'The shop, cigarettes' not in v0, v0[v0.find('Notifications'):][:300] if 'Notifications' in v0 else '')
        act('ntfOn'); w(600); v1 = view()
        dev = ev("() => Object.values(window.__pushDevices)")
        check('Notifications: “Turn on” asks the phone, subscribes and saves this phone as Thiago’s', ev("() => window.__push.asked") == 1 and 'On for this phone.' in v1 and len(dev) == 1 and dev[0]['label'] == 'Thiago’s phone', dev)
        act('ntfTest'); w(400)
        check('Notifications: “Send me a test” goes to his own phone', ev("() => window.__pushTests.slice(-1)[0]") == {'role': 'editor', 'n': 1}, ev("() => window.__pushTests"))
        act('seg', form='ntf', key='answers', val='evening'); act('seg', form='ntf', key='quiet', val='yes')
        ev("() => { S.f.ntf.qFrom = '22:00'; S.f.ntf.qTo = '22:00'; }"); act('ntfSave'); w(300)
        check('Notifications: quiet hours that start and end at the same time are refused, nothing saved', 'same time' in (ev("() => S.err") or '') and not ev("() => Object.keys(window.__pushPrefs).length"))
        ev("() => { S.f.ntf.qFrom = '22:30'; S.f.ntf.qTo = '07:30'; }"); act('ntfSave'); w(500)
        tp = ev("() => Object.values(window.__pushPrefs)[0] || {}")
        check('Notifications: Thiago’s choices are saved as his (Rory’s answers in the evening, quiet 22:30–07:30)', tp.get('answers') == 'evening' and tp.get('quiet') == {'from': '22:30', 'to': '07:30'} and 'Evening summary at' in view() and not ev("() => S.err"), tp)
        sf = ev(PROBE)
        check('Notifications: Thiago’s card fits the phone', not sf, sf[:6])
        act('ntfOff'); w(400)
        check('Notifications: “Turn off” removes this phone', not ev("() => Object.keys(window.__pushDevices).length") and 'Off on this phone.' in view())
        ev("() => { window.__push.permission = 'denied'; }"); ev("async () => { S.ntf.state = await S.ntf.api.state(); render(); }"); w(200)
        check('Notifications: blocked in the iPhone’s Settings, the card says where to turn them on', 'Settings → Notifications → Week by Week' in view() and 'Turn on for this phone' not in view())
        ev("() => { window.__push.permission = 'default'; window.__push.sub = null; }")
        # Rory's phone, at the bottom of his report
        ev("() => { window.__as = 'viewer'; S.canWrite = false; S.f.ntf = ntfForm(S.ntf.prefs); S.ntf.state = 'off'; render(); }"); rv = rview()
        kinds = ['Thiago is asking you', 'Decisions, and anything decided without you', 'Purchases and card charges', 'The shop, cigarettes and drinks', 'Bills Pocket, Vault or emergency fund used', 'Bills paid, transfers and money added', 'Anything changed, undone or deleted', 'The weekly report']
        rl = rv.lower()   # his report's design shows the labels in capitals
        check('Notifications: Rory’s card at the bottom of his report, with his eight kinds', 'notifications' in rl and all(k.lower() in rl for k in kinds) and 'rory’s answers' not in rl, {'missing': [k for k in kinds if k.lower() not in rl], 'tail': rv[-500:]})
        act('ntfOn'); w(600)
        dev = ev("() => Object.values(window.__pushDevices)")
        act('seg', form='ntf', key='moves', val='evening'); act('seg', form='ntf', key='quiet', val='no'); act('ntfSave'); w(500)
        P = ev("() => window.__pushPrefs")
        rp = P.get('00000000-0000-4000-8000-0000000000b2') or {}; tp2 = P.get('00000000-0000-4000-8000-0000000000a1') or {}
        rf = ev(PROBE); ev("() => { window.__as = null; S.canWrite = true; render(); }")
        check('Notifications: Rory turns them on for his own phone and saves his own choices (Thiago’s stay as they were)', len(dev) == 1 and dev[0]['user_id'].endswith('b2') and rp.get('moves') == 'evening' and rp.get('shop') == 'evening' and rp.get('quiet') is None and tp2.get('answers') == 'evening', {'dev': dev, 'prefs': P})
        check('Notifications: Rory’s view with the card fits the phone', not rf, rf[:6])
    step('notifications', f_notify)
    # ---- the budget: the shop, cigarettes and drinks on their own lines; the projected month and the real month so far ----
    def f_budget():
        load(NOW); ev("() => { S.tab = 'plan'; S.sub.plan = 'budget'; render(); }"); v = view()
        P = ev("""() => { const c = commitAt(monthStart(today())), L = essentialsLearned(); return {ess: essSum(c.g), want: L.amount ? L.amount * 52 / 12 : 0, keys: ESS_BUD.map(([k]) => c.g[k] || 0), seg: incomeSegs(c, RC_LIVE).find(x => x.label === 'Shop, cigarettes and drinks').v}; }""")
        check('Budget: Groceries, Cigarettes and Drinks each have their own line in the projected month', all(x in v for x in ['Projected, the whole month', 'Groceries (the shop)', 'Cigarettes', 'Drinks']) and 'Shop, cigarettes and drinks' not in v.split('The next 24 months')[0], v[:600])
        check('Budget: the three projected lines add up to what the shop, cigarettes and drinks really cost (the total and the % don’t change)', abs(P['ess'] - P['want']) < .01 and abs(P['seg'] - P['ess']) < .01 and (P['want'] == 0 or all(k > 0 for k in P['keys'])), P)
        R = ev("""() => { const r = commitReal(monthStart(today())), a = iso(r.a), z = iso(r.z), by = {}; for (const x of S.spending) if (x.date >= a && x.date <= z && ESS_CATS.includes(x.cat) && x.paidFrom !== 'card') by[x.cat] = (by[x.cat] || 0) + num(x.amount);
          const pays = paydayRows(addDays(r.a, -1), r.z).filter(x => x.done), paid = S.cardlog.filter(e => e.type === 'payment' && e.date >= a && e.date <= z).reduce((t, e) => t + num(e.amount), 0);
          return {g: r.g, by, inc: r.income, month: commitAt(monthStart(today())).income, got: r.got, pays: pays.reduce((t, x) => t + x.amt + keepPay(x.who), 0), paid, free: r.free, sum: r.committed + r.g.personal + r.g.saving + r.g.other + r.free}; }""")
        G = ev("""() => { const pr = project(0), base = {payoff: pr && pr.payoff}, m0 = monthStart(today()), m1 = monthEnd(m0), c = commitAt(m0, base), f = flowIn(), ws = [];
          for (let w = weekStartOf(m0) < m0 ? addDays(weekStartOf(m0), 7) : weekStartOf(m0); w <= m1; w = addDays(w, 7)) ws.push(pr && pr.payoff && w > pr.payoff ? 0 : woCardFor(w));
          const card = ws.reduce((a, v) => a + v, 0) / ws.length * 52 / 12, extra = (st().holdBills ? 0 : Math.max(0, f.tB - f.needBills) * 52 / 12) + Math.max(0, f.tV * 52 / 12 - c.g.vaults);
          const keepS = S.spending, keepM = S.moves, d = iso(today()), r0 = commitReal(m0);
          S.spending = keepS.concat([{id: 'kitgc', date: d, what: 'Kit gear card', amount: 40, cat: 'Games', paidFrom: 'card', who: 'both', kind: 'want', told: 'before', at: new Date().toISOString()}]);
          S.moves = keepM.concat([{id: 'kitgv', date: d, at: new Date().toISOString(), from: 'vaults', to: 'joint', amount: 30, note: 'Kit gear vault'}]); kept.v.clear();
          const r1 = commitReal(m0); S.spending = keepS; S.moves = keepM; kept.v.clear();
          return {card: c.g.card, want: card, extra: c.g.extra, wantX: extra, free: c.free, freeW: c.income - c.committed - c.g.personal - c.g.saving,
            other: [r0.g.other, r1.g.other], onCard: [r0.g.onCard, r1.g.onCard], back: [r0.g.back, r1.g.back], rfree: [r0.free, r1.free]}; }""")
        check('Budget: the projected card payment is the month’s weeks at their own payment (the way out’s steps, AIB’s 10%), and what really goes to the Bills Pocket and the Vault above the bills’ average is promised too',
              abs(G['card'] - G['want']) < .01 and abs(G['extra'] - G['wantX']) < .01 and abs(G['free'] - G['freeW']) < .01, G)
        IS = ev("() => { const c = commitAt(monthStart(today())); return {sum: incomeSegs(c, RC_LIVE).reduce((a, x) => a + x.v, 0), inc: c.income, free: c.free}; }")
        check('Rory’s report: the month’s money adds up to the income (bills and Vaults include what really goes to the Bills Pocket and the Vault)', IS['free'] < 0 or abs(IS['sum'] - IS['inc']) < .01, IS)
        check('Budget: in the real month a purchase on the card isn’t counted twice (it counts as the card payment), and Vault money taken out by hand comes off what went in',
              abs(G['other'][1] - G['other'][0]) < .01 and abs(G['onCard'][1] - G['onCard'][0] - 40) < .01 and abs(G['back'][1] - G['back'][0] - 30) < .01 and abs(G['rfree'][1] - G['rfree'][0] - 30) < .01, G)
        check('Budget: the real month shows each of the shop, cigarettes and drinks at what was really bought this month', all(abs(R['g'][k] - R['by'].get(c, 0)) < .01 for k, c in [('groceries', 'Groceries'), ('cigarettes', 'Cigarettes'), ('drinks', 'Drinks')]), R)
        check('Budget: the real month counts the pays that came (ticked), the card payments made, and is measured against the month’s income', R['got'] >= R['pays'] - .01 and abs(R['g']['card'] - R['paid']) < .01 and abs(R['inc'] - R['month']) < .01 and abs(R['sum'] - R['inc']) < .01, R)
        ZN = ev("() => { const z = document.querySelector('#view .czone'), b = z && z.querySelector('.czbar > b'), c = commitAt(monthStart(today()), {payoff: (project(0) || {}).payoff}); return {n: document.querySelectorAll('#view .czone').length, at: b ? parseFloat(b.style.left) : null, ok: z ? parseFloat(z.querySelector('i.ok').style.width) : null, c: c.committed, inc: c.income, tot: Math.max(c.income, c.committed + c.g.personal + c.g.saving + Math.max(0, c.free)) }; }")
        check('Budget: the projected bar shows the safe limits under it (comfortable to 65%, no room over 80%) and where we are, on the bar’s scale', ZN['n'] == 1 and 'Comfortable · to 65%' in v and 'No room' in v and abs(ZN['at'] - min(100, ZN['c'] / ZN['tot'] * 100)) < .05 and abs(ZN['ok'] - 65 * ZN['inc'] / ZN['tot']) < .05, ZN)
        check('Budget: the real bar is drawn under the projected one, with the money in so far', 'Real so far' in v and 'Our whole pay so far' in v and ('Not spent yet' in v or 'More than the month’s income' in v), v[:900])
        d0 = R['g']['drinks']
        ev(f"() => {{ S.f.spend = {{date: '{NOW.date()}', what: 'Kit budget drinks', amount: '7.77', cat: 'Drinks', paidFrom: 'joint', who: 'both', kind: 'planned', told: 'before', note: ''}}; }}"); ev("async () => { await spendSave(); }"); w()
        d1 = ev("() => commitReal(monthStart(today())).g.drinks")
        check('Budget: a drink bought today shows straight away in the real month', abs(d1 - d0 - 7.77) < .01, f'{d0} -> {d1}')
        sid = ev("() => S.spending.find(x => x.what === 'Kit budget drinks').id"); act('spendDel', id=sid); act('spendDel', id=sid)
        check('Budget: deleting it takes it back out of the real month', abs(ev("() => commitReal(monthStart(today())).g.drinks") - d0) < .01)
        for wd in (375, 430):
            for dark in (False, True):
                pg.set_viewport_size({'width': wd, 'height': 900}); pg.emulate_media(color_scheme='dark' if dark else 'light'); ev("() => { S.tab = 'plan'; S.sub.plan = 'budget'; render(); }"); w(200)
                f = ev(PROBE); check(f'Budget: both bars fit the phone ({wd} px, {"dark" if dark else "light"})', not f, f[:6])
        pg.set_viewport_size({'width': 390, 'height': 900}); pg.emulate_media(color_scheme='light')
    step('budget', f_budget)

    # ---- Money → Tax: the yearly summary for Ireland (the kit states the rules itself) ----
    def f_tax():
        load(NOW); y = NOW.year
        ev("() => { S.tab = 'money'; S.sub.money = 'year'; S.f.year.view = 'tax'; render(); }"); v = view()
        check('Tax: Money → Tax draws the year’s four numbers first, what’s next, says plainly it is not tax advice, and keeps the detail one tap away', f'{y}\nfor reference only' in v and 'Not tax advice' in v and 'What’s next' in v and ev("() => document.querySelectorAll('#view .ios-tile').length") == 4 and ev("() => document.querySelectorAll('#view .ios-list > details:not([open])').length") >= 5, v[:400])
        n0 = ev("() => S.changelog.length")
        I = ev(f"""() => {{ const out = {{thiago: 0, rory: 0}};   // every pay ticked whose payday is in the year (ticked early too): what reached the Joint (the real amount, else the plan) plus what was kept
            for (const [ws, w] of Object.entries(S.weeks)) for (const who of ['thiago', 'rory']) {{ if (!(w.transfers || {{}})[who]) continue; const pdx = payDate(who, pd(ws)), d = pdx ? pdx.d : addDays(pd(ws), 4); if (d.getFullYear() !== {y}) continue;   // a pay ticked is money that came, even ahead of its payday (Christmas)
              const am = (w.amounts || {{}})[who], keep = num(st()[WHO_INC[who].keep]); out[who] += (am && has(am.a) ? num(am.a) : am && has(am.p) ? num(am.p) : Math.max(0, num(st()[WHO_INC[who].inc]) - keep)) + keep; }}
            const T = taxYear({y}); return {{want: out, got: {{thiago: T.inc.thiago.tot, rory: T.inc.rory.tot}}}}; }}""")
        check('Tax: each person’s income is every pay ticked in the year, at what really came plus what was kept', all(abs(I['want'][k] - I['got'][k]) < .01 for k in I['want']), I)
        H = ev(f"""() => {{ const Y = '{y}', D = Y + '-03-10';
            S.wise = S.wise.concat([{{id: 'kitw', date: D, eur: 100, fee: 2, purpose: 'Kit psychologist'}}]);
            S.bills = S.bills.concat([{{id: 'kitpsy', name: 'Kit psychologist', cat: 'Health', freq: 'monthly', dueDay: 10, amount: 100, account: 'nubank', active: true, history: [{{date: D, due: D, amount: 100, wiseId: 'kitw'}}, {{date: '{y - 1}-03-10', due: '{y - 1}-03-10', amount: 100}}]}}]);
            S.spending = S.spending.concat([{{id: 'kitm', date: D, what: 'Kit prescribed medicine', amount: 12, cat: 'Health', paidFrom: 'thiago', who: 'thiago'}}, {{id: 'kith', date: D, what: 'Kit hearing aid batteries', amount: 8, cat: 'Health', paidFrom: 'joint', who: 'thiago'}},
              {{id: 'kitp', date: D, what: 'Kit psychiatrist (HSE)', amount: 60, cat: 'Health', paidFrom: 'joint', who: 'thiago'}}, {{id: 'kitg', date: D, what: 'Kit groceries', amount: 50, cat: 'Groceries', paidFrom: 'joint', who: 'both'}}, {{id: 'kitl', date: '{y - 1}-06-01', what: 'Kit old medicine', amount: 9, cat: 'Health', paidFrom: 'joint', who: 'thiago'}}]);
            const T = taxYear({y}), row = id => T.health.find(x => x.id === id) || null;
            let want = 0; for (const x of S.spending) if (x.cat === 'Health' && String(x.date).startsWith(Y)) want += num(x.amount);   // the year's Health purchases and Health bill payments, less any Wise fee
            for (const b of S.bills) if (b.cat === 'Health') for (const h of b.history || []) if (String(h.date).startsWith(Y)) {{ const w = h.wiseId && S.wise.find(q => q.id === h.wiseId); want += num(h.amount) - (w ? num(w.fee) : 0); }}
            return {{psy: row('kitpsy:' + D), med: row('kitm'), hear: row('kith'), doc: row('kitp'), groc: row('kitg'), old: row('kitl'), oldPsy: T.health.some(x => x.id === 'kitpsy:{y - 1}-03-10'), tot: T.tot, want, parts: T.likely + T.check + T.no}}; }}""")
        check('Tax: a psychologist (not a doctor, no referral) is “probably not”; a psychiatrist “likely”; hearing aid batteries “likely”; medicines “check” (only with a prescription)', H['psy'] and H['psy']['st'] == 'no' and H['doc']['st'] == 'likely' and H['hear']['st'] == 'likely' and H['med']['st'] == 'check' and H['med']['r'] == 'meds', H)
        check('Tax: the Wise fee is left out of a health bill paid through Wise', H['psy'] and abs(H['psy']['amt'] - 98) < .01 and abs(H['psy']['fee'] - 2) < .01, H['psy'])
        check('Tax: only Health purchases and Health bills of that year count, and the three groups add up to the total', not H['groc'] and not H['old'] and not H['oldPsy'] and abs(H['tot'] - H['want']) < .01 and abs(H['parts'] - H['tot']) < .01, H)
        L = ev(f"""() => {{ render(); const sec = [...document.querySelectorAll('#view .ios-sec')].find(x => x.querySelector('h2').textContent.startsWith('Health')), T = taxYear({y});
            const groups = [...sec.querySelectorAll('.ios-list > details')].map(d => ({{name: d.querySelector('summary .txt').firstChild.textContent, dot: d.querySelector('summary .dot').className, items: d.querySelectorAll('.taxitem').length, end: d.querySelector('summary .end').textContent}}));
            const want = ['likely', 'check', 'no'].filter(k => T.health.some(x => x.st === k)).map(k => ({{name: TAX_ST[k][1], dot: 'dot ' + TAX_ST[k][0], items: T.health.filter(x => x.st === k).length, end: money(T.health.filter(x => x.st === k).reduce((v, x) => v + x.amt, 0))}}));
            return {{groups, want}}; }}""")
        check('Tax: the health expenses are grouped by what Revenue’s rules say (likely, to check, probably not), each group one tidy row with its total and its expenses inside', L['groups'] == L['want'] and len(L['groups']) == 3, L)
        R = ev("""() => { const F = fact('taxYear'), links = [...document.querySelectorAll('#view a[href]')].map(a => new URL(a.href).hostname);
            const ok = h => ['revenue.ie', 'citizensinformation.ie', 'gov.ie'].some(x => h === x || h.endsWith('.' + x));
            const clean = selfCheck().items.filter(x => x.area === 'Tax summary').length;
            S.facts = {...S.facts, taxYear: {...F, rules: F.rules.concat([{id: 'kit', t: 'Kit rule', url: 'https://en.wikipedia.org/wiki/Tax'}])}}; const flagged = selfCheck().items.filter(x => x.area === 'Tax summary').length;
            S.facts = {...S.facts, taxYear: F};
            return {n: F.rules.length, links: links.length, bad: links.filter(h => !ok(h)), clean, flagged}; }""")
        check('Tax: every rule is shown with its source, every link is official (revenue.ie, citizensinformation.ie, gov.ie), and the self-check flags a rule that isn’t', R['n'] >= 10 and R['links'] >= R['n'] and not R['bad'] and R['clean'] == 0 and R['flagged'] == 1, R)
        Rr = ev("() => { const ws = weekStartOf(today()), h = reportFull(ws, reportData(ws)); return /Preliminary End of Year|at a glance|Tax summary|Employment Detail/.test(h); }")
        check('Tax: Rory’s report doesn’t change (no tax summary in it)', not Rr)
        check('Tax: opening the summary writes nothing (no History line, nothing saved)', ev("() => S.changelog.length") == n0)
        for wd in (375, 430):
            for dark in (False, True):
                pg.set_viewport_size({'width': wd, 'height': 900}); pg.emulate_media(color_scheme='dark' if dark else 'light')
                ev("() => { S.tab = 'money'; S.sub.money = 'year'; S.f.year.view = 'tax'; render(); document.querySelectorAll('#view details').forEach(d => d.open = true); }"); w(200)
                f = ev(PROBE); check(f'Tax: fits the phone with every fold open ({wd} px, {"dark" if dark else "light"})', not f, f[:6])
        pg.set_viewport_size({'width': 390, 'height': 900}); pg.emulate_media(color_scheme='light')
    step('tax', f_tax)

    # ---- Money → Year: the whole year counted, closed in January (the kit states the rules itself) ----
    def f_year():
        load(NOW); y = NOW.year
        ev("() => { S.tab = 'money'; S.sub.money = 'year'; S.f.year.view = 'year'; render(); }"); v = view()
        check('Year: Money → Year shows the year first (four numbers, in the black or red), then month by month, where it went, our rules and decisions', all(x in v for x in [str(y), 'Money in', 'Money out', 'Card owes', 'Emergency fund', 'Month by month', 'Where it went', 'Our rules', 'Decisions']) and ev("() => document.querySelectorAll('#view .ios-tile').length") == 4, v[:300])
        Y = ev(f"""() => {{ const Y = yearData({y}), sp = S.spending.filter(x => String(x.date || '').startsWith('{y}')), int = S.cardlog.filter(e => e.type === 'interest' && String(e.date || '').startsWith('{y}')).reduce((v, e) => v + num(e.amount), 0);
            const ck = sortedChecks().filter(c => c.date.startsWith('{y}')), first = ck[0], cs = cardState();
            const shared = sp.filter(x => ['joint', 'card', 'bills'].includes(x.paidFrom) && !x.sched && x.date >= Y.from), months = Y.months.reduce((v, m) => v + m.spend, 0);
            let mInt = 0; for (let m = 0; m < 12; m++) {{ const r = monthResult(new Date({y}, m, 1)); if (r) mInt -= r.rows.filter(x => /interest/i.test(x.name) && x.kind === 'bill').reduce((v, x) => v + x.amt, 0); }}
            return {{gap: Y.in - Y.bills - Y.spend - Y.out - Y.net, cats: Object.values(Y.cats).reduce((v, x) => v + x, 0), want: shared.reduce((v, x) => v + num(x.amount), 0), spend: Y.spend, months, int: Y.interest, wantInt: mInt,
              start: Y.start && first ? Y.start.card === Math.round(num(first.card) * 100) / 100 : !first, endCard: Y.end ? Y.end.card : null, today: cs ? Math.round(cs.bal * 100) / 100 : 0, endEf: Y.end ? Y.end.ef : null, todayEf: Math.round(efEstimate().amount * 100) / 100, slips: Y.rules.slips, wantSlips: sp.filter(isSlip).length}}; }}""")
        check('Year: money in less money out is the result; its purchases are the ones the months count (shared money); its card interest is the months’ card interest; while the year runs, the card and the fund are the same as on Today', abs(Y['gap']) < .05 and abs(Y['cats'] - Y['want']) < .05 and abs(Y['spend'] - Y['months']) < .05 and abs(Y['int'] - Y['wantInt']) < .01 and Y['start'] and abs(Y['endCard'] - Y['today']) < .01 and abs(Y['endEf'] - Y['todayEf']) < .01 and Y['slips'] == Y['wantSlips'], Y)
        # January: nothing closes before the 15th; from the 15th the To do opens the year, two taps close it for good, Rory is told
        load(datetime.datetime(y + 1, 1, 4, 9, 0))
        E = ev(f"() => {{ S.tab = 'money'; S.sub.money = 'year'; S.f.year = {{y: '{y}', view: 'year'}}; render(); return {{todo: todoList().some(x => x.to === 'year'), btn: !!document.querySelector('#view [data-act=yearClose]'), view: document.getElementById('view').innerText}}; }}")
        check('Year: before 15 January the year can’t be closed yet (no To do, no button), and the screen says when', not E['todo'] and not E['btn'] and 'closes from 15 January' in E['view'], {k: E[k] for k in ('todo', 'btn')})
        load(datetime.datetime(y + 1, 1, 15, 9, 0))
        T = ev("() => todoList().find(x => x.to === 'year') || null")
        check('Year: from 15 January the To do list asks to check last year’s report and close it, and opens it', T is not None and str(y) in T['txt'], T)
        ev("() => { S.tab = 'money'; S.sub.money = 'year'; S.f.year = {y: '', view: 'year'}; render(); }")
        first = ev("() => document.querySelector('#view [data-act=yearClose]')?.dataset.v")
        check('Year: in January the year screen opens on the year to close, with the close button under the whole year', first == str(y), first)
        act('yearClose', v=str(y)); w(300)
        one = ev(f"() => ({{doc: !!yearDoc({y}), asks: document.querySelector('#view [data-act=yearClose]')?.textContent}})")
        act('yearClose', v=str(y)); w(600)
        R = ev(f"""() => {{ const d = yearDoc({y}), h = S.changelog.filter(c => String(c.text || '').startsWith('Closed the {y} year report')); return {{doc: !!d && d.data && d.data.y === {y}, tell: h.map(c => c.tell), todo: todoList().some(x => x.to === 'year'), btns: [...document.querySelectorAll('#view button')].map(b => b.dataset.act).filter(a => /^year/.test(a || ''))}}; }}""")
        check('Year: closing takes two taps (the first says it can never be changed)', not one['doc'] and 'never be changed' in (one['asks'] or ''), one)
        check('Year: closed, it is saved once, one History line tells Rory (report), the To do goes, and no button can change it', R['doc'] and R['tell'] == ['report'] and not R['todo'] and R['btns'] == [], R)
        L = ev(f"""async () => {{ const was = JSON.stringify(yearDoc({y}).data), out = {{}};
            try {{ await S.db.doc('years/{y}').set({{y: {y}, data: {{...yearDoc({y}).data, net: 1}}}}); out.set = 'written'; }} catch (e) {{ out.set = 'refused'; }}
            try {{ await S.db.doc('years/{y}').delete(); out.del = 'deleted'; }} catch (e) {{ out.del = 'refused'; }}
            await new Promise(r => setTimeout(r, 400)); out.same = !!yearDoc({y}) && JSON.stringify(yearDoc({y}).data) === was; return out; }}""")
        check('Year: the database refuses to change or delete a closed year (supabase/005_closed_years.sql)', L == {'set': 'refused', 'del': 'refused', 'same': True}, L)
        ev(f"() => {{ S.spending = S.spending.concat([{{id: 'kity', date: '{y}-12-20', what: 'Kit late receipt', amount: 33.33, cat: 'Other', paidFrom: 'joint', who: 'both', kind: 'need', told: 'before'}}]); render(); }}")
        M = ev(f"() => {{ const A = yearShown({y}); return {{moved: A.moved, shownSpend: A.Y.spend, liveSpend: A.live.spend, note: document.getElementById('view').innerText.includes('Logged after {y} closed')}}; }}")
        check('Year: something logged after it closed never changes the closed report; the screen just says it was logged after', M['moved'] and M['note'] and abs(M['liveSpend'] - M['shownSpend'] - 33.33) < .01, M)
        ev(f"() => {{ S.canWrite = false; S.f.rory = {{tab: 'year', y: '{y}'}}; render(); }}"); rv = rview()
        check('Year: Rory has two tabs (This week, Our year); his year tab shows the closed year in his own design', 'This week' in rv and 'Our year' in rv and f'{y}' in rv and 'so far' not in rv.split('Money in')[0] and ev("() => !!document.querySelector('#view .board .bkpis')"), rv[:300])
        ev("() => { S.f.rory = {tab: 'week', y: ''}; render(); }")
        check('Year: Rory’s week tab is his weekly report as before, with a Download PDF button', ev("() => !!document.querySelector('#view .board') && !!document.querySelector('#view [data-act=pdf]')"))
        ev("() => { S.canWrite = true; render(); }")
        Q = ev("""() => { S.settings = {...S.settings, startedOn: '2018-01-10'}; const out = {};
            for (const [nm, js] of [['thiago', () => { S.canWrite = true; S.tab = 'money'; S.sub.money = 'year'; S.f.year = {y: '', view: 'year'}; }], ['rory', () => { S.canWrite = false; S.f.rory = {tab: 'year', y: ''}; }]]) { js(); render();
              const form = nm === 'thiago' ? 'year' : 'rory', top = [...document.querySelectorAll(`#view [data-act=seg][data-form=${form}][data-key=y]`)].filter(b => !b.closest('details')).map(b => b.dataset.val), older = [...document.querySelectorAll(`#view details [data-act=seg][data-form=${form}][data-key=y]`)].map(b => b.dataset.val);
              S.f[form].y = older[older.length - 1]; render(); out[nm] = {top, older, shows: document.getElementById('view').innerText.includes(older[older.length - 1])}; }
            S.canWrite = true; return out; }""")
        yn = ev("() => today().getFullYear()"); want = [str(yn - i) for i in range(6)]
        check('Year: the last 6 years are tabs, older years stay one tap away and open (Thiago and Rory)', all(Q[k]['top'] == want and Q[k]['older'] == [str(x) for x in range(yn - 6, 2017, -1)] and Q[k]['shows'] for k in ('thiago', 'rory')), Q)
        load(datetime.datetime(y + 1, 1, 15, 9, 0))
        ev(f"() => {{ S.years = [{{id: '{y}', data: 'broken'}}]; }}")
        check('Year: the self-check flags a closed year report that can’t be read', ev("() => selfCheck().items.some(x => x.area === 'Year report')"))
        ev("() => { S.years = []; render(); }")
        if A.lib:
            for who, js, name in [('Thiago', f"S.canWrite = true; S.tab = 'money'; S.sub.money = 'year'; S.f.year = {{y: '{y}', view: 'year'}};", f'Week by Week {y}.pdf'),
                                  ('Rory, his year tab', f"S.canWrite = false; S.f.rory = {{tab: 'year', y: '{y}'}};", f'Week by Week {y}.pdf'),
                                  ('Rory, his week tab', "S.canWrite = false; S.reportWeek = null; S.f.rory = {tab: 'week', y: ''};", 'Week by Week ')]:
                ev(f"() => {{ window.__saved = []; {js} render(); }}")
                pg.click('#view button[data-act="pdf"]', timeout=5000)
                for _ in range(40):
                    if ev("() => window.__saved.length"): break
                    w(500)
                check(f'Year: the PDF downloads for {who}', ev(f"() => window.__saved.some(x => x.name.startsWith({json.dumps(name)}) && /\\.pdf$/.test(x.name))"), ev("() => window.__saved.map(x => x.name)"))
            ev("() => { S.canWrite = true; render(); }")
        load(NOW)
        for wd in (375, 430):
            for dark in (False, True):
                pg.set_viewport_size({'width': wd, 'height': 900}); pg.emulate_media(color_scheme='dark' if dark else 'light')
                ev("() => { S.tab = 'money'; S.sub.money = 'year'; S.f.year.view = 'year'; render(); document.querySelectorAll('#view details').forEach(d => d.open = true); }"); w(200)
                f1 = ev(PROBE)
                ev(f"() => {{ S.canWrite = false; S.f.rory = {{tab: 'year', y: '{y}'}}; render(); }}"); w(200); f2 = ev(PROBE)
                ev("() => { S.canWrite = true; S.f.rory = {tab: 'week', y: ''}; render(); }")
                check(f'Year: fits the phone, Thiago’s screen with everything open and Rory’s view ({wd} px, {"dark" if dark else "light"})', not f1 and not f2, (f1 + f2)[:6])
        pg.set_viewport_size({'width': 390, 'height': 900}); pg.emulate_media(color_scheme='light')
    step('year', f_year)

    # ---- Ready follows the money (decided with Rory, 13 Nov 2026): the kit states the rule itself ----
    def f_readygate():
        load(NOW)
        R = ev("""() => { const A = advisor(), fl = flow(), tight = A.mode === 'tighten' || num(fl.free) < 0, cp = cashPlan(), ef = efSeries().amount, keep = num(PC().cash.keep) || 250, card = (cardState() || {bal: 0}).bal;
            const wantCash = !tight && ef - cp.amt >= keep - .005, todoCash = todoList().some(x => x.act === 'prepCash');
            S.tab = 'plan'; S.sub.plan = 'ready'; render(); const v = document.getElementById('view').innerText;
            return {tight, cashOpen: cp.open, wantCash, todoCash, due: cp.due, k2: prepOpen(2, prepGate()).ok, k1: prepOpen(1, prepGate()).ok, k4: prepOpen(4, prepGate()).ok, card, first: v.indexOf('What we can do now'), ready: v.indexOf('Ready for emergencies')}; }""")
        check('Ready follows the money: a cash step and kit purchases wait in a tighten week or while the week’s plan is short; the free steps never wait; staying connected waits for the card at €0', R['cashOpen'] == R['wantCash'] and R['k2'] == (not R['tight']) and R['k1'] and R['k4'] == (R['card'] <= .005) and (R['cashOpen'] or not R['todoCash']), R)
        check('Ready opens with “What we can do now”, before everything else', 0 <= R['first'] < R['ready'], R)
        # the same page with the money in order: the kit unlocks and the To do asks for the cash step
        U = ev("""() => { const A0 = advisor(), F0 = flow(), E0 = efSeries(); advisor = () => ({...A0, mode: 'steady', allowance: 30}); flow = () => ({...F0, free: 20}); efSeries = () => ({...E0, amount: 400}); kept.v.clear();
            const cp = cashPlan(), r = {cashOpen: cp.open, todoCash: todoList().some(x => x.act === 'prepCash'), due: cp.due, k2: prepOpen(2, prepGate()).ok, k3: prepOpen(3, prepGate()).ok, k2done: prepStage(2).pct >= 100};
            efSeries = () => ({...E0, amount: 280}); kept.v.clear(); r.cashLow = cashPlan().open; return r; }""")
        check('Ready follows the money: with the week’s plan fitting, no tighten week and €400 in the fund, the cash step opens (and the To do asks for it when due), the 72-hour kit opens, the week’s kit waits for it; with €280 the fund would drop under €250, so it waits', U['cashOpen'] and (U['todoCash'] or not U['due']) and U['k2'] and U['k3'] == U['k2done'] and not U['cashLow'], U)
        load(NOW)
        ev("() => { S.canWrite = false; render(); }"); rv = rview(); ev("() => { S.canWrite = true; render(); }")
        check('Rory’s report says what the cash at home waits for', 'Cash at home' not in rv or 'waits until' in rv or 'rule 8' in rv, rv[rv.find('Cash at home'):rv.find('Cash at home') + 160] if 'Cash at home' in rv else '')
    step('readygate', f_readygate)

    # ---- Everything talks: the same number is the same on every screen (Thiago, 14 Nov 2026). The kit compares the screens with each other ----
    def f_talks():
        load(NOW)
        for label, js in [('now', ''), ('a week ahead', 'at(NOW + datetime.timedelta(days=7))')]:
            if js: at(NOW + datetime.timedelta(days=7))
            C = ev("""() => { const r2 = v => v == null ? null : Math.round(v * 100) / 100, t = today(), ws = weekStartOf(t), D = reportData(ws), J = jointShow(ws), cs = cardState(), A = advisor(), Y = yearData(t.getFullYear()), m = monthResult(t), P = planState(), B = balanceSheet();
                const a = iso(monthStart(t)), z = iso(t), shared = S.spending.filter(x => sharedBuy(x) && x.date >= a && x.date <= z && (!m || x.date >= iso(m.a))).reduce((v, x) => v + num(x.amount), 0), cr = commitReal(monthStart(t));
                const ess = c => S.spending.filter(x => x.cat === c && x.paidFrom !== 'card' && x.date >= iso(cr.a) && x.date <= iso(cr.z)).reduce((v, x) => v + num(x.amount), 0);   // on the card it counts as the card payment
                return {joint: [r2(J.now), r2(D.jointW.now), r2(jointNow().now)], card: [r2(cs && cs.bal), r2(D.cardNow), r2(Y.end && Y.end.card), r2(A.bal)], ef: [r2(efEstimate().amount), r2(P && P.ef), r2(Y.end && Y.end.ef)],
                  monthBuys: [r2(m ? -m.spendSum : 0), r2(shared)], ess: [[r2(cr.g.groceries || 0), r2(ess('Groceries'))], [r2(cr.g.cigarettes || 0), r2(ess('Cigarettes'))], [r2(cr.g.drinks || 0), r2(ess('Drinks'))]], wants: [r2(A.allowance), r2(prepGate().wants)],
                  payIn: [r2(cr.got), r2((m ? m.inSum - m.rows.filter(r => r.kind === 'in' && /not ticked yet/.test(r.name)).reduce((v, r) => v + r.amt, 0) : 0) + cr.g.personal)],
                  yearSum: [r2(Y.months.reduce((v, x) => v + x.net, 0)), r2(Y.net)], short: [num(flow().free) < 0, prepGate().why.some(x => /short/.test(x.s))]}; }""")
            same = lambda xs: all(x is not None and abs(x - xs[0]) < .01 for x in xs)
            check(f'Everything talks ({label}): the Joint now, the card and the emergency fund are the same on Today, in Rory’s report, in the year and in the advisor', same(C['joint']) and same(C['card']) and same(C['ef']), {k: C[k] for k in ('joint', 'card', 'ef')})
            check(f'Everything talks ({label}): this month’s purchases are the same in the month result and in the purchases (shared money); the shop, cigarettes and drinks are the same in the Budget and in the purchases', same(C['monthBuys']) and all(same(x) for x in C['ess']), {k: C[k] for k in ('monthBuys', 'ess')})
            check(f'Everything talks ({label}): the wants money is the same in the advisor and in Ready; the week’s plan being short stops Ready too; the year adds up its months; the Budget’s whole pay is the Balance’s money in (pays ticked) plus what each of us kept', same(C['wants']) and C['short'][0] == C['short'][1] and same(C['yearSum']) and same(C['payIn']), {k: C[k] for k in ('wants', 'short', 'yearSum', 'payIn')})
    step('talks', f_talks)
    step('ahead', f_ahead)
    br.close()

notes['jsErrors'] = errs[:10]
check('no JavaScript errors anywhere', not errs, errs[:3])
out = {'at': datetime.datetime.now().isoformat(timespec='seconds'), 'now': iso(NOW), 'version': notes.get('version'), 'passed': sum(r['ok'] for r in results), 'failed': sum(not r['ok'] for r in results), 'results': results, 'notes': notes}
json.dump(out, open(A.out, 'w'), indent=1, default=str)
print(f"\nRESULT: {out['passed']} passed, {out['failed']} failed -> {A.out}")
sys.exit(1 if out['failed'] else 0)
