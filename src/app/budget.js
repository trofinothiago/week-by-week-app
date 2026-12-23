/* ==== the month: income promised to bills, month by month, what if ==== */
/* ---------- budget commitments ---------- */
const SAVE_BG = 'var(--pocket)';
const BUD = [['bills', 'Bills', 'var(--s1)'], ['reserve', 'Reserve for bills not listed yet', 'var(--bills)'], ['extra', 'More to the Bills Pocket and the Vault than the bills’ average', 'color-mix(in srgb,var(--s1) 45%,var(--s2))'], ['vaults', 'Vaults (yearly and 2-monthly bills)', 'var(--s2)'], ...ESS_BUD.map(([k, , l, col]) => [k, l, col]), ['debts', 'Loans and Klarna', 'var(--s4)'], ['card', 'Credit card payment', 'var(--s5)'], ['personal', 'Kept by each of us', 'var(--s6)']];
const monthStart = d => new Date(d.getFullYear(), d.getMonth(), 1);
const monthEnd = d => new Date(d.getFullYear(), d.getMonth() + 1, 0);
const instMonthly = (amt, every) => every === 'week' ? amt * 52 / 12 : every === '2w' ? amt * 26 / 12 : amt;
function commitAt(m0, opt = {}){
  const m1 = monthEnd(m0), s = st(), mo = w => w * 52 / 12, rm = new Set(opt.remove || []);
  const g = {bills: 0, reserve: 0, extra: 0, vaults: 0, ...Object.fromEntries(ESS_BUD.map(([k]) => [k, 0])), debts: 0, card: 0, personal: mo(keepWeekly('thiago') + keepWeekly('rory')), whatif: 0, saving: opt.noSaving ? 0 : mo(Math.max(0, num((S.plan || {}).efWeekly)))};
  const income = mo(incWeekly('thiago') + incWeekly('rory'));
  for (const b of activeBills()){
    if (rm.has('b:' + b.id) || b.account === 'rory' || b.account === 'thiago') continue;
    const v = b.freq === 'instal' ? instMonth(b, m0) : monthlyEq(b); if (b.vault) g.vaults += v; else g.bills += v;
  }
  { const L = essentialsLearned(), by = Object.values(L.by).reduce((t, v) => t + v, 0);   // what the shop, cigarettes and drinks really cost, each on its own line: their weekly total (rounded up to €5) shared by what each really costs
    if (L.amount && by > 0) for (const [k, cat] of ESS_BUD) g[k] = L.amount * 52 / 12 * (L.by[cat] || 0) / by; }
  if (s.holdBills && !rm.has('reserve')){ const f0 = flow(); g.reserve = Math.max(0, f0.tB - f0.needBills) * 52 / 12; }   // the Bills Pocket reserve for bills not in the system yet is money already promised
  if (!rm.has('extra')){ const f0 = flowIn(), cur = m0 <= today() && today() <= m1;   // what really goes to the Bills Pocket and the Vault each week is promised too, not only the bills' average: the Pocket's cushion, and the Vault catching up (this month only: it eases as the Vault fills)
    g.extra = (s.holdBills ? 0 : mo(Math.max(0, f0.tB - f0.needBills))) + (cur ? Math.max(0, mo(f0.tV) - g.vaults) : 0); }
  for (const l of S.loans){ if (rm.has('l:' + l.id)) continue; const ks = loanInst(l); if (ks.length && ks[0].d <= m1 && ks[ks.length - 1].d >= m0) g.debts += instMonthly(num(l.instalment), l.every); }
  for (const p of S.klarna.filter(x => x.paidFrom === 'joint')){ const ks = klarnaInst(p); if (ks.length && ks[0].d <= m1 && ks[ks.length - 1].d >= m0) g.debts += instMonthly(num(p.total) / ks.length, p.every === '2w' ? '2w' : 'month'); }
  if (!rm.has('card') && !(opt.payoff && opt.payoff < m0)){   // the card: every week of the month at its own payment (the way out's step, or more for AIB's 10%), none after the card is paid off
    const ws = []; for (let w = weekStartOf(m0) < m0 ? addDays(weekStartOf(m0), 7) : weekStartOf(m0); w <= m1; w = addDays(w, 7)) ws.push(w);
    const pays = ws.map(w => opt.payoff && w > opt.payoff ? 0 : woCardFor(w)); g.card = pays.length ? mo(pays.reduce((a, v) => a + v, 0) / pays.length) : 0; }
  const x = opt.extra;
  if (x && x.monthly > 0 && x.start){ const end = addMonthsClamp(x.start, Math.max(1, x.months || 1) - 1); if (m0 >= monthStart(x.start) && m0 <= end) g.whatif = x.monthly; }
  const committed = g.bills + g.reserve + g.extra + g.vaults + essSum(g) + g.debts + g.card + g.whatif;
  return {income, g, committed, free: income - committed - g.personal - g.saving, pct: income > 0 ? committed / income : null};
}
function commitReal(m0){   // what really happened in a month so far, in commitAt's groups, against the month's income: the real twin of the projected bar (the 1st's bills are paid from what the Bills Pocket saved before, so money in so far alone would read as a loss)
  const t = today(), s0 = pd(st().startedOn), a0 = monthStart(m0), a = s0 && s0 > a0 ? s0 : a0, z = monthEnd(m0) < t ? monthEnd(m0) : t, inM = d => !!d && d >= a && d <= z;
  const g = {bills: 0, reserve: 0, extra: 0, vaults: 0, ...Object.fromEntries(ESS_BUD.map(([k]) => [k, 0])), other: 0, debts: 0, card: 0, personal: 0, whatif: 0, saving: 0, back: 0, onCard: 0};
  const income = commitAt(m0).income; if (z < a) return {a, z, income, got: 0, g, committed: 0, free: income, pct: 0};
  const pays = paydayRows(addDays(a, -1), z), ins = flowRows(addDays(a, -1), z, 0).filter(r => r.kind === 'in');
  let got = ins.reduce((x, r) => x + r.amt, 0) - pays.reduce((x, r) => x + r.amt, 0);   // money added, refunds and savings interest
  for (const r of pays.filter(r => r.done)){ got += r.amt + keepPay(r.who); g.personal += keepPay(r.who); }   // each pay that really came (ticked in Week): what reached the Joint, and what its owner kept
  for (const b of billsTimeline()){ if (b.vault || ['rory', 'thiago', 'nubank'].includes(b.account)) continue; for (const o of billDues(b, a, monthEnd(m0))) if (o.d <= z) g.bills += o.amt; }   // Vault bills (and Brazil's) are paid by the Vault: counted below as what went into it
  for (const k of S.loans.flatMap(loanInst)) if (!['rory', 'thiago'].includes(k.l.paidFrom || 'bills') && inM(k.d)) g.debts += k.amount;
  for (const k of S.klarna.flatMap(klarnaInst)) if (k.p.paidFrom === 'joint' && inM(k.d)) g.debts += k.amount;
  for (const e of S.cardlog) if (e.type === 'payment' && inM(pd(e.date))) g.card += num(e.amount);
  for (const x of S.spending){ if (!inM(pd(x.date))) continue; const e = ESS_BUD.find(y => y[1] === x.cat);   // the shop, cigarettes and drinks from any account (as they're learned); other purchases from our shared money
    if (x.paidFrom === 'card'){ g.onCard += num(x.amount); continue; }   // on the card it isn't income spent yet: it goes out of the income as the card payment, counted above (never twice)
    if (e) g[e[0]] += num(x.amount); else if (['joint', 'bills', 'cash'].includes(x.paidFrom)) g.other += num(x.amount); }
  for (const [wsI, wk] of Object.entries(S.weeks)){ const tr = wk.transfers || {};   // the weekly transfers into the Vault and the emergency fund, at what they really moved
    for (const x of transferSteps()) if (tr[x.id] && (x.id === 'ef' || x.id.startsWith('vault')) && inM(localDay(stepStamp(wk, wsI, x.id)))) g[x.id === 'ef' ? 'saving' : 'vaults'] += stepSent(wsI, x); }
  for (const m of S.moves){ if (!inM(pd(m.date)) || m.from === 'cash' || m.to === 'cash') continue;   // money moved by hand into or out of the emergency fund, or into the Vault (cash at home stays part of the fund)
    if (m.to === 'ef') g.saving += num(m.amount); else if (m.from === 'ef') g.saving -= num(m.amount);
    if (m.to === 'vaults' && m.from !== 'vaults') g.vaults += num(m.amount);
    if (m.from === 'vaults' && m.to !== 'vaults' && !m.bill) g.back += num(m.amount); }   // Vault money taken out by hand for something else (rule 2): what it paid is counted where it went, so it comes off what went in
  const committed = g.bills + g.vaults - g.back + essSum(g) + g.debts + g.card;
  return {a, z, income, got, g, committed, free: income - committed - g.personal - g.saving - g.other, pct: income > 0 ? committed / income : null};
}
const pctTxt = p => p == null ? '—' : `${Math.round(p * 100)}%`;
const COMMIT_OK = .65, COMMIT_TIGHT = .8;   // the safe limits: up to 65% of income promised is comfortable, 65–80% is tight, over 80% leaves no room for surprises
const commitState = p => p == null ? 'idle' : p > COMMIT_TIGHT ? 'bad' : p > COMMIT_OK ? 'warn' : 'ok';
function commitZones(c, tot){   // under the projected bar, on the same scale: where comfortable ends (65%) and where there's no room (80%), and where we are
  const w = v => (v * c.income / tot * 100).toFixed(2), at = Math.min(100, c.committed / tot * 100).toFixed(2);
  return `<div class="czone" role="img" aria-label="${pctTxt(c.pct)} committed. Comfortable up to 65%, tight to 80%, no room over 80%"><div class="czbar"><i class="ok" style="width:${w(COMMIT_OK)}%"></i><i class="warn" style="width:${w(COMMIT_TIGHT - COMMIT_OK)}%"></i><i class="bad"></i><b style="left:${at}%"></b></div>
    <div class="czlab"><span style="width:${w(COMMIT_OK)}%">Comfortable · to 65%</span><span style="width:${w(COMMIT_TIGHT - COMMIT_OK)}%">Tight</span><span>No room</span></div></div>`;
}
function commitBar(c, real){   // the month as one bar: the projection (commitAt), or what really happened so far (commitReal)
  if (!(c.income > 0)) return '';
  const segs = BUD.map(([k, l, col]) => [k, l, col, c.g[k]]).filter(x => x[3] > 0), per = real ? 'so far' : 'a month';
  if (c.g.whatif > 0) segs.push(['whatif', 'What if (new payment)', 'var(--ink)', c.g.whatif]);
  if (c.g.other > 0) segs.push(['other', 'Other purchases', 'var(--personal)', c.g.other]);
  if (c.g.saving > 0) segs.push(['saving', 'Emergency fund (saving)', SAVE_BG, c.g.saving]);
  const tot = Math.max(c.income, segs.reduce((a, x) => a + x[3], 0)), left = real ? (c.free < 0 ? 'More than the month’s income' : 'Not spent yet') : essentialsKnown() ? (c.free < 0 ? 'Short' : 'Free') : 'Left, before the shop, cigarettes and drinks';
  return `<div class="cbar" role="img" aria-label="${pctTxt(c.pct)} of income ${real ? 'already gone to what’s committed' : 'committed'}">${segs.map(([k, l, col, v]) => `<i style="width:${(v / tot * 100).toFixed(2)}%;background:${col}" title="${esc(l)}: ${esc(money(v))} ${per}"></i>`).join('')}${c.free > 0 ? `<i class="free" style="width:${(c.free / tot * 100).toFixed(2)}%" title="${left}: ${esc(money(c.free))} ${per}"></i>` : ''}</div>${real ? '' : commitZones(c, tot)}
    <div class="clegend">${segs.map(([k, l, col, v]) => `<span><i class="sw" style="--c:${col}"></i>${esc(l)}</span><span class="v">${money(v)}</span><span class="p">${pctTxt(v / c.income)}</span>`).join('')}
      ${c.g.back > .005 ? `<span><i class="sw" style="--c:var(--rule2)"></i>Taken back out of the Vault by hand (rule 2)</span><span class="v">−${money(c.g.back)}</span><span class="p">${pctTxt(-c.g.back / c.income)}</span>` : ''}
      <span><i class="sw free"></i><b>${left}</b></span><span class="v"><b>${money(c.free)}</b></span><span class="p">${pctTxt(c.free / c.income)}</span>
      <span class="tot">Income</span><span class="v tot">${money(c.income)}</span><span class="p tot">100%</span></div>`;
}
function commitTimeline(opt){
  const t0 = monthStart(today()), months = Array.from({length: 24}, (_, i) => new Date(t0.getFullYear(), t0.getMonth() + i, 1));
  const cs = months.map(m => ({m, c: commitAt(m, opt)}));
  const inc = cs[0].c.income; if (!(inc > 0)) return '';
  const W = chartW(680), nw = W < 600, H = 230, L = nw ? 54 : 60, R = 10, T = 16, B = 30, n = cs.length, gap = nw ? 2 : 3, bw = (W - L - R) / n - gap;
  const max = Math.max(inc, ...cs.map(x => x.c.committed + x.c.g.personal)) * 1.04;
  const y = v => T + (H - T - B) * (1 - v / max);
  const keys = BUD.map(b => b[0]).concat('whatif', 'saving'), col = Object.fromEntries(BUD.map(b => [b[0], b[2]]).concat([['whatif', 'var(--ink)'], ['saving', 'var(--pocket)']]));
  const bars = cs.map(({m, c}, i) => {
    let acc = 0; const x = L + i * (bw + gap) + gap / 2;
    const order = ['bills', 'reserve', 'extra', 'vaults', ...ESS_BUD.map(([k]) => k), 'debts', 'card', 'whatif', 'personal', 'saving'];
    const rects = order.filter(k => c.g[k] > 0).map(k => { const y0 = y(acc), y1 = y(acc + c.g[k]); acc += c.g[k]; return `<rect x="${x.toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, y0 - y1 - 1).toFixed(1)}" fill="${col[k]}"${k === 'whatif' ? ' fill-opacity=".75"' : ''}/>`; }).join('');
    const free = c.free > 0 ? `<rect x="${x.toFixed(1)}" y="${y(acc + c.free).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, y(acc) - y(acc + c.free) - 1).toFixed(1)}" fill="var(--rule2)" stroke="var(--rule)" stroke-width="1"/>` : '';
    return `<g><title>${esc(fMY.format(m))}: ${pctTxt(c.pct)} committed · free ${esc(money(c.free))} a month</title>${rects}${free}<rect x="${x.toFixed(1)}" y="${T}" width="${bw.toFixed(1)}" height="${H - T - B}" fill="transparent"/></g>`;
  }).join('');
  const ticks = [0, inc / 2, inc];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly commitments for the next 24 months">
    ${yGrid(ticks, y, L, W, R)}
    ${bars}
    <line x1="${L}" x2="${W - R}" y1="${y(inc).toFixed(1)}" y2="${y(inc).toFixed(1)}" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="5 4"/>
    ${[[COMMIT_OK, 'var(--warn)', '65%'], [COMMIT_TIGHT, 'var(--bad)', '80%']].map(([f, col, t]) => `<line x1="${L}" x2="${W - R}" y1="${y(inc * f).toFixed(1)}" y2="${y(inc * f).toFixed(1)}" stroke="${col}" stroke-width="1.5" stroke-dasharray="2 3"/>${monoText(L - 6, (y(inc * f) + 4).toFixed(1), t, col, {anchor: 'end'})}`).join('')}
    <text x="${W - R}" y="${(y(inc) - 5).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--ink)" font-family="IBM Plex Sans, sans-serif">Income</text>
    ${cs.map(({m}, i) => i % (nw ? 6 : 3) === 0 ? monoText((L + i * (bw + gap) + gap / 2 + bw / 2).toFixed(1), H - 10, esc(fMY.format(m)), 'var(--muted)', {anchor: 'middle'}) : '').join('')}
  </svg>`;
}
function freedoms(pr){
  const out = [], horizon = addMonthsClamp(today(), 36);
  for (const l of S.loans){ const ks = loanInst(l); const last = ks[ks.length - 1]; if (last && last.d >= today() && last.d <= horizon) out.push({d: last.d, name: `${l.lender ? l.lender + ' · ' : ''}${l.what}`, amt: instMonthly(num(l.instalment), l.every)}); }
  for (const p of S.klarna.filter(x => x.paidFrom === 'joint')){ const ks = klarnaInst(p); const last = ks[ks.length - 1]; if (last && last.d >= today() && last.d <= horizon) out.push({d: last.d, name: `Klarna · ${p.what}`, amt: instMonthly(num(p.total) / ks.length, p.every === '2w' ? '2w' : 'month')}); }
  if (pr && pr.payoff && pr.payoff <= horizon && num(st().cardWeekly) > 0) out.push({d: pr.payoff, name: 'AIB credit card paid off', amt: num(st().cardWeekly) * 52 / 12});
  return out.sort((a, b) => a.d - b.d);
}
function whatIfOpt(){
  const w = S.f.wi, mStart = /^\d{4}-\d{2}$/.test(w.start || '') ? new Date(+w.start.slice(0, 4), +w.start.slice(5, 7) - 1, 1) : monthStart(addMonthsClamp(today(), 1));
  const extra = num(w.monthly) > 0 ? {monthly: num(w.monthly), months: Math.max(1, Math.round(num(w.months)) || 1), start: mStart} : null;
  return {extra, remove: Object.keys(S.f.wiRm || {}).filter(k => S.f.wiRm[k]), start: mStart};
}
function budgetNow(now, stt, R){
  return `<section class="panel"><header><h2>This month</h2><span class="mut fs85">Income: Thiago ${money(incWeekly('thiago') * 52 / 12)} + Rory ${money(incWeekly('rory') * 52 / 12)} a month</span></header>
    <div class="bighead"><b>${pctTxt(now.pct)}</b><span>of our income is committed ${sigChip(stt)}</span><span class="mut">Free: <b class="mono">${money(now.free)}</b> a month · ${money(now.free * 12 / 52)} a week</span></div>
    <h3>Projected, the whole month</h3>${commitBar(now)}
    <h3>Real so far · ${dshort(R.a)}–${dshort(R.z)}</h3><p class="mut fs85">Our whole pay so far: <b class="mono">${money(R.got)}</b> of ${money(R.income)} · pays ticked, with what each of us keeps</p>${commitBar(R, true)}
    <p class="mut fs85">What really went out of the month’s income: bills on their dates, money put in the Vault (less what was taken back out by hand), every purchase, loans and Klarna, the card payments, the emergency fund, and what each of us kept from the pays that came.${R.g.onCard > .005 ? ` ${money(R.g.onCard)} went on the AIB card this month: it counts when the card is paid, not twice.` : ''}</p>
    <p class="mut fs85">Committed means already promised: bills, Vaults, the weekly shop and cigarettes, loans, Klarna paid from the Joint account and the card payment. Under 65% is comfortable, 65–80% is tight, over 80% leaves no room for surprises. What each of you keeps is shown separately and isn’t counted as committed.</p></section>`;
}
function budgetNext(base, now, fr){
  return `<section class="panel"><header><h2>The next 24 months</h2><span class="mut fs85">What’s promised, month by month</span></header>
    <div class="chartwrap">${commitTimeline(base)}</div>
    <div class="clegend fit200">${BUD.map(([k, l, col]) => `<span><i class="sw" style="--c:${col}"></i>${esc(l)}</span>`).join('')}${now.g.saving > 0 ? `<span><i class="sw" style="--c:${SAVE_BG}"></i>Emergency fund (saving)</span>` : ''}<span><i class="sw free"></i>Free</span></div>
    <h3 class="mt6">When commitments end</h3>
    ${fr.length ? `<div class="ledger">${fr.map(e => `<div class="lrow"><span class="d">${esc(fMY.format(e.d))}</span><span class="n">${esc(e.name)} <small>last payment ${dlong(e.d)}</small></span><span class="a">+${money(e.amt)}/mo</span></div>`).join('')}</div><p class="mut fs85">From then on, that money is free each month, unless you decide to put it towards something else.</p>` : '<p class="mut">Nothing is due to end in the next three years.</p>'}</section>`;
}
function budgetWhatIf(removable, verdict, changed, after, base, o, wi){
  return `<section class="panel"><header><h2>What if?</h2><span class="mut fs85">Try a decision before making it</span></header>
    <div class="form">${field('wi', 'what', 'New monthly payment for', {ph:'New sofa on finance'})}${field('wi', 'monthly', 'Per month (€)', {money:true, ph:'60'})}${field('wi', 'months', 'For how many months', {money:true, ph:'24'})}${field('wi', 'start', 'Starting', {type:'month'})}${field('wi', 'day', 'Due day of the month', {money:true, ph:'1', hint:'From the Bills Pocket'})}</div>
    ${removable.length ? `${pickList('pick:wi', 'Or stop paying', 'wiToggle', removable)}` : ''}
    ${verdict || '<p class="mut">Enter a monthly amount, or pick something to stop paying, to see the effect.</p>'}
    ${changed ? `<h3>With this change</h3>${commitBar(after)}<div class="chartwrap">${commitTimeline({...base, extra: o.extra, remove: o.remove})}</div>` : ''}
    ${wi.monthly || o.remove.length ? '<div class="actions"><button class="btn small" data-act="wiClear">Clear</button></div>' : ''}</section>`;
}
function vBudget(){
  const s = st(), pr = project(0), base = {payoff: pr && pr.payoff};
  const now = commitAt(monthStart(today()), base);
  if (!(now.income > 0)) return `<div class="stack"><section class="panel"><header><h2>Budget</h2></header>${emptyBox('Add both incomes in Settings, then bills, loans and the card payment. This page then shows how much of your income is committed and how much is free, month by month.', 'goSetup', 'Open Settings')}</section></div>`;
  const stt = commitState(now.pct), R = commitReal(monthStart(today()));
  const head = budgetNow(now, stt, R);
  const fr = freedoms(pr);
  const timeline = budgetNext(base, now, fr);
  const o = whatIfOpt(), wi = S.f.wi;
  const after = commitAt(o.start, {...base, extra: o.extra, remove: o.remove});
  const before = commitAt(o.start, base);
  const changed = o.extra || o.remove.length;
  const removable = activeBills().filter(b => !b.vault && !['rory', 'thiago'].includes(b.account)).map(b => ['b:' + b.id, b.name, monthlyEq(b), (S.f.wiRm || {})['b:' + b.id]])
    .concat(S.loans.filter(l => loanWeekly(l) > 0).map(l => ['l:' + l.id, l.what, instMonthly(num(l.instalment), l.every), (S.f.wiRm || {})['l:' + l.id]]));
  let verdict = '';
  if (changed){
    const ap = after.pct, cls = after.free < 0 ? 'bad' : commitState(ap);
    const endTxt = o.extra ? `, from ${fMY.format(o.start)} to ${fMY.format(addMonthsClamp(o.start, o.extra.months - 1))}` : '';
    verdict = `<div class="verdict ${cls}"><h3>${after.free < 0 ? 'This doesn’t fit.' : cls === 'bad' ? 'Too much.' : cls === 'warn' ? 'It fits, but it’s tight.' : 'It fits comfortably.'}</h3>
      <p>Committed: <b>${pctTxt(before.pct)} → ${pctTxt(ap)}</b>. Free money: <b>${money(before.free)} → ${money(after.free)}</b> a month (${money(after.free * 12 / 52)} a week)${endTxt}.</p>
      <p>${after.free < 0 ? 'You would be spending more than comes in every month.' : cls === 'bad' ? 'More than 80% of income would be committed. One surprise bill and the card takes the hit.' : cls === 'warn' ? 'Possible, but there’s little room left for surprises. Wait until something ends, or drop something else.' : 'There’s still breathing room after this.'} ${o.extra ? 'Any new monthly payment needs Rory’s yes before signing.' : ''}</p>
      ${S.canWrite ? '<div class="actions"><button class="btn" data-act="wiRecord">Record this as a decision</button></div>' : ''}</div>
      ${o.extra ? newBillCheckHtml({name: S.f.wi.what || 'New payment', amount: o.extra.monthly, start: o.start, months: o.extra.months, day: num(S.f.wi.day) || 1}) : ''}`;
  }
  const whatif = budgetWhatIf(removable, verdict, changed, after, base, o, wi);
  return `<div class="stack">${head}${reviewPanel()}${timeline}${whatif}</div>`;
}
/* ---------- month-to-month ---------- */
const fMon = new Intl.DateTimeFormat('en-IE', {month:'long', year:'numeric'});
const mKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
function monthStats(m0, uptoDay){
  const a = monthStart(m0), full = monthEnd(m0);
  const z = uptoDay ? new Date(a.getFullYear(), a.getMonth(), Math.min(uptoDay, full.getDate())) : full;
  const zi = iso(z);
  const sp = S.spending.filter(x => { const d = pd(x.date); return d && d >= a && d <= z; });
  const cats = {}; sp.forEach(x => { const c = x.cat || 'Other'; cats[c] = (cats[c] || 0) + num(x.amount); });
  const who = {thiago: 0, rory: 0, both: 0}; sp.forEach(x => { if (WHO[x.who]) who[x.who] += num(x.amount); });
  const bal = balanceAt(zi), firstBal = sortedCardlog().find(e => e.type === 'balance');
  const known = !!bal || (!firstBal && (S.loans.length || S.klarna.length));
  const chk = sortedChecks().filter(c => c.date >= iso(a) && c.date <= zi).pop();
  return {a, z, sp, cats, who, total: sumAmt(sp), wants: sumAmt(sp.filter(x => x.kind !== 'need')), slips: sp.filter(isSlip).length,
    card: bal ? num(bal.amount) : null, debt: known ? debtAt(zi) : null, net: chk ? checkNet(chk) : null, n: sp.length};
}
function catPairs(cur, prev, limit){
  const keys = Array.from(new Set(Object.keys(cur.cats).concat(Object.keys(prev.cats)))).sort((x, y) => (cur.cats[y] || 0) - (cur.cats[x] || 0) || (prev.cats[y] || 0) - (prev.cats[x] || 0)).slice(0, limit || 12);
  if (!keys.length) return '<p class="mut">No purchases logged in either month.</p>';
  const max = Math.max(1, ...keys.map(k => Math.max(cur.cats[k] || 0, prev.cats[k] || 0)));
  return `<div class="pairs"><div class="pkey"><span><i class="sw c-s1"></i>${esc(fMon.format(cur.a))}</span><span><i class="sw c-muted"></i>${esc(fMon.format(prev.a))}</span></div>
    ${keys.map(k => { const c = cur.cats[k] || 0, p = prev.cats[k] || 0; return `<div class="prow"><span class="pl">${esc(k)}</span><span class="pbars"><span class="gbar"><i class="bgs1" style="width:${(c / max * 100).toFixed(1)}%"></i></span><span class="gbar"><i class="bgmut" style="width:${(p / max * 100).toFixed(1)}%"></i></span></span><span class="pv mono">${money(c)}<br><small class="mut">${money(p)}</small></span></div>`; }).join('')}</div>`;
}
const fromFirst = (list, ok) => list.slice(Math.max(0, list.findIndex(ok)));   // a chart starts at the first month it knows, with no empty months in front
function debtMonthsSVG(stats){
  const pts = stats.filter(s => s.debt != null || s.card != null);
  if (pts.length < 2) return '';
  const W = chartW(680), H = 200, L = W < 600 ? 50 : 66, R = 14, T = 14, B = 28, n = stats.length;
  const max = Math.max(1, ...stats.map(s => Math.max(s.debt || 0, s.card || 0))) * 1.1, x = i => L + (W - L - R) * (n > 1 ? i / (n - 1) : 0), y = v => T + (H - T - B) * (1 - v / max);
  const line = (key, col) => { const p = stats.map((s, i) => s[key] == null ? null : [x(i), y(s[key]), s]).filter(Boolean); if (p.length < 2) return ''; return `<path d="${p.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)},${q[1].toFixed(1)}`).join('')}" fill="none" stroke="${col}" stroke-width="2.2"/>${p.map(q => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="4" fill="${col}"><title>${esc(fMon.format(q[2].a))}: ${esc(money(q[2][key]))}</title></circle>`).join('')}`; };
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Debt at the end of each month">
    ${yGrid([0, max / 1.1 / 2, max / 1.1], y, L, W, R)}
    ${line('debt', 'var(--s4)')}${line('card', 'var(--s5)')}
    ${stats.map((s, i) => monoText(x(i).toFixed(1), H - 8, esc(fMY.format(s.a)), 'var(--muted)', {anchor: i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'})).join('')}
  </svg>`;
}
function monthCompare(m0){
  const cur0 = monthStart(today()), isCur = mKey(m0) === mKey(cur0), upto = isCur ? today().getDate() : null;
  const cur = monthStats(m0, upto), prev = monthStats(new Date(m0.getFullYear(), m0.getMonth() - 1, 1), upto);
  return {cur, prev, isCur, upto};
}
const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
