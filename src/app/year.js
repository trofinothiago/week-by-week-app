/* ==== the year: the tax summary and the year report, closed for good each January ==== */
/* ---------- Money → Tax: a yearly summary for Ireland, for reference only (its rules live in config/facts.taxYear, each with its official source) ---------- */
const TAX_HOSTS = ['revenue.ie', 'citizensinformation.ie', 'gov.ie'];
const TAX_ST = {likely: ['ok', 'Likely to count'], check: ['warn', 'To check'], no: ['bad', 'Probably not']};
const taxRule = id => (fact('taxYear').rules || []).find(r => r.id === id) || {};
const taxSrc = r => r.url ? ` <a href="${esc(r.url)}" target="_blank" rel="noopener">Source</a>` : '';
function taxKind(what){   // which of Revenue's health rules fits an expense, from what it was
  const w = String(what || '').toLowerCase();
  if (/psychiatr|doctor|\bgp\b|consultant|hospital/.test(w)) return {st: 'likely', r: 'doctor'};
  if (/psycholog|psychother|counsel/.test(w)) return {st: 'no', r: 'psych'};
  if (/hearing/.test(w)) return {st: 'likely', r: 'hearing'};
  if (/medic|pharmac|prescri|tablet|drug/.test(w)) return {st: 'check', r: 'meds'};
  return {st: 'check', r: 'health'};
}
function taxYear(y){   // what the app knows for one tax year (the calendar year): each pay ticked (what reached the Joint plus what was kept), health expenses, savings interest
  const Y = String(y), t = today(), a = new Date(y - 1, 11, 31), z = new Date(y, 11, 31) < t ? new Date(y, 11, 31) : t, inc = {thiago: {tot: 0, by: {}}, rory: {tot: 0, by: {}}};
  for (const r of a < t ? paydayRows(a, z) : []) if (r.done){ const v = r.amt + keepPay(r.who), k = iso(r.d).slice(0, 7), I = inc[r.who]; I.tot += v; I.by[k] = (I.by[k] || 0) + v; }
  const health = [];
  for (const x of S.spending) if (x.cat === 'Health' && String(x.date || '').startsWith(Y) && pd(x.date)) health.push({id: x.id, d: pd(x.date), what: x.what || 'Health', amt: num(x.amount), from: x.paidFrom, ...taxKind(x.what)});
  for (const b of S.bills) if (b.cat === 'Health') for (const h of b.history || []) if (String(h.date || '').startsWith(Y) && pd(h.date)){
    const wz = h.wiseId ? S.wise.find(v => v.id === h.wiseId) : null, fee = wz ? num(wz.fee) : 0;   // the Wise fee isn't health care
    health.push({id: `${b.id}:${h.date}`, d: pd(h.date), what: b.name, amt: num(h.amount) - fee, fee, from: b.account, vault: !!b.vault, ...taxKind(b.name)}); }
  health.sort((p, q) => q.d - p.d);
  const sum = k => health.filter(x => !k || x.st === k).reduce((v, x) => v + x.amt, 0);
  let net = 0; for (const [d, v] of Object.entries(efSeries().byDay)) if (d.startsWith(Y)) net += v;
  const s0 = st().startedOn || '';
  return {y, inc, health, tot: sum(), likely: sum('likely'), check: sum('check'), no: sum('no'), net, gross: net / (1 - factV('dirt', `${Y}-12-31`) / 100), from: s0.startsWith(Y) ? pd(s0) : null};
}
function taxYears(){   // this year back to the first year the app knows anything about
  const s0 = pd(st().startedOn), first = [s0 ? s0.getFullYear() : today().getFullYear(), ...S.bills.filter(b => b.cat === 'Health').flatMap(b => (b.history || []).map(h => pd(h.date)).filter(Boolean).map(d => d.getFullYear()))];
  const out = []; for (let y = today().getFullYear(); y >= Math.min(...first); y--) out.push(y); return out;
}
function taxHealth(add){   // for the self-check: every rule of the tax summary comes from an official source
  for (const r of fact('taxYear').rules || []){ let h = ''; try { h = new URL(r.url).hostname; } catch (e) { h = ''; }
    if (!TAX_HOSTS.some(x => h === x || h.endsWith('.' + x))) add('warn', 'Tax summary', `A rule has no official source (revenue.ie, citizensinformation.ie or gov.ie): “${String(r.t || r.id || '').slice(0, 60)}”.`); }
}
const taxRow = (dot, txt, sub, end, body) => `<details><summary class="ios-row"><span class="dot ${dot}"></span><span class="txt">${txt}${sub ? `<small>${sub}</small>` : ''}</span><span class="end">${end}${ico('chev')}</span></summary><div class="rowbody">${body}</div></details>`;   // one tidy iPhone row that opens its detail underneath
function taxGlance(T){   // the answer first: four numbers, like Today's tiles
  const typ = who => st()[WHO_INC[who].type] || WHO_INC[who].def, sub = who => typ(who) === 'welfare' ? 'Illness Benefit, taxable' : typ(who) === 'salary' ? 'Salary, after tax' : 'Other income';
  const tile = (icon, label, big, small) => `<div class="ios-tile"><span class="t">${ico(icon)}${label}</span><b>${big}</b><small>${small}</small></div>`;
  return `<section class="ios-sec"><h2>${T.y} <small>for reference only</small></h2><div class="ios-grid">
    ${tile('euro', 'Thiago', money(T.inc.thiago.tot), sub('thiago'))}${tile('euro', 'Rory', money(T.inc.rory.tot), sub('rory'))}
    ${tile('plus', 'Health', money(T.tot), `${money(T.likely)} likely to count`)}${tile('umbrella', 'Savings interest', money(T.net), 'after DIRT, estimate')}
  </div>${T.from ? `<p class="mut fs85 tnote">The app knows from ${dlong(T.from)}, plus the bill payments logged before it.</p>` : ''}</section>`;
}
function taxNext(T){
  const y = T.y, row = (when, what) => `<div class="ios-row"><span class="dot idle"></span><span class="txt">${when}<small>${what}</small></span><span class="end"></span></div>`;
  return `<section class="ios-sec"><h2>What’s next</h2><div class="ios-list">${today() < new Date(y + 1, 0, 15) ? row(`Mid-January ${y + 1}`, `Each of you: open the ${y} Preliminary End of Year Statement in myAccount`) : row('Now', `Each of you: open the ${y} Preliminary End of Year Statement in myAccount`)}${T.likely > 0 ? row(`By 31 Dec ${y + 4}`, `The last day to claim ${y}’s health expenses`) : ''}</div></section>`;
}
function taxIncome(T){
  const part = (who, nm, sub, txt) => { const by = T.inc[who].by, ks = Object.keys(by).sort();
    return taxRow('idle', nm, sub, money(T.inc[who].tot), `${ks.length ? `<div class="kv">${ks.map(k => `<span>${esc(fMon.format(pd(`${k}-01`)))}</span><span>${money(by[k])}</span>`).join('')}</div>` : '<p class="mut">No pays ticked in this year.</p>'}<p class="mut fs85">${txt}</p>`); };
  return `<section class="ios-sec"><h2>Income <small>${money(T.inc.thiago.tot + T.inc.rory.tot)}</small></h2><div class="ios-list">
    ${part('thiago', 'Thiago', 'Illness Benefit', `What the Department paid; it pays without taking tax. ${esc(taxRule('ib').t || '')}`)}
    ${part('rory', 'Rory', 'Salary, as it reached his account', 'After tax. His pay before tax, and the tax, PRSI and USC taken, are in his Employment Detail Summary.')}
  </div></section>`;
}
function taxHealthList(T){   // grouped by what Revenue's rules say, the totals first; each expense one line inside
  const grp = k => { const L = T.health.filter(x => x.st === k); if (!L.length) return '';
    const rules = [...new Set(L.map(x => x.r))].map(r => `<p class="fs90">${esc(taxRule(r).t || '')}${taxSrc(taxRule(r))}</p>`).join('');
    const item = x => `<div class="taxitem"><span>${esc(x.what)}<small>${dshort(x.d)} · ${esc((ACC[x.from] || {}).short || x.from || '')}${x.fee ? ` · ${money(x.fee)} Wise fee left out` : ''}</small></span><b>${money(x.amt)}</b></div>`;
    return taxRow(TAX_ST[k][0], TAX_ST[k][1], `${L.length} expense${L.length === 1 ? '' : 's'}`, money(L.reduce((v, x) => v + x.amt, 0)), `${L.map(item).join('')}${rules}`); };
  return `<section class="ios-sec"><h2>Health expenses <small>${money(T.tot)}</small></h2>${T.health.length ? `<div class="ios-list">${grp('likely')}${grp('check')}${grp('no')}</div>
    <p class="mut fs85 tnote">Keep every receipt for 6 years (and the prescription for medicines). Paid with shared money, each of you claims only the part he paid.</p>` : '<p class="mut tnote">No health expenses logged in this year.</p>'}</section>`;
}
function taxInterest(T){
  return `<section class="ios-sec"><h2>Savings interest</h2><div class="ios-list">
    ${taxRow('ok', 'Revolut savings', `before DIRT about ${money(T.gross)}`, money(T.net), `<p class="fs90">${esc(taxRule('dirt').t || '')}${taxSrc(taxRule('dirt'))}</p><p class="mut fs85">An estimate from the fund’s balance and rate; Revolut’s yearly statement has the real figures.</p>`)}
    ${taxRow('warn', 'Nubank', 'the app can’t see it', 'Check', `<p class="fs90">${esc(taxRule('foreign').t || '')}${taxSrc(taxRule('foreign'))}</p><p class="mut fs85">Look at its statement for any interest (rendimento) in ${T.y}.</p>`)}
  </div></section>`;
}
function taxWhere(T){
  const link = (txt, sub, url) => `<a class="ios-row" href="${esc(url)}" target="_blank" rel="noopener"><span class="dot idle"></span><span class="txt">${txt}<small>${sub}</small></span><span class="end">${ico('chev')}</span></a>`;
  return `<section class="ios-sec"><h2>Where to check</h2><div class="ios-list">
    ${link('Preliminary End of Year Statement', `Each of you · myAccount → Review your tax for the previous 4 years → ${T.y}`, 'https://www.citizensinformation.ie/en/money-and-tax/tax/income-tax/how-to-review-your-paye-tax/')}
    ${link('Rory’s Employment Detail Summary', 'His pay before tax, and the tax, PRSI and USC taken', 'https://www.citizensinformation.ie/en/employment/employment-rights-and-conditions/pay-and-employment/employment-detail-summary/')}
    ${link('Claim health expenses', 'Income Tax Return → Tax Credits & Reliefs → Health', 'https://www.revenue.ie/en/personal-tax-credits-reliefs-and-exemptions/health-and-age/health-expenses/how-do-you-claim-health-expenses.aspx')}
    ${link('Not sure something counts?', 'Citizens Information; or ask Revenue in MyEnquiries', 'https://www.citizensinformation.ie/en/money-and-tax/tax/income-tax-credits-and-reliefs/taxation-and-medical-expenses/')}
  </div></section>`;
}
function taxRules(){
  const F = fact('taxYear'), R = F.rules || [];
  return `<section class="ios-sec"><h2>Rules we use <small>checked ${dshort(pd(F.checked))}</small></h2><div class="ios-list">${taxRow('ok', `${R.length} rules`, 'Revenue and Citizens Information', '', `<ol class="rules">${R.map(r => `<li>${esc(r.t || '')}${taxSrc(r)}</li>`).join('')}</ol><p class="mut fs85">Claude re-checks them with the other rules every Sunday morning.</p>`)}</div>
    <p class="mut fs85 tnote">Not tax advice. Revenue’s figures always win; for personal advice, Citizens Information or a tax adviser.</p></section>`;
}
/* ---------- Money → Year: the whole year counted, for both of us. Live during the year; from 15 January Thiago closes it, and a closed year can never be changed (the database refuses: supabase/005_closed_years.sql) ---------- */
const r2all = o => JSON.parse(JSON.stringify(o, (k, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v));
function yearData(y){   // everything the app counted for one calendar year, as plain numbers: what a closed year keeps
  const Y = String(y), t = today(), s0 = pd(st().startedOn), a = s0 && s0.getFullYear() === y ? s0 : new Date(y, 0, 1), z = new Date(y, 11, 31) < t ? new Date(y, 11, 31) : t;
  const months = []; let interest = 0;
  for (let m = 0; m < 12; m++){ const r = monthResult(new Date(y, m, 1)); if (!r) continue; months.push({m: iso(r.a0).slice(0, 7), in: r.inSum, bills: -r.billSum, spend: -r.spendSum, out: -r.outSum, net: r.net, end: monthEnding(r), partial: r.partial, cur: r.isCur});
    interest -= r.rows.filter(x => /^Card interest/.test(x.name)).reduce((v, x) => v + x.amt, 0); }   // the same card interest each month counts (the statement's, or the estimate until it's typed)
  const sum = k => months.reduce((v, x) => v + x[k], 0), sp = S.spending.filter(x => String(x.date || '').startsWith(Y) && x.date >= iso(a)), cats = {};
  for (const x of sp.filter(sharedBuy)){ const c = x.kind === 'unknown' ? 'Unexplained' : x.cat || 'Other'; cats[c] = (cats[c] || 0) + num(x.amount); }   // the purchases the months count as money out
  const ck = sortedChecks().filter(c => c.date.startsWith(Y)), at = c => c ? {d: c.date, card: num(c.card), ef: num(c.ef), net: checkNet(c)} : null, live = t <= new Date(y, 11, 31), cs = cardState();
  const end = live ? {d: iso(t), card: cs ? cs.bal : 0, ef: efEstimate().amount} : at(ck[ck.length - 1]);   // while the year runs: now, like Today; once it's over: its last money check
  const dec = S.changelog.filter(c => String(c.date || '').startsWith(Y) && ['yes', 'no', 'na'].includes(c.rory)), T = taxYear(y);
  return r2all({y, from: iso(a), to: iso(z), done: t > new Date(y, 11, 31), months, in: sum('in'), bills: sum('bills'), spend: sum('spend'), out: sum('out'), net: sum('net'), cats,
    start: at(ck[0]), end, interest,
    rules: {slips: sp.filter(isSlip).length, impulse: sp.filter(x => x.kind === 'impulse').reduce((v, x) => v + num(x.amount), 0), unexplained: cats.Unexplained || 0, pocket: sp.filter(x => x.paidFrom === 'bills').reduce((v, x) => v + num(x.amount), 0)},
    decisions: {together: dec.filter(c => c.rory === 'yes').length, without: dec.filter(c => c.rory === 'no').length, other: dec.filter(c => c.rory === 'na').length},
    tax: {thiago: T.inc.thiago.tot, rory: T.inc.rory.tot, health: T.tot, likely: T.likely, interest: T.net}});
}
const yearDoc = y => S.years.find(d => d.id === String(y)) || null;
function yearShown(y){   // a closed year shows what was closed; with what's logged now beside it, when something changed after
  const doc = yearDoc(y), live = yearData(y), D = doc && doc.data && typeof doc.data === 'object' ? doc.data : null;
  const moved = D ? ['in', 'out', 'spend', 'bills', 'net'].some(k => Math.abs(num(D[k]) - num(live[k])) >= .01) || Math.abs(num((D.tax || {}).health) - num(live.tax.health)) >= .01 : false;
  return {Y: D || live, live, doc, closed: !!D, moved};
}
const yearToClose = () => { const t = today(), y = t.getFullYear() - 1, s0 = pd(st().startedOn); return S.canWrite && s0 && s0.getFullYear() <= y && t >= new Date(y + 1, 0, 15) && !yearDoc(y) ? y : null; };   // from 15 January: December's receipts and the card statement are in
const yearLine = Y => `money in ${money(Y.in)}, money out ${money(Y.bills + Y.spend + Y.out)}, ${Y.net >= 0 ? 'in the black by' : 'in the red by'} ${money(Math.abs(Y.net))}`;
async function yearClose(y){   // two taps; the year is written once and can never be changed afterwards, Rory is told
  if (!needDb() || yearToClose() !== y) return;
  if (S.confirmYr !== y){ S.confirmYr = y; render(); toast('Tap again to close it. A closed year can never be changed.'); return; }
  S.confirmYr = null; const live = yearData(y);
  try { await S.db.doc(`years/${y}`).set({y, data: live, closedOn: iso(today()), at: new Date().toISOString()});
    await logChange('report', `Closed the ${y} year report for good: ${yearLine(live)}.`, {tell: 'report', short: `Our ${y} year report is ready: ${yearLine(live)}.`}); toast('Closed'); render(); }
  catch (e) { writeErr(e); render(); }
}
function yearHealth(add){   // for the self-check: a closed year that can't be read
  for (const d of S.years) if (!d.data || typeof d.data !== 'object' || String(d.data.y) !== d.id) add('warn', 'Year report', `The closed ${d.id} year report can’t be read: reopen it and close it again.`);
}
function yearTiles(Y){
  const tile = (icon, label, big, small, cls) => `<div class="ios-tile"><span class="t">${ico(icon)}${label}</span><b class="${cls || ''}">${big}</b><small>${small}</small></div>`;
  return `<div class="ios-grid">${tile('addin', 'Money in', money(Y.in), 'pays and money added')}${tile('pay', 'Money out', money(Y.bills + Y.spend + Y.out), 'bills and purchases')}
    ${tile('card', 'Card owes', Y.end ? money(Y.end.card) : '—', Y.start ? `from ${m0(Y.start.card)}` : 'no money check yet')}${tile('umbrella', 'Emergency fund', Y.end ? money(Y.end.ef) : '—', Y.start ? `from ${m0(Y.start.ef)}` : 'no money check yet')}</div>`;
}
function yearView(y){   // Thiago's screen: the answer first, the detail one tap away
  const {Y, doc, closed, moved} = yearShown(y), out = Y.bills + Y.spend + Y.out, row = (dot, txt, sub, end) => `<div class="ios-row"><span class="dot ${dot}"></span><span class="txt">${txt}${sub ? `<small>${sub}</small>` : ''}</span><span class="end">${end}</span></div>`;
  const state = closed ? `Closed for good on ${dshort(pd(doc.closedOn))}` : Y.done ? (yearToClose() === y ? 'Over: ready to close' : 'Over: it closes from 15 January') : `So far, to ${dshort(pd(Y.to))}`;
  const cats = catRows(Object.fromEntries(Object.entries(Y.cats).filter(([c]) => !ESS_CATS.includes(c))), 12), ess = ESS_CATS.reduce((v, c) => v + num(Y.cats[c]), 0);
  const C = RC_LIVE, chart = Y.months.length ? `<div class="ios-list pad"><div class="chartwrap">${resultColsSVG(Y.months.map(x => ({a: pd(`${x.m}-01`), v: x.partial ? null : x.end, proj: x.cur})), C)}</div><p class="mut fs85">Green: more came in than went out. A month the app only saw part of shows “no data”.</p></div>` : '';
  const after = closed && moved ? row('idle', `Logged after ${y} closed`, 'it counts everywhere else, not in this report', '') : '';
  const close = yearToClose() === y ? `<div class="actions"><button class="btn strong" data-act="yearClose" data-v="${y}">${S.confirmYr === y ? 'Sure? It can never be changed' : `Close the ${y} report for good`}</button></div><p class="mut fs85 tnote">Everything above is what will be kept. Rory is told it’s ready.</p>` : '';
  return `<section class="ios-sec"><h2>${y} <small>${state}</small></h2>${yearTiles(Y)}
      <div class="ios-list">${row(Y.net >= 0 ? 'ok' : 'bad', Y.net >= 0 ? 'In the black' : 'In the red', `${Y.done || closed ? 'the year' : 'the year so far'}, from ${dshort(pd(Y.from))}`, `${Y.net >= 0 ? '+' : '−'}${money(Math.abs(Y.net))}`)}${after}</div>
      ${Y.from.slice(5) !== '01-01' ? `<p class="mut fs85 tnote">The app knows from ${dlong(pd(Y.from))}, so this year is short.</p>` : ''}</section>
    <section class="ios-sec"><h2>Month by month</h2>${chart || '<p class="mut tnote">No month counted yet.</p>'}</section>
    <section class="ios-sec"><h2>Where it went <small>${money(out)}</small></h2><div class="ios-list">
      ${row('idle', 'Bills and debts', `with Wise${Y.interest ? ` and ${money(Y.interest)} card interest` : ''}`, money(Y.bills))}${row('idle', 'Shop, cigarettes and drinks', ['Groceries', 'Cigarettes', 'Drinks'].map(c => `${c === 'Groceries' ? 'shop' : c.toLowerCase()} ${money(num(Y.cats[c]))}`).join(' · '), money(ess))}
      ${taxRow('idle', 'Other purchases', cats.length ? cats.slice(0, 2).map(c => esc(c.label)).join(', ') : 'none', money(Y.spend - ess), `<div class="kv">${cats.map(c => `<span>${esc(c.label)}</span><span>${money(c.v)}</span>`).join('')}</div>`)}
      ${Y.out ? row('idle', 'Moved to a personal account', '', money(Y.out)) : ''}</div></section>
    <section class="ios-sec"><h2>Our rules</h2><div class="ios-list">
      ${row(Y.rules.slips ? 'bad' : 'ok', 'Slips', 'impulse, or Rory told after', String(Y.rules.slips))}${row(Y.rules.impulse ? 'warn' : 'ok', 'Impulse buys', '', money(Y.rules.impulse))}
      ${row(Y.rules.unexplained ? 'warn' : 'ok', 'Money we couldn’t explain', '', money(Y.rules.unexplained))}${row(Y.rules.pocket ? 'warn' : 'ok', 'Bills Pocket card used', 'rule 1', money(Y.rules.pocket))}</div></section>
    <section class="ios-sec"><h2>Decisions</h2><div class="ios-list">${row('ok', 'Decided together', '', String(Y.decisions.together))}${row(Y.decisions.without ? 'bad' : 'ok', 'Decided without Rory', '', String(Y.decisions.without))}${row('idle', 'Not a choice', 'a price rise, a real bill', String(Y.decisions.other))}</div></section>
    ${close}<div class="actions"><button class="btn" data-act="pdf" data-v="${y}"${S.busy ? ' disabled' : ''}>${S.busy ? 'Making the PDF…' : `Download the ${y} PDF`}</button></div>${S.canWrite ? `<div class="ios-list"><details><summary class="ios-row"><span class="dot idle"></span><span class="txt">See it as Rory sees it<small>his own design, the same as the PDF</small></span><span class="end">${ico('chev')}</span></summary><div class="rowbody full"><div class="preview">${yearBoard(Y, false)}</div></div></details></div>` : ''}`;
}
function yearBoard(Y, forPdf){   // the year in Rory's own design (his view, and the PDF): the answer first, in plain words; the rest one tap away on his phone
  const C = forPdf ? RC_PAPER : RC_LIVE, st0 = Y.net >= 0 ? 'ok' : 'bad', out = Y.bills + Y.spend + Y.out, ess = ESS_CATS.reduce((v, c) => v + num(Y.cats[c]), 0);
  const big = (label, v, sub) => `<div class="bk"><span class="bl">${label}</span><b>${v}</b><small>${sub}</small></div>`;
  const li = (bad, t) => `<li class="${bad ? 'warn' : 'ok'}"><span class="bi">${bad ? '!' : '✓'}</span>${t}</li>`;
  const cardUp = Y.start && Y.end ? Y.end.card - Y.start.card : null;
  const why = `${Y.net >= 0 ? `${m0(Y.net)} more came in than went out` : `${m0(-Y.net)} more went out than came in`}${cardUp != null && Math.abs(cardUp) >= 1 ? `${(cardUp > 0) === (Y.net >= 0) ? ', but' : ', and'} the card ${cardUp > 0 ? 'went up' : 'came down'} ${m0(Math.abs(cardUp))} since ${dshort(pd(Y.start.d))}` : ''}.`;
  const parts = [
    {k: 'ywhere', t: 'Where it went', s: m0(out), body: donutHTML([{label: 'Bills and debts', v: Y.bills, c: C.s1}, {label: 'Shop, cigarettes, drinks', v: ess, c: C.s2}, {label: 'Other purchases', v: Y.spend - ess, c: C.s3}, {label: 'To a personal account', v: Y.out, c: C.s4}], {big: m0(out), small: 'out'}, C, 'Where the money went')},
    {k: 'yrules', t: 'Our rules', s: Y.rules.slips || Y.decisions.without ? `${Y.rules.slips} slip${Y.rules.slips === 1 ? '' : 's'}` : 'all kept', bad: !!(Y.rules.slips || Y.decisions.without), body: `<ul class="bheads">${li(Y.rules.slips, `${Y.rules.slips} slip${Y.rules.slips === 1 ? '' : 's'}`)}${li(Y.rules.unexplained, `${m0(Y.rules.unexplained)} we couldn’t explain`)}${li(Y.rules.pocket, `${m0(Y.rules.pocket)} from the Bills Pocket card`)}${li(Y.decisions.without, `${Y.decisions.together} decided together, ${Y.decisions.without} without Rory`)}</ul>`},
    {k: 'ytax', t: 'Tax year', s: 'for reference', wide: true, body: `<ul class="bheads">${li(false, `Thiago: ${m0(Y.tax.thiago)} Illness Benefit (the Department tells Revenue)`)}${li(false, `Rory: ${m0(Y.tax.rory)} pay, after tax`)}${li(false, `Health: ${m0(Y.tax.health)}, about ${m0(Y.tax.likely)} likely to count`)}${li(false, `From mid-January: each of us opens his Preliminary End of Year Statement in myAccount`)}</ul><p class="bmut bsmall">For reference, not tax advice.</p>`}];
  return `<div class="board">
    <div class="bhead"><div><span class="bl">Hi Rory · here’s our year</span><h2>${Y.y}${Y.done ? '' : ' so far'}</h2></div><div class="bverdict ${st0}"><span>${st0 === 'ok' ? '✓' : '✕'}</span>${st0 === 'ok' ? 'In the black' : 'In the red'} ${m0(Math.abs(Y.net))}</div></div>
    <p class="bwhy ${cardUp != null && cardUp > 0 ? 'warn' : st0}">${esc(why)}</p>
    <div class="bkpis">${big('Money in', m0(Y.in), 'pays, refunds, money added')}${big('Money out', m0(out), 'bills, debts, purchases')}${big('Card owes', Y.end ? m0(Y.end.card) : '—', Y.start ? `from ${m0(Y.start.card)}` : '')}${big('Emergency fund', Y.end ? m0(Y.end.ef) : '—', Y.start ? `from ${m0(Y.start.ef)}` : '')}</div>
    ${Y.months.length ? `<section class="bcard wide"><h3>Each month <span class="bh">more in than out is green</span></h3><div class="chartwrap">${resultColsSVG(Y.months.map(x => ({a: pd(`${x.m}-01`), v: x.partial ? null : x.end, proj: x.cur})), C)}</div></section>` : ''}
    ${forPdf ? `<div class="bgrid">${bsec(parts[0], true)}${bsec(parts[1], true)}</div>${bsec(parts[2], true)}` : `<span class="bl">The details · tap a line to open it</span>${parts.map(x => bsec(x, false)).join('')}`}
    <p class="bfoot">${Y.from.slice(5) !== '01-01' ? `Counted from ${dlong(pd(Y.from))}, when we started. ` : ''}${forPdf ? `Made ${dlong(today())} · every number comes from our Week by Week system` : ''}</p>
  </div>`;
}
function yearPick(form, ys){   // the last 6 years as tabs (Ireland keeps records 6 years); a closed year older than that stays for good, one tap away
  const tab = list => seg(form, 'y', list.map(v => [String(v), String(v)])), n = ys.length - 6;
  return {tabs: ys.length > 1 ? tab(ys.slice(0, 6)) : '', older: n > 0 ? `<div class="ios-list">${taxRow('idle', 'Older years', `${n} year${n === 1 ? '' : 's'}, kept for good`, '', `<div class="actions">${tab(ys.slice(6))}</div>`)}</div>` : ''};
}
function vYear(){
  const ys = taxYears(); S.f.year.y ||= String(yearToClose() || ys[0]); const y = ys.includes(Number(S.f.year.y)) ? Number(S.f.year.y) : ys[0], T = taxYear(y), view = S.f.year.view === 'tax' ? 'tax' : 'year';
  const P = yearPick('year', ys);
  return `<div class="stack"><div class="actions">${P.tabs}${seg('year', 'view', [['year', 'The year'], ['tax', 'Tax']])}</div>${P.older}
    ${view === 'tax' ? `${taxGlance(T)}${taxNext(T)}${taxHealthList(T)}${taxIncome(T)}${taxInterest(T)}${taxWhere(T)}${taxRules()}` : yearView(y)}</div>`;
}
