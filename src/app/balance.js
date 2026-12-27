/* ==== what we own, what we owe, how each month went ==== */
/* ---------- balance: what we own, what we owe, how the month is going ---------- */
const ASSET_KIND = {cash: 'Money in another account', pension: 'Pension', home: 'Home', mortgage: 'Mortgage', loan: 'Other loan', other: 'Other'};
const lastCheck = () => sortedChecks().filter(c => CHK_KEYS.some(k => has(c[k]))).pop() || null;
function balanceSheet(c = lastCheck()){   // liveCheck(): right now, on Thiago's screens; without it, as the last money check left it
  if (!c) return null;
  const d = pd(c.date), di = c.date;
  const own = [
    {n: 'Joint account', v: num(c.joint), why: 'day to day'},
    {n: 'Bills Pocket', v: num(c.bills), why: 'already promised to direct debits', promised: true},
    {n: 'Bill Vaults', v: num(c.vaults), why: 'already promised to bills that are coming', promised: true},
    {n: PL().efWhere ? `Emergency fund (${PL().efWhere})` : 'Emergency fund', v: num(c.ef), why: `real emergencies only${efAer() > 0 ? `, earns ${efAer()}% AER` : ''}`, safety: true},
    {n: 'AIB savings', v: num(c.aib), why: 'for the card payment', promised: true},
    {n: 'Cash at home', v: cashHomeAt(di), why: 'part of the emergency fund, real emergencies only', safety: true}
  ].filter(x => x.v || x.n === 'Joint account');
  const owe = [];
  if (num(c.card) > 0) owe.push({n: 'AIB credit card', v: num(c.card), why: `${num(st().cardApr) || '?'}% APR`});
  for (const p of S.klarna){ const left = klarnaInst(p).filter(k => k.d > d).reduce((a, k) => a + k.amount, 0); if (left > 0) owe.push({n: `Klarna · ${p.what}`, v: left, why: 'interest-free'}); }
  for (const l of S.loans){ const left = loanLeft(l, d); if (left > 0) owe.push({n: `${l.lender ? l.lender + ' · ' : ''}${l.what}`, v: left, why: 'finance'}); }
  const longOwn = S.assets.filter(a => a.side === 'own').map(a => ({n: a.name, v: num(a.value), why: `${ASSET_KIND[a.kind] || 'Other'} · value on ${dshort(pd(a.date))}`, id: a.id, long: true}));
  const longOwe = S.assets.filter(a => a.side === 'owe').map(a => ({n: a.name, v: num(a.value), why: `${ASSET_KIND[a.kind] || 'Other'} · balance on ${dshort(pd(a.date))}`, id: a.id, long: true}));
  const sum = l => l.reduce((a, x) => a + x.v, 0);
  const ownS = sum(own), oweS = sum(owe), shared = ownS - oweS, totOwn = ownS + sum(longOwn), totOwe = oweS + sum(longOwe);
  return {c, d, own, owe, longOwn, longOwe, ownS, oweS, shared, totOwn, totOwe, net: totOwn - totOwe, hasLong: longOwn.length + longOwe.length > 0,
    promised: sum(own.filter(x => x.promised)), safety: sum(own.filter(x => x.safety)), age: dayDiff(pd(c.from) || d, today())};
}
function monthResult(m0){ return once(`monthResult|${iso(monthStart(m0))}`, () => {
  const s = st(), start = pd(s.startedOn), a0 = monthStart(m0), z0 = monthEnd(m0), t = today();
  if (z0 < (start || a0) || a0 > t) return null;
  const a = start && start > a0 ? start : a0, isCur = t >= a0 && t <= z0, zA = isCur ? t : z0;
  const bal0 = balanceAt(iso(addDays(a, -1)));
  const own = {a, z: z0, done: isCur ? true : null};   // a month closes with its own bills: one paid ahead counts in the month it's for (`ahead`: paid this month for a later one; `before`: this month's, paid earlier)
  const rows = flowRows(addDays(a, -1), zA, bal0 ? bal0.amount : (cardState() ? cardState().bal : 0), {own});
  const sum = (l, k) => l.filter(r => !k || r.kind === k).reduce((x, r) => x + r.amt, 0);
  let proj = null, projRows = [];
  if (isCur && z0 > t){
    const cs = cardState(); projRows = flowRows(t, z0, cs ? cs.bal : 0, {own: {...own, done: false}});
    const days = dayDiff(t, z0);
    { const L = essentialsLearned(), keep = Math.max(0, num(flow().free));
      if (L.amount) projRows.push({kind: 'spend', name: `Shop, cigarettes and drinks (what they really cost, for the last ${days} days)`, amt: -L.amount * days / 7, d: null});
      else if (keep > 0) projRows.push({kind: 'spend', name: `Shop, cigarettes and drinks (not learned yet: all the Joint account keeps each week, for the last ${days} days)`, amt: -keep * days / 7, d: null}); }   // until the shop is learned, the forecast never calls the Joint money spare
    { const i = efInterestAhead(days); if (i >= .005) projRows.push({kind: 'in', name: 'Savings interest still to come (estimate)', amt: i, d: null}); }
    proj = sum(rows.filter(x => x.kind !== 'cash')) + sum(projRows);
  }
  const early = billsTimeline().filter(b => !['rory', 'thiago'].includes(b.account)).flatMap(billPays), ahead = early.filter(o => o.d >= a0 && o.d <= zA && o.due > z0).reduce((v, o) => v + o.amt, 0), before = early.filter(o => o.d < a0 && o.due >= a && o.due <= z0).reduce((v, o) => v + o.amt, 0);
  return {a0, a, z: zA, z0, isCur, partial: a > a0, ahead, before, rows, inSum: sum(rows, 'in'), billSum: sum(rows, 'bill'), spendSum: sum(rows, 'spend'), outSum: sum(rows, 'out'), net: sum(rows.filter(x => x.kind !== 'cash')), proj, projRows, projIn: sum(projRows, 'in'), projOut: sum(projRows) - sum(projRows, 'in')};
}); }
const monthEnding = r => !r ? null : r.isCur && r.proj != null ? r.proj : r.net;
function sharedSeries(){ // past: money checks; future: the plan
  const past = sortedChecks().filter(c => CHK_KEYS.some(k => has(c[k]))).slice(-12).map(c => ({d: pd(c.date), v: checkNet(c)}));
  let future = [];
  const B = balanceSheet();
  if (B && flow().configured){
    const P = planState(), sim = P.sim, ef0 = sim.pts[0].ef, debt0 = sim.pts[0].debt, last = sim.investFrom || sim.fullAt || addDays(today(), 730), stop = addDays(last, 30) < addDays(today(), 1825) ? addDays(last, 30) : addDays(today(), 1825);
    future = sim.pts.filter(p => p.d > today() && p.d <= stop).filter((p, i, a) => i % 2 === 1 || i === a.length - 1).map(p => ({d: p.d, v: B.shared + (p.ef - ef0) + (debt0 - p.debt) + p.inv}));
  }
  return {past, future};
}
function resultColsSVG(list, C){ // monthly result, above or below zero
  const W = chartW(640, C.pdf), H = 190, L = 52, R = 8, T = 20, B = 26, n = list.length, slot = (W - L - R) / n, bw = Math.min(36, slot * .55);
  const vals = list.map(x => x.v || 0);
  let hi = niceUp(Math.max(0, ...vals)), lo = -niceUp(-Math.min(0, ...vals)); if (hi === lo) hi = 100;
  const y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Result of each month">
    ${yGrid([lo, 0, hi], y, L, W, R, {C, stroke: v => v === 0 ? C.muted : C.rule, dx: 8, fs: 12, fmt: shortMoney})}
    ${list.map((m, i) => { const cx = L + slot * i + slot / 2, x0 = cx - bw / 2, lab = monoText(cx.toFixed(1), H - 8, `${esc(new Intl.DateTimeFormat('en-IE', {month: 'short'}).format(m.a))}${m.proj ? '*' : ''}`, C.muted, {anchor: 'middle', fs: 11.5});
      if (m.v == null) return `${lab}<text x="${cx.toFixed(1)}" y="${(y(0) - 6).toFixed(1)}" text-anchor="middle" font-size="10" fill="${C.muted}" font-family="IBM Plex Sans, sans-serif">no data</text>`;
      const up = m.v >= 0, y0 = y(0), y1 = y(m.v), top = Math.min(y0, y1), h = Math.max(1, Math.abs(y1 - y0)), col = up ? C.ok : C.bad;
      return `<g><title>${esc(fMon.format(m.a))}: ${m.v >= 0 ? '+' : '−'}${esc(money(Math.abs(m.v)))}${m.proj ? ' (projected)' : ''}</title><rect x="${x0.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${col}"${m.proj ? ' fill-opacity=".55"' : ''}/>
        ${monoText(cx.toFixed(1), (up ? top - 5 : top + h + 13).toFixed(1), `${m.v >= 0 ? '+' : '−'}${esc(shortMoney(Math.abs(m.v)))}`, C.ink, {anchor: 'middle', fs: 11.5})}${lab}</g>`; }).join('')}
  </svg>`;
}
function sixResults(){ const t = today(); return fromFirst(Array.from({length: 6}, (_, i) => { const m = new Date(t.getFullYear(), t.getMonth() - 5 + i, 1), r = monthResult(m); return {a: m, v: r && !r.partial ? monthEnding(r) : null, proj: !!(r && r.isCur && r.proj != null), r}; }), x => x.v != null); }
function ledgerList(list, total, label){
  return `<div class="ledger">${list.map(x => `<div class="lrow"><span class="d"></span><span class="n">${esc(x.n)} <small>${esc(x.why || '')}</small></span><span class="a">${money(x.v)}</span></div>`).join('')}<div class="lrow tot"><span class="d"></span><span class="n"><b>${label}</b></span><span class="a"><b>${money(total)}</b></span></div></div>`;
}
function balanceBars(B, C){
  B = {...B, totOwn: B.ownS, totOwe: B.oweS};
  const max = Math.max(1, B.totOwn, B.totOwe);
  return `<div class="hbars">
    <div class="hb"><span class="hl">We have</span><span class="ht"><i style="width:${(B.totOwn / max * 100).toFixed(1)}%;background:${C.s1}"></i></span><span class="hv mono">${money(B.totOwn).replace('.00', '')}</span></div>
    <div class="hb"><span class="hl">We owe</span><span class="ht"><i style="width:${(B.totOwe / max * 100).toFixed(1)}%;background:${C.s4}"></i></span><span class="hv mono">${money(B.totOwe).replace('.00', '')}</span></div></div>`;
}
function monthStatement(r){
  if (!r) return '<p class="mut">The month result starts counting from the system start date in Settings.</p>';
  const sg = v => `${v < 0 ? '−' : '+'}${money(Math.abs(v))}`, mName = fMon.format(r.a0);
  const end = monthEnding(r), cls = end >= 0 ? 'ok' : 'bad';
  if (r.partial) return `<div class="verdict idle"><h3>${esc(mName)} only counts from ${dshort(r.a)}, when the system started</h3><p>Bills that went out before then (like the mortgage on the 1st) aren’t in it, so it isn’t the month’s real result. The first full month is ${esc(fMon.format(new Date(r.a0.getFullYear(), r.a0.getMonth() + 1, 1)))}.</p></div>
    <div class="kv"><span>Money in since ${dshort(r.a)}</span><span>${sg(r.inSum)}</span><span>Bills, debts, Wise and card interest</span><span>${sg(r.billSum)}</span><span>Purchases logged</span><span>${sg(r.spendSum)}</span>${r.outSum ? `<span>Moved to a personal account</span><span>${sg(r.outSum)}</span>` : ''}<span><b>So far</b></span><span><b>${sg(r.net)}</b></span></div>`;
  return `<div class="verdict ${cls}"><h3>${r.isCur ? `${esc(mName)} is on track to end ${end >= 0 ? 'in the black' : 'in the red'}: ${sg(end)}` : `${esc(mName)} ended ${end >= 0 ? 'in the black' : 'in the red'}: ${sg(end)}`}</h3>
    <p>${end >= 0 ? 'More came in than went out of our shared money.' : 'More went out of our shared money than came in. Something has to give: fewer wants, or a bill cut.'}</p></div>
    <div class="kv">
      <span>Money in${r.partial ? ` (from ${dshort(r.a)})` : ''}</span><span>${sg(r.inSum)}</span>
      <span>Bills, debts, Wise and card interest</span><span>${sg(r.billSum)}</span>
      <span>Purchases logged</span><span>${sg(r.spendSum)}</span>
      ${r.outSum ? `<span>Moved to a personal account</span><span>${sg(r.outSum)}</span>` : ''}
      <span><b>Result so far</b></span><span><b>${sg(r.net)}</b></span>
      ${r.before ? `<span>Paid before this month<small>counted above</small></span><span>${money(r.before)}</span>` : ''}${r.ahead ? `<span>Paid ahead<small>for the next months</small></span><span>${money(r.ahead)}</span>` : ''}
      ${r.isCur && r.proj != null ? `<span>Still to come in by ${dshort(r.z0)}</span><span>${sg(r.projIn)}</span><span>Still to go out (bills, debts, the shop and cigarettes)</span><span>${sg(r.projOut)}</span><span><b>Projected end of ${esc(new Intl.DateTimeFormat('en-IE', {month: 'long'}).format(r.a0))}</b></span><span><b>${sg(r.proj)}</b></span>` : ''}
    </div>
    <p class="mut fs85">Moves between our own accounts (Vaults, the emergency fund, AIB savings, paying the card) don’t count: the money is still ours. Money each of us keeps personally isn’t counted either. Money in includes the interest the savings account pays, after DIRT.</p>`;
}
function balNow(B, C){
  return `<section class="panel"><header><h2>Where we stand</h2><span class="mut fs85">Now, from the money check of ${dlong(pd(B.c.from))}${B.age > 7 ? ` <span class="chip warn">${B.age} days old</span>` : ''}</span></header>
    <div class="bighead"><b class="${B.shared < 0 ? 'neg' : 'pos'}">${B.shared < 0 ? '−' : ''}${money(Math.abs(B.shared))}</b><span class="mut">our accounts minus our debts</span></div>
    ${balanceBars(B, C)}
    <div class="two">
      <div><h3>What we have</h3>${ledgerList(B.own, B.ownS, 'Total in our accounts')}</div>
      <div><h3>What we owe</h3>${B.owe.length ? ledgerList(B.owe, B.oweS, 'Total we owe') : '<p class="pos"><b>Nothing.</b></p>'}</div>
    </div>
    ${B.hasLong ? `<h3>Long-term</h3>${ledgerList(B.longOwn.map(x => ({...x, n: `${x.n} (own)`})).concat(B.longOwe.map(x => ({...x, n: `${x.n} (owe)`, v: -x.v}))), B.net - B.shared, 'Long-term, own minus owe')}<p class="mut fs90">Everything together, long-term included: <b class="mono">${money(B.net)}</b>. Pensions and the home can’t pay a bill this month, so the number at the top leaves them out.</p>` : ''}
    <p class="tip">Of the ${money(B.ownS)} in our accounts, <b>${money(B.promised)}</b> is already promised (bills, Vaults, the card payment)${B.safety ? ` and <b>${money(B.safety)}</b> is the emergency fund` : ''}. Truly free to use: <b>${money(Math.max(0, B.ownS - B.promised - B.safety))}</b>.</p>
    ${B.age > 7 ? '<div class="actions"><button class="btn" data-act="tab" data-to="week">Update with a money check</button></div>' : ''}</section>`;
}
function balPast(six, C, ss, B, last){
  return `<section class="panel"><header><h2>Before, now and next</h2><span class="mut fs85">Our shared money: accounts minus debts</span></header>
    <h3>Each month’s result</h3><div class="chartwrap">${resultColsSVG(six.map(x => ({a: x.a, v: x.v, proj: x.proj})), C)}</div><p class="mut fs85">Green: more came in than went out. Red: the month ended in the red. * projected to the end of the month.</p>
    ${(() => { const st6 = fromFirst(Array.from({length: 6}, (_, i) => monthStats(new Date(today().getFullYear(), today().getMonth() - 5 + i, 1), null)), x => x.debt != null || x.card != null), svg = debtMonthsSVG(st6); return svg ? `<h3>Debt at the end of each month</h3><div class="chartwrap">${svg}</div>
      <div class="clegend fit140"><span><i class="sw c-s4"></i>All debts</span><span><i class="sw c-s5"></i>AIB card</span></div>` : ''; })()}
    <h3>Where it’s heading</h3>${ss.past.length + ss.future.length >= 2 ? `<div class="chartwrap">${lineChartSVG(ss.past.length ? ss.past : [{d: today(), v: B.shared}], ss.future, C, {label: 'Shared money over time', color: C.s1, endLabel: last ? shortMoney(last.v) : ''})}</div>
      <p class="mut fs85">The solid line is from our money checks. The faint line follows the plan: debts paid down, then the emergency fund growing. It assumes the free money each week gets spent.</p>` : '<p class="mut">Two money checks draw the line.</p>'}
    ${(() => { if (!flow().configured) return ''; const ms = planMilestones(planState()).slice(0, 5); return ms.length ? `<div class="ledger">${ms.map(m => `<div class="lrow"><span class="d">${esc(fMYL.format(m.d))}</span><span class="n">${esc(m.t)}</span><span class="a"></span></div>`).join('')}</div>` : ''; })()}</section>`;
}
function balLong(){
  const f = S.f.as || {};
  return `<section class="panel"><header><h2>Long-term things</h2><span class="mut fs85">The home, pensions, money abroad</span></header>
    <p class="mut">Optional, updated a few times a year: the home and the mortgage, Rory’s pension, money in Nubank or your personal accounts. They change the full picture but not the weekly plan.</p>
    ${S.assets.length ? `<div class="ledger">${S.assets.slice().sort((a, b) => (a.side > b.side) - (a.side < b.side) || num(b.value) - num(a.value)).map(a => `<div class="lrow"><span class="d">${a.side === 'own' ? 'Own' : 'Owe'}</span><span class="n">${esc(a.name)} <small>${esc(ASSET_KIND[a.kind] || 'Other')} · ${dlong(pd(a.date))}</small></span><span class="a">${money(a.value)} ${S.canWrite ? `<button class="btn small danger" data-act="asDel" data-id="${esc(a.id)}">Delete</button>` : ''}</span></div>`).join('')}</div>` : ''}
    ${S.canWrite ? `<div class="formbox"><h3>Add or update one</h3><div class="form">${field('as', 'name', 'What', {ph: 'Rory’s pension'})}${field('as', 'kind', 'Type', {select: Object.entries(ASSET_KIND)})}${field('as', 'value', 'Value or balance (€)', {money: true, ph: '8400'})}${field('as', 'date', 'As of', {type: 'date'})}</div>
      <div class="fld"><span class="label">Is it something we own or owe?</span>${seg('as', 'side', [['own', 'We own it'], ['owe', 'We owe it']])}</div>
      ${formEnd(S.errAt === 'as', 'asSave', 'Save')}<p class="mut fs85">Same name again updates it. The car, the TV and other things we use aren’t counted: they lose value and can’t pay a bill.</p></div>` : ''}</section>`;
}
function vBalance(){
  const B = balanceSheet(liveCheck()), C = RC_LIVE;
  if (!B) return `<div class="stack"><section class="panel"><header><h2>Where we stand</h2></header>${emptyBox('The balance is built from the weekly money check: what is in each account and what the card owes. Do the first money check in Week and this page fills in.', '', '')}<div class="actions"><button class="btn strong" data-act="tab" data-to="week">Do the money check</button></div></section></div>`;
  const head = balNow(B, C);
  const r = monthResult(today()), six = sixResults();
  const month = `<section class="panel"><header><h2>This month</h2><span class="mut fs85">Money in against money out</span></header>${monthStatement(r)}</section>`;
  const ss = sharedSeries(), last = ss.future[ss.future.length - 1];
  const past = balPast(six, C, ss, B, last);
  const longForm = balLong();
  return `<div class="stack">${head}${headingPanel()}${month}${past}${longForm}</div>`;
}
function headingPanel(){   // where we're heading (on Today until 21 Dec 2026): the trend of what's ours, the card and all debts; at most 2 lines sinking us and 2 working
  const sig = signals(), L = trendLight(trendData(), sig), T = trendLines(sig), [state, head] = L.head.split(': ');
  const line = (cls, mark, x) => `<span class="tline ${cls}"><b class="inl">${mark}</b> ${esc(x.t)}${x.cost ? `<small>${esc(x.cost)}</small>` : ''}</span>`;
  return `<section class="panel"><header><h2>Where we’re heading</h2><span class="mut fs85">${esc(capital(head || state))}</span></header>
    <div class="tlrow"><span class="tlight ${L.st}" role="img" aria-label="${esc(L.head)}"><i class="r"></i><i class="a"></i><i class="g"></i></span><p class="mut">${L.why ? `${head ? `${esc(state)}. ` : ''}${esc(L.why.replace(/([▲▼]) /g, '$1\u00a0'))}` : esc(L.head)}</p></div>
    <div class="stack g10">${T.bad.map(x => line('bad', '✕', x)).join('')}${T.good.map(x => line('ok', '✓', x)).join('')}</div></section>`;
}
async function asSave(){
  const f = S.f.as || {}; S.errAt = 'as';
  const name = String(f.name || '').trim(), v = Math.round(num(f.value) * 100) / 100, kind = f.kind || 'cash', side = f.side || (['mortgage', 'loan'].includes(kind) ? 'owe' : 'own'), date = pd(f.date) ? f.date : iso(today());
  if (!name) return (S.err = 'Say what it is.', render());
  if (!(v >= 0) || !has(f.value)) return (S.err = 'Enter the value in euros.', render());
  if (!needDb()) return; S.err = '';
  const ex = S.assets.find(a => a.name.toLowerCase() === name.toLowerCase());
  const doc = {name, kind, side, value: v, date, at: new Date().toISOString()};
  try {
    if (ex) await S.db.doc('assets/' + ex.id).set(doc); else await S.db.collection('assets').add(doc);
    await logChange('balance', `${ex ? 'Updated' : 'Added'} ${side === 'own' ? 'something we own' : 'something we owe'}: ${name}, ${money(v)} on ${dshort(pd(date))}${ex ? ` (was ${money(ex.value)})` : ''}`);
    S.f.as = {name: '', kind: 'cash', value: '', date: iso(today()), side: 'own'}; toast('Saved'); render();
  } catch (e) { writeErr(e); }
}
