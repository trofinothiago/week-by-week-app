// Week by Week app test kit: a stand-in for the Supabase servers, inside the browser tab.
// The REAL supabase-js client and the app's bridge run unchanged; only fetch() is answered here, by a small
// imitation of Supabase Auth and PostgREST holding a COPY of the data (window.__SEED__). It applies the same
// locks as supabase/001_base.sql (editor writes, viewer reads, strangers nothing). Nothing can reach a real server.
// window.__ROLE__: 'editor' (default) or 'viewer' is signed in at the start; 'none' starts signed out.
(() => {
  const USERS = [
    {id: '00000000-0000-4000-8000-0000000000a1', email: 'thiago@example.test', password: 'test-password-1', role: 'editor', name: 'Thiago'},
    {id: '00000000-0000-4000-8000-0000000000b2', email: 'rory@example.test', password: 'test-password-2', role: 'viewer', name: 'Rory'},
    {id: '00000000-0000-4000-8000-0000000000c3', email: 'stranger@example.test', password: 'test-password-3', role: null, name: 'Stranger'}
  ];
  const URL0 = 'https://test.supabase.co', KEY = 'sb_publishable_test', SKEY = 'sb-test-auth-token';
  const store = {};
  for (const [c, docs] of Object.entries(window.__SEED__ || {})) { store[c] = {}; for (const [id, d] of Object.entries(docs)) store[c][id] = {data: JSON.parse(JSON.stringify(d)), at: '2026-01-01T00:00:00.000Z'}; }
  // smoke.py opens the app again and again against the same server: __other.keep() leaves the server as it is for the next opening (localStorage), __net says how it answers then: 'slow' (1.5 s), 'off' (no connection), 'out' (signed out everywhere)
  const net = localStorage.getItem('__net'), kept = localStorage.getItem('__server');
  if (kept){ for (const k of Object.keys(store)) delete store[k]; Object.assign(store, JSON.parse(kept)); }
  window.__store = new Proxy({}, {get: (_, c) => Object.fromEntries(Object.entries(store[c] || {}).map(([k, v]) => [k, v.data])), ownKeys: () => Object.keys(store), getOwnPropertyDescriptor: () => ({enumerable: true, configurable: true})});
  window.__writes = []; window.__saved = []; window.__calls = [];
  window.__pushDevices = {}; window.__pushPrefs = {}; window.__pushTests = [];
  const PUSH_DEFAULTS = {buys: 'now', shop: 'evening', moves: 'now', pots: 'now', asks: 'now', decided: 'now', edits: 'now', report: 'now', answers: 'now', weather: 'now', system: 'now', wins: 'now', digestAt: '21:00', quiet: {from: '23:00', to: '08:00'}};   // as private.push_prefs_of

  const b64 = o => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const unb64 = s => JSON.parse(atob(s.replace(/-/g, '+').replace(/_/g, '/')));
  const session = u => {
    const exp = Math.floor(Date.now() / 1000) + 3e8;
    const user = {id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: {}, user_metadata: {}, created_at: new Date(0).toISOString()};
    return {access_token: `${b64({alg: 'HS256', typ: 'JWT'})}.${b64({sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', exp})}.sig`,
      token_type: 'bearer', expires_in: 3e8, expires_at: exp, refresh_token: 'refresh-' + u.id, user};
  };
  const start = USERS.find(u => u.role === (window.__ROLE__ || 'editor'));
  try { if (start && net !== 'out') localStorage.setItem(SKEY, JSON.stringify(session(start))); else localStorage.removeItem(SKEY); } catch (e) {}

  try { if (localStorage.getItem('__gone')) USERS[0].role = null; } catch (e) {}   // Thiago's account isn't one of the two any more

  const res = (status, body) => new Response(status === 204 ? null : JSON.stringify(body), {status, headers: {'content-type': 'application/json'}});
  const denied = () => res(403, {code: '42501', message: 'new row violates row-level security policy for table "docs"', details: null, hint: null});
  window.__as = null;   // the kit can act as Rory ('viewer') to answer from his account
  const who = h => { if (window.__as) return USERS.find(u => u.role === window.__as) || null; const a = h.get('authorization') || ''; const t = a.replace(/^Bearer /, ''); if (t === KEY || !t.includes('.')) return null; try { return USERS.find(u => u.id === unb64(t.split('.')[1]).sub) || null; } catch (e) { return null; } };
  const eqs = q => Object.fromEntries([...q.entries()].filter(([, v]) => v.startsWith('eq.')).map(([k, v]) => [k, decodeURIComponent(v.slice(3))]));
  const pick = (row, sel) => sel && sel !== '*' ? Object.fromEntries(sel.split(',').map(k => [k, row[k]])) : row;
  // the other filters the app uses: or=(a,b,…) and <column>=gte.…, on a column or a field of data (data->>date)
  const val = (r, k) => k.startsWith('data->>') ? (r.data[k.slice(7)] ?? null) : r[k];
  const test = (r, k, op) => op.startsWith('gte.') ? val(r, k) != null && (/_at$|^at$/.test(k) ? Date.parse(val(r, k)) >= Date.parse(op.slice(4)) : String(val(r, k)) >= op.slice(4)) : op.startsWith('neq.') ? val(r, k) != null && String(val(r, k)) !== op.slice(4) : op === 'not.is.null' ? val(r, k) != null : (() => { throw new Error('the fake doesn’t know the filter ' + k + '.' + op); })();
  const filters = q => r => [...q.entries()].every(([k, v]) => k === 'or' ? v.slice(1, -1).split(',').some(x => { const i = x.indexOf('.'); return test(r, x.slice(0, i), x.slice(i + 1)); }) : v.startsWith('gte.') ? test(r, k, v) : true);
  const row = (c, id) => ({coll: c, id, data: store[c][id].data, updated_at: store[c][id].at});
  // the server's clock: it only moves forward, whatever the kit does to the page's clock (it jumps days ahead and back)
  let last = 0;
  const now = () => { last = Math.max(last + 1, Date.now()); return new Date(last).toISOString(); };

  window.__net = net;
  async function fakeFetch(input, init = {}){
    if (window.__net === 'slow') await new Promise(r => setTimeout(r, 1500));
    if (window.__net === 'off') throw new TypeError('Failed to fetch');
    const u = new URL(typeof input === 'string' ? input : input.url), q = u.searchParams, m = (init.method || 'GET').toUpperCase();
    const h = new Headers(init.headers || {}), body = init.body ? JSON.parse(init.body) : null, me = who(h), role = me && me.role;
    window.__calls.push(m + ' ' + u.pathname + u.search);
    // ---- Auth ----
    if (u.pathname === '/auth/v1/token' && q.get('grant_type') === 'password'){
      const x = USERS.find(z => z.email === body.email && z.password === body.password);
      return x ? res(200, session(x)) : res(400, {code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials'});
    }
    if (u.pathname === '/auth/v1/user') return me ? res(200, session(me).user) : res(401, {code: 401, msg: 'Invalid JWT'});
    if (u.pathname === '/auth/v1/logout') return res(204);
    if (u.pathname === '/auth/v1/recover') return res(200, {});
    // ---- PostgREST ----
    if (u.pathname === '/rest/v1/members' && m === 'GET'){
      if (!role) return res(200, []);
      const f = eqs(q);
      return res(200, USERS.filter(x => x.role && (!f.user_id || x.id === f.user_id)).map(x => pick({user_id: x.id, role: x.role, name: x.name}, q.get('select'))));
    }
    if (u.pathname === '/rest/v1/docs'){
      if (!me) return denied();
      if (m === 'GET' || m === 'HEAD'){
        if (!role) return res(200, []);
        const f = eqs(q);
        const all = Object.keys(store).filter(c => c !== 'answers' && (!f.coll || c === f.coll)).sort().flatMap(c => Object.keys(store[c]).filter(id => !f.id || id === f.id).sort().map(id => row(c, id))).filter(filters(q));
        if (m === 'HEAD') return new Response(null, {status: 200, headers: {'content-range': `*/${all.length}`}});
        const off = +q.get('offset') || 0, lim = q.has('limit') ? +q.get('limit') : 1000;
        return res(200, all.slice(off, off + lim).map(r => pick(r, q.get('select'))));
      }
      if (m === 'POST'){
        if (role !== 'editor') return denied();
        const list = Array.isArray(body) ? body : [body], up = /merge-duplicates/.test(h.get('prefer') || ''), out = [];
        for (const d of list){
          if (!/^[a-z][a-z0-9_]{0,39}$/.test(d.coll) || !d.id || d.id.includes('/')) return res(400, {code: '23514', message: 'check constraint'});
          if (d.coll === 'years' && store.years && store.years[d.id]) return res(403, {code: '42501', message: 'a closed year report can never be changed'});   // supabase/005_closed_years.sql
          if (d.coll === 'years' && (!/^[0-9]{4}$/.test(d.id) || String((d.data.data || {}).y) !== d.id || +d.id >= new Date().getFullYear())) return res(400, {code: '23514', message: 'a year report can only be closed once the year is over'});
          if (!up && store[d.coll] && store[d.coll][d.id]) return res(409, {code: '23505', message: 'duplicate key'});
          (store[d.coll] ||= {})[d.id] = {data: JSON.parse(JSON.stringify(d.data)), at: now()};
          window.__writes.push(up ? ['set', d.coll + '/' + d.id] : ['add', d.coll, d.id]);
          out.push(pick(row(d.coll, d.id), q.get('select')));
        }
        return res(201, out);
      }
      if (m === 'DELETE'){
        const f = eqs(q);
        if (role !== 'editor' || !store[f.coll] || !store[f.coll][f.id]) return res(200, []);
        if (f.coll === 'years') return res(403, {code: '42501', message: 'a closed year report can never be changed'});
        delete store[f.coll][f.id]; window.__writes.push(['delete', f.coll + '/' + f.id]);
        return res(200, [{id: f.id}]);
      }
    }
    if (u.pathname === '/rest/v1/answers'){   // Rory's answers: the same rules as supabase/002_rory_answers.sql
      const A = store.answers ||= {};
      if (m === 'GET'){
        if (!role) return res(200, []);
        const all = Object.keys(A).sort().map(id => ({id, data: A[id].data, at: A[id].at})).filter(filters(q));
        const off = +q.get('offset') || 0, lim = q.has('limit') ? +q.get('limit') : 1000;
        return res(200, all.slice(off, off + lim).map(r => pick(r, q.get('select'))));
      }
      if (m !== 'POST') return res(405, {message: 'answers are never changed or deleted'});
      if (role !== 'viewer') return denied();
      const d = body.data || {}, said = String(d.said || '').trim(), ts = now();
      if (!['compare', 'wish', 'plan', 'cheer'].includes(d.kind) || !['yes', 'no'].includes(d.answer) || !d.ref || said.length < 2) return res(400, {code: '23514', message: 'check constraint'});
      if (d.kind === 'cheer'){   // a cheer for a milestone (supabase/008_cheers.sql): a milestone's id, its day in the last 60 days, what it was; once each
        const what = String(d.what || '').trim(), day = new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Dublin'}).format(new Date(ts)), age = (Date.parse(day) - Date.parse(d.asked)) / 864e5;
        if (!/^[a-z]{2,6}\.[A-Za-z0-9._-]{1,60}$/.test(d.ref) || !(age >= -1 && age <= 60) || what.length < 2) return res(400, {code: '22023', message: 'That isn\'t a milestone'});
        if (Object.values(A).some(a => a.data.kind === 'cheer' && a.data.ref === d.ref)) return res(409, {code: '23505', message: 'Already cheered'});
        const data = {...d, at: ts, said, what}; A[body.id] = {data, at: ts}; window.__writes.push(['answer', body.id]);
        (store.changelog ||= {})['ans' + body.id] = {data: {at: ts, date: day, kind: 'plan', text: `Rory cheered, from his own account: ${what} (“${said}”).`, short: `Rory cheered: ${what} · “${said}”`, step: 'cheer', rory: 'cheer', tell: 'answers'}, at: ts};
        return res(201, [pick({id: body.id, data, at: ts}, q.get('select'))]);
      }
      const pl = d.kind === 'plan' ? ((store.config || {}).plan || {}).data || {} : null;   // the way out (supabase/007_way_out.sql): the question is config/plan.wayAsk
      const c = pl ? {data: pl.wayAsk} : (store[d.kind === 'compare' ? 'compare' : 'wishlist'] || {})[d.ref], qd = c && c.data;
      const open = d.kind === 'plan' ? qd && qd.ref === d.ref && qd.asked === d.asked && !(pl.wayOut && pl.wayOut.ref === d.ref)
        : d.kind === 'compare' ? qd && qd.rory && qd.status !== 'applied' && qd.rory.asked === d.asked && qd.rory.plan === d.plan
        : qd && !['bought', 'dropped'].includes(qd.status || 'waiting') && (qd.asked || qd.addedAt) === d.asked;
      if (!open) return res(400, {code: '22023', message: 'That question isn\'t open'});
      if (Object.values(A).some(a => a.data.kind === d.kind && a.data.ref === d.ref && a.data.asked === d.asked)) return res(409, {code: '23505', message: 'Already answered'});
      const data = {...d, at: ts, said};
      A[body.id] = {data, at: ts}; window.__writes.push(['answer', body.id]);
      const eur = n => '€' + Number(n || 0).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
      const title = d.kind === 'plan' ? `the way out, ${qd.title || ''}` : d.kind === 'compare' ? `Compare, ${qd.name || ''} · ${qd.rory.planName || ''}` : `wishlist, ${qd.what || ''} ${eur(qd.price)}`;
      const short = d.kind === 'plan' ? `Rory said ${d.answer} to the way out: “${said}”` : d.kind === 'compare' ? `Rory said ${d.answer} to ${qd.name || ''} · ${qd.rory.planName || ''}: “${said}”` : `Rory said ${d.answer} to ${qd.what || ''}: “${said}”`;
      const day = new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Dublin'}).format(new Date(ts));
      (store.changelog ||= {})['ans' + body.id] = {data: {at: ts, date: day, kind: 'decision', text: `Rory’s answer, from his own account (${title}): ${d.answer}, “${said}”.`, [{compare: 'cmp', plan: 'wo'}[d.kind] || 'wish']: d.ref, step: 'answer', rory: d.answer, short, tell: 'answers'}, at: ts};
      return res(201, [pick({id: body.id, data, at: ts}, q.get('select'))]);
    }
    if (u.pathname === '/rest/v1/rpc/doc_merge'){
      if (role !== 'editor') return res(403, {code: '42501', message: 'read only'});
      const d = (store[body.p_coll] || {})[body.p_id];
      if (!d) return res(400, {code: 'P0002', message: `no doc ${body.p_coll}/${body.p_id}`});
      if (body.p_coll === 'years') return res(403, {code: '42501', message: 'a closed year report can never be changed'});
      Object.assign(d.data, body.p_patch); d.at = now(); window.__writes.push(['update', body.p_coll + '/' + body.p_id]);
      return res(200, {data: d.data, at: d.at});
    }
    if (u.pathname === '/rest/v1/rpc/doc_import'){
      if (role !== 'editor') return res(403, {code: '42501', message: 'read only'});
      const list = body.p_docs;
      if (!Array.isArray(list) || !list.length) return res(400, {code: '22023', message: 'empty import'});
      if (list.some(d => !/^[a-z][a-z0-9_]{0,39}$/.test(d.coll) || !d.id || String(d.id).includes('/'))) return res(400, {code: '23514', message: 'check constraint'});
      for (const k of Object.keys(store)) if (k !== 'years') delete store[k];   // a closed year is never touched: the import only adds the ones missing
      for (const d of list) if (!(d.coll === 'years' && (store.years || {})[d.id])) (store[d.coll] ||= {})[d.id] = {data: d.data, at: d.coll === 'answers' && d.data.at ? d.data.at : now()};
      window.__writes.push(['import', list.length]);
      return res(200, list.length);
    }
    // ---- notifications: the same rules as supabase/003_notifications.sql (each of us, our own phones and choices only) ----
    if (u.pathname === '/rest/v1/push_devices'){
      const D = window.__pushDevices, f = eqs(q), one = Array.isArray(body) ? body[0] : body;
      if (!role) return m === 'GET' ? res(200, []) : denied();
      if (m === 'GET') return res(200, Object.values(D).filter(d => d.user_id === me.id && (!f.endpoint || d.endpoint === f.endpoint)).map(d => pick(d, q.get('select'))));
      if (m === 'POST'){
        if (!/^https:\/\//.test(one.endpoint || '')) return res(400, {code: '23514', message: 'check constraint'});
        if ((one.user_id && one.user_id !== me.id) || (D[one.endpoint] && D[one.endpoint].user_id !== me.id)) return denied();
        D[one.endpoint] = {...one, user_id: me.id}; window.__writes.push(['device', role]); return res(201, []);
      }
      if (m === 'DELETE'){ if (D[f.endpoint] && D[f.endpoint].user_id === me.id) delete D[f.endpoint]; return res(200, []); }
    }
    if (u.pathname === '/rest/v1/push_prefs'){
      const one = Array.isArray(body) ? body[0] : body;
      if (!role || (m === 'POST' && one.user_id && one.user_id !== me.id)) return denied();
      if (m === 'GET') return res(200, window.__pushPrefs[me.id] ? [{user_id: me.id, data: window.__pushPrefs[me.id]}] : []);
      if (m === 'POST'){ window.__pushPrefs[me.id] = one.data; window.__writes.push(['prefs', role]); return res(201, []); }
    }
    if (u.pathname === '/rest/v1/rpc/push_my_prefs') return res(200, role ? {...PUSH_DEFAULTS, ...(window.__pushPrefs[me.id] || {})} : null);
    if (u.pathname === '/rest/v1/rpc/push_public_key') return res(200, role ? 'B' + 'A'.repeat(86) : null);
    if (u.pathname === '/rest/v1/rpc/push_test'){
      if (!role) return res(403, {code: '42501', message: 'not one of us'});
      const n = Object.values(window.__pushDevices).filter(d => d.user_id === me.id).length; window.__pushTests.push({role, n}); return res(200, n);
    }
    return res(404, {message: 'not in the fake: ' + m + ' ' + u.pathname});
  }

  window.__other = {   // what the other phone (or Claude) writes meanwhile: straight to the server, with no word to this page
    set: (c, id, data) => { (store[c] ||= {})[id] = {data: JSON.parse(JSON.stringify(data)), at: now()}; },
    del: (c, id) => { delete store[c][id]; },
    keep: () => localStorage.setItem('__server', JSON.stringify(store))
  };
  window.__USERS = USERS;
  window.WBW_CONFIG = {url: URL0, key: KEY, live: false, copy: !!window.__COPY__, client: {global: {fetch: fakeFetch}}};
})();
