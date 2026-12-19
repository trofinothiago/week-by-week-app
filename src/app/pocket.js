/* ==== the Bills Pocket: will the money be there, day by day, and its weekly review ==== */
/* ---------- will the money be there? the Bills Pocket day by day, and room for new bills ---------- */
const accBills = acc => billsTimeline().filter(b => b.account === acc && !b.vault);   // the bills an account pays ('bills' or 'joint'): Vault bills are paid by the Vault (refilled the day before), card bills by the card payment
function newBillDates(x, a, z){ const out = []; if (!x || !x.start) return out; const step = Math.max(1, Math.round(num(x.every) || 1)), dd = Math.max(1, Math.min(28, Math.round(num(x.day) || x.start.getDate()))); for (let k = 0; k < Math.max(1, Math.round(num(x.months) || 12)); k++){ const d = dayIn(x.start.getFullYear(), x.start.getMonth() + k * step, dd); if (d >= a && d <= z && d >= x.start) out.push(d); } return out; }
function accOut(acc, a, z, opt = {}){   // every payment out of the Bills Pocket ('bills') or the Joint account ('joint') from a to z, both included: its bills, loans and Klarna; opt (Compare): drop, extra
  const out = [], dr = opt.drop, gone = (b0, d) => dr && dr.ids.includes(b0.id) && dr.from && d >= dr.from;   // drop: bills that would end from a date (Compare)
  for (const b0 of accBills(acc)){
    if (dr && dr.ids.includes(b0.id)){ for (const o of billDays(b0, a, z)) if (!gone(b0, o.due)) out.push({d: o.d, amt: o.amt, name: occName(b0, o.due), id: b0.id}); continue; }
    for (const o of billDays(b0, a, z)) out.push({d: o.d, amt: o.amt, name: occName(b0, o.due), id: b0.id, out: o.out});
  }
  for (const k of S.loans.flatMap(loanInst)) if ((k.l.paidFrom || 'bills') === acc && k.d >= a && k.d <= z) out.push({d: k.d, amt: k.amount, name: loanLabel(k), id: 'loan'});
  for (const k of S.klarna.flatMap(klarnaInst)) if (k.p.paidFrom === acc && k.d >= a && k.d <= z) out.push({d: k.d, amt: k.amount, name: klarnaLabel(k), id: 'klarna'});
  if (opt.extra) for (const d of newBillDates(opt.extra, a, z)) out.push({d, amt: num(opt.extra.amount), name: opt.extra.name || 'New bill', id: '__new'});
  return out;
}
function potOwed(acc, t = today()){   // money taken from the Bills Pocket (rule 1) or the Vault (rule 2) in the 60 days up to t, less what was put back since
  const rule = acc === 'bills' ? 1 : 2, near = x => pd(x.date) && x.date <= iso(t) && dayDiff(pd(x.date), t) <= 60, mv = S.moves.filter(near);
  const took = mv.filter(m => mvBreak(m) === rule).concat(rule === 1 ? pocketBuys().filter(near) : []).sort((a, b) => a.date.localeCompare(b.date));
  if (!took.length) return {took, from: null, owe: 0};
  const from = took[0].date, out = took.reduce((s2, m) => s2 + num(m.amount), 0), back = mv.filter(m => m.to === acc && m.from !== 'vaults' && m.date >= from).reduce((s2, m) => s2 + num(m.amount), 0);
  return {took, from, owe: Math.max(0, Math.round((out - back) * 100) / 100)};
}
const pocketBuys = () => S.spending.filter(x => x.paidFrom === 'bills' && pd(x.date));   // purchases paid with the Bills Pocket card: rule 1, logged as they happened
const chkAt = c => c.at || `${c.date}T23:59:59`;
const chkBefore = c => new Date(Date.parse(chkAt(c)) - 1000).toISOString();   // just before a check: money it found missing had already left
const chkEarly = c => { const x = new Date(c.at || ''); return !isNaN(x) && iso(localDay(c.at)) === c.date && x.getHours() < 12; };   // a check done before noon comes before that day's bills
function sinceCheck(acc, transfersIn){   // an account today (bills or joint): its last money check, plus what came in and went out since
  const t = today(), c = sortedChecks().filter(x => has(x[acc])).pop();
  if (!c) return {v: 0, known: false, ins: 0, outs: 0};
  const cAt = chkAt(c), ti = iso(t), after = stamp => stamp > cAt && stamp.slice(0, 10) <= ti;
  let [ins, outs] = transfersIn(after);   // the weekly transfers ticked since the check
  for (const m of S.moves) if (after(mvStamp(m))){ if (m.to === acc) ins += num(m.amount); if (m.from === acc) outs += num(m.amount); }
  for (const x of S.spending) if (x.paidFrom === acc && after(spendStamp(x))) outs += num(x.amount);   // from the Bills Pocket only when its card had to pay (rule 1)
  for (const x of accOut(acc, pd(c.date), t)) if (x.out ? x.out > cAt : x.d > pd(c.date) || chkEarly(c)) outs += x.amt;   // a check before noon comes before that day's bills; a payment made by hand knows its moment
  return {v: Math.round((num(c[acc]) + ins - outs) * 100) / 100, known: true, c, ins, outs};
}
const stepStamp = (wk, wsI, id) => (wk.transfersAt || {})[id] || `${iso(cardPayday(pd(wsI)))}T12:00:00`;
function pocketStart(){ return once('pocketStart', () => {   // what the Bills Pocket holds today
  return sinceCheck('bills', after => { let ins = 0;
    for (const [wsI, wk] of Object.entries(S.weeks)) if ((wk.transfers || {}).bills && after(stepStamp(wk, wsI, 'bills'))){ const am = (wk.amounts || {}).bills; ins += am && has(am.a) ? num(am.a) : num(st().transferBills); }
    return [ins, 0]; });
}); }
function pocketSim(opt = {}){   // from today: each week's transfer lands on payday, each bill leaves on its date; opt.out: the bills of those days, when they're already worked out
  if (!flow().configured) return null;
  const t = today(), z = addDays(t, opt.days || 91), tB = opt.tB != null ? opt.tB : num(st().transferBills), s0 = opt.s0 || pocketStart();
  const v = s0.v + num(opt.topUp), ev = [];
  for (let ws = weekStartOf(t); ws <= z; ws = addDays(ws, 7)){
    if ((((S.weeks[iso(ws)] || {}).transfers) || {}).bills) continue;   // already in the balance
    let d = cardPayday(ws); if (d < t) d = t;   // a late transfer should go in today
    if (d <= z && tB > 0) ev.push({d, amt: tB, name: 'Weekly transfer in', kind: 'in'});
  }
  const W = simWalk(v, t, ev.concat((opt.out || accOut('bills', addDays(t, 1), z, opt)).map(x => ({...x, kind: 'out'}))));
  return {...W, s0, rows: W.rows.filter(r => r.kind === 'out'), tB, z};
}
function simWalk(v, t, ev){   // an account day by day from v today: money in and out on their days (on the same day, a bill is assumed to go out before money lands); the lowest point and the first day it would be short
  ev.sort((a, b) => a.d - b.d || (a.kind === 'out' ? -1 : 1));
  let min = {v, d: t, name: ''}, first = null; const rows = [], pts = [{d: t, v}];
  for (const e of ev){
    const before = v; v = Math.round((v + (e.kind === 'in' ? e.amt : -e.amt)) * 100) / 100; rows.push({...e, before, after: v, ok: v >= -.005});
    if (e.kind === 'out'){ if (v < min.v) min = {v, d: e.d, name: e.name}; if (!first && v < -.005) first = {d: e.d, name: e.name, short: -v, amt: e.amt}; }
    pts.push({d: e.d, v});
  }
  return {rows, min, first, pts, end: v};
}
/* the Joint account day by day: needed when a pay comes monthly or every 2 weeks, so the weekly transfers live on what the Joint account holds */
function stepSent(wsI, x){   // what a ticked weekly transfer really moved: the real amount typed, the week's Vault split, the card payment logged, the plan of that week, else today's plan
  const wk = S.weeks[wsI] || {}, am = (wk.amounts || {})[x.id];
  if (am && has(am.a)) return num(am.a);
  if (x.id === 'vaults' && wk.vaultSplit) return Object.values(wk.vaultSplit).reduce((t, y) => t + num(y), 0);
  if (x.id === 'aib' && weekCardPay(wsI)) return num(weekCardPay(wsI).amount);
  if (am && has(am.p)) return num(am.p);
  return x.amount;
}
function jointStart(){ return once('jointStart', () => {   // the Joint account today
  return sinceCheck('joint', after => { let ins = 0, outs = 0;
    for (const [wsI, wk] of Object.entries(S.weeks)){ const tr = wk.transfers || {};
      for (const x of transferSteps()){
        if (!tr[x.id] || x.amount == null || !(STEP_IN[x.id] || x.fc === 'joint') || !after(stepStamp(wk, wsI, x.id))) continue;
        if (STEP_IN[x.id]) ins += stepSent(wsI, x); else outs += stepSent(wsI, x);
      } }
    return [ins, outs]; });
}); }
function jointSim(opt = {}){   // from today: each pay on its real day, the weekly transfers and the shop out, Joint bills on their dates
  if (!flow().configured) return null;
  const t = today(), z = addDays(t, opt.days || 91), s0 = jointStart(), ev = [];
  const shop = essentialsLearned().amount || 0;   // the shop, cigarettes and drinks: what they really cost each week
  for (let ws = weekStartOf(t); ws <= z; ws = addDays(ws, 7)){
    const wsI = iso(ws), tr = (S.weeks[wsI] || {}).transfers || {}, cur = wsI === iso(weekStartOf(t));
    for (const who of ['rory', 'thiago']){ if (tr[who]) continue; const p2 = payDate(who, ws); if (!p2) continue; const d = p2.d < t ? t : p2.d; if (d <= z && toJointPay(who) > 0) ev.push({d, amt: toJointPay(who), name: `${WHO_INC[who].name}’s pay`, kind: 'in'}); }
    let cp = cardPayday(ws); if (cp < t) cp = t;
    if (cp <= z) for (const x of stepsFor(ws)) if (!STEP_IN[x.id] && x.fc === 'joint' && x.amount > 0 && !(x.id === 'aib' ? weekCardPay(wsI) : tr[x.id])) ev.push({d: cp, amt: x.amount, name: shortRoute(x.from, x.to), kind: 'out'});
    const left = cur ? Math.max(0, shop - sumAmt(weekSpending(ws, 'joint').filter(x => ESS_CATS.includes(x.cat)))) : shop;
    if (left > 0) ev.push({d: ws < t ? t : ws, amt: left, name: 'Shop, cigarettes and drinks', kind: 'out'});
  }
  return {...simWalk(s0.v, t, ev.concat(accOut('joint', addDays(t, 1), z).map(x => ({...x, kind: 'out'})))), s0};
}
function bestDay(opt){   // the day of the month that keeps the Bills Pocket highest: for a bill already in (opt.id) or a new one (opt.extra)
  const a = addDays(today(), 1), z = addDays(today(), 91), x = opt.extra, bs = accBills('bills').filter(b => b.id === opt.id);
  const rest = once('billsAhead', () => accOut('bills', a, z)).filter(o => o.id !== opt.id);   // every other bill stays on its days: worked out once for the 28 tries
  let best = null;
  for (let d = 1; d <= 28; d++){
    const own = x ? newBillDates({...x, day: d}, a, z).map(y => ({d: y, amt: num(x.amount), name: x.name || 'New bill', id: '__new'})) : bs.flatMap(b => occurrences({...b, dueDay: d}, a, z).map(y => ({d: y, amt: num(b.amount), name: b.name, id: b.id})));
    const r = pocketSim({days: 91, s0: opt.s0, out: rest.concat(own)}); if (!r) return null;
    if (!best || r.min.v > best.min + .005) best = {day: d, min: r.min.v, first: r.first};
  }
  return best;
}
const ordinal = n => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
function dueAdvice(){ return once('dueAdvice', () => {   // will every bill find its money? if not: the one-off top-up that fixes it, and the due dates worth moving
  if (!flow().configured) return null;
  const s0 = pocketStart(), base = pocketSim({days: 91, s0}), list = [];
  if (base.first){
    for (const b of accBills('bills').filter(x => x.active !== false && !x._seg && x.freq === 'monthly' && num(x.amount) >= 25)){
      const bd = bestDay({id: b.id, s0}); if (!bd || bd.day === num(b.dueDay)) continue;
      if (bd.min > base.min.v + 20) list.push({b, day: bd.day, min: bd.min, fixes: bd.min >= -.005, gain: bd.min - base.min.v});
    }
    list.sort((x, y) => (y.fixes - x.fixes) || y.gain - x.gain);
  }
  const joint = anyNotWeekly() ? jointSim() : null;   // with a monthly or 2-weekly pay, the Joint account has to carry the weeks in between
  return {base, s0, list: list.slice(0, 3), topUp: base.first ? Math.ceil(-base.min.v) : 0, joint};
}); }
function billRoom(){   // can we take on a new bill or payment plan? honest answer, with the reasons
  const fl = flow(); if (!fl.configured) return null;
  const pr = project(0), c = commitAt(monthStart(today()), {payoff: pr && pr.payoff}), A = dueAdvice(), why = [];
  let st2 = 'ok';
  if (c.pct != null && c.pct > .8){ st2 = 'bad'; why.push(`${pctTxt(c.pct)} of our income is already promised (over 80%)`); }
  if (fl.jointDay < -.5){ st2 = 'bad'; why.push(`the weekly transfers already take ${money(-fl.jointDay)} a week more than comes in`); }
  else if (fl.free < -.5){ st2 = 'bad'; why.push(`the shop, cigarettes and drinks already need ${money(-fl.free)} a week more than stays in the Joint account`); }
  if (A && A.base.first && dayDiff(today(), A.base.first.d) <= 60){ st2 = 'bad'; why.push(`the Bills Pocket would be ${money(A.base.first.short)} short on ${dshort(A.base.first.d)} (${A.base.first.name})`); }
  if (A && A.joint && A.joint.first && dayDiff(today(), A.joint.first.d) <= 60){ st2 = 'bad'; why.push(`the Joint account would be ${money(A.joint.first.short)} short on ${dshort(A.joint.first.d)}, before the next pay`); }
  if (st2 === 'ok' && c.pct > .65){ st2 = 'warn'; why.push(`${pctTxt(c.pct)} of our income is already promised (65–80% is tight)`); }
  const room = st2 === 'bad' ? 0 : Math.max(0, c.income * (st2 === 'ok' ? .65 : .8) - c.committed);
  if (st2 === 'warn' && room < 5){ st2 = 'bad'; }
  const notes = [];
  if (st().holdBills) notes.push('Some bills aren’t in the system yet; the Bills Pocket reserve for them is already counted as promised.');
  return {st: st2, why, room, c, A, notes, head: st2 === 'bad' ? 'No new bills or payment plans for now' : st2 === 'warn' ? `Tight: a new bill only if it replaces another one (up to ${money(room).replace('.00', '')} a month)` : `Room for a new bill: up to ${money(room).replace('.00', '')} a month`};
}
function newBillCheck(x){   // a bill we're thinking of taking on: does the Bills Pocket still find the money, and which day suits it best
  const A = dueAdvice(); if (!A || !x || !(num(x.amount) > 0) || !x.start) return null;
  const r = pocketSim({days: 91, s0: A.s0, extra: x}), bd = x.fixedDay ? null : bestDay({extra: x, s0: A.s0});
  return {r, bd, ok: !r.first};
}
function newBillCheckHtml(x, room){
  const k = newBillCheck(x); if (!k) return '';
  const R = room || billRoom(), mo = num(x.amount);
  const fits = R && R.st !== 'bad' && mo <= R.room + .005;
  return `<div class="verdict ${!k.ok ? 'bad' : fits ? 'ok' : 'warn'}"><h3>${!k.ok ? `The Bills Pocket would be ${money(k.r.first.short)} short on ${dshort(k.r.first.d)}` : fits ? 'The money is there for it' : 'The Bills Pocket copes, but the budget says no'}</h3>
    <p>${k.ok ? `With it, the Bills Pocket’s lowest point in the next 13 weeks is ${money(k.r.min.v)} (${dshort(k.r.min.d)}).` : `That’s when ${esc(k.r.first.name)} goes out.`}${R ? ` ${esc(R.head)}.` : ''}</p>
    ${k.bd && x.day && k.bd.day !== Math.round(num(x.day)) && k.bd.min > k.r.min.v + 5 ? `<p><b>Best due day: the ${ordinal(k.bd.day)}</b>. Then the lowest point is ${money(k.bd.min)}${k.bd.first ? '' : ' and every bill finds its money'}.</p>` : k.bd ? `<p>Day ${Math.round(num(x.day)) || k.bd.day} works: no better day for it.</p>` : ''}</div>`;
}
function pocketPanel(opts = {}){   // Plan → Budget: will every bill find its money?
  const A = dueAdvice(); if (!A) return '';
  const R = billRoom(), b = A.base, C = RC_LIVE, t = today();
  const pts = b.pts.filter((p, i, a) => i === a.length - 1 || !a[i + 1] || iso(a[i + 1].d) !== iso(p.d));
  const head = b.first ? `<div class="verdict bad"><h3>✕ Not yet: the Bills Pocket would be ${money(b.first.short)} short on ${fWD.format(b.first.d)} ${dshort(b.first.d)}</h3><p>That’s when ${esc(b.first.name)} (${money(b.first.amt)}) goes out. Lowest point ${money(b.min.v)} on ${dshort(b.min.d)}.</p></div>`
    : `<div class="verdict ok"><h3>✓ Yes: every bill in the next 13 weeks finds its money</h3><p>Lowest point ${money(b.min.v)} on ${dshort(b.min.d)}${b.min.name ? `, after ${esc(b.min.name)}` : ''}.</p></div>`;
  const fixes = b.first ? `<h3>How to fix it</h3><ol class="moves">
      <li><b>Once:</b> move ${money(A.topUp)} from the Joint account to the Bills Pocket before ${dshort(b.first.d)} (Money → Transfers). Topping it up is fine; only taking money out breaks rule 1.</li>
      ${(A.list.some(x => x.fixes) ? A.list.filter(x => x.fixes).slice(0, 2) : A.list.slice(0, 1)).map(x => `<li><b>For good:</b> ask to move ${esc(x.b.name)} from the ${ordinal(num(x.b.dueDay))} to the <b>${ordinal(x.day)}</b>. ${x.fixes ? 'Then every bill finds its money.' : `Then the lowest point is ${money(x.min)}.`}</li>`).join('')}
      ${A.list.length ? '' : '<li>No single due-date change fixes it: the top-up is the way, and the weekly transfer builds the cushion from then on.</li>'}</ol>` : '';
  const next = b.rows.filter(r => r.d <= addDays(t, 42));
  const list = `<details${b.first ? ' open' : ''}><summary class="mut">Every bill, the next 6 weeks${b.first ? '' : ': all ✓'}</summary>${next.length ? `<div class="ledger">${next.map(r => `<div class="lrow"><span class="d">${fWD.format(r.d)} ${dshort(r.d)}</span><span class="n">${r.ok ? '✓' : '<b class="neg">✕</b>'} ${esc(r.name)} <small>${money(r.before)} before, ${money(r.after)} after</small></span><span class="a">${money(r.amt)}</span></div>`).join('')}</div>` : '<p class="mut">No bills from the Bills Pocket in the next 6 weeks.</p>'}</details>`;
  const room = R ? `<h3>New bills</h3><div class="verdict ${R.st}"><h3>${R.st === 'bad' ? '✕ ' : R.st === 'warn' ? '! ' : '✓ '}${esc(R.head)}</h3>${R.why.length ? `<p>Because ${esc(R.why.join('; '))}.</p>` : '<p>Under 65% of income promised, and the Bills Pocket finds the money for every bill.</p>'}${R.notes.map(n => `<p class="mut fs88">${esc(n)}</p>`).join('')}</div><p class="mut fs88">Try one first in “What if?” below, with its due day: it says if the money is there and which day suits it best.</p>` : '';
  return `<section class="panel" id="pocketPanel"><header><h2>Will the money be there?</h2><span class="mut fs85">Bills Pocket, the next 13 weeks</span></header>
    ${head}
    <div class="chartwrap">${lineChartSVG([pts[0]], pts.slice(1), C, {label: 'Bills Pocket balance, day by day', color: C.s1, endLabel: shortMoney(b.end)})}</div>
    ${fixes}${list}${A.joint ? (() => { const J = A.joint; const whoM = ['rory', 'thiago'].filter(w => payFreq(w) !== 'weekly').map(w => `${WHO_INC[w].name} (${payText(w).toLowerCase()})`).join(' and ');
      return `<h3>The Joint account between paydays</h3><p class="mut fs88">${esc(whoM)} isn’t paid every week, so the Joint account has to carry the weekly transfers and the shop until the next pay.</p>
      <div class="verdict ${J.first ? 'bad' : 'ok'}"><h3>${J.first ? `✕ It would be ${money(J.first.short)} short on ${fWD.format(J.first.d)} ${dshort(J.first.d)}` : '✓ It carries every week until the next pay'}</h3><p>${J.first ? `When ${esc(J.first.name)} goes out. Keep ${money(Math.ceil(-J.min.v))} more in the Joint account after payday: in a pay week, not all the money is free.` : `Lowest point ${money(J.min.v)} on ${dshort(J.min.d)}${J.min.name ? `, after ${esc(J.min.name)}` : ''}.`} ${J.s0.known ? `Starts from about ${money(J.s0.v)} today.` : 'No money check yet: starts from €0.'} Wants aren’t counted: they come out of the free money.</p></div>
      <div class="chartwrap">${lineChartSVG([J.pts[0]], J.pts.slice(1).filter((p, i, a) => i === a.length - 1 || iso(a[i + 1].d) !== iso(p.d)), C, {label: 'Joint account balance, day by day', color: C.s2, endLabel: shortMoney(J.end)})}</div>`; })() : ''}${room}
    <p class="mut fs85">${A.s0.known ? `Starts from the money check of ${dshort(pd(A.s0.c.date))} (${money(A.s0.c.bills)}), plus ${money(A.s0.ins)} in and ${money(A.s0.outs)} out since: about ${money(A.s0.v)} today.` : 'No money check yet, so it starts from €0: do the first check for a real start.'} Each week’s ${money(b.tB)} lands on payday; a bill due that same day is assumed to go first. Vault bills are paid by their Vault, card bills by the card payment.</p></section>`;
}
/* ---------- Bills Pocket review: once every bill is in, the lowest weekly transfer that still pays every bill on its day, and where the money it frees goes ---------- */
/* the rule (18 Dec 2026): what goes in each week is what the bills cost on average. A dip ahead is a one-off: it's filled once, never with a higher transfer for good. Only bills that cost more raise the weekly amount */
const POCKET_FLOOR = 50;   // the cushion: the weekly amount is only ever lowered when the Bills Pocket still keeps this
const pocketBase = need => Math.max(0, Math.ceil((need - .001) / 5) * 5);   // the bills' weekly average, rounded up to €5
function safeTransfer(opt = {}){   // the weekly amount the bills need: the average when it's above what we send; below it, the lowest that still passes the day-by-day test for 26 weeks, else what we send now; opt: a plan in or bills out (Compare)
  const fl = flow(); if (!fl.configured || !(fl.needBills > 0)) return null;
  const tB = num(st().transferBills), lo = pocketBase(fl.needBills + num(opt.needDelta));
  const owed = potOwed('bills').owe;   // money owed back to the Bills Pocket (rule 1) is put back, not paid for by the weekly amount
  const run = {days: 182, out: accOut('bills', addDays(today(), 1), addDays(today(), 182), opt), topUp: owed};   // the same bills whatever the transfer: only the amount changes from one try to the next
  for (let v = lo; v < tB; v += 5){ const sm = pocketSim({...run, tB: v}); if (sm && !sm.first && sm.min.v >= POCKET_FLOOR) return {v, min: sm.min}; }
  const v = Math.max(lo, tB), sm = pocketSim({...run, tB: v}); return sm ? {v, min: sm.min} : null;
}
function pocketTop(){   // a dip ahead: how much to put in once, by when, and the same in equal parts over the paydays before it
  const A = dueAdvice(); if (!A || !A.base.first) return null;
  const t = today(), by = addDays(A.base.first.d, -1), days = [], owed = Math.min(potOwed('bills').owe, A.topUp);
  for (let ws = weekStartOf(t); ws <= by; ws = addDays(ws, 7)){ const d = cardPayday(ws); if (d > t && d <= by) days.push(d); }
  return {amt: A.topUp, by, first: A.base.first, owed, days, each: days.length > 1 ? Math.ceil(A.topUp / days.length) : 0};
}
function goMove(){ S.tab = 'money'; S.sub.money = 'transfers'; S.todayOpen = ''; S.err = ''; (S.eOpen ||= {})['fold:money/transfers:Move money between accounts'] = true; render(); document.getElementById('movesPanel')?.scrollIntoView({block: 'start'}); }   // the form for a move between accounts, open
const pocketTopLine = T => `Put ${money(T.amt)} in the Bills Pocket once, by ${fWD.format(T.by)} ${dshort(T.by)}${T.each ? `, or ${money(T.each)} on each payday before then (${T.days.map(dshort).join(', ')})` : ''}${T.owed > .5 ? `. ${money(T.owed)} of it is money taken from it that’s still to go back (rule 1)` : ''}.`;
function pocketUp(){   // the bills that made the average go up since the weekly amount was last agreed: new ones, and the ones that cost more
  const a = st().pocketReview || {}, since = a.raisedOn || a.on || ''; if (!since) return [];
  return activeBills().filter(b => b.account === 'bills' && !b.vault && !billOff(b)).map(b => ({b, was: String(b.createdAt || '').slice(0, 10) > since ? 0 : (billHist(b).filter(h => h.date <= since).pop() || {}).amount ?? num(b.amount)})).filter(x => num(x.b.amount) > num(x.was) + .5);
}
const PR_GOAL = {ef: 'the emergency fund', card: 'the AIB card'};
function pocketReview(){ return once('pocketReview', () => {
  const fl = flow(); if (!fl.configured || !(fl.needBills > 0)) return null;
  const s = st(), tB = num(s.transferBills), sf = safeTransfer(), complete = !s.holdBills, applied = s.pocketReview || null;
  if (!sf) return null;
  const freed = Math.max(0, tB - sf.v), raise = Math.max(0, sf.v - tB);
  const known = essentialsKnown(), gap = known ? Math.max(0, Math.ceil(-fl.free * 100) / 100) : null;
  const toGap = known ? Math.min(freed, gap) : freed, rest = known ? Math.floor((freed - toGap) / 5) * 5 : 0, stays = Math.round((freed - rest) * 100) / 100;
  const P = planState(), cs = cardState(), goal = !P.done.starter ? 'ef' : cs && cs.bal > .005 ? 'card' : 'ef';
  const minFree = applied && pd(applied.on) && dayDiff(pd(applied.on), today()) < 56 ? 20 : 5;   // just changed: only offer again for a real difference
  return {offer: complete && freed >= minFree, minFree, tB, need: fl.needBills, safe: sf.v, min: sf.min, freed, raise, complete, known, gap, toGap, stays, rest, goal, applied, P, cs};
}); }
function prGoalMove(){   // the money the review sent to a goal moves on when that goal is done
  const a = st().pocketReview; if (!a || !(num(a.rest) > 0)) return null;
  const P = planState(), cs = cardState();
  if (a.goal === 'ef' && P.done.starter && cs && cs.bal > .005) return {from: 'ef', to: 'card', amt: num(a.rest), why: `The starter emergency fund is ready (${money(P.sim.e0.amount)})`};
  if (a.goal === 'card' && cs && cs.bal <= .005) return {from: 'card', to: 'ef', amt: num(a.rest), why: 'The AIB card is at €0'};
  return null;
}
async function freezeTicked(ids){   // weeks already ticked keep the amounts they really had, before a plan amount changes
  for (const [wsI, wk] of Object.entries(S.weeks)){
    const tr = wk.transfers || {}, am = {...(wk.amounts || {})}; let ch = false;
    for (const x of stepsFor(pd(wsI))) if (ids.includes(x.id) && tr[x.id] && x.amount != null && !(am[x.id] && has(am[x.id].a))){ am[x.id] = {a: num(x.amount), p: num(x.amount), n: x.to}; ch = true; }
    if (ch) await weekUpdate(wsI, {amounts: am}, true);
  }
}
async function prApply(){
  const R = pocketReview(); if (!R || !R.offer || !needDb()) return;
  if (!S.confirmPr){ S.confirmPr = true; toast('Click again to confirm: you both agree.'); render(); return; } S.confirmPr = false;
  try {
    await freezeTicked(['bills', 'ef']);
    const s = st(), p = PL(), at = new Date().toISOString();
    const rec = {on: iso(today()), from: R.tB, to: R.safe, stays: R.stays, rest: R.rest, goal: R.goal, base: {efWeekly: num(p.efWeekly), cardWeekly: num(s.cardWeekly)}, at};
    const patchS = {transferBills: R.safe, pocketReview: rec, updatedAt: at};
    if (R.rest > 0 && R.goal === 'card') patchS.cardWeekly = num(s.cardWeekly) + R.rest;
    await S.db.doc('config/settings').update(patchS);
    if (R.rest > 0 && R.goal === 'ef') await S.db.doc('config/plan').update({efWeekly: num(p.efWeekly) + R.rest, updatedAt: at});
    await logChange('decision', `Agreed by Thiago and Rory: the Bills Pocket goes from ${money(R.tB)} to ${money(R.safe)} a week (every bill is in; the day-by-day test for the next 26 weeks keeps it above ${money(POCKET_FLOOR)}, lowest ${money(R.min.v)} on ${dshort(R.min.d)}). The ${money(R.freed)} it frees: ${R.stays > 0 ? `${money(R.stays)} stays in the Joint account${R.known && R.gap > 0 ? ' to close the gap for the shop, cigarettes and drinks' : ''}` : ''}${R.stays > 0 && R.rest > 0 ? '; ' : ''}${R.rest > 0 ? `${money(R.rest)} more a week to ${PR_GOAL[R.goal]} (${R.goal === 'ef' ? `${money(p.efWeekly)} → ${money(num(p.efWeekly) + R.rest)}` : `${money(s.cardWeekly)} → ${money(num(s.cardWeekly) + R.rest)}`})` : ''}. From the week of ${dshort(weekStartOf(today()))}${((S.weeks[iso(weekStartOf(today()))] || {}).transfers || {}).bills ? ' (this week’s transfer was already sent: the new amount starts next week)' : ''}.`);
    toast('Applied'); render();
  } catch (e) { writeErr(e); }
}
function prTop(){   // the one-off top-up, ready to log once the money has moved in Revolut
  const T = pocketTop(); if (!T) return;
  S.f.mv = {date: iso(today()), from: 'joint', to: 'bills', amount: T.amt.toFixed(2), note: `One-off top-up for ${T.first.name} on ${dshort(T.first.d)}`, kind: 'extra', bill: ''};
  goMove(); toast('Move it in Revolut first, then save it here.');
}
async function prRaise(){
  const R = pocketReview(); if (!R || !(R.raise > 0) || !needDb()) return;
  if (!S.confirmPr){ S.confirmPr = true; toast('Click again to confirm: you both agree.'); render(); return; } S.confirmPr = false;
  try {
    await freezeTicked(['bills']);
    const up = pocketUp(), at = new Date().toISOString();
    await S.db.doc('config/settings').update({transferBills: R.safe, pocketReview: {...(st().pocketReview || {}), raisedOn: iso(today())}, updatedAt: at});
    await logChange('decision', `Agreed by Thiago and Rory: the Bills Pocket goes from ${money(R.tB)} to ${money(R.safe)} a week, because its bills cost ${money(R.need)} a week on average now${up.length ? ` (${up.slice(0, 4).map(x => `${x.b.name} ${x.was ? `${money(x.was)} → ` : 'new, '}${money(x.b.amount)}`).join('; ')})` : ''}.`);
    toast('Raised'); render();
  } catch (e) { writeErr(e); }
}
async function prMove(){
  const M = prGoalMove(); if (!M || !needDb()) return;
  try {
    const s = st(), p = PL(), at = new Date().toISOString(), a = {...s.pocketReview, goal: M.to, movedOn: iso(today())};
    await freezeTicked(['ef']);
    if (M.from === 'ef'){ await S.db.doc('config/plan').update({efWeekly: Math.max(0, num(p.efWeekly) - M.amt), updatedAt: at}); await S.db.doc('config/settings').update({cardWeekly: num(s.cardWeekly) + M.amt, pocketReview: a, updatedAt: at}); }
    else { await S.db.doc('config/settings').update({cardWeekly: Math.max(0, num(s.cardWeekly) - M.amt), pocketReview: a, updatedAt: at}); await S.db.doc('config/plan').update({efWeekly: num(p.efWeekly) + M.amt, updatedAt: at}); }
    await logChange('decision', `${M.why}: the ${money(M.amt)} a week freed from the Bills Pocket now goes to ${PR_GOAL[M.to]} instead of ${PR_GOAL[M.from]}.`);
    toast('Moved'); render();
  } catch (e) { writeErr(e); }
}
function reviewSplit(R){
  return R.freed >= 5 ? `<ol class="moves">
      ${R.known ? (R.gap > 0 ? `<li><b>${money(R.toGap)}</b> stays in the Joint account and closes the gap for the shop, cigarettes and drinks (they need ${money(R.gap)} a week more than stays there now${R.toGap < R.gap ? `; ${money(R.gap - R.toGap)} still missing` : ': the gap closes'}). This stops the shop going on the card: no new debt comes first.</li>` : '<li>The shop, cigarettes and drinks already fit: nothing is needed for them.</li>') : `<li>The shop, cigarettes and drinks aren’t learned yet, so all of it stays in the Joint account for now; the split follows once the system knows what they cost.</li>`}
      ${R.rest > 0 ? `<li><b>${money(R.rest)} more a week to ${PR_GOAL[R.goal]}</b> (${R.goal === 'ef' ? `${money(PL().efWeekly)} → ${money(num(PL().efWeekly) + R.rest)}: the starter fund (${money(R.P.T.starter)}) comes before the card, so an emergency doesn’t go back on it` : `${money(st().cardWeekly)} → ${money(num(st().cardWeekly) + R.rest)}: 13.8% a year, the most expensive money we have`}).</li>` : ''}
      ${R.stays - R.toGap >= .5 ? `<li>${money(R.stays - R.toGap)} stays in the Joint account (less than €5; it reaches the plan through the Sunday rule).</li>` : ''}</ol>` : '';
}
function reviewPanel(){
  const R = pocketReview(); if (!R) return '';
  const head = `<section class="panel" id="reviewPanel"><header><h2>Bills Pocket review</h2><span class="mut fs85">What it really needs each week</span></header>`;
  const T = pocketTop(), up = pocketUp();
  const kv = `<div class="kv"><span>The bills, on average</span><span>${money(R.need)} a week</span><span>Sent now</span><span><b>${money(R.tB)}</b> a week</span>${R.safe !== R.tB ? `<span>Enough</span><span><b>${money(R.safe)}</b> a week</span>` : ''}${T ? `<span>To put in once</span><span><b>${money(T.amt)}</b> by ${dshort(T.by)}</span>` : `<span>Lowest point in 26 weeks</span><span>${money(R.min.v)} on ${dshort(R.min.d)}</span>`}</div>
    ${T ? `<p class="banner mt8">${esc(pocketTopLine(T))}</p>${S.canWrite ? '<div class="actions"><button class="btn strong" data-act="prTop">Log the move</button></div>' : ''}` : ''}
    <p class="mut fs85">The weekly amount is what the bills cost on average, rounded up to €5. Some weeks more goes out (the mortgage, electricity): a dip is filled once, and never raises the weekly amount. Only bills that cost more do.</p>`;
  if (R.raise > 0) return `${head}<div class="verdict bad"><h3>✕ The bills cost more now: ${money(R.safe)} a week</h3><p>${money(R.tB)} is less than they cost on average (${money(R.need)} a week)${up.length ? `. What went up: ${up.slice(0, 4).map(x => `${esc(x.b.name)} ${x.was ? `${money(x.was)} → ` : 'is new, '}${money(x.b.amount)}`).join('; ')}` : ''}. Either a bill goes, or the transfer goes up by ${money(R.raise)} a week: decide it together.</p>${S.canWrite ? `<div class="actions"><button class="btn strong" data-act="prRaise">${S.confirmPr ? 'Click again: we both agree' : `We both agree: raise it to ${money(R.safe)}`}</button></div>` : ''}</div>${kv}</section>`;
  const split = reviewSplit(R);
  if (!R.complete) return `${head}<div class="verdict idle"><h3>Waiting: some bills aren’t in the system yet</h3><p>The Bills Pocket stays at ${money(R.tB)} until every bill is in (Settings → Setup: untick “Some bills aren’t in the system yet”). Only then is the average real.${R.freed >= 5 ? ` With the bills in today, ${money(R.safe)} would be enough, freeing about ${money(R.freed)} a week.` : ''}</p></div>${kv}</section>`;
  if (!R.offer) return `${head}<div class="verdict ok"><h3>✓ ${money(R.tB)} a week covers the bills</h3><p>They cost ${money(R.need)} a week on average${T ? ', so the weekly amount stays. What’s missing is one dip ahead' : R.freed >= 5 ? `; ${money(R.safe)} would be enough` : ''}${R.freed >= 5 ? ` yet (it was changed on ${dshort(pd(R.applied.on))}; it’s offered again for ${money(R.minFree)} or more)` : ''}.</p></div>${kv}${R.applied && num(R.applied.to) === R.tB ? `<p class="mut fs85">Agreed on ${dlong(pd(R.applied.on))}: ${money(R.applied.from)} → ${money(R.applied.to)}${num(R.applied.rest) > 0 ? `, ${money(R.applied.rest)} a week to ${PR_GOAL[R.applied.goal]}` : ''}.</p>` : ''}</section>`;
  return `${head}<div class="verdict warn"><h3>The Bills Pocket can go down to ${money(R.safe)} a week, freeing ${money(R.freed)}</h3><p>Every bill is in, and the day-by-day test still pays all of them on time. The money already in the Bills Pocket stays there (rule 1): it just needs less each week from now on.</p></div>
    ${kv}<h3>Where the ${money(R.freed)} goes, in the order of our plan</h3>${split}
    ${S.canWrite ? `<div class="actions"><button class="btn strong" data-act="prApply">${S.confirmPr ? 'Click again: we both agree' : 'We both agree: apply it'}</button></div><p class="mut fs85">It changes the Bills Pocket transfer${R.rest > 0 ? ` and the ${R.goal === 'ef' ? 'emergency fund' : 'card'} payment` : ''} in Setup, keeps the weeks already sent as they were, and records the decision in History. Talk to Rory first.</p>` : ''}</section>`;
}
function reviewTodos(){
  const R = pocketReview(), out = []; if (!R) return out;
  if (R.raise > 0) out.push({st: 'bad', txt: `The Bills Pocket’s bills cost ${money(R.need)} a week on average now, more than the ${money(R.tB)} we send. Decide together: drop a bill, or send ${money(R.safe)}.`, to: 'budget', btn: 'See why'});
  else if (R.offer) out.push({st: 'warn', txt: `Bills Pocket review: every bill is in, and ${money(R.safe)} a week pays them all on time. ${money(R.tB)} → ${money(R.safe)} frees ${money(R.freed)} a week${R.known && R.gap > 0 ? `: ${money(R.toGap)} closes the shop gap` : ''}${R.rest > 0 ? `${R.known && R.gap > 0 ? ',' : ':'} ${money(R.rest)} to ${PR_GOAL[R.goal]}` : ''}. Decide together.`, to: 'budget', btn: 'See it'});
  const M = prGoalMove(); if (M) out.push({st: 'warn', txt: `${M.why}: the ${money(M.amt)} a week freed from the Bills Pocket can now go to ${PR_GOAL[M.to]}.`, act: 'prMove', btn: 'Move it'});
  return out;
}
function reviewHeads(ws, cur){
  const R = pocketReview(), out = []; if (!R) return out;
  const a = st().pocketReview, we = iso(addDays(ws, 6));
  if (a && a.on >= iso(ws) && a.on <= we) out.push({st: 'ok', i: '✓', t: `Bills Pocket ${m0(a.from)} → ${m0(a.to)} a week: ${num(a.rest) > 0 ? `${m0(a.rest)} more to ${a.goal === 'ef' ? 'the emergency fund' : 'the card'}` : `${m0(a.from - a.to)} stays for the shop`}`});
  if (a && a.movedOn && a.movedOn >= iso(ws) && a.movedOn <= we) out.push({st: 'ok', i: '→', t: `The ${m0(a.rest)} a week now goes to ${a.goal === 'ef' ? 'the emergency fund' : 'the card'}`});
  if (!cur) return out;
  if (R.raise > 0) out.push({st: 'bad', i: '✕', t: `The bills cost ${m0(R.need)} a week now; we send ${m0(R.tB)}: to decide together`});
  else if (R.offer) out.push({st: 'warn', i: '!', t: `Bills Pocket could go to ${m0(R.safe)}: ${m0(R.freed)} a week to decide on`});
  return out;
}
function reviewLine(icon){
  const R = pocketReview(); if (!R) return '';
  const T = pocketTop(), t = R.raise > 0 ? `The bills cost ${m0(R.need)} a week on average; we send ${m0(R.tB)}` : T ? `Bills Pocket: ${m0(R.tB)} a week covers the bills; ${m0(T.amt)} to put in once by ${dshort(T.by)}` : !R.complete ? `Bills Pocket stays at ${m0(R.tB)} until every bill is in` : R.offer ? `Bills Pocket: ${m0(R.safe)} a week is enough; ${m0(R.freed)} a week to decide on together` : `Bills Pocket: ${m0(R.tB)} a week covers the bills (${m0(R.need)} on average)`;
  return `<p class="bsmall">${icon(R.raise > 0 ? 'bad' : T || R.offer ? 'warn' : 'ok')}<span class="grow">${esc(t)}</span></p>`;
}
