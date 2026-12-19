/* ==== where we stand: the trend, this week's mode, what to cut, the wishlist ==== */
/* ---------- trend ---------- */
const TSTATE = {up:{label:'Rising', icon:'▲', cls:'ok'}, flat:{label:'Steady', icon:'▶', cls:'warn'}, down:{label:'Falling', icon:'▼', cls:'bad'}, none:{label:'Not enough data yet', icon:'•', cls:'idle'}};
function trendData(){
  let pts = sortedChecks().slice(-8).map(c => ({d: pd(c.date), v: checkNet(c) - num(c.bills) - num(c.vaults)})), src = 'net';   // what's ours: the Bills Pocket and the Vault hold money already promised to bills (they fill every week and empty on the 1st)
  if (pts.length < 2){
    const cb = sortedCardlog().filter(e => e.type === 'balance' && pd(e.date)).slice(-8).map(e => ({d: pd(e.date), v: -num(e.amount)}));
    if (cb.length >= 2){ pts = cb; src = 'card'; }
  }
  const s = slopePerWeek(pts);
  const state = s == null ? 'none' : s > 10 ? 'up' : s < -10 ? 'down' : 'flat';
  return {pts, src, s, state, weeks: pts.length >= 2 ? Math.max(1, Math.round(dayDiff(pts[0].d, pts[pts.length - 1].d) / 7)) : 0};
}
function sigCard(cs, out, s){
  if (cs){
    const cb = sortedCardlog().filter(e => e.type === 'balance' && pd(e.date)).slice(-6).map(e => ({d: pd(e.date), v: num(e.amount)}));
    const sl = slopePerWeek(cb);
    if (cs.bal <= 0) out.push({k:'card', st:'ok', name:'Card debt', val:'Cleared', text:'The AIB card owes nothing.'});
    else if (sl == null) out.push({k:'card', st:'idle', name:'Card debt', val:money(cs.bal), text:'Log the card balance two weeks running to see which way it moves.'});
    else out.push({k:'card', st: sl < -5 ? 'ok' : sl > 5 ? 'bad' : 'warn', name:'Card debt', val:`${sl <= 0 ? '▼' : '▲'} ${money(Math.abs(sl))}/week`, text: sl < -5 ? `Going down. ${money(cs.bal)} left to pay.` : sl > 5 ? 'Going up. New charges are bigger than the payments.' : 'Barely moving. Payments are only just covering new charges.'});
    const lim = num(s.cardLimit);
    if (lim){ const u = cs.bal / lim; out.push({k:'limit', st: utilState(u), name:'Card limit used', val:`${Math.round(u * 100)}%`, text:`${money(Math.max(0, lim - cs.bal))} of ${money(lim)} still available.`}); }
  }
}
function sigWeek(fl, out, t){
  if (fl.configured){
    if (fl.needBills > 0) out.push({k:'buffer', st: fl.bufBills < 0 ? 'bad' : fl.bufBills < fl.needBills * .02 ? 'warn' : 'ok', name:'Bills buffer', val:`${fl.bufBills < 0 ? '−' : '+'}${money(Math.abs(fl.bufBills))}/week`, text: fl.bufBills < 0 ? 'The Bills Pocket transfer doesn’t cover the direct debits.' : st().holdBills ? 'Covers every bill in the system; the rest is the reserve for bills not added yet.' : 'The Bills Pocket transfer covers every direct debit.'});
    if (S.spending.length){
      const cur = weekStartOf(t), res = [];
      for (let i = 1; i <= 4; i++){ const ws = addDays(cur, -7 * i); if (S.spending.some(x => (x.date || '') <= iso(addDays(ws, 6)))) res.push(fl.free - sumAmt(weekSpending(ws, 'joint').filter(x => x.kind !== 'need'))); }
      if (res.length){ const avg = res.reduce((a, b) => a + b, 0) / res.length, neg = res.filter(v => v < 0).length;
        out.push({k:'free', st: neg >= 2 || avg < 0 ? 'bad' : neg === 1 ? 'warn' : 'ok', name:'Free money', val:`${avg >= 0 ? '+' : '−'}${money(Math.abs(avg))}/week left`, text: neg ? `Overspent in ${neg} of the last ${res.length} weeks.` : `Money left over in each of the last ${res.length} weeks.`}); }
    }
  }
}
function sigSpending(t, out){
  if (S.spending.length){
    const a = addDays(t, -27), b = addDays(t, -55);
    const inR = (x, f, z) => { const d = pd(x.date); return d && d >= f && d <= z; };
    const wNow = sumAmt(S.spending.filter(x => x.kind !== 'need' && inR(x, a, t)));
    const wPrev = sumAmt(S.spending.filter(x => x.kind !== 'need' && inR(x, b, addDays(a, -1))));
    const ch = wPrev > 0 ? (wNow - wPrev) / wPrev : null;
    out.push({k:'wants', st: ch == null ? 'idle' : ch > .25 ? 'bad' : ch > .05 ? 'warn' : 'ok', name:'Wants spending', val:`${money(wNow)} in 4 weeks`, text: ch == null ? 'Compared with the four weeks before once there is a month of history.' : `${ch >= 0 ? 'Up' : 'Down'} ${Math.abs(Math.round(ch * 100))}% on the four weeks before (${money(wPrev)}).`});
    const sl = S.spending.filter(x => isSlip(x) && inR(x, a, t)).length;
    out.push({k:'slips', st: sl >= 2 ? 'bad' : sl === 1 ? 'warn' : 'ok', name:'Slips', val:`${sl} in 4 weeks`, text: sl ? 'Impulse buys, or purchases Rory heard about after.' : 'No impulse or hidden purchases.'});
  }
}
function signals(){ return once('signals', () => {
  const out = [], fl = flow(), s = st(), cs = cardState(), t = today();
  if (fl.configured){ const pr0 = project(0), c = commitAt(monthStart(t), {payoff: pr0 && pr0.payoff}); if (c.income > 0) out.push({k:'committed', st: commitState(c.pct), name:'Income committed', val:`${pctTxt(c.pct)} · ${c.free < 0 ? `${money(-c.free)}/month short` : `${money(c.free)}/month free`}`, text: c.pct > 1 ? 'More is promised each month than comes in. Something has to give: the shop, cigarettes and drinks, or a bill.' : c.pct > .8 ? 'Almost all income is promised before the month starts.' : c.pct > .65 ? 'Tight. Little room for anything new each month.' : 'There is breathing room each month.'}); }
  const dz = debts(), monthAgo = iso(addDays(t, -28));
  if (dz.rows.length && (balanceAt(monthAgo) || !cs)){
    const ch = dz.total - debtAt(monthAgo);
    out.push({k:'debt', st: ch < -5 ? 'ok' : ch > 5 ? 'bad' : 'warn', name:'All debts', val:`${money(dz.total)} (${ch <= 0 ? '▼' : '▲'} ${money(Math.abs(ch))} in 4 weeks)`, text: ch < -5 ? 'Card, Klarna and loans together are going down.' : ch > 5 ? 'New debt is arriving faster than the old is being paid.' : 'Total debt has barely moved in four weeks.'});
  }
  sigCard(cs, out, s);
  sigWeek(fl, out, t);
  { const m = monthResult(t), e = m && !m.partial ? monthEnding(m) : null; if (e != null && fl.configured) out.push({k:'month', st: e < 0 ? 'bad' : e < 50 ? 'warn' : 'ok', name:'This month', val:`${e < 0 ? '−' : '+'}${money(Math.abs(e))}${m.isCur ? ' projected' : ''}`, text: e < 0 ? 'On track to end the month in the red.' : e < 50 ? 'On track to end just above zero. Little room for surprises.' : 'On track to end the month in the black.'}); }
  { const r = latestRec(); if (r) out.push({k:'adds', st: recState(r), name:'Money adds up', val: r.ok ? 'Yes' : `${r.gap < 0 ? '−' : '+'}${money(Math.abs(r.gap))}${r.note ? ', explained' : ''}`, text: r.ok ? `Every euro between the last two money checks is accounted for.` : r.note ? `Explained: ${r.note}` : recHeadline(r)}); }
  if (fl.configured){
    const T = efTargets(), e = efEstimate(), w = num(PL().efWeekly), goal = e.amount >= T.starter - .005 ? T.full : T.starter;
    out.push({k:'ef', st: e.amount >= T.starter - .005 ? 'ok' : 'warn', name:'Emergency fund', val:`${money(e.amount)} of ${money(goal)}`, text: e.amount >= T.full - .005 ? 'Full. A surprise won’t go on the card.' : e.amount >= T.starter - .005 ? 'The starter fund is ready. The full fund comes after the debts.' : w > 0 ? `Growing by ${money(w)} a week towards the starter fund.` : 'No emergency fund yet, so any surprise lands on the card.'});
  }
  sigSpending(t, out);
  return out;
}); }
function advice(td, sig){
  const bad = k => sig.some(x => x.k === k && x.st === 'bad'), fl = flow();
  if (bad('buffer')) return `Raise the Bills Pocket transfer by at least ${money(Math.ceil(-fl.bufBills))} a week in Settings. Direct debits come before everything else.`;
  if (bad('adds')){ const r = latestRec(); return `The last money check found ${money(Math.abs(r.gap))} ${r.gap < 0 ? 'that left without being logged' : 'more than expected'}. Find it and log it, or write the explanation, before sending the report.`; }
  if (bad('slips')) return 'Two or more slips in four weeks. Run every purchase through “Check a purchase” on Today, tell Rory before buying, and bring this to your next session with the psychologist.';
  if (bad('committed')) return 'More than 80% of your income is committed before the month starts. Take on no new monthly payment. Plan → Budget shows when the next commitment ends.';
  if (bad('debt')) return 'Total debt went up in the last four weeks. No new Klarna, finance or card purchases until it is falling again. Money → Debts shows where it grew.';
  if (bad('card')) return 'The card is going up. Put nothing new on it this week, and check the upcoming charges in Money → Debts.';
  if (bad('free')) return 'The free money isn’t lasting the week. Pause wants until the Joint account ends a week with money left.';
  if (bad('limit')) return 'More than 80% of the card limit is used, so one surprise could push it over. No new card spending until it is below half.';
  if (bad('wants')) return 'Wants spending is well up on the month before. Open Money → Spending, find the biggest category, and agree a limit for it with Rory.';
  if (td.state === 'down') return `Your net position is falling by about ${money(Math.abs(td.s))} a week. One of the amber signals below is where the money is leaking.`;
  if (td.state === 'none') return 'Do a money check this Sunday and another next Sunday. From the second one, the meter starts reading.';
  if (sig.some(x => x.k === 'ef' && x.st === 'warn') && !(num(PL().efWeekly) > 0)) return 'Start a small emergency fund, even €5 or €10 a week, so the next surprise doesn’t go on the card. The Plan tab shows how.';
  const amber = sig.filter(x => x.st === 'warn').map(x => x.name.toLowerCase());
  const lead = td.state === 'up' ? 'Going the right way.' : 'Holding steady.';
  if (amber.length) return `${lead} Keep the plan, and keep an eye on ${amber.length > 1 ? amber.slice(0, -1).join(', ') + ' and ' + amber[amber.length - 1] : amber[0]}.`;
  return td.state === 'up' ? 'Everything points the right way. Same plan this week.' : 'Nothing is wrong, but nothing is improving either. If the card still owes money, a small extra weekly payment would start moving it.';
}
function gaugeSVG(td, C){
  const W = 240, H = 140, cx = 120, cy = 116, r = 92, MAX = 60;
  const ang = v => 180 - (Math.max(-MAX, Math.min(MAX, v)) + MAX) / (2 * MAX) * 180;
  const pt = (a, rr) => [cx + rr * Math.cos(a * Math.PI / 180), cy - rr * Math.sin(a * Math.PI / 180)];
  const arc = (v0, v1) => { const [x0, y0] = pt(ang(v0), r), [x1, y1] = pt(ang(v1), r); return `M${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 0 1 ${x1.toFixed(1)},${y1.toFixed(1)}`; };
  const zones = [[-MAX, -10.8, 'bad', 'down'], [-9.2, 9.2, 'warn', 'flat'], [10.8, MAX, 'ok', 'up']];
  let needle = '';
  if (td.s != null){ const [x, y] = pt(ang(td.s), r - 20); needle = `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="6" fill="${C.ink}"/>`; }
  return `<svg class="gauge" viewBox="0 0 ${W} ${H}" role="img" aria-label="Trend meter: ${TSTATE[td.state].label}">
    ${zones.map(([a, b, c, s]) => `<path d="${arc(a, b)}" fill="none" stroke="${C[c]}" stroke-width="16" stroke-opacity="${td.state === s ? 1 : .22}"/>`).join('')}
    <text x="${cx - r}" y="${cy + 20}" text-anchor="middle" font-size="11" fill="${C.muted}" font-family="IBM Plex Sans, sans-serif">Falling</text>
    <text x="${cx + r}" y="${cy + 20}" text-anchor="middle" font-size="11" fill="${C.muted}" font-family="IBM Plex Sans, sans-serif">Rising</text>
    ${needle}</svg>`;
}
function trendSummary(td){
  if (td.s == null) return 'The meter needs two money checks, about a week apart.';
  if (td.state === 'up') return td.src === 'card' ? 'The card balance is coming down.' : 'You are better off each week: more saved, less owed.';
  if (td.state === 'down') return td.src === 'card' ? 'The card balance is going up.' : 'You are worse off each week: less saved or more owed.';
  return 'About the same as before. Not losing, not gaining.';
}
const sigChip = s => `<span class="chip ${s}">${s === 'ok' ? '✓ Good' : s === 'warn' ? '! Watch' : s === 'bad' ? '✕ Act' : '… Waiting'}</span>`;
const sigRows = list => list.length ? `<div class="sigs">${list.map(x => `<div class="sig">${sigChip(x.st)}<div><b>${esc(x.name)}</b> <span class="mono">${esc(x.val)}</span><p class="mut">${esc(x.text)}</p></div></div>`).join('')}</div>` : '';   // the trend's signals, one row each
/* ---------- the advisor: where we stand, this week, the order of things, what not to do, patterns to cut, and the wishlist ---------- */
const spendIn = (a, z) => S.spending.filter(x => { const d = pd(x.date); return d && d >= a && d <= z; });
const WANT_SHARE = {tighten: 0, steady: .5, grow: 1};
const MODE = {tighten: {label: 'Tighten', cls: 'bad', t: 'Needs only this week. What’s left of the free money goes to the plan on Sunday.'}, steady: {label: 'Steady', cls: 'warn', t: 'Half the free money is for wants; the other half goes to the plan on Sunday.'}, grow: {label: 'Grow', cls: 'ok', t: 'The free money is ours to spend; the plan is already funded.'}};
function daysSooner(weekly){   // how much sooner the card is clear if this much more went to it every week
  const a = project(0), b = project(weekly); if (!a || !b || !a.payoff || !b.payoff) return null;
  return Math.max(0, dayDiff(b.payoff, a.payoff));
}
function patterns(){ return once('patterns', () => {   // what the purchases and bills say: trends, leaks, impulses, and what's worth cutting
  const t = today(), a4 = addDays(t, -27), a8 = addDays(t, -55), now = spendIn(a4, t), prev = spendIn(a8, addDays(a4, -1));
  const s0 = pd(st().startedOn), weeksIn = s0 ? Math.max(0, dayDiff(s0, t) / 7) : 0, enough = S.spending.length >= 6 && weeksIn >= 2;
  const list = [], cuts = [], sum = l => l.reduce((a, x) => a + num(x.amount), 0), wantsOf = l => l.filter(x => x.kind !== 'need' && x.kind !== 'unknown');
  const byCat = l => { const m = {}; l.forEach(x => { const c = x.kind === 'unknown' ? 'Unexplained' : x.cat || 'Other'; m[c] = (m[c] || 0) + num(x.amount); }); return m; };
  const cn = byCat(now), cp = byCat(prev);
  if (prev.length >= 3) for (const [c, v] of Object.entries(cn)){ const p = cp[c] || 0; if (v > p * 1.2 && v - p >= 10) list.push({st: 'warn', m: (v - p) * 13 / 12, t: `${c} is up ${money(v - p)} on the 4 weeks before (${money(v)} against ${money(p)}).`}); else if (p > v * 1.2 && p - v >= 10) list.push({st: 'ok', m: (p - v) * 13 / 12, t: `${c} is down ${money(p - v)} on the 4 weeks before.`}); }
  const w4 = wantsOf(now), wSum = sum(w4);
  if (w4.length){ const top = Object.entries(byCat(w4)).sort((a, b) => b[1] - a[1])[0]; list.push({st: 'idle', t: `Wants in the last 4 weeks: ${money(wSum)} (about ${money(wSum * 13 / 12)} a month). Biggest: ${top[0]}, ${money(top[1])}.`});
    const wk = sum(w4.filter(x => [5, 6, 0].includes(pd(x.date).getDay()))); if (wSum >= 20 && wk / wSum >= .6) list.push({st: 'warn', t: `${Math.round(wk / wSum * 100)}% of the wants happen Friday to Sunday. Decide the weekend’s spending on Thursday, together.`}); }
  const slips = now.filter(isSlip); if (slips.length) list.push({st: slips.length >= 3 ? 'bad' : 'warn', m: sum(slips) * 13 / 12, t: `${slips.length} slip${slips.length > 1 ? 's' : ''} in 4 weeks (${money(sum(slips))}): ${[...new Set(slips.map(x => x.cat || 'Other'))].join(', ')}. ${slips.filter(x => x.told !== 'before').length ? 'Rory heard after on some: the shield goes first.' : ''}`.trim()});
  const trips = Object.values(now.filter(x => x.kind !== 'unknown').reduce((m, x) => { const k = x.receipt || x.id; (m[k] ||= {...x, amount: 0}).amount += num(x.amount); return m; }, {}));   // one receipt split in lines is still one trip
  const small = trips.filter(x => num(x.amount) < 10); if (small.length >= 6) list.push({st: 'warn', m: sum(small) * 13 / 12, t: `${small.length} small buys under €10 in 4 weeks add up to ${money(sum(small))}. Little leaks: one planned shop a week stops most of them.`});
  const shops = {}; trips.forEach(x => { const k = String(x.what || '').trim().split(/[\s/,]+/)[0].toLowerCase(); if (k.length > 2) (shops[k] ||= []).push(x); });
  for (const [k, l] of Object.entries(shops)) if (l.length >= 5) list.push({st: 'warn', t: `${l.length} trips to ${l[0].what.split(/[\s/,]+/)[0]} in 4 weeks (${money(sum(l))}). One bigger shop costs less than many small ones.`});
  const cardW = now.filter(x => x.paidFrom === 'card' && x.kind !== 'need'); if (cardW.length) list.push({st: 'bad', m: sum(cardW) * 13 / 12, t: `${cardW.length} want${cardW.length > 1 ? 's' : ''} went on the AIB card (${money(sum(cardW))}). Rule 3: that’s new debt at ${num(st().cardApr) || '?'}% APR.`});
  const un = spendIn(a8, t).filter(x => x.kind === 'unknown'); if (un.length) list.push({st: 'warn', m: sum(un) * 13 / 24, t: `${money(sum(un))} couldn’t be explained in 8 weeks. Logging on the day keeps it at zero.`});
  // what's worth cutting: subscriptions first, then the biggest want categories
  const subs = activeBills().filter(b => ['TV & streaming', 'Apps & cloud', 'Gaming'].includes(billCat(b)) && monthlyEq(b) > 0 && !/licen[cs]e|apple ?care/i.test(b.name));   // the TV licence is the law, AppleCare covers the phone: not subscriptions to cut
  const subsM = subs.reduce((a, b) => a + monthlyEq(b), 0);
  if (subs.length) list.push({st: subs.length >= 5 ? 'warn' : 'idle', m: subsM, t: `${subs.length} subscriptions cost ${money(subsM)} a month (${money(subsM * 12)} a year). Keep the ones used every week.`});
  for (const b of subs.slice().sort((a, b) => monthlyEq(b) - monthlyEq(a)).slice(0, 4)) cuts.push({name: b.name, monthly: monthlyEq(b), why: `${billCat(b)} subscription`});
  for (const [c, v] of Object.entries(byCat(w4)).sort((a, b) => b[1] - a[1]).slice(0, 2)) if (v >= 20) cuts.push({name: `Half of the ${c.toLowerCase()} wants`, monthly: v / 2 * 13 / 12, why: `${money(v)} in the last 4 weeks`});
  for (const c of cuts) c.sooner = daysSooner(c.monthly * 12 / 52);
  { const ep = energyPattern(); if (ep) list.push(ep); }
  return {list, cuts: cuts.sort((a, b) => b.monthly - a.monthly), enough, weeksIn};
}); }
function trendLight(td, sig){   // Today's traffic light: where our money is heading (the trend of what's ours, the card and all debts)
  const debt = sig.filter(x => ['card', 'debt'].includes(x.k) && x.st !== 'idle');
  if (td.state === 'none' && !debt.length) return {st: 'idle', head: 'Not enough money checks yet to see the way', why: ''};
  const st = td.state === 'down' || debt.some(x => x.st === 'bad') ? 'bad' : td.state === 'up' && !debt.some(x => x.st === 'warn') ? 'ok' : 'warn';
  const net = td.s == null ? [] : [{st: td.state === 'down' ? 'bad' : td.state === 'up' ? 'ok' : 'warn', t: `${td.s < 0 ? 'Worse' : 'Better'} off by about ${money(Math.abs(td.s))} a week`}];
  const why = net.concat(debt.map(x => ({st: x.st, t: `${x.k === 'card' ? 'the card' : 'all debts'} ${x.val}`}))).filter(x => st === 'warn' || x.st === st).map(x => x.t);
  return {st, head: {bad: 'Sinking: we’re going the wrong way', warn: 'Standing still: not sinking, not climbing yet', ok: 'Climbing: we’re going the right way'}[st], why: why.length ? `${why.join('; ')}.`.replace(/^./, c => c.toUpperCase()) : ''};
}
function trendLines(sig){   // what's sinking us and what's working: the two costliest of each, with what they do to the card's €0 date
  const P = patterns(), fl = flow(), t = today(), sk = streak(), e = efEstimate(), w = num(PL().efWeekly);
  const cost = m => { const d = daysSooner(m * 12 / 52); return `≈ ${money(m)} a month${d ? `: the card is clear ${d} days later` : ''}`; };
  const sinking = P.list.filter(x => (x.st === 'bad' || x.st === 'warn') && x.m > 0);
  if (fl.configured && fl.free < -.5) sinking.push({st: 'bad', m: -fl.free * 52 / 12, t: `The week’s plan is ${money(-fl.free)} short: the shop, cigarettes and drinks cost more than stays in the Joint account.`});
  let paid = 0; for (let ws = weekCardPay(iso(weekStartOf(t))) ? weekStartOf(t) : addDays(weekStartOf(t), -7); weekCardPay(iso(ws)); ws = addDays(ws, -7)) paid++;
  const working = P.list.filter(x => x.st === 'ok' && x.m > 0).sort((a, b) => b.m - a.m).map(x => ({t: x.t}))
    .concat(sk && sk.days >= 7 ? [{t: `${sk.days} days without a slip.`}] : [], paid >= 2 ? [{t: `The card payment went every week for ${paid} weeks.`}] : [],
      w > 0 ? [{t: `Emergency fund ${money(e.amount)}, growing ${money(w)} a week.`}] : [], sig.filter(x => x.st === 'ok' && ['card', 'debt', 'buffer', 'month'].includes(x.k)).map(x => ({t: `${x.name}: ${x.val}. ${x.text}`})));
  return {bad: sinking.sort((a, b) => (a.st === 'bad' ? 0 : 1) - (b.st === 'bad' ? 0 : 1) || b.m - a.m).slice(0, 2).map(x => ({t: x.t, cost: cost(x.m)})), good: working.slice(0, 2)};
}
function advisorOrder(A, P, R, cpThis, ws, t, bal, intMonth, pr, ends){
  return [
    {t: 'Every bill finds its money (the mortgage first)', ok: !(A && A.base.first) && !(A && A.joint && A.joint.first), sub: A && A.base.first ? `Bills Pocket short ${money(A.base.first.short)} on ${dshort(A.base.first.d)}: top it up ${money(A.topUp)} from the Joint account` : `Lowest point in 13 weeks: ${A ? money(A.base.min.v) : '—'}`},
    {t: 'No new debt: nothing new on the card, no new payment plans', ok: !P.cardWants, sub: P.cardWants ? `${P.cardWants} want${P.cardWants > 1 ? 's' : ''} on the card in 4 weeks` : R ? R.head : ''},
    {t: 'The card payment, every week', ok: !!cpThis || cardPayday(ws) > t || !(num(st().cardWeekly) > 0), sub: num(st().cardWeekly) > 0 ? `${money(st().cardWeekly)} a week${cpThis ? `, ${money(cpThis.amount)} paid this week` : ''}` : 'Set the weekly card payment in Settings'},
    {t: `Starter emergency fund, ${money(P.T.starter)}`, ok: P.done.starter, sub: `${money(P.ef)} now${P.sim.starterAt && !P.done.starter ? `, ready around ${dlong(P.sim.starterAt)}` : ''}`},
    {t: 'AIB card to €0 (it charges interest)', ok: !(bal > 0), sub: bal > 0 ? `${money(bal)} owed, about ${money(intMonth)} interest a month${pr && pr.payoff ? `, clear by ${dlong(pr.payoff)}` : ''}` : 'Clear'},
    ...ends.filter(e => !e.onCard).map(e => ({t: `${e.name} runs to its end`, ok: false, sub: `last payment ${dlong(e.d)}; then its ${money(e.w)} a week goes to the next goal`, plain: true})),
    {t: `Full emergency fund, ${P.T.months} months of essentials`, ok: P.done.full, sub: `${money(P.ef)} of ${money(P.T.full)}${P.sim.fullAt && !P.done.full ? `, around ${fMYL.format(P.sim.fullAt)}` : ''}`},
    {t: 'Pensions for both, then investing', ok: P.done.pension && P.open, sub: P.open ? 'Open' : 'After everything above'}];
}
function advisorDonts(R, bal, apr, dz, P, mode, ends, t){
  const donts = [];
  if (R && R.st === 'bad') donts.push(`No new bills, subscriptions or payment plans: ${R.why.join('; ')}.`); else if (R && R.st === 'warn') donts.push('No new bill unless it replaces another one.');
  if (bal > 0) donts.push(`No wants on the AIB card while it owes ${money(bal)} (rule 3). Every €100 on it costs about ${money(100 * apr)} a year in interest.`);
  if (dz.total > .005) donts.push('No Klarna, Humm or “buy now, pay later” for wants: it is debt with a friendly name.');
  donts.push('Never touch the Bills Pocket or the Vault for anything but their bills (rules 1 and 2).');
  if (P.ef > 0) donts.push('The emergency fund is for real emergencies only (rule 8).');
  if (mode === 'tighten') donts.push('No wants this week: needs only, decided together.');
  donts.push(`No want over ${money(num(st().ruleThreshold) || 20)} without 48 hours on the wishlist and Rory knowing first (rules 4 and 5).`);
  if (ends.some(e => dayDiff(t, e.d) <= 62)) donts.push('When a payment ends, don’t let its money disappear into spending: it moves to the next goal.');
  return donts;
}
function advisorReady(A, t){
  const ready = A ? A.base.rows.filter(r => r.amt >= 100 && r.d <= addDays(t, 35)).slice(0, 4).map(r => ({d: r.d, name: r.name, amt: r.amt, ok: r.ok, before: r.before, where: 'Bills Pocket'})) : [];
  if (A && A.joint) for (const r of A.joint.rows.filter(x => x.kind === 'out' && x.amt >= 100 && x.d <= addDays(t, 35)).slice(0, 2)) ready.push({d: r.d, name: r.name, amt: r.amt, ok: r.after >= -.005, before: r.before, where: 'Joint account'});
  ready.sort((a, b) => a.d - b.d);
  return ready;
}
function advisor(){ return once('advisor', () => {
  const fl = flow(); if (!fl.configured) return null;
  const t = today(), ws = weekStartOf(t), P = planState(), cs = cardState(), pr = project(0), A = dueAdvice(), R = billRoom(), dz = debts();
  const apr = cardRateY(), bal = cs ? cs.bal : 0, intMonth = bal * apr / 12;
  const m = monthResult(t), mEnd = m && !m.partial ? monthEnding(m) : null;
  const card28 = balanceAt(iso(addDays(t, -28))), cardUp = cs && card28 ? cs.bal - num(card28.amount) : null;
  const red = [], amber = [];
  if (fl.jointDay < -.5 || fl.free < -.5) red.push('the weekly plan uses more than comes in');
  if (A && A.base.first && dayDiff(t, A.base.first.d) <= 45) red.push(`the Bills Pocket runs short on ${dshort(A.base.first.d)}`);
  if (A && A.joint && A.joint.first && dayDiff(t, A.joint.first.d) <= 45) red.push(`the Joint account runs short on ${dshort(A.joint.first.d)}`);
  if (mEnd != null && mEnd < -.5) red.push(`this month is heading for −${money(-mEnd)}`);
  if (R && R.c.pct != null && R.c.pct > .8) red.push(`${pctTxt(R.c.pct)} of income is already promised`);
  if (cardUp != null && cardUp > 20) red.push(`the card went up ${money(cardUp)} in 4 weeks`);
  if (P.slips4 >= 3) red.push(`${P.slips4} slips in 4 weeks`);
  if (P.cardWants && bal > 0) red.push(`${P.cardWants > 1 ? `${P.cardWants} wants` : 'a want'} went on the credit card (rule 3: new debt)`);
  if (dz.total > .005) amber.push(`we owe ${money(dz.total)}`);
  if (!P.done.starter) amber.push(`the starter emergency fund is at ${money(P.ef)} of ${money(P.T.starter)}`);
  if (R && R.c.pct > .65 && R.c.pct <= .8) amber.push(`${pctTxt(R.c.pct)} of income is promised`);
  if (P.slips4 && P.slips4 < 3) amber.push(`${P.slips4} slip${P.slips4 > 1 ? 's' : ''} in 4 weeks`);
  let level = red.length ? 'bad' : amber.length ? 'warn' : 'ok';
  const mode = red.length ? 'tighten' : (dz.total > .005 || !P.done.starter) ? 'steady' : 'grow';
  const head = level === 'bad' ? 'Sinking risk: this week we tighten' : level === 'warn' ? (P.sim.debtFree ? `Climbing out: debt-free around ${fMYL.format(P.sim.debtFree)}` : 'Holding the line') : 'In the blue: keep it there';
  const hasBudgets = essentialsKnown(), learned = essentialsLearned();   // the shop, cigarettes and drinks: learned from the purchases logged (hasBudgets: their weekly cost is known)
  if (!hasBudgets){ amber.push('the shop, cigarettes and drinks are still being learned from the purchases, so the free money isn’t known yet'); if (level === 'ok') level = 'warn'; }
  const left = hasBudgets ? Math.max(0, freeLeft(ws)) : 0, allowance = Math.round(left * WANT_SHARE[mode] * 100) / 100, sweep = fl.free > 0 ? Math.round((left - allowance) * 100) / 100 : 0;   // only what is really left after the shop; when the week's plan doesn't fit, it stays for next week's shop
  const sweepTo = !P.done.starter ? 'ef' : dz.total > .005 && bal > 0 ? 'card' : !P.done.full ? 'ef' : 'joint';
  const sweepName = sweepTo === 'ef' ? 'the emergency fund' : sweepTo === 'card' ? 'the AIB card' : 'savings';
  const wantsWeek = hasBudgets ? Math.max(0, fl.free) * WANT_SHARE[mode] : 0;   // what a normal week leaves for wants, for saving towards the wishlist
  // the order of importance, with where we are on each
  const cpThis = weekCardPay(iso(ws)), ends = P.sim.ends;
  const order = advisorOrder(A, P, R, cpThis, ws, t, bal, intMonth, pr, ends);
  const nowIdx = order.findIndex(x => !x.ok && !x.plain);
  // what not to do, right now
  const donts = advisorDonts(R, bal, apr, dz, P, mode, ends, t);
  // when to have money ready: the big payments coming up
  const ready = advisorReady(A, t);
  const pat = patterns();
  return {level, mode, head, red, amber, hasBudgets, learned, left, allowance, sweep, sweepTo, sweepName, wantsWeek, bal, intMonth, apr, dz, P, pr, A, R, m, mEnd, cardUp, order, nowIdx, donts, ready, pat, fl};
}); }
/* the wishlist: each want gets a verdict from the whole picture */
const WPRIO = {1: 'Must have', 2: 'Would help', 3: 'Just want it'};
const wishNeedsRory = w => w.kind !== 'need' && num(w.price) > (num(st().ruleThreshold) || 20);   // a want over the limit waits for Rory's yes, from his own account
function wishAsk(w){ if (!wishNeedsRory(w)) return null; const asked = w.asked || w.addedAt, A = roryAns('wish', w.id, asked); return {asked, answer: A ? A.answer : null, said: A ? A.said : '', answeredAt: A ? A.at : null}; }
function wishVerdict(w, AD){
  AD = AD || advisor(); const price = num(w.price), hrs = num(st().coolHours) || 48, th = num(st().ruleThreshold) || 20;
  const ageH = (Date.now() - Date.parse(w.addedAt || 0)) / 3600000, cw = num(st().cardWeekly);
  const debtDays = cw > 0 && AD && AD.bal > 0 ? Math.max(1, Math.round(price / cw * 7)) : 0;
  const cost = debtDays ? ` Bought on the card instead, it would add about ${debtDays} day${debtDays > 1 ? 's' : ''} of card debt.` : '';
  if (!AD) return {st: 'idle', v: 'Set up first', why: 'Add the incomes in Settings so the advisor can judge it.'};
  const RQ = wishAsk(w);
  if (RQ && RQ.answer === 'no') return {st: 'bad', v: 'Rory said no', why: `“${RQ.said}”. Drop it, or ask him again in a week if something changes.`};
  if (RQ && !RQ.answer) return {st: 'warn', v: 'Waiting for Rory', why: `Wants over ${money(th)} wait for Rory’s yes, from his own app (rule 4), and ${hrs} hours (rule 5). Then the advisor gives its answer.${cost}`};
  if (!RQ && w.told !== 'yes') return {st: 'warn', v: 'Tell Rory first', why: `Nothing is bought before Rory knows (rule 4). Then the advisor gives its answer.${cost}`};
  const need = w.kind === 'need', weekly = Math.max(0, AD.wantsWeek), weeks = weekly > 0 ? Math.ceil(Math.max(0, price - AD.allowance) / weekly) : null;
  const by = pd(w.by), readyOn = weeks != null ? addDays(today(), weeks * 7) : null;
  if (need){
    if (price <= AD.left) return {st: 'ok', v: 'Buy it', why: `It’s a need and it fits this week’s free money (${money(AD.left)} left). Log it when bought.`};
    if (weeks != null && weeks <= 8) return {st: 'warn', v: `Save for it: ${weeks} week${weeks > 1 ? 's' : ''}`, why: `A need, but bigger than this week’s free money. Put about ${money(Math.min(price, weekly || price))} a week aside and it’s covered around ${dlong(readyOn)}${by && readyOn > by ? `, after the date you need it (${dshort(by)}): if it truly can’t wait, it’s a real emergency question (rule 8), decided together` : ''}.`};
    return {st: 'warn', v: 'Plan it together', why: `A need that the free money can’t cover soon. Look at it together: a cheaper option, second-hand, or, if it’s urgent and essential, the emergency fund (rule 8).${cost}`};
  }
  if (price > th && ageH < hrs) return {st: 'warn', v: `Wait ${Math.ceil(hrs - ageH)}h`, why: `Wants over ${money(th)} wait ${hrs} hours (rule 5). Most of the urge is gone by then.`};
  if (AD.mode === 'tighten') return {st: 'bad', v: 'Stay away for now', why: `We’re in a tighten week: ${AD.red.join('; ')}. Wants wait until the money is steady again.${cost}`};
  const big = AD.bal > 0 && price >= Math.max(100, 2 * Math.max(1, AD.fl.free));
  if (big && w.prio !== '1') return {st: 'bad', v: 'Stay away until the card is at €0', why: `It’s ${money(price)}, more than two weeks of free money, while the card still owes ${money(AD.bal)}${AD.pr && AD.pr.payoff ? ` (clear by ${dlong(AD.pr.payoff)})` : ''}. Every euro here keeps the debt longer.${cost} Back on the list once the card is clear.`};
  if (price <= AD.allowance) return {st: 'ok', v: 'OK to buy this week', why: `It fits this week’s wants money (${money(AD.allowance)}), ${RQ ? 'Rory said yes' : 'Rory knows'}, and it waited. Pay from the Joint account, never the card, and log it.`};
  if (weeks != null && weeks <= (w.prio === '1' ? 12 : 8)) return {st: 'warn', v: `Save for it: ${weeks} week${weeks > 1 ? 's' : ''}`, why: `Keep about ${money(weekly)} of each week’s wants money for it and it’s yours around ${dlong(readyOn)}, with no debt.${by && readyOn > by ? ` That’s after ${dshort(by)}: the date may have to move.` : ''}`};
  return {st: 'bad', v: 'Not now', why: `It would take ${weeks == null ? 'more free money than we have' : `${weeks} weeks of all our wants money`}. ${AD.bal > 0 ? 'The card comes first.' : 'Wait for a pay rise, or a payment that ends.'}${cost}`};
}
const wishAskAgainOk = w => { const q = wishAsk(w); return !!(q && q.answer === 'no' && Date.now() >= Date.parse(q.answeredAt) + CMP_REASK_D * 864e5); };   // after Rory's no, a week before asking again
function wishItems(){ return S.wishlist.filter(w => !['dropped', 'bought'].includes(w.status)).sort((a, b) => String(a.prio || 2).localeCompare(String(b.prio || 2)) || (a.addedAt || '').localeCompare(b.addedAt || '')); }
async function wishPut(doc, how){   // onto the wishlist; a want over the limit goes to Rory as a question at the same time
  const ask = wishNeedsRory(doc); if (ask) doc.asked = doc.addedAt;
  const r = await S.db.collection('wishlist').add(doc), what = `${doc.what} ${money(doc.price)}`;
  if (ask) await logChange('decision', `On the wishlist, waiting for Rory’s yes from his app: ${what}${how ? ` (${how})` : ''}`, {wish: r.id, step: 'ask', short: `Thiago asks: ${doc.what}, ${money(doc.price)}`});
  else await logChange('wishlist', `On the wishlist: ${what}${how ? ` (${how}${doc.told === 'yes' ? ', Rory knows' : ', Rory doesn’t know yet'})` : ''}`);
}
function wishRow(w, AD, compact){
  const vd = wishVerdict(w, AD);
  return `<div class="wish2"><div class="wh"><b>${esc(w.what || 'Item')}</b><span class="mono">${money(w.price)}</span></div>
    <div class="wm">${WHO[w.who] ? `<span class="who ${WHO_C[w.who]}">${WHO[w.who]}</span>` : ''}<span class="chip idle">${w.kind === 'need' ? 'Need' : 'Want'}</span>${w.prio ? `<span class="chip idle">${esc(WPRIO[w.prio] || '')}</span>` : ''}${w.by ? `<span class="chip idle">by ${dshort(pd(w.by))}</span>` : ''}</div>
    <div class="verdict ${vd.st}"><h3>${vd.st === 'ok' ? '✓ ' : vd.st === 'bad' ? '✕ ' : '! '}${esc(vd.v)}</h3>${compact ? '' : `<p>${esc(vd.why)}</p>`}</div>
    ${!compact && w.note ? `<p class="mut fs88">${esc(w.note)}</p>` : ''}
    ${S.canWrite && !compact ? `<div class="actions">${!wishNeedsRory(w) && w.told !== 'yes' ? `<button class="btn small" data-act="wishTold" data-id="${esc(w.id)}">Rory knows now</button>` : ''}${wishAskAgainOk(w) ? `<button class="btn small" data-act="wishAskAgain" data-id="${esc(w.id)}">Ask Rory again</button>` : ''}${vd.st === 'ok' ? `<button class="btn small strong" data-act="wishBought" data-id="${esc(w.id)}">Bought it: log ${money(w.price)}</button>` : ''}<button class="btn small" data-act="wishDrop" data-id="${esc(w.id)}">Drop it</button></div>` : ''}</div>`;
}
function wishPanel(AD, opts = {}){
  const list = wishItems(), f = S.f.wish || {}, done = S.wishlist.filter(w => ['dropped', 'bought'].includes(w.status)).sort((a, b) => (b.decidedAt || '').localeCompare(a.decidedAt || '')).slice(0, 6);
  const form = S.canWrite && !opts.compact ? `<details class="formbox" id="wishForm"${S.wishOpen || Object.keys(S.f.wish || {}).length ? ' open' : ''}><summary><b>＋ Add something we want</b></summary>
    <div class="form mt8">${field('wish', 'what', 'What is it', {ph: 'New headphones'})}${field('wish', 'price', 'Price (€)', {money: true, ph: '89.99'})}${field('wish', 'by', 'Needed by (optional)', {type: 'date'})}${field('wish', 'note', 'Link or note (optional)', {ph: 'Why we want it, where it’s cheapest'})}</div>
    <div class="fld"><span class="label">For whom?</span>${seg('wish', 'who', Object.entries(WHO))}</div>
    <div class="fld"><span class="label">Need or want?</span>${seg('wish', 'kind', [['need', 'We need it'], ['want', 'We want it']])}</div>
    <div class="fld"><span class="label">How much does it matter?</span>${seg('wish', 'prio', Object.entries(WPRIO))}</div>
    <div class="fld"><span class="label">Does Rory know?</span>${seg('wish', 'told', [['yes', 'Yes'], ['no', 'Not yet']])}</div>
    ${formEnd(S.errAt === 'wish', 'wishSave', 'Add to the wishlist')}</details>` : '';
  if (opts.compact){ if (!list.length) return ''; return `<section class="panel"><header><h2>Wishlist</h2><button class="btn small" data-act="tab" data-to="advisor">Open</button></header>${list.slice(0, 3).map(w => wishRow(w, AD, true)).join('')}${list.length > 3 ? `<p class="mut fs88">+ ${list.length - 3} more in Plan → Advisor</p>` : ''}</section>`; }
  return `<section class="panel" id="wishPanel"><header><h2>Wishlist</h2><span class="mut fs85">Each want gets an honest answer from the whole picture</span></header>
    <p class="mut fs90">Put anything we want here, with its price. The advisor says: buy it, save for it (and for how long), wait, or stay away. It changes on its own as the money changes.</p>
    ${form}${list.length ? list.map(w => wishRow(w, AD)).join('') : '<p class="mut">Nothing on the wishlist.</p>'}
    ${done.length ? `<details><summary class="mut">Decided</summary><div class="ledger">${done.map(w => `<div class="lrow"><span class="d">${w.decidedAt ? dshort(localDay(w.decidedAt)) : ''}</span><span class="n">${esc(w.what)} <small>${w.status === 'bought' ? 'bought' : 'said no: money kept'}</small></span><span class="a">${money(w.price)}</span></div>`).join('')}</div></details>` : ''}</section>`;
}
function advWhere(AD, P){
  return `<section class="panel"><header><h2>Where we stand</h2><span class="chip ${AD.level}">${AD.level === 'bad' ? 'Act now' : AD.level === 'warn' ? 'Climbing out' : 'In the blue'}</span></header>
    <div class="verdict ${AD.level}"><h3>${esc(AD.head)}</h3><p>${AD.red.length ? `Because ${esc(AD.red.join('; '))}.` : AD.amber.length ? `The plan is working; still: ${esc(AD.amber.join('; '))}.` : 'Nothing owed, the fund is building, the weeks fit.'}</p></div>
    <div class="kv">
      <span>We owe</span><span>${money(AD.dz.total)}</span>
      ${AD.bal > 0 ? `<span>Card interest</span><span>about ${money(AD.intMonth)} a month</span>` : ''}
      ${AD.pr && AD.pr.payoff ? `<span>Card at €0</span><span>${dlong(AD.pr.payoff)}</span>` : ''}
      ${P.sim.debtFree ? `<span>Debt-free</span><span>${dlong(P.sim.debtFree)}</span>` : ''}
      <span>Emergency fund</span><span>${money(P.ef)}</span>
      ${AD.R ? `<span>Income already promised</span><span>${pctTxt(AD.R.c.pct)}</span>` : ''}
      ${AD.mEnd != null ? `<span>This month</span><span class="${AD.mEnd < 0 ? 'neg' : 'pos'}">${AD.mEnd < 0 ? '−' : '+'}${money(Math.abs(AD.mEnd))}${AD.m && AD.m.isCur ? ' projected' : ''}</span>` : ''}
    </div></section>`;
}
function advPatterns(AD){
  const pat = AD.pat;
  return `<section class="panel"><header><h2>Patterns, and what to cut</h2><span class="mut fs85">From every purchase and bill</span></header>
    ${pat.enough ? '' : `<p class="mut fs90">${pat.weeksIn < 2 ? 'The system is new: the patterns get sharper after 2–4 weeks of purchases.' : 'Log every purchase: the more there is, the sharper this gets.'}</p>`}
    ${pat.list.length ? `<ul class="todo">${pat.list.map(x => `<li class="${x.st}"><span>${esc(x.t)}</span></li>`).join('')}</ul>` : '<p class="mut">Nothing stands out yet.</p>'}
    ${pat.cuts.length ? `<h3>Worth cutting or trimming</h3><div class="ledger">${pat.cuts.map(c => `<div class="lrow"><span class="d"></span><span class="n"><b>${esc(c.name)}</b> <small>${esc(c.why)}${c.sooner ? ` · the card clear ${c.sooner} days sooner` : ''}</small></span><span class="a">${money(c.monthly)}/mo</span></div>`).join('')}</div><p class="mut fs85">A cut only helps if its money goes to the plan: spend less there or cancel the bill, then send the difference to ${esc(AD.sweepName)}.</p>` : ''}</section>`;
}
function advWeek(md, AD){
  return `<section class="panel"><header><h2>This week</h2><span class="chip ${md.cls}">${md.label}</span></header>
    <p>${esc(md.t)}</p>
    ${AD.hasBudgets ? (AD.learned && AD.learned.amount != null ? `<p class="mut fs88">The shop, cigarettes and drinks really cost about <b>${money(AD.learned.amount)}</b> a week (${Object.entries(AD.learned.by).map(([k, v]) => `${k.toLowerCase()} ${money(v)}`).join(', ')}), learned from ${AD.learned.weeks} weeks of purchases. It updates every week.</p>` : '') : `<div class="banner">Log the shop, cigarettes and drinks one by one, as you buy them (Today → Log a purchase, with the category Groceries, Cigarettes or Drinks). After 2 full weeks the system knows what they really cost each week. Until then nothing in the Joint account counts as free, and nothing is sent anywhere on Sunday.</div>`}
    <div class="kv"><span>${AD.hasBudgets ? 'Free money left' : 'In the Joint, for the shop, cigarettes and drinks'}</span><span>${money(AD.hasBudgets ? AD.left : jointLeft(weekStartOf(today())))}</span><span><b>Wants money this week</b></span><span><b>${money(AD.allowance)}</b></span>${AD.sweep >= 1 ? `<span>On Sunday, to ${esc(AD.sweepName)}</span><span>about ${money(AD.sweep)}</span>` : ''}</div>
    ${AD.hasBudgets && AD.fl.free <= 0 ? `<div class="banner">The shop, cigarettes and drinks need ${money(AD.fl.needJoint)} a week, but only ${money(AD.fl.jointDay)} stays in the Joint account after the transfers: ${money(-AD.fl.free)} short every week. Nothing goes to the emergency fund on Sunday: what’s left stays for next week’s shop. The gap has to close before anything else, or it ends up on the card.</div>` : ''}
    <p class="mut fs88">The shop, cigarettes and drinks come first: they’re already taken out before anything is called free. Sunday’s amount is only what is really left in the Joint account by then. If nothing is left, nothing goes, and that’s fine.</p>
    ${AD.sweep >= 1 && AD.sweepTo === 'card' ? `<p class="mut fs88">Log it in Money → Transfers (Joint → AIB card): the card balance, the €0 date and the report follow. About ${Math.max(1, Math.round(AD.sweep / Math.max(1, num(st().cardWeekly)) * 7))} days less of card debt.</p>` : AD.sweep >= 1 && AD.sweepTo === 'ef' ? '<p class="mut fs88">Log it in Money → Transfers (Joint → Emergency fund).</p>' : ''}
    ${AD.ready.length ? `<h3>Money that has to be ready</h3><div class="ledger">${AD.ready.map(r => `<div class="lrow"><span class="d">${fWD.format(r.d)} ${dshort(r.d)}</span><span class="n">${r.ok ? '✓' : '<b class="neg">✕</b>'} ${esc(r.name)} <small>${esc(r.where)}: ${money(r.before)} there before it</small></span><span class="a">${money(r.amt)}</span></div>`).join('')}</div>` : ''}
    <div class="actions"><button class="btn small" data-act="tab" data-to="budget">Will the money be there?</button></div></section>`;
}
function vAdvisor(){
  const AD = advisor();
  if (!AD) return `<div class="stack"><section class="panel"><header><h2>The advisor</h2></header>${emptyBox('Add the incomes, bills and transfers in Settings first.', 'goSetup', 'Open Settings')}</section>${wishPanel(null)}</div>`;
  const md = MODE[AD.mode], P = AD.P, cs = cardState(), adv = S.advice && pd(S.advice.date) && dayDiff(pd(S.advice.date), today()) <= 14 ? S.advice : null;
  const where = advWhere(AD, P);
  const week = advWeek(md, AD);
  const order = `<section class="panel"><header><h2>In this order</h2><span class="mut fs85">One step at a time; the next starts when the one before is done</span></header>
    <ol class="advorder">${AD.order.map((x, i) => `<li class="${x.ok ? 'done' : i === AD.nowIdx ? 'now' : ''}"><b>${x.ok ? '✓ ' : i === AD.nowIdx ? '→ ' : ''}${esc(x.t)}</b><small>${esc(x.sub || '')}</small></li>`).join('')}</ol>
    ${movesHTML(planMoves(P).slice(0, 3))}</section>`;
  const donts = `<section class="panel"><header><h2>What not to do</h2></header><ul class="donts">${AD.donts.map(d => `<li>✕ ${esc(d)}</li>`).join('')}</ul></section>`;
  const patterns = advPatterns(AD);
  const claude = adv ? `<section class="panel"><header><h2>Claude’s weekly review</h2><span class="mut fs85">${dlong(pd(adv.date))}</span></header>${adv.headline ? `<p><b>${esc(adv.headline)}</b></p>` : ''}${adv.focus ? `<p><b>Focus this week:</b> ${esc(adv.focus)}</p>` : ''}${(adv.points || []).length ? `<ul class="todo">${adv.points.map(x => `<li class="${esc(x.st || 'idle')}"><span>${esc(x.t || x)}</span></li>`).join('')}</ul>` : ''}</section>` : '';
  return `<div class="stack">${where}${claude}${week}${order}${donts}${patterns}${wishPanel(AD)}</div>`;
}
