/* ==== Compare: which plan to take, and deciding it with Rory ==== */
/* ---------- Compare: which plan to take (individual, couple, family, top tier; electricity and other contracts), judged by our real money ---------- */
const CMP_KIND = {sub: 'Subscription', energy: 'Electricity', contract: 'Contract'};
const CMP_KIND_LONG = {sub: 'Subscription or service', energy: 'Electricity supplier', contract: 'Phone, broadband, insurance or gym'};
const cmpList = s => (Array.isArray(s) ? s : String(s || '').split(/[,;\n]+/)).map(x => String(x).trim()).filter(Boolean);
/* what each plan includes, and how much we really use it: "We need it", "Sometimes" or "Never" (a storage size counts as covering anything smaller) */
const CMP_USE = {need: 'We need it', some: 'Sometimes', never: 'Never'};
function cmpSvcOf(f){   // one service from a plan's "What it includes": a storage size is one service with its sizes ("iCloud 2TB" → iCloud; a bare "2TB" → Storage)
  const t = String(f || '').trim(), m = t.match(/^(.*?)[\s-]*(\d+(?:[.,]\d+)?)\s*(GB|TB)\b\s*(.*)$/i);
  if (m){ const name = [m[1].trim(), m[4].trim()].filter(Boolean).join(' ') || 'Storage'; return {key: name.toLowerCase(), name, gb: parseFloat(m[2].replace(',', '.')) * (/tb/i.test(m[3]) ? 1000 : 1), size: `${m[2]}${m[3].toUpperCase()}`}; }
  return {key: t.toLowerCase(), name: t, gb: null, size: ''};
}
function cmpServices(c){   // every service the plans include, once each, with the storage sizes on offer
  const m = new Map();
  for (const p of c.plans || []) for (const f of cmpList(p.feats)){ const x = cmpSvcOf(f); if (!x.key) continue; const y = m.get(x.key) || {key: x.key, name: x.name, sizes: []}; if (x.gb != null && !y.sizes.some(z => z.gb === x.gb)) y.sizes.push({gb: x.gb, size: x.size}); m.set(x.key, y); }
  for (const y of m.values()) y.sizes.sort((a, b) => a.gb - b.gb);
  return [...m.values()];
}
function cmpUseMap(c){   // {key: {lvl, min}}; older comparisons only had must-haves: those count as "We need it"
  const u = {...(c.use || {})};
  if (!c.use) for (const m of cmpList(c.must)){ const x = cmpSvcOf(m); if (x.key) u[x.key] = {lvl: 'need', min: x.gb || null}; }
  return u;
}
const cmpPlanHas = (p, key, min) => cmpList(p.feats).map(cmpSvcOf).some(x => x.key === key && (x.gb == null || !min || x.gb >= min));
const cmpGb = gb => gb >= 1000 ? `${+(gb / 1000).toFixed(1)}TB` : `${gb}GB`;
const cmpNames = l => l.map(x => x.name).join(', ');
let cmpSeq = 0;
const cmpKey = () => 'p' + Date.now().toString(36) + (cmpSeq++);
const CMP_NUM = ['price', 'covers', 'promoPrice', 'promoMonths', 'setup', 'cancelFee', 'lock', 'trial', 'standing', 'day', 'night', 'peak', 'disc'];
function cmpNewForm(pre = {}){
  const k = cmpKey(); S.f['cp_' + k] = {name: '', price: has(pre.price) ? String(pre.price) : '', per: 'month', covers: '1', feats: ''};
  S.f.cmp = {_id: '', name: pre.name || '', kind: pre.kind || 'sub', users: '2', account: 'bills', day: '', start: iso(today()), leaveFee: '', rm: {}, plans: [k], use: {}};
  S.f.cmpmin = {}; S.err = ''; S.confirmCmp = null;
}
function cmpFormFrom(c){
  const plans = (c.plans || []).map(p => { const k = p.id || cmpKey(); S.f['cp_' + k] = Object.fromEntries(Object.entries({...p, feats: cmpList(p.feats).join(', ')}).filter(([x]) => x !== 'id').map(([x, v]) => [x, v == null ? '' : String(v)])); return k; });
  S.f.cmp = {_id: c.id, name: c.name || '', kind: c.kind || 'sub', users: String(c.users || 2), account: c.account || 'bills', day: has(c.day) ? String(c.day) : '', start: c.start || iso(today()), leaveFee: num(c.leaveFee) ? String(c.leaveFee) : '', rm: Object.fromEntries((c.replaces || []).map(id => [id, true])), plans};
  const u = cmpUseMap(c); S.f.cmp.use = Object.fromEntries(Object.entries(u).map(([k, v]) => [k, v.lvl])); S.f.cmpmin = Object.fromEntries(Object.entries(u).filter(([, v]) => v.min).map(([k, v]) => [k, String(v.min)]));
  S.err = ''; S.confirmCmp = null;
}
function cmpFromForm(){   // the comparison as it stands in the form
  const f = S.f.cmp; if (!f) return null;
  const kind = CMP_KIND[f.kind] ? f.kind : 'sub';
  const plans = (f.plans || []).map(k => { const p = S.f['cp_' + k] || {}, o = {id: k, name: String(p.name || '').trim() || 'Plan', per: p.per === 'year' && kind !== 'energy' ? 'year' : 'month', feats: cmpList(p.feats)}; for (const x of CMP_NUM) if (has(p[x])) o[x] = Math.round(num(p[x]) * 10000) / 10000; return o; });
  const old = S.compare.find(x => x.id === f._id) || {};
  const use = {}; for (const x of cmpServices({plans})){ const lvl = (f.use || {})[x.key]; if (CMP_USE[lvl]) use[x.key] = {lvl, min: x.sizes.length && lvl !== 'never' && num((S.f.cmpmin || {})[x.key]) > 0 ? num(S.f.cmpmin[x.key]) : null}; }
  const must = cmpServices({plans}).filter(x => (use[x.key] || {}).lvl === 'need').map(x => x.name);
  return {...old, id: f._id || '', use, must, name: String(f.name || '').trim(), kind, users: Math.max(1, Math.round(num(f.users) || 1)), account: kind === 'energy' ? 'bills' : ACC[f.account] ? f.account : 'bills',
    day: has(f.day) && kind !== 'energy' ? Math.max(1, Math.min(28, Math.round(num(f.day)) || 1)) : null, start: pd(f.start) ? f.start : iso(today()), leaveFee: Math.max(0, num(f.leaveFee)),
    replaces: kind === 'energy' ? [] : Object.keys(f.rm || {}).filter(k => f.rm[k] && S.bills.some(b => b.id === k)), plans};
}
function cmpDoc(c){   // what's saved in the compare collection
  return {name: c.name, kind: c.kind, users: c.users, account: c.account, day: c.day, start: c.start, must: c.must || [], use: c.use || cmpUseMap(c), leaveFee: c.leaveFee, replaces: c.replaces, plans: c.plans, status: c.status || 'open', chosen: c.chosen || null, applied: c.applied || null, rory: c.rory || null};
}
function cmpToday(c){   // what we pay now for the same thing
  if (c.kind === 'energy'){ const U = enUse(), T = EN().tariff; return {monthly: enCostT(U.year, 365, U.mix, T, true) / 12, label: `${T.supplier || 'Our tariff'} now`, U}; }
  const bs = c.replaces.map(id => S.bills.find(b => b.id === id)).filter(Boolean);
  return {monthly: bs.reduce((a, b) => a + monthlyEq(billViews(b).pop()), 0), label: bs.length ? bs.map(b => b.name).join(' + ') : 'Nothing yet', bills: bs};
}
function cmpCost(c, p){   // a month at the real price (after any promo), a week, per person, and the first 12 months with the promo and every fee
  const people = Math.max(1, Math.min(c.users, num(p.covers) || c.users));
  if (c.kind === 'energy'){
    const U = enUse(), T = {standing: p.standing, day: p.day, night: p.night, peak: p.peak, discount: p.disc};
    if (!(num(p.day) > 0 || num(p.standing) > 0)) return {monthly: 0};
    const pm = num(p.promoMonths) > 0 ? Math.min(12, num(p.promoMonths)) : 12, withD = enCostT(U.year, 365, U.mix, T, true), noD = enCostT(U.year, 365, U.mix, T, false);
    const yr = withD * pm / 12 + noD * (12 - pm) / 12, monthly = yr / 12;
    return {monthly, real: monthly, weekly: monthly * 12 / 52, perPerson: monthly / c.users, year1: yr + num(p.setup) + c.leaveFee, people: c.users, after: num(p.promoMonths) > 0 && num(p.promoMonths) < 12 ? noD / 12 : null, U};
  }
  const price = num(p.price); if (!(price > 0)) return {monthly: 0};
  const yearly = p.per === 'year', monthly = yearly ? price / 12 : price, pm = Math.min(12, Math.max(0, num(p.promoMonths))), promo = has(p.promoPrice) && pm > 0;
  const trialM = Math.min(12, num(p.trial) / 30.4);
  const year1 = (yearly ? (promo ? num(p.promoPrice) : price) : (promo ? num(p.promoPrice) * pm + price * (12 - pm) : price * 12) - (yearly ? 0 : price * trialM)) + num(p.setup) + c.leaveFee;
  return {monthly, real: price, weekly: monthly * 12 / 52, perPerson: monthly / people, year1, people, promo: promo ? {price: num(p.promoPrice), months: pm} : null};
}
function cmpFirst(c, p){   // the first charge: the switch date, after any free trial, on the day it's charged
  const base = addDays(pd(c.start) || today(), Math.max(0, Math.round(num(p.trial))));
  if (!c.day || p.per === 'year') return base;
  let d = dayIn(base.getFullYear(), base.getMonth(), c.day); if (d < base) d = dayIn(base.getFullYear(), base.getMonth() + 1, c.day);
  return d;
}
const CMP_ICON = {ok: '✓', warn: '!', bad: '✕', idle: '•'};
/* Rory answers from his own account: his answers are a collection of their own that only his account can write (the database refuses anyone else),
   and the database writes the History line. An answer counts for the question it answers (the same "asked" time). */
function roryAns(kind, ref, asked){ return asked ? S.answers.filter(a => a.kind === kind && a.ref === ref && a.asked === asked).sort((a, b) => (a.at || '').localeCompare(b.at || '')).pop() || null : null; }
function cmpRory(c){ const R = c && c.rory; if (!R) return null; const A = roryAns('compare', c.id, R.asked), ok = !!A && A.plan === R.plan; return {...R, answer: ok ? A.answer : null, said: ok ? A.said : '', answeredAt: ok ? A.at : null}; }
const CMP_WAIT_H = 48, CMP_REASK_D = 7;   // a plan that costs more waits 48 hours after Rory is asked (like rule 5); after Rory's no, a week before asking again
const cmpWhen = d => `${fWD.format(d)} ${dshort(d)}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
function cmpDecision(c, E){   // where the decision stands: rate every service → ask Rory → his answer, in his words → 48 hours if it costs more → apply
  const R = cmpRory(c), row = R && E ? E.rows.find(r => r.p.id === R.plan) : null;
  const stale = !!(R && R.asked && (!row || (R.price != null && Math.abs(num(R.price) - num(row.k.monthly)) > .005)));   // the plan or its price changed after Rory was asked
  const waitTill = R && R.asked && row && row.diff > .005 ? Date.parse(R.asked) + CMP_WAIT_H * 3600e3 : null;
  const yes = !!(R && R.answer === 'yes' && !stale), no = !!(R && R.answer === 'no');
  return {R, row, stale, waitTill, yes, no, canAsk: !!(E && !E.unrated.length), waiting: !!(R && R.asked && !R.answer && !stale),
    askAgainFrom: no && R.answeredAt ? Date.parse(R.answeredAt) + CMP_REASK_D * 864e5 : null,
    ready: yes && (!waitTill || Date.now() >= waitTill) && !!row && row.st !== 'bad'};
}
function cmpUseLine(E, r){   // what Rory reads about a plan: what we'd use, what we never would
  return [r.used && r.used.length ? `we’d use ${cmpNames(r.used)}` : '', r.unused && r.unused.length ? `never: ${cmpNames(r.unused)}` : ''].filter(Boolean).join(' · ');
}
async function cmpAsk(pid){   // step 2: the plan Thiago wants goes to Rory
  if (!needDb()) return;
  const c0 = cmpFromForm(); if (!c0) return; const E0 = cmpEval(c0);
  if (!E0 || E0.unrated.length){ S.err = 'First rate every service: we need it, sometimes or never.'; render(); return; }
  const r0 = E0.rows.find(x => x.p.id === pid); if (!r0 || r0.st === 'bad' || r0.st === 'idle'){ toast('This plan doesn’t pass the test.'); return; }
  const D0 = cmpDecision(c0, E0); if (D0.no && D0.R.plan === pid && D0.askAgainFrom && Date.now() < D0.askAgainFrom){ toast('Rory said no. Give it a week.'); return; }
  const id = await cmpSave(true); if (!id) return;
  const c = {...cmpFromForm(), id}, E = cmpEval(c), r = E.rows.find(x => x.p.id === pid), at = new Date().toISOString(), again = !!(c.rory && c.rory.asked);
  const costTxt = r.diff < -.005 ? `${money(-r.diff)} a month less than now` : r.diff > .005 ? `${money(r.diff)} a month more than now` : 'the same as now';
  const rory = {plan: pid, planName: r.p.name, price: Math.round(r.k.monthly * 100) / 100, diff: r.diff, asked: at, verdict: r.st, use: cmpUseLine(E, r)};   // the question; Rory's answer is his own (answers)
  try {
    await S.db.doc('compare/' + id).set({...cmpDoc(c), rory, updatedAt: at, createdAt: c.createdAt || at});
    await logChange('decision', `${again ? 'Asked Rory again' : 'Asked Rory'} (Compare, ${c.name}): ${r.p.name} at ${money(r.k.monthly)} a month, ${costTxt}${rory.use ? `; ${rory.use}` : ''}. The page says: ${CMP_LABEL[r.st]}.`, {cmp: id, step: 'ask', short: `Thiago asks: ${c.name} · ${r.p.name}, ${money(r.k.monthly)} a month (${costTxt})`});
    S.err = ''; toast('Rory sees it at the top of his report'); render();
  } catch (e) { writeErr(e); }
}
async function roryAnswer(kind, ref, ans){   // Rory answers Thiago's question himself, from his account, in his words
  if (!S.db || !S.canAnswer || !['yes', 'no'].includes(ans)) return;
  const q = (roryWaiting().find(x => x.kind === kind && x.ref === ref) || {}).q;
  if (!q){ toast('That question isn’t waiting any more.'); return; }
  const said = String((S.f.ans || {})[ref] || '').trim(); S.errAt = 'ans' + ref;
  if (said.length < 2){ S.err = 'Write a few words: Thiago reads them exactly as you write them.'; render(); return; }
  try {
    await S.db.collection('answers').add({kind, ref, asked: q.asked, ...(kind === 'compare' ? {plan: q.plan} : {}), answer: ans, said});
    (S.f.ans ||= {})[ref] = ''; S.err = ''; toast('Sent to Thiago'); render();
  } catch (e) { writeErr(e); }
}
function cmpDecideBox(c, E){   // the steps, so a decision is never taken alone or in the heat of the moment
  if (!E || !E.rows.some(r => r.st !== 'idle') || c.applied) return '';
  const D = cmpDecision(c, E), step = (ok, t2, sub) => `<li class="${ok ? 'ok' : ''}"><b>${ok ? '✓' : '○'} ${t2}</b>${sub ? `<small>${sub}</small>` : ''}</li>`;
  return `<div class="cmpdecide"><h3>Decide it with Rory</h3><ol class="cmpsteps">
    ${step(!E.unrated.length, 'How much we use each service', E.unrated.length ? `${E.unrated.length} still to rate: ${esc(cmpNames(E.unrated))}` : esc([E.svc.filter(x => (E.U[x.key] || {}).lvl === 'need').length ? `need: ${cmpNames(E.svc.filter(x => E.U[x.key].lvl === 'need'))}` : '', E.svc.filter(x => (E.U[x.key] || {}).lvl === 'never').length ? `never: ${cmpNames(E.svc.filter(x => E.U[x.key].lvl === 'never'))}` : ''].filter(Boolean).join(' · ')))}
    ${step(!!(D.R && D.R.asked && !D.stale), 'Ask Rory', D.stale ? 'The plan or its price changed after Rory was asked: ask him again.' : D.R && D.R.asked ? `Asked ${esc(cmpWhen(new Date(D.R.asked)))} about ${esc(D.R.planName)}. It’s at the top of his report.` : 'Pick the plan below: “Ask Rory about this one”. Talk to him; the page shows him the numbers.')}
    ${step(D.yes, 'Rory’s answer, in his words', D.no ? `Rory said no: “${esc(D.R.said)}”.` : D.yes ? `Yes: “${esc(D.R.said)}”.` : 'Rory answers in his own app, in his words. History and his report show it exactly as he wrote it.')}
    ${D.R && D.R.diff > .005 && !D.stale ? step(D.ready || (D.yes && D.waitTill && Date.now() >= D.waitTill), 'Sleep on it: 48 hours', `It costs more, so it can be applied from ${esc(cmpWhen(new Date(D.waitTill)))} (like rule 5).`) : ''}
    ${step(false, 'Apply it', D.ready ? 'Ready: “Rory said yes: apply it” on the plan.' : 'Only after his yes.')}</ol>
    <p class="mut fs85">Only Rory’s own account can answer: the database refuses an answer from anyone else. Nothing is applied without his yes, and every step (the question, his answer as he wrote it, the choice) is in History and in his report.</p></div>`;
}
function roryWaiting(){   // every question waiting for Rory's answer: a plan in Compare, a want over the limit on the wishlist
  const cmp = S.compare.filter(c => !c.applied).map(c => { const E = cmpEval(cmpSaved(c)), D = cmpDecision(c, E); return D.waiting && D.row ? {kind: 'compare', ref: c.id, q: D.R, at: D.R.asked, title: `${c.name} · ${D.row.p.name}`, c, E, D} : null; }).filter(Boolean);
  const wish = wishItems().map(w => { const q = wishAsk(w); return q && !q.answer ? {kind: 'wish', ref: w.id, q, at: q.asked, title: `${w.what || 'Item'}, ${money(w.price)}`, w} : null; }).filter(Boolean);
  const q = woAsked(), wo = q && !woPlan() && !woAnswer(q) ? [{kind: 'plan', ref: q.ref, q, at: q.asked, title: `Our way out, ${q.title}`}] : [];
  return cmp.concat(wish, wo).sort((x, y) => x.at.localeCompare(y.at));
}
function roryAskCard(){   // Rory's view, live: what Thiago is asking him, and (from his own account) his answer
  const list = roryWaiting();
  if (!list.length) return '';
  const box = x => !S.canAnswer ? '' : `<div class="cmpans">${field('ans', x.ref, 'Your answer, in your words', {ph: x.kind === 'compare' ? 'OK, but only the Family plan' : x.kind === 'plan' ? 'Yes, let’s try it' : 'Yes, it can wait a week'})}${errLine(S.errAt === 'ans' + x.ref)}<div class="actions"><button class="btn strong" data-act="roryAnswer" data-k="${x.kind}" data-id="${esc(x.ref)}" data-v="yes">Yes</button><button class="btn" data-act="roryAnswer" data-k="${x.kind}" data-id="${esc(x.ref)}" data-v="no">No</button></div></div>`;
  const row = x => { if (x.kind === 'plan'){ const f = woState(x.q).weeks, a = f[0], z = f[f.length - 1]; return `<div class="brow"><span class="bi warn">?</span><span><b>${esc(x.title)}</b><small>Nothing more on the AIB card. First week ${m0(a.limit)} to live on and ${m0(a.card)} to the card; each clean week a bit less to live on and a bit more to the card, to ${m0(z.card)} a week. A slip repeats the step.</small></span><i></i></div>${box(x)}`; }
    if (x.kind === 'wish'){ const vd = wishVerdict(x.w); return `<div class="brow"><span class="bi warn">?</span><span><b>${esc(x.title)}</b><small>${esc(WHO[x.w.who] || '')} · a want on the wishlist · ${esc(vd.v)}${x.w.note ? ` · ${esc(x.w.note)}` : ''}</small></span><i>${m0(x.w.price)}</i></div>${box(x)}`; }
    const r = x.D.row, use = cmpUseLine(x.E, r);
    return `<div class="brow"><span class="bi warn">?</span><span><b>${esc(x.title)}</b><small>${money(r.k.monthly)} a month · ${r.diff < -.005 ? `${money(-r.diff)} less than now` : r.diff > .005 ? `${money(r.diff)} more than now` : 'same as now'}${use ? ` · ${esc(use)}` : ''} · the page says: ${CMP_LABEL[r.st]}</small></span><i>${m0(r.k.monthly)}</i></div>${box(x)}`; };
  return `<div class="board"><section class="bcard wide bask"><h3>Thiago is asking you <span class="bh">yes or no?</span></h3><div class="blist">${list.map(row).join('')}</div>
    <p class="bsmall">${S.canAnswer ? 'Your answer goes straight to Thiago and into History, exactly as you write it. Only your account can answer.' : 'Rory answers from his own account.'}</p></section></div>`;
}
/* Rory's report: every decision of the week (Compare steps, and bill changes with whether Rory was in on them) */
const DEC_RORY = {yes: 'decided with Rory', no: 'Rory not asked yet', na: 'not a choice'};
function weekDecisions(ws){
  const a = iso(ws), z = iso(addDays(ws, 6));
  return S.changelog.filter(x => x.date >= a && x.date <= z && ((x.kind === 'decision' && (x.cmp || x.wish || x.wo)) || ((x.kind === 'bill' || x.kind === 'ready') && x.rory))).sort((x, y) => (x.at || '').localeCompare(y.at || ''));
}
function decisionsCard(ws, D, icon){
  const L = weekDecisions(ws), waiting = D.isCurrent ? roryWaiting() : [];
  if (!L.length && !waiting.length) return null;
  const st = x => x.kind !== 'decision' ? (x.rory === 'no' ? 'bad' : x.rory === 'yes' ? 'ok' : 'idle') : x.step === 'ask' ? 'idle' : x.step === 'answer' ? (x.rory === 'yes' ? 'ok' : 'bad') : x.step === 'apply' ? 'ok' : 'idle';
  const txt = x => x.kind === 'bill' ? `${x.short || x.text}` : (x.short || x.text);
  const rows = L.slice(-8).map(x => `<div class="brow">${icon(st(x))}<span><b>${esc(String(txt(x)).slice(0, 120))}</b><small>${fWD.format(pd(x.date))}${x.kind !== 'decision' ? ` · ${esc(DEC_RORY[x.rory] || '')}` : ''}</small></span><i></i></div>`).join('');
  return {k: 'decisions', t: 'Decisions', s: `${L.length} this week${waiting.length ? ` · ${waiting.length} waiting` : ''}`, bad: L.some(x => x.kind !== 'decision' && x.rory === 'no'), wide: true, body: `<div class="blist">${rows}${waiting.map(x => `<div class="brow">${icon('warn')}<span><b>Waiting for your answer: ${esc(x.title)}</b><small>asked ${esc(cmpWhen(new Date(x.at)))}</small></span><i></i></div>`).join('')}</div>${L.length > 8 ? `<p class="bsmall">and ${L.length - 8} more in History.</p>` : ''}`};
}
function decisionHeads(ws, D){   // page 1 heads-up lines
  const out = [], L = weekDecisions(ws);
  const alone = L.filter(x => x.kind !== 'decision' && x.rory === 'no'); if (alone.length) out.push({st: 'bad', i: '✕', t: `Decided without Rory: ${alone.map(x => String(x.short || x.text).split(':')[0].replace(/^Added |^Removed /, '')).slice(0, 2).join(', ')}`});
  if (D.isCurrent) for (const x of roryWaiting().slice(0, 1)) out.push({st: 'warn', i: '?', t: `Thiago asks: ${x.title} — yes or no?`});
  for (const x of L.filter(x => x.step === 'apply').slice(-1)) out.push({st: 'ok', i: '✓', t: `Decided together: ${String(x.short || '').replace(/^Applied: /, '')}`});
  return out;
}
const CMP_LABEL = {ok: 'Yes', warn: 'Tight', bad: 'No', idle: 'Price?'};
const cmpSaved = c => ({...c, must: cmpList(c.must), replaces: (c.replaces || []).filter(id => S.bills.some(b => b.id === id)), plans: c.plans || [], users: num(c.users) || 1, leaveFee: num(c.leaveFee)});   // a saved comparison, ready to be judged with today's data
function cmpEval(c){   // every plan through the same test a new bill gets, with the answer: green, amber or red
  if (!c || !flow().configured) return null;
  return once(`cmpEval|${c.id || ''}|${JSON.stringify(cmpDoc(c))}`, () => {
    const A = dueAdvice(), X = cmpCtx(c, A), rows = c.plans.map(p => cmpPlanRow(c, p, X)), base = cmpOverBase(rows, X), {best, rec} = cmpRecommend(c, rows, X);
    return {c, rows, best, rec, now: X.now, before: X.before, gap0: X.gap0, known: X.known, A, R: X.R, AD: X.AD, bal: X.bal, tB: X.tB, svc: X.svc, U: X.U, unrated: X.unrated, base};
  });
}
function cmpCtx(c, A){   // what every plan of a comparison is judged against: today's cost, the month, the shop gap, the card, how much we use each service
  const fl = flow(), cs = cardState(), pr0 = project(0), t = today(), U = cmpUseMap(c), svc = cmpServices(c), lv = l => svc.filter(x => (U[x.key] || {}).lvl === l);
  const known = essentialsKnown();
  return {A, fl, R: billRoom(), AD: advisor(), bal: cs ? cs.bal : 0, pr0, now: cmpToday(c), t, before: commitAt(monthStart(pd(c.start) > t ? pd(c.start) : t), {payoff: pr0 && pr0.payoff}),
    known, gap0: known ? Math.max(0, Math.round(-fl.free * 100) / 100) : null, tB: num(st().transferBills), drop: c.replaces.length ? {ids: c.replaces, from: pd(c.start)} : null,
    U, svc, unrated: svc.filter(x => !U[x.key]), needS: lv('need'), someS: lv('some'), neverS: lv('never'), RY: cmpRory(c)};
}
const CMP_ORD = {bad: 0, warn: 1, ok: 2, idle: 3};   // the reasons, worst first
function cmpVerdict(r){ r.why.sort((a, b) => CMP_ORD[a.st] - CMP_ORD[b.st]); r.st = r.why.some(w => w.st === 'bad') ? 'bad' : r.why.some(w => w.st === 'warn') ? 'warn' : 'ok'; return r; }
function cmpPlanRow(c, p, X){   // one plan: each reason it's green, amber or red, and the numbers behind them
  const k = cmpCost(c, p), why = [], add = (s2, txt) => why.push({st: s2, t: txt});
  const first = cmpFirst(c, p), yearly = p.per === 'year' && c.kind !== 'energy';
  if (!(k.monthly > 0)) return {p, k, st: 'idle', why: [{st: 'idle', t: c.kind === 'energy' ? 'Enter its rates to judge it.' : 'Enter its price to judge it.'}], first, yearly};
  const diff = Math.round((k.monthly - X.now.monthly) * 100) / 100, dW = diff * 12 / 52, more = diff > .005;
  const has = cmpPlanNeeds(c, p, X, add);
  const cAfter = cmpPlanMoney(c, X, diff, more, add);
  const fromPocket = c.kind === 'energy' || (c.account === 'bills' && !yearly);
  const {pocket, safeNew, raise, freed} = fromPocket ? cmpPlanPocket(c, p, X, first, diff, dW, more, add) : {pocket: null, safeNew: null, raise: 0, freed: 0};
  const vaultW = yearly ? cmpPlanYearly(c, p, k, first, X, add) : null;
  // what stays in the Joint account for the shop: the shop gap
  const jointRepW = (X.now.bills || []).filter(b => b.account === 'joint' && !b.vault).reduce((a, b) => a + weeklyEq(billViews(b).pop()), 0);   // what the replaced bills took from the Joint account
  const jointW = yearly ? (c.account === 'card' ? 0 : (vaultW != null ? vaultW : k.weekly) - jointRepW) : c.account === 'joint' ? k.weekly - jointRepW : fromPocket ? raise : 0;
  const gap1 = X.known ? Math.max(0, Math.round((X.gap0 + Math.max(0, jointW)) * 100) / 100) : null;
  if (X.known && gap1 > X.gap0 + .5) add('warn', X.gap0 > 0 ? `The shop gap grows from ${money(X.gap0)} to ${money(gap1)} a week.` : `The shop, cigarettes and drinks would no longer fit: ${money(gap1)} a week short.`);
  // the card: days of debt added or saved
  let cardDays = null; if (X.pr0 && X.pr0.payoff && Math.abs(dW) >= .05){ const pa = project(-dW); cardDays = pa && pa.payoff ? dayDiff(X.pr0.payoff, pa.payoff) : Infinity; if (cardDays === Infinity) add('bad', 'The card would never reach €0 at this weekly payment.'); }
  cmpPlanTerms(c, p, k, first, yearly, add);
  if (!more && diff < -.005) add('ok', `Saves ${money(-diff)} a month (${money(-diff * 12)} a year).${freed >= 5 ? ` The Bills Pocket review can then lower the transfer to ${money(safeNew)} a week; what it frees closes the shop gap first.` : ''}`);
  else if (!more) add('ok', 'Costs the same as now.');
  else if (!why.some(w => w.st === 'bad' || w.st === 'warn')) add('idle', `${money(diff)} a month more than now; the money is there for it.`);
  return cmpVerdict({p, k, st: '', missNeed: has.miss.length > 0, fewPeople: has.fewPeople, used: has.used, unused: has.unused, why, diff, dW, first, yearly, cAfter, pocket, safeNew, raise, freed, jointW, gap1, cardDays, vaultW});
}
function cmpPlanNeeds(c, p, X, add){   // what it has to have: everything we need, everyone who uses it, and Rory's answer
  const U = X.U, miss = X.needS.filter(x => !cmpPlanHas(p, x.key, U[x.key].min)); if (miss.length) add('bad', `Missing something we need: ${miss.map(x => x.name + (U[x.key].min ? ` (${cmpGb(U[x.key].min)} or more)` : '')).join(', ')}.`);
  const fewPeople = c.kind !== 'energy' && num(p.covers) > 0 && num(p.covers) < c.users;
  if (fewPeople) add('bad', `It covers ${num(p.covers)} ${num(p.covers) === 1 ? 'person' : 'people'}; ${c.users} of us would use it.`);
  const lack = X.someS.filter(x => !cmpPlanHas(p, x.key, U[x.key].min)); if (lack.length) add('idle', `No ${cmpNames(lack)} (we use ${lack.length > 1 ? 'them' : 'it'} sometimes).`);
  const used = X.svc.filter(x => U[x.key] && U[x.key].lvl !== 'never' && cmpPlanHas(p, x.key, U[x.key].min)), unused = X.neverS.filter(x => cmpPlanHas(p, x.key));
  const RY = X.RY; if (RY && RY.plan === p.id && RY.answer === 'no') add('bad', `Rory said no${RY.answeredAt ? ` on ${dshort(new Date(RY.answeredAt))}` : ''}${RY.said ? `: “${RY.said}”` : ''}.`);
  return {miss, fewPeople, used, unused};
}
function cmpPlanMoney(c, X, diff, more, add){   // the money: income promised, room for a new bill, this week's mode
  const before = X.before, R = X.R, cAfter = {pct: before.income > 0 ? (before.committed + diff) / before.income : null, free: before.free - diff};
  if (!more) return cAfter;
  if (cAfter.free < 0) add('bad', `We would spend more than comes in each month (free money ${money(before.free)} → ${money(cAfter.free)}).`);
  else if (cAfter.pct > .8) add('bad', `${pctTxt(before.pct)} → ${pctTxt(cAfter.pct)} of our income promised: over 80%.`);
  else if (cAfter.pct > .65) add('warn', `${pctTxt(before.pct)} → ${pctTxt(cAfter.pct)} of our income promised: 65–80% is tight.`);
  if (R && R.st === 'bad') add('bad', `It costs ${money(diff)} a month more, and the page says no new bills for now: ${R.why.join('; ')}.`);
  else if (R && R.st === 'warn') add(!c.replaces.length && c.kind !== 'energy' ? 'bad' : diff > R.room + .005 ? 'bad' : 'warn', !c.replaces.length && c.kind !== 'energy' ? 'Money is tight: a new bill only if it replaces another one.' : diff > R.room + .005 ? `${money(diff)} a month more is over the room left (${money(R.room)} a month).` : `Tight: ${money(diff)} a month more, and little room left.`);
  else if (R && diff > R.room + .005) add('warn', `${money(diff)} a month more is over the comfortable room (${money(R.room)} a month).`);
  if (X.AD && X.AD.mode === 'tighten') add('warn', 'This is a tighten week: no new costs until it’s over.');
  return cAfter;
}
function cmpPlanPocket(c, p, X, first, diff, dW, more, add){   // will the money be there? the Bills Pocket day by day, and its review
  const A = X.A, drop = X.drop, tB = X.tB;
  let pocket = null, safeNew = null, raise = 0, freed = 0;
  const ex = c.kind === 'energy' ? (more ? {name: `${p.name} (more than now)`, amount: Math.round(diff * 2 * 100) / 100, start: enForecast().payDate, months: 6, every: 2} : null)
    : {name: `${c.name || 'New plan'} · ${p.name}`, amount: num(p.price), start: first, months: 12, day: first.getDate()};
  if (ex || drop){
    pocket = pocketSim({days: 91, s0: A ? A.s0 : undefined, extra: ex, drop});
    if (pocket && pocket.first && !(A && A.base.first)) add('bad', `The Bills Pocket would be ${money(pocket.first.short)} short on ${dshort(pocket.first.d)} (${pocket.first.name}).`);
    else if (pocket && pocket.first && more) add('bad', `The Bills Pocket is already short on ${dshort(A.base.first.d)}: that comes first.`);
    if (Math.abs(dW) >= .2){ const sN = safeTransfer({extra: ex, drop, needDelta: dW}); if (sN){ safeNew = sN.v; raise = Math.max(0, sN.v - tB); freed = Math.max(0, tB - sN.v); } }
    if (raise > 0 && more) add('warn', `The Bills Pocket transfer would have to go from ${money(tB)} to ${money(safeNew)} a week (Bills Pocket review).`);
  }
  return {pocket, safeNew, raise, freed};
}
function cmpPlanYearly(c, p, k, first, X, add){   // a yearly plan: saved for in the Vault, and never on the card while it owes anything
  const price = k.promo ? k.promo.price : num(p.price);
  if (c.account === 'card' && X.bal > .005){ add('bad', `A yearly payment on the AIB card while it owes ${money(X.bal)}: never. Take the monthly plan, or pay it from the Vault.`); return null; }
  const wks = Math.max(0, dayDiff(X.t, first) / 7), vaultW = wks >= 1 ? Math.ceil(price / wks * 100) / 100 : null;
  if (wks < 4) add('bad', `Only ${Math.max(0, Math.floor(wks))} week${Math.floor(wks) === 1 ? '' : 's'} until it’s charged: the Vault can’t save ${money(price)} in time. Take the monthly plan, or start later.`);
  else if (wks < 26) add('warn', `The Vault has ${Math.floor(wks)} weeks to save ${money(price)}: ${money(vaultW)} a week until ${dshort(first)}, then ${money(price / 52)}.`);
  else add('ok', `The Vault saves it in time: ${money(vaultW)} a week until ${dshort(first)}.`);
  return vaultW;
}
function cmpPlanTerms(c, p, k, first, yearly, add){   // promo, fees, lock-in, free trial: always listed, never the verdict
  if (k.promo) add('idle', `${money(k.promo.price)}${yearly ? ' the first year' : ` for ${k.promo.months} month${k.promo.months === 1 ? '' : 's'}`}, then ${money(p.price)}: judged on the real price.`);
  if (k.after) add('idle', `The discount lasts ${num(p.promoMonths)} months; then about ${money(k.after)} a month.`);
  if (num(p.lock) > 12) add('warn', `Tied in for ${num(p.lock)} months${num(p.cancelFee) > 0 ? `; leaving early costs ${money(p.cancelFee)}` : ''}: if money gets tight, we can’t get out.`);
  else if (num(p.lock) > 0) add('idle', `Tied in for ${num(p.lock)} months${num(p.cancelFee) > 0 ? `; leaving early costs ${money(p.cancelFee)}` : ''}.`);
  else if (num(p.cancelFee) > 0) add('idle', `Cancelling costs ${money(p.cancelFee)}.`);
  if (num(p.setup) > 0) add('idle', `Set-up fee ${money(p.setup)}, counted in the first 12 months.`);
  if (c.leaveFee > 0) add('idle', `Leaving what we have now costs ${money(c.leaveFee)}, counted in the first 12 months.`);
  if (num(p.trial) > 0) add('idle', `Free for ${Math.round(num(p.trial))} days: the first charge is ${dshort(first)}. If nobody cancels, it’s already a bill in the system; the To do list reminds us 5 days before.`);
}
function cmpOverBase(rows, X){   // a bigger plan only for things we don't use: what it costs over the cheapest plan that has everything we need
  const U = X.U, fits = r => r.k && r.k.monthly > 0 && !r.missNeed && !r.fewPeople;
  const base = rows.filter(r => fits(r) && !r.why.some(w => w.st === 'bad')).sort((a, b) => a.k.monthly - b.k.monthly)[0] || null;   // the cheapest plan with everything we need that isn't red for another reason (a yearly plan the Vault can't save in time is no yardstick)
  for (const r of rows){
    if (!base || r === base || !fits(r) || !(r.k.monthly > base.k.monthly + .005)) continue;
    const extra = Math.round((r.k.monthly - base.k.monthly) * 100) / 100, adds = X.svc.filter(x => cmpPlanHas(r.p, x.key, (U[x.key] || {}).min) && !cmpPlanHas(base.p, x.key, (U[x.key] || {}).min));
    const addUsed = adds.filter(x => (U[x.key] || {}).lvl !== 'never'), addNever = adds.filter(x => (U[x.key] || {}).lvl === 'never');
    r.extra = extra;
    if (addUsed.length) r.why.unshift({st: 'warn', t: `${money(extra)} a month more than ${base.p.name} (${money(extra * 12)} a year) for ${cmpNames(addUsed)}, which we only use sometimes${addNever.length ? `, and ${cmpNames(addNever)}, which we never use` : ''}. Worth it only if we’ll really use ${addUsed.length > 1 ? 'them' : 'it'}.`});
    else r.why.unshift({st: 'bad', t: adds.length ? `${money(extra)} a month more than ${base.p.name} (${money(extra * 12)} a year) only for ${cmpNames(addNever)}, which we never use.` : `${money(extra)} a month more than ${base.p.name}, and it adds nothing we use.`});
    cmpVerdict(r);
  }
  return base;
}
function cmpRecommend(c, rows, X){   // which plan to take: the best colour, then the cheapest real monthly cost
  const rank = {ok: 0, warn: 1, bad: 2}, needS = X.needS;
  const best = rows.filter(r => r.st !== 'idle').sort((a, b) => rank[a.st] - rank[b.st] || a.k.monthly - b.k.monthly)[0] || null;
  let rec;
  if (!best) rec = {st: 'idle', h: c.kind === 'energy' ? 'Enter each offer’s rates to see which one to take' : 'Enter each plan’s price to see which one to take', t: ''};
  else if (best.st === 'ok'){
    const parts = [best.diff < -.005 ? `it saves ${money(-best.diff)} a month` : best.diff > .005 ? `${money(best.diff)} a month more, and the money is there` : 'it costs the same as now'];
    if (c.kind !== 'energy' && best.k.people > 1) parts.push(`${money(best.k.perPerson)} each`);
    if (needS.length) parts.push(`it has everything we need (${cmpNames(needS)})`);
    if (best.unused && best.unused.length) parts.push(`it also includes ${cmpNames(best.unused)}, which we never use`);
    rec = {st: 'ok', h: `Take ${best.p.name}`, t: `${parts.join(', ')}.`.replace(/^./, x => x.toUpperCase()), best};
  } else if (best.st === 'warn') rec = {st: 'warn', h: `${best.p.name} fits, but it’s tight`, t: (best.why.find(w => w.st === 'warn') || {}).t || '', best};
  else rec = {st: 'bad', h: X.now.monthly > 0 ? 'None of these for now: keep what we have' : 'None of these for now', t: (best.why.find(w => w.st === 'bad') || {}).t || '', best};
  if (X.unrated.length && best) rec = {st: 'idle', h: 'First: how much do we use each service?', t: `Rate ${cmpNames(X.unrated)}: we need it, sometimes or never. A bundle is only worth it for what we really use, so the page waits for this before it says which plan, and before Rory is asked.`, best};
  return {best, rec};
}
function cmpCard(c, E, r){   // one plan: its answer, its numbers, and why
  const p = r.p, k = r.k, applied = c.applied && c.applied.plan === p.id, perTxt = r.yearly ? `${money(p.price)} a year` : c.kind === 'energy' ? `about ${money(k.monthly)} a month` : `${money(p.price)} a month`;
  const kv = r.st === 'idle' ? '' : `<div class="kv"><span>A month</span><span>${money(k.monthly)}</span><span>A week</span><span>${money(k.weekly)}</span>${c.kind !== 'energy' && k.people > 1 ? `<span>Each of us</span><span>${money(k.perPerson)} a month</span>` : ''}<span>First 12 months<small>with any promo, trial and fees</small></span><span>${money(k.year1)}</span>
    <span>Against now<small>${esc(E.now.label)}</small></span><span>${r.diff > .005 ? '+' : r.diff < -.005 ? '−' : ''}${money(Math.abs(r.diff))} a month</span>
    ${E.svc.length ? `<span>What we’d use</span><span>${esc(r.used.length ? cmpNames(r.used) : 'nothing rated yet')}</span>${r.unused.length ? `<span>Never used</span><span>${esc(cmpNames(r.unused))}</span>` : ''}${r.used.length ? `<span>For each service we use</span><span>${money(k.monthly / r.used.length)} a month</span>` : ''}` : ''}
    <span>Income promised</span><span>${pctTxt(E.before.pct)} → ${pctTxt(r.cAfter.pct)}</span>
    ${r.pocket ? `<span>Bills Pocket, lowest in 13 weeks</span><span>${money(r.pocket.min.v)} on ${dshort(r.pocket.min.d)}</span>` : ''}
    ${r.safeNew != null && Math.abs(r.safeNew - E.tB) >= 5 ? `<span>Bills Pocket<small>a week, for its bills</small></span><span>${money(E.tB)} → ${money(r.safeNew)} a week</span>` : ''}
    ${E.known ? `<span>Shop gap</span><span>${money(E.gap0)} → ${money(r.gap1)} a week</span>` : ''}
    ${r.cardDays != null && isFinite(r.cardDays) ? `<span>AIB card at €0</span><span>${r.cardDays > 0 ? `${r.cardDays} days later` : r.cardDays < 0 ? `${-r.cardDays} days sooner` : 'same day'}</span>` : ''}
    ${r.vaultW ? `<span>Vault, a week</span><span>${money(r.vaultW)} until ${dshort(r.first)}</span>` : ''}
    <span>This week</span><span>${E.AD ? MODE[E.AD.mode].label : '—'}</span></div>`;
  const conf = S.confirmCmp === p.id, D = cmpDecision(c, E), mine = D.R && D.R.plan === p.id && !D.stale, note = t2 => `<p class="cmpstep">${t2}</p>`;
  const act = !S.canWrite ? '' : applied ? `<p class="mut fs88">Applied on ${dlong(pd(c.applied.on))}.</p><div class="actions"><button class="btn" data-act="cmpUndo" data-id="${esc(c.id)}">${S.confirmCmpU === c.id ? 'Click again to undo' : 'Undo'}</button></div>`
    : c.applied || r.st === 'idle' || E.unrated.length ? ''
    : mine && D.no ? (D.askAgainFrom && Date.now() < D.askAgainFrom ? note(`Rory said no. It can be asked again from ${cmpWhen(new Date(D.askAgainFrom))}, if something changes.`) : `<div class="actions"><button class="btn" data-act="cmpAsk" data-k="${esc(p.id)}">Ask Rory again</button></div>`)
    : r.st === 'bad' ? ''
    : mine && D.waiting ? note(`Waiting for Rory’s answer since ${cmpWhen(new Date(D.R.asked))}. It’s at the top of his report.`)
    : mine && D.yes && !D.ready ? note(`Rory said yes. To sleep on it, it can be applied from ${cmpWhen(new Date(D.waitTill))}.`)
    : mine && D.ready ? `<div class="actions"><button class="btn strong" data-act="cmpApply" data-k="${esc(p.id)}">${conf ? 'Tap again: apply it' : 'Rory said yes: apply it'}</button></div>`
    : `<div class="actions"><button class="btn${r === E.best ? ' strong' : ''}" data-act="cmpAsk" data-k="${esc(p.id)}">Ask Rory about this one</button></div>`;
  return `<div class="cmpcard ${r.st}"><div class="cmph"><span class="ios-pill ${r.st}">${CMP_ICON[r.st]} ${CMP_LABEL[r.st]}</span><b>${esc(p.name)}</b><span class="mut">${esc(perTxt)}</span></div>
    ${kv}<ul class="plain cmpwhy">${r.why.map(w => `<li class="${w.st}">${CMP_ICON[w.st]} ${esc(w.t)}</li>`).join('')}</ul>${act}</div>`;
}
function cmpPlanForm(c, k, i, n){
  const f = 'cp_' + k, P = S.f[f] || {};
  const top = c.kind === 'energy'
    ? `${field(f, 'name', 'Supplier and offer', {ph: 'Bord Gáis smart 12 months'})}${field(f, 'standing', 'Standing charge (€ a day)', {money: true, ph: '0.66'})}${field(f, 'day', 'Day rate (€ a kWh)', {money: true, ph: '0.3865', hint: 'before VAT'})}${field(f, 'night', 'Night rate (€ a kWh)', {money: true, ph: '0.2125'})}${field(f, 'peak', 'Peak rate (€ a kWh)', {money: true, ph: '0.434'})}${field(f, 'disc', 'Discount (%)', {money: true, ph: '20'})}`
    : `${field(f, 'name', 'Plan', {ph: i === 0 ? 'Individual' : i === 1 ? 'Family' : 'Premier'})}${field(f, 'price', 'Price (€)', {money: true, ph: '19.95'})}${field(f, 'per', 'Billed', {select: [['month', 'Every month'], ['year', 'Once a year']]})}${field(f, 'covers', 'Covers how many people', {money: true, ph: '1'})}`;
  const more = c.kind === 'energy'
    ? `${field(f, 'promoMonths', 'Discount lasts (months)', {money: true, ph: '12'})}${field(f, 'setup', 'Set-up fee (€)', {money: true, ph: '0'})}${field(f, 'lock', 'Tied in for (months)', {money: true, ph: '12'})}${field(f, 'cancelFee', 'Exit fee (€)', {money: true, ph: '0'})}`
    : `${field(f, 'promoPrice', 'Promo price (€)', {money: true, ph: '9.99'})}${field(f, 'promoMonths', 'Promo for (months)', {money: true, ph: '3'})}${field(f, 'setup', 'Set-up fee (€)', {money: true, ph: '0'})}${field(f, 'lock', 'Tied in for (months)', {money: true, ph: '0'})}${field(f, 'cancelFee', 'Cancel fee (€)', {money: true, ph: '0'})}${field(f, 'trial', 'Free trial (days)', {money: true, ph: '30'})}`;
  const open = ['promoPrice', 'promoMonths', 'setup', 'lock', 'cancelFee', 'trial'].some(x => has(P[x]));
  return `<div class="cmpplan"><div class="cmph"><b>${c.kind === 'energy' ? 'Offer' : 'Plan'} ${i + 1}</b>${n > 1 ? `<button class="btn small" data-act="cmpPlanDel" data-k="${esc(k)}">Remove</button>` : ''}</div>
    <div class="form">${top}${field(f, 'feats', 'What it includes', {ph: c.kind === 'energy' ? 'Smart tariff, green' : 'Music, TV+, 200GB', hint: 'commas between'})}</div>
    <details${open ? ' open' : ''}><summary class="mut">${c.kind === 'energy' ? 'Discount length, fees, lock-in' : 'Promo price, fees, lock-in, free trial'}</summary><div class="form mt8">${more}</div></details></div>`;
}
function cmpUseBox(c, kind, f){
  const svc = cmpServices(c); if (!svc.length) return `<p class="mut fs88">Write what each ${kind === 'energy' ? 'offer' : 'plan'} includes (commas between): then rate how much we use each thing.</p>`;
      return `<h3>How much do we use each one?</h3><p class="mut fs88">Be honest: a bundle is only worth it for what we really use. “We need it”: a plan without it is a no. “Never”: paying more for it is a no. Rory reads this.</p>
      ${svc.map((x, i) => { const lvl = (f.use || {})[x.key]; return `<div class="cmpuse"><div class="cmph"><b>${esc(x.name)}</b>${x.sizes.length ? `<span class="mut">${esc(x.sizes.map(z => z.size).join(' · '))}</span>` : ''}</div><div class="seg" role="group">${Object.entries(CMP_USE).map(([k2, l]) => `<button type="button" data-act="cmpUse" data-k="${esc(x.key)}" data-v="${k2}" aria-pressed="${lvl === k2}">${l}</button>`).join('')}</div>${x.sizes.length > 1 && lvl && lvl !== 'never' ? `<div class="fld"><label for="f_cmpmin_${i}">We need at least</label><select id="f_cmpmin_${i}" data-f="cmpmin.${esc(x.key)}"><option value="">Any size</option>${x.sizes.map(z => `<option value="${z.gb}"${String((S.f.cmpmin || {})[x.key]) === String(z.gb) ? ' selected' : ''}>${esc(z.size)}</option>`).join('')}</select></div>` : ''}</div>`; }).join('')}`;
}
function cmpFormPanel(f, c, kind, today0){
  return `<section class="panel" id="cmpPanel"><header><h2>${f._id ? esc(c.name || 'Comparison') : 'New comparison'}</h2><button class="btn small" data-act="cmpClose">Close</button></header>
    <div class="fld"><span class="label">What are we comparing?</span>${seg('cmp', 'kind', Object.entries(CMP_KIND))}<small class="mut">${esc(CMP_KIND_LONG[kind])}</small></div>
    <div class="form">${field('cmp', 'name', kind === 'energy' ? 'Name' : 'Product', {ph: kind === 'energy' ? 'Electricity from May' : 'Apple One'})}
      ${kind !== 'energy' ? `${field('cmp', 'users', 'How many of us will use it', {select: [['1', '1'], ['2', '2']]})}${field('cmp', 'account', 'Paid from', {select: [['bills', 'Bills Pocket'], ['card', 'AIB card'], ['joint', 'Joint account']]})}` : ''}
      ${field('cmp', 'start', kind === 'energy' ? 'Switch on' : 'Start on', {type: 'date'})}
      ${kind !== 'energy' ? field('cmp', 'day', 'Charged on day', {money: true, ph: '25', hint: 'of the month'}) : ''}
      ${field('cmp', 'leaveFee', kind === 'energy' ? 'Exit fee to leave now (€)' : 'Cost to leave what we have (€)', {money: true, ph: '0'})}</div>
    ${today0}
    <h3>${kind === 'energy' ? 'Offers' : 'Plans'}</h3>
    ${(f.plans || []).map((k, i) => cmpPlanForm(c, k, i, f.plans.length)).join('')}
    ${S.canWrite ? `<div class="actions"><button class="btn" data-act="cmpPlanAdd">${kind === 'energy' ? 'Add an offer' : 'Add a plan'}</button></div>` : ''}
    ${cmpUseBox(c, kind, f)}
    ${errLine()}
    ${S.canWrite ? `<div class="actions"><button class="btn strong" data-act="cmpSave">Save</button>${f._id ? `<button class="btn danger" data-act="cmpDel" data-id="${esc(f._id)}">${S.confirmCmpD === f._id ? 'Tap again: delete it' : 'Delete comparison'}</button>` : ''}</div>${f._id && S.confirmCmpD === f._id ? `<p class="cmpdelnote">${esc(cmpDelNote(S.compare.find(x => x.id === f._id) || {}))}</p>` : ''}` : ''}</section>`;
}
function cmpAnswerPanel(E, c, kind){
  return !E ? '' : `<section class="panel" id="cmpResult"><header><h2>Which one?</h2><span class="mut fs85">${esc(E.rec.h)}</span></header>
    <div class="verdict ${E.rec.st}"><h3>${CMP_ICON[E.rec.st]} ${esc(E.rec.h)}</h3>${E.rec.t ? `<p>${esc(E.rec.t)}</p>` : ''}${c.applied ? `<p>Applied on ${dlong(pd(c.applied.on))}: ${esc(((c.plans || []).find(p => p.id === c.chosen) || {}).name || '')}.</p>` : ''}</div>
    ${cmpDecideBox(c, E)}
    ${E.rows.map(r => cmpCard(c, E, r)).join('')}
    <p class="mut fs85">Tested against our money today. Each plan gets the test a new bill gets: income promised (under 65% comfortable, 65–80% tight, over 80% no), “No new bills” on the Budget page, the Bills Pocket played day by day for 13 weeks and its review, the shop gap, days of card debt, this week’s mode and our rules. ${kind === 'energy' ? 'Each offer is priced with our real kWh and its discount for as long as it lasts. “We both agree: apply it” sets the new rates from the switch date, so the electricity forecast and the bill follow them, and records it in History; Undo takes it back.' : 'A yearly plan is only a yes if the Vault can save it in time, and never on the card while it owes. Promo prices are shown, but the answer uses the real price. “We both agree: apply it” adds the bill from its first charge and ends the bills it replaces from the start date (their history stays), and records it in History; Undo takes it all back.'}</p></section>`;
}
function vCompare(){
  const f = S.f.cmp, list = S.compare.slice().sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const rowOf = d => { let E = null; try { E = cmpEval(cmpSaved(d)); } catch (e) { console.error(e); } const st2 = d.status === 'applied' ? 'ok' : E ? E.rec.st : 'idle';
    const pick = d.status === 'applied' ? `Applied: ${((d.plans || []).find(p => p.id === d.chosen) || {}).name || 'a plan'}` : E && E.best && E.rec.st !== 'bad' ? `Best: ${E.best.p.name}` : E && E.rec.st === 'bad' ? 'None for now' : 'No prices yet';
    const del = S.confirmCmpD === d.id;
    return `<div class="cmprow"><button type="button" class="ios-row" data-act="cmpOpen" data-id="${esc(d.id)}"><span class="dot ${st2}"></span><span class="txt">${esc(d.name || 'Comparison')}<small>${esc(CMP_KIND[d.kind] || 'Subscription')} · ${(d.plans || []).length} ${d.kind === 'energy' ? 'offer' : 'plan'}${(d.plans || []).length === 1 ? '' : 's'}${d.status === 'applied' && d.applied ? ` · applied ${dshort(pd(d.applied.on))}` : ''}</small><span class="ios-pill ${st2} cmppick">${esc(String(pick).slice(0, 30))}</span></span><span class="end">${ico('chev')}</span></button>${S.canWrite ? `<button type="button" class="cmpdel${del ? ' on' : ''}" data-act="cmpDel" data-id="${esc(d.id)}" aria-label="Delete the comparison ${esc(d.name || '')}">${del ? 'Delete' : ico('trash')}</button>` : ''}</div>${del ? `<p class="cmpdelnote">${esc(cmpDelNote(d))}</p>` : ''}`; };
  const intro = `<section class="panel"><header><h2>Compare plans</h2></header>
    <p class="mut fs90">A subscription, electricity, phone, broadband, insurance or gym: enter each plan and the page says which to take, from our real money.</p>
    ${S.canWrite ? '<div class="actions"><button class="btn strong" data-act="cmpNew">＋ New comparison</button></div>' : ''}
    ${list.length ? `<div class="ios-list">${list.map(rowOf).join('')}</div>${S.canWrite ? '<p class="mut fs85">The bin deletes a comparison you don’t need any more (tap it twice). A plan already applied stays as it is in Bills.</p>' : ''}` : '<p class="mut">No comparisons yet. Check a purchase has a “Compare plans” button too.</p>'}
    <p class="mut fs85"><b>Green:</b> take it. <b>Amber:</b> it fits, but it’s tight. <b>Red:</b> it breaks a rule, or no new bills for now. The answers follow the system as it changes. It isn’t in Rory’s report, and nothing changes until we both agree.</p></section>`;
  if (!f) return `<div class="stack">${intro}</div>`;
  const c = cmpFromForm(), E = cmpEval(c), kind = c.kind;
  const removable = activeBills().filter(b => monthlyEq(b) > 0 && b.id !== 'electricity');
  const today0 = kind === 'energy' ? (() => { const U = enUse(), T = EN().tariff; return `<p class="mut fs88">Priced with our real use: ${U.perDay.toFixed(1)} kWh a day (${Math.round(U.year).toLocaleString('en-IE')} kWh a year), ${Math.round(U.mix.day * 100)}% day, ${Math.round(U.mix.night * 100)}% night, ${Math.round(U.mix.peak * 100)}% peak, from the bills and readings. Now: ${esc(T.supplier || 'our tariff')}, about ${money(E ? E.now.monthly : 0)} a month${T.contractEnd ? `; the contract runs to ${dlong(pd(T.contractEnd))}` : ''}. Each offer is compared over its first 12 months, with its discount for as long as it lasts.</p>`; })()
    : `${removable.length ? pickList('pick:cmp', 'It would replace', 'cmpRm', removable.map(b => [b.id, b.name, monthlyEq(b), (f.rm || {})[b.id]])) : ''}<p class="mut fs85">Pick what it takes the place of; nothing if it’s new. Now: ${esc(E ? E.now.label : '')}${E && E.now.monthly > 0 ? `, ${money(E.now.monthly)} a month` : ''}.</p>`;
  const form = cmpFormPanel(f, c, kind, today0);
  const res = cmpAnswerPanel(E, c, kind);
  return `<div class="stack">${form}${res}</div>`;   // one comparison at a time: Close goes back to the list
}
async function cmpSave(quiet){
  const c = cmpFromForm(); if (!c) return null;
  if (!c.name) { S.err = c.kind === 'energy' ? 'Give the comparison a name.' : 'Give the comparison a name: the product.'; render(); return null; }
  if (!c.plans.length) { S.err = 'Add at least one plan.'; render(); return null; }
  if (!needDb()) return null;
  S.err = '';
  const at = new Date().toISOString(), id = c.id || ('cmp' + Date.now().toString(36)), out = {...cmpDoc(c), updatedAt: at, createdAt: c.createdAt || at};
  try { await S.db.doc('compare/' + id).set(out); S.f.cmp._id = id; if (!quiet){ toast('Comparison saved'); render(); } return id; } catch (e) { writeErr(e); return null; }
}
async function cmpApply(pid){
  if (!needDb()) return;
  const c0 = cmpFromForm(); if (!c0) return;
  const E0 = cmpEval(c0), r0 = E0 && E0.rows.find(x => x.p.id === pid);
  if (!r0 || r0.st === 'bad' || r0.st === 'idle'){ toast('This plan doesn’t pass the test, so it can’t be applied.'); return; }
  if (c0.applied){ toast('Undo the plan applied before choosing another.'); return; }
  { const D = cmpDecision(c0, E0);
    if (!D.R || D.R.plan !== pid || D.stale || !D.yes){ toast('Ask Rory first: a plan is applied only after his yes.'); return; }
    if (!D.ready){ toast(`Rory said yes. It can be applied from ${cmpWhen(new Date(D.waitTill))}.`); return; } }
  if (S.confirmCmp !== pid){ S.confirmCmp = pid; render(); return; } S.confirmCmp = null;
  const id = await cmpSave(true); if (!id) return;
  const c = {...cmpFromForm(), id}, E = cmpEval(c), r = E.rows.find(x => x.p.id === pid), p = r.p;
  const at = new Date().toISOString(), t = iso(today()), start = c.start, applied = {at, on: t, plan: pid, start, replaced: []};
  try {
    let what = '';
    if (c.kind === 'energy'){
      const T0 = EN().tariff, months = Math.round(num(p.lock)) || 12;
      const T1 = {...T0, supplier: p.name, standing: num(p.standing), day: num(p.day), night: num(p.night), peak: num(p.peak), discount: num(p.disc), contractEnd: iso(addMonthsClamp(pd(start), months)), from: start};
      if (start <= t){ applied.tariffWas = {...((S.energy || {}).tariff || T0)}; if (!await enWrite({tariff: T1})) return; }
      else { applied.tariffNext = true; if (!await enWrite({tariffNext: T1})) return; }   // a switch on a later date: the forecast uses the new rates from that day
      what = `electricity moves to ${p.name} from ${dlong(pd(start))} (about ${money(r.k.monthly)} a month over the first 12 months, against ${money(E.now.monthly)} now; contract to ${dlong(pd(T1.contractEnd))})`;
    } else {
      const first = r.first, yearly = r.yearly, price = num(p.price), notes = [`Chosen in Compare on ${dshort(today())}`];
      if (r.k.promo) notes.push(`promo ${money(r.k.promo.price)}${yearly ? ' the first year' : ` for ${r.k.promo.months} months`}`);
      if (num(p.trial) > 0) notes.push(`free trial until ${dshort(first)}`);
      if (num(p.lock) > 0) notes.push(`tied in for ${num(p.lock)} months`);
      const nb = {name: `${c.name} · ${p.name}`, amount: price, freq: yearly ? 'annual' : 'monthly', account: c.account, kind: 'debit', vault: yearly, active: true, variable: false, startsOn: iso(first), note: notes.join('; '), cat: autoCat(c.name) || autoCat(p.name) || 'Other', catBy: 'auto', createdAt: at, updatedAt: at};
      if (yearly){ nb.anchor = iso(first); nb.saved = 0; nb.savedOn = t; } else nb.dueDay = first.getDate();
      const bid = 'cmp' + Date.now().toString(36);
      await S.db.doc('bills/' + bid).set(nb); applied.billId = bid;
      for (const rid of c.replaces){ const b = S.bills.find(x => x.id === rid); if (!b) continue; applied.replaced.push({id: rid, name: b.name, endsOn: b.endsOn || null});
        await S.db.doc('bills/' + rid).update({endsOn: start, updatedAt: at}); }
      if (num(p.trial) > 0) applied.trialEnds = iso(first);
      what = `${nb.name} at ${yearly ? `${money(price)} a year` : `${money(price)} a month`} (${ACC[c.account]?.short || c.account}), first charge ${dlong(first)}${applied.replaced.length ? `, replacing ${applied.replaced.map(x => x.name).join(' and ')} (they end on ${dlong(pd(start))})` : ''}`;
    }
    await S.db.doc('compare/' + id).set({...cmpDoc(c), status: 'applied', chosen: pid, applied, updatedAt: at, createdAt: c.createdAt || at});
    const RY = cmpRory(c) || {}, costTxt = r.diff < -.005 ? `saves ${money(-r.diff)} a month` : r.diff > .005 ? `${money(r.diff)} a month more` : 'same cost';
    await logChange('decision', `Agreed by Thiago and Rory (Compare, ${c.name}; Rory’s yes, from his account, ${RY.answeredAt ? cmpWhen(new Date(RY.answeredAt)) : ''}${RY.said ? `: “${RY.said}”` : ''}): ${what}. ${costTxt.replace(/^./, x => x.toUpperCase())}. Income promised ${pctTxt(E.before.pct)} → ${pctTxt(r.cAfter.pct)}.`, {cmp: id, step: 'apply', rory: 'yes', short: `Applied: ${c.name} · ${p.name} (${costTxt})`});
    toast('Applied'); render();
  } catch (e) { writeErr(e); }
}
async function cmpUnapply(c, why){   // takes back everything an applied plan did
  const a = c.applied || {}, at = new Date().toISOString();
  if (a.tariffWas) await enWrite({tariff: a.tariffWas, tariffNext: null});
  else if (a.tariffNext) await enWrite({tariffNext: null});
  if (a.billId){ const b = S.bills.find(x => x.id === a.billId); if (b){ if ((b.history || []).length) await S.db.doc('bills/' + b.id).update({endsOn: iso(today()), updatedAt: at}); else await S.db.doc('bills/' + b.id).delete(); } }
  for (const x of a.replaced || []) if (S.bills.some(b => b.id === x.id)) await S.db.doc('bills/' + x.id).update({endsOn: x.endsOn || null, updatedAt: at});
  const plan = ((c.plans || []).find(p => p.id === a.plan) || {}).name || '';
  await S.db.doc('compare/' + c.id).set({...cmpDoc(c), status: 'open', chosen: null, applied: null, rory: null, updatedAt: at, createdAt: c.createdAt || at});
  await logChange('decision', `${why} (Compare, ${c.name}${plan ? `: ${plan}` : ''}): ${a.tariffWas ? `the electricity tariff is back to ${a.tariffWas.supplier || 'what it was'}` : a.tariffNext ? 'the electricity switch is off' : 'the new bill is removed'}${(a.replaced || []).length ? `, and ${a.replaced.map(x => x.name).join(' and ')} ${a.replaced.length > 1 ? 'are' : 'is'} back as before` : ''}.`);
}
async function cmpUndo(id){
  const c = S.compare.find(x => x.id === id); if (!c || !c.applied || !needDb()) return;
  if (S.confirmCmpU !== id){ S.confirmCmpU = id; toast('Click again to undo it.'); render(); return; } S.confirmCmpU = null;
  try { await cmpUnapply(c, 'Undone'); if (S.f.cmp && S.f.cmp._id === id) cmpFormFrom({...c, status: 'open', chosen: null, applied: null}); toast('Undone'); render(); } catch (e) { writeErr(e); }
}
async function cmpTrialBill(id){   // a trial cancelled after its comparison was deleted: the bill is paused, what it replaced comes back
  const b = S.bills.find(x => x.id === id); if (!b || !needDb()) return;
  const at = new Date().toISOString();
  try {
    await S.db.doc('bills/' + b.id).update({active: false, updatedAt: at});
    for (const x of b.trialReplaced || []) if (S.bills.some(y => y.id === x.id)) await S.db.doc('bills/' + x.id).update({endsOn: x.endsOn || null, updatedAt: at});
    await logChange('bill', `Free trial cancelled before the first charge: ${b.name} paused${(b.trialReplaced || []).length ? `, and ${b.trialReplaced.map(x => x.name).join(' and ')} back as before` : ''}.`, {tell: 'decided'});
    toast('Trial cancelled'); render();
  } catch (e) { writeErr(e); }
}
async function cmpTrialCancel(id){
  const c = S.compare.find(x => x.id === id); if (!c || !c.applied || !needDb()) return;
  try { await cmpUnapply(c, 'Free trial cancelled before the first charge'); toast('Trial cancelled: the bill is gone'); render(); } catch (e) { writeErr(e); }
}
const cmpPlanName = c => (((c.plans || []).find(p => p.id === (c.applied || {}).plan)) || {}).name || 'the plan';
function cmpDelNote(c){   // what deleting it does, said before the second tap
  const a = c.applied, first = 'Tap Delete again to remove this comparison.';
  if (!a) return `${first} Nothing else changes.`;
  if (!a.billId) return `${first} The electricity switch it applied stays; Money → Electricity can cancel it.`;
  if (!S.bills.some(b => b.id === a.billId)) return `${first} Its ${cmpPlanName(c)} bill isn’t in Bills any more, so nothing else changes.`;
  const rep = (a.replaced || []).filter(x => S.bills.some(b => b.id === x.id));
  return `${first} What was applied stays: the ${cmpPlanName(c)} bill${rep.length ? `, and ${rep.map(x => x.name).join(' and ')} stay${rep.length === 1 ? 's' : ''} ended` : ''}. Change them later in Money → Bills; Undo is no longer offered here.`;
}
async function cmpDel(id){   // deletes a comparison we don't need any more; a plan already applied stays as it is
  id = id || (S.f.cmp && S.f.cmp._id); const c = S.compare.find(x => x.id === id); if (!c || !needDb()) return;
  if (S.confirmCmpD !== id){ S.confirmCmpD = id; render(); return; } S.confirmCmpD = null;
  const a = c.applied, at = new Date().toISOString();
  try {
    if (a && a.trialEnds && a.billId){ const b = S.bills.find(x => x.id === a.billId); if (b && !(b.history || []).length) await S.db.doc('bills/' + b.id).update({trialEnds: a.trialEnds, trialOf: c.name, trialReplaced: a.replaced || [], updatedAt: at}); }   // the free-trial reminder lives on with the bill
    await S.db.doc('compare/' + id).delete();
    if (S.f.cmp && S.f.cmp._id === id) S.f.cmp = null;
    await logChange('settings', `Comparison deleted: ${c.name || 'a comparison'}${a ? ` (the ${cmpPlanName(c)} plan applied on ${dshort(pd(a.on))} stays as it is${a.tariffNext ? '; the electricity switch stays too, and Money → Electricity can cancel it' : ''})` : ''}${c.rory && c.rory.asked && !c.rory.answer ? '; the question to Rory is withdrawn' : ''}.`);
    toast('Comparison deleted'); render();
  } catch (e) { writeErr(e); }
}
function cmpHealth(add){   // for the self-check: comparisons that point at things that aren't there any more
  for (const c of S.compare){
    const nm = c.name || 'A comparison';
    if (!(c.plans || []).length) add('idle', 'Compare', `${nm}: no plans in it. Add one, or delete the comparison.`);
    const a = c.applied; if (!a) continue;
    if (a.billId && !S.bills.some(b => b.id === a.billId)) add('warn', 'Compare', `${nm}: the ${cmpPlanName(c)} plan was applied, but its bill isn’t in Bills any more. If you don’t need the comparison, delete it in Plan → Compare (the bin).`);
    if (a.tariffNext && !(S.energy || {}).tariffNext && !(EN().tariff.from === a.start)) add('warn', 'Compare', `${nm}: the electricity switch it applied isn’t set any more. Undo it, or delete the comparison.`);
  }
  for (const c of S.compare){ const R = c.rory; if (R && R.asked && !c.applied && !(c.plans || []).some(p => p.id === R.plan)) add('idle', 'Compare', `${c.name || 'A comparison'}: Rory was asked about a plan that isn’t in it any more. Ask him again.`); }
  const nx = (S.energy || {}).tariffNext; if (nx && !pd(nx.from)) add('bad', 'Electricity', 'A supplier switch is saved with no date. Cancel it in Money → Electricity.');
}
function cmpTrialTodo(t, d, name, b, act, id){   // a free trial ending in the next 5 days, before it turns into a bill
  const dl = dayDiff(t, d); if (dl < 0 || dl > 5) return null;
  return {st: 'warn', txt: `Free trial: ${name} ends ${dl === 0 ? 'today' : `${fWD.format(d)} ${dshort(d)}`}. If we don’t want it, cancel it with them before then and tap “We cancelled it”. If nobody cancels, ${b.name} stays as a ${money(b.amount)} bill.`, act, id, btn: 'We cancelled it'};
}
function cmpRoryTodo(c){   // the decision with Rory: waiting for him, his yes, and the 48 hours
  const R = cmpRory(c); if (c.applied || !R || !R.asked) return null;
  if (!R.answer) return {st: 'idle', txt: `Waiting for Rory’s answer about ${c.name} · ${R.planName}. He answers in his own app; it shows here as soon as he does.`, to: 'compare', btn: 'Open'};
  if (R.answer !== 'yes') return null;
  const till = R.diff > .005 ? Date.parse(R.asked) + CMP_WAIT_H * 3600e3 : 0;
  return {st: 'idle', txt: Date.now() < till ? `Rory said yes to ${c.name} · ${R.planName}. It can be applied from ${cmpWhen(new Date(till))}: 48 hours to sleep on it.` : `Rory said yes to ${c.name} · ${R.planName}: apply it in Plan → Compare when you’re ready.`, to: 'compare', btn: 'Open'};
}
function cmpAloneTodo(t){   // bills changed this week without Rory: they're in his report
  const alone = weekDecisions(weekStartOf(t)).filter(x => x.kind !== 'decision' && x.rory === 'no'); if (!alone.length) return null;
  return {st: 'warn', txt: `This week you changed ${alone.length === 1 ? 'a bill' : `${alone.length} bills`} without Rory (${alone.map(x => String(x.short || x.text).split(':')[0].replace(/^Added |^Removed /, '')).slice(0, 3).join(', ')}). It’s in his report: talk to him about ${alone.length === 1 ? 'it' : 'them'}.`, to: 'week', btn: 'Report'};
}
function cmpTodos(){   // free trials about to turn into bills, and the decisions with Rory
  const t = today(), open = b => b && b.active !== false && !(b.history || []).length;
  const trials = S.compare.filter(c => c.applied && c.applied.trialEnds).map(c => { const d = pd(c.applied.trialEnds), b = S.bills.find(x => x.id === c.applied.billId); return d && open(b) ? cmpTrialTodo(t, d, c.name, b, 'cmpTrialCancel', c.id) : null; });
  const orphans = S.bills.filter(b => pd(b.trialEnds) && open(b) && !S.compare.some(c => c.applied && c.applied.billId === b.id)).map(b => cmpTrialTodo(t, pd(b.trialEnds), b.trialOf || b.name, b, 'cmpTrialBill', b.id));   // the same reminder when the comparison itself was deleted
  return [...trials, ...S.compare.map(cmpRoryTodo), cmpAloneTodo(t), ...orphans].filter(Boolean);
}
