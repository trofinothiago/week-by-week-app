// Week by Week app: the page's connection to its data, on Supabase.
// The page asks window.wbw.use('db' | 'user' | 'downloads' | 'account' | 'notify'); they come from Supabase:
// sign-in, the docs table, live updates, notifications on this phone. The locks live in the database (supabase/001_base.sql).
(() => {
  const CFG = window.WBW_CONFIG || {};
  const hash = new URLSearchParams(location.hash.slice(1));
  const LINK = hash.get('type');                       // 'invite' or 'recovery': choose a password first
  const LINK_ERR = hash.get('error_description');      // an expired or used link
  const store = {};                                    // coll -> {id: {data, at}}
  const subs = [];                                     // {coll, id (null: the whole collection), cb}
  let sb = null, me = null, ready = null, hiddenAt = 0;
  let fresh = true, asking = null, okAt = 0;           // has the server confirmed what we hold since the app opened or woke up; the question on its way; when it last did
  let histFrom = null;                                 // History is loaded from this day on, plus every decision; null: all of it
  let seen = '', edits = 0;                            // the newest server stamp of the last full read or catch-up; how many times the copy changed since the start

  const copy = x => JSON.parse(JSON.stringify(x));     // what the page sends is stored as JSON, like the mock
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const client = () => sb ||= window.supabase.createClient(CFG.url, CFG.key, {
    auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true}, ...(CFG.client || {})});
  const fail = e => {                                  // errors in the shape the page knows (writeErr)
    const x = new Error((e && e.message) || 'Couldn’t reach the data');
    x.code = e && e.code === '42501' ? 'invalid_argument' : e && e.code === 'P0002' ? 'not_found' : 'unavailable';
    return x;
  };
  const newId = () => { const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', r = crypto.getRandomValues(new Uint8Array(20)); return Array.from(r, n => a[n % 62]).join(''); };

  /* ---------- the local copy and who is watching it ---------- */
  const stamp = at => at ? Date.parse(at) || 0 : 0;
  const same = (a, b) => a === b || !!(a && b && typeof a === 'object' && typeof b === 'object') && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => same(a[k], b[k]));
  const put = (c, id, data, at) => {                   // true when it's news
    const s = store[c] ||= {}, old = s[id];
    if (old && stamp(at) && (stamp(at) < old.at || (stamp(at) === old.at && same(old.data, data)))) return false;   // an older echo never wins over a newer write, and the echo of our own write isn't news
    s[id] = {data, at: stamp(at) || (old ? old.at : 0)}; edits++; keepSoon();
    return true;
  };
  const drop = (c, id) => { if (!(store[c] || {})[id]) return false; delete store[c][id]; edits++; keepSoon(); return true; };
  const snap = (c, id) => {                            // the page only reads what it's given: it never changes a document in place
    if (id == null) return {docs: Object.entries(store[c] || {}).map(([k, v]) => ({id: k, data: () => v.data}))};
    const v = (store[c] || {})[id];
    return {exists: !!v, data: () => v ? v.data : {}};
  };
  const fire = (c, id) => setTimeout(() => {
    for (const s of subs) if (c == null || (s.coll === c && (s.id == null || s.id === id))) s.cb(snap(s.coll, s.id));
  }, 0);
  const watch = (coll, id, cb) => { const s = {coll, id, cb}; subs.push(s); setTimeout(() => cb(snap(coll, id)), 0); return () => { const i = subs.indexOf(s); if (i >= 0) subs.splice(i, 1); }; };

  /* ---------- the last copy, kept on this phone (IndexedDB), so the app opens at once ---------- */
  // Only for the account signed in on this phone, next to its sign-in; signing out deletes it.
  const COPY_V = 1;                                    // the shape of the copy: a new number leaves the old copies unused
  const copyDo = async (mode, ask) => {
    const d = await new Promise((ok, no) => { const r = indexedDB.open('week-by-week', 1); r.onupgradeneeded = () => r.result.createObjectStore('copy'); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => no(r.error); });
    try { return await new Promise((ok, no) => { const t = d.transaction('copy', mode), q = ask(t.objectStore('copy')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); }
    finally { d.close(); }
  };
  const signedIn = () => { try { return JSON.parse(localStorage.getItem(`sb-${new URL(CFG.url).hostname.split('.')[0]}-auth-token`)).user.id; } catch (e) { return null; } };   // whose sign-in this phone holds, without asking anyone
  const copyDrop = () => copyDo('readwrite', s => s.delete('last')).catch(e => console.warn(e));
  async function copyRead(){
    if (CFG.copy === false) return null;
    const id = signedIn(); if (!id){ copyDrop(); return null; }   // signed out: nothing of ours stays here
    const late = new Promise(r => setTimeout(r, 1000, null));   // a phone that can't read it in a second opens the old way
    const c = await Promise.race([copyDo('readonly', s => s.get('last')), late]).catch(e => { console.warn(e); return null; });
    return c && c.v === COPY_V && c.me.id === id ? c : null;
  }
  let keepT = 0;
  const keepSoon = () => { if (me && CFG.copy !== false && !keepT) keepT = setTimeout(keep, 1000); };
  function keep(){                                     // only what the server has confirmed
    clearTimeout(keepT); keepT = 0;
    if (me && fresh) copyDo('readwrite', s => s.put({v: COPY_V, me, at: Date.now(), seen, histFrom, store}, 'last')).catch(e => console.warn(e));
  }
  async function rows(table, cols, order, pick = q => q){   // every row that matches, 1,000 at a time
    const out = [];
    for (let a = 0; ; a += 1000){
      let q = pick(client().from(table).select(cols));
      for (const o of order) q = q.order(o);
      const {data, error} = await q.range(a, a + 999);
      if (error) throw fail(error);
      out.push(...data);
      if (data.length < 1000) return out;
    }
  }
  const DOC = 'coll,id,data,updated_at', BY = ['coll', 'id'];
  const lastMonth = () => { const t = new Date(); return new Date(Date.UTC(t.getFullYear(), t.getMonth() - 1, 1)).toISOString().slice(0, 10); };
  const wanted = q => histFrom ? q.or(`coll.neq.changelog,data->>date.gte.${histFrom},data->>rory.not.is.null`) : q;   // History only grows: this month's and last month's lines, and every decision (the year report counts them)
  const newest = list => { for (const r of list){ const at = r.updated_at || r.at; if (stamp(at) > stamp(seen)) seen = at; } };
  async function loadAll(){
    const docs = await rows('docs', DOC, BY, wanted), answers = await rows('answers', 'id,data,at', ['id']);
    for (const k of Object.keys(store)) delete store[k];
    for (const r of docs) put(r.coll, r.id, r.data, r.updated_at);
    store.answers = {};
    for (const r of answers) put('answers', r.id, r.data, r.at);
    seen = ''; newest(docs); newest(answers);
  }
  /* after the phone slept: only what changed since the last read (two minutes earlier, for a write that was still on its way), and what was deleted when the count says something was.
     Gives back the collections that changed (null: all of them) and whether it was news for a change being made now. */
  async function catchUp(){
    const since = new Date(Math.max(0, stamp(seen) - 120000)).toISOString(), changed = new Set(), before = edits; let news = false;
    const [docs, answers, left] = await Promise.all([rows('docs', DOC, BY, q => wanted(q).gte('updated_at', since)), rows('answers', 'id,data,at', ['id'], q => q.gte('at', since)),
      wanted(client().from('docs').select('id', {count: 'exact', head: true}))]);
    if (left.error) throw fail(left.error);
    if (edits !== before) return catchUp();            // something was saved or arrived meanwhile: read again, so a deleted entry never comes back
    for (const r of docs) if (put(r.coll, r.id, r.data, r.updated_at)){ changed.add(r.coll); news ||= !quiet(r.coll, r.id); }
    for (const r of answers) if (put('answers', r.id, r.data, r.at)){ changed.add('answers'); news = true; }
    const mine = Object.entries(store).filter(([c]) => c !== 'answers');
    if (mine.reduce((n, [, s]) => n + Object.keys(s).length, 0) !== left.count){
      const there = new Set((await rows('docs', 'coll,id', BY, wanted)).map(r => r.coll + '/' + r.id));
      for (const [c, s] of mine) for (const id of Object.keys(s)) if (!there.delete(c + '/' + id)){ drop(c, id); changed.add(c); news ||= !quiet(c, id); }
      if (there.size){ await loadAll(); return {changed: null, news: true}; }   // something here is missing: read everything again
    }
    newest(docs); newest(answers);
    return {changed, news};
  }
  const quiet = (c, id) => c === 'changelog' || (c === 'config' && ['weather', 'watch', 'advice', 'health'].includes(id));   // nobody's change is worked out from these
  /* opened from the copy, or back from sleep or from no internet: ask the server, once at a time, until it has answered */
  let confirmed, isConfirmed = new Promise(r => { confirmed = r; }), retryT = 0;
  const refresh = () => asking ||= (async () => {
    clearTimeout(retryT); pill();
    try {
      if (navigator.onLine === false) throw fail();
      if (confirmed) await stillUs();
      const {changed, news} = await catchUp();
      fresh = true; okAt = Date.now(); keepSoon();
      if (!changed) fire(null); else for (const c of changed) fire(c);
      if (confirmed){ live(); confirmed(); confirmed = null; }
      return news;
    } catch (e) { retryT = setTimeout(() => { if (!document.hidden) refresh().catch(() => {}); }, 15000); throw e; }
    finally { asking = null; pill(); }
  })();
  async function settled(){                            // before any change: never worked out from numbers the server hasn't confirmed
    if (fresh) return;
    let news; try { news = await refresh(); } catch (e) { fire(null); throw e.code ? e : fail(e); }   // the screen goes back to what is really saved
    if (news){ fire(null); const e = new Error('newer numbers arrived'); e.code = 'newer'; throw e; }
  }
  async function stillUs(){                            // the copy opened the app: is this sign-in still good, and still one of us?
    const {data: {session}} = await client().auth.getSession();
    if (!session && signedIn()) throw fail();          // couldn't be renewed right now, but it's still here
    const m = session && await member(session.user);
    if (!m || m.id !== me.id || m.role !== me.role){ await signOut(); return new Promise(() => {}); }
    me = m;
  }
  /* the small line that says the numbers are from the last time, only while they are */
  let pillT = 0;
  function pill(){
    clearTimeout(pillT);
    const p = document.getElementById('app-pill'); if (fresh){ if (p) p.remove(); return; }
    pillT = setTimeout(() => {
      const d = new Date(okAt), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(okAt).setHours(0, 0, 0, 0)) / 864e5);
      const from = `${days === 0 ? 'today' : days === 1 ? 'yesterday' : new Intl.DateTimeFormat('en-IE', {weekday: 'short', day: 'numeric', month: 'short'}).format(d)} ${new Intl.DateTimeFormat('en-IE', {hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).format(d)}`;
      const el = document.getElementById('app-pill') || document.body.appendChild(Object.assign(document.createElement('div'), {id: 'app-pill', className: 'app-pill'}));
      el.setAttribute('role', 'status'); el.textContent = `${asking ? 'Updating' : 'No connection'} · numbers from ${from}`;
    }, document.getElementById('app-pill') ? 0 : 700);
  }
  const hist = {
    from: () => histFrom,
    all: async () => {                                 // the older lines, when a screen or the backup needs them
      if (!fresh) await refresh();
      if (!histFrom) return;
      const list = await rows('docs', DOC, BY, q => q.eq('coll', 'changelog'));
      histFrom = null;
      for (const r of list) put(r.coll, r.id, r.data, r.updated_at);
      fire('changelog');
    }
  };

  /* ---------- the database, as the page knows it ---------- */
  const readOnly = async () => { throw fail({code: '42501', message: 'read only'}); };
  const db = {
    history: hist,
    collection: coll => ({
      onSnapshot: cb => watch(coll, null, cb),
      add: async doc => {
        await settled();
        const id = newId(), data = copy(doc);
        if (coll === 'answers'){   // Rory's answers: their own table, which only his account can add to (the server stamps the time)
          const {data: r, error} = await client().from('answers').insert({id, data}).select('data,at');
          if (error) throw fail(error);
          put(coll, id, r[0].data, r[0].at); fire(coll, id);
          const {data: h} = await client().from('docs').select('coll,id,data,updated_at').eq('coll', 'changelog').eq('id', 'ans' + id);   // the History line the database wrote for it
          if (h && h[0]){ put('changelog', h[0].id, h[0].data, h[0].updated_at); fire('changelog', h[0].id); }
          return {id};
        }
        const {data: r, error} = await client().from('docs').insert({coll, id, data}).select('updated_at');
        if (error) throw fail(error);
        put(coll, id, data, r && r[0] && r[0].updated_at); fire(coll, id);
        return {id};
      }
    }),
    doc: path => {
      const [coll, id] = path.split('/');
      if (coll === 'answers') return {onSnapshot: cb => watch(coll, id, cb), set: readOnly, update: readOnly, delete: readOnly};   // an answer is never changed or deleted
      return {
        onSnapshot: cb => watch(coll, id, cb),
        set: async d => {
          await settled();
          const data = copy(d);
          const {data: r, error} = await client().from('docs').upsert({coll, id, data}).select('updated_at');
          if (error) throw fail(error);
          put(coll, id, data, r && r[0] && r[0].updated_at); fire(coll, id);
        },
        update: async d => {
          await settled();
          const {data: r, error} = await client().rpc('doc_merge', {p_coll: coll, p_id: id, p_patch: copy(d)});
          if (error) throw fail(error);
          put(coll, id, r.data, r.at); fire(coll, id);
        },
        delete: async () => {
          await settled();
          const {data: r, error} = await client().from('docs').delete().eq('coll', coll).eq('id', id).select('id');
          if (error) throw fail(error);
          if (!(r && r.length) && (store[coll] || {})[id]) throw fail({code: '42501', message: 'read only'});
          drop(coll, id); fire(coll, id);
        }
      };
    }
  };

  /* ---------- live: the other phone's changes appear on their own ---------- */
  function live(){
    if (CFG.live === false) return;
    client().channel('docs').on('postgres_changes', {event: '*', schema: 'public', table: 'docs'}, p => {
      if (p.eventType === 'DELETE'){ const o = p.old || {}; if (o.coll && o.id && drop(o.coll, o.id)) fire(o.coll, o.id); return; }
      const n = p.new || {};
      if (n.coll && n.id && put(n.coll, n.id, n.data, n.updated_at)) fire(n.coll, n.id);
    }).on('postgres_changes', {event: 'INSERT', schema: 'public', table: 'answers'}, p => {
      const n = p.new || {};
      if (n.id && put('answers', n.id, n.data, n.at)) fire('answers', n.id);
    }).subscribe();
  }
  function wake(){                                     // back from sleep or from no internet
    const again = () => { fresh = false; refresh().catch(() => {}); };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden){ hiddenAt = Date.now(); if (fresh) okAt = hiddenAt; if (keepT) keep(); }
      else if (!fresh || (hiddenAt && Date.now() - hiddenAt > 30000)) again();
    });
    window.addEventListener('online', again);
  }

  /* ---------- signing in (the page's own iPhone look) ---------- */
  const gate = (sub, body) => {
    let g = document.getElementById('app-gate');
    if (!g){ g = document.createElement('div'); g.id = 'app-gate'; g.className = 'app-gate'; document.body.appendChild(g); }
    g.innerHTML = `<div class="wrap"><div class="ios-title"><div class="app-brand">${MARK}<div><h1>Week by Week</h1><p>${esc(sub)}</p></div></div></div><div class="stack">${body}</div></div>`;
    return g;
  };
  const MARK = '<picture class="app-mark"><source srcset="icon-dark-180.png" media="(prefers-color-scheme: dark)"><img src="icon-180.png" alt="" width="56" height="56"></picture>';
  const ungate = () => { const g = document.getElementById('app-gate'); if (g) g.remove(); };
  const say = (g, t, bad) => { const m = g.querySelector('.app-msg'); m.textContent = t; m.classList.toggle('bad', !!bad); };
  const field = (id, label, type, ac) => `<div class="fld"><label for="${id}">${label}</label><input id="${id}" type="${type}" autocomplete="${ac}" required></div>`;

  const askSignIn = note => new Promise(done => {
    const g = gate('Sign in', `<section class="panel"><form class="app-form" novalidate>
      ${note ? `<p class="app-note">${esc(note)}</p>` : ''}
      ${field('gEmail', 'Email', 'email', 'username')}${field('gPass', 'Password', 'password', 'current-password')}
      <p class="app-msg" role="status"></p>
      <button class="btn strong" type="submit">Sign in</button>
      <button class="btn" type="button" data-g="forgot">Forgot the password?</button></form></section>`);
    const em = g.querySelector('#gEmail'), pw = g.querySelector('#gPass');
    g.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault();
      if (!em.value || !pw.value){ say(g, 'Type the email and the password.', true); return; }
      say(g, 'Signing in…');
      const {data, error} = await client().auth.signInWithPassword({email: em.value.trim(), password: pw.value});
      if (error){ say(g, error.status === 400 ? 'That email and password don’t match.' : 'Couldn’t sign in. Check the connection and try again.', true); return; }
      done(data.session);
    });
    g.querySelector('[data-g=forgot]').addEventListener('click', async () => {
      if (!em.value){ say(g, 'Type your email first, then tap “Forgot the password?” again.', true); return; }
      const {error} = await client().auth.resetPasswordForEmail(em.value.trim(), {redirectTo: location.origin + location.pathname});
      say(g, error ? 'Couldn’t send the email. Try again in a few minutes.' : 'If that email is one of ours, a link to choose a new password is on its way.', !!error);
    });
  });

  const choosePassword = () => new Promise(done => {
    const g = gate(LINK === 'invite' ? 'Welcome' : 'New password', `<section class="panel"><form class="app-form" novalidate>
      <p class="app-note">Choose your password. On the iPhone, let it save to the Keychain: next time Face ID fills it in.</p>
      ${field('gNew', 'New password (10 characters or more)', 'password', 'new-password')}${field('gNew2', 'Type it again', 'password', 'new-password')}
      <p class="app-msg" role="status"></p>
      <button class="btn strong" type="submit">Save the password</button></form></section>`);
    g.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault();
      const a = g.querySelector('#gNew').value, b = g.querySelector('#gNew2').value;
      if (a.length < 10){ say(g, 'Use 10 characters or more.', true); return; }
      if (a !== b){ say(g, 'The two don’t match.', true); return; }
      say(g, 'Saving…');
      const {error} = await client().auth.updateUser({password: a});
      if (error){ say(g, 'Couldn’t save it: ' + error.message, true); return; }
      done();
    });
  });

  async function member(user){
    const {data, error} = await client().from('members').select('role,name').eq('user_id', user.id);
    if (error) throw fail(error);
    return data && data[0] ? {id: user.id, email: user.email, role: data[0].role, name: data[0].name} : null;
  }

  async function signOut(){ clearTimeout(keepT); me = null; await copyDrop(); await client().auth.signOut(); location.replace(location.pathname); }

  async function start(quick){
    const last = quick && !LINK && !LINK_ERR ? await copyRead() : null;
    if (last){                                         // the last copy first, then what changed since
      me = last.me; seen = last.seen; okAt = last.at; fresh = false; Object.assign(store, last.store); histFrom = lastMonth();
      for (const [id, v] of Object.entries(store.changelog || {})) if (!(v.data.date >= histFrom) && v.data.rory == null) delete store.changelog[id];   // the same lines an opening reads (wanted)
      wake(); refresh().catch(() => {});
      return me;
    }
    const c = client();
    let {data: {session}} = await c.auth.getSession();
    if (session && (LINK === 'invite' || LINK === 'recovery')) await choosePassword();
    if (LINK || LINK_ERR) history.replaceState(null, '', location.pathname + location.search);
    let note = LINK_ERR ? 'That link has expired or was already used. Sign in, or tap “Forgot the password?” for a new one.' : '';
    for (;;){
      if (!session){ session = await askSignIn(note); note = ''; }
      try {
        me = await member(session.user);
        if (!me){
          await c.auth.signOut(); session = null;
          note = 'This account isn’t one of the two in Week by Week.';
          continue;
        }
        gate('Opening', '<section class="panel"><p class="app-note">Getting our numbers…</p></section>');
        histFrom = lastMonth();
        await loadAll();
        break;
      } catch (e) {
        await new Promise(r => {
          const g = gate('Can’t reach the data', `<section class="panel"><p class="app-note">Check the connection and try again.</p><button class="btn strong" type="button">Try again</button></section>`);
          g.querySelector('button').addEventListener('click', r);
        });
      }
    }
    ungate(); okAt = Date.now(); confirmed(); confirmed = null;
    live(); wake();
    return me;
  }

  /* ---------- files (backup, Rory's PDF) ---------- */
  const downloads = {save: async ({filename, data}) => {
    const file = new File([data], filename, {type: data.type || 'application/octet-stream'});
    if (/iPhone|iPad|Android/.test(navigator.userAgent) && navigator.canShare && navigator.canShare({files: [file]})){
      try { await navigator.share({files: [file], title: filename}); return; }
      catch (e) { if (e.name === 'AbortError'){ const x = new Error('declined'); x.code = 'declined'; throw x; } }   // else: fall back to a plain download
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }};

  /* ---------- notifications on this phone (web push: the app opened from the Home Screen, iOS 16.4+) ---------- */
  // The page asks window.wbw.use('notify'). Each of us manages only our own phones and choices (supabase/003_notifications.sql).
  const PUSH = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const HOME = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
  const rpc = async (name, args) => { const {data, error} = await client().rpc(name, args || {}); if (error) throw fail(error); return data; };
  const mySub = async () => { const r = PUSH && await navigator.serviceWorker.getRegistration('./'); return r ? r.pushManager.getSubscription() : null; };
  const notify = {
    state: async () => {   // install | unsupported | blocked | off | on
      if (!PUSH) return IOS && !HOME() ? 'install' : 'unsupported';
      if (Notification.permission === 'denied') return 'blocked';
      const sub = Notification.permission === 'granted' && await mySub();
      if (!sub) return 'off';
      const {data, error} = await client().from('push_devices').select('endpoint').eq('endpoint', sub.endpoint);
      if (error) throw fail(error);
      return data && data.length ? 'on' : 'off';
    },
    on: async label => {   // called straight from the tap: the permission question comes first (iOS only asks from a tap)
      if (!PUSH){ const x = new Error('unsupported'); x.code = 'unsupported'; throw x; }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return perm === 'denied' ? 'blocked' : 'off';
      const key = await rpc('push_public_key');
      if (!key) throw fail({message: 'The sender isn’t ready yet'});
      await navigator.serviceWorker.register('sw.js', {scope: './'});
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (sub && sub.options && sub.options.applicationServerKey && b64u(sub.options.applicationServerKey) !== key){ await sub.unsubscribe(); sub = null; }   // made for other keys
      sub ||= await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: unb64u(key)});
      const j = sub.toJSON();
      const {error} = await client().from('push_devices').upsert({endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, label: String(label || '').slice(0, 60)});
      if (error) throw fail(error);
      return 'on';
    },
    off: async () => {
      const sub = await mySub();
      if (sub){ const {error} = await client().from('push_devices').delete().eq('endpoint', sub.endpoint); if (error) throw fail(error); await sub.unsubscribe(); }
      return 'off';
    },
    prefs: () => rpc('push_my_prefs'),
    save: async p => { const {error} = await client().from('push_prefs').upsert({data: p}, {onConflict: 'user_id'}); if (error) throw fail(error); return rpc('push_my_prefs'); },   // the row is the signed-in account's (the database stamps it)
    test: () => rpc('push_test')
  };

  /* ---------- the account page (import.html) ---------- */
  const account = {
    me: () => me, signOut,
    counts: () => Object.fromEntries(Object.entries(store).map(([c, s]) => [c, Object.keys(s).length])),
    replaceAll: async docs => {
      const {data, error} = await client().rpc('doc_import', {p_docs: docs});
      if (error) throw fail(error);
      await loadAll(); fire(null);
      return data;
    }
  };

  window.wbw = {use: async name => {
    if (name === 'downloads') return downloads;
    if (name !== 'db' && name !== 'user' && name !== 'account' && name !== 'notify') return null;
    await (ready ||= start(name !== 'account'));      // the account page always reads the server first
    if (name === 'notify') await isConfirmed;
    if (name === 'account') await hist.all();         // the account page counts everything there is
    return name === 'db' ? db : name === 'account' ? account : name === 'notify' ? notify : {can: async cap => cap === 'data.write' ? me.role === 'editor' : cap === 'answer.own' ? me.role === 'viewer' : false};
  }};
})();
