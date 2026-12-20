/* ==== loans, Klarna, and every debt together ==== */
/* ---------- loans (Humm and other finance) ---------- */
const LOAN_EVERY = {month:'Monthly', '2w':'Every 2 weeks', week:'Weekly'};
function loanInst(l){
  const n = Math.max(1, Math.round(num(l.n))), amt = num(l.instalment), first = pd(l.first);
  if (!first || !(amt > 0)) return [];
  const t = today(), out = [];
  for (let i = 0; i < n; i++){
    const d = billLeaves(l, l.every === 'week' ? addDays(first, 7 * i) : l.every === '2w' ? addDays(first, 14 * i) : addMonthsClamp(first, i));   // a direct debit (charge: work) waits for a working day
    const a = i === n - 1 && num(l.lastAmount) > 0 ? num(l.lastAmount) : amt;
    out.push({i: i + 1, n, d, amount: a, paid: d <= t, l});
  }
  return out;
}
const loanLabel = k => `${k.l.lender ? k.l.lender + ' · ' : ''}${k.l.what || 'Loan'} ${k.i}/${k.n}`;
function loanLeft(l, at){ const a = at || today(); return loanInst(l).filter(k => k.d > a).reduce((s, k) => s + k.amount, 0); }
function loanWeekly(l){
  const ks = loanInst(l); if (!ks.some(k => !k.paid)) return 0;
  const a = num(l.instalment); return l.every === 'week' ? a : l.every === '2w' ? a / 2 : a * 12 / 52;
}
function klarnaWeekly(p){
  const ks = klarnaInst(p); if (!ks.some(k => !k.paid)) return 0;
  const a = num(p.total) / Math.max(1, ks.length); return p.every === '2w' ? a / 2 : a * 12 / 52;
}
function otherDebtAt(dateIso){
  const d = pd(dateIso) || today();
  return S.loans.reduce((s, l) => s + loanLeft(l, d), 0) + S.klarna.flatMap(klarnaInst).filter(k => k.d > d).reduce((s, k) => s + k.amount, 0);
}
function debtAt(dateIso){ const b = balanceAt(dateIso); return (b ? num(b.amount) : 0) + otherDebtAt(dateIso); }
function debts(){
  const cs = cardState(), rows = [];
  if (cs && cs.bal > 0){ const pr = project(0); rows.push({kind:'card', name:'AIB credit card', left: cs.bal, end: pr && pr.payoff, note: pr && pr.payoff ? 'at the current weekly payment' : ''}); }
  for (const p of S.klarna){ const ks = klarnaInst(p), left = ks.filter(k => !k.paid).reduce((s, k) => s + k.amount, 0); if (left > 0) rows.push({kind:'klarna', name:`Klarna · ${p.what}`, left, end: ks[ks.length - 1].d, note: `${ks.filter(k => k.paid).length}/${ks.length} paid`}); }
  for (const l of S.loans){ const ks = loanInst(l), left = ks.filter(k => !k.paid).reduce((s, k) => s + k.amount, 0); if (left > 0) rows.push({kind:'loan', name:`${l.lender ? l.lender + ' · ' : ''}${l.what}`, left, end: ks[ks.length - 1].d, note: `${ks.filter(k => k.paid).length}/${ks.length} paid`}); }
  return {rows, total: rows.reduce((s, r) => s + r.left, 0)};
}
function debtsTable(dz){
  if (!dz.rows.length) return '<p class="mut">No debts recorded.</p>';
  return `<div class="ledger">${dz.rows.map(r => `<div class="lrow"><span class="d">${r.kind === 'card' ? 'Card' : r.kind === 'klarna' ? 'Klarna' : 'Loan'}</span><span class="n">${esc(r.name)} <small>${r.end ? `ends ${dlong(r.end)}` : 'no end date yet'}${r.note ? ` · ${esc(r.note)}` : ''}</small></span><span class="a">${money(r.left)}</span></div>`).join('')}</div>`;
}
function flowIn(){ return once('flowIn', () => {   // what comes in each week, and what the Bills Pocket, the Vault and the emergency fund take before the card
  const s = st();
  const income = incWeekly('thiago') + incWeekly('rory');   // everything here is per week; a monthly or 2-weekly pay counts as its weekly share
  const keep = keepWeekly('thiago') + keepWeekly('rory');
  const toJointRory = toJointWeekly('rory');
  const toJointThiago = toJointWeekly('thiago');
  const jointIn = toJointRory + toJointThiago;
  const tB = num(s.transferBills);
  const vaults = vaultBills().map(b => { const vs = vaultStatus(b); return {b, vs, weekly: vs.weekly}; });
  const tV = vaults.reduce((a, v) => a + v.weekly, 0);
  const needBills = accountNeed('bills');
  const needJoint = accountNeed('joint') + (essentialsLearned().amount || 0);   // the shop, cigarettes and drinks: what they really cost each week
  const needRory = accountNeed('rory'), needThiago = accountNeed('thiago');
  const tE = Math.max(0, num((S.plan || {}).efWeekly));
  return {income, keep, toJointRory, toJointThiago, jointIn, tB, tV, tE, vaults, cap: jointIn - tB - tV - tE,
    needBills, needJoint, needRory, needThiago, bufBills: tB - needBills, configured: income > 0};
}); }
function flow(){ return once('flow', () => {   // the week: this week's card payment (the way out's step while it runs) and what stays in the Joint after it
  const f = flowIn(), tC = woCardFor(weekStartOf(today())), jointDay = f.cap - tC;
  return {...f, tC, jointDay, tJ: jointDay, free: jointDay - f.needJoint};
}); }
/* ---------- Klarna plans ---------- */
function klarnaInst(p){
  const n = Math.max(1, Math.round(num(p.n) || 3)), tot = num(p.total), first = pd(p.first || p.date);
  if (!first || !(tot > 0)) return [];
  const base = Math.floor(tot / n * 100) / 100, t = today(), out = [];
  for (let i = 0; i < n; i++){
    const d = p.every === '2w' ? addDays(first, 14 * i) : addMonthsClamp(first, i);
    out.push({i: i + 1, n, d, amount: i === n - 1 ? Math.round((tot - base * (n - 1)) * 100) / 100 : base, paid: d <= t, p});
  }
  return out;
}
const klarnaLabel = k => `Klarna · ${k.p.what || 'purchase'} ${k.i}/${k.n}`;
function klarnaCardCharges(){ return S.klarna.filter(p => (p.paidFrom || 'card') === 'card').flatMap(klarnaInst).map(k => ({type: 'scheduled', date: iso(k.d), amount: k.amount, note: klarnaLabel(k), klarna: true})); }
function klarnaPlanHtml(p, opts = {}){
  const ks = klarnaInst(p), paid = ks.filter(k => k.paid).length, done = paid === ks.length;
  return `<div class="kplan${done ? ' done' : ''}"><div class="kh"><div><b>${esc(p.what || 'Purchase')}</b> <span class="mono">${money(p.total)}</span>${WHO[p.who] ? ` <span class="who ${WHO_C[p.who]}">${WHO[p.who]}</span>` : ''}<br><small class="mut">Bought ${dlong(pd(p.date))} · ${ks.length} instalments ${p.every === '2w' ? 'every 2 weeks' : 'monthly'} · ${(p.paidFrom || 'card') === 'card' ? 'charged to the AIB card' : 'from the Joint account'}</small></div><span class="chip ${done ? 'ok' : 'idle'}">${paid}/${ks.length} paid</span></div>
    <div class="kinst">${ks.map(k => `<div class="ki${k.paid ? ' paid' : ''}${opts.week && inWeek(iso(k.d), opts.week) ? ' now' : ''}"><span class="mono mut">${k.i}/${k.n}</span><b class="mono">${money(k.amount)}</b><small>${dshort(k.d)}</small><span class="chip ${k.paid ? 'ok' : 'idle'}">${k.paid ? 'Paid' : 'To pay'}</span></div>`).join('')}</div>
    ${opts.del && S.canWrite ? `<div class="actions"><button class="btn small danger" data-act="klDel" data-id="${esc(p.id)}">Delete plan</button></div>` : ''}</div>`;
}
function vKlarna(){
  const f = S.f.kl, n = Math.max(1, Math.round(num(f.n) || 3)), tot = num(f.total);
  const active = S.klarna.filter(p => klarnaInst(p).some(k => !k.paid)).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const finished = S.klarna.filter(p => !active.includes(p));
  const left = active.flatMap(klarnaInst).filter(k => !k.paid).reduce((a, k) => a + k.amount, 0);
  const form = S.canWrite ? `<div class="formbox"><h3>Log a Klarna purchase</h3><p class="mut fs90">Log it once, with the total. The page works out every instalment and its date.</p>
    <div class="form">${field('kl', 'what', 'What did you buy', {ph:'iPhone 18 Pro Max'})}${field('kl', 'total', 'Total (€)', {money:true, ph:'1690.00'})}${field('kl', 'date', 'Date of purchase', {type:'date'})}${field('kl', 'n', 'Instalments', {select:[['3','3'],['4','4'],['2','2'],['6','6'],['12','12']]})}${field('kl', 'every', 'How often', {select:[['month','Every month'],['2w','Every 2 weeks']]})}${field('kl', 'first', 'First payment', {type:'date', hint:'Usually the day you buy'})}${field('kl', 'paidFrom', 'Instalments charged to', {select:[['card','AIB credit card'],['joint','Joint account']]})}</div>
    <div class="fld"><span class="label">Who bought it?</span>${seg('kl', 'who', Object.entries(WHO))}</div>
    ${tot > 0 ? `<p class="tip">${n} instalments of about <b>${money(tot / n)}</b>${pd(f.first || f.date) ? `, from ${dlong(pd(f.first || f.date))}` : ''}.</p>` : ''}
    ${formEnd(S.tab === 'money', 'klSave', 'Save Klarna plan')}</div>` : '';
  return `<section class="panel"><header><h2>Klarna plans</h2>${left ? `<span class="mono">${money(left)} still to pay</span>` : '<span class="mut fs85">None running</span>'}</header>
    ${active.length ? `<div class="stack">${active.map(p => klarnaPlanHtml(p, {del: true, week: weekStartOf(today())})).join('')}</div>` : ''}
    ${form}
    ${finished.length ? `<details><summary>Finished plans (${finished.length})</summary><div class="stack mt10">${finished.map(p => klarnaPlanHtml(p, {del: true})).join('')}</div></details>` : ''}</section>`;
}
async function klSave(){
  const f = S.f.kl, total = Math.round(num(f.total) * 100) / 100, n = Math.round(num(f.n) || 3);
  if (!String(f.what || '').trim()) return (S.err = 'Say what you bought.', render());
  if (!(total > 0)) return (S.err = 'Enter the total in euros.', render());
  if (!pd(f.date)) return (S.err = 'Pick the date of purchase.', render());
  if (!WHO[f.who]) return (S.err = 'Choose who bought it.', render());
  if (!needDb()) return;
  S.err = '';
  const doc = {what: String(f.what).trim(), total, date: f.date, first: pd(f.first) ? f.first : f.date, n, every: f.every === '2w' ? '2w' : 'month', paidFrom: f.paidFrom === 'joint' ? 'joint' : 'card', who: f.who, at: new Date().toISOString()};
  try {
    await S.db.collection('klarna').add(doc);
    await logChange('card', `Klarna: ${doc.what} ${money(total)} in ${n} instalments of about ${money(total / n)}, ${doc.paidFrom === 'card' ? 'on the AIB card' : 'from the Joint account'} (${WHO[doc.who]})`, {tell: 'decided'});
    S.f.kl = {what: '', total: '', date: iso(today()), n: '3', every: 'month', first: '', paidFrom: 'card', who: ''}; toast('Klarna plan saved'); render();
  } catch (e) { writeErr(e); }
}
function loanHtml(l, opts = {}){
  const ks = loanInst(l), paid = ks.filter(k => k.paid).length, left = ks.filter(k => !k.paid).reduce((s, k) => s + k.amount, 0);
  const repay = ks.reduce((s, k) => s + k.amount, 0), fin = num(l.financed), next = ks.find(k => !k.paid), last = ks[ks.length - 1];
  const wk = opts.week ? ks.filter(k => inWeek(iso(k.d), opts.week)) : [];
  return `<div class="kplan${left ? '' : ' done'}"><div class="kh"><div><b>${esc(l.what || 'Loan')}</b>${l.lender ? ` <span class="mut">· ${esc(l.lender)}</span>` : ''}${WHO[l.who] ? ` <span class="who ${WHO_C[l.who]}">${WHO[l.who]}</span>` : ''}<br><small class="mut">${pd(l.start) ? `Taken ${dlong(pd(l.start))} · ` : ''}${ks.length} × ${money(l.instalment)} ${(LOAN_EVERY[l.every] || 'Monthly').toLowerCase()} · paid from ${esc(ACC[l.paidFrom || 'bills']?.short || 'Bills Pocket')}</small></div><span class="chip ${left ? 'idle' : 'ok'}">${paid}/${ks.length} paid</span></div>
    <div class="track" role="img" aria-label="${paid} of ${ks.length} instalments paid"><div class="fill" style="width:${(ks.length ? paid / ks.length * 100 : 0).toFixed(1)}%"></div></div>
    <div class="kv"><span>Still to pay</span><span>${money(left)}</span><span>Next payment</span><span>${next ? `${money(next.amount)} · ${dshort(next.d)}` : 'Finished'}</span><span>Last payment</span><span>${last ? dlong(last.d) : '—'}</span>${fin ? `<span>Amount financed</span><span>${money(fin)}</span><span>Total you repay</span><span>${money(repay)}</span><span>Cost of the credit</span><span>${money(Math.max(0, repay - fin))}</span>` : ''}</div>
    ${wk.length ? `<p><b>This week:</b> ${wk.map(k => `${k.i}/${k.n} ${money(k.amount)} on ${dshort(k.d)} (${k.paid ? 'paid' : 'to pay'})`).join(', ')}</p>` : ''}
    ${l.note ? `<p class="mut fs88">${esc(l.note)}</p>` : ''}
    ${opts.del ? `<details><summary>Full schedule</summary><div class="kinst mt8">${ks.map(k => `<div class="ki${k.paid ? ' paid' : ''}"><span class="mono mut">${k.i}/${k.n}</span><b class="mono">${money(k.amount)}</b><small>${dshort(k.d)} ${k.d.getFullYear()}</small><span class="chip ${k.paid ? 'ok' : 'idle'}">${k.paid ? 'Paid' : 'To pay'}</span></div>`).join('')}</div></details>${S.canWrite ? `<div class="actions"><button class="btn small danger" data-act="lnDel" data-id="${esc(l.id)}">Delete loan</button></div>` : ''}` : ''}</div>`;
}
function vLoans(){
  const f = S.f.ln, inst = num(f.instalment), n = Math.round(num(f.n)), fin = num(f.financed);
  const active = S.loans.filter(l => loanInst(l).some(k => !k.paid)), finished = S.loans.filter(l => !active.includes(l));
  const left = active.reduce((s, l) => s + loanLeft(l), 0);
  let preview = '';
  if (inst > 0 && n > 0){
    const lst = num(f.lastAmount) > 0 ? num(f.lastAmount) : inst, repay = inst * (n - 1) + lst;
    const first = pd(f.first), end = first ? (f.every === 'week' ? addDays(first, 7 * (n - 1)) : f.every === '2w' ? addDays(first, 14 * (n - 1)) : addMonthsClamp(first, n - 1)) : null;
    preview = `<p class="tip">You repay <b>${money(repay)}</b> in ${n} instalments${end ? `, the last on ${dlong(end)}` : ''}.${fin > 0 ? ` The credit costs ${money(Math.max(0, repay - fin))} on top of the ${money(fin)} financed.` : ''}</p>`;
  }
  const form = S.canWrite ? `<div class="formbox"><h3>Log a loan or finance plan</h3><p class="mut fs90">Humm, shop finance, a personal loan. Log it once and the page works out every instalment.</p>
    <div class="form">${field('ln', 'what', 'What was financed', {ph:'OLED TV'})}${field('ln', 'lender', 'Lender', {ph:'Humm'})}${field('ln', 'financed', 'Amount financed (€)', {money:true, ph:'1320.00', hint:'Price of what you bought'})}${field('ln', 'instalment', 'Instalment (€)', {money:true, ph:'55.00'})}${field('ln', 'n', 'Number of instalments', {money:true, ph:'24'})}${field('ln', 'every', 'How often', {select:[['month','Monthly'],['2w','Every 2 weeks'],['week','Weekly']]})}${field('ln', 'start', 'Date of the agreement', {type:'date'})}${field('ln', 'first', 'First instalment', {type:'date'})}${field('ln', 'paidFrom', 'Paid from', {select:[['bills','Bills Pocket (direct debit)'],['joint','Joint account'],['thiago',"Thiago's personal account"],['rory',"Rory's personal account"],['cash','Cash at home (emergencies only: rule 8)']]})}${field('ln', 'lastAmount', 'Last instalment, if different (€)', {money:true, ph:'Optional'})}${field('ln', 'note', 'Note', {ph:'Agreement number, anything useful', wide:true})}</div>
    <div class="fld"><span class="label">Whose purchase?</span>${seg('ln', 'who', Object.entries(WHO))}</div>
    ${preview}${formEnd(S.tab === 'money', 'lnSave', 'Save loan')}</div>` : '';
  return `<section class="panel"><header><h2>Loans and finance</h2>${left ? `<span class="mono">${money(left)} still to pay</span>` : ''}</header>
    ${active.length ? `<div class="stack">${active.map(l => loanHtml(l, {del: true, week: weekStartOf(today())})).join('')}</div>` : '<p class="mut">No loans running.</p>'}
    ${form}
    ${finished.length ? `<details><summary>Finished loans (${finished.length})</summary><div class="stack mt10">${finished.map(l => loanHtml(l, {del: true})).join('')}</div></details>` : ''}</section>`;
}
async function lnSave(){
  const f = S.f.ln, r2 = v => Math.round(num(v) * 100) / 100, n = Math.round(num(f.n));
  if (!String(f.what || '').trim()) return (S.err = 'Say what was financed.', render());
  if (!(r2(f.instalment) > 0)) return (S.err = 'Enter the instalment amount.', render());
  if (!(n >= 1 && n <= 600)) return (S.err = 'Enter how many instalments there are.', render());
  if (!pd(f.first)) return (S.err = 'Pick the date of the first instalment.', render());
  if (!needDb()) return;
  S.err = '';
  const doc = {what: String(f.what).trim(), lender: String(f.lender || '').trim(), financed: r2(f.financed), instalment: r2(f.instalment), n, every: ['2w', 'week'].includes(f.every) ? f.every : 'month', first: f.first, start: pd(f.start) ? f.start : '', paidFrom: f.paidFrom || 'bills', lastAmount: r2(f.lastAmount), who: WHO[f.who] ? f.who : 'both', note: String(f.note || '').trim(), at: new Date().toISOString()};
  try {
    await S.db.collection('loans').add(doc);
    await logChange('loan', `Loan added: ${doc.lender ? doc.lender + ' · ' : ''}${doc.what}, ${n} × ${money(doc.instalment)} ${LOAN_EVERY[doc.every].toLowerCase()} from ${dlong(pd(doc.first))}, paid from ${ACC[doc.paidFrom].short}`);
    S.f.ln = {what: '', lender: '', financed: '', instalment: '', n: '', every: 'month', start: '', first: '', paidFrom: 'bills', lastAmount: '', who: 'both', note: ''}; toast('Loan saved'); render();
  } catch (e) { writeErr(e); }
}
