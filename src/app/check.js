/* ==== the money check: typing it, and does the money add up ==== */
const checkNet = c => num(c.joint) + num(c.bills) + num(c.vaults) + num(c.ef) + num(c.aib) - num(c.card) - otherDebtAt(c.date);
function sortedChecks(){ return S.checks.filter(c => pd(c.date)).sort(oldest); }
function checksList(){   // every money check, newest first, with whether it added up and Delete (Week, step 2)
  const chks = sortedChecks(), N = {joint: 'Joint', bills: 'Bills Pocket', vaults: 'Vaults', ef: 'Emergency fund', aib: 'AIB savings', card: 'Card owes'};
  const adds = c => { const r = recFor(c.id); if (!r) return ''; const x = recState(r); return ` <span class="chip ${x}">${x === 'ok' ? '✓ adds up' : x === 'warn' ? `${money(Math.abs(r.gap))} explained` : `✕ ${r.gap < 0 ? '−' : '+'}${money(Math.abs(r.gap))}`}</span>`; };
  return chks.length ? `<details><summary>Every money check (${chks.length})</summary><div class="mt10">${entryWeeks('checks', chks.slice().reverse().map(c => ({id: c.id, d: pd(c.date), draw: () => ({what: `Net${adds(c)}`, amt: money(checkNet(c)),
    body: `<div class="kv">${Object.entries(N).map(([k, n]) => `<span>${n}</span><span>${has(c[k]) ? money(c[k]) : '—'}</span>`).join('')}</div>${S.canWrite ? `<button class="btn small danger" data-act="chkDel" data-id="${esc(c.id)}">Delete</button>` : ''}`})})))}</div></details>` : '';
}
async function chkSave(){
  const f = S.f.chk, r2 = v => Math.round(num(v) * 100) / 100;
  S.errAt = 'chk';
  if (!pd(f.date)) return (S.err = 'Pick the date of the check.', render());
  const kwhUpTo = () => { const cd = pd(f.date), y = addDays(cd, -1); return f.kwhMonth === 'last' || y < enMonthStart(cd) ? iso(addDays(enMonthStart(cd), -1)) : iso(y); };
  if (has(f.kwh)){ const e2 = enReadCheck(kwhUpTo(), f.kwh); if (e2) return (S.err = 'Electricity: ' + e2, render()); }
  if (!['joint', 'bills', 'vaults', 'ef', 'aib', 'card'].some(k => has(f[k]))){
    if (has(f.kwh)){ if (await enReadSave(kwhUpTo(), f.kwh)){ S.err = ''; f.kwh = ''; toast('Electricity reading saved'); render(); } return; }
    return (S.err = 'Enter at least one balance.', render()); }
  if (!needDb()) return;
  S.err = '';
  const doc = {date: f.date, at: new Date().toISOString()};
  for (const k of CHK_KEYS) if (has(f[k])) doc[k] = r2(f[k]);
  if (has(f.card)){ const C = cardOwedFrom('chk', 'card'); if (C.pend || C.unp){ doc.card = C.owed; doc.cardApp = C.app; if (C.pend) doc.cardPend = C.pend; if (C.unp) doc.cardUnposted = C.unp; } }   // the card: what we really owe, pending purchases included
  // the Vault balance from the bank becomes each bill's real "saved" amount, split by what each bill had confirmed
  const vb = vaultBills(), split = {};
  if (has(f.vaults) && vb.length){
    const gone = new Set(vaultDue().filter(x => iso(nextDue(x.b)) === iso(x.d)).map(x => x.b.id));   // its money already left for this payment: what the Vault holds is for the others
    const est = vb.filter(b => !gone.has(b.id)).map(b => ({b, e: Math.max(0, vaultStatus(b).est)})), tot = est.reduce((t, x) => t + x.e, 0), shareTot = vb.reduce((t, b) => t + vaultShare(b), 0);
    const rows = est.map(x => ({id: x.b.id, w: tot > 0 ? x.e : shareTot > 0 ? vaultShare(x.b) : 1, cap: vaultStatus(x.b).amt, v: 0}));
    for (let left = doc.vaults, g = 0; rows.length && left > .004 && g < 9; g++){   // by what each bill had; what doesn't fit in a full bill goes to the others
      const open = rows.filter(r => r.cap - r.v > .004), use = open.some(r => r.w > 0) ? open.filter(r => r.w > 0) : open, W = use.reduce((a, r) => a + (r.w || 1), 0); if (!use.length){ rows[rows.length - 1].v += left; break; }
      const part = left; use.forEach((r, i) => { const a = Math.min(r.cap - r.v, i === use.length - 1 ? left : Math.round(part * (r.w || 1) / W * 100) / 100, left); r.v = Math.round((r.v + a) * 100) / 100; left = Math.round((left - a) * 100) / 100; });
    }
    for (const r of rows) split[r.id] = Math.round(r.v * 100) / 100;
    doc.vaultPrev = Object.fromEntries(vb.map(b => [b.id, {saved: has(b.saved) ? num(b.saved) : null, savedOn: b.savedOn || null, savedAt: b.savedAt || null}]));
  }
  try {
    await S.db.collection('checks').add(doc);
    const also = [];
    if (has(f.card)){ const cs = cardState(); if (!cs || cs.last.date !== doc.date || Math.abs(num(cs.last.amount) - doc.card) > 0.009){ await S.db.collection('cardlog').add({type: 'balance', date: doc.date, amount: doc.card, note: 'From the money check', at: doc.at}); also.push(`card balance ${money(doc.card)}${has(doc.cardApp) ? ` (app ${money(doc.cardApp)}${doc.cardPend ? ` + pending ${money(doc.cardPend)}` : ''}${doc.cardUnposted ? ` − payment not in the app yet ${money(doc.cardUnposted)}` : ''})` : ''}`); } }
    for (const b of vb) if (split[b.id] != null){ await S.db.doc('bills/' + b.id).update({saved: split[b.id], savedOn: doc.date, savedAt: doc.at}); }
    if (Object.keys(split).length) also.push(`Vault split: ${vb.filter(b => split[b.id] != null).map(b => `${b.name} ${money(split[b.id])}`).join(', ')}`);
    if (has(f.kwh) && await enReadSave(kwhUpTo(), f.kwh)) also.push(`electricity reading ${num(f.kwh)} kWh`);
    await logChange('check', `Money check: net position ${money(checkNet(doc))}${also.length ? `. Updated automatically: ${also.join('; ')}` : ''}`);
    S.f.chk = {date: iso(today()), joint: '', bills: '', vaults: '', ef: '', aib: '', card: '', note: '', kwh: ''}; toast('Money check saved'); render();
  } catch (e) { writeErr(e); }
}
function checkFormPanel(ws){
  const isCur = iso(ws) === iso(weekStartOf(today()));
  const ck = sortedChecks().filter(c => inWeek(c.date, ws)).pop(), r = ck ? recFor(ck.id) : null;
  if (!isCur) return `<section class="panel"><header><h2><span class="stepn">2</span> Money check</h2><span class="chip ${ck ? 'ok' : 'idle'}">${ck ? `✓ Done ${dshort(pd(ck.date))}` : 'Not done'}</span></header>${ck ? `<p>Done on ${dlong(pd(ck.date))}: net position <b class="mono">${money(checkNet(ck))}</b>.</p>${r ? recHTML(r, {rows: true}) : ''}` : '<p class="mut">No money check that week.</p>'}${checksList()}</section>`;
  const f = S.f.chk, typed = CHK_KEYS.some(k => has(f[k]));
  const form = S.canWrite ? `<p class="mut">Open Revolut and the AIB app and copy the balances. Fill every box: that’s how the system checks every euro is accounted for.</p>
    <div class="form">${field('chk', 'date', 'Date', {type:'date'})}${field('chk', 'joint', 'Joint account (€)', {money:true, ph:'240.00', hint:'Main balance'})}${field('chk', 'bills', 'Bills Pocket (€)', {money:true, ph:'410.00'})}${field('chk', 'vaults', 'All bill Vaults (€)', {money:true, ph:'190.00'})}${field('chk', 'ef', 'Emergency fund (€)', {money:true, ph:'0.00', hint: efAer() > 0 ? 'Savings balance, interest included' : ''})}${field('chk', 'aib', 'AIB savings (€)', {money:true, ph:'100.00'})}${field('chk', 'card', 'AIB card: balance in the app (€)', {money:true, ph:'2038.02', hint:'The big number on the card screen'})}${enOn() ? field('chk', 'kwh', 'Electricity: kWh so far', {money:true, ph: '29.01', hint: 'Optional · Energia app, up to yesterday'}) : ''}</div>
    ${cardPendBox('chk', 'card')}
    ${enOn() && has((S.f.chk || {}).kwh) ? (() => { const cd = pd((S.f.chk || {}).date) || today(), lm = addDays(enMonthStart(cd), -1); return `<div class="fld"><span class="label">Which month does the app show?</span>${seg('chk', 'kwhMonth', [['this', enMonth(cd)], ['last', enMonth(lm)]])}</div>`; })() : ''}
    ${typed ? `<p>Net position: <b class="mono">${money(checkNet(has(f.card) ? {...f, card: cardOwedFrom('chk', 'card').owed} : f))}</b> <span class="mut">(everything in the accounts minus what the card owes)</span></p>` : ''}
    ${formEnd(S.errAt === 'chk', 'chkSave', ck ? 'Save another check' : 'Save money check')}` : '';
  return `<section class="panel"><header><h2><span class="stepn">2</span> Money check</h2>${ck ? `<span class="chip ok">✓ Done ${dshort(pd(ck.date))}</span>` : '<span class="chip idle">Not done yet</span>'}</header>${form}${unexplainedForm()}${checksList()}${vRecon()}</section>`;
}
/* ---------- does the money add up? (money check reconciliation) ---------- */
const CHK_KEYS = ['joint', 'bills', 'vaults', 'ef', 'aib', 'card'];
const efInUse = () => num(PL().efWeekly) > 0 || has(PL().efBalance);
function efStart(){ const d = [PL().efOn].concat(S.checks.filter(c => has(c.ef)).map(c => c.date)).filter(x => pd(x)).sort()[0]; return d || null; }
const chkComplete = c => ['joint', 'bills', 'vaults', 'aib', 'card'].every(k => has(c[k])) && (has(c.ef) || !efInUse() || !efStart() || c.date < efStart());
const poolOf = c => num(c.joint) + num(c.bills) + num(c.vaults) + num(c.ef) + num(c.aib) - num(c.card);
const localDay = stamp => { const x = new Date(stamp); return isNaN(x) ? null : new Date(x.getFullYear(), x.getMonth(), x.getDate()); };
const sharedBuy = x => ['joint', 'card', 'bills'].includes(x.paidFrom) && !x.sched;   // a purchase from our shared money (pre-orders are counted by their card charge); the month result and the year use this one rule
const wiseDue = w => { const h = S.bills.flatMap(b => b.history || []).find(x => x.wiseId === w.id); return pd(h && h.due) || pd(w.date); };   // the due day a transfer to Brazil paid
function flowRows(a, z, card0, opt = {}){ // money in and out of our shared accounts between a (exclusive) and z (inclusive); opt.own {a, z, done}: the bills are the ones due from a to z, whenever they were paid (done: only the ones already out, or only the ones still to leave)
  const inR = d => d && d > a && d <= z, rows = [], sIn = (x, stamp) => opt.sA ? stamp > opt.sA && stamp <= opt.sZ && !!pd(x.date) : inR(pd(x.date));   // between two money checks: by the time it was logged
  const own = opt.own, inOwn = d => own.done == null || (own.done ? d <= today() : d > today());
  const add = (kind, name, amt, d) => { if (Math.abs(amt) >= 0.005) rows.push({kind, name, amt, d: d || null}); };
  for (const r of opt.sA ? paydayRows(addDays(a, -1), z).filter(r => r.at > opt.sA && r.at <= opt.sZ) : paydayRows(a, z)) add(r.kind, r.name, r.amt, r.d);   // between two money checks: by when the pay landed
  for (const e of S.cardlog) if (e.type === 'refund' && sIn(e, mvStamp(e))) add('in', `Refund to the card${e.note ? ` (${e.note})` : ''}`, num(e.amount), pd(e.date));
  for (const b of billsTimeline()){
    if (['rory', 'thiago', 'nubank'].includes(b.account)){   // Brazil bills are counted by the Wise transfer; one not sent yet is still to leave this month
      if (b.account === 'nubank' && own && own.done === false) for (const o of billOpen(b, own.a, own.z)) if (o.due > today()) add('bill', occName(b, o.due), -o.amt, o.d);
      continue; }
    for (const o of own ? billDues(b, own.a, own.z) : billDays(b, a, z)) if (own ? inOwn(o.d) : opt.sA && o.out ? o.out > opt.sA && o.out <= opt.sZ : o.d > (opt.billA || a) && o.d <= (opt.billZ || z)) add('bill', occName(b, o.due), -o.amt, o.d);
  }
  for (const k of S.loans.flatMap(loanInst)) if (!['rory', 'thiago'].includes(k.l.paidFrom || 'bills') && inR(k.d)) add('bill', loanLabel(k), -k.amount, k.d);
  for (const k of S.klarna.flatMap(klarnaInst)) if (!['rory', 'thiago'].includes(k.p.paidFrom || 'card') && inR(k.d)) add('bill', klarnaLabel(k), -k.amount, k.d);
  for (const e of S.cardlog) if (e.type === 'scheduled' && inR(pd(e.date))) add('bill', e.note || 'Card charge', -num(e.amount), pd(e.date));
  for (const w of S.wise) if (!['thiago', 'rory'].includes(w.from)) if (own ? wiseDue(w) >= own.a && wiseDue(w) <= own.z && inOwn(pd(w.date)) : sIn(w, w.out || mvStamp(w))) add('bill', `Wise → Nubank${w.purpose ? ` (${w.purpose})` : ''}`, -num(w.eur), pd(w.date));
  { const apr = cardRateY(), cc = cardCycles(), real = cardIntLog();   // AIB adds interest once a month, on the statement date: the real amount once it's typed from the statement, an estimate until then
    for (const e of real){ const on = pd(e.date); if (inR(on)) add('bill', `Card interest on the ${dshort(pd(e.stmt))} statement`, -num(e.amount), on); }
    if (apr > 0 && num(card0) > 0){
      if (cc && !cc.estimated){ cc.list.forEach((c, i) => { const on = addDays(c.S, 1); if (inR(on) && !cardIntFor(iso(c.S))) add('bill', `Card interest on the ${dshort(c.S)} statement (estimate)`, -num(card0) * apr / 365 * (i ? dayDiff(cc.list[i - 1].S, c.S) : 30), on); }); }   // it reaches the card balance overnight after the statement
      else if (!real.some(e => inR(pd(e.date)))) add('bill', 'Card interest (estimate)', -num(card0) * apr / 365 * dayDiff(a, z));   // statement day unknown: spread day by day
    } }
  for (const x of S.spending) if (sharedBuy(x) && sIn(x, spendStamp(x))) add('spend', x.what || 'Purchase', -num(x.amount), pd(x.date));   // pre-orders are counted by their card charge above
  for (const m of S.moves) if (sIn(m, mvStamp(m))){   // moves between our own accounts change nothing; money from outside or out to a personal account does
    if (m.to === 'cash' || m.from === 'cash'){ if (inPool(m.from) !== inPool(m.to)) add('cash', `${mvRoute(m)} (cash at home)`, inPool(m.from) ? -num(m.amount) : num(m.amount), pd(m.date)); }
    else if (mvIn(m)) add('in', isAdd(m) ? `${addLabel(m)}${m.note ? ` (${m.note})` : ''}` : `${mvRoute(m)}${m.note ? ` (${m.note})` : ''}`, num(m.amount), pd(m.date));
    else if (mvOut(m)) add('out', `${mvRoute(m)}${m.note ? ` (${m.note})` : ''}`, -num(m.amount), pd(m.date));
  }
  { const i = efInterestBetween(a, z); if (i) add('in', 'Savings interest, after DIRT (estimate)', i); }
  return rows;
}
function reconcile(c0, c1){
  const a = pd(c0.date), z = pd(c1.date);
  if (!a || !z || z <= a) return null;
  const rows = flowRows(a, z, c0.card, {billA: chkEarly(c0) ? addDays(a, -1) : a, billZ: chkEarly(c1) ? addDays(z, -1) : z, sA: chkAt(c0), sZ: chkAt(c1)});
  const sum = k => rows.filter(r => r.kind === k).reduce((t, r) => t + r.amt, 0);
  const expected = rows.reduce((t, r) => t + r.amt, 0), actual = poolOf(c1) - poolOf(c0), gap = actual - expected;
  const tol = Math.max(15, rows.reduce((t, r) => t + Math.abs(r.amt), 0) * 0.02);
  return {a, z, rows, inSum: sum('in'), billSum: sum('bill'), spendSum: sum('spend'), outSum: sum('out'), cashSum: sum('cash'), expected, actual, gap, tol, ok: Math.abs(gap) <= tol, days: dayDiff(a, z), c1, note: c1.gapNote || ''};
}
function recPairs(){ return once('recPairs', () => {   // the pairs of money checks to compare, oldest first; nothing is worked out here, because most screens only need the last one
  const all = sortedChecks().filter(chkComplete), cs = all.filter((c, i) => !(all[i + 1] && all[i + 1].date === c.date));   // two checks on the same day: the later one replaces the earlier
  return cs.slice(1).map((c, i) => [cs[i], c]).filter(([c0, c1]) => has(c0.ef) === has(c1.ef));
}); }
const recOf = p => p ? once(`rec|${p[0].id}|${p[1].id}`, () => reconcile(p[0], p[1])) : null;   // one pair, worked out when a screen asks for it
const recFor = id => recOf(recPairs().find(p => p[1].id === id));   // the check with this id against the one before it
const recIn = (a, z) => recOf(recPairs().filter(p => p[1].date >= a && p[1].date <= z).pop());   // the last check between two dates
const latestRec = () => recOf(recPairs().at(-1));
const recState = r => !r ? 'idle' : r.ok ? 'ok' : r.note ? 'warn' : 'bad';
function recHeadline(r){
  if (!r) return '';
  if (r.ok) return `It adds up. Every euro between ${dshort(r.a)} and ${dshort(r.z)} is accounted for${Math.abs(r.gap) >= .5 ? ` (off by ${money(Math.abs(r.gap))}, within the margin)` : ''}.`;
  return r.gap < 0 ? `${money(-r.gap)} left the accounts between ${dshort(r.a)} and ${dshort(r.z)} and isn’t logged anywhere.` : `${money(r.gap)} more than expected is in the accounts between ${dshort(r.a)} and ${dshort(r.z)}.`;
}
function recHTML(r, opts = {}){
  if (!r) return '';
  const stt = recState(r), line = (l, v, b) => `<span>${b ? `<b>${l}</b>` : l}</span><span>${b ? `<b>${v}</b>` : v}</span>`;
  const sgn = v => `${v < 0 ? '−' : '+'}${money(Math.abs(v))}`;
  return `<div class="verdict ${stt}"><h3>${stt === 'ok' ? '✓ ' : stt === 'bad' ? '✕ ' : '! '}${esc(recHeadline(r))}</h3>
    ${!r.ok && !r.note ? `<p>${r.gap < 0 ? 'Usually a purchase that wasn’t logged, a Wise transfer that wasn’t logged, or a bill that cost more than its entry.' : 'Usually a refund or money in that wasn’t logged, or a bill that hasn’t gone out yet.'}</p>` : ''}
    ${r.note ? `<p><b>Explained:</b> ${esc(r.note)}</p>` : ''}</div>
    <div class="kv">${line('Money in<small>Paydays, refunds, money added</small>', sgn(r.inSum))}${line('Bills and debts<small>Wise and card interest too</small>', sgn(r.billSum))}${line('Logged purchases<small>From the Joint and the card</small>', sgn(r.spendSum))}${r.outSum ? line('Moved to a personal account', sgn(r.outSum)) : ''}${r.cashSum ? line('Taken out as cash at home', sgn(r.cashSum)) : ''}${line('Expected change', sgn(r.expected), true)}${line('Real change', sgn(r.actual), true)}${line('Difference', sgn(r.gap), true)}</div>
    ${opts.rows ? `<details><summary class="mut fs90">See every item counted</summary><div class="ledger">${r.rows.slice().sort((x, y) => (x.d || r.z) - (y.d || r.z)).map(x => `<div class="lrow"><span class="d"></span><span class="n">${esc(x.name)} <small>${x.d ? `${dshort(x.d)} · ` : ''}${x.kind === 'in' ? 'money in' : x.kind === 'spend' ? 'logged purchase' : x.kind === 'out' ? 'moved out' : 'bill or debt'}</small></span><span class="a">${sgn(x.amt)}</span></div>`).join('')}</div></details>` : ''}`;
}
function vRecon(){
  const r = latestRec(), cs = sortedChecks(), last = cs[cs.length - 1];
  const head = `<h3>Does the money add up?</h3><p class="mut fs85">The last two checks against what was logged.</p>`;
  if (!r) return `${head}<p class="mut">${last && !chkComplete(last) ? 'The last money check has empty boxes. Fill every box, including the emergency fund if you have one, so the system can check that every euro is accounted for.' : 'From the second complete money check on, the system works out what the accounts should hold and compares it with what they really hold. If money left without being logged, it shows here and in Rory’s report.'}</p>`;
  const f = (S.f.gap || {})[r.c1.id] ?? '';
  const act = !r.ok && S.canWrite ? `<div class="actions">${r.gap < 0 ? `<button class="btn strong" data-act="gapLog" data-id="${esc(r.c1.id)}">It was a purchase: log ${money(-r.gap)}</button><button class="btn" data-act="gapUnk" data-id="${esc(r.c1.id)}">Log it as unexplained</button>` : ''}</div>
    <div class="fld"><label for="f_gap_${esc(r.c1.id)}">${r.note ? 'Change the explanation' : 'Or explain it'} <small>Rory sees this next to the difference in the report</small></label><textarea id="f_gap_${esc(r.c1.id)}" data-f="gap.${esc(r.c1.id)}" placeholder="The electricity bill was €12 more than usual.">${esc(f || r.note)}</textarea></div>
    <div class="actions"><button class="btn" data-act="gapNote" data-id="${esc(r.c1.id)}">Save explanation</button></div>` : '';
  return `${head}${recHTML(r, {rows: true})}${act}
    <details><summary>How it’s counted</summary><p class="mut fs85">Counted as money in: each payday’s transfer to the Joint account, refunds, money moved in from outside and the savings interest (estimated). Counted as money out: bills, loans, Klarna, Wise transfers, card interest (the real amount from the statement once it’s typed in Money → Debts, an estimate until then; counted the day after the statement date, when AIB adds it), every purchase logged from the Joint account or the card, and money moved to a personal account. Moves between our own accounts don’t count. Differences under ${money(r.tol)} are ignored.</p></details>`;
}
async function gapAction(a, b){
  const r = recFor(b.dataset.id); if (!r) return;
  if (a === 'gapUnk'){ await unkSave({amount: -r.gap, date: r.c1.date, paidFrom: 'joint', at: chkBefore(r.c1), note: `Found by the money check of ${dshort(r.z)}`}); return; }
  if (a === 'gapLog'){
    S.f.spend = {date: r.c1.date, what: '', amount: (Math.round(-r.gap * 100) / 100).toFixed(2), cat: '', paidFrom: 'joint', who: '', kind: 'planned', told: 'after', at: chkBefore(r.c1), note: `Found by the money check of ${dshort(r.z)}`};
    S.tab = 'today'; S.todayOpen = 'log'; S.err = ''; render(); toast('Fill in what it was and who bought it, then save.'); return;
  }
  if (a === 'gapNote'){
    if (!needDb()) return;
    const t = String((S.f.gap || {})[r.c1.id] ?? '').trim(); if (!t){ toast('Write the explanation first.'); return; }
    try { await S.db.doc('checks/' + r.c1.id).update({gapNote: t, gapAt: new Date().toISOString()}); await logChange('check', `Money check of ${dshort(r.z)}: ${money(Math.abs(r.gap))} ${r.gap < 0 ? 'missing' : 'extra'}, explained: ${t}`); delete S.f.gap[r.c1.id]; toast('Explanation saved'); } catch (e) { writeErr(e); }
  }
}
/* ---------- the quick check: after an entry, does each account it changed match the bank? ---------- */
/* S.qc = {from, day, open, all}: what every account held before the first entry not checked yet; all: every account, asked from Money. The amounts shown are always worked out from the data, nothing is stored and no balance changes here. */
const qcRows = () => { if (!S.qc || S.qc.day !== iso(today())) return []; const n = accNow(); return Object.keys(ACC_NOW).filter(k => n[k] != null && (S.qc.all || (S.qc.from[k] != null && Math.abs(n[k] - S.qc.from[k]) >= .005))).map(k => ({k, v: n[k]})); };
const qcDiff = r => { const x = (S.f.qc || {})[r.k]; return has(x) ? Math.round((r.k === 'card' ? r.v - num(x) : num(x) - r.v) * 100) / 100 : null; };   // null: nothing typed
function qcLine(r){   // the real amount typed against ours: what's different, and the one thing to do about it
  const d = qcDiff(r); if (d == null) return '';
  const m = money(Math.abs(d));   // below zero: money left without being logged
  if (Math.abs(d) < .005) return '<p class="pos">✓ It matches.</p>';
  const buy = d < 0 && ['joint', 'card'].includes(r.k), add = d > 0 && ADD_TO.some(([k]) => k === r.k);
  return `<p class="neg">${m} ${d < 0 ? 'left and isn’t logged' : 'more than we logged'}.</p><button type="button" class="btn small" data-act="qcFix" data-k="${r.k}" data-v="${buy ? 'log' : add ? 'add' : 'move'}" data-amt="${Math.abs(d).toFixed(2)}">${buy ? 'Log a purchase' : add ? 'Log money added' : 'Log a move'}</button>`;
}
function qcCard(){
  const rows = S.canWrite && !S.todayOpen ? qcRows() : []; if (!rows.length) return '';
  const open = S.qc.open, ds = rows.map(qcDiff).filter(d => d != null), same = ds.length && ds.every(d => Math.abs(d) < .005);
  return `<div class="ios-qc" role="region" aria-label="Quick check"><div class="qh"><b>Does it match the bank?</b><button type="button" data-act="qcClose">${open ? 'Close' : 'Not now'}</button></div>
    ${rows.map(r => open ? `<div class="qf">${field('qc', r.k, `${mvShort(r.k)}${r.k === 'card' ? ' owes' : ''} <small>we have ${money(r.v)}</small>`, {money: true, ph: 'In the bank app'})}${qcLine(r)}</div>`
      : `<div class="qr"><span>${mvShort(r.k)}${r.k === 'card' ? ' owes <small>pending included</small>' : ''}</span><b>${money(r.v)}</b></div>`).join('')}
    ${open ? same ? '<button type="button" class="btn" data-act="qcOk">✓ It matches</button>' : '' : `<div class="qa"><button type="button" class="btn" data-act="qcOk">✓ It matches</button><button type="button" class="btn" data-act="qcOpen">It’s different</button></div>`}</div>`;
}
function qcAction(a, b){
  if (a === 'qcAll'){ S.qc = {from: {}, day: iso(today()), all: true, open: false}; S.f.qc = {}; render(); return; }
  if (a === 'qcOpen'){ S.qc.open = true; S.f.qc = {}; render(); return; }
  const k = b.dataset.k, amt = b.dataset.amt; S.qc = null; S.f.qc = {};
  if (a === 'qcOk') toast('Good, it matches');
  if (a === 'qcFix' && b.dataset.v === 'move'){ S.f.mv = {...S.f.mv, date: iso(today()), amount: amt}; goMove(); return; }
  if (a === 'qcFix'){
    if (b.dataset.v === 'log') S.f.spend = {date: iso(today()), what: '', amount: amt, cat: '', paidFrom: k, who: '', kind: 'need', told: 'after', note: ''};
    else S.f.add = {date: iso(today()), amount: amt, to: k, who: '', how: '', note: ''};
    S.tab = 'today'; S.todayOpen = b.dataset.v; S.err = ''; S.sheetEnter = true;
  }
  render();
}
