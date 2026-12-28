/* ==== the payday route: every transfer of the week in one order, what each one is for, and what's left to live on ==== */
/* the order (28 Dec 2026, with Thiago): the bills and what a pot is really short of for them, a bill's money on its way out of the Vault, the card, the emergency fund, and then the money to live on.
   A transfer can carry two things (the week's amount, and a top-up or a payback): one tap logs both, one undo takes both back. */
const eur0 = v => money(v).replace('.00', '');
const vaultGaps = () => once('vaultGaps', () => vaultBills().map(b => ({b, v: vaultStatus(b)})).filter(({v}) => v.next && v.atOut != null && v.weekly === 0 && v.atOut < v.amt - .005)   // Vault bills with no payday left before their money leaves, and not all of it there
  .map(({b, v}) => ({b, due: v.next, amt: woR(v.amt - v.atOut)})));
const vaultFill = () => once('vaultFill', () => {   // the ones this week's money can really fill, the soonest first: what doesn't fit stays short, and To do says so
  const w = woPlan() ? woTrack().weeks.find(x => x.now) : null; if (!w) return [];
  let room = woR(w.limit - woPocketTop(w.ws) - w.real.spent);
  return vaultGaps().slice().sort((a, b) => a.due - b.due).filter(g => { const fits = g.amt <= room + .005; if (fits) room = woR(room - g.amt); return fits; });
});
const vaultHeld = m => vaultFill().some(g => g.b.id === m.b.id) && cardPayday(weekStartOf(today())) > today();   // a Vault move that has to wait for payday: its money isn't all there yet
const stepExtras = (wsI, id) => S.moves.filter(m => m.step === `${wsI}:${id}`);   // what went out in the same transfer as a weekly step
function cardBack(ws){   // needs bought on the card this week that haven't been paid back: the week's limit already counted them, so their money is still in the Joint
  const inWk = x => inWeek(x.date || '', ws), sum = a => a.reduce((t, x) => t + num(x.amount), 0);
  const buys = sum(weekSpending(ws).filter(x => x.paidFrom === 'card' && x.kind === 'need' && !x.emergency)), refunds = sum(S.cardlog.filter(e => inWk(e) && e.type === 'refund'));
  return Math.max(0, woR(buys - refunds - sum(S.moves.filter(m => inWk(m) && m.from === 'joint' && m.to === 'card'))));
}
function routeSteps(ws, day){   // this week's transfers in order: base is the week's own amount, extra what goes with it
  const wsI = iso(ws), tr = (S.weeks[wsI] || {}).transfers || {}, x = Object.fromEntries(stepsFor(ws).map(y => [y.id, y])), T = pocketTop(), top = tr.bills ? 0 : woPocketTop(ws), out = [];
  const add = (id, from, to, base, extra, why, more = {}) => {
    const done = !!tr[id] && !(extra > .005), was = done ? woR(stepSent(wsI, x[id] || {id, amount: base}) + stepExtras(wsI, id).reduce((t, m) => t + num(m.amount), 0)) : 0;
    if (tr[id]) base = 0;
    if (done || base + extra > .005) out.push({id, wsI, from, to, base, extra, amt: done ? was : woR(base + extra), why: why.filter(Boolean).join(', '), done, ...more});
  };
  for (const who of ['rory', 'thiago']) if (x[who] && !tr[who]) add(who, WHO_INC[who].name, 'Joint', num(x[who].amount), 0, ['Confirm it when it lands'], {pay: true});
  if (x.bills) add('bills', 'Joint', 'Bills Pocket', num(x.bills.amount), top, [tr.bills ? '' : `${eur0(x.bills.amount)} for the bills`, top ? `${eur0(top)} so ${T.first.name} on ${dshort(T.first.d)} is covered` : '']);
  const gaps = vaultFill();
  if (x.vaults) add('vaults', 'Joint', 'Vault', num(x.vaults.amount), woR(gaps.reduce((t, g) => t + g.amt, 0)), [tr.vaults ? '' : `${eur0(x.vaults.amount)} for the bills ahead`, ...gaps.map(g => `${eur0(g.amt)} still missing for ${g.b.name}`)], {gaps});
  for (const m of dueMoves(payFrom(), Math.max(0, dayDiff(payFrom(), day))).filter(m => m.b.vault && !m.abroad)){
    const done = moveDone(m); if (done && !inWeek(iso(m.sendBy), ws)) continue;
    out.push({id: m.id, wsI: m.w, from: 'Vault', to: m.toCard ? 'AIB card' : m.b.account === 'joint' ? 'Joint' : 'Bills Pocket', amt: m.amount, base: m.amount, extra: 0, why: `${m.b.name}, ${m.toCard ? 'charged' : 'due'} ${fWD.format(m.due)} ${dshort(m.due)}`, done, m});
  }
  const cs = cardState(), pay = weekCardPay(wsI), back = cardBack(ws), step = woCardFor(ws), w = woNow().w;
  if (pay && !(back > .005)) out.push({id: 'aib', wsI, from: 'Joint', to: 'AIB card', done: true, why: '', amt: woR(num(pay.amount) + stepExtras(wsI, 'aib').reduce((t, m) => t + num(m.amount), 0))});
  else if (cs && cs.bal > 0) out.push({id: 'aib', wsI, from: 'Joint', to: 'AIB card', base: pay ? 0 : step, extra: back, done: false, amt: woR((pay ? 0 : step) + back),
    why: [pay ? '' : `${eur0(step)} is this week’s payment${w.minUp > .005 ? ' (with AIB’s 10%)' : ''}`, back ? `${eur0(back)} pays back what we bought on it` : ''].filter(Boolean).join(', ')});
  if (x.ef) add('ef', 'Joint', 'Emergency fund', num(x.ef.amount), 0, ['Every week, for real emergencies']);
  return out.filter(s => s.done || s.amt > .005);
}
const route = () => S.canWrite ? once('route', () => {   // null when there's nothing to move: Rory's view, no way out running, or this week's transfers are all done
  const N = woNow(); if (!N) return null;
  const t = today(), ws = weekStartOf(t), cp = cardPayday(ws), day = cp < t ? t : cp, steps = routeSteps(ws, day), todo = steps.filter(s => !s.done);
  if (!todo.length) return null;
  const s0 = jointStart(), sum = a => woR(a.reduce((x, s) => x + s.amt, 0)), room = () => woR(s0.v + sum(todo.filter(s => s.pay)) - sum(todo.filter(s => s.from === 'Joint')) - N.w.jb);   // the Joint after the whole route
  const back = todo.find(s => s.id === 'aib' && s.extra > .005);
  if (back && s0.known){ const over = Math.min(back.extra, Math.max(0, N.left - room())); if (over > .005){ back.extra = woR(back.extra - over); back.amt = woR(back.amt - over); back.why = back.why.replace(/, [^,]+$/, back.extra > .005 ? `, ${eur0(back.extra)} of what we bought on it` : ''); } }   // only what isn't needed to live on
  const list = steps.filter(s => s.done || s.amt > .005);
  return {ws, day, ready: cp <= t, steps: list, next: list.find(s => !s.done), n: list.filter(s => !s.pay).length, nDone: list.filter(s => s.done).length, now: s0.known ? s0.v : null,
    start: s0.known ? woR(s0.v + sum(todo.filter(s => s.pay))) : null, left: s0.known ? Math.min(N.left, room()) : N.left, N};
}) : null;
const inRoute = it => { const R = route(); return !!R && ((it.kind === 'step' && iso(it.ws) === iso(R.ws)) || (it.kind === 'card' && iso(it.ws) === iso(R.ws)) || (it.kind === 'move' && R.steps.some(s => s.id === it.m.id))); };   // a thing Pay would show on its own that's already in the route
function routeRow(R, s, i){
  const now = R.ready && s === R.next, key = `rt:${s.wsI}:${s.id}`, open = S.payOpen === key;
  return `<div class="rung ${s.done ? 'done' : now ? 'now' : 'later'}"><span class="rn">${s.done ? '✓' : i}</span><div><b>${esc(s.from)} → ${esc(s.to)}</b>${s.done ? '' : `<p>${esc(s.why)}</p>`}${now ? `<div class="ract"><button class="btn strong" data-act="routeDone" data-id="${esc(s.id)}">✓ Done, ${money(s.amt)} ${s.pay ? 'is in' : 'sent'}</button>${s.m ? '' : `<button class="linkbtn" data-act="payOpen" data-k="${esc(key)}">${open ? 'Close' : 'A different amount'}</button>`}
    ${open ? `<div class="payform"><div class="form">${field('amt', key, 'Amount really sent (€)', {money: true, ph: s.amt.toFixed(2)})}</div><div class="actions"><button class="btn strong" data-act="routeDone" data-id="${esc(s.id)}" data-v="typed">Save this amount</button></div></div>` : ''}</div>` : ''}</div><span class="rw">${money(s.amt)}</span></div>`;
}
function routeList(R){   // the steps and what's left: on Today, and in Week from payday on
  return `<div class="kv"><span>${R.ready && !R.steps.some(s => s.pay) ? 'In the Joint now' : 'In the Joint, once both pays are in'}</span><span>${R.start == null ? '—' : money(R.start)}</span></div>
    <div class="ladder route-l">${(k => R.steps.filter(s => R.ready || !s.pay).map(s => routeRow(R, s, s.pay ? '+' : ++k)).join(''))(0)}</div>
    <div class="rleft"><b>Left to live on</b><b class="${R.left < 0 ? 'neg' : ''}">${money(R.left)}</b><small>Until Sunday, for the shop, cigarettes and drinks.</small></div>`;
}
const routeTitle = R => R.ready ? 'Today’s route' : `${fDay.format(R.day)}’s route`;
const fDay = new Intl.DateTimeFormat('en-IE', {weekday: 'long'});
const routeCount = R => R.nDone ? `${R.nDone} of ${R.n} done` : `${R.n} transfers`;
function routePanel(){
  const R = route(); return R ? `<section class="panel" data-open="1"><header><h2>${routeTitle(R)}</h2><span class="mut fs85">${routeCount(R)}</span></header>${routeList(R)}</section>` : '';
}
async function routeDone(id, typed){   // one tap: the week's own transfer first, then what went with it, each logged as what it is
  const R = route(), s = R && R.steps.find(x => x.id === id && !x.done); if (!s || !needDb()) return;
  if (s.m) return tickKey(s.wsI, s.id, true);
  const key = `rt:${s.wsI}:${s.id}`, raw = typed ? String((S.f.amt || {})[key] ?? '').trim() : '', a = raw ? Math.round(num(raw) * 100) / 100 : s.amt;
  if (typed && !(a > 0)){ toast('Type the amount really sent.'); return; }
  let extra = Math.min(s.extra, Math.max(0, woR(a - s.base))); const base = woR(a - extra), docs = [], doc = more => ({date: iso(today()), from: 'joint', at: new Date().toISOString(), step: `${s.wsI}:${s.id}`, ...more});
  if (s.id === 'vaults') for (const g of s.gaps){ const x = woR(Math.min(extra, g.amt)); if (x > .005) docs.push(doc({to: 'vaults', amount: x, note: `What was missing for ${g.b.name}`, bill: g.b.id})); extra = woR(extra - x); }
  else if (extra > .005) docs.push(doc(s.id === 'bills' ? {to: 'bills', amount: extra, note: `So ${pocketTop().first.name} is covered`} : {to: 'card', amount: extra, note: 'Pays back what we bought on the card this week'}));
  if (s.base > .005){
    if (s.id === 'aib') await cardWkSave(s.wsI, base);
    else { S.f.amt = {...(S.f.amt || {}), [`${s.wsI}.${s.id}`]: Math.abs(base - s.base) < .005 ? '' : String(base)}; await stepSave(s.wsI, s.id, false); }
    if (!((S.weeks[s.wsI] || {}).transfers || {})[s.id]) return;   // it wasn't saved: nothing else is logged
  }
  try { for (const d of docs) await moveWrite(d); if (S.f.amt) delete S.f.amt[key]; S.payOpen = null; toast('Done'); render(); } catch (e) { writeErr(e); }
}
