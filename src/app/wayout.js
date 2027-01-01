/* ==== the way out: from what we really spend down to what really stays, one step a week, with the card frozen ==== */
/* the rule (asked by Thiago, agreed with Rory from his own account): nothing more goes on the AIB card. Each week has a limit for everything we buy from shared money.
   A clean week (inside the limit, nothing on the card, no pot opened by hand) moves one step: a bit less to live on, the same bit more to the card.
   A slip repeats the step, it never starts over. The last step is the plan's own card payment, with what really stays in the Joint to live on. */
const WO_STEPS = 8;   // Thiago, 21 Dec 2026: 8 steps of about €10, to an €80 card payment that still leaves the shop about what it costs
const WO_LOOK = 8;   // weeks looked back at to show why we're stuck
const WO_FROM = ['joint', 'card', 'bills'];   // shared money: what each of us keeps for himself isn't counted
const WO_SLIP = {over: 'over the limit', card: 'something went on the card', pots: 'a pot was opened by hand'};
const woPlan = () => (S.plan || {}).wayOut || null;   // {ref, start, steps, cardTo, title, agreedOn, at}: running since both of us said yes
const woAsked = () => (S.plan || {}).wayAsk || null;   // the question to Rory: {ref, asked, start, steps, cardTo, title}
const woR = v => Math.round(v * 100) / 100;
function woProposal(){   // the plan as it would start: the next week whose card payment isn't out yet, the agreed weekly card payment at the end
  const ws = weekStartOf(today()), started = !!weekCardPay(iso(ws)) || cardPayday(ws) < today(), start = iso(started ? addDays(ws, 7) : ws);
  return {start, steps: WO_STEPS, cardTo: num(st().cardWeekly) || 100, title: `${WO_STEPS} steps from ${dshort(pd(start))}`};
}
const woCap = () => flowIn().cap;   // what stays in the Joint each week after the Bills Pocket, the Vault and the emergency fund
const woCard = (W, k) => Math.round(W.cardTo * k / W.steps);   // the card payment at step k
const woTaken = ws => woR(S.moves.filter(m => m.from === 'bills' && m.to === 'joint' && inWeek(m.date || '', ws)).concat(weekSpending(ws, 'bills').filter(x => !x.emergency)).reduce((t, m) => t + num(m.amount), 0));   // what came out of the Bills Pocket that week, into the Joint or paid with its card: putting it back the same week costs the week nothing more, what it paid for already counts
const woPocketCost = ws => woR(pocketFill(ws) - Math.min(woTaken(ws), pocketFill(ws) - woPocketTop(ws)));   // what filling the Bills Pocket takes from the week: what it paid for this week already counts as bought, a dip ahead doesn't
function woTopUp(ws){   // what the pots are short of this week (a dip in the Bills Pocket ahead, a Vault bill with no payday left): it comes out of the week's money
  return woR(woPocketCost(ws) + (iso(ws) === iso(weekStartOf(today())) ? vaultFill().reduce((t, g) => t + g.amt, 0) : 0));
}
function woPocketTop(ws){   // the Bills Pocket's part of it: one share a payday, less what already went in by hand that week beyond what had been taken
  const T = pocketNext(); if (!T || !(T.days.length ? T.days : [T.by]).some(d => inWeek(iso(d), ws))) return 0;
  const cur = weekStartOf(today()), w = iso(ws) === iso(cur) && woPlan() ? woTrack().weeks.find(x => x.now) : null, room = w ? Math.max(0, woR(w.limit - w.real.spent)) : Infinity;   // never more than the week has: what doesn't fit stays short, and To do says so
  return Math.min(room, T.days.length > 1 ? Math.max(0, woR(T.each - Math.max(0, woPut(ws, ['bills']) - woTaken(ws)))) : T.amt);
}
const woPut = (ws, to = ['bills', 'vaults', 'ef']) => woR(S.moves.filter(m => m.from === 'joint' && !String(m.step || '').endsWith(':ef') && to.includes(m.to) && inWeek(m.date || '', ws)).reduce((t, m) => t + num(m.amount), 0));   // money put back in a pot by hand that week
function woWeek(ws){   // one week as it really went: everything bought with shared money (less what came back), what went on the card, real emergencies apart, the pots opened by hand
  const all = weekSpending(ws).filter(x => WO_FROM.includes(x.paidFrom || 'joint')), buys = all.filter(x => !x.emergency), em = all.filter(x => x.emergency), raids = S.moves.filter(m => inWeek(m.date || '', ws) && mvBreak(m));
  const sum = a => woR(a.reduce((t, x) => t + num(x.amount), 0)), wk = x => inWeek(x.date || '', ws);
  const back = sum(S.moves.filter(m => wk(m) && m.to === 'joint' && isAdd(m) && m.added.how === 'refund')), cardBack = sum(S.cardlog.filter(e => wk(e) && e.type === 'refund'));   // a refund takes its purchase back
  return {ws, spent: Math.max(0, woR(sum(buys) - back - cardBack)), card: Math.max(0, woR(sum(buys.filter(x => x.paidFrom === 'card')) - cardBack)), emerg: sum(em), emergCard: sum(em.filter(x => x.paidFrom === 'card')),
    efIn: sum(S.moves.filter(m => wk(m) && m.from === 'ef' && m.to === 'joint')), raids: sum(raids), nRaids: raids.length};
}
const woSlips = (w, r) => [r.spent > w.limit + .005 ? 'over' : '', r.card > .005 ? 'card' : '', r.nRaids ? 'pots' : ''].filter(Boolean);
function woWhy(){ return once('woWhy', () => {   // why we're stuck: the last full weeks, everything bought against what stays, and the card in and out
  const cur = weekStartOf(today()), s0 = pd(st().startedOn), from0 = s0 ? weekStartOf(s0) : addDays(cur, -7 * WO_LOOK);
  const from = from0 > addDays(cur, -7 * WO_LOOK) ? from0 : addDays(cur, -7 * WO_LOOK), n = Math.round(dayDiff(from, cur) / 7);
  if (n < 2) return null;
  const weeks = Array.from({length: n}, (_, i) => woWeek(addDays(from, 7 * i))), a = iso(from), z = iso(addDays(cur, -1));
  const inR = e => (e.date || '') >= a && (e.date || '') <= z;
  const paid = woR(S.cardlog.filter(e => e.type === 'payment' && inR(e)).reduce((t, e) => t + num(e.amount), 0));
  const interest = woR(S.cardlog.filter(e => e.type === 'interest' && inR(e)).reduce((t, e) => t + num(e.amount), 0));
  const onCard = woR(weeks.reduce((t, w) => t + w.card, 0)), spent = woR(weeks.reduce((t, w) => t + w.spent, 0) / n), stays = woCap() - num(st().cardWeekly);
  return {n, from, weeks, spent, stays, gap: woR(spent - stays), paid, onCard, interest, moved: woR(onCard + interest - paid), raids: woR(weeks.reduce((t, w) => t + w.raids, 0))};
}); }
const woPlanned = (ws, x) => { const wk = S.weeks[iso(ws)] || {}, am = (wk.amounts || {})[x.id];   // a transfer already made keeps the amount planned that week; one still to make follows today's plan
  return !(wk.transfers || {})[x.id] ? x.amount : am && has(am.p) ? num(am.p) : x.id === 'vaults' && wk.vaultSplit ? Object.values(wk.vaultSplit).reduce((t, v) => t + num(v), 0) : x.amount; };
function woCapOf(ws){   // what stays in the Joint in a week that has begun: a pay, a Vault share or a fund amount that changes later never changes it (31 Dec 2026)
  const F = flowIn(), diff = a => a.reduce((t, x) => t + woPlanned(ws, x) - x.amount, 0), pays = ['rory', 'thiago'].filter(w => payFreq(w) === 'weekly').map(w => ({id: w, amount: toJointPay(w)}));
  const out = [{id: 'bills', amount: F.tB}, {id: 'ef', amount: F.tE}, ...(vaultOne() ? [{id: 'vaults', amount: F.tV}] : F.vaults.map(v => ({id: `vault-${v.b.id}`, amount: v.weekly})))];
  return F.cap + diff(pays) - diff(out);
}
function woTrack(W0){ return once(`woTrack|${W0 ? JSON.stringify(W0) : ''}`, () => {   // every week of the plan: its step, its card payment, its limit and, once it's over, whether it was clean
  const W = W0 || woPlan() || woProposal(), live = !W0 && !!woPlan(), cap = woCap(), cur = weekStartOf(today()), weeks = [];
  let k = 1, done = null;
  const cyc = {}, cc = (cardCycles() || {list: []}).list.filter(c => c.D), cycOf = ws => { const d = cardPayday(ws); return cc.find(c => c.S < d && d <= cardMinBy(c)) || null; };   // every statement's 10% (or its minimum, if more) is in by its day
  const got = (ws, planned) => { if (ws > cur) return planned; const p = weekCardPay(iso(ws)), extra = S.cardlog.filter(e => e.type === 'payment' && !e.weekly && inWeek(e.date || '', ws)).reduce((a, e) => a + num(e.amount), 0);
    return (p ? num(p.amount) : planned) + extra; };   // what really reached the card that week: its payment (or the plan, while it's still to come) and any extra
  const minUp = ws => { const c = cycOf(ws); if (!c) return 0; const key = iso(c.S), M = cardMinFor(c);
    if (!(key in cyc)) cyc[key] = S.cardlog.filter(e => e.type === 'payment' && e.date > key && e.date < W.start && !(e.weekly && e.weekly >= W.start)).reduce((a, e) => a + num(e.amount), 0);   // paid before the way out began
    let n = 0; for (let x = ws; cycOf(x) === c; x = addDays(x, 7)) n++;
    return Math.ceil(Math.max(0, M.due - cyc[key]) / Math.max(1, n));
  };
  const spare = ws => live && ws <= cur ? woR(woPut(ws) - Math.min(woTaken(ws), woPut(ws, ['bills']))) : 0, jointBills = ws => woR(accOut('joint', ws, addDays(ws, 6)).reduce((a, x) => a + x.amt, 0));   // bills paid from the Joint that week come first too
  const paid = (ws, card) => { const c = cycOf(ws); if (c) cyc[iso(c.S)] = (cyc[iso(c.S)] || 0) + got(ws, card); };
  const limit = (ws, step, card, put, jb) => { const on = live && ws <= cur, p = on && weekCardPay(iso(ws)); return woR((on ? woCapOf(ws) : cap) - (p ? Math.max(step, num(p.amount)) : card) - put - jb); };   // a payment already made is the one that counts
  for (let ws = pd(W.start), i = 0; i < 104; ws = addDays(ws, 7), i++){
    const step = woCard(W, k), card = Math.max(step, minUp(ws)), put = spare(ws), jb = jointBills(ws);
    const w = {ws, k, card, minUp: woR(card - step), put, jb, limit: limit(ws, step, card, put, jb), past: live && ws < cur, now: live && iso(ws) === iso(cur)};
    paid(ws, card);
    if (live && ws <= cur){ w.real = woWeek(ws); w.slips = woSlips(w, w.real); w.clean = w.past && !w.slips.length; }
    weeks.push(w);
    if (w.past && w.clean && w.k === W.steps){ done = ws; break; }   // a clean week at the last step: the way out is done, the card keeps its agreed payment
    if (!w.past && w.k >= W.steps) break;   // the weeks ahead: one per step left, each one assumed clean
    if (!w.past || w.clean) k = Math.min(W.steps, k + 1);
  }
  if (done && live && done < cur){   // every step is done: this week still has its limit, its card payment and its route
    const card = Math.max(woCard(W, W.steps), minUp(cur)), put = spare(cur), jb = jointBills(cur), w = {ws: cur, k: W.steps, card, minUp: woR(card - woCard(W, W.steps)), put, jb, limit: limit(cur, woCard(W, W.steps), card, put, jb), past: false, now: true, after: true};
    w.real = woWeek(cur); w.slips = woSlips(w, w.real); w.clean = false; weeks.push(w);
  }
  return {W, live, cap, weeks, done};
}); }
function woCardFor(ws, W){   // the card payment a week asks for: the way out's step while it runs (its own payment once the steps are done), the plan's weekly amount otherwise
  const T = W ? woTrack(W) : woPlan() ? woTrack() : null; if (!T || iso(ws) < T.W.start) return num(st().cardWeekly);
  const w = T.weeks.find(x => iso(x.ws) === iso(ws));
  return w ? w.card : num(T.W.cardTo);
}
function woState(W0){ return once(`woState|${W0 ? JSON.stringify(W0) : ''}`, () => {   // the track, with the top-ups still to make this week and ahead, ready to show
  const T = woTrack(W0), cur = weekStartOf(today()), need = essentialsLearned().amount;
  const weeks = T.weeks.map(w => { if (w.past) return w; const topUp = woTopUp(w.ws); return topUp ? {...w, topUp, limit: woR(w.limit - topUp)} : w; });
  const at = T.live ? weeks.find(w => w.now) || (T.done ? weeks[weeks.length - 1] : weeks[0]) : weeks[0];
  return {...T, weeks, need, at, starts: T.live && pd(T.W.start) > cur, cleanN: weeks.filter(w => w.clean).length, slipN: weeks.filter(w => w.past && !w.clean).length,
    needFrom: need != null ? (weeks.find(w => T.cap - w.card < need - .005) || null) : null};   // a one-off top-up isn't a reason: only the step itself
}); }
function woNow(){   // this week of a running way out: its limit, what's bought, what's left
  const P = woPlan() ? woState() : null; if (!P || !P.at.now) return null;
  const w = P.at, r = w.real, left = woR(w.limit - r.spent);
  return {P, w, r, left, slips: woSlips(w, r)};
}
const woAnswer = q => q ? roryAns('plan', q.ref, q.asked) : null;
const woYears = w => w < 52 ? `${Math.ceil(w)} weeks` : `${(w / 52).toFixed(1).replace('.0', '')} years`;   // how long at a pace, in words
/* ---------- Plan → Way out ---------- */
function vWayOut(){
  const fl = flow();
  if (!fl.configured || !essentialsKnown()) return `<div class="stack"><section class="panel"><header><h2>Our way out</h2></header>${emptyBox('It needs both incomes in Settings and two weeks of purchases logged. Then it works out the steps from them.', 'goSetup', 'Open Settings')}</section></div>`;
  const P = woState(), Y = woWhy(), AD = P.live ? advisor() : null;
  return `<div class="stack">${P.live ? woOwePanel() + woPaydaysPanel(P) + woRoadPanel(P) : ''}${woHeadPanel(P, Y)}${woRoutePanel(P)}${AD ? advWeek(MODE[AD.mode], AD) : ''}${woCoverPanel(P)}${woStepsPanel(P)}${woWherePanel(P, Y)}${achPanel()}${rwPanel()}${woHowPanel(P)}</div>`;
}
function woOwePanel(){   // what is debt, what is our own money still to be set aside for the bills, and what is really missing
  const dz = debts(), vb = vaultBills().map(b => ({b, v: vaultStatus(b)})).filter(x => x.v.next && x.v.need > .005).sort((a, b) => a.v.out - b.v.out), gaps = vaultGaps(), fill = vaultFill(), gap = vaultGap(), all = woR(vb.reduce((t, x) => t + x.v.need, 0));
  const T = pocketNext(), R = route(), took = potOwed('vaults'), own = woR(potOwed('bills').owe), ef = efOwed(), soon = vb.filter(x => !gaps.some(g => g.b.id === x.b.id));
  const missing = gaps.map(g => noteRow(esc(`Missing for ${g.b.name}`), money(g.amt), fill.includes(g) && R ? `it’s in ${routeName(R)}` : `<span class="neg">this week’s money can’t cover it: decide together</span>`));
  if (T) missing.push(noteRow(esc(`Bills Pocket, for ${T.first.name}`), money(T.amt), `${T.each ? `${eur0(T.each)} each payday, ` : ''}by ${dshort(T.by)}`));
  if (own > .5) missing.push(noteRow('Back in the Bills Pocket', money(own), 'taken from it by hand (rule 1)')); if (ef > .5) missing.push(noteRow('Back in the emergency fund', money(ef), 'its weekly transfer refills it first (rule 8)'));
  return `<section class="panel" data-open="1"><header><h2>What we owe, and what we don’t</h2></header>
    <div class="kv oh"><b>Debt</b><b class="${dz.total > .005 ? 'neg' : ''}">${money(dz.total)}</b></div><div class="ledger">${dz.rows.map(r => noteRow(esc(r.name), money(r.left), r.end ? `€0 around ${fMon.format(r.end)}` : 'not paid off at this pace')).join('') || noteRow('Nothing owed', '✓', '')}</div>
    <div class="kv oh"><b>Not debt: our money for the bills ahead</b><b>${money(all)}</b></div><div class="ledger">${woR(all - gap) > .005 ? noteRow('Comes in by itself', money(all - gap), `inside the ${eur0(flow().tV)} a week to the Vault: ${soon.map(x => `${esc(x.b.name)} by ${dshort(x.v.out)}`).join(', ')}`) : ''}${missing.join('')}</div>
    ${took.owe > .5 ? `<p class="mut fs85">${money(took.owe)} was taken from the Vault by hand since ${dshort(pd(took.from))} (rule 2). It counts as put back when each bill has its money by its date.</p>` : ''}</section>`;
}
function woPaydaysPanel(P){   // the next paydays: what each one leaves to live on, and what goes to the card
  const R = route(), list = P.weeks.filter(w => !w.past).slice(0, 5); if (!list.length) return '';
  return `<section class="panel" data-open="1"><header><h2>The next paydays</h2><span class="mut fs85">To live on</span></header><div class="ledger">${list.map(w => { const now = w.now, back = now && R ? (R.steps.find(s => s.id === 'aib' && !s.done) || {extra: 0}).extra : 0, d = cardPayday(w.ws);
    return noteRow(`${fWD.format(d)} ${dshort(d)}`, now ? money(weekLeft()) : `about ${m0(w.limit)}`, `Step ${w.k} · ${eur0(w.card + (back || 0))} to the card${w.minUp > .005 ? ', with AIB’s 10%' : ''}${back ? `, ${eur0(back)} of it pays back what we bought on it` : ''}`); }).join('')}</div></section>`;
}
function woRoadPanel(P){   // the whole road, from the way out to investing: the plan's own stages and dates
  const S0 = planState(), sub = {base: `${P.done ? 'Every step done' : `Now · step ${P.at.k} of ${P.W.steps}`}`, pension: 'After the full fund', invest: 'Last, and only if we both agree'}, name = {base: 'Way out: no new debt', starter: `Starter fund, ${m0(S0.T.starter)}`, debt: 'Every debt at €0', full: `Full fund, ${S0.T.months} months`, pension: 'Pensions for both', invest: 'Investing'};
  const cur = P.done ? S0.cur : 0;
  return `<section class="panel" data-open="1"><header><h2>The whole road</h2><span class="mut fs85">${cur + 1} of ${STAGES.length}</span></header><div class="ladder">${STAGES.map((x, i) => { const w = S0.when[x.k], ok = i !== cur && S0.done[x.k] && x.k !== 'base' || (x.k === 'base' && cur > 0);
    return `<div class="rung ${ok ? 'done' : i === cur ? 'now' : 'later'}"><span class="rn">${ok ? '✓' : i + 1}</span><div><b>${name[x.k]}</b><p>${ok ? (x.k === 'pension' ? 'Both checks are done' : 'Done') : sub[x.k] || (w ? `Around ${fMon.format(w)}` : 'Not within 5 years at today’s pace')}</p></div><span></span></div>`; }).join('')}</div>
    <p class="mut fs85">When a stage is done, we both say yes once, and its money moves on to the next one.</p>${brBeside()}</section>`;
}
function woHeadPanel(P, Y){   // where we are: why we're stuck and Rory's yes, or this week's step
  if (P.live && P.done) return `<section class="panel"><header><h2>Our way out</h2><span class="chip ok">✓ Done</span></header><p class="pos"><b>Every step is done.</b> The card gets ${money(P.W.cardTo)} a week until it’s at €0, and nothing more goes on it.</p>${woStopBtn('Close the way out')}</section>`;
  if (P.live && P.starts) return `<section class="panel"><header><h2>Our way out</h2><span class="mut fs85">Starts ${dshort(pd(P.W.start))}</span></header>
    <div class="bighead"><b>${money(P.at.limit)}</b><span>to live on in the first week</span></div><p class="mut fs90">From Monday ${dlong(pd(P.W.start))}: nothing more on the card, ${money(P.at.card)} to it that week.</p>${woStopBtn('Stop it')}</section>`;
  if (P.live){
    const N = woNow(), w = N.w;
    return `<section class="panel"><header><h2>This week’s step</h2><span class="mut fs85">Step ${w.k} of ${P.W.steps}</span></header>
      <div class="bighead"><b class="${N.left < 0 ? 'neg' : ''}">${money(N.left)}</b><span>left to live on this week</span></div>
      ${N.slips.length ? `<p class="mvnote bad">This week repeats its step: ${N.slips.map(s => WO_SLIP[s]).join(', ')}.</p>` : ''}
      <div class="ledger">${noteRow('This week’s limit', money(w.limit), `everything we buy from shared money${w.topUp ? ` · ${money(w.topUp)} of the week tops up a pot for its bills` : ''}`)}
      ${noteRow('Bought so far', money(N.r.spent), N.r.card > .005 ? `<span class="neg">${money(N.r.card)} on the card</span>` : '')}${N.r.emerg > .005 ? noteRow('Real emergencies', money(N.r.emerg), `not counted in the limit (rule 8)${N.r.emergCard > .005 ? ` · ${money(N.r.emergCard)} went on the card, so the €0 date moves` : ''}`) : ''}${noteRow('To the card this week', money(w.card), w.k < P.W.steps ? `next step: ${money(woCard(P.W, w.k + 1))}` : 'the last step')}</div>${woStopBtn('Stop the way out')}</section>`;
  }
  if (!Y) return '';
  return `<section class="panel"><header><h2>Why we’re stuck</h2><span class="mut fs85">The last ${Y.n} weeks</span></header>
    <p class="advice"><span class="label">${Y.moved > -Y.n * 20 ? 'The card hardly moves' : 'The card is coming down'}</span><span class="fw6">We paid ${money(Y.paid)} into it, and ${money(Y.onCard + Y.interest)} went back on it (purchases and interest).</span></p>
    <div class="ledger">${noteRow('We spend', `${money(Y.spent)} a week`, 'everything logged from the Joint, the card and the pots')}
    ${noteRow('What stays after the transfers', `${money(Y.stays)} a week`, `after the Bills Pocket ${m0(flow().tB)}, the Vault ${m0(flow().tV)}, the emergency fund ${m0(flow().tE)} and the card ${m0(num(st().cardWeekly))}`)}
    ${noteRow('<b>The gap</b>', `<b class="neg">${money(Y.gap)} a week</b>`, `it came from the card${Y.raids > .005 ? `, the Vault and the Bills Pocket (${money(Y.raids)} taken by hand)` : ''}, so nothing gets paid off`)}</div>
    ${woAskBox()}</section>`;
}
function woRoute(){ return once('woRoute', () => {   // a real emergency since the way out began, in the last 4 weeks: what it changed, all worked out again from the real money
  const W = woPlan(); if (!W) return null;
  const em = S.spending.filter(x => x.emergency && (x.date || '') >= W.start && WO_FROM.includes(x.paidFrom || 'joint'));
  const last = em.map(x => x.date).sort().pop(); if (!last || dayDiff(pd(last), today()) > 28) return null;
  const sum = a => woR(a.reduce((t, x) => t + num(x.amount), 0)), card = sum(em.filter(x => x.paidFrom === 'card'));
  const fund = sum(S.moves.filter(m => m.from === 'ef' && m.to !== 'cash' && (m.date || '') >= W.start));
  const P = woState(), ahead = P.weeks.filter(w => !w.past), next = ahead.find(w => !w.now) || ahead[0], later = ahead.filter(w => !w.now);
  const hi = later.reduce((a, w) => !a || w.card > a.card ? w : a, null);   // the biggest card payment ahead, and its week
  const low = ahead.length ? Math.min(...ahead.map(w => w.limit)) : null, from = P.need != null ? ahead.find(w => w.limit < P.need - 1) || null : null;   // a euro or less isn't a gap
  const pr = project(0), was = card > .005 ? woWithout(new Set(em.filter(x => x.paidFrom === 'card'))) : null;   // the same plan worked out with those purchases left out
  return {n: em.length, all: sum(em), card, fund, last, pr, weeksLater: pr && pr.payoff && was && was.payoff ? Math.round(dayDiff(was.payoff, pr.payoff) / 7) : 0,
    next, hi, low, from, need: P.need, gap: from ? woR(P.need - low) : 0};
}); }
function woWithout(skip){   // the card's €0 date as if these purchases had never been made: worked out on its own, with the kept sums put back after
  const keep = S.spending, sums = kept.v; S.spending = keep.filter(x => !skip.has(x)); kept.v = new Map();
  try { return project(0); } finally { S.spending = keep; kept.v = sums; }
}
function woRoutePanel(P){   // the route changed: shown for 4 weeks after a real emergency
  const R = S.canWrite && P.live && !P.done ? woRoute() : null; if (!R) return '';
  const later = R.weeksLater, ps = R.fund > .005 ? planState() : null;
  const paid = [R.fund > .005 ? `${money(R.fund)} from the emergency fund` : '', R.card > .005 ? `${money(R.card)} on the card` : ''].filter(Boolean).join(', ');
  return `<section class="panel" data-open="1"><header><h2>The route changed</h2><span class="mut fs85">${dshort(pd(R.last))}</span></header>
    <p class="fw6">${R.n === 1 ? 'A real emergency' : 'Real emergencies'} of ${money(R.all)}${paid ? ` (${paid})` : ''} changed the plan. It’s all worked out again from the real money.</p>
    <div class="ledger">    ${R.pr && R.pr.payoff ? noteRow('AIB card at €0', dlong(R.pr.payoff), `${later > 0 ? `about ${later} week${later > 1 ? 's' : ''} later than without it · ` : ''}about ${money(R.pr.interest)} interest on the way`) : ''}
    ${R.next ? noteRow('To the card', `${money(R.next.card)} next week`, R.hi && R.hi.card > R.next.card + .005 ? `up to ${money(R.hi.card)} from the week of ${dshort(R.hi.ws)}${R.hi.minUp > .005 ? ': AIB’s 10% of a bigger statement' : ''}` : R.next.minUp > .005 ? 'more than the step: AIB’s 10% of a bigger statement' : 'the step, as agreed') : ''}
    ${ps ? noteRow('Emergency fund', money(ps.sim.e0.amount), `its ${money(num(PL().efWeekly))} a week refills it first (rule 8)${ps.sim.starterAt && !ps.done.starter ? ` · ${money(ps.T.starter)} around ${dshort(ps.sim.starterAt)}` : ''}`) : ''}
    ${R.low != null ? noteRow('To live on', `${money(R.low)} a week`, R.gap ? `<span class="neg">up to ${money(R.gap)} less than the shop, cigarettes and drinks (${money(R.need)}), from the week of ${dshort(R.from.ws)}</span>` : 'still enough for the shop, cigarettes and drinks') : ''}</div>
    ${R.gap ? `<p class="mvnote warn">Close the ${money(R.gap)} a week together with Rory: drinks and takeaways first.</p>` : ''}
    <p class="mut fs90">The steps stay as agreed with Rory${R.hi && R.hi.minUp > .005 ? ': AIB’s 10% sets the card’s payment in those weeks anyway' : ''}.</p></section>`;
}
function woAskBox(){   // the decision, with Rory: ask him, his answer in his words, then start it
  const q = woAsked(), A = woAnswer(q), stale = !!(q && q.start < woProposal().start && !(A && A.answer === 'yes'));   // a question about a week that's gone: ask again
  if (!S.canWrite) return '';
  if (!q || stale || (A && A.answer === 'no')) return `${A && A.answer === 'no' ? `<p class="mvnote warn">Rory said no: “${esc(A.said)}”. Talk it through together first.</p>` : ''}<div class="actions"><button class="btn strong" data-act="woAsk">Ask Rory to start it</button></div>`;
  if (!A) return `<p class="mvnote ok">Asked Rory ${esc(cmpWhen(new Date(q.asked)))}. It’s at the top of his report: he answers from his own account.</p><div class="actions"><button class="linkbtn" data-act="woStop">Take the question back</button></div>`;
  return `<p class="mvnote ok">Rory said yes: “${esc(A.said)}”.</p><div class="actions"><button class="btn strong" data-act="woStart">Start the way out</button></div>`;
}
const woStopBtn = label => S.canWrite ? `<div class="actions"><button class="linkbtn" data-act="woStop">${label}</button></div>` : '';
function woStepRow(P, w, i){
  const cls = w.past ? (w.clean ? 'done' : 'slip') : w.now || (!P.live && i === 0) ? 'now' : 'later';
  const sub = [`${money(w.limit)} to live on`, w.minUp > .005 ? `${money(w.minUp)} more for AIB’s 10%` : '', w.topUp ? `${money(w.topUp)} tops up a pot` : '', w.jb ? `${money(w.jb)} of Joint bills` : '', w.real && w.real.emerg > .005 ? `${money(w.real.emerg)} real emergency, not counted` : '', w.past && !w.clean ? w.slips.map(s => WO_SLIP[s]).join(', ') : ''].filter(Boolean).join(' · ');
  return `<div class="rung ${cls}"><span class="rn">${w.past && w.clean ? '✓' : w.k}</span><div><b>Week of ${dshort(w.ws)}</b><p>${esc(sub)}</p></div><span class="rw">${m0(w.card)} → card</span></div>`;
}
function woStepsPanel(P){   // the steps: a bit less to live on each week, the same bit more to the card
  const ws = P.weeks, i0 = Math.max(0, ws.indexOf(P.at) - 1), head = ws.slice(i0, i0 + 3), before = ws.slice(0, i0), after = ws.slice(i0 + 3);
  const fold = (k, list, t) => list.length ? foldRow(`fold:wayout:${k}`, 'steps', 'c-muted', t, `${dshort(list[0].ws)} – ${dshort(list[list.length - 1].ws)}`, `<div class="ladder">${list.map(w => woStepRow(P, w, ws.indexOf(w))).join('')}</div>`) : '';
  return `<section class="panel"><header><h2>The steps</h2><span class="mut fs85">${P.live ? `${P.cleanN} clean · ${P.slipN} repeated` : `${P.W.steps} weeks if each one is clean`}</span></header>
    <p class="mut fs90">Nothing more goes on the AIB card. Each clean week moves one step: about ${m0(woCard(P.W, 1))} less to live on, the same more to the card. A slip repeats the step; it never starts over.</p>
    ${fold('before', before, `${before.length} week${before.length > 1 ? 's' : ''} done`)}<div class="ladder">${head.map(w => woStepRow(P, w, ws.indexOf(w))).join('')}</div>${fold('after', after, `${after.length} more step${after.length > 1 ? 's' : ''}`)}</section>`;
}
function woWherePanel(P, Y){   // where it takes us: the card's €0 date with the steps, against the way we were
  const pr = project(0, null, P.live ? undefined : P.W), cs = cardState(), need = P.need;
  return `<section class="panel"><header><h2>Where it takes us</h2><span class="mono">${pr && pr.payoff ? `card €0 · ${esc(fMYL.format(pr.payoff))}` : ''}</span></header>
    <div class="chartwrap">${chartSVG(pr)}</div>
    <div class="ledger">${noteRow('AIB card at €0', pr && pr.payoff ? dlong(pr.payoff) : '—', pr ? `from ${money(cs ? cs.bal : 0)} today, about ${money(pr.interest)} interest on the way` : '')}
    ${Y && cs && !P.live ? noteRow('The way we are now', Y.moved > -5 ? 'not going down' : `about ${woYears(cs.bal / (-Y.moved / Y.n))}`, `the card ${Y.moved > 0 ? 'went up' : 'went down'} ${money(Math.abs(Y.moved))} in the last ${Y.n} weeks`) : ''}
    ${need != null ? noteRow('The shop, cigarettes and drinks', `${money(need)} a week`, P.needFrom ? `from the week of ${dshort(P.needFrom.ws)} the money to live on is less than this: they have to cost less by then (drinks and takeaways first)` : 'every step leaves room for them') : ''}</div></section>`;
}
function woHowPanel(P){   // the rules of the way out, and who says yes
  return `<section class="panel"><header><h2>How it works</h2></header>
    <ol class="moves"><li class="idle"><span>The limit counts everything we buy with shared money: the Joint, the card or a pot. What each of us keeps for himself isn’t counted. The bills, the Vault and the emergency fund are paid first, as now.</span></li>
    <li class="idle"><span>A week is clean when it stays inside its limit, nothing goes on the card and no pot is opened by hand. Then the next week moves one step.</span></li>
    <li class="idle"><span>A slip only repeats the step. A real emergency is paid from the emergency fund (rule 8), never the card.</span></li>
    <li class="idle"><span>The last step pays the card ${money(P.W.cardTo)} a week, the amount we agreed, until it’s at €0.</span></li></ol>
    ${P.live ? `<p class="mut fs85">Agreed by both of us on ${dlong(pd(P.W.agreedOn))}.</p>` : '<p class="mut fs85">It starts only when Rory says yes from his own account.</p>'}</section>`;
}
/* ---------- every bill covered: its money complete the day before it's due (a Vault's, the day it leaves), the most important ones first ---------- */
const WO_COVER_WEEKS = 13;
const prioOf = x => x.id === 'loan' || x.id === 'klarna' ? 3 : billPrio(S.bills.find(b => b.id === x.id) || {name: x.name});
function woCover(){ return once('woCover', () => {   // every bill in the weeks ahead, from the Bills Pocket (with the top-up the app asks for), the Vault and the Joint
  const t = today(), z = addDays(t, 7 * WO_COVER_WEEKS), T = pocketTop(), P = pocketSim({days: dayDiff(t, z), topUp: T ? T.amt : 0}), rows = [];
  if (P) for (const r of P.rows) rows.push({name: r.name, due: r.d, by: addDays(r.d, -1), from: 'Bills Pocket', prio: prioOf(r), amt: r.amt, ok: r.ok, short: r.ok ? 0 : woR(-r.after), top: !!(T && r.d >= T.first.d)});
  for (const b of vaultBills()){ const v = vaultStatus(b); if (!v.next || v.next > z) continue;
    const gap = vaultFill().some(g => g.b.id === b.id), cp = cardPayday(weekStartOf(t)), pay = cp < t ? t : cp, fix = gap && pay < v.next;   // payday's route fills it before it's charged
    rows.push({name: b.name, due: v.next, by: fix ? pay : v.out, from: 'Vault', prio: billPrio(b), amt: v.amt, top: fix, ok: fix || v.atOut >= v.amt - .005, short: woR(Math.max(0, v.amt - v.atOut)), weekly: v.weekly}); }
  for (const x of accOut('joint', addDays(t, 1), z)) rows.push({name: x.name, due: x.d, by: addDays(x.d, -1), from: 'Joint', prio: prioOf(x), amt: x.amt, ok: true, short: 0});   // taken off that week's money to live on
  rows.sort((a, b) => a.by - b.by || a.prio - b.prio);
  return {rows, T, short: rows.filter(r => !r.ok)};
}); }
const WO_PAUSE_MIN = 5;   // a few euros under the shop's average is the average's own wobble, not a reason to pause a bill
function woPause(P){   // a top-up that would leave less than the shop, cigarettes and drinks need: which Bills Pocket bills to pause before the dip, the least important first (5, then 4), never home, essentials or debts
  const need = P.need, w = need != null ? P.weeks.find(x => !x.past && x.topUp > 0 && x.limit < need - WO_PAUSE_MIN) : null; if (!w) return null;
  const C = woCover(), gap = woR(Math.min(w.topUp, need - w.limit)), until = C.T ? C.T.first.d : addDays(w.ws, 13), out = [];
  let left = gap;
  for (const p of [5, 4]){   // in each priority, the smallest bill that's enough on its own, else the biggest and go on
    const can = C.rows.filter(r => r.prio === p && r.from === 'Bills Pocket' && r.due <= until && !out.includes(r)).sort((a, b) => a.amt - b.amt);
    while (left > .005 && can.length){ const one = can.find(r => r.amt >= left - .005) || can[can.length - 1]; out.push(one); can.splice(can.indexOf(one), 1); left = woR(left - one.amt); }
  }
  return {w, gap, bills: out, enough: left <= .005};
}
function woCoverPanel(P){
  const C = woCover(), X = woPause(P), first = C.rows.slice(0, 6), rest = C.rows.slice(6), A = C.T ? dueAdvice() : null;
  const good = A ? (A.list.some(x => x.fixes) ? A.list.filter(x => x.fixes).slice(0, 2) : A.list.slice(0, 1)) : [];   // the due date worth moving, so the top-up isn't needed again (it was in Budget until 21 Dec 2026)
  const row = r => noteRow(esc(r.name), r.ok ? `${money(r.amt)} ✓` : `<b class="neg">${money(r.short)} short</b>`, `Due ${dshort(r.due)} · ${r.from} · ${r.prio}\u00a0${PRIO[r.prio]}${r.top ? ' · with the top-up' : ''}`, `By ${dshort(r.by)}`);
  return `<section class="panel"><header><h2>Every bill covered</h2>${C.short.length ? `<span class="chip bad">${C.short.length} short</span>` : '<span class="chip ok">✓ All</span>'}</header>
    <p class="mut fs90">Each bill’s money is complete the day before it’s due (a Vault’s, the day it leaves), for the next ${WO_COVER_WEEKS} weeks. The bills come first; what’s left is the money to live on.${C.T ? ` It counts on putting ${money(C.T.amt)} in the Bills Pocket by ${dshort(C.T.by)}.` : ''}</p>
    ${good.map(x => `<p class="mut fs90"><b>For good:</b> ask to move ${esc(x.b.name)} from the ${ordinal(num(x.b.dueDay))} to the <b>${ordinal(x.day)}</b>. ${x.fixes ? 'Then every bill finds its money without a top-up.' : `Then the lowest point is ${money(x.min)}.`}</p>`).join('')}
    ${X ? `<p class="mvnote ${X.enough ? 'warn' : 'bad'}">The week of ${dshort(X.w.ws)} would leave ${money(X.w.limit)} to live on, less than the ${money(P.need)} the shop, cigarettes and drinks need. ${X.bills.length ? `To keep the shop: pause ${X.bills.map(r => `${r.name} (${money(r.amt)}, ${dshort(r.due)})`).join(', ')} this time, with Rory.` : 'No subscription or health bill is due before then: the shop has to be smaller that week.'}</p>` : ''}
    <div class="ledger">${first.map(row).join('')}</div>${rest.length ? foldRow('fold:wayout:cover', 'week', 'c-muted', `${rest.length} more bills`, `to ${dshort(rest[rest.length - 1].due)}`, `<div class="ledger">${rest.map(row).join('')}</div>`) : ''}
    <p class="mut fs85">Priority when money is short: ${Object.entries(PRIO).map(([k, v]) => `${k} ${v}`).join(', ')}. Each bill’s is in its form (Money → Bills).</p></section>`;
}
/* ---------- extra money (a gift, a sale, a pay bigger than planned): never money to live on. It goes, in order, to the emergency fund it refills, what's owed back to the Bills Pocket and the Vault, then the card (Thiago, 20 Dec 2026) ---------- */
const WO_EXTRA_DAYS = 21;
function woExtra(){ return once('woExtra', () => {   // extra money in the last 3 weeks that hasn't gone anywhere yet, and where it goes
  const t = today(), a = iso(addDays(t, -WO_EXTRA_DAYS)), list = [];
  for (const m of S.moves) if (isAdd(m) && m.to === 'joint' && m.added.how !== 'refund' && m.date >= a) list.push({d: m.date, amt: num(m.amount), what: String(m.note || ADD_HOW[m.added.how] || 'money added').slice(0, 40)});
  for (const [wsI, wk] of Object.entries(S.weeks)) for (const who of ['thiago', 'rory']){ const am = (wk.amounts || {})[who], tr = (wk.transfers || {})[who];
    if (tr && am && has(am.a) && has(am.p) && num(am.a) > num(am.p) + .5){ const d = ((wk.transfersAt || {})[who] || iso(cardPayday(pd(wsI)))).slice(0, 10); if (d >= a) list.push({d, amt: woR(num(am.a) - num(am.p)), what: `${WHO_INC[who].name}’s pay, more than planned`}); } }
  if (!list.length) return null;
  const from = iso(addDays(pd(list.map(x => x.d).sort()[0]), -3)), got = woR(list.reduce((s2, x) => s2 + x.amt, 0));
  const sent = woR(S.moves.filter(m => m.from === 'joint' && !m.step && ['ef', 'bills', 'vaults', 'card', 'aib'].includes(m.to) && m.date >= from).reduce((s2, m) => s2 + num(m.amount), 0));   // moved on by hand since (a pay often lands a day or two before it's ticked): already placed
  const left = woR(got - sent); if (left < 1) return null;
  let rest = left; const plan = [];
  for (const [name, owe] of [['the emergency fund', efOwed()], ['the Bills Pocket', potOwed('bills').owe], ['the Vault', vaultGap()]]){ const x = woR(Math.min(rest, owe)); if (x >= .5){ plan.push({name, amt: x}); rest = woR(rest - x); } }
  if (rest >= .5) plan.push({name: (cardState() || {}).bal > 0 ? 'the AIB card' : 'the emergency fund', amt: rest});
  return {left, plan, what: list.map(x => `${x.what}, ${dshort(pd(x.d))}`).join('; ')};
}); }
/* ---------- the way out everywhere else: Today, To do, Check a purchase, Rory's report ---------- */
function woTodos(out){   // To do: ask Rory, start it once he said yes, a week going over
  if (!flow().configured || !essentialsKnown() || !S.canWrite) return;
  const q = woAsked(), A = woAnswer(q), N = woNow();
  { const C = woCover(), X = woPause(woState()); if (C.short.length) out.push({st: 'bad', txt: `${C.short[0].name} wouldn’t have all its money by ${dshort(C.short[0].by)}: ${money(C.short[0].short)} short. See Plan → Way out.`, to: 'wayout'});
    if (X && X.bills.length) out.push({st: 'warn', txt: `To keep the shop in the week of ${dshort(X.w.ws)}: pause ${X.bills.map(r => r.name).join(', ')} this time, with Rory.`, to: 'wayout'}); }
  { const X = woExtra(); if (X) out.push({st: 'warn', txt: `${money(X.left)} extra came in (${X.what}): ${X.plan.map(p => `${money(p.amt)} to ${p.name}`).join(', ')}. Extra money isn’t money to live on.`, to: 'transfers'}); }
  { const P = woPlan() ? woState() : null, R = P && P.live && !P.done ? woRoute() : null; if (R && R.pr && R.pr.payoff) out.push({st: 'warn', txt: `The route changed after a real emergency (${money(R.all)}): the card reaches €0 around ${dshort(R.pr.payoff)}${R.gap ? `, and from the week of ${dshort(R.from.ws)} the money to live on is up to ${money(R.gap)} less than the shop needs` : ''}. See Plan → Way out.`, to: 'wayout'}); }
  if (N && N.r.efIn - N.r.emerg > 1) out.push({st: 'warn', txt: `${money(woR(N.r.efIn - N.r.emerg))} came from the emergency fund this week: log what it paid as a real emergency, or put it back.`, to: 'spending'});
  if (woPlan()) return;
  if (A && A.answer === 'yes') out.push({st: 'warn', txt: `Rory said yes to the way out: start it. Nothing more on the card from then.`, act: 'woStart', id: '', btn: 'Start it'});
  else if (!q || (A && A.answer === 'no')){ const Y = woWhy(); if (Y && Y.gap > 0) out.push({st: 'warn', txt: `We spend about ${money(Y.gap)} a week more than stays, so the card never comes down. The way out fixes it in ${WO_STEPS} steps: ask Rory.`, to: 'wayout'}); }
}
function woCheck(c, price){   // Check a purchase: the card is frozen, and the week has a limit
  const N = woNow(); if (!N) return null;
  if (c.paidFrom === 'card') return {cls: 'bad', h: 'Stop. The card is frozen: our way out.', p: `Nothing goes on the AIB card any more. Pay it from the Joint inside this week’s limit (${money(Math.max(0, N.left))} left). A real emergency comes from the emergency fund; only what the fund can’t cover goes on the card, logged as a real emergency, and the way out shows what it costs.`, act: c.need === 'yes' ? 'log' : 'wish'};
  if (price > N.left + .005) return {cls: c.need === 'yes' ? 'warn' : 'bad', h: c.need === 'yes' ? 'It’s a need, but it goes over this week’s limit.' : 'Stop. It goes over this week’s limit.', p: `${money(Math.max(0, N.left))} is left to live on this week (step ${N.w.k} of ${N.P.W.steps}). Going over repeats the step. ${c.need === 'yes' ? 'If it can wait until Monday, wait.' : 'Put it on the wishlist.'}`, act: c.need === 'yes' ? 'log' : 'wish'};
  return null;
}
function woHeads(ws){   // Rory's report, the heads-up: the way out's week, in one line
  const P = woPlan() ? woState() : null, w = P && P.weeks.find(x => iso(x.ws) === iso(ws)); if (!w || !(w.past || w.now)) return [];
  if (w.past) return [w.clean ? {st: 'ok', i: '✓', t: `Way out: a clean week, step ${w.k} of ${P.W.steps}`} : {st: 'warn', i: '!', t: `Way out: step ${w.k} repeats (${w.slips.map(s => WO_SLIP[s]).join(', ')})`}];
  const left = woR(w.limit - w.real.spent);
  return [w.slips.length ? {st: 'warn', i: '!', t: `Way out: step ${w.k} repeats (${w.slips.map(s => WO_SLIP[s]).join(', ')})`} : {st: 'ok', i: '•', t: `Way out, step ${w.k} of ${P.W.steps}: ${m0(left)} left this week`}];
}
function woReport(ws, icon){   // Rory's report, the details: the way out's week, a tap away
  const P = woPlan() ? woState() : null, w = P && P.weeks.find(x => iso(x.ws) === iso(ws)); if (!w || !(w.past || w.now)) return null;
  const r = w.real, nx = P.weeks[P.weeks.indexOf(w) + 1];
  return {k: 'wayout', t: 'Our way out', s: `step ${w.k} of ${P.W.steps}`, bad: !!w.slips.length, body: `<div class="blist">
    <div class="brow">${icon(r.spent > w.limit + .005 ? 'bad' : 'ok')}<span><b>Bought ${m0(r.spent)} of the ${m0(w.limit)} limit</b><small>everything from shared money</small></span><i></i></div>
    <div class="brow">${icon(r.card > .005 ? 'bad' : 'ok')}<span><b>${r.card > .005 ? `${m0(r.card)} went on the card` : 'Nothing on the card'}</b><small>the card is frozen</small></span><i></i></div>
    ${r.emerg > .005 ? `<div class="brow">${icon('warn')}<span><b>${m0(r.emerg)} for a real emergency</b><small>${r.emergCard > .005 ? `${m0(r.emergCard)} of it on the card · ` : ''}not counted in the limit (rule 8)</small></span><i></i></div>` : ''}
    <div class="brow">${icon(r.nRaids ? 'bad' : 'ok')}<span><b>${r.nRaids ? 'A pot was opened by hand' : 'No pot opened by hand'}</b><small>the Bills Pocket and the Vault</small></span><i></i></div>
    <div class="brow">${icon('idle')}<span><b>${m0(w.card)} to the card this week</b><small>${nx ? `next: ${m0(nx.card)} to the card, ${m0(nx.limit)} to live on` : 'the last step'}</small></span><i></i></div></div>`};
}
/* ---------- the decision: ask Rory, start, stop ---------- */
async function woAction(a){
  if (!needDb()) return;
  const q = woAsked(), A = woAnswer(q), W = woPlan(), at = new Date().toISOString();
  if (a === 'woAsk'){
    const p = woProposal(), Q = {...p, ref: `wo-${p.start}`, asked: at}, f = woState(p).weeks[0];
    if (await planWrite({wayAsk: Q}, [])) await logChange('decision', `Asked Rory (the way out, ${Q.title}): nothing more on the AIB card; the first week ${money(f.limit)} to live on and ${money(f.card)} to the card, one step a week to ${money(Q.cardTo)} a week to the card.`, {wo: Q.ref, step: 'ask', short: `Thiago asks: the way out, ${Q.title}`});
    toast('Rory sees it at the top of his report'); render(); return;
  }
  if (a === 'woStart'){
    if (W || !q || !A || A.answer !== 'yes'){ toast('Only after Rory’s yes.'); return; }
    const p = woProposal(), start = q.start < p.start ? p.start : q.start, N = {ref: q.ref, start, steps: q.steps, cardTo: q.cardTo, title: q.title, agreedOn: iso(today()), at}, f = woState(N).weeks[0];
    if (await planWrite({wayOut: N}, [])) await logChange('decision', `Agreed by Thiago and Rory: the way out starts on ${dlong(pd(start))}. Nothing more goes on the AIB card. The first week has ${money(f.limit)} to live on and ${money(f.card)} to the card; each clean week moves one step, to ${money(N.cardTo)} a week to the card.`, {wo: N.ref, step: 'apply', rory: 'yes', short: `the way out, ${N.title}`});
    toast('The way out has started'); render(); return;
  }
  if (a === 'woStop'){
    const w = W ? woState().at : null;
    const P = W ? woState() : null, txt = !W ? '' : P.done ? `Closed the way out: every step is done. The card keeps ${money(num(st().cardWeekly))} a week until it’s at €0.` : `Stopped the way out at step ${w.k} of ${W.steps}. The card payment goes back to ${money(num(st().cardWeekly))} a week.`;
    if (await planWrite({wayOut: null, wayAsk: null}, [])) await logChange('decision', W ? txt : 'Undid: the question to Rory about the way out was taken back.', W ? {wo: W.ref, step: 'stop', tell: 'decided', short: 'The way out was stopped'} : {wo: q ? q.ref : ''});
    toast(W ? 'Stopped' : 'Taken back'); render();
  }
}
