/* ==== the plan's 6 stages, the emergency fund, the road to our first million ==== */
/* ---------- financial plan ---------- */
const PL = () => S.plan || {};
const fMYL = new Intl.DateTimeFormat('en-IE', {month:'short', year:'numeric'});
const PLAN_C = {debt:'var(--s4)', ef:'var(--s3)', inv:'var(--s1)', muted:'var(--muted)', rule:'var(--rule2)', ink:'var(--ink)'};
const PLAN_PAPER = {debt:'#eda100', ef:'#1baf7a', inv:'#2a78d6', muted:'#56655E', rule:'#E7ECE9', ink:'#16201B'};
const STAGES = [
  {k:'base',    t:'Stop new debt',            s:'No new debt'},
  {k:'starter', t:'Starter emergency fund',   s:'Starter fund'},
  {k:'debt',    t:'Debt to zero',             s:'Debt €0'},
  {k:'full',    t:'Full emergency fund',      s:'Full fund'},
  {k:'pension', t:'Pensions for both of us',  s:'Pensions'},
  {k:'invest',  t:'Invest for the long term', s:'Invest'}
];
/* ---------- the emergency fund, day by day: real balances, money in and out, and the interest it earns ---------- */
const efAer = () => { const p = PL(); return has(p.efAer) ? Math.max(0, num(p.efAer)) : 0; };   // the savings account's rate, AER %
function efDayRate(d){   // interest added for one day, after DIRT: AER is compounded daily, so one day is (1 + AER)^(1/365) − 1
  const aer = efAer() / 100; if (!(aer > 0)) return 0;
  return (Math.pow(1 + aer, 1 / 365) - 1) * (1 - factV('dirt', d) / 100);
}
const mvStamp = m => m.at && String(m.at).slice(0, 10) === m.date ? m.at : `${m.date}T12:00:00`;
const spendStamp = mvStamp;   // a purchase logged on its own day keeps its time; a late entry counts from midday of its day
function efSeries(){ return once('efSeries', () => {
  const p = PL(), w = num(p.efWeekly), until = iso(today());
  const ev = [];   // {at, day, kind: 'set' | 'add', v}
  if (has(p.efBalance) && pd(p.efOn)) ev.push({at: p.efAt || `${p.efOn}T23:59:59`, day: p.efOn, kind: 'set', v: num(p.efBalance), src: 'entered'});
  for (const c of sortedChecks()) if (has(c.ef)) ev.push({at: c.at || `${c.date}T23:59:59`, day: c.date, kind: 'set', v: num(c.ef), src: 'check'});
  for (const [wsI, wk] of Object.entries(S.weeks)){   // only money really sent counts: every transfer ticked, at its real amount
    if (!(wk.transfers || {}).ef) continue;
    const at = (wk.transfersAt || {}).ef || `${iso(cardPayday(pd(wsI)))}T12:00:00`, am = (wk.amounts || {}).ef;
    ev.push({at, day: at.slice(0, 10), kind: 'add', v: am && has(am.a) ? num(am.a) : am && has(am.p) ? num(am.p) : w, src: 'transfer'});
  }
  for (const m of S.moves){ if (m.to === 'ef') ev.push({at: mvStamp(m), day: m.date, kind: 'add', v: num(m.amount), src: 'move'}); if (m.from === 'ef') ev.push({at: mvStamp(m), day: m.date, kind: 'add', v: -num(m.amount), src: m.to === 'cash' ? 'cash' : 'out', m}); }   // to cash at home: still emergency money, not a use
  const rank = e => e.src === 'out' ? 0 : 1;   // at the same moment, money taken out comes before a refill
  ev.sort((a, b) => a.at.localeCompare(b.at) || rank(a) - rank(b));
  const sets = ev.filter(e => e.kind === 'set');
  if (!sets.length) return {amount: 0, known: false, date: null, added: 0, interest: 0, byDay: {}, outs: [], pending: 0};
  let bal = 0, last = null, added = 0, interest = 0, credit = 0; const byDay = {}, outs = [];
  const first = sets[0], live = ev.filter(e => e.at >= first.at && e.day <= until);
  let i = 0;
  for (let d = pd(first.day); iso(d) <= until; d = addDays(d, 1)){
    const di = iso(d);
    if (credit){ bal += credit; byDay[di] = credit; interest += credit; credit = 0; }   // yesterday's interest is paid in this morning, after tax
    while (i < live.length && live[i].day <= di){
      const e = live[i++];
      if (e.kind === 'set'){ bal = e.v; last = e; added = 0; interest = 0; }
      else { if (e.src === 'out') outs.push({...e, before: bal}); bal += e.v; added += e.v; }
    }
    credit = Math.max(0, bal) * efDayRate(di);
  }
  const r2 = x => Math.round(x * 100) / 100;
  return {amount: r2(bal), known: true, date: last.day, at: last.at, src: last.src, added: r2(added), interest: r2(interest), byDay, outs, pending: r2(credit)};
}); }
function efEstimate(){ const v = efSeries(), c = cashHomeAt(); return c > .005 ? {...v, amount: Math.round((v.amount + c) * 100) / 100, cash: c, known: true} : v; }   // the emergency fund counts the cash kept at home (rule 8)
function efOwed(){ const e = efSeries(), t = today(); return woR(Math.max(0, ...e.outs.filter(o => dayDiff(pd(o.day), t) <= 365).map(o => o.before - e.amount))); }   // what the emergency fund is still short of where it was before it was used (rule 8: refilling comes first)
function efInterestBetween(a, z){   // interest paid into the emergency fund after a, up to and including z
  const by = efSeries().byDay, ai = iso(a), zi = iso(z); let t = 0;
  for (const [d, v] of Object.entries(by)) if (d > ai && d <= zi) t += v;
  return Math.round(t * 100) / 100;
}
function efInterestAhead(days){ const e = efSeries(); return e.known ? Math.max(0, e.amount) * (Math.pow(1 + efDayRate(iso(today())), Math.max(0, days)) - 1) : 0; }
function essentialsMonthly(){
  const c = commitAt(monthStart(today()), {remove: ['card', 'extra'], noSaving: true});
  return c.g.bills + c.g.reserve + c.g.vaults + essSum(c.g) + c.g.debts;
}
const EF_MONTHS = [3, 6, 9, 12];
function efTargets(){
  const p = PL(), months = EF_MONTHS.includes(num(p.efMonths)) ? num(p.efMonths) : 12;
  const starter = num(p.efStarter) > 0 ? num(p.efStarter) : 1000, ess = essentialsMonthly();
  return {starter, months, ess, full: Math.max(starter, Math.ceil(ess * months / 50) * 50)};
}
function planEnds(){ // debts other than the card: when each ends, and what it frees each week
  const t = today(), out = [];
  for (const l of S.loans){ const ks = loanInst(l), last = ks[ks.length - 1]; if (last && last.d >= t){ const repay = ks.reduce((a, k) => a + k.amount, 0); out.push({d: last.d, name: `${l.lender ? l.lender + ' · ' : ''}${l.what || 'Loan'}`, w: instMonthly(num(l.instalment), l.every) * 12 / 52, onCard: false, kind: 'loan', left: ks.filter(k => !k.paid).reduce((a, k) => a + k.amount, 0), cost: num(l.financed) > 0 ? Math.max(0, repay - num(l.financed)) : null, from: l.paidFrom || 'bills'}); } }
  for (const p of S.klarna){ const ks = klarnaInst(p), last = ks[ks.length - 1]; if (last && last.d >= t){ const onCard = (p.paidFrom || 'card') === 'card'; out.push({d: last.d, name: `Klarna · ${p.what || 'purchase'}`, w: onCard ? 0 : instMonthly(num(p.total) / ks.length, p.every === '2w' ? '2w' : 'month') * 12 / 52, onCard, kind: 'klarna', left: ks.filter(k => !k.paid).reduce((a, k) => a + k.amount, 0), cost: 0, from: p.paidFrom || 'card'}); } }
  return out.sort((a, b) => a.d - b.d);
}
function planSim(extra){
  const t = today(), cw = num(st().cardWeekly), x = extra || 0, efW = num(PL().efWeekly), T = efTargets(), e0 = efEstimate();
  const cs = cardState(), owes = !!(cs && cs.bal > 0), pr = owes ? project(x) : null;
  const cardOff = owes ? (pr && pr.payoff) || null : t;
  const ends = planEnds(), lastEnd = ends.reduce((m, e) => e.d > m ? e.d : m, t);
  const debtFree = cardOff ? (cardOff > lastEnd ? cardOff : lastEnd) : null;
  let ef = e0.amount, inv = 0, starterAt = ef >= T.starter - .005 ? t : null, fullAt = ef >= T.full - .005 ? t : null;
  const marks = [3, 6, 9].filter(m => m < T.months && T.ess * m > T.starter).map(m => ({m, v: Math.ceil(T.ess * m / 50) * 50, d: ef >= Math.ceil(T.ess * m / 50) * 50 - .005 ? t : null}));
  const pts = [{d: t, ef, debt: cardBalAt(pr, t) + otherDebtAt(iso(t)), inv}], brEach = brCfg().agreed ? brShare(cw) : 0; let brazil = brEach ? brToKeep() : 0;
  for (let i = 1; i <= 260; i++){
    const d = addDays(t, 7 * i);
    ef += Math.max(0, ef) * (Math.pow(1 + efDayRate(iso(d)), 7) - 1);   // the savings account pays interest every day, after DIRT
    let add = efW;
    if (cardOff && d > cardOff) add += cw + x;           // the card money moves on once the card is clear
    for (const e of ends) if (d > e.d) add += e.w;          // and so does every payment that ends
    if (brazil > .005 && cardOff && d > cardOff && starterAt){ const b = Math.min(brEach, brazil); add -= b; brazil -= b; }   // the old debts in Brazil: in second place, only from what the card freed
    const toEf = Math.min(Math.max(0, T.full - ef), add); ef += toEf; inv += add - toEf;
    if (!starterAt && ef >= T.starter - .005) starterAt = d;
    if (!fullAt && ef >= T.full - .005) fullAt = d;
    for (const k of marks) if (!k.d && ef >= k.v - .005) k.d = d;
    if (i % 2 === 0) pts.push({d, ef, debt: cardBalAt(pr, d) + otherDebtAt(iso(d)), inv});
  }
  const investFrom = debtFree && fullAt ? (debtFree > fullAt ? debtFree : fullAt) : null;
  return {T, e0, pr, owes, cardOff, ends, debtFree, starterAt, fullAt, marks, investFrom, after: efW + cw + x + ends.reduce((a, e) => a + e.w, 0), pts, efW, cw};
}
function planState(){ return once('planState', () => {
  const sim = planSim(0), fl = flow(), dz = debts(), t = today(), p = PL(), sk = streak();
  const a4 = addDays(t, -27), inR = x => { const d = pd(x.date); return d && d >= a4 && d <= t; };
  const slips4 = S.spending.filter(x => isSlip(x) && inR(x)).length;
  const cardWants = S.spending.filter(x => x.paidFrom === 'card' && x.kind !== 'need' && inR(x)).length;
  const base = [
    {ok: fl.configured && (!(fl.needBills > 0) || fl.bufBills >= 0), t: 'The Bills Pocket covers every direct debit'},
    {ok: fl.configured && fl.free >= 0 && !(woPlan() && woState().needFrom), t: 'The weekly plan fits inside what comes in'},   // the way out's weeks ahead too: a step that leaves less than the shop needs doesn't fit
    {ok: cardWants === 0, t: 'No wants on the credit card in the last 4 weeks'},
    {ok: slips4 === 0, t: 'No hidden or impulse buys in the last 4 weeks'}];
  { const r = latestRec(); if (r) base.push({ok: r.ok || !!r.note, t: 'The last money check adds up, or the difference is explained'}); }
  const ef = sim.e0.amount, T = sim.T;
  const done = {base: base.every(x => x.ok), starter: ef >= T.starter - .005, debt: dz.total <= .005, full: ef >= T.full - .005, pension: !!(p.prsiOk && p.roryReliefOk), invest: false};
  const gates = [
    {ok: done.debt, t: 'All debts at €0: card, Klarna and loans'},
    {ok: done.full, t: `Full emergency fund: ${money(T.full)}`},
    {ok: !!(sk && sk.days >= 84), t: `12 weeks without a hidden or impulse buy${sk ? ` (now ${sk.days} day${sk.days === 1 ? '' : 's'})` : ''}`},
    {ok: !!p.investAgreed, t: 'Rory and Thiago both agree, recorded in History'}];
  let cur = ['base', 'starter', 'debt', 'full'].findIndex(k => !done[k]);
  if (cur < 0) cur = done.pension ? 5 : 4;
  const open = gates.every(g => g.ok);
  const when = {base: null, starter: sim.starterAt, debt: sim.debtFree, full: sim.fullAt, pension: null, invest: open ? t : sim.investFrom};
  return {sim, base, done, gates, open, cur, when, slips4, cardWants, fl, dz, T, ef, sk};
}); }
function stageWhy(k, P){
  const T = P.T;
  return {
    base: 'Bills covered, the week fits, nothing new on the card, nothing hidden.',
    starter: `A ${money(T.starter).replace('.00', '')} cushion, so a surprise doesn’t go on the card.`,
    debt: 'The card first, because it charges interest. Klarna and interest-free plans just run to their end.',
    full: `${T.months} months of essentials (${money(T.full).replace('.00', '')}) after the debts are gone${T.months >= 12 ? ': a full year of safety before we think about the future' : ''}. We never end a month in the red again.`,
    pension: 'Rory keeps his going and gets the tax relief. Thiago protects his State Pension record.',
    invest: 'Only money we won’t need for 10 years or more. Every gate has to be green first.'
  }[k];
}
function ladderHTML(P){
  return `<div class="ladder">${STAGES.map((x, i) => {
    const done = P.done[x.k], now = i === P.cur, w = P.when[x.k];
    const right = done ? '<span class="chip ok">✓ Done</span>'
      : x.k === 'base' ? `<span class="rw">${P.base.filter(b => b.ok).length} of ${P.base.length} checks</span>`
      : x.k === 'pension' ? '<span class="rw">Any time</span>'
      : x.k === 'invest' && P.open ? '<span class="chip ok">Open</span>'
      : w ? `<span class="rw">${now ? 'about ' : ''}${esc(fMYL.format(w))}</span>` : '<span class="rw mut">not on track yet</span>';
    return `<div class="rung ${done ? 'done' : now ? 'now' : 'later'}"><span class="rn">${done ? '✓' : i + 1}</span><div><b>${esc(x.t)}</b><p>${esc(stageWhy(x.k, P))}</p></div>${right}</div>`;
  }).join('')}</div>`;
}
function suggestEf(fl){ const f = Math.max(0, fl.free); if (f < 10) return f >= 5 ? 5 : 0; return Math.max(5, Math.min(25, Math.floor(f / 2 / 5) * 5)); }
function movesStarter(P, efW, out, T, sim, fl){
  if (!P.done.starter){
    if (efW > 0) out.push({st:'ok', t:`Keep sending <b class="amt">${money(efW)}</b> a week to the emergency fund. The starter fund (${money(T.starter)}) is ready ${sim.starterAt ? `around <b>${dlong(sim.starterAt)}</b>` : 'once the card is clear'}.`});
    else { const sg = suggestEf(fl); out.push({st:'warn', t: sg ? `Open an emergency fund and send <b class="amt">${money(sg)}</b> a week to it from the Joint account. At that pace the ${money(T.starter)} starter fund is ready in about ${Math.ceil(Math.max(0, T.starter - P.ef) / sg)} weeks. Enter it in Settings → Plan settings so the transfers include it.` : 'There’s no free money for an emergency fund yet. Fix the weekly plan first, then start with €5 a week. Small still counts.'}); }
  } else if (!P.done.debt && efW > 0 && P.sim.owes){
    const a = project(efW), b = project(0);
    out.push({st:'ok', act:'planEfToCard', btn:`Move ${money(efW)} a week to the card`, t:`The starter fund is ready. Now move the emergency fund’s <b class="amt">${money(efW)}</b> a week to the AIB card until it’s at €0${a && a.payoff && b && b.payoff ? `: the card is clear on <b>${dlong(a.payoff)}</b> instead of ${dlong(b.payoff)}, and about ${money(Math.max(0, b.interest - a.interest))} less interest` : ''}. The fund stays as it is for real emergencies.`});
  }
}
function movesDebt(P, cs, out, sim, cw, T){
  if (!P.done.debt){
    if (cs && cs.bal > 0) out.push({st:'idle', t:`Spare money goes to the AIB card first: it charges interest${num(st().cardApr) ? ` (${num(st().cardApr)}% APR)` : ''}. Klarna and interest-free plans just get paid on their dates. Paying them early saves nothing.`});
    const nx = sim.ends.find(e => !e.onCard && e.w > 0 && dayDiff(today(), e.d) <= 62);
    if (nx) out.push({st:'ok', t:`${esc(nx.name)} has its last payment on ${dlong(nx.d)}. From then, send its <b class="amt">${money(nx.w)}</b> a week to ${P.done.starter && cs && cs.bal > 0 ? 'the AIB card' : 'the emergency fund'}${nx.from === 'bills' ? ', and lower the Bills Pocket transfer by the same amount' : ''}. Don’t let it disappear into spending.`});
  } else if (!P.done.full){
    if (cw > 0) out.push({st:'ok', act:'planCardToEf', btn:`Send the ${money(cw)} to the emergency fund`, t:`Nothing is owed. Keep the <b class="amt">${money(cw)}</b> a week that paid the card, and send it to the emergency fund until it reaches ${money(T.full)}${sim.fullAt ? `, around <b>${dlong(sim.fullAt)}</b>` : ''}.`});
    else out.push({st:'ok', t:`Nothing is owed. Grow the emergency fund to ${money(T.full)}${sim.fullAt ? `, around <b>${dlong(sim.fullAt)}</b>` : ''}.`});
  } else if (!P.open) out.push({st:'idle', t:`Debts are gone and the fund is full. Investing opens when the last gates are green: ${P.gates.filter(g => !g.ok).map(g => g.t.toLowerCase()).join('; ')}.`});
  else out.push({st:'ok', t:`Every gate is green. About <b class="amt">${money(sim.after)}</b> a week is free for the long term. Read the investing section together before the first euro goes in.`});
}
function planMoves(P){
  const out = [], fl = P.fl, p = PL(), sim = P.sim, efW = sim.efW, T = P.T, cw = sim.cw, cs = cardState();
  { const R = pocketReview(), T = pocketTop(); if (T && !(woNow() && T.days.length)) out.push({st:'bad', t: esc(pocketTopLine(T))}); if (R && R.raise > 0 && !(fl.bufBills < 0)) out.push({st:'bad', t:`The bills cost <b class="amt">${money(R.need)}</b> a week on average now, more than the ${money(R.tB)} sent: decide together, drop a bill or send ${money(R.safe)}.`}); else if (R && R.safe && R.offer) out.push({st:'warn', t:`Bills Pocket review: ${money(R.safe)} a week pays every bill on time, freeing <b class="amt">${money(R.freed)}</b> a week${R.known && R.gap > 0 ? ` (${money(R.toGap)} for the shop gap first)` : ''}${R.rest > 0 ? `; ${money(R.rest)} would go to ${PR_GOAL[R.goal]}` : ''}. Decide together in Plan → Budget.`}); }
  if (fl.configured && fl.needBills > 0 && fl.bufBills < 0) out.push({st:'bad', t:`Raise the Bills Pocket transfer by <b class="amt">${money(Math.ceil(-fl.bufBills))}</b> a week in Settings. Direct debits come before everything else.`});
  if (fl.configured && fl.free < 0){
    const spare = fl.bufBills - Math.max(5, fl.needBills * .05);
    out.push({st:'bad', t: st().holdBills && fl.bufBills > 0
      ? `The weekly plan uses <b class="amt">${money(-fl.free)}</b> a week more than stays in the Joint account. The Bills Pocket gets <b class="amt">${money(fl.bufBills)}</b> a week more than the bills in the system need, kept as a reserve for the bills not added yet, so it stays as it is until the list is complete. Until then the shop, cigarettes and drinks have to fit in what’s left, and when the free money is gone, we wait (rule 6).`
      : spare >= -fl.free
      ? `The weekly plan uses <b class="amt">${money(-fl.free)}</b> a week more than stays in the Joint account, but the Bills Pocket gets <b class="amt">${money(fl.bufBills)}</b> a week more than its bills need. Plan → Budget → Bills Pocket review shows if less is enough (tested day by day) and where the money it frees goes; decide it together.`
      : `The weekly plan uses <b class="amt">${money(-fl.free)}</b> a week more than comes in. Spend less on the shop, cigarettes and drinks, or drop a bill first. Plan → Budget “What if?” shows the effect.`});
  }
  { const r = latestRec(); if (r && !r.ok && !r.note) out.push({st:'bad', t:`${esc(recHeadline(r))} Log it or explain it in Week before the report goes to Rory.`}); }
  if (P.cardWants) out.push({st:'bad', t:`${P.cardWants} want${P.cardWants > 1 ? 's' : ''} went on the credit card in the last 4 weeks. Rule 3: wants never go on the card while it owes anything.`});
  if (P.slips4) out.push({st:'warn', t:`${P.slips4} slip${P.slips4 > 1 ? 's' : ''} in the last 4 weeks. Every purchase goes through “Check a purchase” on Today, and Rory hears first.`});
  movesStarter(P, efW, out, T, sim, fl);
  movesDebt(P, cs, out, sim, cw, T);
  if (!p.prsiOk) out.push({st:'idle', tog:'prsiOk', btn:'Done: Thiago checked', t:'Thiago: check your PRSI record on MyWelfare.ie. Each week on Illness Benefit should show a credited contribution, which counts towards the State Pension. About 15 minutes.'});
  if (!p.roryReliefOk) out.push({st:'idle', tog:'roryReliefOk', btn:'Done: Rory checked', t:'Rory: check you get tax relief on your pension. If you pay it from your own account and not through payroll, the relief isn’t automatic: claim it in Revenue myAccount. Also look on your payslip for auto-enrolment (My Future Fund).'});
  return out;
}
function movesHTML(list, opts = {}){
  return `<ol class="moves">${list.map(m => `<li class="${m.st}"><span>${m.t}</span>${!opts.pdf && S.canWrite && (m.act || m.tog) ? ` <button class="btn small" ${m.act ? `data-act="${m.act}"` : `data-act="planTog" data-k="${m.tog}"`}>${esc(m.btn)}</button>` : ''}</li>`).join('')}</ol>`;
}
function planMilestones(P){
  const sim = P.sim, T = P.T, ms = [];
  if (!P.done.starter && sim.starterAt) ms.push({d: sim.starterAt, t: `Starter emergency fund ready (${money(T.starter)})`});
  for (const e of sim.ends) ms.push({d: e.d, t: `${e.name}: last payment`, sub: e.w > 0 ? `frees ${money(e.w)} a week` : 'paid through the card'});
  if (sim.owes && sim.cardOff) ms.push({d: sim.cardOff, t: 'AIB card at €0', sub: sim.cw > 0 ? `frees ${money(sim.cw)} a week` : ''});
  if (!P.done.debt && sim.debtFree) ms.push({d: sim.debtFree, t: 'Debt-free: nothing owed anywhere', big: true});
  for (const k of sim.marks) if (k.d && P.ef < k.v - .005) ms.push({d: k.d, t: `Emergency fund: ${k.m} months of essentials (${money(k.v)})`});
  if (!P.done.full && sim.fullAt) ms.push({d: sim.fullAt, t: `Full emergency fund: ${T.months} months (${money(T.full)})`, big: true});
  if (sim.investFrom && !P.open) ms.push({d: sim.investFrom, t: 'Earliest date investing could open', sub: `about ${money(sim.after)} a week free for the long term`});
  if (brHas()){ const R = brRoad(); if (R.first) ms.push({d: R.first, t: 'Old debts in Brazil: the first one', sub: 'in second place, only if home is right', beside: true}); if (R.last && R.last > R.first) ms.push({d: R.last, t: 'Old debts in Brazil: the small ones paid', beside: true}); }
  return ms.sort((a, b) => a.d - b.d);
}
function planSVG(sim, C){
  const pts0 = sim.pts; if (pts0.length < 2) return '';
  const last = [sim.debtFree, sim.fullAt, sim.starterAt].filter(Boolean).sort((a, b) => b - a)[0] || addDays(today(), 182);
  const hz = addDays(last, 56), pts = pts0.filter(p => p.d <= hz);
  if (pts.length < 2) return '';
  const W = chartW(680, C.pdf), H = 220, L = W < 600 ? 52 : 62, R = 14, T = 14, B = 30, t0 = pts[0].d, span = Math.max(1, dayDiff(t0, pts[pts.length - 1].d));
  const max = Math.max(1, ...pts.map(p => Math.max(p.debt, p.ef)));
  const nice = niceUp(max);
  const x = d => L + (W - L - R) * dayDiff(t0, d) / span, y = v => T + (H - T - B) * (1 - v / nice);
  const path = k => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.d).toFixed(1)},${y(p[k]).toFixed(1)}`).join('');
  const mark = (d, v, c) => d && d <= hz ? `<circle cx="${x(d).toFixed(1)}" cy="${y(v).toFixed(1)}" r="5" fill="${c}"/>` : '';
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Debt going down and the emergency fund growing">
    ${yGrid([0, nice / 2, nice], y, L, W, R, {C, dx: 8})}
    <path d="${path('debt')}" fill="none" stroke="${C.debt}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="${path('ef')}" fill="none" stroke="${C.ef}" stroke-width="2.6" stroke-linejoin="round"/>
    ${mark(sim.debtFree, 0, C.debt)}${mark(sim.fullAt, sim.T.full, C.ef)}${mark(sim.starterAt, sim.T.starter, C.ef)}
    ${monoText(L, H - 8, esc(dshort(t0)), C.muted)}${monoText(W - R, H - 8, esc(fMYL.format(pts[pts.length - 1].d)), C.muted, {anchor: 'end'})}
  </svg>`;
}
const planKey = C => `<div class="clegend fit150"><span><i class="sw" style="--c:${C.debt}"></i>Everything owed</span><span><i class="sw" style="--c:${C.ef}"></i>Emergency fund</span></div>`;
function efBars(P){
  const bar = (v, max, c) => `<div class="track"><div class="fill" style="width:${(Math.max(0, Math.min(1, max > 0 ? v / max : 0)) * 100).toFixed(1)}%;background:${c}"></div></div>`;
  return `<div class="efbars"><div><div class="efrow"><span>Starter fund</span><b class="mono">${money(Math.min(P.ef, P.T.starter))} of ${money(P.T.starter)}</b></div>${bar(P.ef, P.T.starter, 'var(--s3)')}</div>
    <div><div class="efrow"><span>Full fund · ${P.T.months} months of essentials</span><b class="mono">${money(Math.min(P.ef, P.T.full))} of ${money(P.T.full)}</b></div>${bar(P.ef, P.T.full, 'var(--s3)')}${P.sim.marks.length ? `<p class="mut fs85 mt4">On the way: ${P.sim.marks.map(k => `${P.ef >= k.v - .005 ? '✓ ' : ''}${k.m} months ${money(k.v).replace('.00', '')}`).join(' · ')} · ${P.T.months} months ${money(P.T.full).replace('.00', '')}</p>` : ''}</div></div>`;
}
function planNextLine(P){
  const sim = P.sim, k = STAGES[P.cur].k;
  if (k === 'base') return `To finish stage 1: ${P.base.filter(b => !b.ok).map(b => b.t.toLowerCase()).join('; ')}.`;
  if (k === 'starter') return `Emergency fund ${money(P.ef)} of ${money(P.T.starter)}${sim.starterAt ? ` · ready around ${dlong(sim.starterAt)}` : ' · no weekly amount set yet'}.`;
  if (k === 'debt') return `All debts ${money(P.dz.total)}${sim.debtFree ? ` · debt-free around ${dlong(sim.debtFree)}` : ' · the payments don’t clear it yet'}. Emergency fund ${money(P.ef)}.`;
  if (k === 'full') return `Emergency fund ${money(P.ef)} of ${money(P.T.full)}${sim.fullAt ? ` · full around ${dlong(sim.fullAt)}` : ''}.`;
  if (k === 'pension') return 'Debts gone and the fund is full. Next: the pension checks for both of us.';
  return P.open ? 'Every gate is green. Investing can start.' : `Investing opens when: ${P.gates.filter(g => !g.ok).map(g => g.t.toLowerCase()).join('; ')}.`;
}
function vPlan(){
  const s = st(), fl = flow();
  if (!fl.configured) return `<div class="stack"><section class="panel"><header><h2>Our plan</h2></header>${emptyBox('Add both incomes in Settings, then bills, debts and the card balance. The plan is worked out from them.', 'goSetup', 'Open Settings')}</section></div>`;
  const P = planState(), p = PL(), cs = cardState(), AD = advisor();   // the stages, Claude's review, the moves and the patterns: the advisor's screen is part of the plan since 21 Dec 2026
  return `<div class="stack">${planHeadPanel(P)}${advClaude()}${planMovesPanel(P)}${planMilestonesPanel(P)}${woPlan() ? '' : planDebtPanel(P, fl, cs, s)}${planEfPanel(P, p)}${planPotsPanel(P, p, cs)}${AD ? advPatterns(AD) : ''}${wishPanel(AD)}${planLaterPanel(P, p, s)}</div>`;
}
function planHeadPanel(P){   // the stage we're at, and the ladder of the 6 stages
  return `<section class="panel"><header><h2>Our plan</h2><span class="mut fs85">Worked out again every time something changes</span></header>
    <div class="bighead"><b>Stage ${P.cur + 1} of 6</b><span><b>${esc(STAGES[P.cur].t)}</b></span></div>
    <p class="advice"><span class="label">Where we are</span><span class="fw6">${esc(planNextLine(P))}</span></p>
    ${ladderHTML(P)}
    <p class="mut fs85">Stages 1 to 4 go in order. The pension checks can be done any time. Investing only opens when every gate is green. Dates assume that each payment that ends moves on to the next goal, as the moves below say.</p></section>`;
}
function planMovesPanel(P){   // where each spare euro goes now
  return `<section class="panel"><header><h2>Our moves now</h2><span class="mut fs85">Where each spare euro goes</span></header>${movesHTML(planMoves(P))}
    ${!P.done.base ? `<h3>Stage 1 checks</h3><div class="gates">${P.base.map(g => `<div class="gate">${g.ok ? '<span class="chip ok">✓</span>' : '<span class="chip bad">✕</span>'}<span>${esc(g.t)}</span></div>`).join('')}</div>` : ''}</section>`;
}
function planDebtPanel(P, fl, cs, s){   // debts, in the order to clear them, and what paying a bit more each week does
  const sim = P.sim, cw = num(s.cardWeekly), rows = [];
  if (cs && cs.bal > 0) rows.push({n: 'AIB credit card', left: cs.bal, rate: num(s.cardApr) ? `${num(s.cardApr)}% APR` : 'charges interest', end: sim.cardOff, how: 'Pay this first', o: 0});
  for (const e of sim.ends) if (e.left > 0) rows.push({n: e.name, left: e.left, rate: e.cost == null ? 'cost unknown: add the amount financed' : e.cost > 1 ? `costs ${money(e.cost)} in interest` : 'interest-free', end: e.d, how: e.cost > 1 ? 'Next, after the card' : e.onCard ? 'Charged to the card on its dates' : 'Pay on its dates only', o: e.cost == null || e.cost > 1 ? 1 : 2});
  rows.sort((a, b) => a.o - b.o || b.left - a.left);
  const pr0 = sim.owes ? project(0) : null;
  const opts = [10, 20, 30, 50].map(xx => ({xx, pr: sim.owes ? project(xx) : null}));
  const extraTable = woPlan() ? '<p class="mut fs85">The way out sets the card payment week by week (Plan → Way out), so the dates here follow its steps.</p>' : sim.owes && pr0 ? `<h3>Pay a bit more each week</h3><div class="tablewrap"><table><thead><tr><th>Extra a week</th><th>Card at €0</th><th class="r">Interest</th><th class="r">Sooner by</th><th class="r">Free money left</th><th></th></tr></thead><tbody>
      <tr><td>As now (${money(cw)})</td><td>${pr0.payoff ? dlong(pr0.payoff) : 'not at this rate'}</td><td class="r num">${money(pr0.interest)}</td><td class="r num">—</td><td class="r num">${money(fl.free)}</td><td></td></tr>
      ${opts.map(({xx, pr}) => { const fits = fl.free - xx >= 0, tight = fl.free - xx < 20; return `<tr><td>+${money(xx)}</td><td>${pr && pr.payoff ? dlong(pr.payoff) : '—'}</td><td class="r num">${pr ? money(pr.interest) : '—'}</td><td class="r num">${pr && pr.payoff && pr0.payoff ? `${dayDiff(pr.payoff, pr0.payoff)} days` : '—'}</td><td class="r num ${fits ? '' : 'neg'}">${money(fl.free - xx)}</td><td>${!fits ? '<span class="chip bad">Doesn’t fit</span>' : S.canWrite ? `<button class="btn small" data-act="planExtra" data-x="${xx}">Use this</button>${tight ? ' <span class="chip warn">Tight</span>' : ''}` : ''}</td></tr>`; }).join('')}
    </tbody></table></div><p class="mut fs85">“Use this” raises the weekly transfer to AIB savings in Settings and records it in History. Leave room to breathe: a plan that’s too tight is when impulse buying comes back.</p>` : '';
  return `<section class="panel"><header><h2>Debt to zero</h2><span class="mono">${money(P.dz.total)}${sim.debtFree && P.dz.total > 0 ? ` · free of it around ${esc(dlong(sim.debtFree))}` : ''}</span></header>
    ${rows.length ? `<p>The order: <b>whatever charges interest goes first</b>, the highest rate first. That’s the cheapest way out. Interest-free plans run to their end on their own.</p>
    <div class="ledger">${rows.map((r, i) => noteRow(`<b>${i + 1}. ${esc(r.n)}</b>`, money(r.left), `${esc(r.rate)} · ${esc(r.how)}${r.end ? ` · ends ${dlong(r.end)}` : ' · not paid off at the current rate'}`)).join('')}</div>${extraTable}`
    : '<p class="pos"><b>Nothing owed.</b> Keep it that way: no Klarna, no finance, and the card paid in full every month.</p>'}</section>`;
}
function planEfPanel(P, p){   // the emergency fund: how far it goes if one income stops, where it lives, rule 8
  const sim = P.sim, T = P.T, incT = incWeekly('thiago') * 52 / 12, incR = incWeekly('rory') * 52 / 12;
  const stress = (who, left) => { const gap = T.ess - left; return `<div class="person ${who === 'Rory' ? 'c-personal' : 'c-pocket'}"><span class="label">If ${who}’s income stopped</span>${gap <= 0 ? `<p>The other income still covers the essentials (${money(T.ess)} a month).</p>` : `<p><b class="mono">${money(gap)}</b> a month short.</p><p class="mut fs90">The fund now covers ${P.ef > 0 ? `<b>${(P.ef / gap).toFixed(1)} months</b>` : '<b>nothing</b>'}. The full fund would cover ${(T.full / gap).toFixed(1)} months.</p>`}</div>`; };
  return `<section class="panel"><header><h2>Emergency fund</h2><span class="mut fs85">${sim.e0.known ? `About ${money(P.ef)} now` : 'Not started yet'}${sim.efW > 0 ? ` · ${money(sim.efW)} a week` : ''}</span></header>
    ${efBars(P)}${sim.e0.known && (sim.e0.added > 0 || sim.e0.interest > 0 || efAer() > 0) ? `<p class="mut fs85">${capital([sim.e0.added > 0 ? `${money(sim.e0.added)} of it is transfers since ${dshort(pd(sim.e0.date))}` : '', sim.e0.interest > 0 ? `${money(sim.e0.interest)} interest after DIRT` : '', efAer() > 0 ? `earns ${efAer()}% AER` : ''].filter(Boolean).join(' · '))}</p>` : ''}
    <p class="mut fs90">Essentials are <b>${money(T.ess)}</b> a month: bills, Vaults, the shop and cigarettes, and loans or Klarna paid from the Joint account. The card payment isn’t counted, because it stops once the card is clear.</p>
    <h3>Two of us, two incomes</h3><div class="people">${stress('Rory', incT)}${stress('Thiago', incR)}</div>
    <p class="mut fs85">Before any social welfare payment either of you might get. This is why the fund matters: it turns “we end the month in the red” into “we use the fund and refill it”.</p>
    <h3>Where it lives</h3>
    <p>${p.efWhere ? `<b>${esc(p.efWhere)}</b>. ` : ''}A separate savings account or Vault, away from the card and the Joint account, that can be reached within a day. It stays as cash, because an emergency fund must never be worth less when it’s needed.</p>
    <h3>${p.ruleEf ? 'Rule 8' : 'Proposed rule 8'}</h3>
    <div class="rule8"><p><b>The emergency fund is only for real emergencies:</b> lost income, urgent health costs, an urgent repair or urgent travel to family. Never wants, never sales, never planned bills (those have Vaults). If it’s used, refilling it comes before anything else.</p>
      ${p.ruleEf ? `<span class="chip ok">✓ Agreed ${dlong(pd(p.ruleEf))}</span>` : `<p class="mut fs88">Only Thiago and Rory together can add a rule.</p>${S.canWrite ? '<div class="actions"><button class="btn" data-act="planRule">We both agreed: add rule 8</button></div>' : ''}`}</div></section>`;
}
function planMilestonesPanel(P){   // the milestones ahead, at the current transfers
  const ms = planMilestones(P);
  return `<section class="panel"><header><h2>Milestones</h2><span class="mut fs85">At the current transfers</span></header>
    <div class="chartwrap">${planSVG(P.sim, PLAN_C)}</div>${planKey(PLAN_C)}
    ${ms.length ? `<div class="ledger">${ms.map(m => `<div class="lrow"><span class="d">${dlong(m.d)}</span><span class="n">${m.big ? `<b>${esc(m.t)}</b>` : esc(m.t)}${m.sub ? ` <small>${esc(m.sub)}</small>` : ''}</span></div>`).join('')}</div>` : '<p class="mut">No milestones ahead: debts and the fund are done.</p>'}</section>`;
}
function planPotsPanel(P, p, cs){   // where each euro lives, and the rule for each pocket
  const pots = [
    ['Bills Pocket', 'bills', 'Direct debits only', 'Never touched by hand', 'Active'],
    ['Vaults', 'bills', 'Bills that come every few months', 'Only for the bill it’s saved for', vaultBills().length ? 'Active' : 'None yet'],
    ['AIB savings → AIB card', 'pocket', 'Paying the card', 'Only to the card', cs && cs.bal > 0 ? 'Active' : 'Card clear'],
    ['Emergency fund', 'pocket', 'Real emergencies only', p.ruleEf ? 'Rule 8' : 'Rule 8 (proposed)', P.sim.efW > 0 || P.ef > 0 ? 'Active' : 'To open'],
    ['Joint account', 'joint', 'The shop, cigarettes, then free money', 'When it’s gone, we wait', 'Active'],
    ['Pensions', 'personal', 'Retirement; Thiago’s is State Pension credits for now', 'Locked until retirement age', 'Rory’s active'],
    ['Investing', 'personal', 'Money for 10+ years', 'Opens only at stage 6', P.open ? 'Open' : 'Locked']
  ];
  return `<section class="panel"><header><h2>Where each euro lives</h2></header><div class="ledger">
    ${pots.map(([n, c, w, r, s2]) => `<div class="lrow"><span class="d"></span><span class="n"><span class="acc c-${c}">${esc(n)}</span><small>${esc(w)}.<br>${esc(r)}.</small></span><span class="a">${esc(s2)}</span></div>`).join('')}</div></section>`;
}
function planPensionsHTML(p){   // Later: pensions for both of us
  return `<details><summary>Pensions for both of us</summary><p class="mut fs85">Facts checked ${dlong(new Date(2026, 9, 17))}.</p><div class="people">
    <div class="person c-personal"><span class="label">Rory</span><p>Has a private pension${num(p.pensionRory) ? ` (${money(p.pensionRory)} a month)` : ''}, paid ${p.roryPay === 'payroll' ? 'through payroll' : p.roryPay === 'own' ? 'from his own account' : 'from what he keeps each week'}.</p>
      <ul><li>Pension payments get income tax relief at your highest rate, up to an age limit (15% of earnings under 30, 20% at 30–39, 25% at 40–49).</li>
        <li>Paid through payroll, the relief is automatic. Paid from your own account, it isn’t: claim it in Revenue myAccount (Tax credits and reliefs → Your job → PRSA).</li>
        <li>Auto-enrolment (My Future Fund) started on 1 January 2026 for employees aged 23–60 earning over €20,000 who don’t pay into a pension through payroll. In years 1–3 the employer adds 1.5% of pay and the State 0.5%. Check your payslip.</li></ul>
      ${p.roryReliefOk ? '<span class="chip ok">✓ Checked</span>' : S.canWrite ? '<button class="btn small" data-act="planTog" data-k="roryReliefOk">Done: Rory checked</button>' : ''}</div>
    <div class="person c-pocket"><span class="label">Thiago</span><p>No private pension yet.</p>
      ${incType('thiago') === 'welfare' ? `<ul><li>Each week on Illness Benefit gives a credited PRSI contribution, which counts towards the State Pension (Contributory). Check the record on MyWelfare.ie.</li>
        <li>Pension tax relief is based on earnings from work. Illness Benefit isn’t earnings, so money put into a PRSA now would probably get no tax relief, and it’s locked until retirement. Confirm with Citizens Information (0818 07 4000) before paying in.</li>
        <li>For now, Thiago’s long-term saving fits better in stage 6, where it stays reachable. Back at work, auto-enrolment or a PRSA adds employer money or tax relief.</li></ul>` : `<ul><li>Back at work: if the job has no pension through payroll, auto-enrolment (MyFutureFund) starts on its own: ${esc(fact('autoEnrol').note)}</li>
        <li>A PRSA or the employer’s pension gets income tax relief at the highest rate paid, within the age limits.</li>
        <li>Check the PRSI record on MyWelfare.ie: the weeks on Illness Benefit count as credits towards the State Pension.</li></ul>`}
      ${p.prsiOk ? '<span class="chip ok">✓ Checked</span>' : S.canWrite ? '<button class="btn small" data-act="planTog" data-k="prsiOk">Done: Thiago checked</button>' : ''}</div></div></details>`;
}
function planInvestHTML(P, p, s){   // Later: investing, its gates, and Irish tax in short
  return `<details><summary>Investing ${P.open ? '<span class="chip ok">Open</span>' : '<span class="chip idle">Locked</span>'}</summary>
    <h3>The gates</h3><div class="gates">${P.gates.map(g => `<div class="gate">${g.ok ? '<span class="chip ok">✓</span>' : '<span class="chip idle">○</span>'}<span>${esc(g.t)}</span></div>`).join('')}</div>
    ${!p.investAgreed && S.canWrite && P.gates.slice(0, 3).every(g => g.ok) ? '<div class="actions"><button class="btn" data-act="planInvest">We both agree to start investing</button></div>' : ''}
    <p class="mut fs90">Why the gates: investing while the card charges interest (${num(s.cardApr) ? `${num(s.cardApr)}% APR` : 'double-digit'}) loses money on average, and money that might be needed next year can be down 30% at the worst moment. A trading app is also one more place for impulses.</p>
    <h3>The plain approach</h3>
    <div class="facts">
      <p class="fact">What has worked for most ordinary savers: the <b>same amount every month</b> into a <b>broad, low-cost index fund</b> (many companies, often hundreds or thousands), held for 10 years or more, without selling when it falls.</p>
      <p class="fact">“Following the trends” (hot shares, whatever is in the news, crypto, day trading) is where most beginners lose money. Nobody, including us here, can tell you what will go up next.</p>
      <p class="fact"><b>Dollars:</b> a fund of US companies already moves with the dollar, even when bought in euros. Holding dollar cash on its own doesn’t grow. DEGIRO converts currency automatically for 0.25% a trade.</p>
      <p class="fact"><b>US funds like VOO or SPY</b> usually can’t be bought by investors in the EU (they lack the required key information document). The usual alternative is the UCITS version, often domiciled in Ireland.</p>
    </div>
    <h3>Irish tax, in short</h3>
    <div class="facts">
      <p class="fact"><b>ETFs and funds:</b> exit tax of 38% on gains, falling to 35% from 1 January 2027. Every 8 years tax is due on the gain even if nothing is sold (deemed disposal). No yearly tax-free amount.</p>
      <p class="fact"><b>Single shares</b> (e.g. a US company): 33% capital gains tax, with the first €1,270 of gains each year tax-free per person. Dividends are taxed as income; the US keeps 15% at source when a W-8BEN form is filed.</p>
      <p class="fact"><b>DEGIRO</b> doesn’t give an Irish tax statement. You work out the tax and file it with Revenue yourselves.</p>
      <p class="fact"><b>Coming in 2027:</b> Budget 2027 announced a Personal Investment Account, expected from 1 July 2027 (still to be passed into law): up to €12,000 a year, the first €50,000 tax-free, 1% a year on value above that, no deemed disposal, and the provider deals with Revenue. Stage 6 is unlikely before then, so compare it with DEGIRO when it opens.</p>
      <p class="fact"><b>Thiago:</b> people not domiciled in Ireland can be taxed differently on foreign gains. Ask a tax adviser before investing in Thiago’s name.</p>
    </div>
    <p class="mut fs85">General information, not financial advice. Claude isn’t a financial adviser. For a personal recommendation, see a qualified adviser; MABS (mabs.ie) gives free money advice.</p>
    <p class="srcs">Sources: <a href="https://www.mabs.ie/en/blog/starting-an-emergency-fund-a-simple-guide/" target="_blank" rel="noopener">MABS: emergency fund</a> · <a href="https://www.citizensinformation.ie/en/money-and-tax/personal-finance/pensions/tax-relief-on-pensions/" target="_blank" rel="noopener">Citizens Information: pension tax relief</a> · <a href="https://revenue.ie/en/jobs-and-pensions/pension/relief/how-to-claim.aspx" target="_blank" rel="noopener">Revenue: claiming pension relief</a> · <a href="https://www.raisin.com/en-ie/pensions/auto-enrolment-pensions/" target="_blank" rel="noopener">Auto-enrolment</a> · <a href="https://www.gov.ie/en/publication/fde95f-operational-guidelines-illness-benefit/" target="_blank" rel="noopener">gov.ie: Illness Benefit</a> · <a href="https://www.thejournal.ie/deemed-disposal-rate-tax-reduction-simon-harris-investment-funds-7184315-Oct2026/" target="_blank" rel="noopener">Exit tax to 35%</a> · <a href="https://www.irishexaminer.com/business/economy/arid-41920423.html" target="_blank" rel="noopener">Personal Investment Account</a> · <a href="https://etf.ie/blog/degiro-ireland-review/" target="_blank" rel="noopener">DEGIRO in Ireland</a> · <a href="https://www.justetf.com/en/news/etf/us-domiciled-etfs.html" target="_blank" rel="noopener">US-domiciled ETFs</a> · <a href="https://www.taxesforexpats.com/country-guides/ireland/capital-gains-tax-ireland.html" target="_blank" rel="noopener">CGT in Ireland</a></p></details>`;
}
function planLaterPanel(P, p, s){   // stages 5 and 6: pensions, then investing and the €1M road
  return `<section class="panel"><header><h2>Later</h2><span class="mut fs85">Pensions, investing and the €1M road</span></header>
    ${planPensionsHTML(p)}${planInvestHTML(P, p, s)}<details><summary>The €1M road</summary><div class="nest">${vMillion()}</div></details></section>`;
}
function planSettingsPanel(){
  const p = PL(), fl = flow();
  const v = S.f.plan || planFormFrom(p), ro = !S.canWrite;
  const inp = (k, l, h, ph) => `<div class="fld"><label for="f_plan_${k}">${l}${h ? ` <small>${h}</small>` : ''}</label><input id="f_plan_${k}" data-f="plan.${k}" inputmode="decimal" value="${esc(v[k] ?? '')}" placeholder="${esc(ph || '')}"${ro ? ' disabled' : ''}></div>`;
  const setPanel = `<section class="panel"><header><h2>Plan settings</h2><span class="mut fs85">The emergency fund, pensions, work</span></header><p class="mut fs85">Changes are recorded in History.</p>
    <div class="form">${inp('efWeekly', 'Weekly transfer to the emergency fund (€)', 'From the Joint account', String(suggestEf(fl) || ''))}${inp('efBalance', 'Emergency fund balance now (€)', p.efOn ? `last entered ${dshort(pd(p.efOn))}` : 'Also updated by the money check', '0')}${inp('efStarter', 'Starter fund target (€)', 'MABS suggests €500 to €1,000', '1000')}
      <div class="fld"><label for="f_plan_efMonths">Full fund covers</label><select id="f_plan_efMonths" data-f="plan.efMonths"${ro ? ' disabled' : ''}>${EF_MONTHS.map(m => `<option value="${m}"${String(v.efMonths || 12) === String(m) ? ' selected' : ''}>${m} months of essentials${m === 12 ? ' (our goal)' : ''}</option>`).join('')}</select></div>
      <div class="fld"><label for="f_plan_efWhere">Emergency fund is kept in</label><input id="f_plan_efWhere" data-f="plan.efWhere" value="${esc(v.efWhere ?? '')}" placeholder="Revolut Joint · Our Savings"${ro ? ' disabled' : ''}></div>
      ${inp('efAer', 'Interest the savings account pays (AER %)', `Revolut shows it on the account (${fact('revolutSavingsAer').v}% now). DIRT ${factV('dirt')}% comes off. Empty: no interest`, String(fact('revolutSavingsAer').v))}
      ${inp('pensionRory', 'Rory’s pension per month (€)', 'Optional', '')}
      ${inp('futureIncomeThiago', 'Thiago’s weekly pay when back at work (€)', 'Optional, after tax. For the €1M road', '')}
      ${inp('workInvestShare', 'Share of that extra pay to invest (%)', 'Default 50', '50')}
      <div class="fld"><label for="f_plan_roryPay">Rory’s pension is paid</label><select id="f_plan_roryPay" data-f="plan.roryPay"${ro ? ' disabled' : ''}>${[['', 'Not set'], ['own', 'From his own account'], ['payroll', 'Through payroll']].map(([k, l]) => `<option value="${k}"${(v.roryPay || '') === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div></div>
    ${errLine(S.tab === 'settings')}
    ${ro ? '' : `<div class="actions"><button class="btn strong" data-act="planSave">Save plan settings</button>${S.f.plan ? '<button class="btn" data-act="planCancel">Discard changes</button>' : ''}</div>`}</section>`;
  return setPanel;
}
function planFormFrom(p){ const o = {}; for (const k of ['efWeekly', 'efBalance', 'efAer', 'efStarter', 'pensionRory', 'futureIncomeThiago', 'workInvestShare']) o[k] = has(p[k]) ? String(p[k]) : ''; o.efMonths = String(p.efMonths || 12); o.efWhere = p.efWhere || ''; o.roryPay = p.roryPay || ''; return o; }
async function planWrite(patch, logs){
  if (!needDb()) return false;
  const out = {...PL(), ...patch, updatedAt: new Date().toISOString()}; delete out.id;
  for (const k of Object.keys(out)) if (out[k] === null) delete out[k];
  try { if ('efWeekly' in patch) await freezeTicked(['ef']); await S.db.doc('config/plan').set(out); for (const [k, t] of logs) await logChange(k, t); return true; } catch (e) { writeErr(e); return false; }
}
async function planSave(){
  const v = S.f.plan; if (!v){ toast('Nothing changed'); return; }
  const old = PL(), patch = {}, logs = [];
  const NUMS = [['efWeekly', 'Emergency fund weekly transfer', money], ['efBalance', 'Emergency fund balance', money], ['efAer', 'Emergency fund interest rate (AER)', x => x + '%'], ['efStarter', 'Starter emergency fund target', money], ['pensionRory', 'Rory’s pension per month', money], ['futureIncomeThiago', 'Thiago’s expected weekly pay back at work', money], ['workInvestShare', 'Share of extra pay to invest', x => x + '%']];
  for (const [k, l, f] of NUMS){
    const nv = has(v[k]) ? Math.round(num(v[k]) * 100) / 100 : null, ov = has(old[k]) ? num(old[k]) : null;
    if (nv != null && nv < 0) return (S.err = 'Amounts can’t be negative.', render());
    if (nv !== ov){ logs.push(['plan', `${l}: ${ov == null ? 'not set' : f(ov)} → ${nv == null ? 'not set' : f(nv)}`]); patch[k] = nv; if (k === 'efBalance'){ patch.efOn = nv == null ? null : iso(today()); patch.efAt = nv == null ? null : new Date().toISOString(); } }
  }
  const m = num(v.efMonths) || 12; if (m !== (num(old.efMonths) || 12)){ logs.push(['plan', `Full emergency fund: ${num(old.efMonths) || 12} → ${m} months of essentials`]); patch.efMonths = m; }
  for (const [k, l] of [['efWhere', 'Emergency fund kept in'], ['roryPay', 'Rory’s pension paid']]){ const nv = String(v[k] || '').trim(), ov = String(old[k] || ''); if (nv !== ov){ logs.push(['plan', `${l}: ${ov || 'not set'} → ${nv || 'not set'}`]); patch[k] = nv || null; } }
  if (!logs.length){ S.f.plan = null; toast('Nothing changed'); render(); return; }
  S.err = '';
  if (await planWrite(patch, logs)){ S.f.plan = null; toast('Plan saved'); render(); }
}
async function planAction(a, b){
  const p = PL(), s = st();
  if (a === 'planTog'){ const k = b.dataset.k, l = {prsiOk: 'Thiago checked his PRSI record for State Pension credits', roryReliefOk: 'Rory checked his pension tax relief and auto-enrolment'}[k]; if (!l) return; if (await planWrite({[k]: p[k] ? null : iso(today())}, [['plan', p[k] ? `Unticked: ${l}` : l]])) toast('Saved'); return; }
  if (a === 'planRule'){ if (await planWrite({ruleEf: iso(today())}, [['decision', 'Rule 8 agreed by Thiago and Rory: the emergency fund is only for real emergencies (lost income, urgent health costs, urgent repairs, urgent travel to family). Never wants or planned bills. If it is used, refilling it comes first.']])) toast('Rule 8 added'); return; }
  if (a === 'planInvest'){ if (await planWrite({investAgreed: iso(today())}, [['decision', 'Thiago and Rory agreed that investing can start once every gate in the plan is green.']])) toast('Recorded in History'); return; }
  if (!needDb()) return;
  try {
    if (a === 'planExtra'){
      const x = num(b.dataset.x), old = num(s.cardWeekly), nv = old + x; if (!(x > 0)) return;
      const pr0 = project(0), pr1 = project(x);
      await settingsWrite({cardWeekly: nv});
      await logChange('settings', `Weekly transfer to AIB savings: ${money(old)} → ${money(nv)}`);
      await logChange('decision', `Plan: pay ${money(x)} more a week on the AIB card.${pr0 && pr1 && pr0.payoff && pr1.payoff ? ` Card at €0 on ${dlong(pr1.payoff)} instead of ${dlong(pr0.payoff)}.` : ''}`);
      toast(`AIB transfer is now ${money(nv)} a week`);
    } else if (a === 'planEfToCard'){
      const w = num(p.efWeekly), old = num(s.cardWeekly); if (!(w > 0)) return;
      await settingsWrite({cardWeekly: old + w});
      await planWrite({efWeekly: 0}, [['settings', `Weekly transfer to AIB savings: ${money(old)} → ${money(old + w)}`], ['plan', `Emergency fund weekly transfer: ${money(w)} → €0.00 (starter fund ready; the money now goes to the card)`]]);
      toast('Moved to the card');
    } else if (a === 'planCardToEf'){
      const c = num(s.cardWeekly), w = num(p.efWeekly); if (!(c > 0)) return;
      await settingsWrite({cardWeekly: 0});
      await planWrite({efWeekly: w + c}, [['settings', `Weekly transfer to AIB savings: ${money(c)} → €0.00 (nothing owed)`], ['plan', `Emergency fund weekly transfer: ${money(w)} → ${money(w + c)}`]]);
      toast('The card money now builds the emergency fund');
    }
  } catch (e) { writeErr(e); }
}
/* ---------- the road to our first million (after the plan's gates) ---------- */
const MIL = 1000000;
const MIL_RATES = [['careful', 'Careful', 0.03], ['middle', 'Middle', 0.05], ['strong', 'Strong', 0.07]];
const MIL_MARKS = [10000, 100000, 250000, 500000, 1000000];
function milInputs(){
  const p = PL(), f = S.f.mil || {}, P = planState(), sim = P.sim;
  const base = Math.max(0, sim.after * 52 / 12);                                   // everything the plan frees up once debts are gone and the fund is full
  const fut = num(p.futureIncomeThiago), share = has(p.workInvestShare) ? num(p.workInvestShare) / 100 : 0.5;
  const workExtra = fut > incWeekly('thiago') ? (fut - incWeekly('thiago')) * 52 / 12 * share : 0;
  const working = f.work === 'yes' && workExtra > 0, extra = num(f.extra) || 0;
  const start = P.open ? today() : sim.investFrom;
  return {P, sim, base, workExtra, extra, monthly: base + (working ? workExtra : 0) + extra, start, vehicle: f.vehicle === 'etf' ? 'etf' : 'pia', share};
}
function milSim(monthly, rate, vehicle, start0, years){
  const PIA = fact('pia'), opens = pd(PIA.opens), cap = num(PIA.v || 12000) * 2 / 12, free = num(PIA.taxFree || 50000) * 2, chg = num(PIA.charge ?? 1) / 100;   // two accounts, one each, as announced
  const out = [], rm = Math.pow(1 + rate, 1 / 12) - 1;
  let pia = 0, etf = 0, d = start0, hit = null, marks = {};
  for (let m = 0; m <= years * 12; m++){
    const tot = pia + etf;
    if (m % 12 === 0) out.push({d, v: tot});
    for (const k of MIL_MARKS) if (!marks[k] && tot >= k) marks[k] = d;
    if (!hit && tot >= MIL){ hit = d; }
    const toPia = vehicle === 'pia' && (!opens || d >= opens) ? Math.min(monthly, cap) : 0;
    const rmEtf = Math.pow(1 + rate * (1 - factV('exitTax', iso(d)) / 100), 1 / 12) - 1;   // exit tax and the 8-year deemed disposal take about the tax rate's share of the growth
    pia = pia * (1 + rm) + toPia; pia -= Math.max(0, pia - free) * chg / 12;            // the yearly charge on the value above the tax-free amount
    etf = etf * (1 + rmEtf) + (monthly - toPia);
    d = addMonthsClamp(start0, m + 1);
  }
  return {pts: out, hit, marks, end: pia + etf};
}
function milChartSVG(lines, C){
  const W = chartW(680, C.pdf), H = 240, L = 54, R = 70, T = 16, B = 28;
  const all = lines.flatMap(l => l.pts); if (all.length < 2) return '';
  const t0 = all[0].d, t1 = lines[0].pts[lines[0].pts.length - 1].d, span = Math.max(1, dayDiff(t0, t1));
  const hi = Math.max(MIL * 1.1, ...all.map(p => p.v)), x = d => L + (W - L - R) * dayDiff(t0, d) / span, y = v => T + (H - T - B) * (1 - Math.min(v, hi) / hi);
  const path = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.d).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Investments growing towards one million euros">
    ${yGrid([0, 500000, MIL], y, L, W, R, {C, stroke: v => v === MIL ? C.ink : C.rule, sw: v => v === MIL ? 1.5 : 1, dx: 8, fs: 12, fmt: v => v === MIL ? '€1M' : shortMoney(v)})}
    ${lines.map(l => `<path d="${path(l.pts)}" fill="none" stroke="${l.c}" stroke-width="2.5" stroke-linejoin="round"/>${l.hit ? `<circle cx="${x(l.hit).toFixed(1)}" cy="${y(MIL).toFixed(1)}" r="5" fill="${l.c}" stroke="${C.surface}" stroke-width="2"/>` : ''}<text x="${(W - R + 6).toFixed(1)}" y="${(y(l.pts[l.pts.length - 1].v) + 4).toFixed(1)}" font-size="12" font-weight="600" fill="${C.ink}" font-family="IBM Plex Sans, sans-serif">${esc(l.label)}</text>`).join('')}
    ${monoText(L, H - 8, t0.getFullYear(), C.muted)}${monoText(W - R, H - 8, t1.getFullYear(), C.muted, {anchor: 'end'})}
  </svg>`;
}
const yrsTxt = (a, b) => { if (!a || !b) return '—'; const y = dayDiff(a, b) / 365.25; return y < 1 ? `${Math.round(y * 12)} months` : `${y.toFixed(y < 10 ? 1 : 0)} years`; };
function milProfile(I){
  const s = st(), P = I.P, c = commitAt(monthStart(today()), {payoff: P.sim.cardOff}), B = balanceSheet(), sk = streak();
  const inc = c.income, saveM = (num(PL().efWeekly) + Math.max(0, num(s.cardWeekly))) * 52 / 12, rate = inc > 0 ? saveM / inc : 0;
  const slips8 = S.spending.filter(x => isSlip(x) && pd(x.date) >= addDays(today(), -55)).length;
  const label = !P.done.debt ? 'Building the base' : !P.done.full ? 'Building safety' : P.open ? 'Ready to invest' : 'Almost ready';
  return {inc, c, B, rate, sk, label, rows: [
    ['Income', `${money(inc).replace('.00', '')} a month`, num(s.incomeThiago) > 0 ? `Two incomes: ${['thiago', 'rory'].map(w => `${WHO_INC[w].name} ${incType(w) === 'welfare' ? 'social welfare' : incType(w) === 'salary' ? 'salary' : 'other income'}`).join(', ')}.${['thiago', 'rory'].some(w => incType(w) === 'welfare') ? ' A welfare payment can change.' : ''}` : 'One income.'],
    ['Already promised', pctTxt(c.pct), c.pct > .8 ? 'Very little room: anything new has to replace something.' : c.pct > .65 ? 'Tight, but workable.' : 'There is room to grow savings.'],
    ['Saving or paying off', `${Math.round(rate * 100)}% of income`, 'The card payment and the emergency fund. This becomes the investing money once debts are gone.'],
    ['Debt', P.dz.total > 0 ? money(P.dz.total).replace('.00', '') : 'None', P.dz.total > 0 ? `Cleared around ${P.sim.debtFree ? fMYL.format(P.sim.debtFree) : '—'}. Interest on the card beats any likely investment return.` : 'Nothing owed.'],
    ['Safety net', money(P.ef).replace('.00', ''), `${P.T.ess > 0 ? (P.ef / P.T.ess).toFixed(1) : '0'} months of essentials. Goal: ${P.T.months} months.`],
    ['Habits', `${slips8} slip${slips8 === 1 ? '' : 's'} in 8 weeks`, slips8 ? 'Steady habits come before investing: a trading app is one more place for impulses.' : `No slips for ${sk ? sk.days : 0} days. That’s what makes investing safe.`]]};
}
function milWhen(I, start, lines, C){
  const ctrl = `<div class="milctl">
    <div class="fld"><span class="label">Where the money goes</span>${seg('mil', 'vehicle', [['pia', 'Personal Investment Account'], ['etf', 'ETFs on DEGIRO']])}</div>
    ${I.workExtra > 0 ? `<div class="fld"><span class="label">Thiago back at work</span>${seg('mil', 'work', [['no', 'Not yet'], ['yes', `Yes (+${money(I.workExtra).replace('.00', '')}/month)`]])}</div>` : ''}
    <div class="fld"><span class="label">Extra each month</span>${seg('mil', 'extra', [['0', '€0'], ['100', '+€100'], ['250', '+€250'], ['500', '+€500']])}</div></div>`;
  return `<section class="panel"><header><h2>When could we get there?</h2><span class="mono">${money(I.monthly).replace('.00', '')} a month from ${fMYL.format(start)}</span></header>
    ${ctrl}
    <div class="chartwrap">${milChartSVG(lines, C)}</div>
    <div class="gtiles three">${lines.map(l => `<div class="gt"><span class="label"><i class="sw sq" style="background:${l.c}"></i>${l.label} · ${Math.round(l.rate * 100)}% a year</span><b>${l.hit ? l.hit.getFullYear() : 'Not by ' + (start.getFullYear() + 45)}</b><small>${l.hit ? `in ${yrsTxt(start, l.hit)} of investing` : `${shortMoney(l.end)} after 45 years`}</small></div>`).join('')}</div>
    <p class="mut fs88">In today’s money: the returns are after inflation, so €1M here buys what €1M buys now. ${(() => { const pa = fact('pia'); return I.vehicle === 'pia' ? `Personal Investment Account as announced in Budget 2027: from ${dlong(pd(pa.opens))}, up to ${money(pa.v).replace('.00', '')} a year each, the first ${money(pa.taxFree).replace('.00', '')} each tax-free, then ${pa.charge}% a year on the value above. Anything above the limit goes to an ordinary ETF account.` : `Ordinary ETFs: exit tax (${factV('exitTax')}% now${fact('exitTax').next ? `, ${fact('exitTax').next.v}% from ${dlong(pd(fact('exitTax').next.from))}` : ''}) and the ${fact('deemedDisposal').v}-year deemed disposal take about that share of the growth.`; })()} Rates checked ${dlong(pd(factsCheckedOn()))}. Over long periods world stock markets have grown about 5% a year above inflation on average, with falls of 30–50% on the way. None of these is a promise.</p></section>`;
}
function milRoad(P, mid, start){
  return `<section class="panel"><header><h2>The road</h2><span class="mut fs85">Middle scenario, at today’s numbers</span></header>
    <div class="ledger">
      ${STAGES.slice(0, 5).map((x, i) => `<div class="lrow"><span class="d">${P.done[x.k] ? '✓ Done' : P.when[x.k] ? esc(fMYL.format(P.when[x.k])) : i === P.cur ? 'Now' : '—'}</span><span class="n">${P.done[x.k] ? `<s>${esc(x.t)}</s>` : `<b>${esc(x.t)}</b>`} <small>Step ${i + 1} of the plan</small></span><span class="a"></span></div>`).join('')}
      ${MIL_MARKS.map(k => `<div class="lrow"><span class="d">${mid.marks[k] ? esc(fMYL.format(mid.marks[k])) : `After ${start.getFullYear() + 45}, at this pace`}</span><span class="n"><b>${k === MIL ? 'The first million' : `First ${shortMoney(k)} invested`}</b> <small>${k === 10000 ? 'The first one feels slow. That’s normal.' : k === 100000 ? 'The hardest one. After it, growth starts to do a real part of the work.' : k === 500000 ? 'From here the market often adds more in a year than we put in.' : k === MIL ? '' : ''}</small></span><span class="a">${shortMoney(k)}</span></div>`).join('')}
    </div></section>`;
}
function milHow(){
  return `<section class="panel"><header><h2>When the gates open</h2></header>
    <ol class="moves">
      <li><b>Check the gates</b> in Plan: debts at €0, 12-month emergency fund, 12 weeks without a slip, both of us agree.</li>
      <li><b>Pick the account:</b> the Personal Investment Account if it’s open by then (tax-free up to ${money(fact('pia').taxFree).replace('.00', '')} each), otherwise ETFs on DEGIRO (${money(fact('degiro').v).replace('.00', '')} a trade on Core Selection; we work out and pay the exit tax ourselves). Thiago checks his domicile position with a tax adviser first.</li>
      <li><b>One fund, not many:</b> a broad, low-cost world or S&P 500 index fund (UCITS). No single shares, no crypto, no trends.</li>
      <li><b>Automatic, on payday:</b> the same amount every month, set up as a standing order, so nobody has to decide.</li>
      <li><b>Every raise and every payment that ends goes in:</b> when Thiago works again, when a loan finishes, when a bill drops. Life stays the same size; the investment grows.</li>
      <li><b>Never sell in a fall.</b> Look once a year, together, on the same date. The weekly report shows the total, nothing more.</li>
    </ol>
    <p class="mut fs85">General information, not financial advice; Claude isn’t a financial adviser. For personal advice, see a qualified adviser (MABS gives free money advice). Tax rules can change: the Personal Investment Account is expected from ${esc(dlong(pd(fact('pia').opens)))} and still has to be passed into law. Every rate used here is in Settings → Rules, re-checked every week.</p></section>`;
}
function vMillion(){
  if (!flow().configured) return `<div class="stack"><section class="panel">${emptyBox('Set up the incomes and bills first.', 'goSetup', 'Open Settings')}</section></div>`;
  const I = milInputs(), P = I.P, C = RC_LIVE, B = balanceSheet(), nwReal = B ? B.net : 0, nw = Math.max(0, nwReal);
  const start = I.start || addMonthsClamp(today(), 60);
  const lines = MIL_RATES.map(([k, l, r], i) => ({k, label: l, rate: r, c: [C.s1, C.s2, C.s3][i], ...milSim(I.monthly, r, I.vehicle, start, 45)}));
  const mid = lines[1], withWork = I.workExtra > 0 ? milSim(I.base + I.extra + I.workExtra, .05, I.vehicle, start, 45) : null;
  const H = 60, at25 = r => (r.pts[25] || r.pts[r.pts.length - 1]).v;
  const cmp = (better, worse, word) => better.hit && worse.hit ? `${yrsTxt(better.hit, worse.hit)} ${word}` : `+${shortMoney(at25(better) - at25(worse))} after 25 years`;
  const midL = milSim(I.monthly, .05, I.vehicle, start, H), plus100 = milSim(I.monthly + 100, .05, I.vehicle, start, H), etfOnly = milSim(I.monthly, .05, 'etf', start, H), piaOnly = milSim(I.monthly, .05, 'pia', start, H);
  const noWorkL = milSim(I.base + I.extra, .05, I.vehicle, start, H), withWorkL = I.workExtra > 0 ? milSim(I.base + I.extra + I.workExtra, .05, I.vehicle, start, H) : null;
  const prof = milProfile(I);
  const head = `<section class="panel"><header><h2>Our first million</h2><span class="chip idle">${esc(prof.label)}</span></header>
    <div class="bighead"><b class="${nwReal < 0 ? 'neg' : ''}">${nwReal < 0 ? '−' : ''}${money(Math.abs(nwReal)).replace('.00', '')}</b><span class="mut">of €1,000,000: all we own minus all we owe, pensions and home included${nwReal < 0 ? '. Below zero for now: the debts come first' : ''}</span></div>
    <span class="bbar tall"><i class="bgs1" style="width:${Math.max(.4, Math.min(100, nw / MIL * 100)).toFixed(2)}%"></i></span>
    <p>${P.open ? 'Every gate is green: the investing years start now.' : `The investing years start when the plan reaches step 6, around <b>${I.start ? dlong(I.start) : 'a date the plan can’t see yet'}</b>. Until then every spare euro goes to the debt and the emergency fund, because that’s what makes the million possible.`}</p></section>`;
  const when = milWhen(I, start, lines, C);
  const lev = [
    ['Thiago back at work', withWorkL ? cmp(withWorkL, noWorkL, 'sooner') : 'Add the expected pay in Settings → Plan settings', withWork ? `${money(I.workExtra).replace('.00', '')} more a month invested (${Math.round(I.share * 100)}% of the extra pay)` : ''],
    ['€100 more a month', cmp(plus100, midL, 'sooner'), 'For example a bill cut, or a pay rise kept instead of spent'],
    ['The account we use', cmp(piaOnly, etfOnly, 'sooner with the Personal Investment Account'), 'Personal Investment Account against ordinary ETFs, middle scenario'],
    ['€500 of new card debt', `${Math.ceil(500 / Math.max(1, num(st().cardWeekly)))} weeks later`, 'A slip on the card pushes the whole road back: debt-free later, so investing starts later'],
    ['Selling in a crash', 'can cost years', 'The biggest risk isn’t the market falling, it’s selling when it does']];
  const levers = `<section class="panel"><header><h2>What moves the date most</h2><span class="mut fs85">Middle scenario</span></header>
    <div class="ledger">${lev.map(([n, v, w]) => noteRow(`<b>${esc(n)}</b>`, esc(v), esc(w))).join('')}</div></section>`;
  const road = milRoad(P, mid, start);
  const profile = `<section class="panel"><header><h2>Our financial profile</h2><span class="chip idle">${esc(prof.label)}</span></header>
    <div class="ledger">${prof.rows.map(([n, v, w]) => noteRow(`<b>${esc(n)}</b>`, esc(v), esc(w))).join('')}</div>
    <p class="tip">What it means: our horizon is long (20+ years), so the money that will be invested can ride out falls, but only because the emergency fund covers 12 months first. Money needed within 5 years never goes into shares.</p></section>`;
  const how = milHow();
  return `<div class="stack">${head}${when}${levers}${road}${profile}${how}</div>`;
}
