/* ==== the frame: titles, tabs, drawing the screen, writing to the database, every tap, the start ==== */
/* ---------- the new look (iOS-like): the same engine, drawn the way the iPhone draws things ---------- */
const ICO = {
  medal: '<circle cx="12" cy="15" r="5.5"/><path d="M8.6 10.7 6 3h4l2 4.5L14 3h4l-2.6 7.7M12 12.6v4.8"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
  today: '<path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z"/>',
  week: '<rect x="3" y="4.5" width="18" height="16.5" rx="3.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  pay: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 9.5h19M6 15h4"/>',
  money: '<rect x="3" y="6" width="18" height="14" rx="3.5"/><path d="M16 11.5h5v4h-5a2 2 0 0 1 0-4zM6 6l9-3 1.2 3"/>',
  plan: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  shield: '<path d="M12 3 19 6v5.2c0 4.4-3 8.1-7 9.8-4-1.7-7-5.4-7-9.8V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  euro: '<path d="M17.5 7.2A6.5 6.5 0 1 0 17.5 16.8M5 10.3h8.5M5 13.7h8.5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M4 4l16 16M9.5 5.8A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.7M6 7.6A17 17 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4-1"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  alert: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5M12 16.3v.2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 9.5h19"/>',
  umbrella: '<path d="M3 12a9 9 0 0 1 18 0zM12 12v6.5a2 2 0 0 0 4 0"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14zM5 19l7-7"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="3.5"/><path d="M16 11.5h5v4h-5a2 2 0 0 1 0-4z"/>',
  bolt: '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z"/>',
  steps: '<path d="M3.5 20h5v-5h5v-5h5V5h2"/>',
  addin: '<rect x="3" y="7" width="18" height="13" rx="3.5"/><path d="M12 3v8M8.5 7.5 12 11l3.5-3.5"/>'
};
const ico = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k] || ''}</svg>`;
const IOS_TITLES = {today: 'Today', week: 'This week', pay: 'Pay', money: 'Money', plan: 'Plan', settings: 'Settings'};
const weekPast = () => !!S.reportWeek && S.reportWeek !== iso(weekStartOf(today()));
const iosName = () => ((SUBS[S.tab] || []).find(x => x[0] === S.sub[S.tab]) || [])[1] || (S.tab === 'week' && weekPast() ? 'Past week' : IOS_TITLES[S.tab] || '');   // the screen's name, for its title and for the small bar that appears when scrolling
function iosTitle(){
  const sub = SUBS[S.tab] || S.tab === 'week' ? '' : new Intl.DateTimeFormat('en-IE', {weekday: 'long', day: 'numeric', month: 'long'}).format(today());   // Week shows its dates between the two arrows
  if (SUBS[S.tab] && S.sub[S.tab]) return `<button type="button" class="ios-back" data-act="hub" data-to="${S.tab}">${ico('chev')}${IOS_TITLES[S.tab]}</button><div class="ios-title sec"><h1>${iosName()}</h1></div>`;
  const btn = (act, icon, label, extra = '') => `<button type="button" class="ios-iconbtn" data-act="${act}" aria-label="${label}"${extra}>${ico(icon)}</button>`;
  return `<div class="ios-title root"><div><h1>${S.tab === 'today' ? 'Hi, Thiago' : iosName()}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div><span class="tb">${btn('hide', S.hide ? 'eyeoff' : 'eye', S.hide ? 'Show the amounts' : 'Hide the amounts')}${S.tab === 'settings' ? '' : btn('hub', 'gear', 'Settings', ' data-to="settings"')}</span></div>`;
}
const capital = s => s.replace(/^./, c => c.toUpperCase());
function todoParts(txt){   // a To do line in two parts: what to do, and the detail under it
  const c = String.raw`(?:[^(]|\([^)]*\))`, m = new RegExp(`^(${c}{6,90}?[.:]) (.+)$`).exec(txt) || new RegExp(`^(${c}{12,90}?), (.+)$`).exec(txt);   // never cut inside brackets
  return m ? [m[1].replace(/:$/, ''), capital(m[2])] : [txt, ''];
}
function iosNext(todos){   // the one thing that matters most right now, as the screen's one solid button
  const due = S.canWrite ? payToDo().filter(x => !inRoute(x)) : [], n = due.length, first = todos[0], act = first && first.act && first.btn && S.canWrite;
  let it;
  if (first && first.st === 'bad') it = {icon: 'alert', t: todoParts(first.txt), to: first.to, act};
  else if (n) it = {icon: 'euro', t: [`${n} thing${n > 1 ? 's' : ''} to confirm today`, due.slice(0, 3).map(x => x.name.replace(/ → .*$/, '').replace(/’s personal$/, '')).join(', ') + (n > 3 ? '…' : '')], to: 'week', pay: true};
  else if (first) it = {icon: first.st === 'warn' ? 'alert' : 'bolt', t: todoParts(first.txt), to: first.to, act};
  else return {html: route() ? '' : `<div class="ios-go ok"><span class="c">${ico('check')}</span><span class="txt"><b>All done</b><small>Nothing needs you today.</small></span></div>`, used: 0};
  const body = `<span class="c">${ico(it.icon)}</span><span class="txt"><b>${esc(it.t[0])}</b>${it.t[1] ? `<small>${esc(it.t[1])}</small>` : ''}</span>`;
  return {html: it.act ? `<div class="ios-go">${body}<button type="button" class="gobtn" data-act="${first.act}" data-id="${esc(first.id || '')}">${esc(first.btn)}</button></div>` : `<button type="button" class="ios-go" data-act="tab" data-to="${it.to || 'today'}">${body}${ico('chev')}</button>`, used: it.pay ? 0 : 1};
}
function foldRow(key, icon, col, title, small, body, end = ''){   // one line of a list; a tap opens its content in place
  return `<details data-fold="${key}"${(S.eOpen || {})[key] ? ' open' : ''}><summary class="ios-row"><span class="ios-chip ${col}">${ico(icon)}</span><span class="txt"><b>${title}</b>${small ? `<small>${small}</small>` : ''}</span><span class="end">${end}${ico('chev')}</span></summary><div class="foldbody">${body}</div></details>`;
}
function iosSheet(){
  if (S.tab !== 'today' || !S.todayOpen) return '';
  const open = S.todayOpen, names = {plus: 'Add', check: 'Check a purchase', log: 'Log a purchase', add: 'Add money', need: 'I need money'};
  const row = (act, v, icon, col, t, sm) => `<button type="button" class="ios-row" data-act="${act}" ${act === 'tab' ? 'data-to' : 'data-v'}="${v}"><span class="ios-chip ${col}">${ico(icon)}</span><span class="txt"><b>${t}</b><small>${sm}</small></span><span class="end">${ico('chev')}</span></button>`;
  const body = open === 'plus' && S.canWrite ? `<div class="ios-list">${row('todayOpen', 'log', 'plus', 'c-joint', 'Log a purchase', 'One thing, or split a receipt')}${row('todayOpen', 'check', 'shield', 'c-pocket', 'Check a purchase', 'Can we, and does Rory know?')}${row('todayOpen', 'add', 'addin', 'c-bills', 'Add money', 'Cash, a gift, a refund, something sold')}${row('tab', 'week', 'euro', 'c-personal', 'Pay', payToDo().length ? `${payToDo().length} to confirm` : 'nothing to confirm today')}${row('tab', 'week', 'money', 'c-joint', 'Money check', 'Copy the balances from the bank apps')}</div>` : open === 'check' ? checkPanel() : open === 'log' && S.canWrite ? spendFormPanel() : open === 'add' && S.canWrite ? addPanel() : open === 'need' && S.canWrite ? needPanel() : '';
  if (!body) return '';
  const enter = S.sheetEnter ? ' enter' : ''; S.sheetEnter = false;
  return `<div class="ios-sheet${enter}" data-act="sheetBg" role="dialog" aria-modal="true" aria-label="${names[open]}"><div class="sh"><div class="grab"></div><div class="shh"><button type="button" data-act="todayOpen" data-v="">Close</button><b>${names[open]}</b><span></span></div>${body}</div></div>`;
}
function iosCards(root){   // on the iPhone, every table reads as one card per row
  for (const r of root.querySelectorAll('.lrow')){ const x = r.querySelector('.a'); if (x && x.textContent.trim().length > 24 && / /.test(x.textContent.trim())) r.classList.add('lwide'); }   // a long answer goes under the name
  for (const b of root.querySelectorAll('.ios-tile > b')) if (b.textContent.trim().length > 9) b.classList.add('lg');   // ten thousand and more: one line, a size smaller
  for (const d of root.querySelectorAll('.dleg .dl')) if (d.textContent.trim().length > 30) d.classList.add('dwide');   // a long legend label gets its own line
  for (const t of root.querySelectorAll('table')){
    const heads = [...t.querySelectorAll('thead th')].map(th => th.textContent.trim());
    if (!heads.length) continue;
    t.classList.add('cards'); t.closest('.tablewrap')?.classList.add('cards');
    for (const tr of t.querySelectorAll('tbody tr')) [...tr.children].forEach((td, i) => {
      const l = heads[i] || ''; if (l) td.dataset.l = l;
      const txt = td.textContent.trim();
      if (!txt && !td.querySelector('input,button,select,svg,i,span')) td.classList.add('c-empty');
      else if (!l && td.querySelector('button')) td.classList.add('c-act');
      if (i && txt.length > 26 && / /.test(txt) && !td.classList.contains('c-act')) td.classList.add('c-wide');   // long text gets the whole width of the card
    });
  }
}
function iosFolds(view){   // in Week and every section: the first card with a title stays open, each of the others is one line (its title and status) that opens in place
  const where = `${S.tab}/${S.sub[S.tab] || ''}`, root = view.querySelector(':scope > .stack'); if (!root || S.tab === 'today') return;
  [...root.children].filter(p => p.matches('section.panel') && p.querySelector(':scope > header h2')).slice(1).forEach(p => {
    const h = p.querySelector(':scope > header'), t = h && h.querySelector('h2'); if (!t) return;
    const key = `fold:${where}:${t.textContent.trim().slice(0, 40)}`, busy = !!p.querySelector('.err'), out = q => [...h.querySelectorAll(q)].find(x => !t.contains(x)), chip = out('.chip'), small = out('.mut, .mono'), open = (S.eOpen || {})[key] ?? (busy || p.dataset.open === '1');
    const d = document.createElement('details'), sm = document.createElement('summary'); d.className = 'fold'; d.dataset.fold = key; d.open = open;
    t.querySelector('.stepn')?.remove(); sm.innerHTML = `<span class="txt"><b>${t.innerHTML}</b>${small && small.textContent.length < 70 ? `<small>${small.innerHTML}</small>` : ''}</span>${chip ? chip.outerHTML : ''}${ico('chev')}`;
    for (const x of [t, chip, small]) if (x) x.classList.add('said'); if ([...h.children].every(x => x.matches('.said'))) h.classList.add('said');   // the line already says it
    p.replaceWith(d); d.append(sm, p);
  });
}
function iosScroll(){ const n = document.getElementById('iosnav'); if (!n) return; n.classList.toggle('on', window.scrollY > 56); }
/* ---------- navigation: 5 places ---------- */
const NAV = [['today', 'Today'], ['week', 'Week'], ['money', 'Money'], ['plan', 'Plan'], ['settings', 'Settings']];
const SUBS = {money: [['spending', 'Spending'], ['bills', 'Bills'], ['debts', 'Debts'], ['balance', 'Balance'], ['energy', 'Electricity'], ['transfers', 'Transfers'], ['year', 'Year']], plan: [['wayout', 'Way out'], ['plan', 'Our plan'], ['budget', 'Budget'], ['compare', 'Compare'], ['brazil', 'Brazil'], ['ready', 'Ready']], settings: [['setup', 'Setup'], ['rules', 'Rules'], ['health', 'System'], ['history', 'History']]};
const ROUTE = {brazil: ['plan', 'brazil'], wayout: ['plan', 'wayout'], year: ['money', 'year'], tax: ['money', 'year'], compare: ['plan', 'compare'], ready: ['plan', 'ready'], prep: ['plan', 'ready'], advisor: ['plan', 'plan'], wishlist: ['plan', 'plan'], pay: ['week'], payments: ['week'], payment: ['week'], balance: ['money', 'balance'], overview: ['today'], shield: ['today'], report: ['week'], transfers: ['money', 'transfers'], wise: ['money', 'transfers'], budget: ['plan', 'budget'], bills: ['money', 'bills'], review: ['plan', 'budget'], energy: ['money', 'energy'], electricity: ['money', 'energy'], card: ['money', 'debts'], debts: ['money', 'debts'], spending: ['money', 'spending'], history: ['settings', 'history'], setup: ['settings', 'setup'], rules: ['settings', 'rules'], system: ['settings', 'health'], health: ['settings', 'health']};
function normTab(){ const r = ROUTE[S.tab]; if (r){ S.tab = r[0]; if (r[1]) S.sub[r[0]] = r[1]; } if (!NAV.some(n => n[0] === S.tab)) S.tab = 'today'; }
function go(t){ if (t === 'plan'){ S.tab = 'plan'; S.sub.plan = 'plan'; } else { S.tab = t; normTab(); } S.err = ''; render(); window.scrollTo({top: 0}); }
const HUB = {   // each section's one number and one line, for its tile on the overview (the same numbers the section itself shows)
  balance: () => { const B = balanceSheet(liveCheck()); return B ? ['money', 'c-joint', `${B.net < 0 ? '−' : ''}${m0(Math.abs(B.net))}`, 'accounts less debts'] : ['money', 'c-joint', '—', 'do a money check']; },
  bills: () => { const n = payNext()[0]; return ['pay', 'c-bills', String(activeBills().length), n ? `next: ${n.name}` : 'nothing soon']; },
  energy: () => { const F = enForecast(); return ['bolt', 'c-personal', `≈ ${m0(F.cost)}`, `next bill · ${dshort(F.payDate)}`]; },
  debts: () => { const d = debts(), p = project(0); return ['card', 'c-card', m0(d.total), p && p.payoff ? `card €0 by ${fMYL.format(p.payoff)}` : 'everything we owe']; },
  spending: () => { const m = monthResult(today()); return ['euro', 'c-joint', m ? m0(Math.abs(m.spendSum)) : '—', 'bought this month']; },
  transfers: () => { const m = addsIn(new Date(today().getFullYear(), today().getMonth(), 1), today()); return ['addin', 'c-bills', m0(sumAmt(m)), 'added this month']; },   // the week's transfers are in Week
  year: () => { const Y = yearData(today().getFullYear()); return ['week', 'c-pocket', `${Y.net >= 0 ? '+' : '−'}${m0(Math.abs(Y.net))}`, `${today().getFullYear()} so far`]; },
  wayout: () => { const P = woState(), Y = woWhy(); if (P.live){ const w = P.at, r = w.real || woWeek(w.ws); return ['steps', 'c-card', `Step ${w.k} of ${P.W.steps}`, `${m0(w.limit - r.spent)} left this week`]; } return ['steps', 'c-card', Y ? `${m0(Y.gap)} a week` : '—', 'the gap to close']; },
  plan: () => { const P = planState(); return ['plan', 'c-joint', `${P.cur + 1} of 6`, STAGES[P.cur].t]; },
  budget: () => { const R = billRoom(); return ['wallet', 'c-bills', R && R.c ? `${Math.round(R.c.pct * 100)}%` : '—', 'of income promised']; },
  compare: () => { const n = S.compare.filter(c => c.status === 'open').length; return ['check', 'c-personal', String(n), n === 1 ? 'open comparison' : 'open comparisons']; },
  brazil: () => { const all = brSmall(), R = brHas() ? brRoad() : null; return ['euro', 'c-muted', `${all.filter(d => d.paid).length} of ${all.length}`, !R ? 'nothing to pay' : brMoneyOk() ? 'being paid now' : R.first ? `not before ${fMYL.format(R.first)}` : 'home comes first']; },
  ready: () => ['umbrella', 'c-card', `${Math.round(prepNow().pct72)}%`, 'ready for 72 hours'],
  setup: () => ['gear', 'c-joint', 'Setup', 'Incomes, card, backup, notifications'],
  rules: () => ['shield', 'c-pocket', 'Rules', 'Our rules, and the Irish rates we use'],
  health: () => ['check', 'c-bills', 'System', selfCheck().st === 'ok' ? 'Everything fits' : 'Worth a look'],
  history: () => ['week', 'c-personal', 'History', 'Everything that was logged']
};
function hubView(k){   // Money and Plan as tiles, Settings as a list: a tap opens the section
  const safe = v => { try { return HUB[v](); } catch (e) { console.error(e); return ['alert', 'c-muted', '—', '']; } }, open = v => `data-act="sub" data-k="${k}" data-v="${v}"`;
  if (k === 'settings') return `<div class="ios-list">${SUBS[k].map(([v]) => { const [ic, col, t, sm] = safe(v); return `<button type="button" class="ios-row" ${open(v)}><span class="ios-chip ${col}">${ico(ic)}</span><span class="txt"><b>${t}</b><small>${esc(sm)}</small></span><span class="end">${ico('chev')}</span></button>`; }).join('')}</div>`;
  return `<div class="ios-grid">${SUBS[k].map(([v, l], i) => { const [ic, col, big, sm] = safe(v); return `<button type="button" class="ios-tile hub${i === SUBS[k].length - 1 && i % 2 === 0 ? ' fullrow' : ''}" ${open(v)}><span class="t"><span class="ios-chip ${col}">${ico(ic)}</span>${l}</span><b>${esc(big)}</b><small>${esc(sm)}</small></button>`; }).join('')}</div>`;
}
/* ---------- Money, Plan, Settings ---------- */
function accList(){   // every account now, on top of Money: a tap opens the screen that explains it
  const n = accNow(), c = lastCheck(); if (!c) return '';
  const wait = k => ['joint', 'bills'].includes(k) ? vaultWaiting(k) : 0;
  return `<section class="panel acclist"><header><h2>Every account now</h2></header><div class="ledger">${Object.entries(ACC_NOW).filter(([k]) => n[k] != null).map(([k, [name, to]]) => `<button type="button" class="lrow" data-act="tab" data-to="${to}"><span class="n">${name}${wait(k) > .005 ? ` <small>${money(wait(k))} from the Vault, for a bill</small>` : ''}</span><span class="a${n[k] < 0 || k === 'card' && n[k] > 0 ? ' neg' : ''}">${n[k] < 0 ? '−' : ''}${money(Math.abs(n[k]))}</span></button>`).join('')}</div>
    <p class="mut fs85">Checked against the banks on ${dshort(pd(c.date))}, plus everything logged since.</p>${S.canWrite ? '<div class="actions"><button class="btn" data-act="qcAll">Compare with the banks</button></div>' : ''}</section>`;
}
function vMoney(){ const k = S.sub.money; return `${!k ? `<div class="stack">${accList()}${hubView('money')}</div>` : k === 'debts' ? vCard() : k === 'spending' ? vSpending() : k === 'bills' ? vBills() : k === 'energy' ? vEnergy() : k === 'transfers' ? vTransfersPage() : k === 'year' ? vYear() : vBalance()}`; }
function vPlanTab(){ const k = S.sub.plan; return `${!k ? hubView('plan') : k === 'wayout' ? vWayOut() : k === 'budget' ? vBudget() : k === 'compare' ? vCompare() : k === 'brazil' ? vBrazil() : k === 'ready' ? vReady() : vPlan()}`; }
function vSettings(){ const k = S.sub.settings; return `${!k ? hubView('settings') : k === 'history' ? vHistory() : k === 'rules' ? vRules() : k === 'health' ? vHealth() : `<div class="stack">${vSetup()}${planSettingsPanel()}${S.canWrite ? backupPanel() : ''}${ntfPanel()}</div>`}`; }
const VIEWS = {today:vTodayIOS, week:vWeek, money:vMoney, plan:vPlanTab, settings:vSettings};
let rq = 0;
function sched(){ if (rq) return; rq = requestAnimationFrame(() => { rq = 0; render(); }); }
let typing = 0;
function typed(){ clearTimeout(typing); typing = setTimeout(sched, 300); }   // while someone types, the screen waits for a pause: every letter goes in first
/* The same screen drawn again: only what changed is touched, so the box being typed in, the keyboard and a finger on a button stay where they are. */
function patchView(view, next){
  const pair = new Map(), el = document.activeElement;   // the box in use and everything around it, old → new: never replaced, even when a line appears above it
  if (view.contains(el) && (el.id || el.dataset.f)){
    let a = el, b = next.querySelector(el.id ? `#${CSS.escape(el.id)}` : `[data-f="${CSS.escape(el.dataset.f)}"]`);
    while (a && b && a !== view && b !== next && a.nodeName === b.nodeName){ pair.set(a, b); a = a.parentNode; b = b.parentNode; }
    if (a !== view || b !== next) pair.clear();
  }
  const same = (a, b) => a.nodeName === b.nodeName && (a.nodeType !== 1 || (a.id === b.id && a.getAttribute('class') === b.getAttribute('class') && a.type === b.type && a.dataset.fold === b.dataset.fold));
  const node = (a, b) => {
    if (a.nodeType !== 1){ if (a.data !== b.data) a.data = b.data; return; }
    for (const {name} of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
    for (const {name, value} of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
    const box = a.matches('input,select,textarea') && a.type !== 'file', {value, checked} = b;   // read first: kids moves what's inside the new one
    kids(a, b);
    if (box){ if (a.value !== value) a.value = value; if (a.checked !== checked) a.checked = checked; }
  };
  const run = (home, old, now, end) => { now.forEach((b, i) => { const a = old[i]; if (!a) home.insertBefore(b, end); else if (same(a, b)) node(a, b); else a.replaceWith(b); }); old.slice(now.length).forEach(a => a.remove()); };
  const kids = (a, b) => {
    const old = [...a.childNodes], now = [...b.childNodes], i = old.findIndex(x => pair.has(x)), j = i < 0 ? -1 : now.indexOf(pair.get(old[i]));
    if (j < 0){ run(a, old, now, null); return; }
    run(a, old.slice(0, i), now.slice(0, j), old[i]); node(old[i], now[j]); run(a, old.slice(i + 1), now.slice(j + 1), null);
  };
  kids(view, next);
}
function render(){
  normTab();
  const ae = document.activeElement; const fid = ae && ae.id; let s0 = null, s1 = null;
  if (ae && 'selectionStart' in ae){ s0 = ae.selectionStart; s1 = ae.selectionEnd; }
  $('#weekpill').textContent = `Week of ${weekLabel(weekStartOf(today()))}`;
  let html = '';
  if (S.noDb) html += `<div class="banner mb16">The app couldn’t reach its data, so nothing can be saved or loaded. Close the app and open it again; if it keeps happening, check the internet.</div>`;
  document.body.classList.toggle('rorymode', !S.canWrite && !S.noDb);
  const iosOn = S.canWrite || S.noDb;
  document.documentElement.dataset.look = iosOn ? 'ios' : 'classic';
  keptFresh(); drawing = true;
  { const nb = document.getElementById('iostabs'); if (nb){ let n = 0; try { n = iosOn && S.canWrite ? payToDo().length : 0; } catch (e) { console.error(e); } const tabs = '<i class="mark" aria-hidden="true"></i>' + [['today', 'Today'], ['week', 'Week'], ['money', 'Money'], ['plan', 'Plan']].map(([k, l]) => `<button type="button" data-act="${SUBS[k] ? 'hub' : 'tab'}" data-to="${k}" aria-selected="${S.tab === k}">${ico(k)}<span>${l}</span>${k === 'week' && n ? `<span class="badge">${n}</span>` : ''}</button>`).join('') + (S.canWrite ? `<button type="button" class="fab" data-act="todayOpen" data-v="plus" aria-label="Add">${ico('plus')}</button>` : ''); if (nb.tabs !== tabs) nb.innerHTML = nb.tabs = tabs; }
    const nv = document.getElementById('iosnav'); if (nv) nv.textContent = iosName(); }
  try { html += !S.canWrite && !S.noDb ? vRory() : `${iosTitle()}${VIEWS[S.tab]()}${iosSheet()}${qcCard()}`; } catch (e) { console.error(e); html += `<div class="banner">Something went wrong drawing this tab: ${esc(e.message)}</div>`; }
  drawing = false;
  const move = iosOn ? motionBefore() : null;
  const view = $('#view'), next = move && move.same ? document.createElement('main') : view; next.innerHTML = html;
  if (iosOn){ iosCards(next); iosFolds(next); if (S.hide) hideAmounts(next); }
  if (next !== view) patchView(view, next);
  document.body.classList.toggle('sheet-open', !!document.querySelector('#view .ios-sheet')); document.body.classList.toggle('qc-open', !!document.querySelector('.ios-qc'));
  if (iosOn) motionAfter(move);
  if (fid){ const el = document.getElementById(fid); if (el && el !== document.activeElement){ el.focus({preventScroll:true}); if (s0 != null) el.setSelectionRange(s0, s1); } }
  const loaded = ['settings','plan','facts','bills','cardlog','spending','wishlist','changelog','weeks','wise','checks','klarna','loans','assets','moves'].every(k => S.got[k]);
  if (loaded && S.canWrite) setTimeout(achAnnounce, 0);   // a new milestone or surprise: one History line for Rory's phone
  $('#sync').textContent = S.noDb ? 'Not connected.' : loaded ? `Saved · ${S.bills.length} bills · ${S.spending.length} purchases logged` : 'Loading…';
}
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, 2600); }
/* ---------- writes ---------- */
async function logChange(kind, text, extra){ if (!S.db) return; if (kind === 'check') S.qc = null; else if (S.qcFrom && ['spending', 'transfer', 'bill', 'card'].includes(kind)) S.qc = S.qc && S.qc.day === iso(today()) ? {...S.qc, open: false} : {from: S.qcFrom, day: iso(today())}; const x = {...(extra || {})}, tell = tellOf(kind, text, x); delete x.tell; try { await S.db.collection('changelog').add({at: new Date().toISOString(), date: iso(today()), kind, text, ...x, ...(tell ? {tell} : {})}); } catch (e) { console.warn(e); } }   // extra: {rory, cmp, step, short} for Rory's "Decisions" card; {tell, cats} for the phones
/* who is told on the phone (the app's notifications): each History line carries its kind (tell) and the database tells the right person:
   Rory everything below, Thiago Rory's answers (the database writes those). An explicit tell wins ('' tells nobody). */
const TELL = {spending: 'buys', transfer: 'moves', card: 'moves', bill: 'moves', loan: 'decided', decision: 'decided'};
const tellOf = (kind, text, x) => 'tell' in x ? x.tell : x.step === 'ask' ? 'asks' : x.rory ? 'decided' : /^(Deleted|Undid|Undone|Removed)\b/.test(text) ? 'edits' : TELL[kind] || '';
const spendTell = (lines, from) => from === 'bills' ? {tell: 'pots'} : from !== 'card' && lines.every(([c]) => ESS_CATS.includes(c))   // the shop, cigarettes and drinks wait for Rory's evening summary, with their totals
  ? {tell: 'shop', cats: lines.reduce((o, [c, a]) => ({...o, [c]: Math.round(((o[c] || 0) + num(a)) * 100) / 100}), {})} : {tell: 'buys'};
function writeErr(e){ console.warn(e); const c = e && e.code; if (c === 'newer') toast('Newer numbers had just arrived, so nothing was saved. Check them and try again.'); S.err = c === 'newer' ? '' : c === 'quota_exceeded' ? 'The store is full. Delete old entries to make room.' : c === 'invalid_argument' ? 'This view can’t save changes.' : 'Couldn’t save. Check the connection and try again.'; if (c === 'invalid_argument') S.canWrite = false; render(); }
const needDb = () => { if (!S.db){ toast('Not connected. Close the app and open it again.'); return false; } return true; };
/* ---------- events ---------- */
document.addEventListener('input', e => {
  const t = e.target; const key = t.dataset && t.dataset.f; if (!key) return;
  const [form, ...rest] = key.split('.'); const k = rest.join('.');
  if (form === 'set' && !S.f.set) S.f.set = setFormFrom(st());
  if (form === 'bill' && !S.f.bill) S.f.bill = {};
  if (form === 'plan' && !S.f.plan) S.f.plan = planFormFrom(PL());
  if (form === 'ent' && !S.f.ent) S.f.ent = {...EN().tariff};   // the other prices stay in their boxes
  const val = t.type === 'checkbox' ? t.checked : t.value;
  (S.f[form] ||= {})[k] = val;
  if (t.tagName === 'SELECT' || t.type === 'checkbox') sched();
  else if (form === 'check' || form === 'what' || form === 'chk' || form === 'qc' || form === 'wise' || form === 'bal' || form === 'bill' || form === 'kl' || form === 'ln' || form === 'wi' || form === 'pe' || form === 'vbf' || form === 'mv' || form === 'cmp' || form === 'cmpmin' || form.startsWith('cp_') || form.startsWith('br_') || (form === 'spend' && S.f.spend && S.f.spend.split && /^(amount|s[A-Z])/.test(k))) typed();
});
document.addEventListener('toggle', e => { if (e.target.dataset && e.target.dataset.fold) { (S.eOpen ||= {})[e.target.dataset.fold] = e.target.open; if (e.target.open && 'later' in e.target.dataset) render(); } if (e.target.id === 'wishForm') S.wishOpen = e.target.open; }, true);
document.addEventListener('change', e => {   // controls whose action runs when their value changes (a tick, a choice from a list)
  const t = e.target, a = t.dataset && t.dataset.act;
  if (a === 'wkToggle'){ const ws = t.dataset.w || (S.tab === 'report' && S.reportWeek) || iso(weekStartOf(today())); weekUpdate(ws, {transfers: {[t.dataset.k]: t.checked}}); }
  else if (a === 'prepWhere') prepAction(a, t);
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b || b.matches('input, select')) return;   // ticks and lists act on change, above
  const a = b.dataset.act;
  if (S.canWrite && !['tab', 'hub', 'sub', 'todayOpen'].includes(a)) S.qcFrom = accNow();   // before the tap changes anything: the quick check compares with it
  switch (a){
    case 'tab': go(b.dataset.to); break;
    case 'hub': S.tab = b.dataset.to; S.sub[S.tab] = ''; S.err = ''; render(); window.scrollTo({top: 0}); break;   // the tab's overview: a tile for each section
    case 'sub': S.sub[b.dataset.k] = b.dataset.v; S.err = ''; render(); window.scrollTo({top: 0});
      if (b.dataset.v === 'setup' && histFrom()) histAll();   // the backup's button is there, and the iPhone only shares a file straight after the tap: the whole History is ready before it
      break;
    case 'todayOpen': S.todayOpen = b.dataset.v || ''; if (S.todayOpen) S.tab = 'today'; S.err = ''; S.sheetEnter = !!S.todayOpen; render(); break;   // the Log a purchase and Add money sheets open from any tab, over Today
    case 'sheetBg': if (e.target === b){ S.todayOpen = ''; S.err = ''; render(); } break;
    case 'hide': hideToggle(); render(); break;
    case 'todoAll': S.todoAll = !S.todoAll; render(); break;
    case 'wkSent': { const wsI = S.reportWeek || iso(weekStartOf(today())); await weekUpdate(wsI, {sent: iso(today())}); await logChange('transfer', `Weekly report for ${weekLabel(pd(wsI))} sent to Rory`, {tell: 'report'}); toast('Marked as sent'); break; }
    case 'goSetup': go('setup'); break;
    case 'seg': { const f = b.dataset.form; (S.f[f] ||= {})[b.dataset.key] = b.dataset.val; render(); break; }
    case 'billNew': S.billOpen = true; S.err = ''; S.confirmDel = false; S.f.bill = {freq: 'monthly', account: 'bills', kind: 'debit', active: true, cat: 'auto'}; render(); break;
    case 'billEdit': { const x = S.bills.find(y => y.id === b.dataset.id); if (!x) break; S.f.bill = {...x, _id: x.id, amount: String(x.amount ?? ''), dueDay: x.dueDay ?? '', everyDays: x.everyDays ?? '', cat: x.cat || 'auto', charge: x.manual ? 'hand' : x.charge || '', brlAmount: x.brlAmount ?? '', prio: x.prio ? String(x.prio) : '', saved: has(x.saved) ? String(x.saved) : '', chMode: 'from', chFrom: iso(today())}; delete S.f.bill.id;
      if (x.freq === 'instal'){ const cy = instCycles(x), c = cy[cy.length - 1]; if (c) Object.assign(S.f.bill, {amount: String(c.total), n: String(c.n), anchor: c.first, cycMode: 'this'}); } S.billOpen = true; S.err = ''; S.confirmDel = false; render(); window.scrollTo({top: 0}); break; }
    case 'billFreq': { const f = S.f.bill ||= {}; const v = b.dataset.val; f.freq = v === 'other' ? (['quarterly', 'weekly', 'ndays'].includes(f.freq) ? f.freq : 'quarterly') : v; if (!f._id && (f.freq === 'bimonthly' || f.freq === 'annual' || f.freq === 'quarterly')) f.vault = true; if (!f._id && f.freq === 'monthly') f.vault = false; if (f.freq === 'instal'){ f.vault = false; f.variable = false; f.n ||= '12'; if (f.renews == null) f.renews = true; } render(); break; }
    case 'vaultSaved': { if (!needDb()) break; const x = S.bills.find(y => y.id === b.dataset.id); const v = (S.f.vs || {})[b.dataset.id]; if (!x || !has(v)) { toast('Type the amount now in the Vault first.'); break; } const amt = Math.round(num(v) * 100) / 100; try { await S.db.doc('bills/' + x.id).update({saved: amt, savedOn: iso(today()), savedAt: new Date().toISOString()}); await logChange('bill', `${x.name} Vault balance updated: ${money(amt)}`); delete S.f.vs[x.id]; toast('Vault updated'); } catch (er) { writeErr(er); } break; }
    case 'billCancel': S.billOpen = false; S.f.bill = null; S.err = ''; render(); break;
    case 'billSave': billSave(); break;
    case 'billDelete': billDelete(); break;
    case 'cardBal': cardAdd('balance', 'bal'); break;
    case 'cardInt': await cardIntSave(); break;
    case 'cardPay': cardAdd(b.dataset.type, 'pay'); break;
    case 'cardSch': cardAdd('scheduled', 'sch'); break;
    case 'qcOk': case 'qcAll': case 'qcOpen': case 'qcClose': case 'qcFix': qcAction(a, b); break;
    case 'mvSave': moveSave(); break;
    case 'addSave': await addSave(); break;
    case 'screenCheck': S._sc = screenCheck(); render(); break;
    case 'yearClose': await yearClose(Number(b.dataset.v)); break;
    case 'mvDel': { if (S.confirmMv !== b.dataset.id){ S.confirmMv = b.dataset.id; render(); toast('Click again to delete the move and everything it did.'); break; } S.confirmMv = null; await moveDel(b.dataset.id); break; }
    case 'mvUndo': await moveDel(b.dataset.id); break;
    case 'goMove': goMove(); break;
    case 'cardDel': if (!needDb()) break; { const x = S.cardlog.find(y => y.id === b.dataset.id);
      if (x && x.type === 'payment' && x.weekly){ await cardWkDel(x.weekly); break; }   // a weekly payment: undo the ticks too
      if (x && x.moveId && S.moves.some(m => m.id === x.moveId)){ await moveDel(x.moveId); break; }   // a payment made by a logged move: the move goes too
      try { await S.db.doc('cardlog/' + b.dataset.id).delete();
        const linked = x ? S.spending.filter(s => s.sched === x.id) : [];   // a pre-order: its purchase goes with it
        for (const s of linked) await S.db.doc('spending/' + s.id).delete();
        if (x) await logChange('card', `Deleted card entry: ${x.type} ${money(x.amount)} on ${dshort(pd(x.date))}${linked.length ? ' (and its purchase)' : ''}`); } catch (er) { writeErr(er); } } break;
    case 'spendSave': spendSave(); break;
    case 'splitSave': splitSave(); break;
    case 'wiseSave': wiseSave(); break;
    case 'chkSave': chkSave(); break;
    case 'klSave': klSave(); break;
    case 'lnSave': lnSave(); break;
    case 'wiToggle': { const k = b.dataset.k; S.f.wiRm ||= {}; S.f.wiRm[k] = !S.f.wiRm[k]; render(); break; }
    case 'wiClear': S.f.wi = {what: '', monthly: '', months: '', start: ''}; S.f.wiRm = {}; render(); break;
    case 'wiRecord': { if (!needDb()) break; const o = whatIfOpt(), pr = project(0), bse = {payoff: pr && pr.payoff}; const bf = commitAt(o.start, bse), af = commitAt(o.start, {...bse, extra: o.extra, remove: o.remove});
      const parts = []; if (o.extra) parts.push(`${S.f.wi.what || 'a new payment'} at ${money(o.extra.monthly)}/month for ${o.extra.months} months from ${fMY.format(o.start)}`);
      if (o.remove.length) parts.push(`stopping ${o.remove.map(k => { const [t, id] = k.split(':'); const x = t === 'b' ? S.bills.find(y => y.id === id) : S.loans.find(y => y.id === id); return x ? (x.name || x.what) : k; }).join(', ')}`);
      await logChange('decision', `What if: ${parts.join(' and ')}. Committed ${pctTxt(bf.pct)} → ${pctTxt(af.pct)}, free ${money(bf.free)} → ${money(af.free)} a month.`); toast('Saved to History'); break; }
    case 'lnDel': { if (!needDb()) break; const x = S.loans.find(y => y.id === b.dataset.id); if (!x) break; if (S.confirmLn !== x.id){ S.confirmLn = x.id; toast('Click Delete loan again to remove it.'); break; } S.confirmLn = null; try { await S.db.doc('loans/' + x.id).delete(); await logChange('loan', `Deleted loan: ${x.lender ? x.lender + ' · ' : ''}${x.what}`); toast('Loan deleted'); } catch (er) { writeErr(er); } break; }
    case 'klDel': { if (!needDb()) break; const x = S.klarna.find(y => y.id === b.dataset.id); if (!x) break; if (S.confirmKl !== x.id){ S.confirmKl = x.id; toast('Click Delete plan again to remove it.'); break; } S.confirmKl = null; try { await S.db.doc('klarna/' + x.id).delete(); await logChange('card', `Deleted Klarna plan: ${x.what} ${money(x.total)}`); toast('Plan deleted'); } catch (er) { writeErr(er); } break; }
    case 'chkDel': if (!needDb()) break; { const x = S.checks.find(y => y.id === b.dataset.id);
      if (S.confirmChk !== b.dataset.id){ S.confirmChk = b.dataset.id; toast('Click Delete again: the card balance and Vault amounts it set are undone too.'); break; } S.confirmChk = null;
      try { await S.db.doc('checks/' + b.dataset.id).delete();
        if (x){   // undo everything the check set: the card balance it logged and the Vault split
          for (const e of S.cardlog.filter(e => e.type === 'balance' && e.at === x.at && e.note === 'From the money check')) await S.db.doc('cardlog/' + e.id).delete();
          for (const [bid, pv] of Object.entries(x.vaultPrev || {})){ const bl = S.bills.find(y => y.id === bid); if (!bl || bl.savedAt !== x.at) continue; await S.db.doc('bills/' + bid).update({saved: pv.saved, savedOn: pv.savedOn, savedAt: pv.savedAt}); }
          await logChange('check', `Deleted the money check of ${dshort(pd(x.date))} (and the card balance and Vault amounts it had set)`); }
        toast('Deleted'); } catch (er) { writeErr(er); } } break;
    case 'wiseDel': if (!needDb()) break; { const x = S.wise.find(y => y.id === b.dataset.id);
      try { await S.db.doc('wise/' + b.dataset.id).delete();
        const bl = S.bills.find(y => (y.history || []).some(h => h.wiseId === b.dataset.id)), undone = [];   // the bill it paid goes back to unpaid, and its Vault move to not done
        if (bl){ const h = bl.history.find(z => z.wiseId === b.dataset.id); await S.db.doc('bills/' + bl.id).update({history: bl.history.filter(z => z !== h), updatedAt: new Date().toISOString()}); undone.push(`${bl.name} back to unpaid`);
          if (h && h.due){ const mv = dueMoves(addDays(pd(h.due), -10), 14).find(m => m.b.id === bl.id && iso(m.due) === h.due); if (mv && ((S.weeks[mv.w] || {}).transfers || {})[mv.id]){ await weekUpdate(mv.w, {transfers: {[mv.id]: false}}, true); undone.push('its Vault move undone'); } } }
        if (x && x.debt){ await S.db.doc('brazil/' + x.debt).update({paid: null, letter: null, updatedAt: new Date().toISOString()}); undone.push('the debt back to unpaid'); }
        if (x) await logChange('transfer', `Deleted Wise transfer of ${money(x.eur)} on ${dshort(pd(x.date))}${undone.length ? ` (${undone.join(', ')})` : ''}`); } catch (er) { writeErr(er); } } break;
    case 'spendDel': if (!needDb()) break; { const x = S.spending.find(y => y.id === b.dataset.id);
      if (S.confirmSp !== b.dataset.id){ S.confirmSp = b.dataset.id; toast('Click Delete again to remove this purchase.'); break; } S.confirmSp = null;
      try { await S.db.doc('spending/' + b.dataset.id).delete();
        const ch = x && x.sched ? S.cardlog.find(e => e.id === x.sched) : null; if (ch) await S.db.doc('cardlog/' + ch.id).delete();   // a cancelled pre-order: the card charge goes too
        if (x) await logChange('spending', `Deleted the purchase ${x.what} ${money(x.amount)} of ${dshort(pd(x.date))}${ch ? ' and its upcoming card charge' : ''}`); toast('Deleted'); } catch (er) { writeErr(er); } } break;
    case 'checkClear': S.f.check = {what: '', price: '', paidFrom: 'joint', who: '', need: '', told: ''}; render(); break;
    case 'checkLog': { const c = S.f.check; await spendSave({date: iso(today()), what: c.what || 'Purchase', amount: c.price, cat: '', paidFrom: c.paidFrom, who: c.who, kind: c.need === 'yes' ? 'need' : 'planned', told: 'before', note: ''}); S.f.check = {what: '', price: '', paidFrom: 'joint', who: '', need: '', told: ''}; render(); break; }
    case 'wishAdd': { if (!needDb()) break; const c = S.f.check; try { await wishPut({what: String(c.what || 'Item').trim(), price: Math.round(num(c.price) * 100) / 100, who: c.who || '', kind: c.need === 'yes' ? 'need' : 'want', told: c.told === 'yes' ? 'yes' : 'no', prio: '2', addedAt: new Date().toISOString(), status: 'waiting'}); S.f.check = {what: '', price: '', paidFrom: 'joint', who: '', need: '', told: ''}; toast('On the wishlist. Decide later.'); render(); } catch (er) { writeErr(er); } break; }
    case 'wishSave': { const f = S.f.wish || {}, price = Math.round(num(f.price) * 100) / 100; S.errAt = 'wish';
      if (!String(f.what || '').trim()) { S.err = 'Say what it is.'; render(); break; }
      if (!(price > 0)) { S.err = 'Enter the price.'; render(); break; }
      if (!WHO[f.who]) { S.err = 'Choose who it’s for.'; render(); break; }
      if (!['need', 'want'].includes(f.kind)) { S.err = 'Need or want?'; render(); break; }
      if (!(f.kind === 'want' && price > (num(st().ruleThreshold) || 20)) && !['yes', 'no'].includes(f.told)) { S.err = 'Does Rory know?'; render(); break; }
      if (!needDb()) break; S.err = '';
      try { const doc = {what: String(f.what).trim(), price, who: f.who, kind: f.kind, prio: WPRIO[f.prio] ? f.prio : '2', told: f.told === 'yes' ? 'yes' : 'no', by: pd(f.by) ? f.by : '', note: String(f.note || '').trim(), addedAt: new Date().toISOString(), status: 'waiting'};
        await wishPut(doc, `${WHO[doc.who]}, ${doc.kind}, ${WPRIO[doc.prio].toLowerCase()}`);
        S.f.wish = {}; S.wishOpen = false; toast('On the wishlist'); render(); } catch (er) { writeErr(er); } break; }
    case 'wishTold': { if (!needDb()) break; const w = S.wishlist.find(y => y.id === b.dataset.id); if (!w) break; try { await S.db.doc('wishlist/' + w.id).update({told: 'yes'}); await logChange('wishlist', `Rory knows about ${w.what} (${money(w.price)})`); toast('Saved'); } catch (er) { writeErr(er); } break; }
    case 'wishBought': { if (!needDb()) break; const w = S.wishlist.find(y => y.id === b.dataset.id); if (!w) break;
      await spendSave({date: iso(today()), what: w.what, amount: String(w.price), cat: w.cat || autoCat(w.what) || 'Other', paidFrom: 'joint', who: w.who || 'both', kind: w.kind === 'need' ? 'need' : 'planned', told: 'before', note: 'From the wishlist'});
      if (!S.err){ try { await S.db.doc('wishlist/' + w.id).update({status: 'bought', decidedAt: new Date().toISOString()}); } catch (er) { writeErr(er); } } break; }
    case 'wishDrop': { if (!needDb()) break; const w = S.wishlist.find(y => y.id === b.dataset.id); try { await S.db.doc('wishlist/' + b.dataset.id).update({status: 'dropped', decidedAt: new Date().toISOString()}); if (w) await logChange('wishlist', `Said no to ${w.what} (${money(w.price)})`); toast('Dropped. Money kept.'); } catch (er) { writeErr(er); } break; }
    case 'wkPrev': { const ws = S.reportWeek ? pd(S.reportWeek) : weekStartOf(today()); S.reportWeek = iso(addDays(ws, -7)); render(); if (histFrom() && S.reportWeek < histFrom()) histAll(); break; }
    case 'wkNext': { const ws = S.reportWeek ? pd(S.reportWeek) : weekStartOf(today()); const n = addDays(ws, 7); S.reportWeek = n > weekStartOf(today()) ? null : iso(n); render(); break; }
    case 'wkLast': S.tab = 'week'; S.reportWeek = iso(addDays(weekStartOf(today()), -7)); render(); window.scrollTo({top: 0}); break;
    case 'wkNow': S.reportWeek = null; render(); break;
    case 'wkNote': { const ws = S.reportWeek || iso(weekStartOf(today())); const v = S.f.note[ws]; if (v == null) { toast('Nothing changed'); break; } await weekUpdate(ws, {note: String(v)}); delete S.f.note[ws]; toast('Note saved'); break; }
    case 'pdf': if (!S.busy) makePdf(Number(b.dataset.v) || 0); break;
    case 'histAll': S.busy = true; render(); await histAll(); S.busy = false; render(); break;
    case 'decSave': { if (!needDb()) break; const t = String(S.f.dec.text || '').trim(); if (!t) { toast('Write the decision first.'); break; } await logChange('decision', t); S.f.dec.text = ''; toast('Saved to history'); render(); break; }
    case 'gapLog': case 'gapNote': case 'gapUnk': await gapAction(a, b); break;
    case 'unkSave': unkSave(); break;
    case 'amtSave': { if (!needDb()) break; const wsI = b.dataset.w;
      { const kA = `${wsI}.aib`; if (S.f.amt && kA in S.f.amt){   // a different amount to AIB savings is a different card payment
          const raw = String(S.f.amt[kA]).trim(), p0 = weekCardPay(wsI); delete S.f.amt[kA];
          const cw = woCardFor(pd(wsI));   // the week's card payment: the way out's step while it runs
          if (raw){ await cardWkSave(wsI, raw); S.cardAmtDone = true; } else if (p0 && Math.abs(num(p0.amount) - cw) >= .005 && cw > 0){ await cardWkSave(wsI, cw); S.cardAmtDone = true; } } }
      const cur = S.weeks[wsI] || {}, am = {...(cur.amounts || {})}, tr = {...(cur.transfers || {})}, logs = [];
      for (const x of transferSteps().filter(y => y.amount != null && y.id !== 'aib')){
        const key = `${wsI}.${x.id}`; if (!(S.f.amt && key in S.f.amt)) continue;
        const raw = String(S.f.amt[key]).trim(), old = am[x.id];
        if (!raw){ if (old){ delete am[x.id]; logs.push(`${x.to}: back to the planned ${money(old.p)}`); } continue; }
        const a = Math.round(num(raw) * 100) / 100, p = old ? num(old.p) : Math.round(x.amount * 100) / 100;
        if (old && Math.abs(num(old.a) - a) < .005) continue;
        am[x.id] = {a, p, n: x.id === 'rory' ? 'Rory → Joint' : x.id === 'thiago' ? 'Thiago → Joint' : x.to}; tr[x.id] = true;
        logs.push(`${am[x.id].n}: ${money(a)} sent instead of the planned ${money(p)} (${a >= p ? '+' : '−'}${money(Math.abs(a - p))})`);
      }
      if (!logs.length){ if (!S.cardAmtDone) toast('Nothing changed'); S.cardAmtDone = false; break; }
      S.cardAmtDone = false;
      const body = {...cur, amounts: am, transfers: tr, updatedAt: new Date().toISOString()}; delete body.id; stampTicks(cur, body);
      try { await weekSet(wsI, body); for (const l of logs) await logChange('transfer', `Week of ${weekLabel(pd(wsI))}: ${l}`); for (const k of Object.keys(S.f.amt || {})) if (k.startsWith(wsI + '.')) delete S.f.amt[k]; toast('Real amounts saved'); render(); } catch (er) { writeErr(er); }
      break; }
    case 'payEarly': await payEarly(); await enSync(); break;
    case 'payOpen': S.payOpen = S.payOpen === b.dataset.k ? null : b.dataset.k; S.err = ''; render(); break;
    case 'ppSave': await ppSave(b.dataset.k); await enSync(); break;
    case 'benefitDone': await benefitDone(); break;
    case 'routeDone': await routeDone(b.dataset.id, b.dataset.v === 'typed'); break;
    case 'stepDone': await stepSave(b.dataset.w, b.dataset.id, true); break;
    case 'stepAmt': await stepSave(b.dataset.w, b.dataset.id, false); break;
    case 'tickKey': await tickKey(b.dataset.w, b.dataset.id, b.dataset.v === '1'); break;
    case 'ppQuick': await ppSave(b.dataset.k, true, b.dataset.v); break;
    case 'ppUndo': await ppUndo(b.dataset.id, b.dataset.at); await enSync(); break;
    case 'schLog': { const e = S.cardlog.find(y => y.id === b.dataset.id); if (!e) break; S.f.spend = {date: String(e.at || '').slice(0, 10) || iso(today()), what: e.note || '', amount: String(e.amount), cat: '', paidFrom: 'card', who: '', kind: '', told: '', note: '', sched: e.id}; S.tab = 'today'; S.todayOpen = 'log'; S.err = ''; render(); document.getElementById('f_spend_what')?.scrollIntoView({block: 'center'}); break; }
    case 'schCancel': S.f.spend = {date: iso(today()), what: '', amount: '', cat: '', paidFrom: 'joint', who: '', kind: 'need', told: 'before', note: ''}; S.todayOpen = ''; S.err = ''; render(); break;
    case 'cardWk': await cardWkSave(b.dataset.w, b.dataset.v); break;
    case 'cardWkDel': await cardWkDel(b.dataset.w); break;
    case 'vbLog': await varLog(b.dataset.id); await enSync(); break;
    case 'enRead': await enReadAct(); break;
    case 'enBill': await enBillAct(); break;
    case 'enTariff': await enTariffAct(); break;
    case 'enLink': await enLink(); break;
    case 'enDelRead': await enDelRead(b.dataset.d); break;
    case 'enBillDel': await enBillDel(b.dataset.d); break;
    case 'vbDel': await varDel(b.dataset.id, b.dataset.d); await enSync(); break;
    case 'prApply': await prApply(); break;
    case 'backup': await backupDownload(); break;
    case 'wiseToBill': wiseToBill(b.dataset.id); break;
    case 'prRaise': await prRaise(); break;
    case 'prTop': prTop(); break;
    case 'prepBuy': case 'prepHave': case 'prepUndo': case 'prepBuySave': case 'prepWish': case 'prepDrop': case 'prepMedAdd': case 'prepMedDays': case 'prepMedDaysSave': case 'prepPlanSave': case 'prepAgree': case 'prepCash': case 'prepCompare': await prepAction(a, b); break;
    case 'cmpNew': cmpNewForm(); render(); document.getElementById('cmpPanel')?.scrollIntoView({block: 'start'}); break;
    case 'cmpFromCheck': { const c = S.f.check || {}; cmpNewForm({name: c.what, price: c.price}); S.todayOpen = ''; S.tab = 'plan'; S.sub.plan = 'compare'; render(); window.scrollTo({top: 0}); break; }
    case 'cmpOpen': { const x = S.compare.find(y => y.id === b.dataset.id); if (!x) break; cmpFormFrom(x); render(); document.getElementById('cmpPanel')?.scrollIntoView({block: 'start'}); break; }
    case 'cmpClose': S.f.cmp = null; S.err = ''; S.confirmCmp = null; render(); break;
    case 'cmpPlanAdd': { const f = S.f.cmp; if (!f) break; const k = cmpKey(); S.f['cp_' + k] = {name: '', price: '', per: 'month', covers: f.users || '1', feats: ''}; f.plans.push(k); render(); break; }
    case 'cmpPlanDel': { const f = S.f.cmp; if (!f) break; f.plans = f.plans.filter(k => k !== b.dataset.k); render(); break; }
    case 'cmpRm': { const f = S.f.cmp; if (!f) break; f.rm ||= {}; f.rm[b.dataset.k] = !f.rm[b.dataset.k]; render(); break; }
    case 'cmpSave': await cmpSave(); break;
    case 'cmpDel': await cmpDel(b.dataset.id); break;
    case 'cmpTrialBill': await cmpTrialBill(b.dataset.id); break;
    case 'cmpUse': { const f = S.f.cmp; if (!f) break; f.use ||= {}; f.use[b.dataset.k] = b.dataset.v; render(); break; }
    case 'cmpAsk': await cmpAsk(b.dataset.k); break;
    case 'roryAnswer': await roryAnswer(b.dataset.k, b.dataset.id, b.dataset.v); break;
    case 'wishAskAgain': { if (!needDb()) break; const w = S.wishlist.find(y => y.id === b.dataset.id); if (!w || !wishAskAgainOk(w)) break; const at = new Date().toISOString();
      try { await S.db.doc('wishlist/' + w.id).update({asked: at}); await logChange('decision', `Asked Rory again (wishlist): ${w.what} ${money(w.price)}`, {wish: w.id, step: 'ask', short: `Thiago asks again: ${w.what}, ${money(w.price)}`}); toast('Rory sees it at the top of his report'); } catch (er) { writeErr(er); } break; }
    case 'enSwitchCancel': await enSwitchCancel(); break;
    case 'cmpApply': await cmpApply(b.dataset.k); break;
    case 'cmpUndo': await cmpUndo(b.dataset.id); break;
    case 'cmpTrialCancel': await cmpTrialCancel(b.dataset.id); break;
    case 'prMove': await prMove(); break;
    case 'asSave': asSave(); break;
    case 'asDel': { if (!needDb()) break; const x = S.assets.find(y => y.id === b.dataset.id); if (!x) break; if (S.confirmAs !== x.id){ S.confirmAs = x.id; toast('Click Delete again to remove it.'); break; } S.confirmAs = null; try { await S.db.doc('assets/' + x.id).delete(); await logChange('balance', `Removed ${x.name} (${money(x.value)}) from the balance`); toast('Removed'); } catch (er) { writeErr(er); } break; }
    case 'planSave': planSave(); break;
    case 'planCancel': S.f.plan = null; S.err = ''; render(); break;
    case 'woAsk': case 'woStart': case 'woStop': await woAction(a); break;
    case 'rwUse': case 'rwUndo': if (needDb()) await rwAction(a, b.dataset.id); break;
    case 'brCheck': case 'brCourt': case 'brLetter': case 'brPrice': case 'brPay': await brAction(a, b.dataset.id, b.dataset.k); break;
    case 'brBack': await brBack(); break;
    case 'cheer': await roryCheer(b.dataset.id); break;
    case 'planTog': case 'planRule': case 'planInvest': case 'planExtra': case 'planEfToCard': case 'planCardToEf': await planAction(a, b); break;
    case 'setSave': setSave(); break;
    case 'ntfOn': ntfDo(n => n.on(S.canWrite ? 'Thiago’s phone' : 'Rory’s phone'), st => { S.ntf.state = st; return st === 'on' ? 'Notifications on for this phone' : ''; }); break;
    case 'ntfOff': ntfDo(n => n.off(), st => { S.ntf.state = st; return 'Off for this phone'; }); break;
    case 'ntfTest': ntfDo(n => n.test(), k => k ? 'Sent: it arrives in a few seconds' : 'Turn notifications on for this phone first'); break;
    case 'ntfSave': ntfSave(); break;
    case 'setCancel': S.f.set = null; S.err = ''; render(); break;
  }
});
/* ---------- boot: the app's data layer (app/bridge.js) gives the page its database, who is signed in, files to save and notifications on this phone ---------- */
const appUse = n => window.wbw ? window.wbw.use(n) : Promise.resolve(null);
window.addEventListener('scroll', iosScroll, {passive: true});
render();
(async () => {
  const db = await appUse('db');
  if (!db){ S.noDb = true; render(); return; }
  S.db = db;
  appUse('user').then(async u => { S.canWrite = await u.can('data.write'); S.canAnswer = !S.canWrite && await u.can('answer.own'); render(); });   // Rory's own account only reads, and answers Thiago's questions
  appUse('notify').then(ntfLoad);
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; sched(); if (S.ntf) S.ntf.api.state().then(st => { if (S.ntf && st !== S.ntf.state){ S.ntf.state = st; render(); } }).catch(() => {}); });   // back on the screen: drawn again (the day may have changed), and the iPhone's Settings may have too
  const onErr = e => console.warn(e);
  for (const [id, key] of Object.entries({settings: 'settings', plan: 'plan', facts: 'facts', energy: 'energy', prep: 'prepCfg', brazil: 'brazilCfg', advice: 'advice', health: 'health', weather: 'weather', watch: 'watch'})) db.doc('config/' + id).onSnapshot(s => { S[key] = s.exists ? {...s.data()} : {}; S.got[key] = true; sched(); }, onErr);
  for (const name of DATA_COLLS){
    db.collection(name).onSnapshot(q => {
      const arr = q.docs.map(d => ({id: d.id, ...d.data()}));
      S[name] = name === 'weeks' ? {...Object.fromEntries(arr.map(w => [w.id, w])), ...weekSaving} : arr;
      S.got[name] = true; sched();
    }, onErr);
  }
  let wasNarrow = narrowScreen(); window.addEventListener('resize', () => { const n = narrowScreen(); if (n !== wasNarrow){ wasNarrow = n; sched(); } else tabMark(); });
  setInterval(() => { if (S.tab === 'today' && !document.activeElement?.matches('input,textarea,select')) sched(); }, 60000);
})();
