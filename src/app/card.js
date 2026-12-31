/* ==== the AIB card: its cycle, what it owes, the weekly payment, the interest, as the bank has it ==== */
function sortedCardlog(){ return S.cardlog.slice().sort((x, y) => (x.date || '').localeCompare(y.date || '') || (x.at || '').localeCompare(y.at || '')); }
/* ---------- AIB billing cycle ---------- */
function dayIn(y, m, d){ const b = new Date(y, m, 1); return new Date(b.getFullYear(), b.getMonth(), Math.min(d, dim(b.getFullYear(), b.getMonth()))); }
function cardCycleAt(y, m){   // the statement of a month (y, m: a JavaScript month, any number) and its due date; estimated from the due day when the statement day isn't set
  const s = st(), due = Math.round(num(s.cardDueDay)), sdSet = Math.round(num(s.cardStatementDay));
  if (!(sdSet >= 1 && sdSet <= 31)){ const D = dayIn(y, m, due); return {S: addDays(D, -25), D}; }
  const S0 = dayIn(y, m, sdSet); let D = null; for (let j = 0; j <= 2 && !D; j++){ const c = dayIn(S0.getFullYear(), S0.getMonth() + j, due); if (c > addDays(S0, 14)) D = c; }
  return {S: S0, D};
}
function cardCycles(){ return once('cardCycles', () => {
  const s = st(), due = Math.round(num(s.cardDueDay)); if (!(due >= 1 && due <= 31)) return null;
  const sdSet = Math.round(num(s.cardStatementDay)), estimated = !(sdSet >= 1 && sdSet <= 31), t = today(), out = [];
  for (let k = -3; k <= 5; k++) out.push(cardCycleAt(t.getFullYear(), t.getMonth() + k));
  return {list: out.sort((a, b) => a.S - b.S), estimated, due, sd: estimated ? null : sdSet};
}); }
function cycleFor(p){ const cc = cardCycles(); if (!cc) return null; const c = cc.list.find(x => x.S >= p); return c ? {...c, days: dayDiff(p, c.D)} : null; }
function cycleCharges(prev, cur){
  return [].concat(
    klarnaCardCharges().filter(e => pd(e.date) > (prev ? prev.S : addDays(cur.S, -31)) && pd(e.date) <= cur.S).map(e => ({d: pd(e.date), n: e.note, a: num(e.amount)})),
    S.cardlog.filter(e => e.type === 'scheduled' && pd(e.date) && pd(e.date) > (prev ? prev.S : addDays(cur.S, -31)) && pd(e.date) <= cur.S).map(e => ({d: pd(e.date), n: e.note || 'Upcoming charge', a: num(e.amount)})),
    billsTimeline().filter(b => b.account === 'card').flatMap(b => billDays(b, addDays(prev ? prev.S : addDays(cur.S, -31), 1), cur.S).map(o => ({d: o.d, n: occName(b, o.due), a: o.amt}))),
    S.spending.filter(x => x.paidFrom === 'card' && !x.sched && pd(x.date) && pd(x.date) > (prev ? prev.S : addDays(cur.S, -31)) && pd(x.date) <= cur.S).map(x => ({d: pd(x.date), n: x.what, a: num(x.amount)}))
  ).sort((a, b) => a.d - b.d);
}
function vCycle(){
  const cc = cardCycles(), t = today();
  if (!cc) return `<section class="panel"><header><h2>Billing cycle</h2></header>${emptyBox('Add the AIB card payment due day (29) and the statement day in Settings to see which statement a purchase lands on and when it has to be paid.', 'goSetup', 'Open Settings')}</section>`;
  const cur = cc.list.find(x => x.S >= t), prev = cc.list.filter(x => x.S < t).pop();
  const nowI = cycleFor(t), best = addDays(cur.S, 1), bestI = cycleFor(best), worstI = cycleFor(cur.S);
  const span = Math.max(1, dayDiff(prev ? prev.S : addDays(cur.S, -30), cur.D)), x0 = prev ? prev.S : addDays(cur.S, -30);
  const pos = d => `${(Math.max(0, Math.min(1, dayDiff(x0, d) / span)) * 100).toFixed(1)}%`;
  const onStmt = cycleCharges(prev, cur);
  const cs = cardState();
  return `<section class="panel"><header><h2>Billing cycle</h2><span class="mut fs85">Payment due on the ${ordinal(cc.due)} · statement ${cc.estimated ? 'day estimated' : `on the ${ordinal(cc.sd)}`}</span></header>
    ${cc.estimated ? '<div class="banner">The statement day is an <b>estimate</b> (about 25 days before the due date). Find “Statement date” on your AIB statement and add it in Settings for exact dates.</div>' : ''}
    ${cs && cs.bal > 0 ? `<div class="banner bad"><b>While the card owes ${money(cs.bal)}, there is no good day to buy on it.</b> AIB’s interest-free days only apply when the full balance is paid on time every month. Until then, timing doesn’t make a purchase free, and rule 3 still stands: wants never go on the card. Use this to know when payments are due, and for real needs only.</div>` : '<p class="tip">The card is clear. Pay the full statement balance by the due date every month and purchases cost no interest. Buying the day after the statement date gives the longest time to pay.</p>'}
    <div class="cyc" role="img" aria-label="Current cycle: statement ${dlong(cur.S)}, payment due ${dlong(cur.D)}">
      <div class="cyctrack"><i class="seg l0" style="width:${pos(cur.S)}"></i>
        ${prev ? `<span class="cm l0"><b>Statement</b>${dshort(prev.S)}</span>` : ''}
        ${prev && prev.D && prev.D >= t ? `<span class="cm duep" style="left:${pos(prev.D)}"><b>Due</b>${dshort(prev.D)}</span>` : ''}
        <span class="cm" style="left:${pos(cur.S)}"><b>Next statement</b>${dshort(cur.S)}</span>
        <span class="cm due l100"><b>Payment due</b>${dshort(cur.D)}</span>
        <span class="cm now" style="left:${pos(t)}"><b>Today</b></span></div></div>
    <div class="cycleg">${prev ? `<span><b>Statement</b> ${dshort(prev.S)}</span>` : ''}${prev && prev.D && prev.D >= t ? `<span class="due"><b>Due</b> ${dshort(prev.D)}</span>` : ''}<span><b>Next statement</b> ${dshort(cur.S)}</span><span class="due"><b>Payment due</b> ${dshort(cur.D)}</span></div>
    ${(() => { const nd = cc.list.filter(c => c.D && c.D >= t).sort((a, b) => a.D - b.D)[0]; return nd ? `<p><b>Next payment due: ${fWD.format(nd.D)} ${dlong(nd.D)}</b>, for the statement of ${dshort(nd.S)}${dayDiff(t, nd.D) <= 7 ? ` <span class="chip warn">in ${dayDiff(t, nd.D)} day${dayDiff(t, nd.D) === 1 ? '' : 's'}</span>` : ''}. Pay it from AIB savings.</p>` : ''; })()}
    <h3>If a purchase is made on…</h3>
    <div class="tablewrap"><table class="trio"><thead><tr><th>Bought on</th><th>Statement of</th><th>Paid by</th><th class="r">Days to pay</th></tr></thead><tbody>
      <tr><td>Today, ${dshort(t)}</td><td>${dlong(nowI.S)}</td><td>${dlong(nowI.D)}</td><td class="r num">${nowI.days}</td></tr>
      <tr><td><b>${dshort(best)}</b> <span class="chip ok">longest</span></td><td>${dlong(bestI.S)}</td><td>${dlong(bestI.D)}</td><td class="r num"><b>${bestI.days}</b></td></tr>
      <tr><td>${dshort(cur.S)} <span class="chip warn">shortest</span></td><td>${dlong(worstI.S)}</td><td>${dlong(worstI.D)}</td><td class="r num">${worstI.days}</td></tr>
    </tbody></table></div>
    <h3>On the next statement (${dshort(cur.S)})</h3>
    ${onStmt.length ? `<div class="ledger">${onStmt.map(e => `<div class="lrow"><span class="d">${dshort(e.d)}</span><span class="n">${esc(e.n)}</span><span class="a">${money(e.a)}</span></div>`).join('')}</div>` : '<p class="mut">Nothing logged for this statement yet.</p>'}
    <p class="mut fs85">Dates are worked out from the statement and due days. A statement is assumed to include purchases up to and including its statement date.</p></section>`;
}
function cardState(){ return once('cardState', () => {
  const log = sortedCardlog().concat(klarnaCardCharges()).sort((x, y) => (x.date || '').localeCompare(y.date || ''));
  const snaps = log.filter(e => e.type === 'balance');
  const last = snaps[snaps.length - 1];
  if (!last) return null;
  const t = iso(today());
  const after = e => ((e.date || '') > last.date || ((e.date || '') === last.date && (e.at || '') > (last.at || ''))) && (e.date || '') <= t;
  let bal = num(last.amount);
  bal += S.spending.filter(x => x.paidFrom === 'card' && !x.sched && after(x)).reduce((a, x) => a + num(x.amount), 0);   // a pre-order is counted by its card charge, on its date
  bal += log.filter(e => e.type === 'scheduled' && after(e)).reduce((a, e) => a + num(e.amount), 0);
  bal += log.filter(e => e.type === 'interest' && after(e)).reduce((a, e) => a + num(e.amount), 0);   // the real interest from the statement, once it's reached the card
  bal -= log.filter(e => (e.type === 'payment' || e.type === 'refund') && after(e)).reduce((a, e) => a + num(e.amount), 0);
  bal += billsTimeline().filter(b => b.account === 'card').flatMap(b => billDays(b, pd(last.date), today())).filter(o => o.out ? o.out > (last.at || '') : iso(o.d) > last.date).reduce((a, o) => a + o.amt, 0);   // a bill charged to the card, on its day
  bal -= vaultDue().filter(x => x.b.account === 'card' && !x.m && x.at > (last.at || `${last.date}T23:59:59`)).reduce((a, x) => a + x.amt, 0);   // and the Vault money that pays it off
  const future = log.filter(e => e.type === 'scheduled' && (e.date || '') > t);
  const highest = Math.max(...snaps.map(e => num(e.amount)), bal);
  return {last, bal, future, highest};
}); }
function balanceAt(dateIso){ // latest recorded balance on or before a date
  const snaps = sortedCardlog().filter(e => e.type === 'balance' && e.date <= dateIso);
  return snaps.length ? snaps[snaps.length - 1] : null;
}
function project(extra, payOverride, W, less){ return once(`project|${extra || 0}|${payOverride ?? ''}|${W ? JSON.stringify(W) : ''}|${less || 0}`, () => {   // W: a way out to test; less: the card as if that much had never gone on it
  const cs = cardState(); if (!cs) return null;
  const payFor = wk => (payOverride != null ? payOverride : woCardFor(addDays(wk, -7), W)) + (extra || 0);   // each week's payment: the way out's step while it runs
  const apr = cardRateY();
  let bal = cs.bal - (less || 0), d = today(), peak = bal, interest = 0;
  const pts = [{d, bal: Math.max(bal, 0)}];
  const fut = cs.future.map(e => ({d: pd(e.date), a: num(e.amount)})).filter(f => f.d);
  for (const b of billsTimeline().filter(x => x.account === 'card' && !x.vault)) for (const o of billDays(b, addDays(d, 1), addDays(d, 730))) fut.push({d: o.d, a: num(b.amount), rec: true});   // a monthly bill on the card is paid by the weekly payment; it doesn't stop the card reaching €0
  let wk = addDays(weekStartOf(d), 7);
  for (let i = 0; i < 260; i++){
    for (const f of fut) if (f.d > d && f.d <= wk) bal += f.a;
    peak = Math.max(peak, bal);
    const int = bal > 0 ? bal * apr / 52 : 0; interest += int; bal += int;
    const pay = payFor(wk); bal -= pay; d = wk; pts.push({d, bal: Math.max(bal, 0)});
    if (bal <= 0 && !fut.some(f => f.d > d && !f.rec)) return {pts, payoff: d, peak, interest, weeks: i + 1};
    if (pay <= 0) break;
    wk = addDays(wk, 7);
  }
  return {pts, payoff: null, peak, interest};
}); }
let inWeekAt = null;   // the last week asked about, with its first and last day written once: a filter over every purchase no longer formats the same two dates for each one
function inWeek(dateIso, ws){ const k = +ws; if (!inWeekAt || inWeekAt.k !== k) inWeekAt = {k, a: iso(ws), z: iso(addDays(ws, 6))}; return dateIso >= inWeekAt.a && dateIso <= inWeekAt.z; }
function chartSVG(pr){
  if (!pr || pr.pts.length < 2) return '';
  const W = chartW(680), H = 220, L = W < 600 ? 50 : 58, R = 16, T = 14, B = 30;
  const pts = pr.pts, n = pts.length - 1;
  const max = Math.max(...pts.map(p => p.bal), 1);
  const nice = niceUp(max);
  const x = i => L + (W - L - R) * (n ? i / n : 0);
  const y = v => T + (H - T - B) * (1 - v / nice);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.bal).toFixed(1)}`).join('');
  const area = `${line}L${x(n).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z`;
  const yt = [0, nice / 2, nice];
  const xi = [0, Math.round(n / 2), n].filter((v, i, a) => a.indexOf(v) === i);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Projected card balance from ${money(pts[0].bal)} to zero">
    ${yGrid(yt, y, L, W, R)}
    <path d="${area}" fill="var(--ok-t)"/>
    <path d="${line}" fill="none" stroke="var(--ok)" stroke-width="2.2" stroke-linejoin="round"/>
    ${xi.map(i => monoText(x(i), H - 8, esc(dshort(pts[i].d)), 'var(--muted)', {anchor: i === 0 ? 'start' : i === n ? 'end' : 'middle'})).join('')}
    <circle cx="${x(0)}" cy="${y(pts[0].bal)}" r="4" fill="var(--bad)"/>
    ${pr.payoff ? `<circle cx="${x(n)}" cy="${y(0)}" r="5" fill="var(--ok)"/>` : ''}
  </svg>`;
}
function progressBar(cs){
  if (!cs || cs.highest <= 0) return '';
  const paid = Math.max(0, Math.min(1, 1 - cs.bal / cs.highest));
  return `<div class="track" role="img" aria-label="${Math.round(paid*100)}% of the highest balance paid"><div class="fill" style="width:${(paid*100).toFixed(1)}%"></div></div><p class="mut fs85">${Math.round(paid*100)}% paid from the highest recorded balance (${money(cs.highest)})</p>`;
}
function cardBalAt(pr, d){ if (!pr) return 0; if (pr.payoff && d >= pr.payoff) return 0; let v = pr.pts[0].bal; for (const p of pr.pts){ if (p.d <= d) v = p.bal; else break; } return v; }
/* ---------- weekly card payments: whatever we could pay that week ---------- */
const cardPaysIn = ws => S.cardlog.filter(e => e.type === 'payment' && (e.weekly === iso(ws) || (!e.weekly && inWeek(e.date || '', ws))));   // a week's card payments: its own and any extra one
const weekCardPay = wsI => S.cardlog.find(e => e.type === 'payment' && e.weekly === wsI) || null;
function cardPaidWeeks(n){ // the last n weeks that have a weekly payment logged
  const cur = iso(weekStartOf(today()));
  const from = pd(st().startedOn) ? iso(weekStartOf(pd(st().startedOn))) : '';
  return Array.from({length: n}, (_, i) => iso(addDays(weekStartOf(today()), -7 * (n - 1 - i)))).filter(w => w >= from).map(w => ({w, p: weekCardPay(w), cur: w === cur}));
}
function cardPaidAvg(){ const ws = cardPaidWeeks(8).filter(x => x.p); return ws.length >= 2 ? ws.reduce((t, x) => t + num(x.p.amount), 0) / ws.length : null; }
function cardPayStep(wsI, at = ''){   // it can show twice in Week, in To do today and in Transfers: at keeps their boxes apart
  const p = weekCardPay(wsI), plan = woCardFor(pd(wsI));
  if (!S.canWrite) return '';
  const f = (S.f.cpay || {})[wsI] ?? '';
  return `<div class="cardpay"><span class="mut">Paid to the card this week</span>
    ${[20, 50, 100].concat(plan && ![20, 50, 100].includes(plan) ? [plan] : []).map(v => `<button class="btn small${p && num(p.amount) === v ? ' on' : ''}" data-act="cardWk" data-w="${wsI}" data-v="${v}">€${v}</button>`).join('')}
    <input id="f_cpay_${at}${wsI}" data-f="cpay.${wsI}" inputmode="decimal" placeholder="Other" value="${esc(f)}"><button class="btn small" data-act="cardWk" data-w="${wsI}" data-v="">Save</button>
    ${p ? `<button class="linkbtn" data-act="cardWkDel" data-w="${wsI}">Undo</button>` : ''}</div>`;
}
function cardWkDefault(wsI){   // what a plain tick means: the real amount typed for AIB savings, or the plan
  const am = ((S.weeks[wsI] || {}).amounts || {}).aib;
  return am && has(am.a) ? num(am.a) : woCardFor(pd(wsI));
}
async function cardWkSave(wsI, v){
  if (!needDb()) return;
  const raw = v === null ? cardWkDefault(wsI) : has(v) ? v : (S.f.cpay || {})[wsI], amt = Math.round(num(raw) * 100) / 100;
  if (!(amt > 0)){ toast('Choose or type the amount paid.'); return; }
  const ws = pd(wsI), payday = cardPayday(ws);          // the card is paid once both paydays are in
  const date = iso(payday <= today() ? payday : today()), plan = woCardFor(ws), old = weekCardPay(wsI), wo = woPlan() ? woTrack().weeks.find(x => iso(x.ws) === wsI) : null;
  const doc = {type: 'payment', date, amount: amt, note: 'Weekly card payment', weekly: wsI, at: new Date().toISOString()};
  try {
    if (old) await S.db.doc('cardlog/' + old.id).set(doc); else await S.db.collection('cardlog').add(doc);
    const cur = S.weeks[wsI] || {}, am = {...(cur.amounts || {})}, tr = {...(cur.transfers || {}), aib: true, card: true};
    if (Math.abs(amt - plan) >= .005) am.aib = {a: amt, p: am.aib ? num(am.aib.p) : plan, n: 'AIB savings'}; else delete am.aib;
    const body = {...cur, amounts: am, transfers: tr, updatedAt: new Date().toISOString()}; delete body.id; stampTicks(cur, body);
    await weekSet(wsI, body);
    await logChange('card', `Card payment for the week of ${weekLabel(ws)}: ${money(amt)}${plan ? ` (plan ${money(plan)}${wo ? `, the way out’s step ${wo.k} of ${woPlan().steps}` : ''})` : ''}${old ? `, was ${money(old.amount)}` : ''}`);
    if (S.f.cpay) delete S.f.cpay[wsI];
    toast(`${money(amt)} paid to the card`); render();
  } catch (e) { writeErr(e); }
}
async function cardWkDel(wsI){   // one undo: the payment, both ticks (AIB savings and the card) and the real amount all go together
  const old = weekCardPay(wsI); if (!needDb()) return;
  const cur = S.weeks[wsI] || {}, wasTicked = !!((cur.transfers || {}).aib || (cur.transfers || {}).card);
  if (!old && !wasTicked) return;
  try {
    if (old) await S.db.doc('cardlog/' + old.id).delete();
    const am = {...(cur.amounts || {})}; delete am.aib;
    const body = {...cur, amounts: am, transfers: {...(cur.transfers || {}), aib: false, card: false}, updatedAt: new Date().toISOString()}; delete body.id; stampTicks(cur, body);
    await weekSet(wsI, body);
    for (const m of stepExtras(wsI, 'aib')) await moveDel(m.id);
    await logChange('card', old ? `Removed the card payment of ${money(old.amount)} for the week of ${weekLabel(pd(wsI))} (AIB savings and card ticks undone too)` : `Undone: AIB savings → AIB card (week of ${weekLabel(pd(wsI))})`);
    toast('Removed'); render();
  } catch (e) { writeErr(e); }
}
const weeksTxt = d => { const n = Math.round(d / 7); return `${n} week${n === 1 ? '' : 's'}`; };
function cardPayPanel(){
  const plan = woCardFor(weekStartOf(today())), weeks = cardPaidWeeks(8), avg = cardPaidAvg(), cs = cardState();
  if (!cs || cs.bal <= 0) return '';
  const pr0 = project(0), prA = avg != null && !woPlan() ? project(0, avg) : null;   // while the way out runs, its steps are the pace
  const rows = weeks.map(x => ({label: `${dshort(pd(x.w))}${x.cur ? ' (this week)' : ''}`, v: x.p ? num(x.p.amount) : 0, c: x.p && num(x.p.amount) >= woCardFor(pd(x.w)) - .005 ? 'var(--ok)' : 'var(--warn)', sub: x.p ? '' : 'nothing logged'}));
  return `<section class="panel"><header><h2>Weekly card payments</h2><span class="mono">Plan: ${money(plan)} ${woPlan() ? 'this week' : 'a week'}</span></header>
    ${hbarsHTML(rows)}
    <div class="kv"><span>Average paid<small>weeks with a payment</small></span><span>${avg != null ? money(avg) : 'needs 2 weeks'}</span>
      <span>Card at €0, at the plan<small>${woPlan() ? 'the way out’s steps' : `${money(plan)} a week`}</small></span><span>${pr0 && pr0.payoff ? dlong(pr0.payoff) : 'not at this rate'}</span>
      ${prA ? `<span>Card at €0, at what we really pay<small>${money(avg)} a week</small></span><span>${prA.payoff ? dlong(prA.payoff) : 'not at this rate'}</span>` : ''}</div>
    ${prA && pr0 && pr0.payoff && prA.payoff && Math.abs(dayDiff(pr0.payoff, prA.payoff)) > 6 ? `<p class="${prA.payoff > pr0.payoff ? 'neg' : 'pos'}">${prA.payoff > pr0.payoff ? `Paying less than the plan pushes the card’s €0 date back by about ${weeksTxt(dayDiff(pr0.payoff, prA.payoff))}.` : `Paying more than the plan brings the card’s €0 date forward by about ${weeksTxt(dayDiff(prA.payoff, pr0.payoff))}.`}</p>` : ''}
    <p class="mut fs85">Log each week’s payment in Week (€20, €50, €100 or any amount). The card balance drops straight away; the money check on Sunday confirms it.</p></section>`;
}
/* ---------- the AIB card, as the bank really has it (8 Nov 2026, asked by Thiago) ----------
   1. Real interest: AIB adds the month's interest on the statement date ("Interest Charged", page 1). It reaches the
      balance overnight, so it counts the day after the statement. Logged as cardlog {type:'interest', stmt, date (stmt + 1),
      amount, base (the card balance it was charged on), days (the cycle)}. A real entry replaces the estimate for its
      statement; later estimates use the rate the real ones show.
   2. The card check: the AIB app's big number only has what's been processed. Purchases still "Pending" (and a payment
      that hasn't reached the card yet) are ticked, so what's saved is what we really owe. */
const cardIntLog = () => S.cardlog.filter(e => e.type === 'interest' && pd(e.stmt)).sort((a, b) => a.stmt.localeCompare(b.stmt));
const cardIntFor = sIso => cardIntLog().find(e => e.stmt === sIso) || null;
/* what each statement needs by its day: never just the minimum (Thiago, 21 and 22 Dec 2026: "eu não posso ter problema com o banco de jeito nenhum").
   AIB's minimum is 5% of the statement balance (4 Dec 2026: €111.87 of €2,237.42); we pay at least 10% of it, or the minimum if that is more.
   It must reach the card 4 working days before the due date. */
const AIB_MIN_PCT = 5;
const AIB_SAFE_PCT = 10;
const AIB_CLEAR_DAYS = 6;
function cardMinFor(c){   // a statement's minimum and our 10%: from what it says when typed (New balance, Current Minimum Payment), else from what the card owed then (or owes now, for one still to come)
  const e = cardIntFor(iso(c.S)), b = !(e && has(e.bal)) && c.S <= today() ? balanceAt(iso(c.S)) : null;
  const bal = Math.max(0, e && has(e.bal) ? num(e.bal) : b ? num(b.amount) : (cardState() || {}).bal || 0), real = !!(e && has(e.min));
  const min = real ? num(e.min) : Math.ceil(bal * AIB_MIN_PCT) / 100, ten = Math.ceil(bal * AIB_SAFE_PCT) / 100;
  return {min, ten, due: Math.max(min, ten), bal, real};
}
const cardMinBy = c => addDays(c.D, -AIB_CLEAR_DAYS);   // the last day a payment surely reaches the card in time
const cardPaidIn = (c, z) => Math.round(S.cardlog.filter(e => e.type === 'payment' && e.date > iso(c.S) && e.date <= iso(z || c.D)).reduce((a, e) => a + num(e.amount), 0) * 100) / 100;   // paid to the card since a statement
function cardRateY(){   // the yearly rate the estimates use: what the last real statement charged, or the APR until there is one
  const apr = num(st().cardApr) / 100, L = cardIntLog().filter(e => num(e.base) > 0 && num(e.days) > 0 && num(e.amount) > 0), e = L[L.length - 1];
  if (!e) return apr;
  const r = num(e.amount) / num(e.base) * 365 / num(e.days);
  return apr > 0 ? Math.min(r, apr * 1.5) : r;
}
const cardRateFromStmt = () => cardIntLog().some(e => num(e.base) > 0 && num(e.days) > 0 && num(e.amount) > 0);
function cardStmtsPast(){   // statements already out (the interest is on them), newest first
  const cc = cardCycles(); if (!cc || cc.estimated) return [];
  const t = today(), start = pd(st().startedOn), from = start ? addDays(start, -35) : addDays(t, -70);
  return cc.list.map((c, i) => ({S: c.S, D: c.D, prev: i ? cc.list[i - 1].S : addDays(c.S, -30)})).filter(c => c.S < t && c.S >= from).reverse();
}
function cardIntTodo(){   // the newest statement, while its interest isn't typed yet (up to 20 days after it)
  const t = today(), c = cardStmtsPast()[0]; if (!c || cardIntFor(iso(c.S))) return null;
  if (dayDiff(c.S, t) < 1 || dayDiff(c.S, t) > 20) return null;
  const b = balanceAt(iso(c.S)), owed = b ? num(b.amount) : (cardState() ? cardState().bal : 0);
  if (!(owed > 0)) return null;
  return {c, est: owed * cardRateY() / 365 * dayDiff(c.prev, c.S)};
}
function cardIntForm(){
  const L = cardStmtsPast(); if (!L.length) return '';
  const f = S.f.ci || (S.f.ci = {});
  const open = L.filter(c => !cardIntFor(iso(c.S)));
  if (!f.stmt || !L.some(c => iso(c.S) === f.stmt)) f.stmt = iso((open[0] || L[0]).S);
  const done = cardIntLog().slice().reverse().slice(0, 3);
  return `<div class="formbox"><h3>Interest from the statement</h3><p class="mut fs90">AIB adds the month’s interest on the statement date. Type the “Interest Charged” amount from page 1 of the statement (0 if there was none). The real amount replaces the estimate everywhere.</p>
    <div class="form">${field('ci', 'stmt', 'Statement of', {select: L.map(c => [iso(c.S), `${dlong(c.S)}${cardIntFor(iso(c.S)) ? ` · logged ${money(cardIntFor(iso(c.S)).amount)}` : ''}`])})}${field('ci', 'amount', 'Interest charged (€)', {money: true, ph: '19.52'})}${field('ci', 'bal', 'New balance (€)', {money: true, ph: '2,237.42', hint: '“New Balance”, page 1: we pay 10% of it'})}${field('ci', 'min', 'Minimum payment (€)', {money: true, ph: '111.87', hint: '“Current Minimum Payment”, page 1'})}</div>
    ${formEnd(S.errAt === 'ci', 'cardInt', 'Save the interest')}
    ${done.length ? `<div class="kv">${done.map(e => `<span>${dshort(pd(e.stmt))} statement</span><span>${money(e.amount)}</span>`).join('')}</div>` : ''}
    ${cardRateFromStmt() ? `<p class="mut fs85">Estimates for the next statements use what the last one really charged: about ${(cardRateY() * 100).toFixed(1)}% a year on the balance.</p>` : ''}</div>`;
}
async function cardIntSave(){
  const f = S.f.ci || {}; S.errAt = 'ci';
  const c = cardStmtsPast().find(x => iso(x.S) === f.stmt);
  if (!c) return (S.err = 'Choose the statement.', render());
  if (!has(f.amount) || !(num(f.amount) >= 0) || !isFinite(num(f.amount))) return (S.err = 'Type the interest charged, in euros (0 if there was none).', render());
  if (num(f.amount) > 200) return (S.err = 'That looks too big for one month’s interest. Check the “Interest Charged” line on page 1.', render());
  if (has(f.min) && !(num(f.min) >= 0 && isFinite(num(f.min)))) return (S.err = 'Type the minimum payment in euros, or leave it empty.', render());
  if (has(f.bal) && !(num(f.bal) >= 0 && isFinite(num(f.bal)))) return (S.err = 'Type the new balance in euros, or leave it empty.', render());
  if (!needDb()) return;
  S.err = '';
  const amount = Math.round(num(f.amount) * 100) / 100, sIso = iso(c.S), on = iso(addDays(c.S, 1)), old = cardIntFor(sIso);
  const b = balanceAt(sIso), base = b ? num(b.amount) : null, days = dayDiff(c.prev, c.S);   // no card balance logged by then (a statement from before the system): no base, so it isn't used for the rate
  const est = base != null ? Math.round(Math.max(0, base) * cardRateY() / 365 * days * 100) / 100 : null;   // the estimate the system was using: the rate of the last real statement (the APR before the first)
  const doc = {type: 'interest', stmt: sIso, date: on, amount, ...(base != null ? {base: Math.round(base * 100) / 100} : {}), ...(has(f.min) ? {min: Math.round(num(f.min) * 100) / 100} : old && has(old.min) ? {min: num(old.min)} : {}), ...(has(f.bal) ? {bal: Math.round(num(f.bal) * 100) / 100} : old && has(old.bal) ? {bal: num(old.bal)} : {}), days, note: `Interest on the ${dshort(c.S)} statement`, at: `${on}T00:00:00.000Z`, loggedAt: new Date().toISOString()};   // at: the start of its day, so a money check that day already has it
  try {
    if (old) await S.db.doc('cardlog/' + old.id).set(doc); else await S.db.collection('cardlog').add(doc);
    await logChange('card', `AIB card interest on the ${dshort(c.S)} statement: ${money(amount)}, from the statement${old ? ` (was ${money(old.amount)})` : est != null ? ` (the estimate was about ${money(est)})` : ''}. It replaces the estimate in the card balance, the month result and the money check.${has(doc.min) ? ` Minimum payment ${money(doc.min)}, due ${dlong(c.D)}.` : ''}${has(doc.bal) ? ` New balance ${money(doc.bal)}: we pay at least ${money(Math.max(has(doc.min) ? doc.min : 0, Math.ceil(doc.bal * AIB_SAFE_PCT) / 100))} by ${dlong(cardMinBy(c))}.` : ''}`, {tell: ''});
    S.f.ci = {}; toast('Interest saved'); render();
  } catch (e) { writeErr(e); }
}
function cardIntHealth(add){
  const L = S.cardlog.filter(e => e.type === 'interest'), seen = {};
  for (const e of L){
    if (!pd(e.stmt) || !pd(e.date)) add('bad', 'Card', `Card interest of ${money(e.amount)} has no statement date.`);
    if (!(typeof e.amount === 'number' ? isFinite(e.amount) : has(e.amount) && isFinite(Number(e.amount))) || num(e.amount) < 0) add('bad', 'Card', `Card interest on the ${e.stmt || '?'} statement isn’t a number of euros.`);
    if (e.stmt){ if (seen[e.stmt]) add('bad', 'Card', `Card interest is logged twice for the ${dshort(pd(e.stmt))} statement.`); seen[e.stmt] = 1; }
  }
}
/* the card check: what the app shows, plus what's still pending */
function cardPendItems(form){
  const f = S.f[form] || {}, d = pd(f.date) || today(), a = addDays(d, -7), inR = x => { const p = pd(x.date); return p && p > a && p <= d; };
  const buys = S.spending.filter(x => x.paidFrom === 'card' && !x.sched && inR(x)).map(x => ({id: x.id, d: pd(x.date), n: x.what || 'Purchase', a: num(x.amount)}))
    .concat(S.cardlog.filter(e => e.type === 'scheduled' && inR(e)).map(e => ({id: e.id, d: pd(e.date), n: e.note || 'Card charge', a: num(e.amount)})))
    .concat(billsTimeline().filter(b => b.account === 'card').flatMap(b => billDays(b, addDays(a, 1), d).map(o => ({id: `bill_${b.id}_${iso(o.due).replace(/-/g, "")}`, d: o.d, n: occName(b, o.due), a: o.amt}))))   // bills charged to the card (Claude, Nintendo Online…) can be pending too
    .sort((p, q) => q.d - p.d);
  const pays = S.cardlog.filter(e => e.type === 'payment' && pd(e.date) && pd(e.date) > addDays(d, -6) && pd(e.date) <= d).map(e => ({id: e.id, d: pd(e.date), n: e.note || 'Card payment', a: num(e.amount)}))
    .concat(vaultDue().filter(x => x.b.account === 'card' && !x.m).map(x => ({id: x.id, d: localDay(x.at), n: `${x.b.name}, from the Vault`, a: x.amt})).filter(x => x.d && x.d > addDays(d, -6) && x.d <= d))   // the Vault money sent for a bill the card is charged is a payment too
    .sort((p, q) => q.d - p.d);
  return {buys, pays};
}
function cardOwedFrom(form, key){
  const f = S.f[form] || {}, I = cardPendItems(form), r2 = v => Math.round(v * 100) / 100;
  const app = r2(num(f[key])), pend = r2(I.buys.filter(x => f['p_' + x.id]).reduce((t, x) => t + x.a, 0)), unp = r2(I.pays.filter(x => f['u_' + x.id]).reduce((t, x) => t + x.a, 0));
  return {app, pend, unp, owed: r2(app + pend - unp), I};
}
function cardPendBox(form, key){
  const f = S.f[form] || {}; if (!has(f[key])) return '';
  const C = cardOwedFrom(form, key), cs = cardState(), sameDay = iso(pd(f.date) || today()) === iso(today());
  const row = (x, k, tail) => `<label class="chk multi"><input type="checkbox" data-f="${form}.${k}_${esc(x.id)}"${f[k + '_' + x.id] ? ' checked' : ''}><span class="grow">${dshort(x.d)} · ${esc(x.n)}${tail ? ` <small class="mut">${tail}</small>` : ''}</span><b class="mono nowrap">${money(x.a)}</b></label>`;
  const diff = cs && sameDay ? Math.round((C.owed - cs.bal) * 100) / 100 : null, it = cardIntTodo();
  const verdict = diff == null ? '' : Math.abs(diff) < 0.01 ? `<p><span class="chip ok">✓ Same as the system</span></p>`
    : `<p class="${Math.abs(diff) >= 1 ? 'err' : 'mut'} fs92">${diff > 0 ? `${money(diff)} more than the system expects (${money(cs.bal)}). A card purchase not logged yet? Log it, then check again.${it ? ` Or the interest from the ${dshort(it.c.S)} statement, not typed yet (Money → Debts).` : ''}` : `${money(-diff)} less than the system expects (${money(cs.bal)}). A purchase still pending but not ticked? A payment or refund not logged?`}</p>`;
  return `<div class="formbox mt8"><h3>Still pending in the AIB app?</h3>
    <p class="mut fs88">The app’s big number leaves out purchases marked “Pending”. Tick the purchases and bills it still shows as Pending, so we save what we really owe.</p>
    ${C.I.buys.length ? C.I.buys.map(x => row(x, 'p')).join('') : '<p class="mut fs88">No card purchases or card bills in the last 7 days.</p>'}
    ${C.I.pays.length ? `<p class="mut fs88 mt8">A card payment the app doesn’t show yet (it can take a working day or two)?</p>${C.I.pays.map(x => row(x, 'u', 'not in the app yet')).join('')}` : ''}
    <div class="kv mt8"><span>Balance in the app</span><span>${money(C.app)}</span>${C.pend ? `<span>+ still pending</span><span>${money(C.pend)}</span>` : ''}${C.unp ? `<span>− payment not in the app yet</span><span>${money(C.unp)}</span>` : ''}<span><b>We really owe</b></span><span><b>${money(C.owed)}</b></span></div>
    ${verdict}</div>`;
}
/* the card's interest, month by month (8 Nov 2026, asked by Thiago): one bar per statement, the real amount from the statement, the next one estimated */
function cardIntMonths(){
  const cc = cardCycles(); if (!cc || cc.estimated) return null;
  const t = today(), cs = cardState(), seen = {}, past = [];   // the statements already out since the system started, and every statement whose interest was typed (older ones included)
  for (const c of cardStmtsPast()) { seen[iso(c.S)] = 1; past.push(c.S); }
  for (const e of cardIntLog()) if (!seen[e.stmt] && pd(e.stmt) < t){ seen[e.stmt] = 1; past.push(pd(e.stmt)); }
  const list = past.sort((a, b) => a - b).slice(-6).map(S0 => { const e = cardIntFor(iso(S0)); return {S: S0, v: e ? num(e.amount) : null, real: !!e}; });
  const nx = cc.list.find(c => c.S >= t), i = nx ? cc.list.indexOf(nx) : -1;
  if (nx && cs && cs.bal > 0) list.push({S: nx.S, v: cs.bal * cardRateY() / 365 * (i > 0 ? dayDiff(cc.list[i - 1].S, nx.S) : 30), est: true});
  return list;
}
function cardIntChartSVG(list, C){
  const W = chartW(640), H = 180, L = 46, R = 8, T = 22, B = 26, n = Math.max(list.length, 3), slot = (W - L - R) / n, bw = Math.min(40, slot * .55);
  const hi = niceUp(Math.max(5, ...list.map(x => x.v || 0)));
  const y = v => T + (H - T - B) * (1 - v / hi), mo = d => new Intl.DateTimeFormat('en-IE', {month: 'short'}).format(d);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Card interest charged on each statement">
    ${yGrid([0, hi / 2, hi], y, L, W, R, {C, stroke: v => v ? C.rule : C.muted, fs: 11.5, fmt: v => `€${v % 1 ? v.toFixed(1) : v}`})}
    ${list.map((m, k) => { const cx = L + slot * k + slot / 2, lab = monoText(cx.toFixed(1), H - 8, `${esc(mo(m.S))}${m.est ? '*' : ''}`, C.muted, {anchor: 'middle', fs: 11.5});
      if (m.v == null) return `${lab}<text x="${cx.toFixed(1)}" y="${(y(0) - 6).toFixed(1)}" text-anchor="middle" font-size="10" fill="${C.muted}" font-family="IBM Plex Sans, sans-serif">not typed</text>`;
      const top = y(m.v), h = Math.max(1, y(0) - top);
      return `<g><title>${esc(dlong(m.S))} statement: ${esc(money(m.v))}${m.est ? ' (estimate)' : ''}</title><rect x="${(cx - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${C.bad}"${m.est ? ' fill-opacity=".45"' : ''}/>${monoText(cx.toFixed(1), (top - 5).toFixed(1), esc(money(m.v)), C.ink, {anchor: 'middle', fs: 11.5})}${lab}</g>`; }).join('')}
  </svg>`;
}
function cardIntPanel(){
  const list = cardIntMonths(); if (!list || !list.some(x => x.v != null)) return '';
  const real = list.filter(x => x.real), last = real[real.length - 1], prev = real[real.length - 2], nx = list.find(x => x.est);
  const all = cardIntLog(), tot = all.reduce((a, e) => a + num(e.amount), 0), avg = all.length ? tot / all.length : 0;
  const ch = last && prev ? last.v - prev.v : null;
  return `<section class="panel"><header><h2>Card interest, month by month</h2></header>
    <div class="chartwrap">${cardIntChartSVG(list, RC_LIVE)}</div>
    <p class="mut fs85">Each bar is the interest on one AIB statement (the 4th of the month), as typed from the statement. * the next one, estimated from what the card owes now.</p>
    <div class="kv">${last ? `<span>Last statement<small>${dshort(last.S)}</small></span><span>${money(last.v)}${ch != null ? ` <small class="${ch > 0 ? 'neg' : 'pos'}">${ch > 0 ? '▲' : '▼'} ${money(Math.abs(ch))}</small>` : ''}</span>` : ''}${nx ? `<span>Next statement<small>${dshort(nx.S)}, estimate</small></span><span>about ${money(nx.v)}</span>` : ''}${all.length ? `<span>Since we started logging<small>${all.length} statement${all.length === 1 ? '' : 's'}</small></span><span>${money(tot)}</span><span>Average a month</span><span>${money(avg)}</span><span>At that pace, a year</span><span>about ${money(avg * 12)}</span>` : ''}</div>
    <p class="mut fs85">AIB charges its monthly rate (shown on page 1 of each statement) on each day’s balance, so the amount changes with what the card owed through the month. It only goes to €0 when the card is paid in full.</p></section>`;
}
/* ---------- the screen, and logging a balance or a payment ---------- */
function cardNowPanel(cs, pr, s){
  return cs ? `<section class="panel"><header><h2>Where the card stands</h2><span class="mut fs85">Balance logged ${dshort(pd(cs.last.date))}: ${money(cs.last.amount)}</span></header>
    <div class="cardbig"><b>${money(cs.bal)}</b><span class="mut">owed now${cs.bal !== num(cs.last.amount) ? ', including what was logged since' : ''}</span></div>${utilBar()}${progressBar(cs)}
    <div class="gtiles three">
      <div class="gt"><span class="label">Paid off by</span><b>${pr && pr.payoff ? dlong(pr.payoff) : '—'}</b><small>${pr && pr.payoff ? `${pr.weeks} weeks ${woPlan() ? 'with the way out’s steps' : `at ${money(s.cardWeekly)}/week to AIB`}` : num(s.cardWeekly) ? 'Not within 5 years' : 'Set the weekly transfer to AIB savings in Settings'}</small></div>
      <div class="gt"><span class="label">Highest point ahead</span><b>${pr ? money(pr.peak) : '—'}</b><small>${cs.future.length ? 'After the scheduled charges' : 'No scheduled charges'}</small></div>
      <div class="gt"><span class="label">Interest until €0 (estimate)</span><b>${pr ? money(pr.interest) : '—'}</b><small>${cardRateFromStmt() ? `At about ${(cardRateY() * 100).toFixed(1)}% a year, from the last statement` : num(s.cardApr) ? `At ${num(s.cardApr)}% APR` : 'Add the APR in Settings'}</small></div>
    </div>
    ${pr && pr.pts.length > 1 ? `<div class="chartwrap">${chartSVG(pr)}</div><p class="mut fs85">Projection assumes the weekly payment goes out every week and only the scheduled charges below are added. Every new purchase moves the green dot to the right.</p>` : ''}
    <p class="mut fs90">Want to finish sooner? <button class="linkbtn" data-act="tab" data-to="plan">Plan</button> shows what paying a bit more each week does.</p>
  </section>` : `<section class="panel"><header><h2>Where the card stands</h2></header>${emptyBox('No balance yet. Open the AIB app, copy the credit card balance, and log it below. From then on, payments and card purchases you log here keep the number current.')}</section>`;
}
function cardForms(){
  return S.canWrite ? `<section class="panel"><header><h2>Update the card</h2></header>
    <div class="two">
      <div class="formbox"><h3>Log the balance</h3><p class="mut fs90">The number the AIB app shows for the credit card. Do this every week before the report.</p><div class="form">${field('bal', 'date', 'Date', {type:'date'})}${field('bal', 'amount', 'Balance in the app (€)', {money:true, ph:'2038.02', hint:'The big number on the card screen'})}</div>${cardPendBox('bal', 'amount')}<div class="actions"><button class="btn strong" data-act="cardBal">Log balance</button></div></div>
      <div class="formbox"><h3>Log an extra payment or refund</h3><p class="mut fs90">Weekly payments are logged in Week. Use this for anything paid on top (like money from a sale), or money coming back to the card.</p><div class="form">${field('pay', 'date', 'Date', {type:'date'})}${field('pay', 'amount', 'Amount (€)', {money:true, ph:'400'})}${field('pay', 'from', 'Paid from', {select: [['', 'Choose…'], ...MV_FROM.filter(k => MV_TO.includes(k) || k === 'outside').map(k => [k, mvName(k)])], hint: 'A payment only'})}${field('pay', 'note', 'What was it', {ph:'Extra payment'})}</div><div class="actions"><button class="btn strong" data-act="cardPay" data-type="payment">Log payment</button><button class="btn" data-act="cardPay" data-type="refund">Log refund</button></div></div>
    </div>
    ${cardIntForm()}
    <div class="formbox"><h3>Add another charge that is coming</h3><p class="mut fs90">Pre-orders, or anything else already agreed that will hit the card on a known date. A pre-order is a purchase, so it is logged as one too: it shows in Rory’s report this week and on the card on its date. Klarna purchases go in Klarna plans below.</p><div class="form">${field('sch', 'date', 'Date it hits the card', {type:'date'})}${field('sch', 'amount', 'Amount (€)', {money:true, ph:'60.00'})}${field('sch', 'note', 'What is it', {ph:'Game pre-order'})}${field('sch', 'cat', 'Category', {select: [['','Choose…'], ...CATS.map(c => [c, c])]})}</div>
      <div class="fld"><span class="label">Who is it for?</span>${seg('sch', 'who', Object.entries(WHO))}</div>
      <div class="fld"><span class="label">What kind</span>${seg('sch', 'kind', [['need', 'Need'], ['planned', 'Planned want'], ['impulse', 'Impulse']])}</div>
      <div class="fld"><span class="label">Did Rory know before?</span>${seg('sch', 'told', Object.entries(TOLD))}</div>
      ${(S.f.sch || {}).kind && (S.f.sch || {}).kind !== 'need' && cardState() && cardState().bal > 0 ? '<p class="err">Rule 3: wants never go on the card while it owes anything. Tell Rory, and pay it from the Joint account’s free money instead.</p>' : ''}
      <div class="actions"><button class="btn strong" data-act="cardSch">Add upcoming charge</button></div></div>
    ${errLine()}</section>` : '';
}
function cardLogPanel(){
  const log = sortedCardlog().reverse();
  const T = {balance:'Balance from AIB', payment:'Extra payment', refund:'Refund', scheduled:'Upcoming charge', interest:'Interest (statement)'};
  return log.length ? `<section class="panel"><header><h2>Card log</h2></header>${entryWeeks('card', log.filter(e => pd(e.date)).map(e => ({id: e.id, d: pd(e.date), draw: () => ({
    what: e.type === 'payment' && e.note ? esc(e.note) : `${T[e.type] || esc(e.type)}${e.note && ['refund', 'scheduled'].includes(e.type) ? ` · ${esc(e.note)}` : ''}`, amt: `${e.type === 'payment' || e.type === 'refund' ? '−' : ''}${money(e.amount)}`,
    body: `<div class="kv"><span>Entry</span><span>${T[e.type] || esc(e.type)}</span>${e.note ? `<span>Note</span><span>${esc(e.note)}</span>` : ''}</div>${S.canWrite ? `<button class="btn small danger" data-act="cardDel" data-id="${esc(e.id)}">Delete</button>` : ''}`})})))}</section>` : '';
}
function vCard(){
  const cs = cardState(), pr = project(0), s = st();
  const summary = cardNowPanel(cs, pr, s);

  const forms = cardForms();

  const logHtml = cardLogPanel();
  const dz = debts(), monthAgo = iso(addDays(today(), -28));
  const ch = dz.rows.length && (balanceAt(monthAgo) || !cardState()) ? dz.total - debtAt(monthAgo) : null;
  const allDebts = `<section class="panel"><header><h2>All debts</h2><b class="mono fs130">${money(dz.total)}</b></header>
    ${ch != null ? `<p>${ch <= 0 ? `<span class="chip ok">▼ Down ${money(-ch)}</span>` : `<span class="chip bad">▲ Up ${money(ch)}</span>`} in the last four weeks.</p>` : ''}
    ${debtsTable(dz)}</section>`;
  return `<div class="stack">${allDebts}${summary}${cardIntPanel()}${cardPayPanel()}${forms}${vKlarna()}${vLoans()}${vCycle()}${logHtml}</div>`;
}
async function cardAdd(type, src){
  const f = S.f[src];
  const CB = type === 'balance' && has(f.amount) ? cardOwedFrom(src, 'amount') : null;   // the app's number plus what's still pending
  const amount = CB ? CB.owed : Math.round(num(f.amount) * 100) / 100;
  if (!pd(f.date)) return (S.err = 'Pick a date.', render());
  if (!(amount > 0)) return (S.err = 'Enter the amount in euros.', render());
  if (type === 'payment'){   // the money leaves an account: one move, which logs the card payment too
    if (!f.from) return (S.err = 'Choose where the payment came from.', render());
    S.f.mv = {date: f.date, from: f.from, to: 'card', amount: f.amount, note: f.note, kind: 'extra', bill: ''}; await moveSave();
    if (!S.err){ S.f.pay = {date: iso(today()), amount: '', note: ''}; render(); }
    return;
  }
  if (type === 'scheduled'){   // a pre-order is a purchase: it needs the same answers as any purchase
    if (!String(f.note || '').trim()) return (S.err = 'Say what it is.', render());
    if (!WHO[f.who]) return (S.err = 'Choose who it is for.', render());
    if (!KIND[f.kind]) return (S.err = 'Choose need, planned want or impulse.', render());
    if (!TOLD[f.told]) return (S.err = 'Say whether Rory knew before.', render());
  }
  if (!needDb()) return;
  S.err = '';
  const doc = {type, date: f.date, amount, note: CB && (CB.pend || CB.unp) ? `App ${money(CB.app)}${CB.pend ? ` + pending ${money(CB.pend)}` : ''}${CB.unp ? ` − payment not in the app yet ${money(CB.unp)}` : ''}` : String(f.note || '').trim(), at: new Date().toISOString()};
  try {
    if (type === 'scheduled'){
      const id = 'sch' + Date.now().toString(36);
      await S.db.doc('cardlog/' + id).set(doc);
      await S.db.collection('spending').add({date: iso(today()), what: doc.note, amount, who: f.who, cat: f.cat || 'Other', paidFrom: 'card', kind: f.kind, told: f.told, note: `Charged to the card on ${dshort(pd(doc.date))}`, sched: id, chargeOn: doc.date, at: doc.at});
    } else await S.db.collection('cardlog').add(doc);
    const T = {balance:`AIB card balance: ${money(amount)}${CB && doc.note ? ` (${doc.note})` : ''}`, refund:`Refund to the card ${money(amount)}${doc.note ? ` (${doc.note})` : ''}`, scheduled:`Upcoming card charge ${money(amount)} on ${dshort(pd(doc.date))}${doc.note ? ` (${doc.note})` : ''}, logged as a purchase: ${WHO[f.who] || ''} · ${KIND[f.kind] || ''} · Rory knew: ${TOLD[f.told] ? TOLD[f.told].toLowerCase() : ''}`};
    await logChange('card', T[type], {tell: type === 'balance' ? '' : type === 'scheduled' ? 'buys' : 'moves'});
    S.f[src] = {date: iso(today()), amount: '', note: ''}; toast('Saved'); render();
  } catch (e) { writeErr(e); }
}
