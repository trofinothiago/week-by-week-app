/* ==== the old debts in Brazil: always in second place, paid only from money the card no longer needs ==== */
/* The rule (Thiago and Rory, 29 Dec 2026): Ireland first, always. Nothing is owed a date here, so nothing goes out until every bill is covered, the card is at €0, the starter fund is full and the weeks are steady.
   Each debt is paid at once, never in parts, one at a time, and the next one waits for the last one's discharge letter.
   collection brazil: {name, owner, product, from, was, price, priceOn, plan (false: apart from the plan), checks {mine, court, owner, whole}, inCourt, paid {date, eur, brl, wiseId}, letter}; config/brazil: {agreed {on, said}, rate {v, on, fix, pct}, kept {Monday: €}} */
const BR_CHECKS = [['mine', 'It’s really Thiago’s', 'He recognises the shop or the bank, and the year'], ['court', 'No court case, no protest', 'jus.br and pesquisaprotesto.com.br'], ['owner', 'Who owns it today', 'Name and CNPJ, from the company itself'], ['whole', 'The price closes the whole debt', 'In writing, before paying']];
const BR_FRESH = 14, BR_AHEAD = 42;   // days an offer's price counts as looked at; days before its turn that To do asks for the checks
const brCfg = () => S.brazilCfg || {}, brHas = () => S.brazil.length > 0;
const brEur = brl => { const r = brCfg().rate || {}, v = num(r.v); return v > 0 ? Math.ceil((num(brl) / v + num(r.fix)) / (1 - num(r.pct) / 100) * 100) / 100 : 0; };   // what it really costs to send: the rate and Wise's fee, from our own transfers
const brCost = d => d.paid ? num(d.paid.eur) : brEur(d.price);
const brSmall = () => once('brSmall', () => S.brazil.filter(d => d.plan !== false).sort((a, b) => num(a.price) - num(b.price) || String(a.from).localeCompare(String(b.from)) || a.id.localeCompare(b.id)));   // the ones in the plan, the smallest first
const brLeft = () => brSmall().filter(d => !d.paid && !d.inCourt);
const brChecked = d => !d.inCourt && BR_CHECKS.every(([k]) => (d.checks || {})[k]);
const brFreshPrice = d => { const p = pd(d.priceOn); return !!p && dayDiff(p, today()) <= BR_FRESH; };
const brKept = () => woR(Math.max(0, Object.values(brCfg().kept || {}).reduce((t, v) => t + num(v), 0) - S.wise.filter(w => w.debt).reduce((t, w) => t + num(w.eur), 0)));   // our money in the Joint already set aside for them
const brToKeep = () => woR(Math.max(0, brLeft().reduce((t, d) => t + brCost(d), 0) - brKept()));
const brShare = free => { const n = brLeft().length; return n && free > 0 ? woR(Math.min(free, Math.ceil(brToKeep() / n), brToKeep())) : 0; };   // the same amount each payday, so the two big ones find their money
const brFreed = () => { const cs = cardState(), s = num(st().cardWeekly); return !(cs && cs.bal > 0) && s > 0 ? woCardFor(weekStartOf(today())) : 0; };   // the weekly money the card doesn't need any more
const brTight = () => { const N = woNow(), need = essentialsLearned().amount; return !!N && need != null && N.w.limit < need - .005; };   // a week that leaves less than the shop, cigarettes and drinks need gives nothing away
function brGates(){ return once('brGates', () => {   // everything that has to be true first, looked at again after every entry
  const P = planState(), C = woCover(), cs = cardState(), owed = efOwed(), T = P.T, L = trendLight(trendData(), signals()), bad = P.base.find(b => !b.ok), next = brLeft()[0];
  return [
    {k: 'bills', ok: !C.short.length && !(potOwed('bills').owe > .5), t: 'Every bill covered', s: C.short.length ? `${C.short[0].name} is ${money(C.short[0].short)} short` : potOwed('bills').owe > .5 ? `${money(potOwed('bills').owe)} to go back to the Bills Pocket first` : `For the next ${WO_COVER_WEEKS} weeks`},
    {k: 'card', ok: !(cs && cs.bal > 0), t: 'AIB card at €0', s: cs && cs.bal > 0 ? `${money(cs.bal)} to go${P.sim.cardOff ? ` · around ${dlong(P.sim.cardOff)}` : ' · no date at this pace'}` : 'Nothing owed on it'},
    {k: 'fund', ok: P.done.starter && !(owed > .5), t: `Starter fund, ${m0(T.starter)}`, s: owed > .5 ? `It was used: ${money(owed)} goes back first` : `${money(P.ef)} now${!P.done.starter && P.sim.starterAt ? ` · around ${dlong(P.sim.starterAt)}` : ''}`},
    {k: 'steady', ok: P.done.base && L.st !== 'bad' && !brTight(), t: 'Our weeks are steady', s: brTight() ? 'This week leaves less than the shop needs' : bad ? `Still missing: ${bad.t.replace(/^./, c => c.toLowerCase())}` : L.st === 'bad' ? 'Our money is going the wrong way now' : 'The plan fits, and we’re going the right way'},
    {k: 'rory', ok: !!brCfg().agreed, t: 'Rory’s yes', s: brCfg().agreed ? `Agreed on ${dlong(pd(brCfg().agreed.on))}` : 'Not asked yet'},
    {k: 'check', ok: !!next && brChecked(next), t: 'The next debt is checked', s: next ? `${next.name}: ${BR_CHECKS.filter(([k]) => (next.checks || {})[k]).length} of ${BR_CHECKS.length} checks done` : 'Nothing left to check'}];
}); }
const brMoneyOk = () => brGates().filter(g => g.k !== 'check').every(g => g.ok);   // money can be set aside: only the paying waits for the debt's own checks
const brKeptNow = wsI => num((brCfg().kept || {})[wsI]);
const brWeek = wsI => !brHas() || !(brFreed() > 0) ? 0 : brKeptNow(wsI) || (brMoneyOk() ? brShare(brFreed()) : 0);   // what this week sets aside for Brazil: nothing while the card owes or anything here isn't right
function brTurn(){ return once('brTurn', () => {   // the debt that can be paid today, or what it waits for
  const d = brLeft()[0], open = brSmall().find(x => x.paid && !x.letter); if (!d) return null;
  const now = S.wise.some(w => w.debt && inWeek(w.date || '', weekStartOf(today()))), wait = !brMoneyOk() ? 'Home comes first' : now ? 'One is paid this week: the next one waits for the next payday' : open ? `Waiting for the discharge letter of ${open.name}` : !brChecked(d) ? 'Its checks aren’t done yet' : !brFreshPrice(d) ? 'Look at its price again' : brKept() < brCost(d) - .005 ? `${money(brCost(d) - brKept())} still to set aside` : '';
  return {d, wait, ready: !wait};
}); }
function brRoad(){ return once('brRoad', () => {   // when each one would be paid, at the plan's pace: one a payday, once the card and the starter fund are there
  const S0 = planState().sim, a = S0.cardOff, b = S0.starterAt, left = brLeft().map(d => ({d, eur: brCost(d)})); if (!left.length || !a || !b || !(num(st().cardWeekly) > 0)) return {rows: [], first: null, last: null, each: 0};
  const from = a > b ? a : b, W = woPlan(), free = W ? num(W.cardTo) : num(st().cardWeekly), each = brShare(free), t = today(), rows = []; let ws = weekStartOf(from), kept = brKept(), put = brToKeep();
  if (cardPayday(ws) < (from > t ? from : t)) ws = addDays(ws, 7);
  if (iso(ws) === iso(weekStartOf(t)) && brKeptNow(iso(ws))) kept = woR(kept - each);   // this week's is already in
  for (let i = 0; i < 260 && rows.length < left.length; i++, ws = addDays(ws, 7)){
    const x = Math.min(each, Math.max(0, put)); kept = woR(kept + x); put = woR(put - x);
    const n = left[rows.length]; if (kept >= n.eur - .005){ rows.push({d: n.d, eur: n.eur, on: cardPayday(ws)}); kept = woR(kept - n.eur); } }
  return {rows, first: rows.length ? rows[0].on : null, last: rows.length === left.length && rows.length ? rows[rows.length - 1].on : null, each};
}); }
const BR_ST = {check: 'To check', court: 'In court', offer: 'Checked', paid: 'Paid, waiting for the letter', closed: 'Closed'};
const brState = d => d.letter ? 'closed' : d.paid ? 'paid' : d.inCourt ? 'court' : brChecked(d) ? 'offer' : 'check';
/* ---------- Plan → Brazil ---------- */
function vBrazil(){
  if (!brHas()) return `<div class="stack"><section class="panel"><header><h2>Old debts in Brazil</h2></header><p class="mut">Nothing here.</p></section></div>`;
  return `<div class="stack">${brWhenPanel()}${brFirstPanel()}${brListPanel()}${brApartPanel()}${brHowPanel()}</div>`;
}
function brWhenPanel(){
  const R = brRoad(), T = brTurn(), G = brGates(), steady = G.find(g => g.k === 'steady').ok, all = brSmall(), n = all.filter(d => d.paid).length;
  if (!T) return `<section class="panel" data-open="1"><header><h2>When</h2><span class="chip ok">✓ ${n} of ${all.length} paid</span></header><p class="pos"><b>Every debt in the plan is paid.</b></p></section>`;
  const on = brMoneyOk();
  return `<section class="panel" data-open="1"><header><h2>When</h2><span class="chip ${T.ready ? 'ok' : 'warn'}">${T.ready ? 'Now' : 'Not yet'}</span></header>
    <div class="bighead"><b>${T.ready ? esc(T.d.name) : R.first ? dlong(R.first) : 'No date yet'}</b><span>${T.ready ? `${money(brCost(T.d))}, already set aside` : R.first ? 'the first payment, if we keep to the plan' : 'the card or the fund has no date at this pace'}</span></div>
    <p>${on ? T.ready ? 'Everything at home is right. It can be paid.' : esc(T.wait) + '.' : 'Home comes first. Nothing goes to Brazil this week.'}</p>
    ${!steady && !on ? '<p class="mvnote warn">The last weeks went off the plan, so it can take longer.</p>' : ''}
    <p class="mut fs85">Worked out again after every entry. If the card or the fund moves, this date moves too.</p>
    <div class="ledger">${noteRow('Set aside', money(brKept()), on ? `${eur0(brWeek(iso(weekStartOf(today()))) || R.each)} each payday, kept in the Joint` : R.each ? `starts when all this is true: ${eur0(R.each)} a payday, from what the card doesn’t need any more` : '')}${noteRow('Paid', `${n} of ${all.length}`, '')}</div>
    ${S.canWrite && brKept() > .005 ? `<div class="actions"><button class="linkbtn" data-act="brBack">${on ? 'Take back what was set aside' : 'We need it at home: take it back'}</button></div>` : ''}</section>`;
}
function brFirstPanel(){
  const G = brGates(), at = G.findIndex(g => !g.ok);
  return `<section class="panel" data-open="1"><header><h2>What has to be true first</h2><span class="mut fs85">${G.filter(g => g.ok).length} of ${G.length}</span></header>
    <div class="ladder">${G.map((g, i) => `<div class="rung ${g.ok ? 'done' : i === at ? 'now' : 'later'}"><span class="rn">${g.ok ? '✓' : i + 1}</span><div><b>${esc(g.t)}</b><p>${esc(g.s)}</p></div><span></span></div>`).join('')}</div></section>`;
}
function brBody(d, on){   // one debt, opened: its numbers, its checks, and paying it only when it's its turn
  const T = brTurn(), mine = T && T.d === d, st2 = brState(d), W = S.canWrite, c = d.checks || {}, old = pd(d.from) && dayDiff(pd(d.from), today()) > 1826, f = 'br_' + d.id;
  const btn = (act, label, more = '') => `<button class="linkbtn" data-act="${act}" data-id="${esc(d.id)}"${more}>${label}</button>`;
  const rows = noteRow('What it is', esc(capital(d.product || '')), d.owner && d.owner !== d.name ? `sold by ${esc(d.owner)} now` : '') + (d.paid ? noteRow('Paid', money(d.paid.eur), `${dlong(pd(d.paid.date))} · ${reais(d.paid.brl)}`) + noteRow('Discharge letter', d.letter ? '✓' : 'Not yet', d.letter ? dlong(pd(d.letter)) : 'the next debt waits for it')
    : noteRow('On offer, at once', reais(d.price), `${pd(d.priceOn) ? `looked at on ${dlong(pd(d.priceOn))} · ` : ''}about ${money(brCost(d))} with Wise’s fee`) + noteRow('It was', reais(d.was), '') + noteRow('Since', dlong(pd(d.from)), old ? 'more than 5 years: probably too old to sue, if there’s no court case' : '') + (on ? noteRow('Its turn', dlong(on), 'if everything before it is true') : ''));
  const checks = d.paid ? '' : `<div class="ladder">${BR_CHECKS.map(([k, t, s], i) => `<div class="rung ${c[k] ? 'done' : 'later'}"><span class="rn">${c[k] ? '✓' : i + 1}</span><div><b>${t}</b><p>${c[k] ? `Checked on ${dlong(pd(c[k]))}` : esc(s)}</p></div><span>${W && d.plan !== false ? btn('brCheck', c[k] ? 'Undo' : 'Done', ` data-k="${k}"`) : ''}</span></div>`).join('')}</div>`;
  const price = W && !d.paid ? `<details data-fold="br:price:${esc(d.id)}"><summary>The price changed, or I looked again</summary><div class="form">${field(f, 'price', 'Price at once (R$)', {money: true, dflt: num(d.price).toFixed(2)})}</div><div class="actions"><button class="btn" data-act="brPrice" data-id="${esc(d.id)}">Save the price</button></div></details>` : '';
  const pay = W && mine && T.ready ? `<h3>Pay it</h3><p class="mut fs90">Wise to Thiago’s account in Brazil, then the Pix or boleto made inside the app. Look at the name and CNPJ before paying.</p><div class="form">${field(f, 'eur', 'Euros sent (€)', {money: true, hint: 'Fee included', ph: brCost(d).toFixed(2)})}${field(f, 'fee', 'Wise fee (€)', {money: true})}${field(f, 'brl', 'Paid in Brazil (R$)', {money: true, dflt: num(d.price).toFixed(2)})}</div><div class="actions"><button class="btn strong" data-act="brPay" data-id="${esc(d.id)}">It’s paid in full</button></div>`
    : !d.paid && mine ? `<p class="mut fs90">${esc(T.wait)}.</p>` : '';
  const foot = !W ? '' : `<div class="actions">${d.paid ? btn('brLetter', d.letter ? 'The letter isn’t here yet' : 'The letter arrived') : btn('brCourt', d.inCourt ? 'There’s no court case' : 'There’s a court case')}</div>`;
  return `<div class="ledger">${rows}</div>${st2 === 'court' ? '<p class="mvnote bad">Stop here: a lawyer looks at it first.</p>' : ''}${checks}${pay}${price}${foot}${errLine(S.errAt === f)}`;
}
const brRow = (d, on) => foldRow(`br:${d.id}`, 'euro', d.paid ? 'c-joint' : 'c-muted', esc(d.name), `${BR_ST[brState(d)]}${on ? ` · ${dshort(on)}` : ''}`, brBody(d, on), money(brCost(d)));
function brListPanel(){
  const R = brRoad(), all = brSmall(), on = new Map(R.rows.map(r => [r.d.id, r.on]));
  return `<section class="panel" data-open="1"><header><h2>The ${all.length} small ones</h2><span class="mut fs85">${money(all.reduce((t, d) => t + brCost(d), 0))}</span></header>
    <div class="ios-list">${all.map(d => brRow(d, on.get(d.id))).join('')}</div>
    <p class="mut fs85">The smallest first, one each payday, always in full. Wise’s fees are in.${R.last ? ` All done around ${dlong(R.last)}.` : ''}</p></section>`;
}
function brApartPanel(){   // what isn't in the plan: seen, never counted
  const L = S.brazil.filter(d => d.plan === false); if (!L.length) return '';
  return `<section class="panel" data-open="1"><header><h2>Apart from the plan</h2></header><div class="ios-list">${L.map(d => brRow(d)).join('')}</div>${L.map(d => d.note ? `<p class="mut fs90">${esc(d.note)}</p>` : '').join('')}</section>`;
}
function brHowPanel(){
  const r = brCfg().rate || {};
  return `<section class="panel"><header><h2>How it works</h2></header><ol class="moves"><li class="idle"><span>Ireland first, always: the bills, the card, the emergency fund and the money to live on never pay for this.</span></li>
    <li class="idle"><span>Never in parts, and nothing signed: an agreement in instalments can bring an old debt back to life.</span></li>
    <li class="idle"><span>If anything at home goes wrong, it stops by itself and waits.</span></li></ol>
    ${num(r.v) > 0 ? `<p class="mut fs85">€1 = R$ ${num(r.v).toFixed(2)} on ${dlong(pd(r.on))}. The real cost is written when it’s paid.</p>` : ''}</section>`;
}
/* ---------- the other screens ---------- */
function brLine(){   // one sentence for the plan and the way out
  if (!brHas()) return ''; const all = brSmall(), n = all.filter(d => d.paid).length, R = brRoad(), left = brLeft().reduce((t, d) => t + brCost(d), 0);
  return n === all.length ? `${n} of ${all.length} paid` : `${n} of ${all.length} paid · ${m0(left)} to go · ${brMoneyOk() ? 'on now' : R.first ? `not before ${dshort(R.first)} ${R.first.getFullYear()}` : 'no date yet'}`;
}
const brBeside = () => brHas() ? `<div class="ios-list"><button type="button" class="ios-row bare" data-act="tab" data-to="brazil"><span class="txt"><b>Beside it: old debts in Brazil</b><small>${esc(brLine())}</small></span><span class="end">${ico('chev')}</span></button></div>` : '';
function brTodos(add){   // To do: only what has a day, and only when it's near
  if (!brHas()) return; const T = brTurn(), R = brRoad(), t = today(), open = brSmall().find(d => d.paid && !d.letter), RT = route();
  if (open && dayDiff(pd(open.paid.date), t) >= 7) add('warn', `Ask for the discharge letter of ${open.name}: it was paid on ${dshort(pd(open.paid.date))}, and the next debt waits for it.`, 'brazil', 'Open');
  if (!T || open) return;
  if (T.ready){ if (!(RT && RT.steps.some(s => s.id === 'brpay'))) add('idle', `${T.d.name} in Brazil can be paid now: ${money(brCost(T.d))}, already set aside.`, 'brazil', 'Open'); }
  else if (R.first && dayDiff(t, R.first) <= BR_AHEAD && !(brChecked(T.d) && (brFreshPrice(T.d) || !brMoneyOk()))) add('idle', `${T.d.name} in Brazil: do its checks before its turn, around ${dshort(R.first)}.`, 'brazil', 'Open');
}
function brReport(ws, icon){   // Rory's report, the details: everything, the ones apart too
  if (!brHas()) return null; const all = brSmall(), n = all.filter(d => d.paid).length, G = brGates(), no = G.find(g => !g.ok), A = S.brazil.filter(d => d.plan === false), wk = S.wise.filter(w => w.debt && inWeek(w.date || '', ws)), k = brKeptNow(iso(ws));
  const row = (s, b, sm, a) => `<div class="brow">${icon(s)}<span><b>${esc(b)}</b>${sm ? `<small>${esc(sm)}</small>` : ''}</span><i>${a}</i></div>`;
  return {k: 'brazil', t: 'Old debts in Brazil', s: `${n} of ${all.length} paid`, bad: false, body: `<div class="blist">
    ${wk.map(w => row('ok', w.purpose, `paid ${dshort(pd(w.date))}`, money(w.eur))).join('')}${k ? row('ok', 'Set aside this week', 'from what the card doesn’t need any more', m0(k)) : ''}
    ${row(n === all.length ? 'ok' : 'idle', `${all.length} small ones, in Thiago’s name`, n === all.length ? 'all paid' : brLine().replace(/^.*? paid · /, ''), m0(all.reduce((t, d) => t + brCost(d), 0)))}
    ${no && n < all.length ? row('idle', 'Home comes first', `waiting for: ${no.t}`, '') : ''}
    ${A.map(d => row('idle', `${d.name}, apart from the plan`, `on offer for ${reais(d.price)} · nothing is set aside for it`, m0(brCost(d)))).join('')}</div>`};
}
/* ---------- saving ---------- */
const brCfgSet = async patch => { const r = S.db.doc('config/brazil'); if (Object.keys(brCfg()).length) await r.update(patch); else await r.set(patch); };
async function brKeep(wsI, amt){   // the payday's share stays in the Joint, marked: nothing leaves the account
  if (!needDb()) return;
  try { await brCfgSet({kept: {...(brCfg().kept || {}), [wsI]: woR(amt)}, updatedAt: new Date().toISOString()});
    await logChange('plan', `${money(amt)} set aside in the Joint for the old debts in Brazil (week of ${weekLabel(pd(wsI))})`, {tell: 'moves'}); toast('Set aside'); render(); } catch (e) { writeErr(e); }
}
async function brBack(){   // home needs it, or it was a mistake: what's set aside is ours again, and this week's can be set aside once more
  if (!needDb()) return; const all = brKept(), wsI = iso(weekStartOf(today())), kept = {...(brCfg().kept || {})}, now = Math.min(all, num(kept[wsI])), rest = woR(all - now); if (!(all > .005)) return;
  if (now > .005) kept[wsI] = woR(num(kept[wsI]) - now); if (rest > .005) kept.back = woR(num(kept.back) - rest);
  try { await brCfgSet({kept, updatedAt: new Date().toISOString()}); await logChange('plan', `${money(all)} set aside for Brazil is back for home. It never left the Joint`, {tell: 'moves'}); toast('It’s back for home'); render(); } catch (e) { writeErr(e); }
}
async function brAction(a, id, k){
  const d = S.brazil.find(x => x.id === id); if (!d || !needDb()) return;
  const f = 'br_' + id, v = S.f[f] || {}, ref = S.db.doc('brazil/' + id), at = new Date().toISOString(), day = iso(today()), r2 = x => Math.round(num(x) * 100) / 100; S.err = ''; S.errAt = f;
  try {
    if (a === 'brCheck'){ const checks = {...(d.checks || {})}, on = !checks[k], t = BR_CHECKS.find(c => c[0] === k)[1]; if (on) checks[k] = day; else delete checks[k]; await ref.update({checks, updatedAt: at}); await logChange('plan', `${d.name} in Brazil: ${on ? 'checked' : 'unticked'}, ${t}`); }
    else if (a === 'brCourt'){ await ref.update({inCourt: !d.inCourt, updatedAt: at}); await logChange('plan', `${d.name} in Brazil: ${d.inCourt ? 'no court case' : 'there’s a court case. It stops until a lawyer has looked at it'}`, {tell: 'decided'}); }
    else if (a === 'brLetter'){ if (!d.paid) return; await ref.update({letter: d.letter ? null : day, updatedAt: at}); await logChange('plan', d.letter ? `${d.name} in Brazil: the discharge letter isn’t here yet` : `${d.name} in Brazil is closed: the discharge letter arrived`, {tell: d.letter ? '' : 'decided'}); }
    else if (a === 'brPrice'){ const p = r2(v.price || d.price); if (!(p > 0)) return (S.err = 'Type the price in reais.', render()); const up = Math.abs(p - num(d.price)) > .005; await ref.update({price: p, priceOn: day, updatedAt: at}); await logChange('plan', `${d.name} in Brazil: ${up ? `the price went from ${reais(d.price)} to ${reais(p)}` : `the price is still ${reais(p)}`}`, {tell: up ? 'decided' : ''}); delete S.f[f]; }
    else if (a === 'brPay'){
      const T = brTurn(), eur = r2(v.eur), brl = r2(v.brl || d.price); if (d.paid || !T || T.d !== d || !T.ready) return;
      if (!(eur > 0)) return (S.err = 'Type the euros that left, with the fee.', render());
      const {id: wiseId} = await S.db.collection('wise').add({from: 'joint', date: day, eur, fee: r2(v.fee), brl, purpose: `Old debt: ${d.name}`, debt: id, at});
      await ref.update({paid: {date: day, eur, brl, wiseId}, updatedAt: at}); await logChange('transfer', `${d.name} in Brazil is paid in full: ${money(eur)} (${reais(brl)}) from the Joint, from the money set aside for it`); delete S.f[f];
    }
    toast('Saved'); render();
  } catch (e) { writeErr(e); }
}
