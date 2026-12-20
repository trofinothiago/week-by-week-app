/* ==== the way out: from what we really spend down to what really stays, one step a week, with the card frozen ==== */
/* the rule (asked by Thiago, 20 Dec 2026): nothing more goes on the AIB card. Each week has a limit for everything we buy, from any account.
   A clean week (inside the limit, nothing on the card, no pot opened by hand) moves one step: a bit less to live on, the same bit more to the card.
   A slip repeats the step, it never starts over. The last step is the plan's own card payment, with what really stays in the Joint to live on. */
const WO_STEPS = 12;
const WO_LOOK = 8;   // weeks looked back at to show why we're stuck
const woPlan = () => (S.plan || {}).wayOut || null;   // {start, steps, cardTo, agreedOn, at} once both of us said yes
function woProposal(){   // the plan as it would start: the next week whose card payment isn't out yet, the agreed weekly card payment at the end
  const ws = weekStartOf(today()), started = !!weekCardPay(iso(ws)) || cardPayday(ws) < today();
  return {start: iso(started ? addDays(ws, 7) : ws), steps: WO_STEPS, cardTo: num(st().cardWeekly) || 100};
}
const woCap = () => { const fl = flow(); return fl.jointDay + fl.tC; };   // what stays in the Joint each week after the Bills Pocket, the Vault and the emergency fund
const woCard = (W, k) => Math.round(W.cardTo * k / W.steps);   // the card payment at step k
function woTopUp(ws){   // a one-off top-up the app asks for this week (a dip in the Bills Pocket ahead): it comes out of the week's money
  const T = pocketTop(); if (!T) return 0;
  const days = T.days.length > 1 ? T.days : [T.by];
  return days.some(d => inWeek(iso(d), ws)) ? (T.days.length > 1 ? T.each : T.amt) : 0;
}
function woWeek(ws){   // one week as it really went: everything bought from any account, what went on the card, the pots opened by hand
  const buys = weekSpending(ws), raids = S.moves.filter(m => inWeek(m.date || '', ws) && mvBreak(m));
  const sum = a => Math.round(a.reduce((t, x) => t + num(x.amount), 0) * 100) / 100;
  return {ws, spent: sum(buys), card: sum(buys.filter(x => x.paidFrom === 'card')), raids: sum(raids), nRaids: raids.length};
}
function woWhy(){ return once('woWhy', () => {   // why we're stuck: the last full weeks, everything bought against what stays, and the card in and out
  const cur = weekStartOf(today()), s0 = pd(st().startedOn), from0 = s0 ? weekStartOf(s0) : addDays(cur, -7 * WO_LOOK);
  const from = from0 > addDays(cur, -7 * WO_LOOK) ? from0 : addDays(cur, -7 * WO_LOOK), n = Math.round(dayDiff(from, cur) / 7);
  if (n < 2) return null;
  const weeks = Array.from({length: n}, (_, i) => woWeek(addDays(from, 7 * i))), a = iso(from), z = iso(addDays(cur, -1));
  const inR = e => (e.date || '') >= a && (e.date || '') <= z, r2 = v => Math.round(v * 100) / 100;
  const paid = r2(S.cardlog.filter(e => e.type === 'payment' && inR(e)).reduce((t, e) => t + num(e.amount), 0));
  const interest = r2(S.cardlog.filter(e => e.type === 'interest' && inR(e)).reduce((t, e) => t + num(e.amount), 0));
  const onCard = r2(weeks.reduce((t, w) => t + w.card, 0)), spent = r2(weeks.reduce((t, w) => t + w.spent, 0) / n);
  const fl = flow(), stays = fl.jointDay;
  return {n, from, weeks, spent, stays, gap: r2(spent - stays), paid, onCard, interest, moved: r2(onCard + interest - paid), raids: r2(weeks.reduce((t, w) => t + w.raids, 0))};
}); }
function woState(W0){ return once(`woState|${W0 ? JSON.stringify(W0) : ''}`, () => {   // every week of the plan: its step, its limit and, once it's over, whether it was clean
  const W = W0 || woPlan() || woProposal(), live = !W0 && !!woPlan(), cap = woCap(), t = today(), cur = weekStartOf(t);
  const need = essentialsLearned().amount, weeks = [];
  let k = 1, done = null;
  for (let ws = pd(W.start), i = 0; !done && i < 104; ws = addDays(ws, 7), i++){
    const card = woCard(W, k), topUp = ws >= cur ? woTopUp(ws) : 0, limit = Math.round((cap - card - topUp) * 100) / 100;
    const w = {ws, k, card, topUp, limit, past: live && ws < cur, now: live && iso(ws) === iso(cur), real: live && ws <= cur ? woWeek(ws) : null};
    if (w.past){ const r = w.real; w.slips = [r.spent > limit + .005 ? 'over' : '', r.card > .005 ? 'card' : '', r.nRaids ? 'pots' : ''].filter(Boolean); w.clean = !w.slips.length; }
    weeks.push(w);
    if (w.past && w.clean && w.k === W.steps) done = ws;   // a clean week at the last step: the way out is done, the card keeps its agreed payment
    if (!w.past && w.k >= W.steps) break;   // the weeks ahead: one per step left, each one assumed clean
    if (!w.past || w.clean) k = Math.min(W.steps, k + 1);
  }
  const at = live ? weeks.find(w => w.now) || weeks[weeks.length - 1] : weeks[0];
  return {W, live, cap, need, weeks, at, done, cleanN: weeks.filter(w => w.clean).length, slipN: weeks.filter(w => w.past && !w.clean).length,
    needFrom: need != null ? (weeks.find(w => cap - w.card < need - .005) || null) : null};   // a one-off top-up isn't a reason: only the step itself
}); }
function woCardFor(ws, W){   // the card payment a week asks for: the way out's step while it runs, the plan's weekly amount otherwise
  const P = W ? woState(W) : woPlan() ? woState() : null, wsI = iso(ws);
  if (!P || wsI < P.W.start) return num(st().cardWeekly);
  const w = P.weeks.find(x => iso(x.ws) === wsI);
  return w ? w.card : num(st().cardWeekly);
}
const woYears = w => w < 52 ? `${Math.ceil(w)} weeks` : `${(w / 52).toFixed(1).replace('.0', '')} years`;   // how long at a pace, in words
/* ---------- Plan → Way out ---------- */
const WO_SLIP = {over: 'over the limit', card: 'something went on the card', pots: 'a pot was opened by hand'};
function vWayOut(){
  const fl = flow();
  if (!fl.configured || !essentialsKnown()) return `<div class="stack"><section class="panel"><header><h2>Our way out</h2></header>${emptyBox('It needs both incomes in Settings and two weeks of purchases logged. Then it works out the steps from them.', 'goSetup', 'Open Settings')}</section></div>`;
  const P = woState(), Y = woWhy();
  return `<div class="stack">${woHeadPanel(P, Y)}${woStepsPanel(P)}${woWherePanel(P, Y)}${woHowPanel(P)}</div>`;
}
function woHeadPanel(P, Y){   // where we are: why we're stuck, or this week's step
  if (P.live){
    const w = P.at, r = w.real || woWeek(w.ws), left = Math.round((w.limit - r.spent) * 100) / 100;
    return `<section class="panel"><header><h2>Our way out</h2><span class="mut fs85">Step ${w.k} of ${P.W.steps}</span></header>
      <div class="bighead"><b class="${left < 0 ? 'neg' : ''}">${money(left)}</b><span>left to live on this week</span></div>
      <div class="ledger">${noteRow('This week’s limit', money(w.limit), `everything we buy, from any account${w.topUp ? ` · ${money(w.topUp)} of the week goes to the Bills Pocket` : ''}`)}
      ${noteRow('Bought so far', money(r.spent), r.card > .005 ? `<span class="neg">${money(r.card)} on the card</span>` : '')}${noteRow('To the card this week', money(w.card), w.k < P.W.steps ? `next step: ${money(woCard(P.W, w.k + 1))}` : 'the last step')}</div></section>`;
  }
  if (!Y) return '';
  return `<section class="panel"><header><h2>Why we’re stuck</h2><span class="mut fs85">The last ${Y.n} weeks</span></header>
    <p class="advice"><span class="label">${Y.moved > -Y.n * 20 ? 'The card hardly moves' : 'The card is coming down'}</span><span class="fw6">We paid ${money(Y.paid)} into it, and ${money(Y.onCard + Y.interest)} went back on it (purchases and interest).</span></p>
    <div class="ledger">${noteRow('We spend', `${money(Y.spent)} a week`, 'everything logged, from every account')}
    ${noteRow('What stays after the transfers', `${money(Y.stays)} a week`, `after the Bills Pocket ${m0(flow().tB)}, the Vault ${m0(flow().tV)}, the emergency fund ${m0(flow().tE)} and the card ${m0(flow().tC)}`)}
    ${noteRow('<b>The gap</b>', `<b class="neg">${money(Y.gap)} a week</b>`, `it came from the card${Y.raids > .005 ? `, the Vault and the Bills Pocket (${money(Y.raids)} taken by hand)` : ''}, so nothing gets paid off`)}</div></section>`;
}
function woStepRow(P, w, i){
  const cls = w.past ? (w.clean ? 'done' : 'slip') : w.now || (!P.live && i === 0) ? 'now' : 'later';
  const sub = [`${money(w.limit)} to live on`, w.topUp ? `${money(w.topUp)} to the Bills Pocket` : '', w.past && !w.clean ? w.slips.map(s => WO_SLIP[s]).join(', ') : ''].filter(Boolean).join(' · ');
  return `<div class="rung ${cls}"><span class="rn">${w.past && w.clean ? '✓' : w.k}</span><div><b>Week of ${dshort(w.ws)}</b><p>${esc(sub)}</p></div><span class="rw">${m0(w.card)} → card</span></div>`;
}
function woStepsPanel(P){   // the steps: a bit less to live on each week, the same bit more to the card
  const ws = P.weeks, i0 = Math.max(0, ws.indexOf(P.at) - 1), head = ws.slice(i0, i0 + 3), before = ws.slice(0, i0), after = ws.slice(i0 + 3);
  const fold = (k, list, t) => list.length ? foldRow(`fold:wayout:${k}`, 'steps', 'c-muted', t, `${dshort(list[0].ws)} – ${dshort(list[list.length - 1].ws)}`, `<div class="ladder">${list.map(w => woStepRow(P, w, ws.indexOf(w))).join('')}</div>`) : '';
  return `<section class="panel"><header><h2>The steps</h2><span class="mut fs85">${P.live ? `${P.cleanN} clean · ${P.slipN} repeated` : `${P.W.steps} weeks if each one is clean`}</span></header>
    <p class="mut fs90">Nothing more goes on the AIB card. Each clean week moves one step: about ${m0(woCard(P.W, 1))} less to live on, the same more to the card. A slip repeats the step; it never starts over.</p>
    ${fold('before', before, `${before.length} week${before.length > 1 ? 's' : ''} done`)}<div class="ladder">${head.map(w => woStepRow(P, w, ws.indexOf(w))).join('')}</div>${fold('after', after, `${after.length} more step${after.length > 1 ? 's' : ''}`)}</section>`;
}
function woWherePanel(P, Y){   // where it takes us: the card's €0 date with the steps, against the way we are now
  const pr = project(0, null, P.W), cs = cardState(), need = P.need;
  return `<section class="panel"><header><h2>Where it takes us</h2><span class="mono">${pr && pr.payoff ? `card €0 · ${esc(fMYL.format(pr.payoff))}` : ''}</span></header>
    <div class="chartwrap">${chartSVG(pr)}</div>
    <div class="ledger">${noteRow('AIB card at €0', pr && pr.payoff ? dlong(pr.payoff) : '—', pr ? `from ${money(cs ? cs.bal : 0)} today, about ${money(pr.interest)} interest on the way` : '')}
    ${Y && cs ? noteRow('The way we are now', Y.moved > -5 ? 'not going down' : `about ${woYears(cs.bal / (-Y.moved / Y.n))}`, `the card ${Y.moved > 0 ? 'went up' : 'went down'} ${money(Math.abs(Y.moved))} in the last ${Y.n} weeks`) : ''}
    ${need != null ? noteRow('The shop, cigarettes and drinks', `${money(need)} a week`, P.needFrom ? `from the week of ${dshort(P.needFrom.ws)} the money to live on is less than this: they have to cost less by then (drinks and takeaways first)` : 'every step leaves room for them') : ''}</div></section>`;
}
function woHowPanel(P){   // the rules of the way out, and who says yes
  return `<section class="panel"><header><h2>How it works</h2></header>
    <ol class="moves"><li class="idle"><span>The limit counts everything we buy, from the Joint, the card or a pot. The bills, the Vault and the emergency fund are paid first, as now.</span></li>
    <li class="idle"><span>A week is clean when it stays inside its limit, nothing goes on the card and no pot is opened by hand. Then the next week moves one step.</span></li>
    <li class="idle"><span>A slip only repeats the step. A real emergency is paid from the emergency fund (rule 8), never the card.</span></li>
    <li class="idle"><span>The last step pays the card ${money(P.W.cardTo)} a week, the amount we agreed, until it’s at €0.</span></li></ol>
    ${P.live ? `<p class="mut fs85">Agreed by both of us on ${dlong(pd(P.W.agreedOn))}.</p>` : '<p class="mut fs85">It starts only when Rory says yes from his own account.</p>'}</section>`;
}
