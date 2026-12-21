/* ==== Pay: only what is due now ==== */
/* ---------- Pay: only what is due now, so nothing gets paid by mistake ---------- */
const payFrom = () => { const t = today(), s0 = pd(st().startedOn), f = addDays(t, -14); return s0 && s0 > f ? s0 : f; };
const autoBill = b => ['bills', 'card'].includes(b.account) && !b.manual;   // direct debits and card charges take themselves; a bank transfer done by hand doesn't
const payLead = b => b.account === 'nubank' ? 3 : 0;   // Brazil bills are sent through Wise 3 days before they're due
const payOn = (b, d) => payLead(b) ? addDays(d, -payLead(b)) : billLeaves(b, d);   // the day a bill shows in Pay
function stepLive(x, ws){   // a Vault or emergency fund transfer only exists from the week its first bill or plan was set up
  const pdy = iso(cardPayday(ws));
  if (x.id === 'vaults' || x.id.startsWith('vault-')){ const vb = x.id === 'vaults' ? vaultBills() : vaultBills().filter(b => 'vault-' + b.id === x.id); return vb.some(b => !b.createdAt || String(b.createdAt).slice(0, 10) <= pdy); }
  if (x.id === 'ef'){ const on = (S.plan || {}).efOn; return !on || on <= pdy || num((S.plan || {}).efWeekly) > 0; }
  if (WHO_INC[x.id] && payFreq(x.id) !== 'weekly') return !!payDate(x.id, ws);   // a monthly or 2-weekly pay: only in the weeks it's paid
  return true;
}
const stepsFor = ws => transferSteps().filter(x => stepLive(x, ws));
function jointNow(){   // the Joint account right now, less what this week's transfers and Joint bills still need once the pays that haven't landed yet are in
  const t = today(), ws = weekStartOf(t), we = addDays(ws, 6), tr = ((S.weeks[iso(ws)] || {}).transfers) || {}, s0 = jointStart();
  if (!s0.known) return null;
  let pin = 0, pout = 0;
  for (const x of stepsFor(ws)){
    if (x.amount == null || tr[x.id]) continue;
    if (STEP_IN[x.id]) pin += x.amount; else if (x.fc === 'joint') pout += x.amount;
  }
  for (const x of accOut('joint', addDays(t, 1), we)) pout += x.amt;
  return {v: Math.round(Math.min(s0.v, s0.v + pin - pout) * 100) / 100, now: s0.v, pin, pout, pending: pin > .005 || pout > .005, when: cardPayday(ws)};
}
function jointShow(ws){   // the Joint tile: the money really in the Joint now; free = that money once the pays have landed and the transfers have gone, less what the shop, cigarettes and drinks still need this week
  const known = essentialsKnown(), plan = known ? freeLeft(ws) : jointLeft(ws);
  if (iso(ws) !== iso(weekStartOf(today()))) return {v: plan, after: plan, pending: false};
  const jn = jointNow(); if (!jn) return {v: plan, after: plan, pending: false};
  const r2 = x => Math.round(x * 100) / 100, still = known ? r2(jointLeft(ws) - plan) : 0;
  return {v: r2(jn.v - still), after: r2(jn.now + jn.pin - jn.pout - still), still, pending: jn.pending, when: jn.when, now: jn.now};
}
const jointWait = J => J.pending && J.after - J.v > .5;   // before the pays are in and the transfers have gone: show what is really in the Joint now, and what will be free after payday
function jointSub(J, fm, day){   // the line under the Joint tile (Today and Rory's report): what is free, and what the shop still needs this week
  const known = essentialsKnown(), free = v => v < -.005 ? `<b class="neg">${fm(-v)} short</b>` : `<b>${fm(v)}</b> free`;
  if (jointWait(J)) return known ? `${free(J.after)} after payday ${day}`.trim() : `<b>${fm(J.after)}</b> for the shop after payday ${day}`.trim();
  if (!known) return 'Shop, cigarettes and drinks first';
  if (J.now == null) return 'this week';
  return J.still > .005 ? `${free(J.v)} after ${fm(J.still)} for the shop` : `${free(J.v)} this week`;
}
function cardPayday(ws){   // the day both incomes are in that week (bank holidays included), when the shared transfers go
  const wk = ['rory', 'thiago'].filter(w => payFreq(w) === 'weekly'), who = wk.length ? wk : ['rory', 'thiago'];   // the weekly pays set the day; a monthly pay doesn't hold the week back
  const pays = who.map(w => payDate(w, ws)).filter(Boolean).map(x => x.d);
  return pays.length ? pays.sort((a, b) => b - a)[0] : addDays(ws, 4);   // no pay that week (monthly pay): the shared transfers still go on Friday, from what the Joint account holds
}
function payItems(from, to){   // bill payments whose pay day falls between from and to, paid or not
  const t = today(), out = [];
  for (const b of billsTimeline()){
    const lead = payLead(b);
    for (const d of occurrences(b, addDays(from, lead - 5), addDays(to, lead))){
      const on = payOn(b, d); if (on < from || on > to) continue;
      const wiseDone = lead ? wiseFor(b, d) : null;   // already sent from Money → Transfers
      out.push({key: `b:${b.id}:${iso(d)}`, kind: 'bill', b, d, on, name: occName(b, d), amount: occAmount(b, d), logged: histAt(b, d) || wiseDone || null, late: on < t});
    }
  }
  return out;
}
function payNow(){   // every payment whose day has come (from the system start, up to 14 days back), paid or not
  const t = today(), from = payFrom(), out = payItems(from, t).filter(x => x.logged || !autoBill(x.b) || x.b.variable || dayDiff(x.on, t) <= 2);   // a direct debit takes itself: it stays 3 days for a check, then drops off; one whose amount changes stays until its real amount is logged
  const ws = weekStartOf(t), cp = cardPayday(ws), cs = cardState(), s0 = st(), wkT = (S.weeks[iso(ws)] || {}).transfers || {};
  if (flow().configured) for (const wsX of [ws, addDays(ws, 7)]){   // this week's transfers from their payday, and next week's if a bank holiday brings the money into this week
    if (addDays(wsX, 6) < from) continue;
    const cpX = cardPayday(wsX), trX = (S.weeks[iso(wsX)] || {}).transfers || {};
    for (const x of stepsFor(wsX)){
      if (x.amount == null || (['aib', 'card'].includes(x.id) && num(s0.cardWeekly) > 0)) continue;   // the card row covers AIB savings
      const pdx = WHO_INC[x.id] ? payDate(x.id, wsX) : null, on = pdx ? pdx.d : cpX;
      if (on > t) continue;
      out.push({key: `s:${iso(wsX)}:${x.id}`, kind: 'step', x, ws: wsX, on, name: `${x.from} → ${x.to}${pdx && pdx.moved ? ` (early: ${pdx.why})` : ''}`, amount: x.amount, logged: trX[x.id] || null, late: on < t});
    }
  }
  for (const m of dueMoves(from, Math.max(0, dayDiff(from, t)))) if (!m.abroad) out.push({key: `m:${m.w}:${m.id}`, kind: 'move', m, on: m.sendBy, name: `${m.from} → ${m.to}`, amount: m.amount, logged: moveDone(m) || null, late: m.sendBy < t});
  const cc = cardCycles();
  if (cc && cs) for (const c of cc.list) if (c.D && c.D >= from && c.D >= addDays(t, -7) && c.D <= t){
    const k = 'stmt-' + iso(c.D), w = iso(weekStartOf(c.D)), paid = S.cardlog.filter(e => e.type === 'payment' && e.date > iso(c.S) && e.date <= iso(c.D)).reduce((a, e) => a + num(e.amount), 0);
    out.push({key: `x:${w}:${k}`, kind: 'stmt', c, w, k, on: c.D, name: 'AIB card statement', amount: null, paid, logged: ((S.weeks[w] || {}).transfers || {})[k] || null, late: c.D < t});
  }
  for (const wsX of [ws, addDays(ws, 7)]){ const cpX = cardPayday(wsX);
    if (woCardFor(wsX) > 0 && (!cs || cs.bal > 0 || weekCardPay(iso(wsX))) && cpX <= t && addDays(wsX, 6) >= from)
      out.push({key: 'card:' + iso(wsX), kind: 'card', ws: wsX, on: cpX, name: 'AIB credit card', amount: woCardFor(wsX), logged: weekCardPay(iso(wsX)), late: cpX < t}); }
  const ord = {step: 0, move: 1, card: 2, stmt: 3, bill: 4};
  return out.sort((a, b) => a.on - b.on || ord[a.kind] - ord[b.kind]);
}
const payToDo = () => payNow().filter(x => !x.logged);
function payNext(){   // the next day something will show up in Pay
  const t = today(), c = [];
  for (const b of activeBills()){ const on = occurrences(b, addDays(t, payLead(b) - 4), addDays(t, 400)).map(d => payOn(b, d)).find(d => d > t); if (on) c.push({on, name: b.name}); }
  const cp = cardPayday(weekStartOf(t)), cpN = cp > t ? cp : cardPayday(addDays(weekStartOf(t), 7));
  if (num(st().cardWeekly) > 0) c.push({on: cpN, name: 'AIB card weekly payment'});
  if (flow().configured){ for (const wsN of [weekStartOf(t), addDays(weekStartOf(t), 7)]){ const wkT = (S.weeks[iso(wsN)] || {}).transfers || {}; for (const id of ['rory', 'thiago']){ const p2 = payDate(id, wsN); if (p2 && p2.d > t && !wkT[id]) c.push({on: p2.d, name: `${id === 'rory' ? 'Rory' : 'Thiago'} → Joint${p2.moved ? ` (early: ${p2.why})` : ''}`}); } } }
  for (const m of dueMoves(addDays(t, 1), 60).filter(m => !m.abroad).slice(0, 1)) c.push({on: m.sendBy, name: `${m.from} → ${m.to}`});
  c.sort((a, b) => a.on - b.on);
  return c.length ? c.filter(x => +x.on === +c[0].on) : [];
}
const ppParse = key => { const i = key.lastIndexOf(':'); return {id: key.slice(2, i), due: key.slice(i + 1)}; };
const ppK = (id, due) => `${id}_${due.replace(/-/g, '')}`;
function payHow(it){
  const b = it.b;
  if (b.account === 'nubank') return `Send through Wise to Nubank${it.late ? '' : ' today'}. Due in Brazil ${fWD.format(it.d)} ${dshort(it.d)}.`;
  if (b.account === 'bills' && b.manual) return 'Pay it by bank transfer from the Bills Pocket, then confirm here.';
  if (chargeLeft(b, it.d, iso(it.d))) return `Due ${fWD.format(it.d)} ${dshort(it.d)}, ${holidayOn(it.d) ? 'a bank holiday' : 'a weekend'}. Tap the day it left in the bank app: the app learns when this bill is charged.`;
  if (b.account === 'bills') return 'Direct debit from the Bills Pocket. Check it went out at this amount.';
  if (b.account === 'card') return 'Charged to the AIB card. Check the amount in the AIB app.';
  if (b.account === 'joint') return 'Pay it from the Joint account.';
  return `Paid from ${ACC[b.account]?.short || 'a personal'} account.`;
}
function payRow(it){
  const t = today(), open = S.payOpen === it.key;
  const auto = ['card', 'step', 'stmt'].includes(it.kind) || (it.kind === 'bill' && autoBill(it.b));
  const when = !it.late ? 'today' : auto ? `since ${fWD.format(it.on)} ${dshort(it.on)}` : `<span class="neg">late · ${fWD.format(it.on)} ${dshort(it.on)}</span>`;
  if (it.kind === 'step' || it.kind === 'move' || it.kind === 'stmt') return `<div class="payrow${open ? ' open' : ''}"><div class="paymain"><div><b>${esc(it.kind === 'step' ? shortRoute(it.x.from, it.x.to) : it.kind === 'move' ? shortRoute(it.m.from, it.m.to) : it.name)}</b><small>${esc(it.kind === 'step' ? `${it.x.when}. ${it.x.id === 'rory' || it.x.id === 'thiago' ? 'Weekly transfer.' : 'Weekly transfer from the Joint account.'}` : it.kind === 'move' ? `${it.m.b.name} is due ${fWD.format(it.m.due)} ${dshort(it.m.due)}. ${it.m.toCard ? 'Send the Vault money to AIB savings and pay it off the card.' : 'Move it today, so the direct debit finds the money.'}` : (M => `Due today. Minimum ${money(M.min)}${M.real ? '' : ' (5% of the balance, an estimate)'}; paid since the statement of ${dshort(it.c.S)}: ${money(it.paid)}${it.paid >= M.min - .005 ? ' ✓' : `, ${money(M.min - it.paid)} still to pay`}. Check it in the AIB app.`)(cardMinFor(it.c)))}</small></div><div class="payr"><span class="mono">${it.amount != null ? money(it.amount) : ''}</span><small>${it.kind === 'stmt' && !it.late ? 'due today' : when}</small></div></div>
    ${S.canWrite ? confirmActs(it) : ''}${open && it.kind === 'step' ? `<div class="payform">${stepForm(iso(it.ws), it.x)}</div>` : ''}</div>`;
  if (it.kind === 'card') return `<div class="payrow"><div class="paymain"><div><b>AIB credit card</b><small>This week’s payment from AIB savings. Pay what you can.</small></div><div class="payr"><span class="mono">${money(it.amount)}</span><small>${when}</small></div></div>${S.canWrite ? `<div class="payform">${cardPayStep(iso(it.ws))}</div>` : ''}</div>`;
  const b = it.b, quick = !b.variable && b.account !== 'nubank';
  return `<div class="payrow${open ? ' open' : ''}"><div class="paymain"><div><b>${esc(b.name)}</b><small>${esc(payHow(it))}</small></div><div class="payr"><span class="mono">${b.variable ? '≈ ' : ''}${money(it.amount)}</span><small>${when}</small></div></div>
    ${S.canWrite ? `<div class="actions payacts">${quick ? payQuick(it) : ''}<button class="btn" data-act="payOpen" data-k="${esc(it.key)}">${open ? 'Close' : quick ? 'The amount was different' : b.account === 'nubank' ? 'Log the Wise transfer' : 'Enter the amount on the bill'}</button></div>` : ''}
    ${open ? `<div class="payform">${payForm(it)}</div>` : ''}</div>`;
}
function payQuick(it){   // ✓ Paid; a direct debit or card charge due on a weekend or bank holiday asks the day it left (one tap), so the money check is right and the app learns the bill
  const k = esc(it.key), nx = nextWorkingDay(it.d), btn = (d, txt) => `<button class="btn strong" data-act="ppQuick" data-k="${k}" data-v="${iso(d)}">${txt}</button>`;
  if (!chargeLeft(it.b, it.d, iso(it.d))) return btn(it.on, `✓ Paid ${money(it.amount)}`);
  return btn(it.d, `✓ Left ${fWD.format(it.d)} ${dshort(it.d)}`) + (nx <= today() ? btn(nx, `✓ Left ${fWD.format(nx)} ${dshort(nx)}`) : '');
}
function confirmActs(it){
  if (it.kind === 'step') return `<div class="actions payacts"><button class="btn strong" data-act="stepDone" data-w="${iso(it.ws)}" data-id="${esc(it.x.id)}">✓ Done, ${money(it.amount)} sent</button><button class="btn" data-act="payOpen" data-k="${esc(it.key)}">${S.payOpen === it.key ? 'Close' : 'A different amount was sent'}</button></div>`;
  if (it.kind === 'move') return `<div class="actions payacts"><button class="btn strong" data-act="tickKey" data-w="${it.m.w}" data-id="${esc(it.m.id)}" data-v="1">✓ Done, ${money(it.amount)} moved</button></div>`;
  return `<div class="actions payacts"><button class="btn strong" data-act="tickKey" data-w="${it.w}" data-id="${esc(it.k)}" data-v="1">✓ The minimum is covered</button><button class="btn" data-act="payOpen" data-k="extra">Paid extra to the card</button></div>`;
}
function stepForm(wsI, x){
  const key = `${wsI}.${x.id}`;
  return `<div class="form">${field('amt', key, 'Amount really sent (€)', {money: true, ph: num(x.amount).toFixed(2)})}</div>
    <div class="actions"><button class="btn strong" data-act="stepAmt" data-w="${wsI}" data-id="${esc(x.id)}">Save this amount</button></div>
    <p class="mut fs85">The Joint account, free money, the Vaults, the money check and Rory’s report all use the real amount.</p>`;
}
function payForm(it){
  const b = it.b, k = ppK(b.id, iso(it.d)), v = S.f.pp || {}, abroad = b.account === 'nubank';
  return `<div class="stack g10">
    <div class="form">${field('pp', `${k}_amount`, abroad ? 'Euros sent (€)' : b.variable ? 'Amount on the bill (€)' : 'Amount really paid (€)', {money: true, ph: it.amount.toFixed(2), hint: abroad ? 'Wise fee included' : ''})}${field('pp', `${k}_date`, 'Date it was paid', {type: 'date', dflt: iso(abroad ? today() : it.on)})}${abroad ? `${field('pp', `${k}_fee`, 'Wise fee (€)', {money: true, ph: '1.20'})}${field('pp', `${k}_brl`, 'Reais received (R$)', {money: true, ph: String(b.brlAmount || '')})}` : ''}</div>
    ${(d => byHand(b, it.d, d) ? outAsk('pp', `${k}_out`, d) : '')(v[`${k}_date`] || iso(abroad ? today() : it.on))}
    ${b.freq === 'instal' ? `<p class="mut fs88">Payment ${(instAt(b, it.d) || {}).k || '?'} of ${(instAt(b, it.d) || {}).n || '?'}. To change the total or the number of payments, edit the bill in Money → Bills.</p>` : !b.variable ? `<label class="chk"><input type="checkbox" data-f="pp.${k}_upd"${v[`${k}_upd`] ? ' checked' : ''}> From now on, this bill is this amount</label>` : '<p class="mut fs88">The estimate for the next one updates itself from the real bills.</p>'}
    ${formEnd(S.errAt === 'pp' + k, 'ppSave', abroad ? 'Log the transfer' : 'Save this amount', ` data-k="${esc(it.key)}"`)}</div>`;
}
async function ppSave(key, quick, left){   // left: the day it left, from Pay's one-tap buttons for a bill due on a weekend or bank holiday
  const {id, due} = ppParse(key), b = S.bills.find(x => x.id === id); if (!b) return;
  const d = pd(due), on = pd(left) || payOn(b, d), v = S.f.pp || {}, k = ppK(id, due), r2 = x => Math.round(num(x) * 100) / 100;
  const amt = r2(!quick && has(v[`${k}_amount`]) ? v[`${k}_amount`] : occAmount(b, d));
  const date = !quick && pd(v[`${k}_date`]) ? v[`${k}_date`] : iso(b.account === 'nubank' ? today() : on);
  S.errAt = 'pp' + k;
  if (!(amt > 0)) return (S.err = 'Enter the amount.', render());
  if (b.variable && quick) return (S.err = 'Enter the amount on the bill.', render());
  if (byHand(b, d, date) && dayCheck(date) && !v[`${k}_out`]){ S.payOpen = key; return (S.err = 'Say if it was already paid when that day’s money check was done.', render()); }
  if (!needDb()) return; S.err = '';
  try {
    const extra = {due}, lw = chargeLeft(b, d, date), out = outAt(b, d, date, v[`${k}_out`]); if (lw) extra.left = lw; if (out) extra.out = out;
    if (b.account === 'nubank'){ const wid = 'pp' + Date.now().toString(36); await S.db.doc('wise/' + wid).set({...(out ? {out} : {}), date, eur: amt, fee: r2(v[`${k}_fee`]), brl: r2(v[`${k}_brl`]), purpose: b.name, at: new Date().toISOString()}); extra.wiseId = wid; }
    if (b.variable){ S.f.vbf = {...(S.f.vbf || {}), [`${id}_amount`]: String(amt), [`${id}_date`]: date}; await varLog(id, extra); }
    else {
      const old = histAt(b, d), ix = b.freq === 'instal' ? instAt(b, d) : null, plan = ix ? ix.amount : num(b.amount);   // a payment of a plan is planned at its own instalment
      const hist = billHist(b).filter(x => x !== old).concat([{date, amount: amt, planned: plan, ...extra, at: new Date().toISOString()}]).sort((x, y) => x.date.localeCompare(y.date));
      const patch = {history: hist, updatedAt: new Date().toISOString()}, learn = chargeLearned(b, hist); if (v[`${k}_upd`] && !ix && amt !== num(b.amount)) patch.amount = amt; if (learn) patch.charge = learn;
      await S.db.doc('bills/' + id).update(patch);
      if (learn) await chargeLog(b, learn);
      await logChange('bill', `Paid ${occName(b, d)}: ${money(amt)} on ${dshort(pd(date))}${Math.abs(amt - plan) >= .005 ? ` (the bill says ${money(plan)}${patch.amount ? '; updated to the new amount from now on' : '; one-off'})` : ''}`);
    }
    if (b.vault){   // the bill was paid, so its Vault money was moved: tick that too
      const mv = dueMoves(addDays(d, -10), 14).find(m => m.b.id === b.id && iso(m.due) === due);
      if (mv && !moveDone(mv)){ await weekUpdate(mv.w, {transfers: {[mv.id]: true}}, true); if (b.account !== 'nubank') await logChange('transfer', `Done automatically: ${mv.from} → ${mv.to} ${money(mv.amount)} for ${b.name} (the bill was paid)`); }
    }
    if (b.account === 'nubank') await logChange('transfer', `Sent ${money(amt)} to Nubank via Wise for ${b.name}${num(v[`${k}_brl`]) ? `, ${reais(r2(v[`${k}_brl`]))} received` : ''}${num(v[`${k}_fee`]) ? `, fee ${money(r2(v[`${k}_fee`]))}` : ''}`);
    for (const x of Object.keys(v)) if (x.startsWith(k + '_')) delete v[x];
    S.payOpen = null; toast(`${occName(b, d)}: ${money(amt)} paid`); render();
  } catch (e) { writeErr(e); }
}
async function ppUndo(id, at){
  const b = S.bills.find(x => x.id === id); if (!b || !needDb()) return;
  const h = (b.history || []).find(x => x.at === at); if (!h) return;
  const hist = (b.history || []).filter(x => x !== h), patch = {history: hist, updatedAt: new Date().toISOString()};
  if (b.variable){ const after = {...b, history: hist}; patch.amount = varEstimate(after, nextDue(after)).est; if (id === EN().billId && enOn()) patch.anchor = iso(enTarget(after).on); }
  try {
    await S.db.doc('bills/' + id).update(patch);
    if (h.wiseId && S.wise.some(w => w.id === h.wiseId)) await S.db.doc('wise/' + h.wiseId).delete();
    await logChange('bill', `Undid the payment of ${b.name}: ${money(h.amount)} on ${dshort(pd(h.date))}`);
    toast('Undone'); render();
  } catch (e) { writeErr(e); }
}
/* weekly averages */
function weekTotals(ws){
  const we = addDays(ws, 6), sp = weekSpending(ws);
  let bills = 0;
  for (const it of billsInRange(ws, we)){ // cash that left for bills and debts; anything charged to the card is paid later by the card payments
    if (it.due || it.card || (it.b && it.b.account === 'card')) continue;
    if (it.kl && (it.kl.p ? it.kl.p.paidFrom || 'card' : 'card') === 'card') continue;
    if (it.ln && it.ln.l && it.ln.l.paidFrom === 'card') continue;
    bills += itemAmt(it); }
  const card = S.cardlog.filter(e => e.type === 'payment' && (e.weekly === iso(ws) || (!e.weekly && inWeek(e.date || '', ws)))).reduce((t, e) => t + num(e.amount), 0);
  const cats = {}; sp.forEach(x => { const c = x.kind === 'unknown' ? 'Unexplained' : x.cat || 'Other'; cats[c] = (cats[c] || 0) + num(x.amount); });
  return {ws, spend: sumAmt(sp), bills, card, cats, n: sp.length};
}
function weekHistory(n){ return once(`weekHistory|${n}`, () => {
  const cur = weekStartOf(today()), from = pd(st().startedOn) ? weekStartOf(pd(st().startedOn)) : addDays(cur, -7 * (n - 1));
  const out = []; for (let w = from > addDays(cur, -7 * (n - 1)) ? from : addDays(cur, -7 * (n - 1)); w <= cur; w = addDays(w, 7)) out.push({...weekTotals(w), cur: iso(w) === iso(cur)});
  return out;
}); }
function weekAvgs(){
  const hist = weekHistory(8), done = hist.filter(x => !x.cur), base = done.length ? done : hist, n = base.length || 1;
  const avg = k => base.reduce((t, x) => t + x[k], 0) / n, cats = {};
  base.forEach(x => Object.entries(x.cats).forEach(([c, v]) => { cats[c] = (cats[c] || 0) + v / n; }));
  return {hist, n: base.length, partial: !done.length, spend: avg('spend'), bills: avg('bills'), card: avg('card'), cats};
}
function weekColsSVG(hist, C){
  const W = chartW(680), H = 210, L = 50, R = 8, T = 16, B = 28, n = hist.length, slot = (W - L - R) / Math.max(1, n), bw = Math.min(18, slot / 4);
  const keys = [['spend', C.s1], ['bills', C.s2], ['card', C.s3]], max = Math.max(1, ...hist.flatMap(h => keys.map(([k]) => h[k])));
  const hi = niceUp(max), y = v => T + (H - T - B) * (1 - v / hi);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Purchases, bills and card payments per week">
    ${yGrid([0, hi / 2, hi], y, L, W, R, {C, dx: 8, fs: 12, fmt: shortMoney})}
    ${hist.map((h, i) => { const cx = L + slot * i + slot / 2; return `<g><title>${esc(weekLabel(h.ws))}: purchases ${esc(money(h.spend))}, bills and debts ${esc(money(h.bills))}, card ${esc(money(h.card))}</title>${keys.map(([k, c], j) => { const x0 = cx - 1.5 * bw - 2 + j * (bw + 2), v = h[k], top = y(v); return v > 0 ? `<rect x="${x0.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, y(0) - top).toFixed(1)}" rx="3" fill="${c}"${h.cur ? ' fill-opacity=".6"' : ''}/>` : ''; }).join('')}${narrowScreen() && (n - 1 - i) % 2 ? '' : monoText(cx.toFixed(1), H - 8, esc(dshort(h.ws)), C.muted, {anchor: 'middle'})}</g>`; }).join('')}
  </svg>`;
}
function loggedThisWeek(){
  const ws = weekStartOf(today()), rows = [], ed = S.canWrite;
  S.cardlog.filter(e => e.type === 'payment' && (e.weekly === iso(ws) || (!e.weekly && inWeek(e.date || '', ws)))).forEach(e => rows.push({d: e.date, n: 'AIB card', s: e.weekly ? 'weekly payment' : e.note || 'extra payment', a: num(e.amount),
    undo: !ed ? '' : e.weekly ? `<button class="linkbtn" data-act="cardWkDel" data-w="${esc(e.weekly)}">Undo</button>` : `<button class="linkbtn" data-act="cardDel" data-id="${esc(e.id)}">Undo</button>`}));
  activeBills().forEach(b => (b.history || []).filter(h => pd(h.date) && inWeek(h.date, ws)).forEach(h => rows.push({d: h.date, n: occName(b, pd(h.due || h.date)), a: num(h.amount), s: b.account === 'nubank' ? 'via Wise' : '',
    undo: ed && h.at ? `<button class="linkbtn" data-act="ppUndo" data-id="${esc(b.id)}" data-at="${esc(h.at)}">Undo</button>` : ''})));
  S.wise.filter(w => inWeek(w.date || '', ws) && !activeBills().some(b => (b.history || []).some(h => h.wiseId === w.id))).forEach(w => rows.push({d: w.date, n: 'Wise → Nubank', s: w.purpose, a: num(w.eur), undo: ''}));
  { const w = S.weeks[iso(ws)] || {}, tr = w.transfers || {}, at = w.transfersAt || {};
    for (const x of transferSteps().filter(y => tr[y.id] && y.amount != null && !(['aib', 'card'].includes(y.id) && weekCardPay(iso(ws))))) rows.push({d: (at[x.id] || iso(cardPayday(ws))).slice(0, 10), n: shortRoute(x.from, x.to.split(' · ')[0]), s: x.to.split(' · ')[1], a: stepSent(iso(ws), x), undo: ed ? `<button class="linkbtn" data-act="tickKey" data-w="${iso(ws)}" data-id="${esc(x.id)}" data-v="0">Undo</button>` : ''}); }
  for (const m of movesIn(ws, addDays(ws, 6))) rows.push({d: m.date, n: mvRoute(m), s: `${m.note ? `${m.note} · ` : ''}by hand`, a: num(m.amount), undo: ed ? `<button class="linkbtn" data-act="mvUndo" data-id="${esc(m.id)}">Undo</button>` : ''});
  for (const m of dueMoves(addDays(ws, -3), 12).filter(m => !m.abroad && inWeek(iso(m.sendBy), ws) && ((S.weeks[m.w] || {}).transfers || {})[m.id])) rows.push({d: iso(m.sendBy), n: shortRoute(m.from, m.to), s: m.b.name, a: m.amount, undo: ed ? `<button class="linkbtn" data-act="tickKey" data-w="${m.w}" data-id="${esc(m.id)}" data-v="0">Undo</button>` : ''});
  if (!rows.length) return '';
  rows.sort((x, y) => x.d.localeCompare(y.d));
  return `<h3>Done this week</h3><div class="paidlist">${rows.map(r => `<div><span>✓</span><span>${esc(r.n)}<small>${esc(dshort(pd(r.d)))}${r.s ? ` · ${esc(r.s)}` : ''}</small></span><span class="mono">${money(r.a)}</span><span>${r.undo}</span></div>`).join('')}</div>`;
}
function vPay(){
  const t = today(), C = RC_LIVE, all = payNow(), todo = all.filter(x => !x.logged), nx = payNext();
  const extraOpen = S.payOpen === 'extra';
  const extra = S.canWrite ? `<details class="payextra"${extraOpen || S.payOpen === 'early' ? ' open' : ''}><summary>Paid something that isn’t listed here?</summary>
      ${[['payOpen" data-k="extra', 'Extra payment to the card'], ['todayOpen" data-v="log', 'It was a purchase'], ['goMove', 'I moved money between accounts'], ['payOpen" data-k="early', 'A bill, paid early']].map(([act, l]) => `<button type="button" class="ios-row bare" data-act="${act}"><span class="txt">${l}</span><span class="end">${ico('chev')}</span></button>`).join('')}${S.payOpen === 'early' ? payEarlyForm() : ''}
      ${extraOpen ? `<div class="payform"><div class="form">${field('pay', 'amount', 'Extra payment to the card (€)', {money: true, ph: '400'})}${field('pay', 'date', 'Date', {type: 'date'})}${field('pay', 'note', 'What was it', {ph: 'Money from a sale'})}</div>${errLine(!String(S.errAt || '').startsWith('pp'))}<div class="actions"><button class="btn strong" data-act="cardPay" data-type="payment">Log extra payment</button></div></div>` : ''}</details>` : '';
  const A = weekAvgs(), cur = A.hist[A.hist.length - 1] || {spend: 0, bills: 0, card: 0}, vs = (now, avg) => A.partial ? '' : avg > 0 ? `<span class="${now > avg * 1.1 ? 'neg' : now < avg * .9 ? 'pos' : 'mut'}">${now > avg ? '▲' : '▼'} ${money(Math.abs(now - avg)).replace('.00', '')} vs average</span>` : '<span class="mut">no average yet</span>';
  const avgPanel = `<section class="panel"><header><h2>Our weekly averages</h2><span class="mut fs85">${A.partial ? 'From this week only. Averages settle after a few weeks.' : `Average of the last ${A.n} full week${A.n === 1 ? '' : 's'}`}</span></header>
    <div class="gtiles three">
      <div class="gt"><span class="label"><i class="sw sq" style="background:${C.s1}"></i>Purchases</span><b>${money(A.spend).replace('.00', '')}</b><small>a week · this week ${money(cur.spend).replace('.00', '')} ${vs(cur.spend, A.spend)}</small></div>
      <div class="gt"><span class="label"><i class="sw sq" style="background:${C.s2}"></i>Bills and debts</span><b>${money(A.bills).replace('.00', '')}</b><small>a week · this week ${money(cur.bills).replace('.00', '')}</small></div>
      <div class="gt"><span class="label"><i class="sw sq" style="background:${C.s3}"></i>Card payments</span><b>${money(A.card).replace('.00', '')}</b><small>a week · plan ${money(woCardFor(weekStartOf(today()))).replace('.00', '')}</small></div></div>
    ${A.hist.length >= 2 ? `<div class="chartwrap">${weekColsSVG(A.hist, C)}</div>
    <div class="ckey"><span><i class="sw" style="background:${C.s1}"></i>Purchases</span><span><i class="sw" style="background:${C.s2}"></i>Bills and debts</span><span><i class="sw" style="background:${C.s3}"></i>Card payments</span><span class="mut">Faded: this week so far</span></div>` : ''}
    <h3>Purchases per week, by category</h3>${hbarsHTML(Object.entries(A.cats).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => ({label: k, v, c: C.s1})), {empty: 'No purchases yet.'})}</section>`;
  const nextLine = nx.length ? `<p class="mut paynext">Next: ${nx.map(x => esc(x.name)).join(', ')} · ${dayDiff(t, nx[0].on) === 1 ? 'tomorrow' : `${fWD.format(nx[0].on)} ${dshort(nx[0].on)}`}</p>` : '';
  return `<div class="stack">
    <section class="panel"><header><h2>To do today</h2><span class="mut fs85">Each thing shows on its day</span></header>
      ${todo.length ? `<div class="paylist">${todo.map(payRow).join('')}</div>` : `<div class="payclear"><b>✓ Nothing to pay or move today.</b></div>`}
      ${nextLine}
      ${loggedThisWeek()}
      ${extra}</section>
    ${avgPanel}</div>`;
}
