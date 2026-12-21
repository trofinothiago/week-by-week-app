/* ==== electricity: the tariff, the readings, the next bill before it comes ==== */
/* ---------- electricity: the smart tariff, the weekly readings from the Energia app, and the next bill before it comes ---------- */
const ENERGY0 = {
  billId: 'electricity', mode: 'pocket',
  tariff: {supplier: 'Energia', standing: 0.66, day: 0.3865, night: 0.2125, peak: 0.434, discount: 20, pso: 1.46, vat: 9, contractEnd: '2027-05-13'},
  bills: [], readings: []
};
const EN = () => { const e = S.energy || {}, nx = e.tariffNext && pd(e.tariffNext.from) && e.tariffNext.from <= iso(today()) ? e.tariffNext : null; return {...ENERGY0, ...e, tariff: {...ENERGY0.tariff, ...(e.tariff || {}), ...(nx || {})}, bills: e.bills || [], readings: e.readings || []}; };
const enUnits = b => num(b.day) + num(b.night) + num(b.peak);
const enPct = v => v == null || !isFinite(v) ? '—' : Math.round(v * 100) === 0 ? 'about the same' : `${v > 0 ? '+' : '−'}${Math.abs(Math.round(v * 100))}%`;
const enMonth = d => new Intl.DateTimeFormat('en-IE', {month: 'long'}).format(d);
function enMix(){   // how our use splits between day, night and peak, learned from the real bills
  const t = EN().bills.reduce((a, b) => ({day: a.day + num(b.day), night: a.night + num(b.night), peak: a.peak + num(b.peak)}), {day: 0, night: 0, peak: 0}), all = t.day + t.night + t.peak;
  return all > 0 ? {day: t.day / all, night: t.night / all, peak: t.peak / all} : {day: .6, night: .26, peak: .14};
}
function enCost(kwh, days, mix){   // what Energia charges: units at the smart rates less the discount, the standing charge, the PSO levy, then VAT
  const T = EN().tariff, m = mix || enMix();
  const units = kwh * (m.day * num(T.day) + m.night * num(T.night) + m.peak * num(T.peak));
  const sub = units * (1 - num(T.discount) / 100) + num(T.standing) * days + num(T.pso) * Math.max(1, Math.round(days / 30.4));
  return Math.round(sub * (1 + num(T.vat) / 100) * 100) / 100;
}
const enBillMix = b => { const u = enUnits(b) || 1; return {day: num(b.day) / u, night: num(b.night) / u, peak: num(b.peak) / u}; };
function enDaily(){   // kWh for every day the readings cover (the app gives "so far this month", from the 1st)
  const out = {}, byM = {};
  for (const r of EN().readings) if (pd(r.upTo) && num(r.kwh) >= 0) (byM[r.upTo.slice(0, 7)] ||= []).push(r);
  for (const [mk, list] of Object.entries(byM)){
    list.sort((a, b) => a.upTo.localeCompare(b.upTo));
    let prevD = addDays(new Date(+mk.slice(0, 4), +mk.slice(5, 7) - 1, 1), -1), prevK = 0;
    for (const r of list){ const d = pd(r.upTo), n = dayDiff(prevD, d), k = num(r.kwh); if (n > 0 && k >= prevK){ const rate = (k - prevK) / n; for (let i = 1; i <= n; i++) out[iso(addDays(prevD, i))] = rate; prevD = d; prevK = k; } }
  }
  return out;
}
function enForecast(){ return once('enForecast', () => {
  const E = EN(), t = today(), B = E.bills.filter(b => pd(b.from) && pd(b.to)).sort((a, b) => a.to.localeCompare(b.to)), last = B[B.length - 1] || null;
  const days = B.length ? Math.round(B.reduce((a, b) => a + num(b.days || dayDiff(pd(b.from), pd(b.to))), 0) / B.length) : 60;
  const lags = B.filter(b => pd(b.paid) || pd(b.takeOn)).map(b => dayDiff(pd(b.to), pd(b.paid || b.takeOn))).filter(x => x > 0 && x < 40);
  const payLag = lags.length ? Math.min(...lags) : 10;   // the earliest it has been taken after a period ends: the safe side
  let start = last ? pd(last.to) : addDays(t, -14), rolled = 0;
  while (dayDiff(addDays(start, days + payLag), t) > 3 && rolled < 6){ start = addDays(start, days); rolled++; }   // a bill that never got entered: the forecast moves on to the next period
  const end = addDays(start, days);
  const daily = enDaily(), keys = Object.keys(daily).sort(), lastCov = keys.length ? pd(keys[keys.length - 1]) : null;
  let used = 0, nCov = 0; for (const k of keys){ const d = pd(k); if (d > start && d <= end){ used += daily[k]; nCov++; } }
  const lastRate = last ? enUnits(last) / num(last.days || dayDiff(pd(last.from), pd(last.to))) : 6.5;
  const rk = keys.slice(-14), rate = rk.length >= 5 ? rk.reduce((a, k) => a + daily[k], 0) / rk.length : lastRate;
  const wk = keys.slice(-7), wkPrev = keys.slice(-14, -7), avg = l => l.reduce((a, k) => a + daily[k], 0) / l.length;
  const weekPct = wk.length === 7 && wkPrev.length === 7 && E.readings.length >= 2 ? avg(wk) / avg(wkPrev) - 1 : null;
  const remaining = Math.max(0, days - nCov), kwh = used + rate * remaining, low = used + rate * .9 * remaining, high = used + rate * 1.2 * remaining;   // winter use climbs: the top of the range allows 20% more
  const cost = enCost(kwh, days), costLow = enCost(low, days), costHigh = enCost(high, days);
  const lastCostDay = last ? num(last.total) / num(last.days || dayDiff(pd(last.from), pd(last.to))) : null;
  const payDate = addDays(end, payLag);
  const app = E.readings.filter(r => num(r.eur) > 0 && pd(r.upTo)).sort((a, b) => a.upTo.localeCompare(b.upTo)).pop() || null;
  const appCheck = app ? {r: app, ours: enCost(num(app.kwh), pd(app.upTo).getDate())} : null;
  return {E, B, last, days, start, end, rolled, used, nCov, rate, lastRate, remaining, kwh, low, high, cost, costLow, costHigh, payDate, payLag, weekPct, appCheck,
    pctKwh: lastRate ? rate / lastRate - 1 : null, pctCost: lastCostDay ? (cost / days) / lastCostDay - 1 : null, pctBill: last ? cost / num(last.total) - 1 : null,
    perWeek: cost / (days / 7), lastCov, target: Math.ceil(cost / 5) * 5,
    readings: E.readings.slice().sort((a, b) => (b.upTo || '').localeCompare(a.upTo || '')), staleDays: lastCov ? dayDiff(lastCov, t) : null};
}); }
function enMonths(F){   // the bill period month by month: what the app says so far, what's still to come, the month's own forecast
  F = F || enForecast(); const t = today(), daily = enDaily(), out = [];
  for (let m = enMonthStart(addDays(F.start, 1)); m <= F.end; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)){
    const mk = iso(m).slice(0, 7), me = enMonthEnd(m), rs = EN().readings.filter(r => r.upTo && r.upTo.slice(0, 7) === mk).sort((a, b) => a.upTo.localeCompare(b.upTo)), last = rs[rs.length - 1] || null;
    const soFar = last ? num(last.kwh) : 0, upTo = last ? pd(last.upTo) : null, final = !!(upTo && dayDiff(upTo, me) <= 0);
    const left = upTo ? Math.max(0, dayDiff(upTo, me)) : (me < t ? 0 : dayDiff(m < t ? addDays(t, -1) : addDays(m, -1), me));
    const monthKwh = soFar + F.rate * left;
    const a = addDays(F.start, 1) > m ? addDays(F.start, 1) : m, z = F.end < me ? F.end : me, inDays = dayDiff(a, z) + 1;
    let inUsed = 0, inCov = 0; for (let d = a; d <= z; d = addDays(d, 1)){ const v = daily[iso(d)]; if (v != null){ inUsed += v; inCov++; } }
    const inKwh = inUsed + F.rate * Math.max(0, inDays - inCov);
    out.push({m, mk, name: enMonth(m), soFar, upTo, final, eur: last && num(last.eur) > 0 ? num(last.eur) : null, monthKwh, monthCost: enCost(monthKwh, dim(m.getFullYear(), m.getMonth())), a, z, inDays, inUsed, inCov, inKwh, hasReading: !!last});
  }
  return out;
}
function enReadingRows(){   // each reading with what it added since the one before in the same month
  const all = EN().readings.filter(r => r.upTo).slice().sort((a, b) => a.upTo.localeCompare(b.upTo)), out = [];
  for (const r of all){ const prev = out.filter(x => x.r.upTo.slice(0, 7) === r.upTo.slice(0, 7)).pop(), from = prev ? pd(prev.r.upTo) : addDays(enMonthStart(pd(r.upTo)), -1), n = dayDiff(from, pd(r.upTo)), add = num(r.kwh) - (prev ? num(prev.r.kwh) : 0);
    out.push({r, add, n, perDay: n > 0 ? add / n : null, first: !prev, final: dayDiff(pd(r.upTo), enMonthEnd(pd(r.upTo))) === 0}); }
  return out.reverse();
}
function enSuspect(){   // readings that look like last month's total saved as this month's
  const out = [];
  for (const x of enReadingRows()) if (x.first){ const d = pd(x.r.upTo), rate = num(x.r.kwh) / d.getDate(), usual = enUsualRate(x.r.upTo.slice(0, 7)); if (rate > Math.max(25, usual * 3)) out.push({r: x.r, rate, usual}); }
  return out;
}
const enBill = () => S.bills.find(b => b.id === EN().billId && b.active !== false) || null;
const enOn = () => !!enBill() || EN().bills.length > 0 || EN().readings.length > 0;
function enTarget(bx){   // what the electricity bill in the system should say: the real bill while it waits to be paid, otherwise the forecast
  const F = enForecast(), b = bx || enBill(), L = F.last;
  if (L && b && !pd(L.paid)){
    const from = iso(addDays(pd(L.billDate || L.to), -3));
    if (!billHist(b).some(h => h.date >= from)) return {real: true, amount: num(L.total), on: pd(L.takeOn) || addDays(pd(L.billDate || L.to), 10), L};
  }
  return {real: false, amount: F.target, on: F.payDate};
}
async function enWrite(patch, log){
  if (!needDb()) return false;
  const out = {...ENERGY0, ...(S.energy || {}), ...patch, updatedAt: new Date().toISOString()}; delete out.id;
  try { await S.db.doc('config/energy').set(out); S.energy = out; if (log) await logChange('bill', log, {tell: ''}); await enSync(); return true; } catch (e) { writeErr(e); return false; }
}
async function enSync(){   // the forecast becomes the electricity bill's amount and date: the Bills Pocket (or the Vault), the forecasts, the budget and the report follow
  const b = enBill(); if (!b || !S.db || !S.canWrite) return;
  const T = enTarget(b), anchor = iso(T.on), vault = EN().mode === 'vault', patch = {};
  if (Math.abs(num(b.amount) - T.amount) >= .005) patch.amount = T.amount;
  if (b.anchor !== anchor) patch.anchor = anchor;
  if (b.freq !== 'bimonthly') patch.freq = 'bimonthly';
  if (!!b.vault !== vault) patch.vault = vault;
  if (!b.variable) patch.variable = true;
  if (!Object.keys(patch).length) return;
  patch.updatedAt = new Date().toISOString();
  try {
    await S.db.doc('bills/' + b.id).update(patch);
    if (patch.amount != null || patch.anchor) await logChange('bill', `${b.name}: ${T.real ? `the real bill, ${money(T.amount)}` : `next bill estimated at ${money(T.amount)} (forecast ${money(enForecast().cost)}, ${Math.round(enForecast().kwh)} kWh)`}, taken around ${dlong(T.on)}${patch.amount != null ? ` (was ${money(b.amount)})` : ''}. Updated on its own from the electricity readings.`, {tell: ''});
    if (patch.vault != null) await logChange('bill', `${b.name}: the money for it now waits in ${vault ? 'the Vault “Bills Ahead” (its weekly amount joins the Vault transfer)' : 'the Bills Pocket (its reserve covers it, no transfer changes)'}`, {tell: ''});
  } catch (e) { writeErr(e); }
}
async function enLink(){   // create the electricity bill if it isn't in the system
  if (!needDb() || enBill()) return;
  const T = enTarget({history: []});
  try {
    await S.db.doc('bills/' + EN().billId).set({name: 'Electricity (Energia)', amount: T.amount, freq: 'bimonthly', anchor: iso(T.on), account: 'bills', kind: 'debit', cat: 'Utilities', catBy: 'chosen', vault: EN().mode === 'vault', variable: true, active: true, manual: false, note: 'Smart tariff. The amount and date come from the weekly kWh readings (Money → Electricity).', history: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()});
    await logChange('bill', `Added Electricity (Energia), every 2 months from the Bills Pocket: ${money(T.amount)} around ${dlong(T.on)}, from the readings`, {tell: ''});
    toast('Electricity bill added'); render();
  } catch (e) { writeErr(e); }
}
async function enReadSave(upTo, kwh, eur, quiet){
  const d = pd(upTo); if (!d) return false;
  const r = {upTo: iso(d), kwh: Math.round(num(kwh) * 100) / 100, at: new Date().toISOString()}; if (num(eur) > 0) r.eur = Math.round(num(eur) * 100) / 100;
  const before = enForecast().cost, list = EN().readings.filter(x => x.upTo !== r.upTo).concat([r]).sort((a, b) => a.upTo.localeCompare(b.upTo)).slice(-150);
  const prev = EN().readings.filter(x => x.upTo && x.upTo.slice(0, 7) === r.upTo.slice(0, 7) && x.upTo < r.upTo).sort((a, b) => a.upTo.localeCompare(b.upTo)).pop();
  const delta = prev ? `+${(r.kwh - num(prev.kwh)).toFixed(2)} kWh since ${dshort(pd(prev.upTo))}` : `+${r.kwh} kWh since 1 ${enMonth(d)}`;
  const ok = await enWrite({readings: list});
  if (ok){ const F = enForecast(); await logChange('bill', `Electricity reading: ${r.kwh} kWh so far in ${enMonth(d)}, up to ${dshort(d)} (${delta})${r.eur ? `, ${money(r.eur)} in the Energia app` : ''}. Use now ${F.rate.toFixed(2)} kWh a day (${enPct(F.pctKwh)} on the last bill). Next bill about ${money(F.cost)}${Math.abs(F.cost - before) >= .5 ? ` (was ${money(before)})` : ''}.`, {tell: ''}); }
  return ok;
}
const enMonthStart = d => new Date(d.getFullYear(), d.getMonth(), 1);
const enMonthEnd = d => new Date(d.getFullYear(), d.getMonth() + 1, 0);
function enUsualRate(skipMonth){   // our normal kWh a day: the readings of other months, else the last bill
  const daily = enDaily(), ks = Object.keys(daily).filter(k => k.slice(0, 7) !== skipMonth).sort().slice(-21);
  if (ks.length >= 5) return ks.reduce((a, k) => a + daily[k], 0) / ks.length;
  const L = EN().bills.filter(b => pd(b.from) && pd(b.to)).sort((a, b) => a.to.localeCompare(b.to)).pop();
  return L ? enUnits(L) / num(L.days || dayDiff(pd(L.from), pd(L.to))) : 8;
}
function enUpTo(which, upTo){   // the day a reading covers up to: "last month" in the app is that month's final total
  if (which === 'last'){ const lm = enMonthEnd(addDays(enMonthStart(today()), -1)); const d = pd(upTo); return iso(d && d <= lm && d >= enMonthStart(lm) ? d : lm); }
  return upTo;
}
function enReadCheck(upTo, kwh){   // the app counts from the 1st of the month: a later day can't show less
  const d = pd(upTo); if (!d) return 'Pick the last day the app’s “so far” covers.';
  if (d > today()) return 'That day hasn’t happened yet.';
  if (!(num(kwh) > 0)) return 'Enter the kWh the app shows so far this month.';
  { const n = d.getDate(), rate = num(kwh) / n, usual = enUsualRate(iso(d).slice(0, 7)), mk = iso(d).slice(0, 7), prevM = addDays(enMonthStart(d), -1);
    if (rate > Math.max(25, usual * 3)) return `${num(kwh)} kWh in ${n} day${n > 1 ? 's' : ''} of ${enMonth(d)} would be ${rate.toFixed(0)} kWh a day, about ${Math.round(rate / usual)} times our usual ${usual.toFixed(1)}. In the first days of a month the Energia app still shows last month: if it says “Your consumption in ${enMonth(prevM)}”, choose ${enMonth(prevM)} as the month.`; }
  const same = EN().readings.filter(r => r.upTo && r.upTo.slice(0, 7) === iso(d).slice(0, 7) && r.upTo !== iso(d));
  const before = same.filter(r => r.upTo < iso(d)).pop(), after = same.filter(r => r.upTo > iso(d))[0];
  if (before && num(kwh) < num(before.kwh)) return `That’s less than the ${dshort(pd(before.upTo))} reading (${before.kwh} kWh). The app counts from the 1st of the month, so it only goes up.`;
  if (before && Math.abs(num(kwh) - num(before.kwh)) < 0.005) return `That’s the same as the ${dshort(pd(before.upTo))} reading (${before.kwh} kWh): the Energia app hasn’t added ${dshort(d)} yet (it can be a day or two behind). Leave the kWh box empty for now and try again tomorrow.`;
  if (after && num(kwh) > num(after.kwh)) return `That’s more than the ${dshort(pd(after.upTo))} reading (${after.kwh} kWh).`;
  return '';
}
function enWeeksSVG(daily, C){   // kWh per full week, the last 10 weeks the readings cover
  const wk = {}, n = {}; for (const [k, v] of Object.entries(daily)){ const w = iso(weekStartOf(pd(k))); wk[w] = (wk[w] || 0) + v; n[w] = (n[w] || 0) + 1; }
  const list = Object.entries(wk).filter(([w]) => n[w] === 7).sort().slice(-10); if (list.length < 2 || EN().readings.length < 3) return '';   // one reading spread over a month would draw flat weeks that say nothing
  const W = chartW(640), H = 170, L = 40, R = 8, T = 14, Bm = 24, slot = (W - L - R) / list.length, bw = Math.min(26, slot * .6), max = Math.max(...list.map(x => x[1])) * 1.15 || 1, y = v => T + (H - T - Bm) * (1 - v / max);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Electricity used each week">${yGrid([0, max / 2], y, L, W, R, {C, fmt: Math.round})}
    ${list.map(([w, v], i) => { const cx = L + slot * i + slot / 2; return `<g><title>Week of ${esc(dshort(pd(w)))}: ${v.toFixed(1)} kWh</title><rect x="${(cx - bw / 2).toFixed(1)}" y="${y(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, y(0) - y(v)).toFixed(1)}" rx="3" fill="${C.s2}"/>${monoText(cx.toFixed(1), H - 7, narrowScreen() && list.length > 5 && (list.length - 1 - i) % 2 ? '' : esc(dshort(pd(w))), C.muted, {anchor: 'middle', fs: 11.5})}</g>`; }).join('')}</svg>`;
}
function vEnergy(){
  const F = enForecast();
  return `<div class="stack">${enNextPanel(F)}${enSwitchBox()}${enMonthsPanel(F)}${enReadForm()}${enUsePanel(F)}${enReadsPanel(F)}${enBillForm()}${enTariffPanel(F)}</div>`;
}
function enNextPanel(F){   // Money → Electricity: the next bill, and whether its money will be there
  const T = F.E.tariff, b = enBill(), TG = enTarget();
  const cls = v => v == null ? 'mut' : v > .02 ? 'neg' : v < -.02 ? 'pos' : 'mut';
  const A = b ? dueAdvice() : null, row = A && A.base ? A.base.rows.find(r => r.id === b.id && Math.abs(dayDiff(r.d, TG.on)) <= 3) : null, vs = b && b.vault ? vaultStatus(b) : null;
  const PT = row && !row.ok ? pocketTop() : null, topped = !!PT && row.after + PT.amt >= -.005;   // a dip the one-off top-up already fills (Today asks for it) isn't a shortfall
  const pending = TG.real ? `<div class="verdict warn"><h3>The bill is in: ${money(TG.amount)}, taken around ${dlong(TG.on)}</h3><p>${dshort(pd(TG.L.from))} – ${dshort(pd(TG.L.to))}, ${Math.round(enUnits(TG.L))} kWh. It shows in Pay on its day; confirming it there starts the forecast for the next one.</p></div>` : '';
  const ready = !b ? `<div class="verdict idle"><h3>Not linked to a bill yet</h3><p>Add the electricity bill and the forecast keeps its amount and date right, so the Bills Pocket, the budget and Rory’s report always know what’s coming.</p>${S.canWrite ? '<div class="actions"><button class="btn strong" data-act="enLink">Add the electricity bill</button></div>' : ''}</div>`
    : `<div class="verdict ${row && !row.ok && !topped ? 'bad' : 'ok'}"><h3>${b.vault ? `Vault: ${money(vs.est)} saved of ${money(b.amount)}, ${money(vs.weekly)} a week gets it there` : row ? (row.ok ? `✓ The Bills Pocket will have the money on ${dshort(row.d)}` : topped ? `✓ The Bills Pocket will have the money on ${dshort(row.d)}, with the ${money(PT.amt)} top-up by ${dshort(PT.by)}` : `✕ The Bills Pocket would be ${money(-row.after)} short on ${dshort(row.d)}`) : `Paid from the Bills Pocket around ${dshort(TG.on)}`}</h3>
      <p>The bill “${esc(b.name)}” is set to <b>${money(b.amount)}</b> on ${dshort(pd(b.anchor) || TG.on)} and updates itself after every reading. ${b.vault ? 'The weekly Vault transfer follows it.' : `About ${money(F.perWeek)} of each week’s Bills Pocket transfer is for it; its reserve covers it, so no transfer changes.`}</p></div>`;
  return `<section class="panel"><header><h2>Next electricity bill</h2><span class="mut fs85">${esc(T.supplier || 'Energia')} · smart tariff · every 2 months</span></header>
    ${pending}
    <div class="gtiles">
      <div class="gt"><span class="label">${TG.real ? 'The one after' : 'Next bill'}</span><b>${money(F.cost)}</b><small>between ${money(F.costLow)} and ${money(F.costHigh)} · around ${dshort(F.payDate)}</small></div>
      <div class="gt"><span class="label">On the last bill</span><b class="${cls(F.pctBill)}">${enPct(F.pctBill)}</b><small>${F.last ? `last was ${money(F.last.total)}` : 'no bill yet'}</small></div>
      <div class="gt"><span class="label">Use per day</span><b>${F.rate.toFixed(1)} kWh</b><small class="${cls(F.pctKwh)}">${enPct(F.pctKwh)} on the last bill${F.weekPct != null ? ` · ${enPct(F.weekPct)} on the week before` : ''}</small></div>
      <div class="gt"><span class="label">Put aside</span><b>${money(F.perWeek)}</b><small>a week, so the bill is no surprise</small></div></div>
    <div class="kv mt12"><span>This period<small>${F.days} days</small></span><span>${dshort(F.start)} – ${dshort(F.end)}</span>
      <span>Used so far<small>${F.nCov} of ${F.days} days</small></span><span>${F.used.toFixed(1)} kWh</span>
      <span>Still to come<small>estimate</small></span><span>${Math.round(F.kwh - F.used)} kWh</span>
      <span>Cost per day</span><span>${money(F.cost / F.days)} (${enPct(F.pctCost)})</span>
      ${F.last ? `<span>Last bill</span><span>${money(F.last.total)} · ${Math.round(enUnits(F.last))} kWh</span>` : ''}</div>
    ${F.staleDays != null && F.staleDays > 8 ? `<p class="banner mt12">The last reading is ${F.staleDays} days old. Add this week’s from the Energia app for a sharper forecast.</p>` : !F.readings.length ? '<p class="banner mt12">No readings yet: the forecast uses the last bill’s use per day. Add this week’s from the Energia app.</p>' : ''}
    <div class="mt12">${ready}</div></section>`;
}
function enMonthsPanel(F){   // the bill period, month by month, as the Energia app shows it: the bill first, then one tidy row per month (its numbers one tap away)
  const t = today(), MS = enMonths(F), pct = F.kwh > 0 ? Math.max(1, Math.min(100, F.used / F.kwh * 100)) : 0;
  const rowOf = x => { const a = x.m < F.start ? F.start : x.a, rng = x.z.getDate() !== a.getDate() ? `${a.getDate()}–${dshort(x.z)}` : dshort(x.z), soon = x.m > enMonthStart(t) && !x.hasReading;
    const sub = x.final ? `${rng} · final` : x.hasReading ? `${x.soFar.toFixed(1)} kWh to ${dshort(x.upTo)}` : `${rng} · ${soon ? 'to come' : 'no reading'}`;
    const whole = x.final ? `${x.soFar.toFixed(1)} kWh, final` : `about ${Math.round(x.monthKwh)} kWh`;
    return taxRow(x.final ? 'ok' : x.hasReading ? 'bill' : 'idle', esc(x.name), sub, `${x.final ? '' : '≈ '}${Math.round(x.inKwh)} kWh`,
      `<div class="kv"><span>Days in this bill</span><span>${rng}</span><span>In this bill</span><span>${Math.round(x.inKwh)} kWh</span><span>Whole month</span><span>${whole}</span><span>At our tariff</span><span>about ${money(x.monthCost)}</span>${x.eur ? `<span>In the Energia app</span><span>${money(x.eur)}</span>` : ''}</div>`); };
  return `<section class="panel"><header><h2>The bill, month by month</h2><span class="mut fs85">${dshort(F.start)} – ${dshort(F.end)}</span></header>
    <div class="bighead"><b>${money(F.cost)}</b><span class="mut">around ${dshort(F.payDate)} · ${money(F.costLow)} – ${money(F.costHigh)}</span></div>
    <span class="bbar tall"><i class="bgs1" style="width:${pct.toFixed(1)}%"></i></span>
    <div class="ckey ends"><span>${F.used.toFixed(1)} kWh so far</span><span>about ${Math.round(F.kwh)} kWh</span></div>
    <div class="ios-list">${MS.map(rowOf).join('')}</div>
    <p class="mut fs85">An estimate from the readings. The Energia app shows one month at a time; the bill covers about two. Tap a month for its numbers.</p>
    ${enSuspect().length ? `<p class="banner">${enSuspect().map(x => `The ${dshort(pd(x.r.upTo))} reading (${num(x.r.kwh)} kWh) is ${x.rate.toFixed(0)} kWh a day: it looks like last month’s total saved as ${enMonth(pd(x.r.upTo))}. Delete it and save it again with the right month.`).join(' ')}</p>` : ''}
  </section>`;
}
function enReadForm(){   // this week's reading from the Energia app (Thiago only)
  const t = today();
  return S.canWrite ? `<section class="panel"><header><h2>This week’s reading</h2><span class="mut fs85">Once a week · Energia app → Usage → “So far”</span></header>
    ${(() => { const lm = addDays(enMonthStart(t), -1); return `<div class="fld"><span class="label">Which month does the app show? <small>The title: “Your consumption in …”</small></span>${seg('en', 'month', [['this', enMonth(t)], ['last', enMonth(lm)]])}</div>`; })()}
    <div class="form">${(S.f.en || {}).month === 'last' ? '' : field('en', 'upTo', 'So far up to', {type: 'date', hint: 'The last day in “So far” (1–4 Nov → 4 Nov)'})}${field('en', 'kwh', `kWh so far in ${enMonth((S.f.en || {}).month === 'last' ? addDays(enMonthStart(t), -1) : t)}`, {money: true, ph: '29.01'})}${field('en', 'eur', '€ so far (optional)', {money: true, ph: '12.86'})}</div>
    ${formEnd(S.errAt === 'en', 'enRead', 'Save the reading')}
    <p class="mut fs85">The app shows one month at a time and counts from the 1st, so each new number replaces the last one for that month: the system only counts what was added since (shown under Readings). In the first days of a month the app may still show last month: choose that month above, and it counts as the month’s final total. The Sunday money check has the same box.</p></section>` : '';
}
function enUsePanel(F){   // how we use it: week by week, each bill, peak and night
  const T = F.E.tariff, t = today(), chart = enWeeksSVG(enDaily(), RC_LIVE), mix = enMix();
  return `<section class="panel"><header><h2>How we use it</h2></header>
    ${chart ? `<div class="chartwrap">${chart}</div><p class="mut fs85">kWh in each full week, from the readings.</p>` : '<p class="mut">After three weekly readings, a chart shows the use week by week.</p>'}
    <div class="tablewrap"><table><thead><tr><th>Period</th><th class="r">kWh</th><th class="r">kWh a day</th><th class="r">At peak</th><th class="r">Bill</th><th class="r">Cost a day</th>${S.canWrite ? '<th></th>' : ''}</tr></thead><tbody>
      ${F.B.slice().reverse().map(x => { const dd = num(x.days || dayDiff(pd(x.from), pd(x.to))); return `<tr><td class="num">${dshort(pd(x.from))} – ${dshort(pd(x.to))}</td><td class="r num">${Math.round(enUnits(x))}</td><td class="r num">${(enUnits(x) / dd).toFixed(2)}</td><td class="r num">${Math.round(num(x.peak) / (enUnits(x) || 1) * 100)}%</td><td class="r num">${money(x.total)}</td><td class="r num">${money(num(x.total) / dd)}</td>${S.canWrite ? `<td><button class="btn small danger" data-act="enBillDel" data-d="${esc(x.to)}">Delete</button></td>` : ''}</tr>`; }).join('')}
      <tr><td class="num"><b>Now (forecast)</b></td><td class="r num">${Math.round(F.kwh)}</td><td class="r num">${F.rate.toFixed(2)}</td><td class="r num">${Math.round(mix.peak * 100)}%</td><td class="r num"><b>${money(F.cost)}</b></td><td class="r num">${money(F.cost / F.days)}</td>${S.canWrite ? '<td></td>' : ''}</tr></tbody></table></div>
    <ul class="plain">
      <li>Peak (5–7pm) costs ${money(T.peak)} a unit, night (11pm–8am) ${money(T.night)}: ${Math.round((1 - num(T.night) / num(T.peak)) * 100)}% less. ${Math.round(mix.peak * 100)}% of our use is at peak. The washing machine, dishwasher and dryer on a timer after 11pm save about ${money((num(T.peak) - num(T.night)) * (1 - num(T.discount) / 100) * (1 + num(T.vat) / 100))} on every kWh moved out of peak.</li>
      <li>Winter use is higher: the top of the range allows 20% more for the rest of the period.</li>
      ${F.appCheck ? `<li>Check against the app: ${num(F.appCheck.r.kwh)} kWh up to ${dshort(pd(F.appCheck.r.upTo))} cost ${money(F.appCheck.r.eur)} in the app; our tariff gives ${money(F.appCheck.ours)}.</li>` : ''}
      ${pd(T.contractEnd) && dayDiff(t, pd(T.contractEnd)) <= 60 ? `<li><b>The contract ends on ${dlong(pd(T.contractEnd))}.</b> Compare prices (bonkers.ie, switcher.ie) before it rolls on to a standard rate.</li>` : `<li>The contract runs to ${pd(T.contractEnd) ? dlong(pd(T.contractEnd)) : '—'}; the To do list reminds us to compare prices 6 weeks before.</li>`}</ul></section>`;
}
function enReadsPanel(F){   // every reading, with what it added
  return F.readings.length ? `<section class="panel"><header><h2>Readings</h2><span class="mut fs85">Each new number replaces the last one for its month; only what it adds counts</span></header>${entryWeeks('reads', enReadingRows().map(x => ({id: x.r.upTo, d: pd(x.r.upTo), draw: () => ({amt: `+${x.add.toFixed(1)} kWh`,
    what: `${num(x.r.kwh)} kWh${x.final ? ' (final)' : ''}`,
    body: `<p class="mut fs90">${num(x.r.kwh)} kWh so far in ${esc(enMonth(pd(x.r.upTo)))}: ${x.first ? `+${x.add.toFixed(1)} kWh since 1 ${esc(enMonth(pd(x.r.upTo)).slice(0, 3))}` : `+${x.add.toFixed(1)} kWh since the last reading`}${x.perDay != null ? ` · ${x.n} day${x.n > 1 ? 's' : ''}, ${x.perDay.toFixed(1)} a day` : ''}${x.r.eur ? ` · ${money(x.r.eur)} in the app` : ''}</p>${S.canWrite ? `<button class="btn small danger" data-act="enDelRead" data-d="${esc(x.r.upTo)}">Delete</button>` : ''}`})})))}</section>` : '';
}
function enBillForm(){   // when the real bill arrives (Thiago only)
  return S.canWrite ? `<section class="panel"><header><h2>When the bill arrives</h2></header><p class="mut fs90">Copy it from page 2 of the bill (“Your usage details”). The real bill sets the amount and date in Pay, teaches the system our day, night and peak split, and starts the next period.</p>
    <div class="form">${field('enb', 'from', 'Period from', {type: 'date'})}${field('enb', 'to', 'Period to', {type: 'date'})}${field('enb', 'day', 'Day units (kWh)', {money: true, ph: '254.502'})}${field('enb', 'night', 'Night units (kWh)', {money: true, ph: '106.146'})}${field('enb', 'peak', 'Peak units (kWh)', {money: true, ph: '50.506'})}${field('enb', 'total', 'Total of the bill (€)', {money: true, ph: '168.75'})}${field('enb', 'billDate', 'Date of the bill', {type: 'date'})}${field('enb', 'takeOn', 'Taken on', {type: 'date', hint: 'The direct debit date on the bill'})}</div>
    ${formEnd(S.errAt === 'enb', 'enBill', 'Save the bill')}</section>` : '';
}
function enTariffPanel(F){   // our tariff, where its money waits, and a check against the last bill
  const E = F.E, T = E.tariff, tf = S.f.ent || T, mode = (S.f.enm || {}).mode || E.mode;
  const lastChk = F.last ? enCost(enUnits(F.last), num(F.last.days || dayDiff(pd(F.last.from), pd(F.last.to))), enBillMix(F.last)) : null;
  return `<section class="panel"><header><h2>Our tariff</h2><span class="mut fs85">From the bill, until Energia changes its prices</span></header>
    <div class="form">${[['standing', 'Standing charge (€ a day)'], ['day', 'Day (€ a unit)'], ['night', 'Night (€ a unit)'], ['peak', 'Peak (€ a unit)'], ['discount', 'Discount on units (%)'], ['pso', 'PSO levy (€ a month)'], ['vat', 'VAT (%)']].map(([k, l]) => `<div class="fld"><label for="f_ent_${k}">${l}</label><input id="f_ent_${k}" data-f="ent.${k}" inputmode="decimal" value="${esc(String(tf[k] ?? ''))}"${S.canWrite ? '' : ' disabled'}></div>`).join('')}<div class="fld"><label for="f_ent_contractEnd">Contract ends</label><input id="f_ent_contractEnd" type="date" data-f="ent.contractEnd" value="${esc(tf.contractEnd || '')}"${S.canWrite ? '' : ' disabled'}></div></div>
    ${S.canWrite ? `<div class="fld mt10"><span class="label">Where its money waits</span><div class="seg" role="group">${[['pocket', 'In the Bills Pocket'], ['vault', 'In the Vault']].map(([v, l]) => `<button type="button" data-act="seg" data-form="enm" data-key="mode" data-val="${v}" aria-pressed="${mode === v}">${l}</button>`).join('')}</div><small class="mut">${mode === 'vault' ? 'The Vault transfer from the Joint account goes up by its weekly share.' : 'The Bills Pocket’s reserve covers it: no transfer changes.'}</small></div><div class="actions"><button class="btn strong" data-act="enTariff">Save</button></div>` : ''}
    ${lastChk != null ? `<p class="mut fs85">Check: the last bill worked out with these prices comes to ${money(lastChk)}; the real bill was ${money(F.last.total)}${Math.abs(lastChk - num(F.last.total)) >= 1 ? '. If they don’t match, a price has changed' : ' ✓'}.</p>` : ''}</section>`;
}
/* the rest of the system: To do, Rory's report, the advisor */
function energyTodos(){
  if (!enOn()) return [];
  const F = enForecast(), T = F.E.tariff, t = today(), out = [], TG = enTarget();
  if (!F.readings.length || F.staleDays > 8) out.push({st: 'idle', txt: `Electricity: add this week’s kWh from the Energia app${F.staleDays ? ` (the last reading is ${F.staleDays} days old)` : ''}. Next bill about ${money(F.cost)}.`});
  if (F.rolled && !TG.real) out.push({st: 'warn', txt: `The electricity bill for ${dshort(addDays(F.start, -F.days))} – ${dshort(F.start)} should be in by now. Add its units and total, so the forecast learns from it.`});
  const ce = pd(T.contractEnd); if (ce && dayDiff(t, ce) <= 45 && dayDiff(t, ce) >= -30) out.push({st: 'warn', txt: `The Energia contract ends ${dlong(ce)}. Compare prices now (bonkers.ie, switcher.ie), before it rolls on to a standard rate.`});
  if (!enBill()) out.push({st: 'warn', txt: 'Electricity isn’t in the bills yet: add it so the Bills Pocket and the budget count it.'});
  return out;
}
function energyHeads(){
  if (!enOn()) return [];
  const F = enForecast(), out = [];
  if (F.pctBill != null && Math.abs(F.pctBill) >= .1) out.push({st: F.pctBill > 0 ? 'warn' : 'ok', i: F.pctBill > 0 ? '!' : '↓', t: `Electricity heading for ${m0(F.cost)}: ${enPct(F.pctBill)} on the last bill`});
  return out;
}
function energyLine(icon){
  if (!enOn()) return '';
  const F = enForecast(), TG = enTarget();
  const cur = enMonths(F).find(x => x.mk === iso(today()).slice(0, 7) && x.hasReading);
  return `<p class="bsmall">${icon(F.pctBill > .1 ? 'warn' : 'ok')}<span class="grow">${TG.real ? `Electricity bill in: ${m0(TG.amount)}, taken ${dshort(TG.on)}. ` : ''}Electricity: next bill (${dshort(F.start)} – ${dshort(F.end)}) about ${m0(F.cost)} (${enPct(F.pctBill)} on the last) around ${dshort(F.payDate)}${cur ? `; ${cur.name} ${Math.round(cur.soFar)} kWh so far, heading for ${Math.round(cur.monthKwh)}` : ''}; ${money(F.perWeek)} a week covers it</span></p>`;
}
function energyPattern(){
  if (!enOn() || !EN().readings.length) return null;
  const F = enForecast();
  if (F.pctKwh == null) return null;
  return {st: F.pctKwh > .1 ? 'warn' : F.pctKwh < -.05 ? 'ok' : 'idle', t: `Electricity: ${F.rate.toFixed(1)} kWh a day, ${enPct(F.pctKwh)} on the last bill; the next one is heading for ${money(F.cost)} (${enPct(F.pctBill)}).${enMix().peak > .13 ? ` ${Math.round(enMix().peak * 100)}% of it is at peak (5–7pm): machines on a timer after 11pm cost ${Math.round((1 - num(F.E.tariff.night) / num(F.E.tariff.peak)) * 100)}% less.` : ''}`};
}
async function enReadAct(){
  const f = S.f.en || {}; S.errAt = 'en';
  const up = enUpTo(f.month, f.upTo || iso(addDays(today(), -1)));
  if (f.month !== 'last' && pd(up) && pd(up) < enMonthStart(today())) return (S.err = `That day is in ${enMonth(pd(up))}: choose ${enMonth(pd(up))} as the month the app shows.`, render());
  const e = enReadCheck(up, f.kwh); if (e) return (S.err = e, render());
  S.err = '';
  if (await enReadSave(up, f.kwh, f.eur)){ S.f.en = {upTo: iso(addDays(today(), -1)), kwh: '', eur: '', month: 'this'}; toast('Reading saved'); render(); }
}
async function enBillAct(){
  const f = S.f.enb || {}; S.errAt = 'enb';
  const a = pd(f.from), z = pd(f.to);
  if (!a || !z || z <= a) return (S.err = 'Enter the period: from and to, as on the bill.', render());
  if (!(num(f.day) + num(f.night) + num(f.peak) > 0)) return (S.err = 'Enter the day, night and peak units from page 2 of the bill.', render());
  if (!(num(f.total) > 0)) return (S.err = 'Enter the total of the bill.', render());
  if (!pd(f.takeOn)) return (S.err = 'Enter the date the bill will be taken (the direct debit date).', render());
  S.err = '';
  const r3 = v => Math.round(num(v) * 1000) / 1000, F0 = enForecast();
  const bill = {from: iso(a), to: iso(z), days: dayDiff(a, z), day: r3(f.day), night: r3(f.night), peak: r3(f.peak), total: Math.round(num(f.total) * 100) / 100, billDate: pd(f.billDate) ? iso(pd(f.billDate)) : iso(z), takeOn: iso(pd(f.takeOn)), at: new Date().toISOString()};
  const list = EN().bills.filter(x => x.to !== bill.to).concat([bill]).sort((x, y) => x.to.localeCompare(y.to));
  const was = Math.abs(dayDiff(F0.end, z)) <= 10 ? F0.cost : null;
  if (await enWrite({bills: list}, `Electricity bill in: ${money(bill.total)} for ${Math.round(enUnits(bill))} kWh (${dshort(a)} – ${dshort(z)}, ${bill.days} days), taken ${dshort(pd(bill.takeOn))}.${was ? ` The forecast was ${money(was)} (${enPct(bill.total / was - 1)}).` : ''} The next period starts ${dshort(z)}.`)){ S.f.enb = {}; toast('Bill saved'); render(); }
}
async function enTariffAct(){
  const f = S.f.ent || {}, T = EN().tariff, out = {...T}, changed = [];
  for (const k of ['standing', 'day', 'night', 'peak', 'discount', 'pso', 'vat']) if (has(f[k]) && num(f[k]) !== num(T[k])){ if (!(num(f[k]) >= 0)) return (S.err = 'Prices can’t be negative.', render()); out[k] = num(f[k]); changed.push(`${k} ${T[k]} → ${out[k]}`); }
  if (f.contractEnd && f.contractEnd !== T.contractEnd){ out.contractEnd = f.contractEnd; changed.push(`contract ends ${f.contractEnd}`); }
  const mode = (S.f.enm || {}).mode || EN().mode, patch = {tariff: out};
  if (mode !== EN().mode) patch.mode = mode;
  if (!changed.length && !patch.mode) return toast('Nothing changed');
  if (await enWrite(patch, changed.length ? `Electricity tariff updated: ${changed.join(', ')}` : null)){ S.f.ent = null; S.f.enm = null; toast('Saved'); render(); }
}
async function enDelRead(d){
  if (S.confirmEn !== 'r' + d){ S.confirmEn = 'r' + d; toast('Click Delete again to remove that reading.'); return; } S.confirmEn = null;
  if (await enWrite({readings: EN().readings.filter(r => r.upTo !== d)}, `Electricity: removed the reading up to ${dshort(pd(d))}`)){ toast('Removed'); render(); }
}
async function enBillDel(d){
  if (S.confirmEn !== 'b' + d){ S.confirmEn = 'b' + d; toast('Click Delete again to remove that bill.'); return; } S.confirmEn = null;
  if (await enWrite({bills: EN().bills.filter(r => r.to !== d)}, `Electricity: removed the bill that ended ${dshort(pd(d))}`)){ toast('Removed'); render(); }
}
/* electricity: our real use, priced with any tariff */
function enUse(){   // kWh a day from the real bills and the readings since the last one, and how it splits
  const E = EN(), F = enForecast(); let units = 0, days = 0;
  for (const b of E.bills){ const d = num(b.days || (pd(b.from) && pd(b.to) ? dayDiff(pd(b.from), pd(b.to)) : 0)); if (d > 0 && enUnits(b) > 0){ units += enUnits(b); days += d; } }
  if (F && F.nCov > 0){ units += F.used; days += F.nCov; }
  const perDay = days > 0 ? units / days : 6.5;
  return {perDay, year: perDay * 365, mix: enMix(), days};
}
function enCostT(kwh, days, mix, T, discOn = true){   // like enCost, for any supplier's rates (before VAT; the PSO levy and VAT are the same for everyone)
  const m = mix || enMix(), E = EN().tariff;
  const units = kwh * (m.day * num(T.day) + m.night * num(T.night) + m.peak * num(T.peak));
  const sub = units * (1 - (discOn ? num(T.discount) : 0) / 100) + num(T.standing) * days + num(E.pso) * Math.max(1, Math.round(days / 30.4));
  return Math.round(sub * (1 + num(E.vat) / 100) * 100) / 100;
}
function enSwitchBox(){   // Money → Electricity: a supplier switch agreed in Compare, waiting for its date
  const nx = (S.energy || {}).tariffNext; if (!nx || !pd(nx.from) || nx.from <= iso(today())) return '';
  return `<section class="panel"><div class="verdict idle"><h3>Switching to ${esc(nx.supplier || 'a new supplier')} on ${dlong(pd(nx.from))}</h3><p>Agreed in Plan → Compare. From that day the forecast uses its rates (standing ${money(nx.standing)} a day, day ${num(nx.day)}, night ${num(nx.night)}, peak ${num(nx.peak)} €/kWh, ${num(nx.discount)}% off)${nx.contractEnd ? `; contract to ${dlong(pd(nx.contractEnd))}` : ''}.</p>${S.canWrite ? `<div class="actions"><button class="btn" data-act="enSwitchCancel">${S.confirmEnSw ? 'Tap again: cancel the switch' : 'Cancel the switch'}</button></div>` : ''}</div></section>`;
}
async function enSwitchCancel(){
  const nx = (S.energy || {}).tariffNext; if (!nx || !needDb()) return;
  if (!S.confirmEnSw){ S.confirmEnSw = true; render(); return; } S.confirmEnSw = false;
  const c = S.compare.find(x => x.applied && x.applied.tariffNext);
  try { if (c) await cmpUnapply(c, 'Electricity switch cancelled'); else { await enWrite({tariffNext: null}); await logChange('bill', `Electricity switch to ${nx.supplier || 'a new supplier'} on ${dlong(pd(nx.from))} cancelled: the forecast keeps our tariff.`); } toast('Switch cancelled'); render(); } catch (e) { writeErr(e); }
}
