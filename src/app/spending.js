/* ==== purchases, what the shop really costs, what is free, our rules before buying, a purchase checked first ==== */
const KIND = {need:'Need', planned:'Planned want', impulse:'Impulse', unknown:'Couldn’t explain'};
function weekSpending(ws, from){ return S.spending.filter(x => inWeek(x.date || '', ws) && (!from || x.paidFrom === from)); }
const sumAmt = arr => arr.reduce((a, x) => a + num(x.amount), 0);
/* the shop, cigarettes and drinks: logged one by one as they happen; the system learns their real weekly amount (there are no fixed weekly budgets) */
const ESS_CATS = ['Groceries', 'Cigarettes', 'Drinks'];
const ESS_BUD = [['groceries', 'Groceries', 'Groceries (the shop)', 'var(--s3)'], ['cigarettes', 'Cigarettes', 'Cigarettes', 'color-mix(in srgb,var(--s3) 55%,#000)'], ['drinks', 'Drinks', 'Drinks', 'color-mix(in srgb,var(--s3) 45%,#fff)']];   // their own lines in the budget: key, category, label, colour
const essSum = g => ESS_BUD.reduce((t, [k]) => t + (g[k] || 0), 0);
function essentialsLearned(){ return once('essentialsLearned', () => {   // the real weekly average of the shop, cigarettes and drinks over the last full weeks (up to 8), from the purchases logged
  const t = today(), cur = weekStartOf(t), s0 = pd(st().startedOn), first = s0 ? (weekStartOf(s0) < s0 ? addDays(weekStartOf(s0), 7) : weekStartOf(s0)) : null;
  if (!first) return {amount: null, weeks: 0, by: {}};
  const from = first > addDays(cur, -56) ? first : addDays(cur, -56), weeks = Math.max(0, Math.round(dayDiff(from, cur) / 7));
  if (weeks < 2) return {amount: null, weeks, by: {}, from};
  const by = {}; for (const x of S.spending) if (ESS_CATS.includes(x.cat) && x.kind !== 'impulse'){ const d = pd(x.date); if (d && d >= from && d < cur) by[x.cat] = (by[x.cat] || 0) + num(x.amount); }
  const tot = Object.values(by).reduce((a, v) => a + v, 0);
  if (tot <= 0) return {amount: null, weeks, by: {}, from, none: true};   // nothing logged is not a free shop: until something is, nothing in the Joint account counts as free
  for (const k of Object.keys(by)) by[k] = by[k] / weeks;
  return {amount: Math.ceil(tot / weeks / 5) * 5, weeks, by, from};
}); }
const essentialsKnown = () => essentialsLearned().amount != null;
function jointLeft(ws){   // what the Joint account has left this week: paydays in, transfers out (real amounts when confirmed, the plan otherwise), purchases and Joint bills out
  const wsI = iso(ws), wk = S.weeks[wsI] || {}, am = wk.amounts || {}, tr = wk.transfers || {}, we = addDays(ws, 6);
  let v = 0;
  for (const x of stepsFor(ws)){
    if (x.amount == null) continue;
    const a = tr[x.id] ? stepSent(wsI, x) : am[x.id] && has(am[x.id].a) ? num(am[x.id].a) : x.amount;
    if (STEP_IN[x.id] && payFreq(x.id) !== 'weekly') continue;   // added below as its weekly share
    if (STEP_IN[x.id]) v += a; else if (x.fc === 'joint') v -= a;
  }
  for (const w of ['rory', 'thiago'].filter(y => payFreq(y) !== 'weekly')){   // a monthly or 2-weekly pay: its weekly share every week, plus any difference when it was really paid
    v += toJointWeekly(w);
    const r = am[w]; if (tr[w] && r && has(r.a) && has(r.p)) v += num(r.a) - num(r.p);
  }
  v -= sumAmt(weekSpending(ws, 'joint'));
  v -= sumAmt(accOut('joint', ws, we).map(x => ({amount: x.amt})));   // Joint bills, loans and Klarna (Vault bills are paid by the Vault)
  for (const m of movesIn(ws, we)){ if (m.to === 'joint') v += num(m.amount); if (m.from === 'joint') v -= num(m.amount); }   // money moved in or out by hand
  return Math.round(v * 100) / 100 || 0;
}
function freeLeft(ws){ // free money in the Joint account: what's really left after this week's transfers and purchases, minus what the shop, cigarettes and drinks still need this week
  const left = jointLeft(ws), over = addDays(ws, 6) < today();
  const daysAfter = over ? 0 : Math.max(0, dayDiff(today() > ws ? today() : ws, addDays(ws, 6))) + (today() < ws ? 1 : 0);
  const L = essentialsLearned(), expected = L.amount != null ? Math.max(0, L.amount - sumAmt(weekSpending(ws, 'joint').filter(x => ESS_CATS.includes(x.cat)))) : 0;   // what they really cost each week, less what's already been bought
  const still = over || !daysAfter ? 0 : expected;   // all they still need this week (the big shop and the drinks come at the weekend, so no share by days); on the last day and once the week is over, only what really happened counts
  return Math.round((left - still) * 100) / 100 || 0;
}
const isSlip = x => x.kind !== 'unknown' && (x.kind === 'impulse' || (x.told && x.told !== 'before'));
function streak(){
  const slips = S.spending.filter(isSlip).map(x => x.date).filter(Boolean).sort();
  const last = slips[slips.length - 1];
  const start = last || st().startedOn;
  if (!start || !pd(start)) return null;
  return {days: Math.max(0, dayDiff(pd(start), today())), since: start, fromSlip: !!last};
}
const keptByNo = () => S.wishlist.filter(w => w.status === 'dropped').reduce((a, w) => a + num(w.price), 0);
/* ---------- shield messages ---------- */
function shieldMessages(){
  const cs = cardState(), pr = project(0), sk = streak(), ws = weekStartOf(today());
  const cw = num(st().cardWeekly);
  const m = [
    ['Before you click buy, tell Rory first. If you can’t say it out loud, you already know the answer.'],
    flow().configured ? [essentialsKnown() ? `The Joint account has ${money(Math.max(0, freeLeft(ws)))} of free money left this week. That is the whole budget for wants. Everything else is Rory’s peace of mind.` : `The Joint account has ${money(Math.max(0, freeLeft(ws)))} this week, and the shop, cigarettes and drinks come out of it first. Wants wait until the system knows what those really cost.`] : null,
    cs && cw > 0 && cs.bal > 0 ? [`The card owes ${money(cs.bal)}. Every €10 of wants on it adds about ${Math.max(1, Math.round(10 / cw * 7))} day${Math.round(10 / cw * 7) === 1 ? '' : 's'} of debt.`] : null,
    ['The game will still exist next month. Rory’s trust is harder to get back than any game.'],
    [`Wants wait ${num(st().coolHours) || 48} hours on the wishlist. If you still want it after that, and the free money covers it, you buy it with Rory knowing.`],
    pr && pr.payoff ? [`Nothing you can buy tonight will feel as good as the day the card reaches €0. Target: ${dlong(pr.payoff)}.`] : null,
    ['Rory said there won’t be another chance. That is why this system doesn’t rely on willpower. Use “Check a purchase” on Today every time.'],
    ['Stressed, bored, or low? That is when buying feels urgent. Close the store and write what you feel in the spending note instead.'],
    ['The goal this week is a report with nothing to explain.'],
    sk && sk.days > 0 ? [`${sk.days} day${sk.days === 1 ? '' : 's'} without a hidden or impulse purchase. Protect the streak.`] : null,
    ['Reservations and pre-orders are purchases. “I’ll decide later” is how money leaves without anyone deciding.'],
    ['Games you haven’t played and books you haven’t read are already waiting. Use what you have first.'],
    keptByNo() > 0 ? [`Saying no is money kept. So far you have kept ${money(keptByNo())} by dropping wishlist items.`] : null,
    ['The report goes to Rory every week. Live this week so the report is easy to send.']
  ].filter(Boolean).map(x => x[0]);
  const own = (st().reasons || []).filter(r => String(r).trim());
  return m.concat(own.map(r => `Remember why: ${r}`));
}
function todaysShield(){ const list = shieldMessages(); const n = Math.floor(today().getTime() / 86400000); return list[((n % list.length) + list.length) % list.length]; }
/* ---------- logging a purchase, splitting a receipt, money we can't explain ---------- */
function unexplainedForm(){
  if (!S.canWrite) return '';
  const f = S.f.unk || {};
  return `<details${f.amount ? ' open' : ''}><summary>Log money we can’t explain</summary><div class="formbox mt8"><p class="mut fs90">When money is missing and nobody remembers what it was. It shows in Rory’s report as “couldn’t explain”, so the numbers match the bank again from here on.</p>
    <div class="form">${field('unk', 'amount', 'Amount (€)', {money: true, ph: '13.20'})}${field('unk', 'date', 'Date', {type: 'date'})}${field('unk', 'paidFrom', 'Missing from', {select: [['joint', 'Joint account'], ['card', 'AIB credit card']]})}${field('unk', 'note', 'Anything you remember', {ph: 'Maybe a shop at Londis'})}</div>
    ${formEnd(S.errAt === 'unk', 'unkSave', 'Log as unexplained')}</div></details>`;
}
async function unkSave(prefill){
  const f = prefill || S.f.unk || {}; S.errAt = 'unk';
  const amount = Math.round(num(f.amount) * 100) / 100, date = pd(f.date) ? f.date : iso(today());
  if (!(amount > 0)) return (S.err = 'Enter the amount that is missing.', render());
  if (!needDb()) return; S.err = '';
  const doc = {date, what: 'Unexplained difference', amount, cat: 'Unexplained', paidFrom: f.paidFrom || 'joint', who: 'both', kind: 'unknown', told: 'before', note: String(f.note || '').trim(), at: f.at || new Date().toISOString()};
  try { await S.db.collection('spending').add(doc); await logChange('check', `Logged ${money(amount)} missing from the ${doc.paidFrom === 'card' ? 'AIB card' : 'Joint account'} that we couldn’t explain${doc.note ? ` (${doc.note})` : ''}`, {tell: 'buys'}); S.f.unk = {date: iso(today()), paidFrom: 'joint'}; toast('Logged as unexplained'); render(); } catch (e) { writeErr(e); }
}
/* one receipt, several kinds of thing: cigarettes and drinks typed, anything else on its own line, the shop takes the rest */
function splitLines(f){
  const r2 = v => Math.round(num(v) * 100) / 100, tot = r2(f.amount), cig = r2(f.sCig), dr = r2(f.sDrink), ot = r2(f.sOther);
  const rest = Math.round((tot - cig - dr - ot) * 100) / 100;
  return {tot, rest, lines: [['Cigarettes', cig, 'need'], ['Drinks', dr, 'planned'], [f.sOtherCat || 'Other', ot, f.sOtherKind || 'planned'], ['Groceries', rest, 'need']].filter(x => x[1] > 0)};
}
function splitBox(f){
  const L = splitLines(f);
  return `<div class="formbox"><h3>What was on the receipt</h3><p class="mut fs88">Type the cigarettes and the drinks. Anything else that isn’t the shop goes in its own line. The shop takes the rest.</p>
    <div class="form">${field('spend', 'sCig', 'Cigarettes (€)', {money: true, ph: '27.65'})}${field('spend', 'sDrink', 'Drinks (€)', {money: true, ph: '17.98'})}${field('spend', 'sOther', 'Something else (€)', {money: true, ph: '0', hint: 'Optional'})}${num(f.sOther) > 0 ? field('spend', 'sOtherCat', 'What kind', {select: CATS.filter(c => !['Groceries', 'Cigarettes', 'Drinks', 'Unexplained'].includes(c)).map(c => [c, c])}) : ''}</div>
    ${num(f.sOther) > 0 ? `<div class="fld"><span class="label">That other thing was</span>${seg('spend', 'sOtherKind', [['need', 'A need'], ['planned', 'A planned want'], ['impulse', 'An impulse']])}</div>` : ''}
    ${L.tot > 0 ? `<div class="kv">${L.lines.map(([c, a]) => `<span>${esc(c)}${c === 'Groceries' ? ' (the rest)' : ''}</span><span>${money(a)}</span>`).join('')}<span><b>Total</b></span><span><b>${money(L.tot)}</b></span></div>${L.rest < -.004 ? `<p class="err">The lines add up to ${money(-L.rest)} more than the total.</p>` : ''}` : ''}</div>`;
}
async function splitSave(){
  const f = S.f.spend, L = splitLines(f); S.errAt = '';
  if (!pd(f.date)) return (S.err = 'Pick a date.', render());
  if (!String(f.what || '').trim()) return (S.err = 'Say where it was.', render());
  if (!(L.tot > 0)) return (S.err = 'Enter the total on the receipt.', render());
  if (L.rest < -.004) return (S.err = `The lines add up to ${money(-L.rest)} more than the total.`, render());
  if (!WHO[f.who]) return (S.err = 'Choose who bought it: Thiago, Rory or Together.', render());
  if (!TOLD[f.told]) return (S.err = 'Say whether Rory knew.', render());
  if (!needDb()) return; S.err = '';
  const at = new Date().toISOString(), rid = 'r' + Date.now().toString(36), where = String(f.what).trim();
  try {
    for (const [cat, amount, kind] of L.lines) await S.db.collection('spending').add({date: f.date, what: `${where} · ${cat.toLowerCase()}`, amount, who: f.who, cat, paidFrom: f.paidFrom || 'joint', kind, told: f.told, note: String(f.note || '').trim(), receipt: rid, at});
    await logChange('spending', `Purchase (one receipt at ${where}, ${money(L.tot)}): ${L.lines.map(([c, a]) => `${c} ${money(a)}`).join(', ')} · ${WHO[f.who]} · from ${ACC[f.paidFrom || 'joint'] ? ACC[f.paidFrom || 'joint'].short : f.paidFrom}${f.paidFrom === 'bills' ? ' (rule 1: to be put back)' : ''} · Rory knew: ${TOLD[f.told].toLowerCase()}`, spendTell(L.lines, f.paidFrom || 'joint'));
    S.f.spend = {date: iso(today()), what: '', amount: '', cat: '', paidFrom: f.paidFrom === 'bills' ? 'joint' : f.paidFrom || 'joint', who: '', kind: 'need', told: 'before', note: '', split: 'yes'};
    toast(`Receipt logged in ${L.lines.length} line${L.lines.length > 1 ? 's' : ''}`); S.todayOpen = ''; render();
  } catch (e) { writeErr(e); }
}
function spendFormPanel(){
  const f = S.f.spend;
  return S.canWrite ? `<section class="panel"><header><h2>Log a purchase</h2><button class="btn small" data-act="todayOpen" data-v="">Close</button></header>
    <p class="mut">Anything that isn’t a bill: the shop, cigarettes, a game, clothes.</p>
    ${f.sched ? '' : `<div class="fld"><span class="label">One kind of thing, or a receipt with several?</span>${seg('spend', 'split', [['', 'One thing'], ['yes', 'Split a receipt']])}</div>`}
    <div class="form">
      ${field('spend', 'date', 'Date', {type:'date'})}
      ${field('spend', 'what', f.split ? 'Where' : 'What', {ph: f.split ? 'Londis' : 'Saturday shop at Aldi'})}
      ${field('spend', 'amount', f.split ? 'Total on the receipt (€)' : 'Amount (€)', {money:true, ph:'58.40'})}
      ${f.split ? '' : field('spend', 'cat', 'Category', {select: [['','Choose…'], ...CATS.map(c => [c, c])]})}
      ${field('spend', 'paidFrom', 'Paid from', {select: [['joint','Joint account'],['card','AIB credit card'],['bills','Bills Pocket card (rule 1)'],['thiago',"Thiago's personal account"],['rory',"Rory's personal account"],['cash','Cash at home (emergencies only: rule 8)']]})}
    </div>
    ${f.paidFrom === 'bills' ? `<p class="tip"><b>Rule 1: the Bills Pocket is only for bills.</b> If it had to pay this, log it as it happened: Rory’s report shows it. Then put it back: in Transfers, a move from the Joint account to the Bills Pocket (not the planned transfer).</p>` : ''}
    ${f.split ? splitBox(f) : ''}
    <div class="fld"><span class="label">Who bought it?</span>${seg('spend', 'who', Object.entries(WHO))}</div>
    ${f.split ? '' : `<div class="fld"><span class="label">What kind of purchase</span>${seg('spend', 'kind', Object.entries(KIND))}</div>`}
    ${!f.split && (f.kind || 'need') === 'need' ? `<div class="fld"><span class="label">A real emergency? <small>Rule 8: urgent health, an urgent repair, lost income</small></span>${seg('spend', 'emergency', [['', 'No'], ['yes', 'Yes, a real emergency']])}</div>` : ''}
    <div class="fld"><span class="label">Did Rory know?</span>${seg('spend', 'told', Object.entries(TOLD))}</div>
    ${f.kind === 'impulse' || f.told !== 'before' ? `<div class="form">${field('spend', 'note', 'What was going on when you bought it?', {area:true, wide:true, ph:'Tired after a long day, scrolling the eShop…'})}</div>` : ''}
    ${errLine()}
    ${f.sched ? (() => { const ch = S.cardlog.find(e => e.id === f.sched); return ch ? `<p class="tip">Pre-order: charged to the AIB card on <b>${dlong(pd(ch.date))}</b>. Logging it here links the two, so it’s counted once.</p>` : ''; })() : ''}
    ${f.paidFrom === 'card' ? '<p><span class="chip bad">Goes on the card</span></p>' : f.paidFrom === 'bills' ? '<p><span class="chip bad">From the Bills Pocket: rule 1</span></p>' : ''}
    <div class="actions"><button class="btn strong" data-act="${f.split ? 'splitSave' : 'spendSave'}">${f.split ? 'Log the receipt' : 'Log purchase'}</button>${f.sched ? '<button class="btn" data-act="schCancel">Cancel</button>' : ''}</div></section>` : '';
}
async function spendSave(prefill){
  const f = prefill || S.f.spend;
  const amount = Math.round(num(f.amount) * 100) / 100;
  if (!pd(f.date)) return (S.err = 'Pick a date.', render());
  if (!String(f.what || '').trim()) return (S.err = 'Say what it was.', render());
  if (!(amount > 0)) return (S.err = 'Enter the amount in euros.', render());
  if (!WHO[f.who]) return (S.err = 'Choose who bought it: Thiago, Rory or Together.', render());
  if (f.sched && !KIND[f.kind]) return (S.err = 'Choose what kind of purchase it was.', render());
  if (f.sched && !TOLD[f.told]) return (S.err = 'Say whether Rory knew before.', render());
  if (!needDb()) return;
  S.err = '';
  const doc = {date: f.date, what: String(f.what).trim(), amount, who: f.who, cat: f.cat || 'Other', paidFrom: f.paidFrom || 'joint', kind: f.kind || 'need', told: f.told || 'before', note: String(f.note || '').trim(), at: f.at || new Date().toISOString()};
  if (doc.kind === 'need' && f.emergency === 'yes') doc.emergency = true;   // the way out doesn't count it in the week's limit; the card's €0 date shows what it costs
  if (doc.cat === 'Unexplained' || doc.kind === 'unknown'){ doc.cat = 'Unexplained'; doc.kind = 'unknown'; doc.told = 'before'; }   // money nobody can explain is never a need or a want
  const ch = f.sched ? S.cardlog.find(e => e.id === f.sched && e.type === 'scheduled') : null;
  if (ch){ doc.sched = ch.id; doc.chargeOn = ch.date; doc.paidFrom = 'card'; }   // a pre-order: the card charge is already counted on its date
  try {
    await S.db.collection('spending').add(doc);
    await logChange('spending', `Purchase: ${doc.what} ${money(amount)} · ${WHO[doc.who]} · ${KIND[doc.kind] || doc.kind} · from ${ACC[doc.paidFrom] ? ACC[doc.paidFrom].short : doc.paidFrom}${doc.paidFrom === 'bills' ? ' (rule 1: to be put back)' : ''}${doc.emergency ? ' · a real emergency (rule 8)' : ''}${doc.kind === 'unknown' ? '' : ` · Rory knew: ${TOLD[doc.told] ? TOLD[doc.told].toLowerCase() : doc.told}`}${ch ? ` · charged to the card on ${dshort(pd(ch.date))}` : ''}`, spendTell([[doc.cat, amount]], doc.paidFrom));
    if (!prefill) S.f.spend = {date: iso(today()), what: '', amount: '', cat: '', paidFrom: (f.paidFrom === 'card' && f.sched) || f.paidFrom === 'bills' ? 'joint' : f.paidFrom, who: '', kind: 'need', told: 'before', note: ''};
    toast('Purchase logged'); S.todayOpen = ''; render();
  } catch (e) { writeErr(e); }
}
function vSpending(){
  const ws = weekStartOf(today());
  const f = S.f.spend;
  const form = S.canWrite ? `<div class="actions"><button class="btn strong" data-act="todayOpen" data-v="log">＋ Log a purchase</button></div>` : '';

  const thisWeek = weekSpending(ws);
  const byCat = {};
  thisWeek.forEach(x => { byCat[x.cat || 'Other'] = (byCat[x.cat || 'Other'] || 0) + num(x.amount); });
  const slipsW = thisWeek.filter(isSlip);
  const sumHtml = `<section class="panel"><header><h2>This week</h2><span class="mut fs85">${weekLabel(ws)}</span></header>
    ${thisWeek.length ? `<div class="kv">${Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<span>${esc(c)}</span><span>${money(v)}</span>`).join('')}</div>
    <p>${slipsW.length ? `<span class="chip bad">${slipsW.length} slip${slipsW.length > 1 ? 's' : ''}</span> impulse or not told before buying.` : '<span class="chip ok">Shield held</span> No impulse or hidden purchases logged this week.'}</p>` : '<p class="mut">Nothing logged this week yet.</p>'}</section>`;

  const buys = S.spending.filter(x => pd(x.date)).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || '').localeCompare(a.at || '')).map(x => ({id: x.id, d: pd(x.date), sum: num(x.amount), draw: () => ({amt: money(x.amount),
    what: `${esc(x.what)}${x.kind === 'unknown' ? ' <span class="chip warn">Couldn’t explain</span>' : x.kind === 'impulse' ? ' <span class="chip bad">Impulse</span>' : ''}${x.told && x.told !== 'before' ? ` <span class="chip ${x.told === 'no' ? 'bad' : 'warn'}">Rory: ${esc(TOLD[x.told] || '?')}</span>` : ''}`,
    body: `<div class="kv"><span>Who</span><span><span class="who ${WHO_C[WHO[x.who] ? x.who : 'unset']}">${esc(WHO[x.who] || '—')}</span></span><span>Category</span><span>${esc(x.cat || '—')}</span><span>From</span><span>${accChip(x.paidFrom)}</span><span>Kind</span><span>${esc(x.kind === 'unknown' ? 'Couldn’t explain' : KIND[x.kind] || '—')}</span><span>Rory knew</span><span>${esc(x.told === 'before' ? 'Before' : TOLD[x.told] || '?')}</span></div>${x.note ? `<p class="mut fs90">${esc(x.note)}</p>` : ''}${S.canWrite ? `<button class="btn small danger" data-act="spendDel" data-id="${esc(x.id)}">Delete</button>` : ''}`})}));
  const listHtml = buys.length ? `<section class="panel"><header><h2>All purchases</h2></header>${entryWeeks('buys', buys)}</section>` : '';
  const mStart = new Date(today().getFullYear(), today().getMonth(), 1);
  const monthList = S.spending.filter(x => pd(x.date) && pd(x.date) >= mStart);
  const whoPanel = `<section class="panel"><header><h2>Who spent what</h2><div class="seg" role="group">${[['week', 'This week'], ['month', new Intl.DateTimeFormat('en-IE', {month:'long'}).format(today())]].map(([k, l]) => `<button type="button" data-act="seg" data-form="view" data-key="who" data-val="${k}" aria-pressed="${(S.f.view?.who || 'week') === k}">${l}</button>`).join('')}</div></header>
    ${whoHtml((S.f.view?.who || 'week') === 'month' ? monthList : thisWeek, {empty: 'Nothing logged yet.'})}</section>`;
  const mc = monthCompare(monthStart(today()));
  const catHtml = `<section class="panel"><header><h2>Spending by category</h2><span class="mut fs85">Days 1–${mc.upto} of each month</span></header>${catPairs(mc.cur, mc.prev)}</section>`;
  return `<div class="stack">${form}${catHtml}${whoPanel}${sumHtml}${listHtml}</div>`;
}
/* ---------- check a purchase before buying it ---------- */
function checkVerdict(){
  const c = S.f.check; const price = num(c.price);
  if (!(price > 0) || !c.need || !c.told || !c.who) return null;
  const ws = weekStartOf(today()), cs = cardState(), cw = num(st().cardWeekly);
  const left = Math.max(0, jointShow(ws).v), th = num(st().ruleThreshold) || 20, hrs = num(st().coolHours) || 48;
  const days = cw > 0 ? Math.max(1, Math.round(price / cw * 7)) : null;
  const cost = c.paidFrom === 'card' && days ? ` On the card this adds about <b>${days} day${days > 1 ? 's' : ''}</b> before it’s paid off.` : '';
  { const W = woCheck(c, price); if (W && (W.cls === 'bad' || c.told !== 'no')) return W; }   // the way out: the card is frozen, the week has a limit
  if (c.told === 'no') return {cls:'bad', h:'Stop. Tell Rory first.', p:`If you can’t say it out loud to Rory right now, don’t buy it.${cost}`, act:'wish'};
  if (c.need === 'yes') return {cls:'ok', h:'OK. It’s a need and Rory knows.', p:`Log it so the report stays true.${cost}`, act:'log'};
  { const AD = advisor(); if (AD && AD.mode === 'tighten') return {cls:'bad', h:'Not this week. It’s a tighten week.', p:`Needs only until the money is steady: ${AD.red.join('; ')}. Put it on the wishlist: the advisor says when it’s time.`, act:'wish'};
    if (AD && price > AD.allowance && c.paidFrom === 'joint' && price <= left) return {cls:'warn', h:'It fits the free money, but not the wants money.', p:`This week ${money(AD.allowance)} is for wants; the rest of the free money goes to ${AD.sweepName} on Sunday. Put it on the wishlist and the advisor tells you when.`, act:'wish'}; }
  if (c.paidFrom === 'card' && cs && cs.bal > 0) return {cls:'bad', h:'Stop. Wants never go on the card.', p:`The AIB card still owes ${money(cs.bal)}.${cost} If you still want it, it goes on the wishlist and gets paid from the Joint account’s free money later.`, act:'wish'};
  if (c.paidFrom === 'joint' && !essentialsKnown()) return {cls:'bad', h:'Not yet: the shop comes first.', p:`The ${money(left)} in the Joint account is for the shop, cigarettes and drinks until the system knows what they really cost (from 2 full weeks of logging). Put it on the wishlist; the advisor says when it’s time.`, act:'wish'};
  if (c.paidFrom === 'joint' && price > left) return {cls:'bad', h:'Stop. Not in this week’s free money.', p:`The Joint account has ${money(left)} of free money left this week. Put it on the wishlist and save for it over a few weeks.`, act:'wish'};
  if (price > th) return {cls:'warn', h:`Wait ${hrs} hours.`, p:`Wants over ${money(th)} go on the wishlist first. If you still want it after ${hrs} hours and the free money covers it, buy it with Rory knowing.`, act:'wish'};
  return {cls:'ok', h:'OK from the free money.', p:`It fits this week’s free money (${money(left)} left) and Rory knows. Log it.`, act:'log'};
}
function checkPanel(){
  const v = checkVerdict();
  return `<section class="panel" id="checkPanel"><header><h2>Before you buy</h2><button class="btn small" data-act="todayOpen" data-v="">Close</button></header>
    <p class="mut">Answer honestly. Thirty seconds.</p>
    <div class="form">${field('check', 'what', 'What is it', {ph:'Nintendo game'})}${field('check', 'price', 'Price (€)', {money:true, ph:'69.99'})}${field('check', 'paidFrom', 'How would you pay', {select:[['joint','Joint account (free money)'],['card','AIB credit card'],['thiago',"Thiago's personal account"]]})}</div>
    <div class="fld"><span class="label">Who is buying?</span>${seg('check', 'who', Object.entries(WHO))}</div>
    <div class="fld"><span class="label">Do we need it, or do I want it?</span>${seg('check', 'need', [['yes','We need it'],['no','I want it']])}</div>
    <div class="fld"><span class="label">Does Rory know and agree, right now?</span>${seg('check', 'told', [['yes','Yes'],['no','Not yet']])}</div>
    ${v ? `<div class="verdict ${v.cls}"><h3>${v.h}</h3><p>${v.p}</p>${S.canWrite ? `<div class="actions">${v.act === 'wish' ? `<button class="btn strong" data-act="wishAdd">Put it on the wishlist</button>` : `<button class="btn strong" data-act="checkLog">Log the purchase</button>`}<button class="btn" data-act="checkClear">Clear</button></div>` : ''}</div>` : '<p class="mut">Fill in the price and the three questions to see the answer.</p>'}
    ${S.canWrite ? `<div class="cmpgo"><p class="mut">Several plans to choose from (individual, family, yearly)? Compare them first.</p><div class="actions"><button class="btn" data-act="cmpFromCheck">Compare plans</button></div></div>` : ''}
  </section>`;
}
