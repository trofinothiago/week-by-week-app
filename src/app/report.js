/* ==== Rory's weekly report: its numbers, its charts, page 1, every detail, the PDF ==== */
function reportData(ws){
  const we = addDays(ws, 6), wsI = iso(ws), weI = iso(we), fl = flow();
  const wk = S.weeks[wsI] || {}, tr = wk.transfers || {};
  const sp = weekSpending(ws), slipsW = sp.filter(isSlip);
  const isCurrent = iso(weekStartOf(today())) === wsI;
  const cs = cardState(), pr = project(0);
  const startBal = balanceAt(iso(addDays(ws, -1))), endBal = balanceAt(weI);
  const cardNow = isCurrent && cs ? cs.bal : (endBal ? num(endBal.amount) : null);
  const delta = startBal && cardNow != null ? cardNow - num(startBal.amount) : null;
  const wantsJoint = sumAmt(sp.filter(x => x.paidFrom === 'joint' && x.kind !== 'need'));
  const jointW = jointShow(ws);
  const steps = stepsFor(ws).map(x => ({id: x.id, label: `${x.from} → ${x.to}`, short: x.id === 'rory' ? 'Rory → Joint' : x.id === 'thiago' ? 'Thiago → Joint' : x.id === 'card' ? 'Pay the AIB card' : x.to, amount: (wk.amounts || {})[x.id] && has(wk.amounts[x.id].a) ? num(wk.amounts[x.id].a) : x.amount}))
    .concat(dueMoves(ws, 6).map(m => ({id: m.id, label: `${m.from} → ${m.to}`, short: m.to, amount: m.amount})));
  const done = steps.filter(x => tr[x.id]).length;
  const nextList = billsInRange(addDays(ws, 7), addDays(ws, 13));
  const td = trendData(), sig = isCurrent ? signals() : [];
  const dz = debts();
  const pr2 = pr, commit = commitAt(monthStart(isCurrent ? today() : ws), {payoff: pr2 && pr2.payoff});
  const fr = freedoms(pr);
  const sk = streak();
  const mc = monthCompare(monthStart(isCurrent ? today() : we));
  const plan = isCurrent && fl.configured ? planState() : null;
  const bal = isCurrent ? balanceSheet() : null, month = monthResult(isCurrent ? today() : we);
  return {we, wsI, weI, fl, wk, tr, sp, slipsW, isCurrent, cs, pr, cardNow, delta, jointW, steps, done, nextList, td, sig, dz, commit, fr, sk, mc, plan, bal, month};
}
/* ---------- report charts (SVG for the shapes, HTML for bars; hex colours for the PDF) ---------- */
const RC_LIVE = {ok:'var(--ok)', warn:'var(--warn)', bad:'var(--bad)', s1:'var(--s1)', s2:'var(--s2)', s3:'var(--s3)', s4:'var(--s4)', s5:'var(--s5)', s6:'var(--s6)', ink:'var(--ink)', muted:'var(--muted)', rule:'var(--rule2)', surface:'var(--sheet)', free:'var(--rule)', thiago:'var(--pocket)', rory:'var(--personal)', both:'var(--joint)'};
const RC_PAPER = {pdf:true, ok:'#1E7A4F', warn:'#A0560B', bad:'#AE352A', s1:'#2a78d6', s2:'#eb6834', s3:'#1baf7a', s4:'#eda100', s5:'#e87ba4', s6:'#008300', ink:'#16201B', muted:'#56655E', rule:'#E7ECE9', surface:'#FFFFFF', free:'#CFD8D3', thiago:'#6A4AA6', rory:'#866427', both:'#2D5B98'};
const shortMoney = v => { const a = Math.abs(v), s = v < 0 ? '−' : ''; return a >= 999500 ? `${s}€${(a / 1e6).toFixed(a >= 1e7 ? 0 : 2).replace(/\.?0+$/, '')}M` : a >= 10000 ? `${s}€${(a / 1000).toFixed(0)}K` : a >= 1000 ? `${s}€${(a / 1000).toFixed(1).replace('.0', '')}K` : `${s}€${Math.round(a)}`; };
function donutHTML(segs, center, C, label){
  const list = segs.filter(s => s.v > 0.005), tot = list.reduce((a, s) => a + s.v, 0);
  if (!(tot > 0)) return '<p class="mut">Nothing to show yet.</p>';
  const R = 64, W = 24, cx = 84, cy = 84, L = 2 * Math.PI * R, gap = list.length > 1 ? 2.5 : 0;
  let at = 0;
  const rings = list.map(s => { const len = s.v / tot * L, dash = Math.max(0.5, len - gap), o = at; at += len;
    return `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${s.c}" stroke-width="${W}" stroke-dasharray="${dash.toFixed(2)} ${(L - dash).toFixed(2)}" stroke-dashoffset="${(-o).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"><title>${esc(s.label)}: ${esc(money(s.v))} (${Math.round(s.v / tot * 100)}%)</title></circle>`; }).join('');
  const svg = `<svg class="donut" viewBox="0 0 168 168" role="img" aria-label="${esc(label)}">${rings}
    <text x="${cx}" y="${cy + 2}" text-anchor="middle" font-size="${String(center.big).length > 8 ? 17 : String(center.big).length > 6 ? 20 : 24}" font-weight="600" fill="${C.ink}" font-family="IBM Plex Sans, sans-serif">${esc(center.big)}</text>
    <text x="${cx}" y="${cy + 21}" text-anchor="middle" font-size="11" fill="${C.muted}" font-family="IBM Plex Sans, sans-serif">${esc(center.small)}</text></svg>`;
  const leg = `<div class="dleg">${list.map(s => `<span class="dl"><i class="sw" style="background:${s.c}"></i>${esc(s.label)}</span><span class="dv mono">${money(s.v).replace('.00', '')}</span><span class="dp mono">${Math.round(s.v / tot * 100)}%</span>`).join('')}</div>`;
  return `<div class="donutwrap">${svg}${leg}</div>`;
}
function hbarsHTML(rows, opts = {}){
  if (!rows.length) return `<p class="mut">${opts.empty || 'Nothing logged yet.'}</p>`;
  const max = Math.max(1, ...rows.map(r => r.v));
  return `<div class="hbars">${rows.map(r => `<div class="hb"><span class="hl">${esc(r.label)}</span><span class="ht"><i style="width:${Math.max(r.v > 0 ? 2 : 0, r.v / max * 100).toFixed(1)}%;background:${r.c || 'var(--s1)'}"></i></span><span class="hv mono">${money(r.v).replace('.00', '')}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span></div>`).join('')}</div>`;
}
function lineChartSVG(past, future, C, opts = {}){
  const all = past.concat(future); if (all.length < 2) return '';
  const W = chartW(640, opts.pdf), nw = W === 360, H = nw ? 230 : 210, L = 46, R = nw ? 68 : 70, T = 16, B = 28, t0 = all[0].d, t1 = all[all.length - 1].d, span = Math.max(1, dayDiff(t0, t1));
  let hi = niceUp(Math.max(0, ...all.map(p => p.v))), lo = -niceUp(-Math.min(0, ...all.map(p => p.v))); if (hi === lo) hi = lo + 1;
  const x = d => L + (W - L - R) * dayDiff(t0, d) / span, y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const path = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.d).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const col = opts.color || C.s4, now = past[past.length - 1];
  const fut = future.length ? [now].concat(future) : [];
  const area = past.length > 1 ? `<path d="${path(past)}L${x(now.d).toFixed(1)},${y(0).toFixed(1)}L${x(past[0].d).toFixed(1)},${y(0).toFixed(1)}Z" fill="${col}" fill-opacity=".12"/>` : '';
  const end = future.length ? future[future.length - 1] : null;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || 'Line chart')}">
    ${yGrid(lo < 0 ? (y(lo) - y(0) < 14 ? [0, hi] : [lo, 0, hi]) : [0, hi / 2, hi], y, L, W, R, {C, stroke: v => v === 0 && lo < 0 ? C.muted : C.rule, dx: 8, fs: 12, fmt: shortMoney})}
    ${area}
    ${past.length > 1 ? `<path d="${path(past)}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
    ${fut.length > 1 ? `<path d="${path(fut)}" fill="none" stroke="${col}" stroke-width="2.5" stroke-opacity=".7" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
    ${past.map(p => `<circle cx="${x(p.d).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="${p === now ? 6 : 3.5}" fill="${col}" stroke="${C.surface}" stroke-width="2"><title>${esc(dlong(p.d))}: ${esc(money(p.v))}</title></circle>`).join('')}
    ${monoText((x(now.d) + 9).toFixed(1), (y(now.v) - 9).toFixed(1), `${esc(shortMoney(now.v))} now`, C.ink, {fs: 13, bold: true})}
    ${end ? `<circle cx="${x(end.d).toFixed(1)}" cy="${y(end.v).toFixed(1)}" r="6" fill="${C.surface}" stroke="${col}" stroke-width="2.5"/><text x="${(x(end.d) + 10).toFixed(1)}" y="${(y(end.v) - 6).toFixed(1)}" font-size="12" font-weight="600" fill="${C.ink}" font-family="IBM Plex Sans, sans-serif">${esc(opts.endLabel || shortMoney(end.v))}</text>${monoText((x(end.d) + 10).toFixed(1), (y(end.v) + 9).toFixed(1), esc(fMYL.format(end.d)), C.muted)}` : ''}
    ${x(now.d) - L > 70 ? monoText(L, H - 8, esc(dshort(t0)), C.muted) : ''}
    ${future.length ? monoText(x(now.d).toFixed(1), H - 8, 'today', C.muted, {anchor: x(now.d) - L > 70 ? 'middle' : 'start'}) : ''}
  </svg>`;
}
function debtSeries(D){
  const t = today(), endPast = D.isCurrent ? t : D.we, first = sortedCardlog().find(e => e.type === 'balance' && pd(e.date));
  const firstD = first ? pd(first.date) : null, past = [];
  for (let k = 8; k >= 1; k--){ const d = addDays(endPast, -7 * k); if (!firstD || d >= firstD) past.push({d, v: debtAt(iso(d))}); }
  past.push({d: endPast, v: D.isCurrent && D.dz ? D.dz.total : debtAt(iso(endPast))});
  let future = [];
  if (D.plan && D.plan.sim.debtFree && D.dz.total > 0){ const stop = addDays(D.plan.sim.debtFree, 14); future = D.plan.sim.pts.filter(p => p.d > t && p.d <= stop).map(p => ({d: p.d, v: p.debt})); if (future.length) future[future.length - 1] = {d: future[future.length - 1].d, v: 0}; }
  return {past, future};
}
function incomeSegs(c, C){
  return [
    {label: 'Bills and Vaults', v: c.g.bills + c.g.reserve + (c.g.extra || 0) + c.g.vaults, c: C.s1},   // with what really goes to the Bills Pocket and the Vault above the bills' average
    {label: 'Shop, cigarettes and drinks', v: essSum(c.g), c: C.s2},
    {label: 'Kept by each of us', v: c.g.personal, c: C.s3},
    {label: 'Debt payments', v: c.g.debts + c.g.card, c: C.s4},
    {label: 'Emergency fund', v: c.g.saving, c: C.s5},
    {label: essentialsKnown() ? 'Free' : 'Left, before the shop, cigarettes and drinks (still being learned)', v: Math.max(0, c.free), c: C.free}];
}
function catRows(cats, limit){ const e = Object.entries(cats).sort((a, b) => b[1] - a[1]); const top = e.slice(0, limit), rest = e.slice(limit).reduce((a, x) => a + x[1], 0); return top.map(([k, v]) => ({label: k, v})).concat(rest > 0 ? [{label: 'Other', v: rest}] : []); }
function backPlan(D, forPdf){
  const P = D.plan, ms = planMilestones(P).slice(0, 6), C = forPdf ? PLAN_PAPER : PLAN_C; return `<section class="panel"><h3>Our plan: stage ${P.cur + 1} of 6 · ${esc(STAGES[P.cur].t)}</h3><p>${esc(planNextLine(P))}</p><h3 class="mt6">Our moves now</h3>${movesHTML(planMoves(P).slice(0, 4), {pdf: true})}<h3 class="mt6">Emergency fund</h3>${efBars(P)}</section>${ms.length ? `<section class="panel"><h3>Plan milestones</h3><div class="chartwrap">${planSVG(P.sim, C)}</div>${planKey(C)}<div class="ledger">${ms.map(m => `<div class="lrow"><span class="d">${esc(fMYL.format(m.d))}</span><span class="n">${esc(m.t)}${m.sub ? ` <small>${esc(m.sub)}</small>` : ''}</span><span class="a">${dshort(m.d)}</span></div>`).join('')}</div></section>` : ''}`;
}
function backCard(ws){
  const cl = sortedCardlog().filter(e => inWeek(e.date || '', ws)); const T = {balance:'Balance from AIB', payment:'Extra payment', refund:'Refund', scheduled:'Upcoming charge added'}; return cl.length ? `<section class="panel"><h3>Card activity</h3><div class="ledger">${cl.map(e => `<div class="lrow"><span class="d">${dshort(pd(e.date))}</span><span class="n">${T[e.type] || e.type}${e.note ? ` <small>${esc(e.note)}</small>` : ''}</span><span class="a">${e.type === 'payment' || e.type === 'refund' ? '−' : ''}${money(e.amount)}</span></div>`).join('')}</div></section>` : '';
}
function backWishes(ws){
  const added = S.wishlist.filter(w => inWeek(String(w.addedAt || '').slice(0, 10), ws)), dropped = S.wishlist.filter(w => w.status === 'dropped' && inWeek(String(w.decidedAt || '').slice(0, 10), ws)); return added.length || dropped.length ? `<section class="panel"><h3>Wishlist</h3>${added.length ? `<p>Put on hold this week: ${added.map(w => `${esc(w.what)} ${money(w.price)}`).join(', ')}.</p>` : ''}${dropped.length ? `<p class="pos">Said no to: ${dropped.map(w => `${esc(w.what)} ${money(w.price)}`).join(', ')}. Money kept: <b>${money(dropped.reduce((a, w) => a + num(w.price), 0))}</b>.</p>` : ''}</section>` : '';
}
function backCheck(ws){
  const ck = sortedChecks().filter(c => inWeek(c.date, ws)).pop(); return ck ? `<section class="panel"><h3>Money check · ${dshort(pd(ck.date))}</h3><div class="kv"><span>Joint</span><span>${money(ck.joint)}</span><span>Bills Pocket</span><span>${money(ck.bills)}</span><span>Vaults</span><span>${money(ck.vaults)}</span>${has(ck.ef) ? `<span>Emergency fund</span><span>${money(ck.ef)}</span>` : ''}<span>AIB savings</span><span>${money(ck.aib)}</span><span>AIB card owes</span><span>${money(ck.card)}</span><span><b>Net position</b></span><span><b>${money(checkNet(ck))}</b></span></div>${(() => { const r = recFor(ck.id); return r ? `<h3 class="mt6">Does the money add up?</h3>${recHTML(r)}` : ''; })()}</section>` : '';
}
function backWise(ws){
  const wl = S.wise.filter(w => inWeek(w.date || '', ws)); return wl.length ? `<section class="panel"><h3>Sent to Brazil this week</h3><div class="ledger">${wl.map(w => `<div class="lrow"><span class="d">${dshort(pd(w.date))}</span><span class="n">${esc(w.purpose || 'Transfer')} <small>via Wise to Nubank${w.brl ? ` · ${reais(w.brl)} received` : ''}${w.fee ? ` · fee ${money(w.fee)}` : ''}</small></span><span class="a">${money(w.eur)}</span></div>`).join('')}</div></section>` : '';
}
function backTransfers(forPdf, D, tr){
  return forPdf
    ? `<div class="tchk">${D.steps.map(x => `<div><span class="chip ${tr[x.id] ? 'ok' : 'idle'}">${tr[x.id] ? 'Done' : 'Not yet'}</span> ${esc(x.label)}${x.amount ? ` <span class="mono mut">${money(x.amount)}</span>` : ''}</div>`).join('')}</div>`
    : `<div class="tchk">${D.steps.map(x => `<label><input type="checkbox" data-act="wkToggle" data-k="${esc(x.id)}"${tr[x.id] ? ' checked' : ''}${S.canWrite ? '' : ' disabled'}> ${esc(x.label)}${x.amount ? ` <span class="mono mut">${money(x.amount)}</span>` : ''}</label>`).join('')}</div>`;
}
function backTrend(isCurrent, D, forPdf){
  return isCurrent ? (() => { const td = D.td, ts = TSTATE[td.state]; return `<section class="panel"><h3>Trend</h3>
      <div class="meter">${gaugeSVG(td, forPdf ? RC_PAPER : RC_LIVE)}<div class="meterinfo"><span class="chip ${ts.cls} fs85">${ts.icon} ${ts.label}</span><b class="mono">${td.s == null ? '—' : `${td.s >= 0 ? '+' : '−'}${money(Math.abs(td.s))} a week`}</b><p>${trendSummary(td)}</p></div></div>
      <div class="advice"><span class="label">What to do this week</span><p>${esc(advice(td, D.sig))}</p></div>
      ${sigRows(D.sig)}</section>`; })() : '';
}
function backSpending(sp){
  return `<section class="panel"><h3>Spending this week</h3>${sp.length ? `<div class="ledger">${sp.slice().sort((a, b) => (a.date || '').localeCompare(b.date || '')).map(x => `<div class="lrow"><span class="d">${fWD.format(pd(x.date))} ${pd(x.date).getDate()}</span><span class="n">${esc(x.what)} <small><span class="who ${WHO_C[WHO[x.who] ? x.who : 'unset']}">${esc(WHO[x.who] || 'Who?')}</span> · ${accChip(x.paidFrom)} ${esc(x.cat || '')}${isSlip(x) ? ` · <b class="neg">${x.kind === 'impulse' ? 'impulse' : ''}${x.kind === 'impulse' && x.told !== 'before' ? ', ' : ''}${x.told !== 'before' ? 'Rory told ' + (x.told === 'after' ? 'after' : 'not yet') : ''}</b>` : ''}</small></span><span class="a">${money(x.amount)}</span></div>`).join('')}</div>` : '<p class="mut">No purchases logged.</p>'}</section>`;
}
function reportBackstage(ws, forPdf, D, preview){
  const {we, wsI, weI, fl, wk, tr, sp, isCurrent, cs, pr} = D;
  const due = billsInRange(ws, we);
  const changes = S.changelog.filter(c => (c.date || '') >= wsI && (c.date || '') <= weI).sort((a, b) => (a.at || '').localeCompare(b.at || ''));
  const klShow = S.klarna.filter(p => { const ks = klarnaInst(p); return ks.some(k => k.d >= ws) && ks.some(k => k.d <= we); });
  const lnShow = S.loans.filter(l => { const ks = loanInst(l); return ks.some(k => k.d >= ws) && ks.some(k => k.d <= we); });
  const vRows = vaultBills().map(b => ({b, vs: vaultStatus(b)})).filter(r => r.vs.behind || (r.vs.next && dayDiff(ws, r.vs.next) <= 35));
  const transfersHtml = backTransfers(forPdf, D, tr);
  const noteHtml = forPdf || preview ? '' : `<section class="panel"><h3>Note for Rory</h3><p class="mut fs88">Shown on page 1 as a quote. Keep it short.</p>${S.canWrite ? `<div class="fld"><textarea id="f_note_${wsI}" data-f="note.${wsI}" placeholder="Anything Rory should know this week, in your own words.">${esc(S.f.note[wsI] ?? wk.note ?? '')}</textarea></div><div class="actions"><button class="btn" data-act="wkNote">Save note</button></div>` : (wk.note ? `<p class="prewrap">${esc(wk.note)}</p>` : '<p class="mut">No note this week.</p>')}</section>`;
  const tdHtml = backTrend(isCurrent, D, forPdf);
  const budget = isCurrent && D.commit.income > 0 ? `<section class="panel"><h3>Budget: ${pctTxt(D.commit.pct)} of income committed ${sigChip(commitState(D.commit.pct))}</h3><p>Free each month: <b class="mono">${money(D.commit.free)}</b> (${money(D.commit.free * 12 / 52)} a week).</p>${commitBar(D.commit)}${D.fr[0] ? `<p class="mut">Next to end: ${esc(D.fr[0].name)} in ${esc(fMY.format(D.fr[0].d))}, freeing ${money(D.fr[0].amt)} a month.</p>` : ''}</section>` : '';
  return `<div class="rep">
    <div class="rephead"><div><span class="label">Week by Week · the details</span><h2>${weekLabel(ws)}</h2></div></div>
    ${D.plan ? backPlan(D, forPdf) : ''}
    ${D.bal || D.month ? `<section class="panel"><h3>Our balance${D.bal ? ` · ${D.bal.shared < 0 ? '−' : ''}${money(Math.abs(D.bal.shared))}` : ''}</h3>${D.bal ? `${balanceBars(D.bal, forPdf ? RC_PAPER : RC_LIVE)}<div class="two"><div>${ledgerList(D.bal.own, D.bal.ownS, 'Total in our accounts')}</div><div>${D.bal.owe.length ? ledgerList(D.bal.owe, D.bal.oweS, 'Total we owe') : '<p class="pos"><b>We owe nothing.</b></p>'}</div></div>${D.bal.hasLong ? `<p class="mut">Long-term included (pensions, home): ${money(D.bal.net)}.</p>` : ''}` : ''}${D.month ? `<h3 class="mt6">The month</h3>${monthStatement(D.month)}` : ''}</section>` : ''}
    ${tdHtml}
    ${isCurrent && D.dz.rows.length ? `<section class="panel"><h3>All debts · ${money(D.dz.total)}</h3>${debtsTable(D.dz)}${cs ? `<h3 class="mt6">Card limit used</h3>${utilBar({compact: true})}<h3 class="mt6">Card payoff</h3>${progressBar(cs)}` : ''}</section>` : ''}
    ${lnShow.length ? `<section class="panel"><h3>Loans and finance</h3><div class="stack">${lnShow.map(l => loanHtml(l, {week: ws})).join('')}</div></section>` : ''}
    ${klShow.length ? `<section class="panel"><h3>Klarna plans</h3><p class="mut fs88">Instalments outlined in black fall in this week.</p><div class="stack">${klShow.map(p => klarnaPlanHtml(p, {week: ws})).join('')}</div></section>` : ''}
    ${preview ? '' : `<section class="panel"><h3>Transfers this week</h3>${transfersHtml}${adjPanel(ws)}</section>`}
    <div class="two">
      <section class="panel"><h3>Bills this week</h3>${due.length ? `<div class="ledger">${due.map(it => ledgerRow(it)).join('')}</div>` : '<p class="mut">No bills due.</p>'}</section>
      <section class="panel"><h3>Coming next week</h3>${D.nextList.length ? `<div class="ledger">${D.nextList.map(it => ledgerRow(it)).join('')}</div>` : '<p class="mut">No bills due.</p>'}</section>
    </div>
    ${vRows.length ? `<section class="panel"><h3>Vaults to watch</h3><div class="ledger">${vRows.map(({b, vs}) => `<div class="lrow"><span class="d">${vs.next ? dshort(vs.next) : '—'}</span><span class="n">${esc(b.name)} <small>${vs.known ? `${money(vs.est)} of ${money(b.amount)} saved` : 'balance not entered'}${vs.behind ? ` · catching up at ${money(vs.weekly)} a week` : ''}</small></span><span class="a">${money(b.amount)}</span></div>`).join('')}</div></section>` : ''}
    ${backCard(ws)}
    ${backWishes(ws)}
    ${backCheck(ws)}
    ${backSpending(sp)}
    ${backWise(ws)}
    ${changes.length ? `<section class="panel"><h3>Changes to the system</h3><div class="ledger">${changes.slice(-15).map(c => `<div class="lrow"><span class="d">${dshort(pd(c.date))}</span><span class="n">${esc(c.text)}</span><span class="a"></span></div>`).join('')}</div>${changes.length > 15 ? `<p class="mut fs85">The latest 15 of ${changes.length} changes this week. The full list is in History.</p>` : ''}</section>` : ''}
    ${noteHtml}
  </div>`;
}
/* ---------- Rory's dashboard: one page, charts first, very few words ---------- */
const m0 = v => money(Math.round(v)).replace('.00', '');
function headsMoves(ws, D, out){
  { const mv = movesIn(ws, addDays(ws, 6)), tot = l => m0(l.reduce((t, m) => t + num(m.amount), 0));
    const r1 = mv.filter(m => mvBreak(m) === 1), r2 = mv.filter(m => mvBreak(m) === 2), ef = mv.filter(m => m.from === 'ef' && m.to !== 'cash'), outs = mv.filter(mvOut), inn = mv.filter(mvIn);
    { const buys = pocketBuys().filter(x => pd(x.date) >= ws && pd(x.date) <= addDays(ws, 6)), used = r1.reduce((t, m) => t + num(m.amount), 0) + sumAmt(buys);
      if (used > 0.005){ const back = mv.filter(m => m.to === 'bills' && m.from !== 'vaults').reduce((t, m) => t + num(m.amount), 0);
        const owe = potOwed('bills', D.isCurrent ? today() : addDays(ws, 6)).owe;   // what is still owed overall, not only this week's in and out
        out.push({st: 'bad', i: '✕', t: `Bills Pocket used ${buys.length && !r1.length ? 'for a purchase' : 'by hand'}: ${m0(used)} (rule 1)${owe > .005 ? `, ${m0(owe)} still to put back` : back > .005 ? ', put back' : ''}`}); } }
    if (r2.length) out.push({st: 'bad', i: '✕', t: `Vault money used: ${tot(r2)} (rule 2)`});
    if (ef.length) out.push({st: 'warn', i: '!', t: `Emergency fund used: ${tot(ef)}. Refill first`});
    if (outs.length) out.push({st: 'warn', i: '→', t: `Moved to ${[...new Set(outs.map(m => mvShort(m.to)))].join(' and ')}: ${tot(outs)}`});
    if (inn.length){ const ad = inn.filter(isAdd), other = inn.filter(m => !isAdd(m));
      if (ad.length) out.push({st: 'ok', i: '+', t: `Money added: ${tot(ad)} (${addsWhoText(ad, m0)})`});
      if (other.length) out.push({st: 'ok', i: '+', t: `Extra money in: ${tot(other)}${other.length === 1 && other[0].note ? ` (${String(other[0].note).slice(0, 20)})` : ''}`}); } }
}
function headsPots(D, out){
  if (D.isCurrent){ const A = dueAdvice(), R = billRoom();   // the Bills Pocket in the next 2 weeks, and whether a new bill is OK
    if (A && A.base.first && dayDiff(today(), A.base.first.d) <= 14) out.push({st: 'bad', i: '✕', t: `Bills Pocket ${m0(A.base.first.short)} short on ${dshort(A.base.first.d)} (${String(A.base.first.name).slice(0, 18)})`});
    if (A && A.joint && A.joint.first && dayDiff(today(), A.joint.first.d) <= 14) out.push({st: 'bad', i: '✕', t: `Joint ${m0(A.joint.first.short)} short on ${dshort(A.joint.first.d)}, before payday`});
    if (R && R.st === 'bad') out.push({st: 'warn', i: '!', t: 'No new bills or payment plans for now'});
    out.push(...energyHeads()); }
}
function headsPlans(ws, out){
  for (const b of activeBills().filter(x => x.freq === 'instal')){   // payment plans: the first and the last payment, and a missing next year
    for (const x of instList(b).filter(y => y.d >= ws && y.d <= addDays(ws, 6))){
      if (x.k === x.n && x.n > 1) out.push({st: 'ok', i: '✓', t: `${b.name}: last payment (${x.k}/${x.n})`});
      else if (x.k === 1 && x.n > 1) out.push({st: 'warn', i: '!', t: `${b.name} starts: ${m0(x.amount)} a month × ${x.n}`});
    }
    const st2 = instStatus(b); if (b.renews !== false && st2 && !st2.later && st2.last.d < ws) out.push({st: 'warn', i: '!', t: `${b.name}: next year’s amount not in yet`});
  }
}
function headsUp(ws, D, all){
  const out = [], name = x => String(x.what || 'purchase').slice(0, 22);
  const told = D.slipsW.filter(x => x.told !== 'before');
  if (told.length) out.push({st: 'bad', i: '✕', t: `Rory heard after: ${told.map(x => `${name(x)} ${m0(x.amount)}`).join(', ')}`});
  out.push(...decisionHeads(ws, D), ...woHeads(ws));
  out.push(...prepHeads(ws));   // Ready: an official warning to act on, cash at home used   // decisions: made without Rory, waiting for his answer, decided together
  const r = recIn(D.wsI, D.weI);
  if (r && !r.ok) out.push(r.note ? {st: 'warn', i: '!', t: `Money check off by ${m0(Math.abs(r.gap))} (explained)`} : {st: 'bad', i: '✕', t: `${m0(Math.abs(r.gap))} ${r.gap < 0 ? 'missing' : 'extra'} in the accounts`});
  if (D.fl.configured && D.jointW.v < -0.5) out.push({st: 'bad', i: '✕', t: `The Joint is ${m0(-D.jointW.v)} short for the shop this week`});
  { const pw = payWeek(ws);
    if (pw.unpaid.length) out.push({st: 'bad', i: '✕', t: `Not paid yet: ${pw.unpaid.map(x => x.name).join(', ')}`});
    if (pw.cardMissing) out.push({st: 'warn', i: '!', t: 'Card payment not logged this week'});
    if (pw.over > .5) out.push({st: 'warn', i: '▲', t: `Bills cost ${m0(pw.over)} more than planned`});
    else if (pw.over < -.5) out.push({st: 'ok', i: '▼', t: `Bills cost ${m0(-pw.over)} less than planned`}); }
  { const cp = weekCardPay(D.wsI), plan = woCardFor(ws); if (cp && plan && num(cp.amount) < plan - .005) out.push({st: 'warn', i: '!', t: `Card: ${m0(cp.amount)} paid (plan ${m0(plan)})`}); else if (cp && plan && num(cp.amount) > plan + .005) out.push({st: 'ok', i: '✓', t: `Card: ${m0(cp.amount)} paid, more than the plan`}); }
  headsMoves(ws, D, out);
  if (D.isCurrent && !out.some(x => /still to put back/.test(x.t))){ const ow = potOwed('bills').owe; if (ow > .005) out.push({st: 'warn', i: '!', t: `${m0(ow)} still to put back in the Bills Pocket (rule 1)`}); }   // money owed back shows every week until it's back, not only the week it was taken
  if (D.isCurrent){ const AD = advisor(); if (AD && AD.mode === 'tighten') out.push({st: 'warn', i: '!', t: 'Tighten week: needs only'}); }
  for (const who of ['thiago', 'rory']){ const x = payDate(who, ws); if (x && x.moved) out.push({st: 'ok', i: '•', t: `${x.why.split(' on ')[0]}: ${WHO_INC[who].name} paid ${fWD.format(x.d)} ${x.d.getDate()}`}); }   // bank holidays move a payday
  headsPots(D, out);
  out.push(...reviewHeads(ws, D.isCurrent));
  headsPlans(ws, out);
  const imp = D.slipsW.filter(x => x.kind === 'impulse' && x.told === 'before');
  if (imp.length) out.push({st: 'warn', i: '!', t: `Impulse: ${imp.map(x => `${name(x)} ${m0(x.amount)}`).join(', ')}`});
  const un = D.sp.filter(x => x.kind === 'unknown');
  if (un.length) out.push({st: 'warn', i: '?', t: `Couldn’t explain: ${m0(sumAmt(un))}`});
  if (D.delta != null && D.delta > 0.5) out.push({st: 'warn', i: '▲', t: `Card up ${m0(D.delta)}`});
  const e = D.month && !D.month.partial ? monthEnding(D.month) : null;
  if (e != null && e < 0) out.push({st: 'bad', i: '✕', t: `Month heading for −${m0(-e)}`});
  if (D.delta != null && D.delta < -0.5) out.push({st: 'ok', i: '▼', t: `Card down ${m0(-D.delta)}`});
  if (!D.slipsW.length) out.push({st: 'ok', i: '✓', t: 'No slips this week'});
  if (e != null && e >= 0) out.push({st: 'ok', i: '✓', t: `Month heading for +${m0(e)}`});
  const rank = {bad: 0, warn: 1, ok: 2};
  out.sort((a, b) => rank[a.st] - rank[b.st]); if (all) return out;
  const owed = x => /still to put back/.test(x.t), top = out.slice(0, 3);   // at most 3; money owed back to the Bills Pocket is always one of them
  return out.some(owed) && !top.some(owed) ? [...top.slice(0, 2), out.find(owed)] : top;
}
function boardVerdict(items){
  const st = items.some(x => x.st === 'bad') ? 'bad' : items.some(x => x.st === 'warn') ? 'warn' : 'ok';
  return {st, label: st === 'bad' ? 'Needs a chat' : st === 'warn' ? 'Keep an eye on it' : 'Good week', icon: st === 'bad' ? '✕' : st === 'warn' ? '!' : '✓'};
}
function boardTiles(D, cardMove, cardPaid, u, bar, C, P, efGoal){
  const kpi = (label, big, sub, cls, b) => `<div class="bk"><span class="bl">${label}</span><b class="${cls || ''}">${big}</b>${b || ''}<small>${sub}</small></div>`;
  return `<div class="bkpis">
    ${kpi(D.jointW.now != null ? 'In the Joint now' : essentialsKnown() ? 'Free money left' : 'Joint, for the shop', D.fl.configured ? m0(D.jointW.now != null ? D.jointW.now : D.jointW.v) : '—', D.fl.configured ? jointSub(D.jointW, m0, '') : '', (D.jointW.now != null ? D.jointW.now : D.jointW.v) < 0 ? 'neg' : '', '')}
    ${kpi('Card owes', D.cardNow != null ? m0(D.cardNow) : '—', [cardMove, cardPaid ? `<b>${m0(cardPaid.amount)}</b> paid` : ''].filter(Boolean).join(' · ') || (u != null ? `${Math.round(u * 100)}% of limit` : ''), '', u != null ? bar(u, utilState(u) === 'bad' ? C.bad : utilState(u) === 'warn' ? '#A0560B' : C.ok) : '')}
    ${kpi('Emergency fund', P ? m0(P.ef) : '—', P ? `goal ${m0(efGoal)}` : '', '', P ? bar(P.ef / Math.max(1, efGoal), C.s3) : '')}
    ${kpi('No slips for', D.sk ? `${D.sk.days}<span class="unit"> day${D.sk.days === 1 ? '' : 's'}</span>` : '—', D.slipsW.length ? `<span class="neg">${D.slipsW.length} this week</span>` : 'none this week', '')}
  </div>`;
}
function reportBoard(ws, forPdf, D){   // Rory's page 1 (Rory asked, 14 Nov 2026: friendly, only what matters): the verdict and why, the four numbers, what to talk about, heads-up, the next days, the road to €0
  const C = forPdf ? RC_PAPER : RC_LIVE, P = D.plan, items = headsUp(ws, D), v = boardVerdict(items);
  const TL = D.isCurrent ? trendLight(D.td, D.sig) : null, talkL = D.isCurrent ? trendLines(D.sig).bad : [];
  const bar = (f, col) => `<span class="bbar"><i style="width:${(Math.max(0, Math.min(1, f)) * 100).toFixed(1)}%;background:${col}"></i></span>`;
  const lim = num(st().cardLimit), u = D.cardNow != null && lim > 0 ? Math.max(0, D.cardNow) / lim : null;
  const efGoal = P ? (P.ef >= P.T.starter - .005 ? P.T.full : P.T.starter) : 0;
  const cardMove = D.delta != null && Math.abs(D.delta) >= .5 ? `<span class="${D.delta < 0 ? 'pos' : 'neg'}">${D.delta < 0 ? '▼' : '▲'} ${m0(Math.abs(D.delta))}</span> this week` : '', cardPaid = weekCardPay(D.wsI);
  const kpis = boardTiles(D, cardMove, cardPaid, u, bar, C, P, efGoal);
  const talk = talkL.length ? `<section class="bcard wide"><h3>To talk about together</h3><ul class="bheads">${talkL.map(x => `<li class="warn"><span class="bi">?</span>${esc(x.t)}</li>`).join('')}</ul></section>` : '';
  const ds = debtSeries(D), endD = P && P.sim.debtFree;
  const debt = ds.past.length + ds.future.length >= 2 && D.dz.total > 0
    ? `<section class="bcard wide"><h3>What we owe <span class="bh">${m0(D.dz.total)}${endD ? ` → €0 by ${esc(fMYL.format(endD))}` : ''}</span></h3><div class="chartwrap">${lineChartSVG(ds.past, ds.future, C, {label: 'Everything we owe, and the plan to €0', endLabel: '€0', pdf: forPdf})}</div></section>`
    : `<section class="bcard wide"><h3>What we owe</h3><p class="bbig pos">${D.dz.total > 0 ? m0(D.dz.total) : '€0 🎉'}</p></section>`;
  const plan = P ? `<section class="bcard wide"><h3>Our plan <span class="bh">step ${P.cur + 1} of 6</span></h3><p class="bsmall"><span><b>Now: ${esc(STAGES[P.cur].t)}</b>${STAGES[P.cur + 1] ? ` · then ${esc(STAGES[P.cur + 1].s.toLowerCase())}` : ''}</span></p></section>` : '';
  const nm = it => { const n = it.ln ? `${it.ln.l.lender || it.ln.l.what || 'Loan'} ${it.ln.i}/${it.ln.n}` : String(itemName(it)).replace(/^Klarna · /, ''); return n.length > 22 ? `${n.slice(0, 21)}…` : n; };
  const nx = (D.isCurrent ? billsInRange(today(), addDays(today(), 7)) : D.nextList).filter(it => itemAmt(it) > 0 && !itemPaid(it)).sort((a, b) => itemAmt(b) - itemAmt(a)).slice(0, 4).sort((a, b) => a.d - b.d);
  const coming = `<section class="bcard"><h3>Next 7 days</h3>${nx.length ? `<div class="bnext">${nx.map(it => `<div><span>${fWD.format(it.d)} ${it.d.getDate()}</span><b>${esc(nm(it))}</b><i>${m0(itemAmt(it))}</i></div>`).join('')}</div>` : '<p class="bmut">Nothing big.</p>'}</section>`;
  const heads = `<section class="bcard"><h3>Heads-up</h3>${items.length ? `<ul class="bheads">${items.map(x => `<li class="${x.st}"><span class="bi">${x.i}</span>${esc(x.t)}</li>`).join('')}</ul>` : '<p class="bmut">Nothing to flag.</p>'}</section>`;
  return `<div class="board">
    <div class="bhead"><div><span class="bl">Hi Rory · here’s our week</span><h2>${weekLabel(ws)}</h2></div><div class="bverdict ${v.st}"><span>${v.icon}</span>${v.label}</div></div>
    ${TL && TL.st !== 'idle' ? `<p class="bwhy ${TL.st}"><b>${esc(TL.head)}.</b> ${esc(TL.why.replace(/(the card|all debts) ([▲▼]) (€[\d,.]+)\/week/gi, (m, w, a, v) => `${w} ${a === '▲' ? 'is going up' : 'is coming down'} about ${v} a week on average`))}</p>` : ''}
    ${kpis}
    ${talk}
    ${D.wk.note ? `<section class="bcard wide bnote"><h3>From Thiago</h3><p>${esc(D.wk.note)}</p></section>` : ''}
    <div class="bgrid">${heads}${coming}</div>
    ${debt}
    ${plan}
    ${forPdf ? `<div class="bgrid">${reportMonthCards(D, true).map(x => bsec(x, true)).join('')}</div>` : ''}
    ${forPdf ? `<p class="bfoot">Made ${dlong(today())} · every number comes from our Week by Week system</p>` : ''}
  </div>`;
}
const bsec = (x, forPdf) => !x ? '' : forPdf   // one part of Rory's report: a card on paper, a line that opens with a tap on his phone (open at first only when it asks for action: x.open)
  ? `<section class="bcard${x.wide ? ' wide' : ''}"><h3>${x.t}${x.s ? ` <span class="bh">${x.s}</span>` : ''}</h3>${x.body}</section>`
  : `<details class="bcard bfold${x.cls ? ` ${x.cls}` : ''}" data-fold="rd:${x.k}"${((S.eOpen || {})['rd:' + x.k] ?? x.open) ? ' open' : ''}><summary><b>${x.t}</b>${x.s ? `<span class="bh${x.bad ? ' neg' : ''}">${x.s}</span>` : ''}</summary><div class="bfbody">${x.body}</div></details>`;
function reportMonthCards(D, forPdf){   // each month's money and this week's spending: on page 1 of the PDF, one tap away on his phone
  const C = forPdf ? RC_PAPER : RC_LIVE, out = [];
  if (D.commit.income > 0) out.push({k: 'month', t: 'Each month’s money', s: D.commit.free < 0 ? `over by ${m0(-D.commit.free)}` : `${m0(Math.max(0, D.commit.free))} ${essentialsKnown() ? 'free' : 'before the shop'}`, bad: D.commit.free < 0, body: donutHTML(incomeSegs(D.commit, C), {big: D.commit.free < 0 ? 'Over' : m0(Math.max(0, D.commit.free)), small: D.commit.free < 0 ? `by ${m0(-D.commit.free)}` : essentialsKnown() ? 'free' : 'before the shop'}, C, 'Where the monthly income goes')});
  const cats = {}; D.sp.forEach(x => { const c = x.kind === 'unknown' ? 'Unexplained' : x.cat || 'Other'; cats[c] = (cats[c] || 0) + num(x.amount); });
  const cr = catRows(cats, 4), colors = [C.s1, C.s2, C.s3, C.s4, C.free], A = weekAvgs();
  out.push({k: 'spent', t: 'Spent this week', s: `${m0(sumAmt(D.sp))}${A.n && !A.partial ? ` · avg ${m0(A.spend)}` : ''}`, body: D.sp.length ? donutHTML(cr.map((r, i) => ({label: r.label, v: r.v, c: r.label === 'Other' ? C.free : colors[i]})), {big: m0(sumAmt(D.sp)), small: `${D.sp.length} buys`}, C, 'This week’s spending by category') : '<p class="bmut">Nothing logged.</p>'});
  return out;
}
/* ---------- report page 2: everything that happened this week, in detail ---------- */
const shortRoute = (from, to) => `${String(from).replace(/^Rory's personal$/, 'Rory').replace(/^Thiago's personal$/, 'Thiago').replace(/^Joint account.*$/, 'Joint')} → ${String(to).replace(/^Vault · /, 'Vault ').replace(/^Joint account$/, 'Joint')}`;
function weekMoves(ws){   // every money movement planned for the week, and whether it was confirmed
  const wsI = iso(ws), w = S.weeks[wsI] || {}, tr = w.transfers || {}, am = w.amounts || {}, out = [];
  for (const x of stepsFor(ws)){
    if (x.amount == null || x.id === 'card') continue;
    const real = tr[x.id] ? stepSent(wsI, x) : am[x.id] && has(am[x.id].a) ? num(am[x.id].a) : null;
    out.push({n: shortRoute(x.from, x.to), plan: am[x.id] && has(am[x.id].p) ? num(am[x.id].p) : tr[x.id] ? stepSent(wsI, x) : x.amount, real, done: !!tr[x.id]});   // a ticked week with no plan saved: what was sent was the plan
  }
  const cp = weekCardPay(wsI);
  if (woCardFor(ws) > 0 || cp) out.push({n: 'AIB savings → AIB card', plan: woCardFor(ws), real: cp ? num(cp.amount) : null, done: !!cp});
  for (const m of dueMoves(ws, 6)) out.push({n: `${shortRoute(m.from, m.to)} · ${m.b.name}`, plan: m.amount, real: null, done: moveDone(m), on: m.sendBy});
  for (const m of movesIn(ws, addDays(ws, 6)).filter(m => !m.due)) out.push({n: isAdd(m) ? `${addLabel(m)}${m.note ? ` · ${String(m.note).slice(0, 22)}` : ''}` : `${mvRoute(m)} · ${m.note ? String(m.note).slice(0, 22) : mvBreak(m) ? `rule ${mvBreak(m)}` : 'by hand'}`, plan: num(m.amount), real: num(m.amount), done: true, extra: true, brk: mvBreak(m)});
  return out;
}
function weekBills(ws){   // bills and debts that fell in the week, with what was confirmed
  const t = today(), we = addDays(ws, 6), out = [];
  for (const it of payItems(ws, we)){
    const b = it.b, auto = autoBill(b), h = it.logged;
    const before = pd(st().startedOn) && it.on < pd(st().startedOn);
    const st0 = h ? 'ok' : it.on > t || auto || before ? 'idle' : 'bad';
    const plan = h && h.planned != null ? num(h.planned) : h && h.held != null ? num(h.held) : num(b.amount);
    out.push({d: it.on, n: occName(b, it.d), a: h ? num(h.amount ?? h.eur) : it.amount, plan, st: st0,
      sub: h ? (Math.abs(num(h.amount ?? h.eur) - plan) >= .5 ? `paid · bill was ${m0(plan)}` : 'paid') : it.on > t ? `due ${fWD.format(it.on)}` : before ? 'direct debit · before we started logging' : auto ? 'direct debit · not confirmed yet' : 'not paid yet'});
  }
  for (const k of S.loans.flatMap(loanInst).concat(S.klarna.flatMap(klarnaInst))) if (k.d >= ws && k.d <= we) out.push({d: k.d, n: k.l ? loanLabel(k) : klarnaLabel(k), a: k.amount, st: k.d <= t ? 'ok' : 'idle', sub: k.d <= t ? 'taken automatically' : `due ${fWD.format(k.d)}`});
  return out.sort((a, b) => a.d - b.d);
}
const detIcon = s => `<span class="bi ${s}">${s === 'ok' ? '✓' : s === 'bad' ? '✕' : s === 'warn' ? '!' : '○'}</span>`;
const detEur = v => Math.abs(v) < 10 && Math.abs(v % 1) >= .005 ? money(v) : m0(v);
const detRow = (s, n, sub, a) => `<div class="brow">${detIcon(s)}<span><b>${esc(n)}</b>${sub ? `<small>${sub}</small>` : ''}</span><i>${a}</i></div>`;
function detMoney(ck, D, ws){
  let money3 = '<p class="bmut">No money check yet.</p>';
  if (ck){
    const bs = D.isCurrent ? balanceSheet() : null, own = [['Joint account', ck.joint], ['Bills Pocket', ck.bills], ['Vault “Bills Ahead”', ck.vaults], ['Emergency fund', ck.ef], ['AIB savings', ck.aib]].filter(([, v]) => has(v));
    const ownS = own.reduce((s, [, v]) => s + num(v), 0), oweS = bs ? bs.oweS : num(ck.card), net = ownS - oweS;
    const vEst = vaultBills().reduce((s2, b) => s2 + vaultStatus(b).est, 0), vStep = weekMoves(ws).find(x => /Vault/.test(x.n) && /^Joint/.test(x.n));
    money3 = `<div class="blist">${own.map(([n, v]) => `<div class="brow plain"><span></span><span>${esc(n)}</span><i>${m0(num(v))}</i></div>`).join('')}
      <div class="brow plain sum"><span></span><span><b>In our accounts</b></span><i>${m0(ownS)}</i></div>
      <div class="brow plain"><span></span><span>We owe <small>card${bs && bs.owe.length > 1 ? ', loans' : ''}</small></span><i class="neg">−${m0(oweS)}</i></div>
      <div class="brow plain sum"><span></span><span><b>Net</b></span><i class="${net < 0 ? 'neg' : 'pos'}">${net < 0 ? '−' : ''}${m0(Math.abs(net))}</i></div></div>
      <p class="bmut bsmall"><span>Checked ${dshort(pd(ck.date))}.${vaultBills().length && D.isCurrent ? ` Vault “Bills Ahead”: ${m0(vEst)} confirmed${vStep && !vStep.done ? `; this week’s ${m0(vStep.plan)} isn’t sent yet` : ''}.` : ''}</span></p>`;
  }
  return money3;
}
function detMoves(done, mv, D, t){
  return {k: 'moves', t: 'Money moves', s: `${done} of ${mv.length} done`, bad: done < mv.length && !D.isCurrent, wide: true, body: `<div class="bcols">${mv.map(x => detRow(x.done ? (x.brk ? 'bad' : x.extra ? 'warn' : 'ok') : (D.isCurrent && x.on && x.on > t) ? 'idle' : D.isCurrent ? 'warn' : 'bad', x.n,
      x.done ? (x.extra ? (x.brk ? `<b class="neg">moved by hand · rule ${x.brk}</b>` : 'moved by hand') : x.real != null && Math.abs(x.real - x.plan) >= .5 ? `sent · plan ${m0(x.plan)}` : 'sent') : x.on && x.on > t ? `on ${fWD.format(x.on)}` : 'not confirmed',
      detEur(x.done && x.real != null ? x.real : x.plan))).join('')}</div>`};
}
function detPocket(D){
  if (!D.isCurrent) return ''; const A = dueAdvice(); if (!A) return ''; const f = A.base.first && dayDiff(today(), A.base.first.d) <= 28 ? A.base.first : null; const jf = A.joint && A.joint.first && dayDiff(today(), A.joint.first.d) <= 28 ? A.joint.first : null;
    return `<p class="bsmall">${detIcon(f ? 'bad' : 'ok')}<span class="grow">${f ? `Bills Pocket: ${m0(f.short)} short on ${dshort(f.d)} (${esc(f.name)})` : 'Bills Pocket: enough for every bill in the next 4 weeks'}</span></p>${A.joint ? `<p class="bsmall">${detIcon(jf ? 'bad' : 'ok')}<span class="grow">${jf ? `Joint: ${m0(jf.short)} short on ${dshort(jf.d)}, before payday` : 'Joint: carries every week until the next pay'}</span></p>` : ''}`;
}
function detAverage(A, cur, C){
  const max = Math.max(1, cur.spend, cur.bills, cur.card, A.spend, A.bills, A.card);
  const pair = (label, now, avg, col) => `<div class="bavg"><span>${label}</span><div><i style="width:${(now / max * 100).toFixed(1)}%;background:${col}"></i>${A.partial ? '' : `<s style="left:${(avg / max * 100).toFixed(1)}%"></s>`}</div><b>${m0(now)}</b></div>`;
  return {k: 'avg', t: 'Against our average', s: '', body: `
    ${A.partial ? '' : '<p class="bmut bsmall">The line is our average.</p>'}${pair('Purchases', cur.spend, A.spend, C.s1)}${pair('Bills', cur.bills, A.bills, C.s2)}${pair('Card paid', cur.card, A.card, C.s3)}
    <p class="bmut bsmall">${A.partial ? 'Our weekly averages start once a full week is logged.' : `Average of the last ${A.n} weeks: purchases ${m0(A.spend)}, bills ${m0(A.bills)}, card ${m0(A.card)}.`}</p>`};
}
function detAdvisor(AD, wl){
  return AD ? {k: 'advisor', t: 'The advisor', s: `${MODE[AD.mode].label} week`, bad: AD.mode === 'tighten', wide: true, body: `<p class="bsmall"><span><b>${esc(AD.head)}.</b> ${AD.red.length ? esc(AD.red.join('; ').replace(/^./, c => c.toUpperCase())) + '.' : ''}</span></p>
    <div class="blist">${detRow(AD.mode === 'tighten' ? 'warn' : 'ok', 'Wants money this week', AD.sweep >= 1 ? `the other ${m0(AD.sweep)} goes to ${esc(AD.sweepName)} on Sunday` : '', detEur(AD.allowance))}${AD.order[AD.nowIdx] ? detRow('idle', `Focus: ${AD.order[AD.nowIdx].t}`, esc(AD.order[AD.nowIdx].sub || ''), '') : ''}
    ${wl.slice(0, 4).map(x => detRow(x.v.st === 'ok' ? 'ok' : x.v.st === 'bad' ? 'bad' : 'warn', `Wishlist: ${String(x.w.what).slice(0, 22)}`, esc(x.v.v), detEur(num(x.w.price)))).join('')}</div>`} : null;
}
function reportDetails(ws, forPdf, D){
  const C = forPdf ? RC_PAPER : RC_LIVE, t = today(), we = addDays(ws, 6);
  // 1. money moves
  const mv = weekMoves(ws), done = mv.filter(x => x.done).length;
  const moves = detMoves(done, mv, D, t);
  // 2. bills
  const bl = weekBills(ws), paid = bl.filter(x => x.st === 'ok').reduce((s, x) => s + x.a, 0);
  const bills = {k: 'bills', t: 'Bills this week', s: `${m0(paid)} paid`, bad: bl.some(x => x.st === 'bad'), body: bl.length ? `<div class="blist">${bl.map(x => detRow(x.st, x.n, `${fWD.format(x.d)} ${x.d.getDate()} · ${x.sub}`, detEur(x.a))).join('')}</div>` : '<p class="bmut">No bills this week.</p>'};
  // 3. our money now (the week's money check)
  const ck = D.isCurrent ? lastCheck() : sortedChecks().filter(c => c.date <= iso(we)).pop();
  const money3 = detMoney(ck, D, ws);
  const mres = D.month;
  const monthLine = mres && !mres.partial ? `<p class="bsmall"><b>${mres.partial ? `Since ${dshort(mres.a)}` : fMYL.format(mres.a0)}:</b> in ${m0(mres.inSum)} · bills ${m0(-mres.billSum)} · purchases ${m0(-mres.spendSum)}</p>` : '';
  const r = D.isCurrent ? latestRec() : recIn(iso(ws), iso(we));
  const recLine = `<p class="bsmall">${detIcon(r ? recState(r) === 'ok' ? 'ok' : recState(r) : 'idle')}<span class="grow">${r ? esc(recHeadline(r)) : 'Does the money add up? Checked from the second money check on.'}</span></p>`;
  const pocketLine = detPocket(D);
  const now = {k: 'money', t: `Our money ${D.isCurrent ? 'now' : 'that week'}`, s: r ? (recState(r) === 'ok' ? 'it adds up ✓' : 'doesn’t add up') : '', bad: !!r && recState(r) === 'bad', body: `${money3}${monthLine}${recLine}${pocketLine}${D.isCurrent ? energyLine(detIcon) + reviewLine(detIcon) : ''}`};
  // 4. purchases
  const sp = D.sp.slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const KIND = {need: 'need', planned: 'planned', impulse: 'impulse', unknown: 'couldn’t explain'}, WHO = {thiago: 'Thiago', rory: 'Rory', both: 'Both'};
  const buys = {k: 'buys', t: 'Purchases', s: `${sp.length} · ${m0(sumAmt(sp))}`, bad: sp.some(isSlip), body: sp.length ? `<div class="blist">${sp.slice(0, 10).map(x => detRow(x.kind === 'unknown' ? 'warn' : isSlip(x) ? 'bad' : 'ok', String(x.what || x.cat || 'Purchase').slice(0, 26),
      `${fWD.format(pd(x.date))} · ${esc(WHO[x.who] || '')}${x.who ? ' · ' : ''}${x.emergency ? 'real emergency' : esc(KIND[x.kind] || x.kind || '')}${x.kind === 'unknown' ? '' : x.told === 'before' ? ' · Rory knew' : ' · <b class="neg">Rory heard after</b>'}${x.paidFrom === 'card' ? ' · <b class="neg">on the card</b>' : x.paidFrom === 'bills' ? ' · <b class="neg">from the Bills Pocket</b>' : ''}`, detEur(num(x.amount)))).join('')}${sp.length > 10 ? `<p class="bmut bsmall">+ ${sp.length - 10} more in the system</p>` : ''}</div>` : '<p class="bmut">Nothing bought this week.</p>'};
  // 5. against our average
  const A = weekAvgs(), cur = A.hist.find(h => iso(h.ws) === iso(ws)) || weekTotals(ws);
  const avg = detAverage(A, cur, C);
  const AD = D.isCurrent ? advisor() : null, wl = AD ? wishItems().map(w => ({w, v: wishVerdict(w, AD)})) : [];
  const advCard = detAdvisor(AD, wl);
  const parts = [advCard, woReport(ws, detIcon), decisionsCard(ws, D, detIcon), prepReport(ws, D, detIcon), moves, bills, now, buys].concat(forPdf ? [] : reportMonthCards(D, false), [avg]).filter(Boolean);
  if (!forPdf) return `<div class="board bdetail"><span class="bl">The details · tap a line to open it</span>${parts.map(x => bsec(x, false)).join('')}</div>`;
  const sec = x => bsec(x, true), pair2 = (a, b) => `<div class="bgrid">${sec(a)}${sec(b)}</div>`;
  return `<div class="board bdetail">
    <div class="bhead"><div><span class="bl">Week by Week · the details</span><h2>${weekLabel(ws)}</h2></div></div>
    ${sec(advCard)}${sec(woReport(ws, detIcon))}${sec(decisionsCard(ws, D, detIcon))}${sec(prepReport(ws, D, detIcon))}
    ${sec(moves)}
    ${pair2(bills, now)}
    ${pair2(buys, avg)}
    <p class="bfoot">Page 2 · every number comes from our Week by Week system</p>
  </div>`;
}
function reportFull(ws, D){   // the live view: the one-page board, then each part of the details as one line that opens
  return `${reportBoard(ws, false, D)}${reportDetails(ws, false, D)}`;
}
function vRory(){
  const cur = weekStartOf(today()), ws = S.reportWeek ? pd(S.reportWeek) : cur, isCur = iso(ws) === iso(cur);
  if (!flow().configured) return '<p class="mut">Nothing set up yet.</p>';
  const tabs = `<div class="actions">${seg('rory', 'tab', [['week', 'This week'], ['year', 'Our year']])}</div>`, pdf = y => `<div class="actions"><button class="btn" data-act="pdf"${y ? ` data-v="${y}"` : ''}${S.busy ? ' disabled' : ''}>${S.busy ? 'Making the PDF…' : 'Download PDF'}</button></div>`;
  if (S.f.rory.tab === 'year'){ const ys = taxYears(), y = ys.includes(Number(S.f.rory.y)) ? Number(S.f.rory.y) : ys[0];
    const P = yearPick('rory', ys);
    return `<div class="stack">${tabs}${P.tabs ? `<div class="actions">${P.tabs}</div>` : ''}${P.older}${yearBoard(yearShown(y).Y, false)}${pdf(y)}</div>`; }
  return `<div class="stack">${tabs}<div class="weeknav mid"><button class="btn small" data-act="wkPrev" aria-label="Previous week">←</button><b>${weekLabel(ws)}</b><button class="btn small" data-act="wkNext" aria-label="Next week"${isCur ? ' disabled' : ''}>→</button></div>${isCur ? roryAskCard() + roryWinsCard() : ''}${reportFull(ws, reportData(ws))}${pdf(0)}${ntfRoryCard()}</div>`;
}
/* ---------- PDF ---------- */
function loadScript(src){ return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); }); }
async function pdfBlob(pages){   // Rory's report (or the year) as an A4 PDF: each page on its own sheet
  if (!window.html2canvas) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
  if (!window.jspdf) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
  const stage = $('#pdfStage');
  stage.innerHTML = pages.map(h => `<div class="paper">${h}</div>`).join('');
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const pdf = new window.jspdf.jsPDF({unit: 'mm', format: 'a4'}), nodes = Array.from(stage.children);
  for (let i = 0; i < nodes.length; i++){
    const canvas = await window.html2canvas(nodes[i], {scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, windowWidth: 900});
    if (i) pdf.addPage();
    pdfSheet(pdf, canvas);
  }
  return pdf.output('blob');
}
function pdfSheet(pdf, canvas){   // one page of the report, scaled to fit an A4 sheet (210 × 297 mm) and centred
  const pw = 210, ph = 297, hh = Math.min(ph, canvas.height * pw / canvas.width), ww = hh === ph ? canvas.width * ph / canvas.height : pw;
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.86), 'JPEG', (pw - ww) / 2, 0, ww, hh);
}
async function makePdf(y){   // the week's report for Rory (pages 1 and 2), or a year's report (one page)
  const dl = await appUse('downloads');
  const ws = S.reportWeek ? pd(S.reportWeek) : weekStartOf(today()), D = y ? null : reportData(ws);
  S.busy = true; render();
  const lookWas = document.documentElement.dataset.look; document.documentElement.dataset.look = 'classic';   // Rory's PDF keeps its own look
  const done = () => { $('#pdfStage').innerHTML = ''; document.documentElement.dataset.look = lookWas; S.busy = false; render(); };
  let blob;
  try { blob = await pdfBlob(y ? [yearBoard(yearShown(y).Y, true)] : [reportBoard(ws, true, D), reportDetails(ws, true, D)]); done(); }
  catch (e) { console.warn(e); done(); toast('The PDF couldn’t be made. Try again.'); return; }
  try { await dl.save({filename: `Week by Week ${y || iso(ws)}.pdf`, data: blob}); toast('PDF saved'); }
  catch (e) { if (e && e.code !== 'declined') toast(e.code === 'rate_limited' ? 'A save is already waiting. Try again in a moment.' : 'The PDF couldn’t be saved here.'); }
}
