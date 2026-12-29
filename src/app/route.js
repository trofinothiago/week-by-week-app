/* ==== the payday route: every transfer of the week in one order, what each one is for, and what's left to live on ==== */
/* the order (28 Dec 2026, with Thiago): the bills and what a pot is really short of for them, a bill's money on its way out of the Vault, the card, the emergency fund, and then the money to live on.
   A transfer can carry two things (the week's amount, and a top-up or a payback): one tap logs both, one undo takes both back. */
const eur0 = v => money(v).replace('.00', '');
const vaultGaps = () => once('vaultGaps', () => vaultBills().map(b => ({b, v: vaultStatus(b)})).filter(({v}) => v.next && v.atOut != null && v.weekly === 0 && v.atOut < v.amt - .005)   // Vault bills with no payday left before their money leaves, and not all of it there
  .map(({b, v}) => ({b, due: v.next, amt: woR(v.amt - v.atOut)})));
const vaultGap = () => woR(vaultGaps().reduce((t, g) => t + g.amt, 0));
const vaultFill = () => once('vaultFill', () => {   // the ones this week's money can really fill, the soonest first: what doesn't fit stays short, and To do says so
  const w = woPlan() ? woTrack().weeks.find(x => x.now) : null; if (!w) return [];
  let room = woR(w.limit - pocketFill(w.ws) + Math.min(woTaken(w.ws), pocketFill(w.ws)) - w.real.spent);
  return vaultGaps().slice().sort((a, b) => a.due - b.due).filter(g => { const fits = g.amt <= room + .005; if (fits) room = woR(room - g.amt); return fits; });
});
const vaultHeld = m => vaultFill().some(g => g.b.id === m.b.id) && cardPayday(weekStartOf(today())) > today();   // a Vault move that has to wait for payday: its money isn't all there yet
const stepExtras = (wsI, id) => S.moves.filter(m => m.step === `${wsI}:${id}`);   // what went out in the same transfer as a weekly step
function cardBack(ws){   // needs bought on the card this week that haven't been paid back: the week's limit already counted them, so their money is still in the Joint
  const inWk = x => inWeek(x.date || '', ws), sum = a => a.reduce((t, x) => t + num(x.amount), 0);
  const buys = sum(weekSpending(ws).filter(x => x.paidFrom === 'card' && x.kind === 'need' && !x.emergency)), refunds = sum(S.cardlog.filter(e => inWk(e) && e.type === 'refund'));
  return Math.max(0, woR(buys - refunds - sum(S.moves.filter(m => inWk(m) && m.from === 'joint' && m.to === 'card'))));
}
const routeName = R => R.ready ? 'today’s route' : `${fDay.format(R.day)}’s route`;
/* ---------- "I need money": what each account would cost, before anything moves ---------- */
function needPanel(){
  const f = S.f.need || (S.f.need = {amount: '', kind: 'need'}), amt = Math.round(num(f.amount) * 100) / 100, form = `<div class="form">${field('need', 'amount', 'How much do we need? (€)', {money: true, ph: '50.00', wide: true})}</div><div class="fld"><span class="label">What is it?</span>${seg('need', 'kind', [['need', 'A need'], ['want', 'A want'], ['urgent', 'An emergency']])}</div>`;
  if (!(amt > 0)) return `<section class="panel" id="needPanel">${form}<p class="mut fs90">Nothing moves here. It shows what taking the money from each account would cost.</p></section>`;
  const V = needAnswer(amt, f.kind);
  return `<section class="panel" id="needPanel">${form}<div class="verdict ${V.st}"><h3>${esc(V.h)}</h3><p>${esc(V.p)}</p></div>
    <h3>What each account would cost</h3><div class="ledger">${needCosts(amt, f.kind).map(c => noteRow(c.n, c.r, esc(c.t))).join('')}</div>
    <p class="mut fs90">If money has to move anyway, talk to Rory first, then log the move: To do keeps its way back until it’s done.</p>
    <div class="actions"><button class="btn" data-act="goMove">I moved money: log it</button></div></section>`;
}
function needAnswer(amt, kind){   // the cheapest honest answer: the Joint, waiting for payday, the wishlist or the emergency fund
  const N = woNow(), R = route(), J = accNow().joint, left = N ? weekLeft() : jointShow(weekStartOf(today())).v, here = J == null ? left : Math.min(left, J), nx = cardPayday(addDays(weekStartOf(today()), 7)), ef = accNow().ef || 0;
  if (kind === 'urgent') return ef >= amt ? {st: 'ok', h: 'The emergency fund pays it', p: `A real emergency is what it’s for (rule 8). It holds ${money(ef)}. Log what it paid as a real emergency.`} : {st: 'warn', h: `The emergency fund first: it has ${money(ef)}`, p: `The other ${money(amt - ef)} goes on the AIB card, logged as a real emergency. Ask first if it can be paid in parts without interest.`};
  if (kind === 'want') return {st: 'bad', h: 'It’s a want: it waits', p: 'No account opens for a want. Put it on the wishlist: over €20 it waits 48 hours and for Rory’s yes.'};
  if (here >= amt) return {st: 'ok', h: 'It’s already in the Joint', p: `${money(here)} is there to live on now. After this, ${money(here - amt)} is left until Sunday.`};
  if (R && !R.ready && R.left >= amt) return {st: 'ok', h: `Wait until ${fDay.format(R.day)}`, p: `After the route there is ${money(R.left)} to live on. Waiting costs nothing and touches no bill.`};
  const w = N && N.P.weeks.find(x => +x.ws === +addDays(weekStartOf(today()), 7)), next = w ? w.limit : 0, has = `This week has ${money(Math.max(0, left))} left to live on`;
  if (next >= amt) return {st: 'warn', h: `Wait until ${fWD.format(nx)} ${dshort(nx)}`, p: `${has}, less than this. The next one has about ${m0(next)}: after this, about ${m0(next - amt)} for the shop.`};
  return {st: 'bad', h: 'It’s more than one week can pay', p: `${has}${w ? `, the next one about ${m0(next)}, and the shop comes out of that too` : ''}. Ask if it can be paid in parts, or decide together what waits.`};
}
function needCosts(amt, kind){   // Bills Pocket, Vault, emergency fund and card: what taking this much would do to each
  const A = accNow(), a = pocketSim(), b = pocketSim({topUp: -amt}), pr = project(0), pc = project(0, null, undefined, -amt), wk = pr && pc && pr.payoff && pc.payoff ? Math.round(dayDiff(pr.payoff, pc.payoff) / 7) : 0;
  const nb = vaultBills().map(x => ({x, v: vaultStatus(x)})).filter(o => o.v.next).sort((p, q) => p.v.next - q.v.next)[0], efW = num(PL().efWeekly), sooner = b && b.first && (!a.first || b.first.d < a.first.d);
  return [
    {n: 'Bills Pocket', r: 'Rule 1', t: A.bills != null && A.bills < amt ? `It holds only ${money(A.bills)}.` : sooner ? `If it isn’t back in time, ${b.first.name} on ${dshort(b.first.d)} is ${money(b.first.short)} short.` : `Only bills leave it. It goes back on the next payday, out of the money to live on.`},
    {n: 'Vault', r: A.vaults != null && A.vaults < amt ? 'Not enough' : 'Rule 2', t: `It holds ${money(A.vaults || 0)}, and all of it is for bills${nb ? `: next, ${nb.x.name} on ${dshort(nb.v.next)}` : ''}.`},
    {n: 'Emergency fund', r: kind === 'urgent' ? 'What it’s for' : 'Rule 8', t: `${kind === 'urgent' ? '' : 'Only for a real emergency. '}${efW > 0 ? `About ${(k => `${k} week${k > 1 ? 's' : ''}`)(Math.max(1, Math.ceil(Math.min(amt, A.ef || 0) / efW)))} to refill at ${eur0(efW)} a week.` : 'Nothing refills it each week.'}`},
    {n: 'AIB card', r: kind === 'urgent' ? 'Last' : kind === 'want' ? 'Rule 3' : 'Repeats the step', t: pc && pc.payoff ? `€0 ${wk > 0 ? `about ${wk} week${wk > 1 ? 's' : ''} later` : 'about the same date'}, about ${money(Math.max(0, pc.interest - pr.interest))} more interest.` : 'It makes the debt bigger.'}];
}
function pocketFill(ws){   // what goes to the Bills Pocket on top of the week's amount: a dip ahead, or money taken from it by hand (rule 1), as far as the week can pay it
  const top = woPocketTop(ws); if (iso(ws) !== iso(weekStartOf(today())) || !(potOwed('bills').owe > .005) || ((S.weeks[iso(ws)] || {}).transfers || {}).bills) return top;
  const w = woPlan() ? woTrack().weeks.find(x => x.now) : null, room = w ? Math.max(0, woR(w.limit - w.real.spent + woTaken(ws))) : 0;
  return woR(top + Math.min(potOwed('bills').owe, Math.max(0, woR(room - top))));
}
const cardWhy = (base, back, w, part) => [base > .005 ? `${eur0(base)} is this week’s payment${w.minUp > .005 ? ' (with AIB’s 10%)' : ''}` : '', back > .005 ? `${eur0(back)} pays back ${part ? 'part of ' : ''}what we bought on it` : ''].filter(Boolean).join(', ');
function routeSteps(ws, day){   // this week's transfers in order: base is the week's own amount, extra what goes with it
  const wsI = iso(ws), tr = (S.weeks[wsI] || {}).transfers || {}, x = Object.fromEntries(stepsFor(ws).map(y => [y.id, y])), T = pocketNext(), late = !!T && !T.days.length, dip = tr.bills || late ? 0 : woPocketTop(ws), top = tr.bills ? 0 : woR(pocketFill(ws) - (late ? woPocketTop(ws) : 0)), out = [];
  const add = (id, from, to, base, extra, why, more = {}) => {
    const done = !!tr[id] && !(extra > .005), was = done ? woR(stepSent(wsI, x[id] || {id, amount: base}) + stepExtras(wsI, id).reduce((t, m) => t + num(m.amount), 0)) : 0;
    if (tr[id]) base = 0;
    if (done || base + extra > .005) out.push({id, wsI, from, to, base, extra, amt: done ? was : woR(base + extra), why: why.filter(Boolean).join(', '), done, ...more});
  };
  for (const who of ['rory', 'thiago']) if (x[who] && !tr[who]) add(who, WHO_INC[who].name, 'Joint', num(x[who].amount), 0, ['Confirm it when it lands'], {pay: true});
  if (x.bills) add('bills', 'Joint', 'Bills Pocket', num(x.bills.amount), top, [tr.bills ? '' : `${eur0(x.bills.amount)} for the bills`, dip ? `${eur0(dip)} so ${T.first.name} on ${dshort(T.first.d)} is covered` : '', top - dip > .005 ? `${eur0(top - dip)} back after it was taken by hand` : '']);
  const gaps = vaultFill();
  if (x.vaults) add('vaults', 'Joint', 'Vault', num(x.vaults.amount), woR(gaps.reduce((t, g) => t + g.amt, 0)), [tr.vaults ? '' : `${eur0(x.vaults.amount)} for the bills ahead`, ...gaps.map(g => `${eur0(g.amt)} still missing for ${g.b.name}`)], {gaps});
  for (const m of dueMoves(payFrom(), Math.max(0, dayDiff(payFrom(), day))).filter(m => m.b.vault && !m.abroad)){
    const done = moveDone(m); if (done && !inWeek(iso(m.sendBy), ws)) continue;
    out.push({id: m.id, wsI: m.w, from: 'Vault', to: m.toCard ? 'AIB card' : m.b.account === 'joint' ? 'Joint' : 'Bills Pocket', amt: m.amount, base: m.amount, extra: 0, why: `${m.b.name}, ${m.toCard ? 'charged' : 'due'} ${fWD.format(m.due)} ${dshort(m.due)}`, done, m});
  }
  const cs = cardState(), pay = weekCardPay(wsI), back = cardBack(ws), step = woCardFor(ws), w = woNow().w;
  if (pay && !(back > .005)) out.push({id: 'aib', wsI, from: 'Joint', to: 'AIB card', done: true, why: '', amt: woR(num(pay.amount) + stepExtras(wsI, 'aib').reduce((t, m) => t + num(m.amount), 0))});
  else if (cs && cs.bal > 0) out.push({id: 'aib', wsI, from: 'Joint', to: 'AIB card', base: pay ? 0 : step, extra: back, done: false, amt: woR((pay ? 0 : step) + back), why: cardWhy(pay ? 0 : step, back, w)});
  const br = brWeek(wsI), up = x.ef && !brTight() ? Math.max(0, woR(brFreed() - br - stepExtras(wsI, 'ef').reduce((t, m) => t + num(m.amount), 0))) : 0;   // the card is at €0: its money goes on to the fund, less what's set aside for Brazil
  if (x.ef) add('ef', 'Joint', 'Emergency fund', num(x.ef.amount), up, [tr.ef ? '' : up > .005 ? `${eur0(x.ef.amount)} every week` : 'Every week, for real emergencies', up > .005 ? `${eur0(up)} the card doesn’t need any more` : '']);
  if (br > .005) out.push({id: 'br', wsI, from: 'Joint', to: 'Set aside for Brazil', base: br, extra: 0, amt: br, why: 'It stays in the Joint: last of all, and only because home is right', done: !!brKeptNow(wsI)});
  { const T = brKeptNow(wsI) ? brTurn() : null; if (T && T.ready) out.push({id: 'brpay', wsI, from: 'Set aside', to: 'Brazil, by Wise', base: brCost(T.d), extra: 0, amt: brCost(T.d), why: `${T.d.name}, ${reais(T.d.price)}, in full`, done: false, go: 'brazil'}); }
  return out.filter(s => s.done || s.amt > .005);
}
const route = () => S.canWrite ? once('route', () => {   // null when there's nothing to move: Rory's view, no way out running, or this week's transfers are all done
  const N = woNow(); if (!N) return null;
  const t = today(), ws = weekStartOf(t), cp = cardPayday(ws), day = cp < t ? t : cp, steps = routeSteps(ws, day), todo = steps.filter(s => !s.done);
  const s0 = jointStart(), sum = a => woR(a.reduce((x, s) => x + s.amt, 0)), room = () => woR(s0.v + sum(todo.filter(s => s.pay)) - sum(todo.filter(s => s.from === 'Joint')) - N.w.jb - brKept());   // the Joint after the whole route
  const back = todo.find(s => s.id === 'aib' && s.extra > .005);
  if (back && s0.known){ const over = Math.min(back.extra, Math.max(0, Math.max(0, N.left) - room())); if (over > .005){ back.extra = woR(back.extra - over); back.amt = woR(back.amt - over); back.why = cardWhy(back.base, back.extra, N.w, true); } }   // only what isn't needed to live on, and never more than the Joint has
  const list = steps.filter(s => s.done || s.amt > .005); if (list.every(s => s.done)) return null;
  return {ws, day, ready: cp <= t, steps: list, next: list.find(s => !s.done), n: list.filter(s => !s.pay).length, nDone: list.filter(s => s.done).length, now: s0.known ? s0.v : null,
    start: s0.known ? woR(s0.v + sum(todo.filter(s => s.pay))) : null, left: s0.known ? Math.min(N.left, room()) : N.left, N};
}) : null;
const weekLeft = () => { const R = route(), N = woNow(), J = accNow().joint; return R ? R.left : N ? (J == null ? N.left : Math.min(N.left, woR(J - brKept()))) : null; };   // what's really left to live on: the week's limit, or the Joint's money when that's less
const inRoute = it => { const R = route(); return !!R && ((it.kind === 'step' && iso(it.ws) === iso(R.ws)) || (it.kind === 'card' && iso(it.ws) === iso(R.ws)) || (it.kind === 'move' && R.steps.some(s => s.id === it.m.id))); };   // a thing Pay would show on its own that's already in the route
const BENEFIT_STEP = 15;   // a gap this small between Setup and the official maximum is this year's rise not seen yet; a bigger one is a lower personal rate
function benefitRise(){   // the benefit is going up and Setup still has the old amount: no official page says which payment is the first, so what lands decides. The Sunday review moves the new rate into v once January starts, so both are looked at
  const ib = fact('illnessBenefit'), nx = ib.next && pd(ib.next.from) ? ib.next : null, v = num(nx ? nx.v : ib.v); if (nx && dayDiff(today(), pd(nx.from)) > 21) return null;
  const who = ['thiago', 'rory'].find(w => { const inc = num(st()[WHO_INC[w].inc]); return incType(w) === 'welfare' && payFreq(w) === 'weekly' && inc > 0 && (nx ? inc === num(ib.v) && v > inc : v > inc && v - inc <= BENEFIT_STEP); });
  return who ? {who, old: num(st()[WHO_INC[who].inc]), v, name: WHO_INC[who].name} : null;
}
async function benefitDone(){   // the first payment at the new amount has landed: Setup takes it, then the pay is confirmed at it, so it never counts as extra money
  const B = benefitRise(), R = route(), s = B && R && R.steps.find(x => x.id === B.who); if (!s || performance.now() < routeBusy || !needDb()) return;
  routeBusy = Infinity;
  try {
    await freezeTicked(['rory', 'thiago', 'bills']);
    const patch = {[WHO_INC[B.who].inc]: B.v, updatedAt: new Date().toISOString()};
    await S.db.doc('config/settings').update(patch); S.settings = {...st(), ...patch};
    await logChange('settings', `${B.name}’s income per week: ${money(B.old)} → ${money(B.v)} (the first payment at the new benefit rate landed)`);
    await stepSave(s.wsI, B.who, true);
  } catch (e) { writeErr(e); } finally { routeBusy = performance.now() + 600; }
}
function routeRow(R, s, i){
  const now = R.ready && s === R.next, key = `rt:${s.wsI}:${s.id}`, open = S.payOpen === key, B = now && s.pay ? benefitRise() : null, up = B && B.who === s.id ? B : null;
  return `<div class="rung ${s.done ? 'done' : now ? 'now' : 'later'}"><span class="rn">${s.done ? '✓' : i}</span><div><b>${esc(s.from)} → ${esc(s.to)}</b>${s.done ? '' : `<p>${esc(s.why)}</p>`}${now && s.go ? `<div class="ract"><button class="btn strong" data-act="tab" data-to="${s.go}">Open it</button></div>` : now ? `<div class="ract"><button class="btn strong" data-act="routeDone" data-id="${esc(s.id)}">✓ ${up ? '' : 'Done, '}${money(s.amt)} ${s.pay ? 'is in' : 'sent'}</button>${up ? `<button class="btn strong" data-act="benefitDone">✓ ${money(s.amt + up.v - up.old)} is in</button>` : ''}${s.m ? '' : `<button class="linkbtn" data-act="payOpen" data-k="${esc(key)}">${open ? 'Close' : 'A different amount'}</button>`}
    ${open ? `<div class="payform"><div class="form">${field('amt', key, 'Amount really sent (€)', {money: true, ph: s.amt.toFixed(2)})}</div><div class="actions"><button class="btn strong" data-act="routeDone" data-id="${esc(s.id)}" data-v="typed">Save this amount</button></div></div>` : ''}</div>` : ''}</div><span class="rw">${money(s.amt)}</span></div>`;
}
const benefitNote = B => `${B.name}’s benefit goes up to ${eur0(B.v)} in January. Don’t change it yet: on payday, tap the amount that really landed. When it’s ${eur0(B.v)}, the app updates itself.`;
function routeList(R){   // the steps and what's left: on Today, and in Week from payday on
  return `<div class="kv"><span>${R.ready && !R.steps.some(s => s.pay) ? 'In the Joint now' : 'In the Joint, once both pays are in'}</span><span>${R.start == null ? '—' : money(R.start)}</span></div>
    ${(B => B && R.steps.some(s => s.id === B.who) ? `<p class="mvnote warn">${esc(benefitNote(B))}</p>` : '')(benefitRise())}
    <div class="ladder route-l">${(k => R.steps.filter(s => R.ready || !s.pay).map(s => routeRow(R, s, s.pay ? '+' : ++k)).join(''))(0)}</div>
    <div class="rleft"><b>Left to live on</b><b class="${R.left < 0 ? 'neg' : ''}">${money(R.left)}</b><small>Until Sunday, for the shop, cigarettes and drinks.</small></div>`;
}
const routeTitle = R => capital(routeName(R));
const fDay = new Intl.DateTimeFormat('en-IE', {weekday: 'long'});
const routeCount = R => R.nDone ? `${R.nDone} of ${R.n} done` : `${R.n} transfers`;
function routePanel(){
  const R = route(); return R ? `<section class="panel" data-open="1"><header><h2>${routeTitle(R)}</h2><span class="mut fs85">${routeCount(R)}</span></header>${routeList(R)}</section>` : '';
}
let routeBusy = 0;   // while a transfer is being saved, and just after: a second tap in the same place would confirm the next one
async function routeDone(id, typed){
  if (performance.now() < routeBusy) return;
  routeBusy = Infinity; try { await routeSave(id, typed); } finally { routeBusy = performance.now() + 600; }
}
async function routeSave(id, typed){   // one tap: the week's own transfer first, then what went with it, each logged as what it is
  const R = route(), s = R && R.steps.find(x => x.id === id && !x.done); if (!s || !needDb()) return;
  if (s.m) return tickKey(s.wsI, s.id, true); if (s.go) return go(s.go);
  const key = `rt:${s.wsI}:${s.id}`, raw = typed ? String((S.f.amt || {})[key] ?? '').trim() : '', a = raw ? Math.round(num(raw) * 100) / 100 : s.amt;
  if (typed && !(a > 0)){ toast('Type the amount really sent.'); return; }
  if (s.id === 'br') return brKeep(s.wsI, a);
  let extra = Math.min(s.extra, Math.max(0, woR(a - s.base))); const base = woR(a - extra), docs = [], doc = more => ({date: iso(today()), from: 'joint', at: new Date().toISOString(), step: `${s.wsI}:${s.id}`, ...more});
  if (s.id === 'vaults') for (const g of s.gaps){ const x = woR(Math.min(extra, g.amt)); if (x > .005) docs.push(doc({to: 'vaults', amount: x, note: `What was missing for ${g.b.name}`, bill: g.b.id})); extra = woR(extra - x); }
  else if (extra > .005) docs.push(doc(s.id === 'bills' ? {to: 'bills', amount: extra, note: potOwed('bills').owe > .5 ? 'Back after it was taken by hand (rule 1)' : `So ${pocketNext().first.name} is covered`} : s.id === 'ef' ? {to: 'ef', amount: extra, note: 'The card doesn’t need it any more'} : {to: 'card', amount: extra, note: 'Pays back what we bought on the card this week'}));
  if (s.base > .005){
    if (s.id === 'aib') await cardWkSave(s.wsI, base);
    else { S.f.amt = {...(S.f.amt || {}), [`${s.wsI}.${s.id}`]: Math.abs(base - s.base) < .005 ? '' : String(base)}; await stepSave(s.wsI, s.id, false); }
    if (!((S.weeks[s.wsI] || {}).transfers || {})[s.id]) return;   // it wasn't saved: nothing else is logged
  }
  try { for (const d of docs) await moveWrite(d); if (S.f.amt) delete S.f.amt[key]; S.payOpen = null; toast('Done'); render(); } catch (e) { writeErr(e); }
}
