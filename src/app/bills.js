/* ==== every bill: when it leaves, what it costs, its Vault, the bill form, paying one ahead ==== */
/* ---------- a bill's rhythm, in words and in dates ---------- */
const FREQ = {
  monthly:{label:'Monthly'}, bimonthly:{label:'Every 2 months', m:2}, quarterly:{label:'Every 3 months', m:3},
  annual:{label:'Yearly', m:12}, weekly:{label:'Weekly', d:7}, ndays:{label:'Every N days'}, instal:{label:'In payments'}
};
const BILL_CATS = [
  ['Debt & finance',   /financ|loan|credit|klarna|paypal|instal|humm|repay|overdraft/i],
  ['Insurance',        /insur|assurance|\bvhi\b|\blaya\b|irish life|\bcover\b/i],
  ['Pension & savings',/pension|saving|invest|\bprsa\b/i],
  ['Housing',          /mortgage|\brent\b|management|mgmt|\blpt\b|property tax|household charge/i],
  ['Utilities',        /electric|energy|\bgas\b|water|\bbins?\b|waste|heating|\boil\b|\besb\b|bord g/i],
  ['Phone & internet', /broadband|internet|wi-?fi|fibre|mobile|phone|\bthree\b|vodafone|\beir\b|virgin|gomo|\b48\b/i],
  ['TV & streaming',   /\bsky\b|tv licen|netflix|youtube|prime|disney|apple music|spotify|now tv|apple tv|paramount|deezer|tidal|\bhbo\b|\bmax\b/i],
  ['Gaming',           /xbox|game ?pass|geforce|playstation|ps plus|\bpsn\b|nintendo|steam|ea play|ubisoft/i],
  ['Apps & cloud',     /icloud|google one|dropbox|claude|chatgpt|openai|navigraph|adobe|microsoft|office|notion|procreate|canva|duolingo|\bvpn\b/i],
  ['Health',           /psycholog|therap|doctor|\bgp\b|dentist|pharmac|physio|counsel|clinic|\bgym\b|medic/i],
  ['Going out',        /omniplex|cinema|odeon|\bimc\b|theatre|concert/i],
  ['Transport',        /\bleap|\bbus\b|train|\bluas\b|irish rail|fuel|petrol|diesel|\bcar\b|toll|taxi|parking|\bnct\b|motor tax/i],
  ['Drinks',           /\bwine\b|vodka|\bbeer\b|\bdrinks?\b|off.?licen/i],
  ['Groceries',        /grocer|\bshop\b|aldi|lidl|tesco|dunnes|supervalu|\bfood\b/i],
  ['Cigarettes',       /cigar|tobacco|smok|vape/i],
  ['Home & security',  /\bring\b|alarm|security|doorbell|appliance|repair|cleaning/i]
];
const BILL_CAT_NAMES = BILL_CATS.map(c => c[0]).concat('Other');
/* when money is short, the bills are protected in this order (Thiago, 20 Dec 2026): a bill's own priority, else its category's */
const PRIO = {1: 'Home', 2: 'Essentials', 3: 'Debts', 4: 'Health', 5: 'Subscriptions'};
const PRIO_CAT = {Housing: 1, Utilities: 2, Insurance: 2, 'Phone & internet': 2, 'Debt & finance': 3, 'Pension & savings': 3, Health: 4};
const billPrio = b => num(b.prio) >= 1 && num(b.prio) <= 5 ? num(b.prio) : PRIO_CAT[b.cat && b.cat !== 'auto' ? b.cat : autoCat(b.name)] || 5;
function autoCat(name){ const n = String(name || ''); for (const [c, re] of BILL_CATS) if (re.test(n)) return c; return null; }
const billCat = b => b.cat || autoCat(b.name) || 'Other';
function freqText(b){
  if (b.freq === 'ndays') return `Every ${num(b.everyDays) || '?'} days`;
  if (b.freq === 'instal'){ const c = instCycleNow(b); return c ? `${money(c.total).replace('.00', '')} in ${num(c.n)} payment${num(c.n) === 1 ? '' : 's'} from ${fMY.format(pd(c.first))}` : 'In payments'; }
  return FREQ[b.freq]?.label || b.freq;
}
function dueText(b){
  if (b.freq === 'monthly') return `Day ${num(b.dueDay) || '?'}`;
  if (b.freq === 'instal'){ const n = instList(b).find(x => x.d >= today()); return n ? `Next ${dshort(n.d)} (${n.k}/${n.n})` : 'All paid'; }
  const a = pd(b.anchor); if (!a) return '—';
  if (b.freq === 'annual') return fD.format(a);
  const n = nextDue(b); return n ? `Next ${dshort(n)}` : '—';
}
function monthlyEq(b){
  { const u = b._until || (!b._view && b.endsOn); if (u && u <= iso(today())) return 0; }   // an earlier way of paying it, or a bill that has ended: over
  const a = num(b.amount);
  switch (b.freq){
    case 'monthly': return a; case 'bimonthly': return a/2; case 'quarterly': return a/3; case 'annual': return a/12;
    case 'weekly': return a*52/12; case 'ndays': return a*365.25/12/Math.max(1, num(b.everyDays) || 1);
    case 'instal': { const t = today(), x = instList(b).find(y => y.d >= addDays(t, -27) && y.d <= addDays(t, 31)); return x ? x.amount : 0; }   // what it takes a month while its payments run (or are about to start); nothing once they end
  } return a;
}
const weeklyEq = b => monthlyEq(b) * 12 / 52;
function occurrences(b, a, z){
  const out = []; if (b.active === false) return out;
  if (b._view && (b._from || b._until)){ const o = occurrences({...b, _view: false, _from: null, _until: null, was: null, startsOn: null, endsOn: null}, a, z); return o.filter(d => (!b._from || iso(d) >= b._from) && (!b._until || iso(d) < b._until)); }
  if (!b._view && ((b.was && b.was.length) || b.startsOn || b.endsOn)) return billViews(b).flatMap(v => occurrences(v, a, z)).sort((x, y) => x - y);
  if (b.freq === 'instal') return instList(b).map(x => x.d).filter(d => d >= a && d <= z);
  if (b.freq === 'monthly'){
    const dd = Math.max(1, Math.min(31, Math.round(num(b.dueDay)) || 1));
    const span = (z.getFullYear() - a.getFullYear()) * 12 + z.getMonth() - a.getMonth() + 3;
    for (let i = -1; i < span; i++){
      const m = a.getMonth() + i, y = a.getFullYear() + Math.floor(m/12), mm = ((m % 12) + 12) % 12;
      const dt = new Date(y, mm, Math.min(dd, dim(y, mm)));
      if (dt >= a && dt <= z) out.push(dt);
    }
    return out;
  }
  const A = pd(b.anchor); if (!A) return out;
  const step = FREQ[b.freq]?.m || {yearly: 12, year: 12, annually: 12}[b.freq];
  if (!step && b.freq !== 'weekly' && b.freq !== 'ndays') return out;   // an unknown frequency never turns into a daily bill
  if (step){
    const md = (a.getFullYear() - A.getFullYear()) * 12 + (a.getMonth() - A.getMonth());
    for (let k = Math.floor(md/step) - 1, g = 0; g < 400; k++, g++){
      const dt = addMonthsClamp(A, k*step); if (dt > z) break; if (dt >= a) out.push(dt);
    }
    return out;
  }
  const sd = b.freq === 'weekly' ? 7 : Math.max(1, Math.round(num(b.everyDays)) || 1);
  for (let k = Math.floor(dayDiff(A, a)/sd) - 1, g = 0; g < 2000; k++, g++){
    const dt = addDays(A, k*sd); if (dt > z) break; if (dt >= a) out.push(dt);
  }
  return out;
}
function nextDue(b){ const t = today(); return occurrences(b, t, addDays(t, 800)).find(d => !histAt(b, d)) || null; }   // the next payment still to make: one already paid early is behind us
/* bills paid in instalments: an amount for a period (a year's management fee, a one-off) split into 1 to 12 monthly payments; every period keeps its own amount */
const instCycles = b => (b.cycles || []).filter(c => pd(c.first) && num(c.total) > 0 && num(c.n) >= 1).slice().sort((x, y) => x.first.localeCompare(y.first));
function instList(b){   // every payment of every period: {d, amount, k, n, c}
  const out = [];
  for (const c of instCycles(b)){
    const n = Math.max(1, Math.min(12, Math.round(num(c.n)))), tot = Math.round(num(c.total) * 100) / 100, base = Math.floor(tot / n * 100) / 100;
    for (let k = 0; k < n; k++) out.push({d: addMonthsClamp(pd(c.first), k), amount: k === n - 1 ? Math.round((tot - base * (n - 1)) * 100) / 100 : base, k: k + 1, n, c});
  }
  return out;
}
function instAt(b, d){ if (!d) return null; const di = iso(d); return instList(b).find(x => iso(x.d) === di) || null; }
function instCycleNow(b){ const L = instList(b), t = today(); const x = L.find(y => y.d >= t) || L[L.length - 1]; return x ? x.c : null; }   // the period being paid now, or the next one
function instMonth(b, m0){ const a = monthStart(m0), z = monthEnd(m0); return instList(b).filter(x => x.d >= a && x.d <= z).reduce((t, x) => t + x.amount, 0); }
function instStatus(b){   // where the current period stands: paid so far, what's left, the last payment
  const c = instCycleNow(b); if (!c) return null;
  const t = today(), mine = instList(b).filter(x => x.c === c);
  const isPaid = x => !!histAt(b, x.d) || (autoBill(b) && x.d < t);
  const paid = mine.filter(isPaid), left = mine.filter(x => !isPaid(x));
  const later = instList(b).some(x => x.c !== c && x.d > mine[mine.length - 1].d);
  return {c, n: mine.length, paid: paid.length, left: left.reduce((s2, x) => s2 + occAmount(b, x.d), 0), next: left[0] || null, last: mine[mine.length - 1], done: !left.length, later};
}
const occName = (b, d) => { if (!b || b.freq !== 'instal') return b ? b.name : ''; const x = instAt(b, d); return x ? `${b.name} ${x.k}/${x.n}` : b.name; };   // "Management fees 3/12"
/* ---------- derived numbers ---------- */
const st = () => S.settings || {};
function billViews(b){   // a bill whose payment method or day changed keeps its old schedule for the payments before the change
  const W = (b.was || []).filter(w => pd(w.until) && w.old).sort((x, y) => x.until.localeCompare(y.until));
  const S0 = pd(b.startsOn) ? b.startsOn : null, E0 = pd(b.endsOn) ? b.endsOn : null;   // a bill that starts or ends on a date (a plan chosen in Compare, and the bills it replaces)
  if (!W.length) return S0 || E0 ? [{...b, _view: true, _from: S0, _until: E0}] : [b];
  const out = []; let from = S0;
  for (const w of W){ out.push({...b, ...w.old, _view: true, _seg: true, _from: from, _until: w.until}); from = w.until; }
  out.push({...b, _view: true, _from: from, _until: E0});
  return out;
}
const activeBills = () => S.bills.filter(b => b.active !== false).map(b => billViews(b).pop());   // each bill as it is now
const billsTimeline = () => once('billsTimeline', () => S.bills.flatMap(billViews));   // each bill as it was on every date: for payments in the past; a paused bill has nothing to come, but what it already paid stays paid
const billOff = b => b.active === false || (pd(b.endsOn) && b.endsOn <= iso(today()));   // paused, or ended from a date
function spanText(b){ const t = iso(today()), a = pd(b.startsOn) && b.startsOn > t ? `Starts ${dshort(pd(b.startsOn))}` : '', z = pd(b.endsOn) ? `${b.endsOn <= t ? 'Ended' : 'Ends'} ${dshort(pd(b.endsOn))}` : ''; return [a, z].filter(Boolean).join(' · '); }
function wasText(b){ const W = (b.was || []).filter(w => pd(w.until) && w.old).sort((x, y) => x.until.localeCompare(y.until)); if (!W.length) return spanText(b); const w = W[W.length - 1], o = {...b, ...w.old};
  return [`Until ${dshort(pd(w.until))}: ${ACC[o.account]?.short || o.account}${o.freq === 'monthly' ? `, day ${num(o.dueDay)}` : pd(o.anchor) ? `, ${dshort(pd(o.anchor))}` : ''}`, spanText(b)].filter(Boolean).join(' · '); }
function accountNeed(acc){
  return activeBills().filter(b => b.account === acc && !b.vault).reduce((s, b) => s + weeklyEq(b), 0)
    + S.loans.filter(l => (l.paidFrom || 'bills') === acc).reduce((s, l) => s + loanWeekly(l), 0)
    + S.klarna.filter(p => p.paidFrom === acc).reduce((s, p) => s + klarnaWeekly(p), 0);
}
function billsInRange(a, z){
  const out = [];
  for (const b of billsTimeline()) for (const o of billDays(b, a, z)) out.push({d: o.d, b, bd: o.due, amt: o.amt});   // the day its money leaves; bd: its due day
  for (const e of S.cardlog) if (e.type === 'scheduled'){ const d = pd(e.date); if (d && d >= a && d <= z) out.push({d, card: e}); }
  for (const k of S.klarna.flatMap(klarnaInst)) if (k.d >= a && k.d <= z) out.push({d: k.d, kl: k});
  for (const k of S.loans.flatMap(loanInst)) if (k.d >= a && k.d <= z) out.push({d: k.d, ln: k});
  const cc = cardCycles(); if (cc) for (const c of cc.list) if (c.D && c.D >= a && c.D <= z) out.push({d: c.D, due: c});
  return out.sort((x, y) => x.d - y.d);
}
const itemAmt = it => it.due ? 0 : it.kl ? it.kl.amount : it.ln ? it.ln.amount : it.card ? num(it.card.amount) : it.amt;
const itemPaid = it => !!(it && it.b && it.bd && histAt(it.b, it.bd));   // a bill already confirmed in Pay for that date
const itemName = it => it.due ? 'AIB card payment due' : it.kl ? klarnaLabel(it.kl) : it.ln ? loanLabel(it.ln) : it.card ? (it.card.note || 'card charge') : occName(it.b, it.bd);
/* ---------- one Vault for all future bills ---------- */
const VAULT_ONE = 'Bills Ahead';
const vaultOne = () => (st().vaultMode || 'one') === 'one';
const vaultLabel = b => vaultOne() ? `Vault · ${VAULT_ONE}` : `Vault · ${b.name}`;
function vaultShare(b){ const all = vaultBills(), tot = all.reduce((t, x) => t + weeklyEq(x), 0); return tot > 0 ? weeklyEq(b) / tot : 0; }
function vaultBills(){ return activeBills().filter(b => b.vault); }
const vaultOutDay = (b, d) => addDays(d, b.account === 'nubank' || b.account === 'card' ? -3 : -1);   // the day a bill's money leaves its Vault: through Wise or to the card 3 days before, to its account the day before
function vaultPays(ws, out){ let n = 0; for (let w = ws; cardPayday(w) <= out; w = addDays(w, 7)) n++; return n; }   // the weekly transfers that land by then, this week's included
const vaultAmt = (b, d) => { const a = occAmount(b, d), last = b.account === 'nubank' ? billHist(b).pop() : null; return last ? Math.max(a, num(last.amount)) : a; };   // abroad: what the last transfer really cost (exchange rate and fee), never less than the bill
function periodWeeks(b){ const m = FREQ[b.freq]?.m; if (m) return m * 52 / 12; if (b.freq === 'weekly') return 1; if (b.freq === 'ndays') return Math.max(1, num(b.everyDays)) / 7; return 52 / 12; }
function vaultIn(b, afterStamp, beforeDay){   // confirmed money into this bill's part of the Vaults: ticked transfers, at their real amounts
  const until = iso(today()), eachId = 'vault-' + b.id; let t = 0;
  for (const [wsI, w] of Object.entries(S.weeks)){
    const tr = w.transfers || {}, am = w.amounts || {}, at = w.transfersAt || {}, sp = w.vaultSplit || null;
    for (const id of ['vaults', eachId]){
      if (!tr[id]) continue;
      const stamp = at[id] || `${iso(cardPayday(pd(wsI)))}T12:00:00`, day = stamp.slice(0, 10);
      if (afterStamp && !(stamp > afterStamp)) continue;
      if (day > until || (beforeDay && day >= beforeDay)) continue;
      const real = am[id] && has(am[id].a) ? num(am[id].a) : null;
      if (id === eachId) t += real != null ? real : sp && sp[b.id] != null ? num(sp[b.id]) : Math.ceil(weeklyEq(b) - .001);
      else {
        const tot = sp ? Object.values(sp).reduce((x, v) => x + num(v), 0) : 0;
        const share = sp ? (tot > 0 ? num(sp[b.id] || 0) / tot : 0) : vaultShare(b);
        const amt = real != null ? real : sp ? tot : am[id] && has(am[id].p) ? num(am[id].p) : vaultBills().reduce((x, y) => x + Math.ceil(weeklyEq(y) - .001), 0);
        t += amt * share;
      }
    }
  }
  for (const m of S.moves){   // money moved into the Vault by hand is shared like the weekly transfer; money taken out for something else comes off every bill's part
    if (m.to !== 'vaults' && !(m.from === 'vaults' && !m.bill)) continue;
    const stamp = mvStamp(m);
    if (afterStamp && !(stamp > afterStamp)) continue;
    if (m.date > until || (beforeDay && m.date >= beforeDay)) continue;
    t += (m.to === 'vaults' ? 1 : -1) * num(m.amount) * vaultShare(b);
  }
  return Math.round(t * 100) / 100;
}
function vaultStatus(b){
  const t = today(), ws = weekStartOf(t), steady = weeklyEq(b), next = nextDue(b), amt = vaultAmt(b, next);   // next: the one still to pay (one paid early is behind us)
  const created = b.createdAt ? pd(String(b.createdAt).slice(0, 10)) : null, s0 = pd(st().startedOn);
  const prev = occurrences(b, addDays(t, -400), next ? addDays(next, -1) : addDays(t, -1)).pop() || null, paid = prev && histAt(b, prev), prevOn = paid ? pd(paid.date) : prev;   // the last payment, and the day its money left
  const start = [s0, created].filter(Boolean).sort((x, y) => y - x)[0] || null;
  let base = 0, baseDay = start, stamp = start ? `${iso(addDays(start, -1))}T23:59:59` : null;
  if (has(b.saved) && pd(b.savedOn)){ base = num(b.saved); baseDay = pd(b.savedOn); stamp = b.savedAt || `${b.savedOn}T00:00:00`; }
  if (prev && (!created || prevOn >= created) && (!baseDay || prevOn > baseDay || (paid && paid.out && paid.out > stamp))){ base = paid && paid.held != null ? Math.max(0, num(paid.held) - num(paid.amount)) : 0; baseDay = prevOn; stamp = (paid && paid.out) || `${iso(prevOn)}T00:00:00`; }
  const cap = v => Math.max(0, Math.min(amt, v));
  const est = cap(base + vaultIn(b, stamp));
  const weeksLeft = next ? Math.max(1, dayDiff(t, next) / 7) : null;
  const need = Math.max(0, amt - est);
  const normal = Math.ceil(steady - 0.001);
  const out = next ? vaultOutDay(b, next) : null, pays = out ? vaultPays(ws, out) : null;   // the paydays from this week's to the day its money leaves the Vault: all of it is there by then
  const tr = (S.weeks[iso(ws)] || {}).transfers || {}, left = pays == null ? null : Math.max(0, pays - (tr.vaults || tr['vault-' + b.id] ? 1 : 0));   // the ones still to come (this week's, if it isn't sent yet)
  const weekly = left == null ? normal : left > 0 ? Math.ceil(Math.max(0, amt - est) / left - 0.001) : 0;   // from what's really in it now: money taken out mid-week is made up too
  const atOut = left == null ? null : Math.round((est + weekly * left) * 100) / 100;   // what it will hold the day it leaves
  const pw = periodWeeks(b);
  const target = weeksLeft == null ? null : Math.max(0, Math.min(amt, amt * (1 - weeksLeft / pw)));
  return {est, need, weeksLeft, weekly: Math.max(0, weekly), steady, normal, next, amt, out, pays, atOut, known: true, behind: weekly > normal, target, pct: !amt ? null : Math.min(1, est / amt)};
}
function vaultWeekBox(){   // confirm this week's Vault transfer, and the money that has to come out before a bill
  const t = today(), ws = weekStartOf(t), wsI = iso(ws), w = S.weeks[wsI] || {}, tr = w.transfers || {}, am = w.amounts || {};
  const steps = stepsFor(ws).filter(x => x.id === 'vaults' || x.id.startsWith('vault-')), cp = cardPayday(ws);
  const rows = steps.map(x => { const k = `vs:${wsI}:${x.id}`, real = am[x.id] && has(am[x.id].a) ? num(am[x.id].a) : null;
    return `<div class="vweek"><div><b>This week: ${money(x.amount)}</b><br><small class="mut">Joint account → ${esc(x.to.replace('Vault · ', 'Vault “') + (x.to.startsWith('Vault · ') ? '”' : ''))}</small><br><small class="mut">${tr[x.id] ? `✓ Done${(w.transfersAt || {})[x.id] ? ` on ${dshort(pd(w.transfersAt[x.id].slice(0, 10)))}` : ''}${real != null ? ` · ${money(real)} sent` : ''}` : cp > t ? `Send it on ${fWD.format(cp)}, once both paydays are in.` : 'Not confirmed yet.'}</small></div>
      ${S.canWrite ? (tr[x.id] ? `<button class="linkbtn" data-act="tickKey" data-w="${wsI}" data-id="${esc(x.id)}" data-v="0">Undo</button>` : `<div class="actions"><button class="btn small strong" data-act="stepDone" data-w="${wsI}" data-id="${esc(x.id)}">✓ Done, ${money(x.amount)} sent</button><button class="btn small${S.payOpen === k ? ' on' : ''}" data-act="payOpen" data-k="${esc(k)}">${S.payOpen === k ? 'Close' : 'A different amount'}</button></div>`) : ''}
      ${S.payOpen === k && !tr[x.id] ? `<div class="payform fullrow">${stepForm(wsI, x)}</div>` : ''}</div>`; }).join('');
  const mv = dueMoves(addDays(t, -14), 41).filter(m => m.b.vault && (!moveDone(m) || m.sendBy >= addDays(t, -3)));
  const mrows = mv.map(m => { const done = moveDone(m), ready = m.sendBy <= t;
    return `<div class="vweek"><div><b>${money(m.amount)} for ${esc(m.b.name)}</b><br><small class="mut">${esc(m.from)} → ${esc(m.to)}</small><br><small class="${!done && m.sendBy < t ? 'neg' : 'mut'}">${done ? '✓ Done' : m.abroad ? `Send through Wise on ${fWD.format(m.sendBy)} ${dshort(m.sendBy)} (logged in Pay that day)` : `${ready ? 'Move it' : 'Move it on'} ${fWD.format(m.sendBy)} ${dshort(m.sendBy)}, the day before it’s due`}</small></div>
      ${S.canWrite && !m.abroad ? (done ? `<button class="linkbtn" data-act="tickKey" data-w="${m.w}" data-id="${esc(m.id)}" data-v="0">Undo</button>` : ready ? `<button class="btn small strong" data-act="tickKey" data-w="${m.w}" data-id="${esc(m.id)}" data-v="1">✓ Done, moved</button>` : '<span class="chip idle">Not yet</span>') : ''}</div>`; }).join('');
  return `<div class="vbox">${rows}${mrows ? `<h3 class="mt10">Money coming out of the Vault</h3>${mrows}` : ''}</div>`;
}
/* ---------- bills that change every time (electricity, gas) ---------- */
const billHist = b => (b.history || []).filter(h => pd(h.date) && num(h.amount) > 0).slice().sort((x, y) => x.date.localeCompare(y.date));
function histAt(b, d){   // the real amount logged for the bill due on day d: the entry made for that due date, or the closest one around it
  if (!b || !d) return null;
  const h = billHist(b), k = iso(d), ex = h.find(x => x.due === k); if (ex) return ex;
  const tol = Math.min(10, Math.max(2, Math.floor(periodWeeks(b) * 7 / 2) - 1));
  return h.filter(x => Math.abs(dayDiff(pd(x.due || x.date), d)) <= tol).sort((x, y) => Math.abs(dayDiff(pd(x.due || x.date), d)) - Math.abs(dayDiff(pd(y.due || y.date), d)))[0] || null;
}
const occAmount = (b, d) => { const h = histAt(b, d); if (h) return num(h.amount); if (b.freq === 'instal'){ const x = instAt(b, d); if (x) return x.amount; } return num(b.amount); };
function varEstimate(b, next){
  if (b && b.id === EN().billId && enOn()){ const TG = enTarget(b); return {est: TG.amount, avg: TG.amount, ly: null, n: billHist(b).length, how: TG.real ? 'the real bill' : 'the forecast from the weekly kWh readings (Money → Electricity), rounded up to €5'}; }
  const h = billHist(b); if (!h.length) return {est: num(b.amount), n: 0, how: 'your own guess, until the first real bill is logged'};
  const last3 = h.slice(-3), avg = last3.reduce((a, x) => a + num(x.amount), 0) / last3.length;
  const nx = next || nextDue(b), ly = nx ? h.filter(x => Math.abs(dayDiff(addDays(pd(x.date), 365), nx)) <= 45).pop() : null;
  const base = Math.max(avg, ly ? num(ly.amount) : 0);
  return {est: Math.ceil(base / 5) * 5, avg, ly, n: h.length,
    how: ly && num(ly.amount) > avg ? `the same bill last year (${money(ly.amount)}), because it was higher than the recent average (${money(avg)})` : `the average of the last ${last3.length} bill${last3.length > 1 ? 's' : ''} (${money(avg)}), rounded up to the next €5`};
}
function varTodos(){
  const t = today(), out = [];
  for (const b of activeBills().filter(x => x.variable && x.id !== EN().billId)){
    const occ = occurrences(b, addDays(t, -21), addDays(t, 21));
    for (const d of occ){
      if (histAt(b, d)) continue;
      if (payOn(b, d) <= t && d >= payFrom()) continue;   // its day has come: it's in Pay
      if (d < t) out.push({st: 'warn', txt: `${b.name} was due around ${dshort(d)}. Log what it really cost, so its Vault and the estimate stay right.`});
      else out.push({st: 'idle', txt: `${b.name} is due around ${dshort(d)} (about ${money(b.amount)}). When the bill arrives, log the real amount.`});
    }
  }
  return out;
}
function varPanel(){
  const eb = enBill(), list = activeBills().filter(b => b.variable && b.id !== EN().billId);
  const ep = eb ? (() => { const TG = enTarget(), F = enForecast(); return `<section class="panel"><header><h2>${esc(eb.name)}</h2><span class="mono">${TG.real ? '' : '≈ '}${money(eb.amount)} · ${dshort(pd(eb.anchor) || TG.on)} · from the readings</span></header><p class="mut fs90">${TG.real ? `The real bill is in: ${money(TG.amount)}, taken ${dlong(TG.on)}.` : `Forecast ${money(F.cost)} from the weekly kWh readings (${enPct(F.pctBill)} on the last bill), rounded up to €5.`} Its amount and date update themselves.</p><div class="actions"><button class="btn" data-act="sub" data-k="money" data-v="energy">Open Electricity</button></div></section>`; })() : '';
  if (!list.length) return ep;
  return ep + list.map(b => {
    const h = billHist(b), nx = nextDue(b), vs = b.vault ? vaultStatus(b) : null, upcoming = nx ? histAt(b, nx) : null;
    const nx2 = upcoming ? occurrences(b, addDays(nx, 11), addDays(nx, 400))[0] || null : nx, e = varEstimate(b, nx2);
    const f = (S.f.vb || {})[b.id] || {};
    const rows = h.slice(-8).map(x => ({label: new Intl.DateTimeFormat('en-IE', {month: 'short', year: 'numeric'}).format(pd(x.date)), v: num(x.amount), c: 'var(--s1)', sub: x.held != null && num(x.held) > 0 ? (num(x.held) >= num(x.amount) ? `${money(num(x.held) - num(x.amount)).replace('.00', '')} left in the Vault` : `${money(num(x.amount) - num(x.held)).replace('.00', '')} more than saved`) : ''}));
    const last = h[h.length - 1];
    return `<section class="panel"><header><h2>${esc(b.name)}</h2><span class="mono">${upcoming ? `next ${money(upcoming.amount)} · ${dshort(pd(upcoming.date))}` : `next about ${money(e.est)}${nx ? ` · ${dshort(nx)}` : ''}`}</span></header>
      <div class="gtiles three">
        <div class="gt"><span class="label">Next bill</span><b>${upcoming ? money(upcoming.amount) : `≈ ${money(b.amount)}`}</b><small>${upcoming ? `real amount, taken ${dlong(pd(upcoming.date))}` : nx ? `estimate, around ${dlong(nx)}` : 'set the date in the bill'}</small></div>
        <div class="gt"><span class="label">Latest logged</span><b>${last ? money(last.amount) : '—'}</b><small>${last ? dlong(pd(last.date)) : 'none logged yet'}</small></div>
        <div class="gt"><span class="label">Vault</span><b>${vs ? (vs.known ? money(vs.est) : '—') : 'No Vault'}</b><small>${vs ? `saving ${money(vs.weekly)} a week` : 'Tick “Save for it in a Vault” on the bill'}</small></div></div>
      <p class="mut fs90">${upcoming && nx2 ? `The bill after that (around ${dlong(nx2)}) is estimated at <b>${money(e.est)}</b>: ` : 'The estimate is '}${esc(e.how)}. It updates itself every time you log a real bill, and so do the Vault, the weekly transfer, the budget and the report.</p>
      ${rows.length ? `<h3>The last bills</h3>${hbarsHTML(rows)}` : '<p class="mut">No real bills logged yet. Add the last few from the supplier’s app or your statements: the more history, the better the estimate (winter bills are higher, and the system uses last year’s to prepare).</p>'}
      ${S.canWrite ? `<div class="formbox"><h3>Log a real bill</h3><p class="mut fs90">When the bill arrives, enter the amount and the date it will be taken. Older bills can go in too.</p>
        <div class="form">${field('vbf', `${b.id}_amount`, 'Amount on the bill (€)', {money: true, ph: String(Math.round(num(b.amount)))})}${field('vbf', `${b.id}_date`, 'Date it is (or was) taken', {type: 'date'})}</div>
        ${(() => { const amt = num((S.f.vbf || {})[`${b.id}_amount`]), dt = pd((S.f.vbf || {})[`${b.id}_date`]); if (!(amt > 0) || !dt || !vs || dt < addDays(today(), -20)) return ''; const held = num(b.amount);
          return `<p class="tip">${amt <= held ? `The Vault will have about ${money(held)}: move <b>${money(amt)}</b> to the Bills Pocket the day before, and <b>${money(held - amt)}</b> stays in the Vault for the next one.` : `That’s <b>${money(amt - held)}</b> more than the Vault will have. Move the whole Vault (about ${money(held)}) to the Bills Pocket the day before; its buffer covers the rest. The weekly Vault amount goes up to match.`}</p>`; })()}
        ${formEnd(S.errAt === 'vb' + b.id, 'vbLog', 'Log this bill', ` data-id="${esc(b.id)}"`)}
        ${h.length ? `<details><summary>Every bill logged (${h.length})</summary><div class="ledger">${h.slice().reverse().map(x => `<div class="lrow"><span class="d">${dshort(pd(x.date))}</span><span class="n">${money(x.amount)} <small>${new Intl.DateTimeFormat('en-IE', {year: 'numeric'}).format(pd(x.date))}</small></span><span class="a"><button class="btn small danger" data-act="vbDel" data-id="${esc(b.id)}" data-d="${esc(x.date)}">Delete</button></span></div>`).join('')}</div></details>` : ''}</div>` : ''}
    </section>`;
  }).join('');
}
async function varLog(id, extra = {}){
  const b = S.bills.find(x => x.id === id); if (!b) return;
  const v = S.f.vbf || {}, amt = Math.round(num(v[`${id}_amount`]) * 100) / 100, date = v[`${id}_date`];
  S.errAt = 'vb' + id;
  if (!(amt > 0)) return (S.err = 'Enter the amount on the bill.', render());
  if (!pd(date)) return (S.err = 'Pick the date it is or was taken.', render());
  if (!needDb()) return; S.err = '';
  const recent = pd(date) >= addDays(today(), -20);
  const entry = {date, amount: amt, ...extra, at: new Date().toISOString()};
  if (recent && b.vault) entry.held = num(b.amount);          // what the Vault was saving towards for this bill
  const hist = billHist(b).filter(x => extra.due && x.due ? x.due !== extra.due : Math.abs(dayDiff(pd(x.date), pd(date))) > 10).concat([entry]).sort((x, y) => x.date.localeCompare(y.date));
  const isLatest = hist[hist.length - 1] === entry;
  const patch = {history: hist, updatedAt: new Date().toISOString()}, learn = chargeLearned(b, hist); if (learn) patch.charge = learn;
  if (isLatest && pd(date) >= addDays(today(), -60) && b.freq !== 'monthly' && !(extra.due && date < extra.due) && !occurrences(b, addDays(pd(date), -3), addDays(pd(date), 3)).length) patch.anchor = date;   // the cycle follows the real dates (one paid ahead doesn't move it)
  const after = {...b, ...patch};
  const nextAfter = occurrences(after, addDays(pd(date), 11), addDays(pd(date), 400))[0] || null;
  const est = varEstimate(after, nextAfter).est;
  patch.amount = est;
  if (id === EN().billId && enOn()) patch.anchor = iso(enTarget(after).on);   // electricity: the next date comes from the forecast
  try {
    await S.db.doc('bills/' + id).update(patch);
    if (learn) await chargeLog(b, learn);
    const diff = entry.held != null ? (amt <= entry.held ? ` ${money(entry.held - amt)} stays in the Vault for the next one.` : ` ${money(amt - entry.held)} more than the Vault was saving; the Bills Pocket buffer covers it.`) : '';
    await logChange('bill', `${b.name}: real bill ${money(amt)}, taken ${dshort(pd(date))}${num(b.amount) ? ` (estimate was ${money(b.amount)})` : ''}.${diff} Next estimate: ${money(est)}.`, {tell: ''});
    delete v[`${id}_amount`]; delete v[`${id}_date`]; toast('Bill logged'); render();
  } catch (er) { writeErr(er); }
}
async function varDel(id, date){
  const b = S.bills.find(x => x.id === id); if (!b || !needDb()) return;
  const key = id + date; if (S.confirmVb !== key){ S.confirmVb = key; toast('Click Delete again to remove that bill.'); return; } S.confirmVb = null;
  const hist = billHist(b).filter(x => x.date !== date), est = varEstimate({...b, history: hist}).est, enA = id === EN().billId && enOn() ? {anchor: iso(enTarget({...b, history: hist}).on)} : {};
  try { await S.db.doc('bills/' + id).update({history: hist, amount: hist.length ? est : num(b.amount), ...enA, updatedAt: new Date().toISOString()}); await logChange('bill', `${b.name}: removed the bill of ${dshort(pd(date))}`, {tell: 'edits'}); toast('Removed'); } catch (er) { writeErr(er); }
}
/* ---------- a bill paid early (or late) by hand: its money leaves on the day it was really paid ---------- */
/* a payment logged is a fact: it counts once, for the due day it's for, on the day it was really paid, at its real amount; the schedule only speaks for the payments nobody logged yet.
   out: the moment a payment made by hand left the account, so it counts after the money check done before it and not after the one that already saw it */
function billPays(b){ return billHist(b).map(h => ({d: pd(h.date), due: pd(h.due) || pd(h.date), amt: num(h.amount), out: h.out || null})).filter(p => (!b._from || iso(p.due) >= b._from) && (!b._until || iso(p.due) < b._until)); }
const billOpen = (b, a, z) => occurrences(b, a, z).filter(d => !histAt(b, d)).map(d => ({d: billLeaves(b, d), due: d, amt: occAmount(b, d), out: null}));   // not logged yet: expected on its due day, or the next working day for a working-days bill
const billDays = (b, a, z) => billPays(b).concat(billOpen(b, addDays(a, -5), z)).filter(o => o.d >= a && o.d <= z).sort((p, q) => p.d - q.d);   // the days a bill's money leaves between a and z
const billDues = (b, a, z) => billPays(b).filter(o => o.due >= a && o.due <= z).concat(billOpen(b, a, z)).sort((p, q) => p.due - q.due);   // the payments that belong to the days between a and z, whenever they're paid: a month closes with its own bills
function payEarlyList(){   // every payment still to come that can be made ahead: the ones due in the next 31 days, and the next one of every other bill
  const t = today(), L = payItems(addDays(t, 1), addDays(t, 31)).filter(x => !x.logged);
  for (const b of activeBills()) if (!L.some(x => x.b.id === b.id)){ const d = nextDue(b); if (d && payOn(b, d) > t) L.push({key: `b:${b.id}:${iso(d)}`, kind: 'bill', b, d, on: payOn(b, d), name: occName(b, d), amount: occAmount(b, d), logged: null, late: false}); }
  return L.sort((p, q) => p.d - q.d);
}
/* a payment made by hand on the day of a money check: had the money already gone when the check was done? Asked only then; any other day says it by itself */
const byHand = (b, due, date) => !!b.manual || b.account === 'nubank' || (date < iso(billLeaves(b, due)) && date !== iso(due));
const dayCheck = date => sortedChecks().filter(c => c.date === date).pop() || null;
const outAsk = (form, key, date) => { const c = dayCheck(date); return c ? `<div class="fld mt10"><span class="label">${date === iso(today()) ? 'Today’s' : `The ${dshort(pd(date))}`} money check${c.at && iso(localDay(c.at)) === date ? ` was at ${new Date(c.at).toTimeString().slice(0, 5)}` : ''}. Was this already paid by then?</span>${seg(form, key, [['no', 'No, I paid it after'], ['yes', 'Yes, before it']])}</div>` : ''; };
function outAt(b, due, date, ans){   // the moment it left: null when the day is enough
  if (!ans && !byHand(b, due, date)) return null;
  const c = dayCheck(date); if (c) return ans === 'yes' ? chkBefore(c) : new Date(Date.parse(chkAt(c)) + 1000).toISOString();
  return date === iso(today()) ? new Date().toISOString() : null;
}
function payEarlyForm(){
  const L = payEarlyList(), f = S.f.pe || (S.f.pe = {key: '', date: iso(today()), amount: ''});
  if (!L.length) return '<p class="mut mt8">There’s no bill still to pay.</p>';
  if (!L.some(x => x.key === f.key)){ f.key = L[0].key; f.amount = ''; }
  const it = L.find(x => x.key === f.key);
  return `<div class="payform"><div class="form">${field('pe', 'key', 'Which bill', {select: L.map(x => [x.key, `${x.name} ${money(x.amount)}, ${dshort(x.d)}`])})}${field('pe', 'date', 'Paid on', {type: 'date'})}${field('pe', 'amount', 'Amount paid (€)', {money: true, ph: num(it.amount).toFixed(2)})}${it.b.account === 'nubank' ? field('pe', 'fee', 'Wise fee (€)', {money: true, ph: '1.20', hint: 'In the amount above'}) : ''}</div>
    ${outAsk('pe', 'out', f.date)}
    <p class="mvnote ok">Its money leaves on the day you paid, once, and Pay won’t ask for it on ${dshort(it.d)}. It still counts as ${esc(fMon.format(it.d))}’s bill, so no month closes wrong. If the direct debit is still on, it should take nothing (check the next bill).</p>
    ${formEnd(S.errAt === 'pe', 'payEarly', 'Log it as paid')}</div>`;
}
async function payEarly(){
  const f = S.f.pe || {}, it = payEarlyList().find(x => x.key === f.key); S.errAt = 'pe';
  if (!it) return (S.err = 'Choose the bill.', render());
  if (!pd(f.date) || f.date > iso(today())) return (S.err = 'Pick the day you paid it (today or before).', render());
  const amt = String(f.amount ?? '').trim() !== '' ? Math.round(num(f.amount) * 100) / 100 : Math.round(num(it.amount) * 100) / 100;
  if (!(amt > 0)) return (S.err = 'Enter the amount paid.', render());
  if (dayCheck(f.date) && !f.out) return (S.err = 'Say if it was already paid when that day’s money check was done.', render());
  S.err = ''; const k = ppK(it.b.id, iso(it.d)); S.f.pp = {...(S.f.pp || {}), [`${k}_amount`]: String(amt), [`${k}_date`]: f.date, [`${k}_fee`]: f.fee || '', [`${k}_out`]: f.out || ''};
  await ppSave(it.key); S.f.pe = null; S.payOpen = null; render();
}
/* ---------- the list of bills and the bill form ---------- */
function billGroup(g){
    const list = S.bills.filter(b => (b.account || 'bills') === g).sort((a, b) => (a.active === false) - (b.active === false) || sortKey(a) - sortKey(b) || String(a.name).localeCompare(b.name));
    const lnHere = S.loans.filter(l => (l.paidFrom || 'bills') === g && loanWeekly(l) > 0);
    const klHere = S.klarna.filter(p => p.paidFrom === g && klarnaWeekly(p) > 0);
    if (!list.length && !lnHere.length && !klHere.length) return '';
    const act = list.filter(b => b.active !== false);
    const m = act.filter(b => !b.vault).reduce((s, b) => s + monthlyEq(b), 0);
    const mV = act.filter(b => b.vault).reduce((s, b) => s + monthlyEq(b), 0);
    const debtRow = (name, sub, inst, every, nextD, wk) => `<tr><td>${esc(name)} <span class="chip idle">${sub}</span></td><td><span class="cat">Debt &amp; finance</span></td><td class="r num">${money(inst)}</td><td>${esc(every)}</td><td>${nextD ? 'Next ' + dshort(nextD) : '—'}</td><td class="r num">${money(wk * 52 / 12)}</td><td class="r num">${money(wk)}</td><td><button class="btn small" data-act="tab" data-to="card">In Debts</button></td></tr>`;
    const extra = lnHere.map(l => { const nx = loanInst(l).find(k => !k.paid); return debtRow(`${l.lender ? l.lender + ' · ' : ''}${l.what}`, 'Finance', num(l.instalment), LOAN_EVERY[l.every] || 'Monthly', nx && nx.d, loanWeekly(l)); }).join('')
      + klHere.map(p => { const nx = klarnaInst(p).find(k => !k.paid); return debtRow(`Klarna · ${p.what}`, 'Klarna', nx ? nx.amount : 0, p.every === '2w' ? 'Every 2 weeks' : 'Monthly', nx && nx.d, klarnaWeekly(p)); }).join('');
    const mAll = m + (lnHere.reduce((s, l) => s + loanWeekly(l), 0) + klHere.reduce((s, p) => s + klarnaWeekly(p), 0)) * 52 / 12;
    return `<section class="panel"><header><h2>${esc(ACC[g].label.replace(/ \(.*$/, ''))}</h2><span class="mono">${mAll > 0 || !mV ? `${money(mAll)}/month · ${money(mAll * 12 / 52)}/week${mV ? ' + ' : ''}` : ''}${mV ? `<span class="mut">Vaults ${money(mV)}/month</span>` : ''}</span></header>
      ${S.canWrite ? `<div class="ios-list">${list.map(b => { const ix = b.freq === 'instal' ? instStatus(b) : null, chips = [b.variable ? 'Changes' : '', ix ? (ix.done ? 'All paid' : `${ix.paid} of ${ix.n} paid`) : '', b.vault ? 'Vault' : '', b.active === false ? 'Paused' : ''].filter(Boolean);
          return `<button type="button" class="ios-row${billOff(b) ? ' done' : ''}" data-act="billEdit" data-id="${esc(b.id)}"><span class="dot bill${billOff(b) ? ' idle' : ''}"></span><span class="txt">${esc(b.name)}<small>${`${esc(billCat(b))} · ${esc(dueText(b))}${b.freq === 'monthly' ? '' : ` · ${esc(b.freq === 'instal' ? freqText(b) : freqText(b).toLowerCase())}`}${chips.length ? ` · ${esc(chips.join(' · '))}` : ''}`.replace(/ · /g, '\u00a0· ')}${wasText(b) ? `<br>${esc(wasText(b))}` : ''}</small></span><span class="end"><span class="billamt"><b>${money(b.freq === 'instal' && ix && ix.next ? ix.next.amount : b.amount)}</b><small>${money(weeklyEq(b))}/wk</small></span>${ico('chev')}</span></button>`; }).join('')}${lnHere.concat(klHere).length ? `<div class="ios-row"><span class="dot"></span><span class="txt">${esc([...lnHere.map(l => `${l.lender ? l.lender + ' · ' : ''}${l.what}`), ...klHere.map(p => `Klarna · ${p.what}`)].join(', '))}<small>Finance · see Debts</small></span><span class="end">${money((lnHere.reduce((s2, l) => s2 + loanWeekly(l), 0) + klHere.reduce((s2, p) => s2 + klarnaWeekly(p), 0)))}/wk</span></div>` : ''}</div>` : `<div class="tablewrap"><table><thead><tr><th>Bill</th><th>Category</th><th class="r">Amount</th><th>How often</th><th>Due</th><th class="r">Per month</th><th class="r">Per week</th><th></th></tr></thead><tbody>
      ${list.map(b => `<tr class="${b.active === false ? 'off' : ''}"><td>${esc(b.name)}${b.variable ? ' <span class="chip idle">Changes</span>' : ''}${b.freq === 'instal' ? (() => { const x = instStatus(b); return x ? ` <span class="chip ${x.done && b.renews !== false && !x.later ? 'warn' : 'idle'}">${x.done ? 'All paid' : `${x.paid} of ${x.n} paid · ${money(x.left).replace('.00', '')} left`}</span>` : ''; })() : ''}${b.vault ? ' <span class="chip idle">Vault</span>' : ''}${b.active === false ? ' <span class="chip idle">Paused</span>' : ''}${b.note ? `<br><small class="mut">${esc(b.note)}</small>` : ''}${wasText(b) ? `<br><small class="mut">${esc(wasText(b))}</small>` : ''}</td><td><span class="cat">${esc(billCat(b))}</span></td><td class="r num">${money(b.amount)}${b.brlAmount ? `<br><small class="mut">${reais(b.brlAmount)}</small>` : ''}</td><td>${esc(freqText(b))}</td><td>${esc(dueText(b))}</td><td class="r num">${money(monthlyEq(b))}</td><td class="r num">${money(weeklyEq(b))}</td><td>${S.canWrite ? `<button class="btn small" data-act="billEdit" data-id="${esc(b.id)}">Edit</button>` : ''}</td></tr>`).join('')}
      ${extra}</tbody></table></div>`}</section>`;
  }
function vaultsPanel(){
  const vaults = vaultBills();
  const vRows = vaults.map(b => ({b, vs: vaultStatus(b)}));
  const behind = vRows.filter(r => r.vs.behind);
  return vaults.length ? `<section class="panel"><header><h2>Vaults</h2><span class="mono">${money(vRows.reduce((s, r) => s + r.vs.weekly, 0))} a week right now</span></header>
    <p class="mut">${vaultOne() ? `All of these share one Revolut Vault called <b>“${VAULT_ONE}”</b>. Each card shows how much of it belongs to one bill. Confirmed in it now: <b>${money(vRows.reduce((t, r) => t + (r.vs.est || 0), 0))}</b>.` : 'One Revolut Vault per bill that doesn’t come every month.'} A little goes in every week, so the full amount is there when each bill arrives. Vault money is never spare money.</p>
    ${behind.length ? `<div class="banner"><b>Catching up:</b> ${behind.map(r => `${esc(r.b.name)} needs ${money(r.vs.weekly)} a week until ${dshort(r.vs.next)} (normally ${money(r.vs.normal)})`).join('; ')}. After the bill goes out, it drops back to the normal amount.</div>` : ''}
    ${vaultWeekBox()}
    <div class="tablewrap"><table><thead><tr><th>Vault</th><th class="r">Bill</th><th>Next due</th><th>Saved</th><th class="r">Per week now</th><th>What’s in the Vault now</th></tr></thead><tbody>
    ${vRows.map(({b, vs}) => `<tr><td>${esc(b.name)}<br><small class="mut">${esc(freqText(b))}${b.account === 'card' ? ' · on the AIB card' : b.account === 'nubank' ? ' · via Wise' : ''}</small></td><td class="r num">${money(b.amount)}</td><td>${dlong(vs.next) || '—'}${vs.weeksLeft ? `<br><small class="mut">in ${Math.round(vs.weeksLeft)} week${Math.round(vs.weeksLeft) === 1 ? '' : 's'}</small>` : ''}</td>
      <td class="mw150">${vs.known ? `<span class="num">${money(vs.est)}</span> <small class="mut">of ${money(b.amount)}</small><div class="vbar" role="img" aria-label="${Math.round(vs.pct * 100)}% saved"><i style="width:${(vs.pct * 100).toFixed(1)}%"></i>${vs.target != null ? `<s style="left:${(Math.min(1, vs.target / num(b.amount)) * 100).toFixed(1)}%" title="Where it should be by now"></s>` : ''}</div>` : '<small class="mut">Not entered yet</small>'}</td>
      <td class="r num">${money(vs.weekly)}${vs.behind ? '<br><span class="chip warn">Catch-up</span>' : ''}</td>
      <td>${S.canWrite ? `<div class="vsave"><input id="f_vs_${esc(b.id)}" data-f="vs.${esc(b.id)}" inputmode="decimal" placeholder="€" value="${esc((S.f.vs || {})[b.id] ?? '')}" aria-label="Amount now in the ${esc(b.name)} Vault"><button class="btn small" data-act="vaultSaved" data-id="${esc(b.id)}">Save</button></div>` : ''}</td></tr>`).join('')}</tbody></table></div>
    <p class="mut fs85">"Saved" counts only what you confirmed: the last balance you entered, plus every weekly transfer marked ✓ Done since (at the real amount). The black mark shows where it should be by now. Once a month, check the real balance in Revolut and enter it here.</p></section>` : '';
}
function vBills(){
  const groups = ['bills', 'joint', 'card', 'nubank', 'rory', 'thiago'];
  const form = S.billOpen ? billForm() : '';
  const top = `<section class="panel">${form || `<header><h2>Room for a new bill</h2></header>
    ${(() => { const R = billRoom(); if (!R) return ''; const A = R.A; return `<div class="banner edge-${R.st === 'bad' ? 'bad' : R.st === 'warn' ? 'warn' : 'ok'}"><b>${R.st === 'bad' ? '✕' : R.st === 'warn' ? '!' : '✓'} ${esc(R.head)}.</b> ${A && A.base.first ? `The Bills Pocket would be ${money(A.base.first.short)} short on ${dshort(A.base.first.d)} (${esc(A.base.first.name)}).` : 'Every bill in the next 13 weeks finds its money.'} <button class="linkbtn" data-act="tab" data-to="wayout">See the details</button></div>`; })()}${S.canWrite ? '<div class="actions"><button class="btn strong" data-act="billNew">＋ Add a bill</button></div>' : ''}
    <p class="mut">Every regular payment lives here, and the weekly transfers are worked out from it. The one for the credit card is set in Settings.</p>`}</section>`;
  const varHtml = varPanel();
  if (!S.bills.length) return `<div class="stack">${top}${S.billOpen ? '' : emptyBox('No bills yet. Start with the biggest one, the mortgage, then work down the list.')}</div>`;
  const tables = groups.map(billGroup).join('');
  const vaultHtml = vaultsPanel();
  return `<div class="stack">${top}${varHtml}${catBreakdown()}${yearAhead()}${tables}${vaultHtml}</div>`;
}
function yearAhead(){
  const t = today(), start = new Date(t.getFullYear(), t.getMonth(), 1), end = addDays(new Date(t.getFullYear(), t.getMonth() + 12, 1), -1);
  const list = activeBills().filter(b => b.freq !== 'monthly' && b.freq !== 'weekly' && b.freq !== 'ndays');
  if (!list.length) return '';
  const months = Array.from({length: 12}, (_, i) => ({d: new Date(start.getFullYear(), start.getMonth() + i, 1), items: []}));
  for (const b of list) for (const d of occurrences(b, start, end)){ const i = (d.getFullYear() - start.getFullYear()) * 12 + d.getMonth() - start.getMonth(); if (months[i]) months[i].items.push({b, d}); }
  const totals = months.map(m => m.items.reduce((a, x) => a + num(x.b.amount), 0)), avg = totals.reduce((a, b) => a + b, 0) / 12;
  return `<section class="panel"><header><h2>The year ahead</h2><span class="mut fs85">Bills that don’t come every month</span></header>
    <div class="ios-list">${months.map((m, i) => `<div class="ios-row"><span class="dot ${totals[i] > Math.max(avg * 1.5, 1) ? 'warn' : 'idle'}"></span><span class="txt">${fMY.format(m.d)}<small>${m.items.length ? m.items.map(x => `${esc(x.b.name)} ${money(x.b.amount).replace('.00', '')}`).join('<br>') : 'Nothing due'}</small></span><span class="end">${totals[i] ? money(totals[i]).replace('.00', '') : '—'}</span></div>`).join('')}</div>
    <p class="mut fs85">Orange: a heavier month than usual.${list.some(b => !b.vault) ? ` <b class="neg">No Vault</b> is saving for ${esc(list.filter(b => !b.vault).map(b => b.name).join(' and '))}: edit the bill to switch its Vault on.` : ''}</p></section>`;
}
function catBreakdown(){
  const m = {};
  activeBills().forEach(b => { const c = billCat(b); m[c] = (m[c] || 0) + monthlyEq(b); });
  S.loans.forEach(l => { const w = loanWeekly(l); if (w) m['Debt & finance'] = (m['Debt & finance'] || 0) + w * 52 / 12; });
  S.klarna.filter(p => p.paidFrom === 'joint').forEach(p => { const w = klarnaWeekly(p); if (w) m['Debt & finance'] = (m['Debt & finance'] || 0) + w * 52 / 12; });
  const rows = Object.entries(m).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return '';
  const total = rows.reduce((a, r) => a + r[1], 0), max = rows[0][1] || 1;
  return `<section class="panel"><header><h2>Where the money goes</h2><span class="mono">${money(total)}/month</span></header>
    <div class="cats">${rows.map(([c, v]) => `<div class="catrow"><span>${esc(c)}</span><span class="bar" aria-hidden="true"><i style="width:${(v / max * 100).toFixed(1)}%"></i></span><span class="mono">${money(v)} <small class="mut">${Math.round(v / total * 100)}%</small></span></div>`).join('')}</div>
    <p class="mut fs85">Every active bill, converted to a monthly amount and grouped by category.</p></section>`;
}
function sortKey(b){ if (b.freq === 'monthly') return num(b.dueDay); const n = nextDue(b); return n ? 40 + n.getDate() : 99; }
function billVaultTip(b, isM){
  const amt = num(b.amount), nx = isM ? null : pd(b.anchor); if (!(amt > 0) || !nx) return ''; const vs = vaultStatus({...b, amount: amt, saved: num(b.saved), savedOn: iso(today()), createdAt: new Date().toISOString(), active: true}); return vs.next ? `<p class="tip">Saving <b>${money(vs.weekly)} a week</b> has ${money(amt)} ready by ${dlong(vs.next)}.${vs.behind ? ` That’s a catch-up amount; after this bill it drops to ${money(Math.ceil(vs.steady - 0.001))} a week.` : ''}</p>` : '';
}
function billBefore(b, isM, isI){
  if (b._id || b.vault || (b.kind || 'debit') !== 'debit' || (b.account || 'bills') !== 'bills' || !(num(b.amount) > 0)) return '';   // a new bill from the Bills Pocket: is the money there, and which day suits it
      if (isM) return num(b.dueDay) >= 1 ? `<h3 class="mt8">Before you take it on</h3>${newBillCheckHtml({name: b.name || 'New bill', amount: num(b.amount), start: today(), months: 12, day: num(b.dueDay)})}` : '';
      if (isI && pd(b.anchor)){ const n = Math.max(1, Math.min(12, Math.round(num(b.n) || 12))); return `<h3 class="mt8">Before you take it on</h3>${newBillCheckHtml({name: b.name || 'New bill', amount: Math.floor(num(b.amount) / n * 100) / 100, start: pd(b.anchor), months: n, day: pd(b.anchor).getDate()})}`; }
      return '';
}
function billForm(){
  const b = S.f.bill || {};
  const fq = b.freq || 'monthly', isM = fq === 'monthly', isI = fq === 'instal';
  const main = ['monthly', 'bimonthly', 'annual', 'instal'];
  const other = !main.includes(fq);
  const freqSeg = `<div class="fld wide"><span class="label">How often is it paid?</span><div class="seg" role="group">${[['monthly','Monthly'],['bimonthly','Every 2 months'],['annual','Yearly'],['instal','In payments (1–12)'],['other','Other']].map(([k, l]) => `<button type="button" data-act="billFreq" data-val="${k}" aria-pressed="${k === 'other' ? other : fq === k}">${l}</button>`).join('')}</div></div>`;
  const vaultBox = b.vault ? `${field('bill', 'saved', 'Already saved in its Vault (€)', {money:true, ph:'0', hint:'Leave 0 if starting now'})}` : '';
  return `<div class="formbox"><h3>${b._id ? 'Edit bill' : 'New bill'}</h3>${b._id && (b.freq || 'monthly') !== 'instal' ? '<p class="mut fs88">Changed how it’s paid (say, from the AIB card to the Bills Pocket) or its day? Change “Paid from” or the day here and pick the date it starts: the payments before keep the old way. No need to delete it.</p>' : ''}
    <div class="form">
      ${field('bill', 'name', 'Name', {ph:'Mortgage'})}
      ${field('bill', 'amount', isI ? 'Total to pay for this period (€)' : b.variable ? 'Best guess per bill (€)' : 'Amount (€)', {money:true, ph: isI ? '1500' : '1030', hint: isI ? 'The whole amount, e.g. this year’s management fee' : b.variable ? 'Replaced by the real bills as you log them' : b.account === 'nubank' ? 'Euros that leave Revolut, Wise fee included' : fq === 'annual' ? 'The full yearly amount' : fq === 'bimonthly' ? 'The amount of each bill' : ''})}
      ${freqSeg}
      ${isI ? field('bill', 'n', 'Paid in', {select: Array.from({length: 12}, (_, i) => [String(i + 1), i ? `${i + 1} monthly payments` : '1 payment'])}) : ''}
      ${other ? field('bill', 'freq', 'How often', {select: [['quarterly','Every 3 months'],['weekly','Weekly'],['ndays','Every N days']]}) : ''}
      ${fq === 'ndays' ? field('bill', 'everyDays', 'Every how many days', {money:true, ph:'5'}) : ''}
      ${isM ? field('bill', 'dueDay', 'Day of the month', {money:true, ph:'1'}) : field('bill', 'anchor', isI ? 'First payment date' : fq === 'annual' ? 'Next date it is charged' : fq === 'weekly' || fq === 'ndays' ? 'A date it was or will be charged' : 'Next date it is charged', {type:'date'})}
      ${field('bill', 'account', 'Paid from', {select: [['bills','Bills Pocket (in the Joint account)'],['joint','Joint account (day to day)'],['card','Charged to the AIB credit card'],['rory',"Rory's personal account"],['thiago',"Thiago's personal account"],['nubank','Nubank (Brazil), sent via Wise']]})}
      ${billChangeBox(b, isM)}
      ${field('bill', 'charge', 'When it’s charged', {select: [['', 'Not sure yet: the app learns it'], ...Object.entries(CHARGE)], hint: 'A card is charged any day; a direct debit waits for a working day. The app learns it in Pay.'})}
      ${b.account === 'nubank' ? field('bill', 'brlAmount', 'Amount in reais (R$)', {money:true, ph:'900', hint:'What the bill costs in Brazil'}) : ''}
      ${field('bill', 'cat', 'Category', {select: [['auto', `Automatic${autoCat(b.name) ? ` (${autoCat(b.name)})` : ''}`], ...BILL_CAT_NAMES.map(c => [c, c])], hint: b.cat && b.cat !== 'auto' ? '' : 'From the name; Other when the name doesn’t say'})}
      ${field('bill', 'prio', 'Priority when money is short', {select: [['', `From its category (${billPrio({...b, prio: null})} ${PRIO[billPrio({...b, prio: null})]})`], ...Object.entries(PRIO).map(([k, v]) => [k, `${k} ${v}`])], hint: 'The first ones are protected first; the last ones are paused first, with Rory'})}
      ${field('bill', 'note', 'Note', {ph:'Optional'})}
    </div>
    ${isI ? instFormBits(b) : ''}
    <div class="actions">${isI ? `<label class="chk"><input type="checkbox" data-f="bill.renews" id="f_bill_renews"${b.renews !== false ? ' checked' : ''}> Comes back every year, with a new amount</label>` : `<label class="chk"><input type="checkbox" data-f="bill.vault" id="f_bill_vault"${b.vault ? ' checked' : ''}> Save for it in a Vault every week</label>
      <label class="chk"><input type="checkbox" data-f="bill.variable" id="f_bill_variable"${b.variable ? ' checked' : ''}> The amount changes every time (electricity, gas)</label>`}
      <label class="chk"><input type="checkbox" data-f="bill.active" id="f_bill_active"${b.active !== false ? ' checked' : ''}> Active</label></div>
    ${isI ? '' : b.vault ? `<div class="form">${vaultBox}</div>${billVaultTip(b, isM)}` : (!isM && fq !== 'weekly' && fq !== 'ndays' ? '<p class="tip">Bills that don’t come every month are safer with a Vault, so the money is ready when they arrive.</p>' : '')}
    ${billBefore(b, isM, isI)}
    ${billAgreeBox(b)}
    ${errLine()}
    <div class="actions"><button class="btn strong" data-act="billSave"${S.busy ? ' disabled' : ''}>${S.busy ? 'Working out the category…' : b._id ? 'Save changes' : 'Add bill'}</button><button class="btn" data-act="billCancel">Cancel</button>${b._id ? '<button class="btn danger" data-act="billDelete">Delete bill</button>' : ''}</div></div>`;
}
function billChange(b){   // an existing bill whose way of paying or day is being changed in the form
  const old = b && b._id ? S.bills.find(x => x.id === b._id) : null;
  if (!old || (b.freq || 'monthly') === 'instal' || old.freq === 'instal') return null;
  const acc = (b.account || 'bills') !== (old.account || 'bills'), day = (b.freq || 'monthly') !== (old.freq || 'monthly') || ((b.freq || 'monthly') === 'monthly' ? num(b.dueDay) !== num(old.dueDay) : (b.anchor || '') !== (old.anchor || ''));
  return acc || day ? {old, acc, day} : null;
}
function billChangeBox(b, isM){
  const ch = billChange(b); if (!ch) return '';
  const mode = b.chMode || 'from', o = ch.old;
  const what = [ch.acc ? `paid from ${ACC[b.account || 'bills']?.short || b.account} instead of ${ACC[o.account || 'bills']?.short || o.account}` : '', ch.day ? (isM && o.freq === 'monthly' ? `on day ${num(b.dueDay) || '?'} instead of ${num(o.dueDay)}` : 'on a new date') : ''].filter(Boolean).join(', ');
  return `<div class="fld wide"><span class="label">When does this change start? <small>${esc(what)}</small></span>${seg('bill', 'chMode', [['from', 'From a date: the payments before stay as they were'], ['fix', 'It was always like this (fixing a mistake)']])}
    ${mode === 'from' ? `<div class="form mt8">${field('bill', 'chFrom', 'From', {type: 'date', hint: 'Payments before this date keep the old way and day'})}</div>` : '<p class="mut fs85">Every payment, past and future, is treated as if it was always like this.</p>'}</div>`;
}
function instFormBits(b){   // the payment plan in the bill form: which period is being changed, and what it means month by month
  const old = b._id ? S.bills.find(x => x.id === b._id) : null, cyc = old ? instCycles(old) : [], mode = b.cycMode || 'this';
  const tot = Math.round(num(b.amount) * 100) / 100, n = Math.max(1, Math.min(12, Math.round(num(b.n) || 12))), first = pd(b.anchor);
  const base = Math.floor(tot / n * 100) / 100, last = Math.round((tot - base * (n - 1)) * 100) / 100;
  const prev = cyc.length ? cyc[cyc.length - 1] : null, prevEnd = prev ? addMonthsClamp(pd(prev.first), Math.round(num(prev.n)) - 1) : null;
  return `${cyc.length ? `<div class="fld wide"><span class="label">What are you changing?</span>${seg('bill', 'cycMode', [['this', `This period (${money(prev.total).replace('.00', '')} from ${fMY.format(pd(prev.first))})`], ['next', 'Add the next period, with its new amount']])}
      ${mode === 'next' ? `<p class="mut fs88">The payments already made stay as they were. The new period starts after ${dlong(prevEnd)}.</p>` : ''}</div>` : ''}
    ${tot > 0 && first ? `<p class="tip"><b>${n === 1 ? `${money(tot)} on ${dlong(first)}` : `${money(base)} a month for ${n} months`}</b>${n > 1 ? `, from ${dlong(first)} to ${dlong(addMonthsClamp(first, n - 1))}${Math.abs(last - base) >= .005 ? ` (the last one ${money(last)})` : ''}` : ''}. Every payment shows in Pay on its day, in the Bills Pocket’s needs, the month result, the budget and Rory’s report.</p>` : ''}
    ${cyc.length > (mode === 'next' ? 0 : 1) ? `<p class="mut fs85">Earlier periods: ${cyc.slice(0, mode === 'next' ? cyc.length : -1).map(c => `${money(c.total).replace('.00', '')} in ${c.n} from ${fMY.format(pd(c.first))}`).join(' · ')}</p>` : ''}`;
}
/* ---------- saving a bill, and who decided it ---------- */
/* every bill decision says whether Rory was in on it; his report shows it */
const AGREE_TXT = {yes: ' · decided with Rory', no: ' · Rory not asked yet', na: ' · not a choice'};
function billAgreeNeeded(b){ if (!b) return false; if (!b._id) return true; const o = S.bills.find(x => x.id === b._id) || {}; return num(b.amount) > num(o.amount) + .005 || (o.active === false && b.active !== false) || !!S.confirmDel; }
function billAgreeBox(b){ if (!billAgreeNeeded(b)) return ''; return `<div class="fld"><span class="label">Did you decide this with Rory?</span>${seg('bill', 'agree', [['yes', 'Yes, together'], ['no', 'Not yet'], ['na', 'Not a choice']])}<small class="mut">“Not a choice”: a price rise or a real bill that arrived. Rory sees every bill change in his report, with this answer.</small></div>`; }
async function logChangeAg(ag, kind, text){ return logChange(kind, text + (AGREE_TXT[ag] || ''), AGREE_TXT[ag] ? {rory: ag, short: text} : {}); }
function billSummary(b){ return `${b.name} (${money(b.amount)}, ${freqText(b).toLowerCase()}, ${ACC[b.account]?.short || ''}${b.cat ? `, ${b.cat}` : ''})`; }
function billPlan(b, out){   // a payment plan: the total goes into a period of 1 to 12 monthly payments
  let log = '';
  const old = b._id ? (S.bills.find(x => x.id === b._id) || {}) : {}, cyc = instCycles(old).map(c => ({total: num(c.total), n: Math.round(num(c.n)), first: c.first}));
  const tot = out.amount, n = Math.round(num(b.n) || 12), first = b.anchor;
  if (!(tot > 0)) return {err: 'Enter the total to pay for this period.'};
  if (!(n >= 1 && n <= 12)) return {err: 'Choose how many payments: 1 to 12.'};
  if (!pd(first)) return {err: 'Pick the date of the first payment.'};
  const nc = {total: tot, n, first}, mode = cyc.length ? (b.cycMode || 'this') : 'new';
  if (mode === 'next'){ const p = cyc[cyc.length - 1], pEnd = addMonthsClamp(pd(p.first), p.n - 1); if (pd(first) <= pEnd) return {err: `The new period has to start after the last payment of the current one (${dlong(pEnd)}).`}; cyc.push(nc); log = `next period added: ${money(tot)} in ${n} payment${n === 1 ? '' : 's'} from ${dlong(pd(first))}`; }
  else if (mode === 'this'){ const p = cyc[cyc.length - 1]; if (cyc.length > 1){ const q = cyc[cyc.length - 2], qEnd = addMonthsClamp(pd(q.first), q.n - 1); if (pd(first) <= qEnd) return {err: `This period has to start after the last payment of the one before (${dlong(qEnd)}).`}; } if (p.total !== tot || p.n !== n || p.first !== first) log = `this period changed from ${money(p.total)} in ${p.n} from ${dlong(pd(p.first))} to ${money(tot)} in ${n} from ${dlong(pd(first))}`; cyc[cyc.length - 1] = nc; }
  else cyc.push(nc);
  out.cycles = cyc; out.renews = b.renews !== false; out.vault = false; out.variable = false; out.anchor = first;
  out.amount = (instStatus(out) || {}).next ? instStatus(out).next.amount : (instList(out).pop() || {amount: tot}).amount;   // shown as the amount of each payment
  return {log};
}
function billFromDate(b, out){   // a new way of paying, or a new day, from a date: the payments before keep the old one
  const ch = out.freq === 'instal' ? null : billChange({...b, account: out.account});
  if (!ch || (b.chMode || 'from') !== 'from') return {log: ''};
  const from = pd(b.chFrom); if (!from) return {err: 'Pick the date the change starts.'};
  const W = (ch.old.was || []).map(w => w.until).sort(); if (W.length && iso(from) <= W[W.length - 1]) return {err: `The change has to start after the last one (${dlong(pd(W[W.length - 1]))}).`};
  const o = ch.old, keep = {account: o.account || 'bills', freq: o.freq || 'monthly'}; if (has(o.dueDay)) keep.dueDay = o.dueDay; if (o.anchor) keep.anchor = o.anchor; if (has(o.everyDays)) keep.everyDays = o.everyDays; keep.manual = !!o.manual;
  out.was = (o.was || []).concat([{until: iso(from), old: keep, at: new Date().toISOString()}]);
  return {log: `from ${dlong(from)}, ${[ch.acc ? `paid from ${ACC[out.account]?.short || out.account} instead of ${ACC[keep.account]?.short || keep.account}` : '', ch.day ? (out.freq === 'monthly' && keep.freq === 'monthly' ? `on day ${num(b.dueDay)} instead of day ${num(keep.dueDay)}` : `due ${dueText({...out, dueDay: Math.round(num(b.dueDay)), anchor: b.anchor}).toLowerCase()}`) : ''].filter(Boolean).join(', ')}; the payments before stay as they were`};
}
function billDiffs(old, out, plan, change){   // what changed, as History says it (plan: a payment plan's change; change: a new way of paying from a date)
  const diffs = [];
  if (old.name !== out.name) diffs.push(`renamed from ${old.name}`);
  if (num(old.amount) !== out.amount && !(out.freq === 'instal' && plan)) diffs.push(`${out.freq === 'instal' ? 'each payment' : 'amount'} ${money(old.amount)} → ${money(out.amount)}`);
  if (plan) diffs.push(plan);
  else if (old.freq !== out.freq || num(old.everyDays) !== num(out.everyDays)) diffs.push(`now ${freqText(out).toLowerCase()}`);
  if (!!old.manual !== !!out.manual) diffs.push(out.manual ? 'now paid by hand' : 'now taken automatically');
  if (!out.manual && (old.charge || '') !== (out.charge || '')) diffs.push(out.charge === 'work' ? 'charged on working days only' : out.charge === 'any' ? 'charged on its day, weekends too' : 'when it’s charged: not set');
  if (change) diffs.push(change);
  else {
    if (out.freq !== 'instal' && (num(old.dueDay) !== num(out.dueDay) || (old.anchor || '') !== (out.anchor || ''))) diffs.push(`due ${dueText(out).toLowerCase()}`);
    if (old.account !== out.account) diffs.push(`moved to ${ACC[out.account].label}`);
  }
  if ((old.active !== false) !== out.active) diffs.push(out.active ? 'switched back on' : 'paused');
  if (!!old.vault !== out.vault) diffs.push(out.vault ? 'now saved in a Vault' : 'no longer in a Vault');
  if (!!old.variable !== out.variable) diffs.push(out.variable ? 'now treated as a bill that changes every time' : 'now a fixed amount');
  if ((old.cat || '') !== out.cat) diffs.push(`category ${out.cat}`);
  if (num(old.prio) !== num(out.prio)) diffs.push(`priority ${billPrio(out)} ${PRIO[billPrio(out)]}`);
  return diffs;
}
async function billSave(){
  const b = S.f.bill || {};
  const out = {
    name: String(b.name || '').trim(), amount: Math.round(num(b.amount) * 100) / 100, freq: b.freq || 'monthly',
    account: b.account || 'bills', kind: 'debit', vault: !!b.vault, active: b.active !== false, note: String(b.note || '').trim(), variable: !!b.variable
  };
  if (b.charge === 'hand') out.manual = true; else if (CHARGE[b.charge]) out.charge = b.charge;
  if (PRIO[b.prio]) out.prio = num(b.prio);
  const plan = out.freq === 'instal' ? billPlan(b, out) : {log: ''};
  if (plan.err) return (S.err = plan.err, render());
  if (b._id){ const old0 = S.bills.find(x => x.id === b._id) || {}; if (old0.history) out.history = old0.history; if (old0.was) out.was = old0.was; if (old0.startsOn) out.startsOn = old0.startsOn; if (old0.endsOn) out.endsOn = old0.endsOn; }
  else if (b.fromWise){ const w = S.wise.find(x => x.id === b.fromWise); if (w && pd(w.date) && pd(b.anchor)){ const prev = addMonthsClamp(pd(b.anchor), -2); out.history = [{date: w.date, amount: num(w.eur), due: Math.abs(dayDiff(prev, pd(w.date))) <= 10 ? iso(prev) : w.date, planned: Math.round(num(b.amount) * 100) / 100, wiseId: w.id, at: new Date().toISOString()}]; } }
  const change = billFromDate(b, out);
  if (change.err) return (S.err = change.err, render());
  if (out.account === 'nubank' && num(b.brlAmount) > 0) out.brlAmount = Math.round(num(b.brlAmount) * 100) / 100;
  if (out.vault){
    const old = b._id ? (S.bills.find(x => x.id === b._id) || {}) : {};
    const sv = Math.round(num(b.saved) * 100) / 100;
    if (!b._id || !has(old.saved) || sv !== num(old.saved)){ out.saved = sv; out.savedOn = iso(today()); }
    else { out.saved = num(old.saved); out.savedOn = old.savedOn; }
  }
  if (!out.name) return (S.err = 'Give the bill a name.', render());
  if (!(out.amount > 0)) return (S.err = 'Enter the amount in euros.', render());
  if (out.freq === 'monthly'){ const d = Math.round(num(b.dueDay)); if (!(d >= 1 && d <= 31)) return (S.err = 'Enter the day of the month it goes out (1 to 31).', render()); out.dueDay = d; }
  else if (out.freq === 'instal'){}
  else { if (!pd(b.anchor)) return (S.err = 'Pick a date when this bill was or will be charged.', render()); out.anchor = b.anchor; }
  if (out.freq === 'ndays'){ const n = Math.round(num(b.everyDays)); if (!(n >= 1)) return (S.err = 'Enter how many days between payments.', render()); out.everyDays = n; }
  const ag = billAgreeNeeded(b) ? b.agree : null;
  if (billAgreeNeeded(b) && !AGREE_TXT[b.agree]) return (S.err = 'Did you decide this with Rory? Choose an answer: Rory sees it in his report.', render());
  if (!needDb()) return;
  S.err = '';
  if (b.cat && b.cat !== 'auto' && BILL_CAT_NAMES.includes(b.cat)){ out.cat = b.cat; out.catBy = 'chosen'; }
  else { out.cat = autoCat(out.name) || 'Other'; out.catBy = 'auto'; }
  out.updatedAt = new Date().toISOString();
  try {
    if (b._id){
      const old = S.bills.find(x => x.id === b._id) || {};
      out.createdAt = old.createdAt || out.updatedAt;
      await S.db.doc('bills/' + b._id).set(out);
      const diffs = billDiffs(old, out, plan.log, change.log);
      if (diffs.length) await logChangeAg(ag, 'bill', `${out.name}: ${diffs.join(', ')}`);
    } else {
      out.createdAt = out.updatedAt;
      await S.db.collection('bills').add(out);
      await logChangeAg(ag, 'bill', out.freq === 'instal' ? `Added ${out.name}: ${money(out.cycles[0].total)} in ${out.cycles[0].n} payment${out.cycles[0].n === 1 ? '' : 's'} of about ${money(out.amount)} from ${dlong(pd(out.cycles[0].first))}, ${ACC[out.account]?.short || ''}${out.renews ? ', comes back every year with a new amount' : ', one period only'}` : `Added ${billSummary(out)}`);
    }
    S.f.bill = null; S.billOpen = false; toast('Bill saved'); render();
  } catch (e) { writeErr(e); }
}
async function billDelete(){
  const b = S.f.bill; if (!b || !b._id || !needDb()) return;
  if (!S.confirmDel){ S.confirmDel = true; S.err = 'Click Delete bill again to remove it for good. Pausing it (untick Active) keeps the history.'; render(); return; }
  if (!AGREE_TXT[b.agree]){ S.err = 'Did you decide this with Rory? Choose an answer above, then Delete bill again. (Pausing it, by unticking Active, keeps its history.)'; render(); return; }
  S.confirmDel = false; S.err = '';
  const old = S.bills.find(x => x.id === b._id);
  try { await S.db.doc('bills/' + b._id).delete(); if (old) await logChangeAg(b.agree, 'bill', `Removed ${billSummary(old)}`); S.f.bill = null; S.billOpen = false; toast('Bill removed'); render(); } catch (e) { writeErr(e); }
}
