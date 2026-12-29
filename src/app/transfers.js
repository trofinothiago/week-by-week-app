/* ==== the week's transfers, money moved or added by hand, transfers to Brazil ==== */
function transferSteps(){
  const s = st(), fl = flow();
  const ws = num(s.weekStart ?? 1), ord = d => (d - ws + 7) % 7;
  const wkly = ['rory', 'thiago'].filter(w => payFreq(w) === 'weekly' && has(s[WHO_INC[w].day])).map(w => num(s[WHO_INC[w].day]));
  const dR = hasPayday('rory') ? payText('rory') : null, dT = hasPayday('thiago') ? payText('thiago') : null;
  const later = wkly.length ? DAYS[wkly.sort((a, b) => ord(b) - ord(a))[0]] : 'Friday';
  const wsNow = weekStartOf(today()), pR = payDate('rory', wsNow), pT = payDate('thiago', wsNow), cpNow = cardPayday(wsNow);
  const moved = p2 => p2 && p2.moved ? ` (this week ${fWD.format(p2.d)} ${dshort(p2.d)}: ${p2.why})` : '';
  const after = (anyNotWeekly() ? `Every ${later}, from what the Joint account holds` : later ? `${later}, once both have arrived` : 'Once both paydays have arrived') + ((pR && pR.moved) || (pT && pT.moved) ? ` (this week ${fWD.format(cpNow)} ${dshort(cpNow)})` : '');
  return [
    {id:'rory', from:"Rory's personal", fc:'personal', to:'Joint account', tc:'joint', amount: toJointPay('rory'), when: dR ? `${dR} · Rory’s payday${moved(pR)}` : 'Rory’s payday', note:`Rory keeps ${money(keepPay('rory'))} ${PER_PAY[payFreq('rory')]} for his pension, LeapCard and personal room. Everything else goes to the Joint account.${payFreq('rory') !== 'weekly' ? ` About ${money(toJointWeekly('rory'))} a week: the Joint account spreads it over the weeks in between.` : ''}`},
    {id:'thiago', from:"Thiago's personal", fc:'personal', to:'Joint account', tc:'joint', amount: toJointPay('thiago'), when: dT ? `${dT} · Thiago’s payday${moved(pT)}` : 'Thiago’s payday', note: `${keepPay('thiago') ? `Thiago keeps ${money(keepPay('thiago'))} ${PER_PAY[payFreq('thiago')]}. Everything else goes to the Joint account.` : `The whole ${incType('thiago') === 'welfare' ? 'benefit' : incType('thiago') === 'salary' ? 'pay' : 'income'} goes to the Joint account.`}${payFreq('thiago') !== 'weekly' ? ` About ${money(toJointWeekly('thiago'))} a week: the Joint account spreads it over the weeks in between.` : ''}`},
    {id:'bills', from:'Joint account', fc:'joint', to:'Bills Pocket', tc:'bills', amount: fl.tB, when: after, note: fl.needBills ? `Covers ${money(fl.needBills)} a week of the bills in the system. ${fl.bufBills >= 0 ? (st().holdBills ? `The other ${money(fl.bufBills)} is kept as a reserve for bills not in the system yet.` : `Buffer ${money(fl.bufBills)}.`) : `Short by ${money(-fl.bufBills)}: raise this transfer in Settings.`}` : 'Covers the direct debits. Add bills to see what it needs.'},
    ...(vaultOne() && fl.vaults.length ? [{id:'vaults', from:'Joint account', fc:'joint', to:`Vault · ${VAULT_ONE}`, tc:'bills', amount: fl.tV, when: after, note:`One Vault for every bill that doesn’t come monthly: ${fl.vaults.map(v => `${v.b.name} ${money(v.weekly)}`).join(', ')}.${fl.vaults.some(v => v.vs.behind) ? ' Some are catching up, so this drops later.' : ''}`}] : []),
    ...(vaultOne() ? [] : fl.vaults).map(v => ({id:'vault-' + v.b.id, from:'Joint account', fc:'joint', to:`Vault · ${v.b.name}`, tc:'bills', amount: v.weekly, when: after, note:`${money(v.b.amount)} ${freqText(v.b).toLowerCase()}, next due ${dlong(nextDue(v.b)) || 'not set'}. ${v.vs.behind ? `Catch-up amount so it’s ready in time; after this bill it drops to ${money(v.vs.normal)}.` : 'Rounded up to whole euros so the Vault is always ready.'}`})),
    ...(fl.tE > 0 ? [{id:'ef', from:'Joint account', fc:'joint', to:'Emergency fund', tc:'pocket', amount: fl.tE, when: after, note:`Savings for real emergencies only${(S.plan || {}).efWhere ? `, kept in ${(S.plan || {}).efWhere}` : ''}. Plan shows how far it has to go.`}] : []),
    {id:'aib', from:'Joint account (Revolut)', fc:'joint', to:'AIB savings', tc:'pocket', amount: fl.tC, when: after, note:'Bank transfer from Revolut to the AIB savings account (to its IBAN).'},
    {id:'card', from:'AIB savings', fc:'pocket', to:'AIB credit card', tc:'card', amount: null, when: (() => { const cc = cardCycles(); const nd = cc ? cc.list.map(x => x.D).filter(d => d && d >= today()).sort((a, b) => a - b)[0] : null; return nd ? `When the money lands in AIB · next payment due ${fWD.format(nd)} ${dshort(nd)}` : 'When the money lands in AIB'; })(), note:'Pay the AIB credit card from the savings account in the AIB app. Then do the money check in Week, which logs the new card balance.'}
  ];
}
function dueMoves(from, days){
  const z = addDays(from, days), out = [];
  for (const b of activeBills()){
    const abroad = b.account === 'nubank', toCard = b.account === 'card';
    if (!b.vault && !abroad) continue;
    for (const d of occurrences(b, from, addDays(z, 4))){
      const sendBy = vaultOutDay(b, d);
      if (sendBy < from || sendBy > z) continue;
      out.push({id: `due-${b.id}-${iso(d)}`, b, due: d, sendBy, abroad, toCard, w: iso(weekStartOf(sendBy)),
        from: b.vault ? vaultLabel(b) : 'Joint account', to: abroad ? 'Wise → Nubank' : toCard ? 'AIB savings → AIB card' : (b.account === 'joint' ? 'Joint account' : 'Bills Pocket'), amount: b.vault ? vaultAmt(b, d) : occAmount(b, d)});
    }
  }
  return out.sort((x, y) => x.sendBy - y.sendBy);
}
function entryWeeks(list, rows){   // a list that only grows (purchases, the card log, moves, readings, money checks, Wise, History): one short line per entry like Pay's "Done this week", a tap opens its detail and Delete. This month by week (this week open); each earlier month of this year folded into one line; each earlier year folded into one line with its months inside. Every fold shows its count (and total when rows carry sum); its lines are drawn when it's opened, so a long list costs nothing while it's folded. rows: {id, d, sum, draw: () => ({what, amt, body})}
  const t = today(), now = iso(weekStartOf(t)), cut = weekStartOf(monthStart(t)), y0 = t.getFullYear(), open = (k, d) => (S.eOpen || {})[k] ?? d;
  const group = (arr, key) => { const by = {}; for (const r of arr) (by[key(r)] ||= []).push(r); return Object.keys(by).sort().reverse().map(k => [k, by[k]]); };
  const lines = arr => arr.map(r => { const ek = `${list}:line:${r.id}`, x = r.draw();
    return `<details class="eline" data-fold="${ek}"${open(ek, false) ? ' open' : ''}><summary><span>${dshort(r.d)} · ${x.what}</span><span class="mono">${x.amt || ''}</span></summary><div class="ebody">${x.body}</div></details>`; }).join('');
  const fold = (k, label, arr, inner, dflt) => { const wk = `${list}:${k}`, tot = arr.reduce((a, r) => a + (r.sum || 0), 0), on = open(wk, dflt);
    return `<details class="eweek" data-fold="${wk}"${on ? ' open' : ' data-later'}><summary>${label} <span class="mut fw4">· ${arr.length}${arr.some(r => r.sum != null) ? ` · ${money(tot)}` : ''}</span></summary>${on ? inner(arr) : ''}</details>`; };
  const months = arr => group(arr, r => iso(r.d).slice(0, 7)).map(([k, a]) => fold(k, fMon.format(pd(`${k}-01`)), a, lines, false)).join('');
  const dated = rows.filter(r => r.d), older = dated.filter(r => r.d < cut);
  return `<div class="elist" data-list="${list}">${group(dated.filter(r => r.d >= cut), r => iso(weekStartOf(r.d))).map(([k, a]) => fold(k, weekLabel(pd(k)), a, lines, k === now)).join('')}${months(older.filter(r => r.d.getFullYear() === y0))}${group(older.filter(r => r.d.getFullYear() < y0), r => String(r.d.getFullYear())).map(([k, a]) => fold(k, k, a, months, false)).join('')}</div>`;
}
/* ---------- what was really transferred (when a week doesn't follow the plan) ---------- */
const STEP_IN = {rory: 'Rory', thiago: 'Thiago'};
const weekAmounts = wsI => (S.weeks[wsI] || {}).amounts || {};
function weekAdj(ws){
  const wsI = typeof ws === 'string' ? ws : iso(ws), am = weekAmounts(wsI), rows = [];
  let inD = 0, outD = 0;
  for (const [id, v] of Object.entries(am)){
    if (!v || !has(v.a)) continue;
    const a = num(v.a), p = num(v.p), d = Math.round((a - p) * 100) / 100; if (Math.abs(d) < 0.005) continue;
    const name = v.n || id, inc = !!STEP_IN[id];
    if (inc) inD += d; else outD += d;
    const m = money(Math.abs(d));
    let fx;
    if (inc) fx = d > 0 ? `${STEP_IN[id]} sent ${m} more than planned: the Joint account has ${m} more this week, and ${STEP_IN[id]} kept ${m} less for himself.` : `${STEP_IN[id]} sent ${m} less than planned: ${m} less in the Joint account this week.`;
    else if (id === 'bills') fx = d > 0 ? `${m} more to the Bills Pocket: extra buffer for the direct debits, and ${m} less stays in the Joint account.` : `${m} less to the Bills Pocket. Check it still covers this week’s direct debits; ${m} more stays in the Joint account.`;
    else if (id === 'vaults') fx = d > 0 ? `${VAULT_ONE} got ${m} more than planned, so the bills’ weekly amounts drop a little from next week.` : `${VAULT_ONE} got ${m} less than planned; the bills catch up over the coming weeks.`;
    else if (id.startsWith('vault-')) fx = d > 0 ? `${name} is ${m} ahead, so its weekly amount drops a little from next week.` : `${name} is ${m} behind; it catches up over the coming weeks.`;
    else if (id === 'ef') fx = d > 0 ? `The emergency fund got ${m} more than planned.` : `The emergency fund got ${m} less than planned.`;
    else if (id === 'aib') fx = d > 0 ? `${m} more towards the card: it gets paid off a little sooner.` : `${m} less for the card this week, so the payment from AIB savings may come up short.`;
    else fx = d > 0 ? `${m} more than planned.` : `${m} less than planned.`;
    rows.push({id, name, a, p, d, inc, fx});
  }
  return {rows, joint: Math.round((inD - outD) * 100) / 100, any: rows.length > 0};
}
function adjPanel(ws){
  const A = weekAdj(ws); if (!A.any) return '';
  const j = A.joint;
  return `<div class="adjbox"><h3>This week didn’t follow the plan exactly</h3>
    <ul class="adjlist">${A.rows.map(r => `<li><span><b>${esc(r.name)}</b>: ${money(r.a)} instead of ${money(r.p)} <span class="chip ${r.d > 0 ? 'ok' : 'warn'}">${r.d > 0 ? '+' : '−'}${money(Math.abs(r.d))}</span></span><small>${esc(r.fx)}</small></li>`).join('')}</ul>
    <p><b>Overall:</b> ${Math.abs(j) < 0.005 ? 'what came in and what went out balance each other, so the free money this week is the same.' : `the Joint account has <b>${j > 0 ? '+' : '−'}${money(Math.abs(j))}</b> this week compared with the plan, so the free money left is ${j > 0 ? 'higher' : 'lower'} by the same amount.`} The money check, the Vaults, the emergency fund and the report all use the real amounts.</p></div>`;
}
const weekSaving = {};   // each week still on its way to the server, as last tapped
async function weekSet(wsI, body){   // show it straight away and keep it until it's saved, so quick taps never overwrite each other, however slow the connection
  const x = weekSaving[wsI] = {...body, id: wsI}, old = S.weeks[wsI], last = () => weekSaving[wsI] === x; S.weeks = {...S.weeks, [wsI]: x};
  try { await S.db.doc('weeks/' + wsI).set(body); }
  catch (e) { if (last()){ S.weeks = {...S.weeks, [wsI]: old}; if (!old) delete S.weeks[wsI]; } throw e; }
  finally { if (last()) delete weekSaving[wsI]; }
}
function stampTicks(prev, body){   // when each transfer was confirmed, and how the Vault money was split that week
  const was = prev.transfers || {}, now = body.transfers || {}, at = {...(prev.transfersAt || {})}, stamp = new Date().toISOString();
  for (const [k, v] of Object.entries(now)){ if (v && !was[k]) at[k] = stamp; if (!v) delete at[k]; }
  body.transfersAt = at;
  if (!body.vaultSplit && Object.keys(now).some(k => now[k] && !was[k] && (k === 'vaults' || k.startsWith('vault-')))) body.vaultSplit = Object.fromEntries(flow().vaults.map(v => [v.b.id, v.weekly]));
  return body;
}
function stepLabel(k, wsI){
  const w = S.weeks[wsI] || {}, am = (w.amounts || {})[k];
  const x = transferSteps().find(y => y.id === k); if (x) return `${x.from} → ${x.to}${x.amount != null ? ` ${money(am && has(am.a) ? num(am.a) : x.amount)}` : ''}`;
  const m = dueMoves(addDays(pd(wsI), -7), 21).find(y => y.id === k); if (m) return `${m.from} → ${m.to} ${money(m.amount)} for ${m.b.name}`;
  if (k.startsWith('stmt-')) return `AIB card statement of ${dshort(pd(k.slice(5)))}: minimum payment covered`;
  return k;
}
async function weekUpdate(wsI, patch, quiet){
  if (!needDb()) return;
  {   // the card money is one thing: ticking AIB savings or the card logs the week's card payment; unticking removes it
    const tp = patch.transfers || {}, keys = ['aib', 'card'].filter(k => k in tp);
    if (keys.length){
      const on = keys.some(k => tp[k]), rest = {...tp}; keys.forEach(k => delete rest[k]);
      const p2 = {...patch, transfers: rest};
      if (Object.keys(rest).length || Object.keys(p2).some(k => k !== 'transfers')) await weekUpdate(wsI, p2, quiet);
      if (on){
        const p = weekCardPay(wsI), t0 = (S.weeks[wsI] || {}).transfers || {};
        if (p){ if (!t0.aib || !t0.card) await cardWkSave(wsI, p.amount); }
        else if (cardWkDefault(wsI) > 0) await cardWkSave(wsI, null);
        else toast('Set the weekly card payment in Settings first.');
      }
      else await cardWkDel(wsI);
      return;
    }
  }
  const cur = S.weeks[wsI] || {};
  const body = {...cur, ...patch, transfers: {...(cur.transfers || {}), ...(patch.transfers || {})}, updatedAt: new Date().toISOString()};
  delete body.id; stampTicks(cur, body);
  try {
    await weekSet(wsI, body);
    for (const [k, v] of Object.entries(patch.transfers || {})) if (!v && (cur.transfers || {})[k]) for (const m of stepExtras(wsI, k)) await moveDel(m.id);   // what went out in the same transfer comes back with it
    if (!quiet && patch.transfers) for (const [k, v] of Object.entries(patch.transfers)) if (!!v !== !!(cur.transfers || {})[k]) await logChange('transfer', `${v ? 'Done' : 'Undone'}: ${stepLabel(k, wsI)} (week of ${weekLabel(pd(wsI))})`);
  } catch (e) { writeErr(e); }
}
async function tickKey(wsI, k, v){ await weekUpdate(wsI, {transfers: {[k]: v}}); toast(v ? 'Done' : 'Undone'); render(); }
async function stepSave(wsI, id, quick){
  const x = transferSteps().find(y => y.id === id); if (!x || !needDb()) return;
  if (id === 'aib' || id === 'card'){   // the money for the card is the card payment: one entry, everywhere
    const raw = quick ? '' : String((S.f.amt || {})[`${wsI}.${id}`] ?? '').trim();
    await cardWkSave(wsI, raw ? raw : null); if (S.f.amt) delete S.f.amt[`${wsI}.${id}`]; S.payOpen = null; render(); return;
  }
  const cur = S.weeks[wsI] || {}, am = {...(cur.amounts || {})}, tr = {...(cur.transfers || {}), [id]: true};
  const key = `${wsI}.${id}`, raw = quick ? '' : String((S.f.amt || {})[key] ?? '').trim();
  const name = id === 'rory' ? 'Rory → Joint' : id === 'thiago' ? 'Thiago → Joint' : x.to;
  const p = am[id] ? num(am[id].p) : Math.round(num(x.amount) * 100) / 100;
  let txt;
  if (raw){
    const a = Math.round(num(raw) * 100) / 100; if (!(a >= 0)){ toast('Type the amount really sent.'); return; }
    if (Math.abs(a - p) >= .005) am[id] = {a, p, n: name}; else delete am[id];
    txt = `${name}: ${money(a)} sent${Math.abs(a - p) >= .005 ? ` instead of the planned ${money(p)} (${a >= p ? '+' : '−'}${money(Math.abs(a - p))})` : ''}`;
  } else { delete am[id]; txt = `${name}: ${money(p)} sent, as planned`; }
  const body = {...cur, amounts: am, transfers: tr, updatedAt: new Date().toISOString()}; delete body.id; stampTicks(cur, body);
  try { await weekSet(wsI, body); await logChange('transfer', `Week of ${weekLabel(pd(wsI))}: ${txt}`); if (S.f.amt) delete S.f.amt[key]; S.payOpen = null; toast('Done'); render(); } catch (e) { writeErr(e); }
}
const xRoute = (from, to, col) => `<div class="route"><span>${esc(from)}</span><span><span aria-hidden="true">→</span> <span class="acc c-${col}">${esc(to)}</span></span></div>`;   // where the money leaves, and under it where it goes
function transfersPanel(ws){
  const fl = flow(), steps = stepsFor(ws), wsI = iso(ws), tr = (S.weeks[wsI] || {}).transfers || {}, am = weekAmounts(wsI), done = steps.filter(x => tr[x.id]).length;
  const list = `<ol class="xsteps">${steps.map(x => `<li class="xstep${tr[x.id] ? ' done' : ''}">
      ${xRoute(x.from, x.to, x.tc)}
      <div class="amt">${(() => { const r = am[x.id], cp = x.id === 'card' ? weekCardPay(wsI) : null; return x.id === 'card' ? (cp ? `${money(cp.amount)}${Math.abs(num(cp.amount) - woCardFor(ws)) >= .005 ? `<small class="planned">plan ${money(woCardFor(ws))}</small>` : ''}` : '<span class="mut fs90">Not logged</span>') : x.amount == null ? 'Balance' : r && has(r.a) && Math.abs(num(r.a) - num(r.p)) >= .005 ? `${money(r.a)}<small class="planned">plan ${money(r.p)}</small>` : x.amount > 0 ? money(x.amount) : '<span class="mut fs90">Not set</span>'; })()}</div>
      <div class="when">${esc(x.when)}</div>
      <div class="xdone"><label class="chk"><input type="checkbox" data-act="wkToggle" data-w="${wsI}" data-k="${esc(x.id)}"${tr[x.id] ? ' checked' : ''}${S.canWrite ? '' : ' disabled'}> Done</label>${x.amount != null && S.canWrite ? `<label class="realamt">Sent <input id="f_amt_${wsI}_${esc(x.id)}" data-f="amt.${wsI}.${esc(x.id)}" inputmode="decimal" placeholder="${esc(String(x.amount.toFixed(2)))}" value="${esc((S.f.amt || {})[`${wsI}.${x.id}`] ?? (am[x.id] && has(am[x.id].a) ? String(am[x.id].a) : ''))}"></label>` : ''}</div>
      ${x.id === 'card' ? cardPayStep(wsI) : ''}
    </li>`).join('')}</ol>`;
  const mv = dueMoves(ws, 27);
  const moves = mv.length ? `<h3>Money to move before a bill</h3><ul class="xsteps nonum">${mv.map(m => `<li class="xstep${moveDone(m) ? ' done' : ''}">
      ${xRoute(m.from, m.to, m.abroad ? 'personal' : 'bills')}
      <div class="amt">${money(m.amount)}</div>
      <div class="when">Send by ${fWD.format(m.sendBy)} ${dshort(m.sendBy)} · ${esc(m.b.name)} due ${dshort(m.due)}</div>
      <div class="note">${m.toCard ? 'Charged straight to the card: send the Vault money to AIB savings and pay it off the card.' : m.abroad ? `Wise converts it to reais${m.b.brlAmount ? ` (the bill is ${reais(m.b.brlAmount)})` : ''}. Then log it in Money → Transfers.` : 'Move it the day before, so the direct debit finds the money.'}</div>
      <label class="chk"><input type="checkbox" data-act="wkToggle" data-k="${esc(m.id)}" data-w="${m.w}"${moveDone(m) ? ' checked' : ''}${S.canWrite ? '' : ' disabled'}> Done</label></li>`).join('')}</ul>` : '';
  return `<section class="panel"><header><h2><span class="stepn">1</span> Transfers</h2><span class="chip ${done === steps.length ? 'ok' : done ? 'warn' : 'idle'}">${done} of ${steps.length} done</span></header>
    ${fl.jointDay < 0 ? `<div class="banner"><b>The transfers add up to more than comes in</b>, by ${money(-fl.jointDay)} a week. Lower a transfer in Settings.</div>` : ''}
    ${adjPanel(ws)}
    ${iso(ws) === iso(weekStartOf(today())) && S.canWrite ? '<p class="mut fs90">Each one shows in To do today on its day: confirm it there, with the real amount.</p>' : ''}
    <details><summary>See or change the transfers</summary><div class="stack mt4">${list}
    ${S.canWrite ? `<div class="actions"><button class="btn" data-act="amtSave" data-w="${wsI}">Save the real amounts</button><span class="mut fs85">Only when the amount wasn’t the planned one. Leave the others empty.</span></div>` : ''}
    ${moves}</div></details></section>`;
}
/* ---------- moving money between our accounts, by hand ---------- */
const MV_FROM = ['joint', 'bills', 'vaults', 'ef', 'aib', 'cash', 'thiago', 'rory', 'outside'];
const MV_TO = ['joint', 'bills', 'vaults', 'ef', 'aib', 'card', 'cash', 'thiago', 'rory'];
const POOL = ['joint', 'bills', 'vaults', 'ef', 'aib', 'card'];   // our shared money: moves inside it change nothing in total
function mvName(k){ return {joint: 'Joint account', bills: 'Bills Pocket', vaults: `Vault “${VAULT_ONE}”`, ef: PL().efWhere ? `Emergency fund (${PL().efWhere})` : 'Emergency fund', aib: 'AIB savings', card: 'AIB credit card (a payment)', cash: 'Cash at home (emergency fund)', thiago: 'Thiago’s personal account', rory: 'Rory’s personal account', outside: 'Outside (a sale, a gift, a bonus, a refund)'}[k] || k; }
const mvShort = k => ({joint: 'Joint', bills: 'Bills Pocket', vaults: 'Vault', ef: 'Emergency fund', aib: 'AIB savings', card: 'AIB card', cash: 'Cash at home', thiago: 'Thiago', rory: 'Rory', outside: 'Outside'}[k] || k);
const mvRoute = m => `${mvShort(m.from)} → ${mvShort(m.to)}`;
const inPool = k => POOL.includes(k);
const mvUndoBtn = m => S.canWrite ? `<button class="linkbtn" data-act="mvDel" data-id="${esc(m.id)}">${S.confirmMv === m.id ? 'Tap again to undo' : 'Undo'}</button>` : '';
const mvIn = m => !inPool(m.from) && inPool(m.to) && m.from !== 'cash';    // new money into our shared accounts
const mvOut = m => inPool(m.from) && !inPool(m.to) && m.to !== 'cash';   // shared money leaving to a personal account
const mvBreak = m => m.from === 'bills' ? 1 : m.from === 'vaults' && !m.bill ? 2 : 0;   // which rule a move broke, if any
function mvStep(f){   // the weekly transfer this move would be, when that step is planned that week and isn't done yet
  const id = STEP_OF[`${f.from}>${f.to}`]; if (!id || !pd(f.date) || !flow().configured) return null;
  const ws = weekStartOf(pd(f.date)), wsI = iso(ws), x = stepsFor(ws).find(y => y.id === id); if (!x) return null;
  if (id === 'card' || id === 'aib' ? weekCardPay(wsI) : ((S.weeks[wsI] || {}).transfers || {})[id]) return null;
  return {id, wsI, x};
}
const STEP_OF = {'rory>joint': 'rory', 'thiago>joint': 'thiago', 'joint>bills': 'bills', 'joint>vaults': 'vaults', 'joint>ef': 'ef', 'joint>aib': 'aib', 'aib>card': 'card'};
function mvRules(f){   // what a move means for our rules, said before it's saved
  const out = [];
  if (f.from === 'bills') out.push({st: 'bad', t: 'Rule 1: the Bills Pocket is never touched by hand. If you move it anyway, it’s logged and shows in Rory’s report.'});
  if (f.from === 'vaults' && !f.bill) out.push({st: 'bad', t: 'Rule 2: Vault money only leaves for the bill it was saved for. Pick the bill below, or it shows in Rory’s report as Vault money used.'});
  if (f.to === 'cash') out.push({st: 'ok', t: 'Cash to keep at home: it stays part of the emergency fund (rule 8) and shows in Plan → Ready.'});
  if (f.from === 'ef' && f.to !== 'cash') out.push({st: 'warn', t: `${PL().ruleEf ? 'Rule 8: the' : 'The'} emergency fund is for real emergencies. Refilling it comes first: it stays on the To do list until it’s back.`});
  if (mvOut(f)) out.push({st: 'warn', t: 'This leaves our shared money: it counts as money out this month and shows in Rory’s report.'});
  if (mvIn(f)) out.push({st: 'ok', t: 'New money in: it counts in this month’s result and shows in Rory’s report.'});
  if (f.to === 'card') out.push({st: 'ok', t: 'Logged as a card payment: the card balance and the payoff date update.'});
  if (f.to === 'joint' && inPool(f.from)) out.push({st: 'ok', t: 'Adds to this week’s free money in the Joint account.'});
  if (f.from === 'joint' && f.to !== 'card' && !mvStep(f)) out.push({st: 'warn', t: 'Comes out of this week’s free money in the Joint account.'});
  return out;
}
function movesPanel(){
  const f = S.f.mv, step = mvStep(f), rules = f.from && f.to && f.from !== f.to ? mvRules(f) : [];
  const vb = vaultBills();
  const list = S.moves.filter(m => pd(m.date)).sort(newest);
  const form = S.canWrite ? `<div class="formbox"><h3>Log a move</h3>
    <div class="form">${field('mv', 'date', 'Date', {type: 'date'})}${field('mv', 'from', 'From', {select: [['', 'Choose'], ...MV_FROM.map(k => [k, mvName(k)])]})}${field('mv', 'to', 'To', {select: [['', 'Choose'], ...MV_TO.map(k => [k, mvName(k)])]})}${field('mv', 'amount', 'Amount (€)', {money: true, ph: '50.00'})}${field('mv', 'note', 'Why', {ph: f.from === 'outside' ? 'Sold the headphones' : 'Short for the shop this week'})}</div>
    ${f.from === 'vaults' && vb.length ? `<div class="fld"><label for="f_mv_bill">Which bill is it for? <small>The Vault only pays its bills</small></label><select id="f_mv_bill" data-f="mv.bill"><option value="">Not for a bill</option>${vb.map(b => `<option value="${esc(b.id)}"${f.bill === b.id ? ' selected' : ''}>${esc(b.name)} · next ${dshort(nextDue(b))}</option>`).join('')}</select></div>` : ''}
    ${step ? `<div class="fld"><span class="label">Is this this week’s planned transfer (${esc(shortRoute(step.x.from, step.x.to))}${step.x.amount ? `, ${money(step.x.amount)}` : ''})?</span>${seg('mv', 'kind', [['step', 'Yes: tick it'], ['extra', 'No: an extra move']])}</div>` : ''}
    ${rules.map(r => `<p class="mvnote ${r.st}">${esc(r.t)}</p>`).join('')}
    ${formEnd(S.errAt === 'mv', 'mvSave', 'Log the move')}</div>` : '';
  return `<section class="panel" id="movesPanel"><header><h2>Move money between accounts</h2><span class="mut fs85">For moves outside the weekly plan</span></header>
    <p class="mut fs90">Moved money by hand? Log it here so every balance, the free money, the emergency fund, the card and Rory’s report follow. The weekly transfers are ticked in Pay or Week. Money sent to Brazil goes in Wise below.</p>
    ${form}
    ${list.length ? `<h3>Every move</h3>${entryWeeks('moves', list.map(m => ({id: m.id, d: pd(m.date), draw: () => ({amt: money(m.amount),
      what: `${esc(isAdd(m) ? addLabel(m) : mvRoute(m))}${mvBreak(m) ? ` <span class="chip bad">rule ${mvBreak(m)}</span>` : ''}${m.from === 'ef' ? ' <span class="chip warn">emergency fund used</span>' : ''}`,
      body: `${m.note || m.bill ? `<div class="kv">${m.note ? `<span>Why</span><span>${esc(m.note)}</span>` : ''}${m.bill ? `<span>For the bill</span><span>${esc((S.bills.find(b => b.id === m.bill) || {}).name || 'a bill')}</span>` : ''}</div>` : ''}${S.canWrite ? `<button class="btn small danger" data-act="mvDel" data-id="${esc(m.id)}">${S.confirmMv === m.id ? 'Sure?' : 'Delete'}</button>` : ''}`})})))}` : '<p class="mut">No moves logged yet.</p>'}
  </section>`;
}
async function moveSave(){
  const f = S.f.mv, amt = Math.round(num(f.amount) * 100) / 100; S.errAt = 'mv';
  if (!pd(f.date)) return (S.err = 'Pick the date of the move.', render());
  if (f.date > iso(today())) return (S.err = 'Log a move once it has happened.', render());
  if (!MV_FROM.includes(f.from) || !MV_TO.includes(f.to)) return (S.err = 'Choose where the money came from and where it went.', render());
  if (f.from === f.to) return (S.err = 'From and To are the same account.', render());
  if (!inPool(f.from) && !inPool(f.to)) return (S.err = 'Moves between the personal accounts aren’t part of our shared money, so they aren’t logged here.', render());
  if (!(amt > 0)) return (S.err = 'Enter the amount moved.', render());
  const step = mvStep(f);
  if (step && !['step', 'extra'].includes(f.kind)) return (S.err = 'Say whether this was the week’s planned transfer.', render());
  if (!needDb()) return; S.err = '';
  const blank = () => { S.f.mv = {date: iso(today()), from: '', to: '', amount: '', note: '', kind: '', bill: ''}; };
  if (step && f.kind === 'step'){   // it is the planned transfer: tick it, with the real amount
    if (step.id === 'card' || step.id === 'aib') await cardWkSave(step.wsI, amt);
    else { S.f.amt = {...(S.f.amt || {}), [`${step.wsI}.${step.id}`]: String(amt)}; await stepSave(step.wsI, step.id, false); }
    blank(); render(); return;
  }
  const doc = {date: f.date, from: f.from, to: f.to, amount: amt, note: String(f.note || '').trim(), at: new Date().toISOString()};
  if (f.from === 'vaults' && f.bill){ const bill = S.bills.find(x => x.id === f.bill); if (bill){ doc.bill = bill.id; const dm = dueMoves(addDays(pd(f.date), -3), 21).find(m => m.b.id === bill.id && !moveDone(m)); if (dm) doc.due = {w: dm.w, id: dm.id}; } }
  try { await moveWrite(doc); blank(); toast('Move logged'); render(); } catch (e) { writeErr(e); }
}
async function moveWrite(doc){   // a move and all that follows from it: the card payment, the Vault tick, the History line
  const ts = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`, id = 'mv' + ts, done = [], bill = S.bills.find(x => x.id === doc.bill), used = doc.from === 'ef' && doc.to !== 'cash';   // never the same id twice, even on a double tap
  if (doc.to === 'card') doc.cardId = 'mvc' + ts;
  await S.db.doc('moves/' + id).set(doc);
  if (doc.cardId){ await S.db.doc('cardlog/' + doc.cardId).set({type: 'payment', date: doc.date, amount: doc.amount, note: doc.note || `Extra payment from ${mvShort(doc.from)}`, at: doc.at, moveId: id}); done.push('card payment logged'); }
  if (doc.due){ await weekUpdate(doc.due.w, {transfers: {[doc.due.id]: true}}, true); done.push(`${bill.name}: Vault move ticked`); }
  const why = mvBreak(doc) === 1 ? ' (taken from the Bills Pocket by hand: rule 1)' : mvBreak(doc) === 2 ? ' (Vault money used for something other than its bill: rule 2)' : used ? ' (emergency fund used: refilling it comes first)' : doc.to === 'cash' ? ' (cash at home: part of the emergency fund)' : bill ? ` (for ${bill.name})` : '';
  await logChange('transfer', `Moved ${money(doc.amount)} from ${mvName(doc.from)} to ${mvName(doc.to)} on ${dshort(pd(doc.date))}${doc.note ? `: ${doc.note}` : ''}${why}${done.length ? `. Done automatically: ${done.join('; ')}` : ''}`, {tell: mvBreak(doc) || used ? 'pots' : 'moves'});
}
async function moveDel(id){   // one undo: the move, the card payment it logged and the Vault tick it set
  const m = S.moves.find(x => x.id === id); if (!m || !needDb()) return;
  try {
    await S.db.doc('moves/' + id).delete();
    const undone = [];
    if (m.cardId && S.cardlog.some(e => e.id === m.cardId)){ await S.db.doc('cardlog/' + m.cardId).delete(); undone.push('its card payment'); }
    if (m.due && ((S.weeks[m.due.w] || {}).transfers || {})[m.due.id]){ await weekUpdate(m.due.w, {transfers: {[m.due.id]: false}}, true); undone.push('its Vault move tick'); }
    await logChange('transfer', isAdd(m) ? `Undid money added by hand: ${money(m.amount)} into ${mvName(m.to)} on ${dshort(pd(m.date))} (${ADD_WHO[m.added.who] || ''}, ${String(ADD_HOW[m.added.how] || '').toLowerCase()})` : `Deleted the move of ${money(m.amount)} from ${mvName(m.from)} to ${mvName(m.to)} on ${dshort(pd(m.date))}${undone.length ? ` (and ${undone.join(' and ')})` : ''}`);
    toast('Deleted'); render();
  } catch (e) { writeErr(e); }
}
const movesIn = (a, z) => S.moves.filter(m => { const d = pd(m.date); return d && d >= a && d <= z; });   // moves dated from a to z, both included
/* ---------- money we add by hand: cash deposits, money from our own pocket, gifts, sales, refunds ---------- */
const ADD_TO = [['joint', 'Joint account'], ['bills', 'Bills Pocket'], ['ef', 'Emergency fund'], ['aib', 'AIB savings']];
const ADD_HOW = {cash: 'Cash deposit', aibcash: 'Cash, through AIB savings', own: 'From own personal account', gift: 'A gift', sale: 'Something we sold', refund: 'A refund', other: 'Other'};
const ADD_WHO = {thiago: 'Thiago', rory: 'Rory', both: 'Both of us'};
const isAdd = m => !!(m && m.added);
const addLabel = m => `${m.added.who === 'both' ? 'We' : ADD_WHO[m.added.who] || 'Someone'} added ${String(ADD_HOW[m.added.how] || 'money').toLowerCase()} → ${mvShort(m.to)}`;
function addsIn(a, z){ return S.moves.filter(m => isAdd(m) && pd(m.date) && pd(m.date) >= a && pd(m.date) <= z); }
function addsByWho(list){ const by = {thiago: 0, rory: 0, both: 0}; for (const m of list) by[m.added.who] = (by[m.added.who] || 0) + num(m.amount); return by; }
const addsWhoText = (list, f = money) => { const by = addsByWho(list); return Object.entries(by).filter(([, v]) => v > .005).map(([k, v]) => `${k === 'both' ? 'both' : ADD_WHO[k]} ${f(v)}`).join(', '); };
function addPanel(){
  if (!S.canWrite) return '';
  const f = S.f.add || (S.f.add = {date: iso(today()), amount: '', to: 'joint', who: '', how: '', note: ''});
  if (!f.date) f.date = iso(today()); if (!f.to) f.to = 'joint';
  const owe = potOwed('bills').owe, m0 = new Date(today().getFullYear(), today().getMonth(), 1), month = addsIn(m0, today()).sort((a, b) => (b.date + (b.at || '')).localeCompare(a.date + (a.at || '')));
  const note = f.to === 'bills' ? (owe > .5 ? `<p class="mvnote ok">${money(owe)} is still owed back to the Bills Pocket: this counts towards it.</p>` : '<p class="mvnote ok">A top-up for the Bills Pocket: it helps every bill, and the review counts it.</p>')
    : f.to === 'ef' ? '<p class="mvnote ok">Goes into the emergency fund: it counts towards the starter €1,000 (and any refill the To do list asks for).</p>'
    : f.to === 'aib' ? '<p class="mvnote ok">Into AIB savings, the account that pays the card. If it then goes on to the Revolut Joint account, log that as a move in Transfers (or pick “Cash, through AIB savings” and Joint account here instead).</p>'
    : '<p class="mvnote ok">Into the Joint account: it shows on Today straight away, in this week’s money and in the money check.</p>';
  return `<section class="panel" id="addPanel">
    <div class="form">${field('add', 'amount', 'Amount (€)', {money: true, ph: '50.00'})}${field('add', 'date', 'Date', {type: 'date'})}${field('add', 'to', 'Into', {select: ADD_TO})}${field('add', 'how', 'Where it came from', {select: [['', 'Choose…'], ...Object.entries(ADD_HOW)]})}</div>
    <div class="fld"><span class="label">Who put it in?</span>${seg('add', 'who', Object.entries(ADD_WHO))}</div>
    <div class="form">${field('add', 'note', 'Note (optional)', {wide: true, ph: 'Cash from the car boot sale'})}</div>
    ${note}
    ${formEnd(S.errAt === 'add', 'addSave', 'Add the money')}
    ${month.length ? `<h3>Added this month <small class="mut">${money(sumAmt(month))} · ${esc(addsWhoText(month))}</small></h3><div class="ledger">${month.map(m => `<div class="lrow"><span class="d">${dshort(pd(m.date))}</span><span class="n"><b>${esc(ADD_WHO[m.added.who] || '')}</b> <small>${esc(ADD_HOW[m.added.how] || '')} → ${esc(mvShort(m.to))}${m.note ? ` · ${esc(m.note)}` : ''}</small></span><span class="a">+${money(m.amount)}</span>${mvUndoBtn(m)}</div>`).join('')}</div>` : ''}
  </section>`;
}
function addLine(){   // Money → Transfers: what was added this month, and the Add money sheet one tap away
  if (!S.canWrite) return '';
  const month = addsIn(new Date(today().getFullYear(), today().getMonth(), 1), today());
  return `<section class="panel"><header><h2>Added this month</h2><span class="mut fs85">${month.length ? `${money(sumAmt(month))} · ${esc(addsWhoText(month))}` : 'Nothing yet'}</span></header>
    <div class="actions"><button class="btn strong" data-act="todayOpen" data-v="add">＋ Add money</button></div></section>`;
}
async function addSave(){
  const f = S.f.add || {}, amt = Math.round(num(f.amount) * 100) / 100; S.errAt = 'add';
  if (!(amt > 0)) return (S.err = 'Enter the amount.', render());
  if (!pd(f.date)) return (S.err = 'Pick the date.', render());
  if (f.date > iso(today())) return (S.err = 'Add it once the money is in.', render());
  if (!ADD_TO.some(([k]) => k === f.to)) return (S.err = 'Choose the account it went into.', render());
  if (!ADD_HOW[f.how]) return (S.err = 'Say where the money came from.', render());
  if (!ADD_WHO[f.who]) return (S.err = 'Say who put it in.', render());
  if (!needDb()) return; S.err = '';
  const ts = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`, id = 'add' + ts, at = new Date().toISOString();
  const from = f.how === 'own' && f.who !== 'both' ? f.who : 'outside';   // money from outside our shared accounts: new money in
  const doc = {date: f.date, from, to: f.to, amount: amt, note: String(f.note || '').trim(), at, added: {who: f.who, how: f.how}};
  try {
    await S.db.doc('moves/' + id).set(doc);
    await logChange('transfer', `Money added by hand: ${money(amt)} into ${mvName(f.to)} on ${dshort(pd(f.date))} · ${ADD_WHO[f.who]} · ${ADD_HOW[f.how].toLowerCase()}${doc.note ? ` (${doc.note})` : ''}`);
    S.f.add = {date: iso(today()), amount: '', to: f.to, who: '', how: '', note: ''};
    if (S.todayOpen === 'add') S.todayOpen = '';
    toast(`${money(amt)} added`); render();
  } catch (e) { writeErr(e); }
}
/* ---------- transfers to Brazil (Wise to Nubank) ---------- */
function wiseFor(b, d){   // the Wise transfer that paid the bill due on d: sent any day since the due date before it, and not already paying another one
  const prev = occurrences(b, addDays(d, -75), addDays(d, -1)).pop() || addDays(d, -31), used = new Set(S.bills.flatMap(x => x.history || []).map(h => h.wiseId).filter(Boolean));
  return S.wise.find(w => !used.has(w.id) && pd(w.date) > prev && pd(w.date) <= d && wiseKey(w.purpose) && wiseKey(w.purpose) === wiseKey(b.name)) || null;
}
const moveDone = m => !!(((S.weeks[m.w] || {}).transfers || {})[m.id]) || (m.abroad && !!(histAt(m.b, m.due) || wiseFor(m.b, m.due)));
const wiseKey = x => String(x || '').toLowerCase().split(/\s+/)[0];
function wiseBill(w){ const k = w.debt ? '' : wiseKey(w.purpose); return k ? S.bills.find(b => b.account === 'nubank' && b.active !== false && (wiseKey(b.name) === k || (w.id && (b.history || []).some(h => h.wiseId === w.id)))) || null : null; }
function wiseUnlinked(){   // transfers to Brazil in the last 75 days with no bill behind them: nothing is being saved for the next one
  const from = iso(addDays(today(), -75)), seen = new Set();
  return S.wise.filter(w => (w.date || '') >= from && !w.debt && !wiseBill(w)).sort((a, b) => (b.date || '').localeCompare(a.date || '')).filter(w => { const k = wiseKey(w.purpose); if (seen.has(k)) return false; seen.add(k); return true; });
}
function wiseToBill(id){   // open the bill form, filled in from a Wise transfer
  const w = S.wise.find(x => x.id === id); if (!w) return;
  const due = addMonthsClamp(addDays(pd(w.date), 1), 2);
  S.tab = 'money'; S.sub.money = 'bills'; S.billOpen = true; S.err = '';
  S.f.bill = {name: w.purpose || 'Transfer to Brazil', amount: String(Math.ceil(num(w.eur) / 5) * 5), freq: 'bimonthly', anchor: iso(due), account: 'nubank', brlAmount: num(w.brl) ? String(w.brl) : '', vault: true, saved: '0', kind: 'debit', active: true, cat: 'auto', note: 'Sent from the Vault through Wise to Nubank', fromWise: w.id};
  render(); setTimeout(() => document.querySelector('.formbox')?.scrollIntoView({block: 'start'}), 50);
}
function wiseWarnings(){
  const out = [];
  for (const b of activeBills().filter(x => x.account === 'nubank')){
    const key = String(b.name || '').toLowerCase().split(/\s+/)[0];
    const last = S.wise.filter(w => key && String(w.purpose || '').toLowerCase().includes(key)).sort((x, y) => (y.date || '').localeCompare(x.date || ''))[0];
    if (last && num(last.eur) > num(b.amount) + 0.5) out.push(`The last transfer for ${b.name} cost ${money(last.eur)}, more than the ${money(b.amount)} the bill is set to. Raise the bill amount so the Vault saves enough.`);
  }
  return out;
}
async function wiseSave(){
  const f = S.f.wise, r2 = v => Math.round(num(v) * 100) / 100;
  S.errAt = 'wise';
  if (!pd(f.date)) return (S.err = 'Pick the date of the transfer.', render());
  if (!(r2(f.eur) > 0)) return (S.err = 'Enter the euros sent.', render());
  if (!wiseBill(f) && !f.from) return (S.err = 'Choose the account it left.', render());
  if (!needDb()) return;
  S.err = '';
  const doc = {...(wiseBill(f) ? {} : {from: f.from}), date: f.date, eur: r2(f.eur), fee: r2(f.fee), brl: r2(f.brl), purpose: String(f.purpose || '').trim(), at: new Date().toISOString()};
  const b = wiseBill(doc), due = b ? occurrences(b, pd(doc.date), addDays(pd(doc.date), 75)).find(d => !histAt(b, d)) : null;   // the payment this transfer is for
  try {
    const {id} = await S.db.collection('wise').add(doc);
    if (due) await S.db.doc('bills/' + b.id).update({history: billHist(b).concat([{date: doc.date, amount: doc.eur, due: iso(due), planned: num(b.amount), wiseId: id, at: doc.at}]).sort((x, y) => x.date.localeCompare(y.date)), updatedAt: doc.at});
    await logChange('transfer', `Sent ${money(doc.eur)} to Nubank via Wise${doc.brl ? `, ${reais(doc.brl)} received` : ''}${doc.fee ? `, fee ${money(doc.fee)}` : ''}${due ? ` for ${b.name}, due ${dshort(due)}` : doc.purpose ? ` (${doc.purpose})` : ''}${doc.from ? ` · from ${mvShort(doc.from)}` : ''}`, doc.from === 'bills' ? {tell: 'pots'} : {});
    S.f.wise = {date: iso(today()), eur: '', fee: '', brl: '', purpose: doc.purpose}; toast('Transfer logged'); render();
  } catch (e) { writeErr(e); }
}
function vWise(){
  const list = S.wise.slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const warns = wiseWarnings();
  const form = S.canWrite ? `<div class="formbox"><h3>Log a transfer to Nubank</h3><p class="mut fs90">Copy the numbers from the Wise receipt.</p>
    <div class="form">${field('wise', 'date', 'Date', {type:'date'})}${field('wise', 'eur', 'Euros sent (€)', {money:true, ph:'161.00', hint:'Fee included'})}${field('wise', 'fee', 'Wise fee (€)', {money:true, ph:'1.20'})}${field('wise', 'brl', 'Reais received (R$)', {money:true, ph:'950.00'})}${field('wise', 'purpose', 'What for', {ph:'Psychologist'})}${wiseBill(S.f.wise) ? '' : field('wise', 'from', 'Paid from', {select: [['', 'Choose…'], ['joint', 'Joint account'], ['bills', 'Bills Pocket'], ['thiago', 'Thiago’s personal account']]})}</div>
    <div class="actions"><button class="btn strong" data-act="wiseSave">Log transfer</button></div></div>` : '';
  const unl = wiseUnlinked();
  return `<section class="panel"><header><h2>Transfers to Brazil</h2><span class="mut fs85">Revolut → Wise → Nubank · ${list.length ? `${list.length} logged` : 'none yet'}</span></header>
    ${warns.map(w => `<div class="banner">${esc(w)}</div>`).join('')}
    ${unl.map(w => `<div class="banner"><b>${esc(w.purpose || 'This transfer')} isn’t a bill yet</b>, so nothing is being saved for the next transfer. Add it as a bill: the Vault then saves for it every week, Pay shows the next transfer 3 days before it’s due, and this transfer (${dshort(pd(w.date))}, ${money(w.eur)}) goes into its history.${S.canWrite ? `<div class="actions"><button class="btn strong" data-act="wiseToBill" data-id="${esc(w.id)}">Add it as a bill</button></div>` : ''}</div>`).join('')}
    ${form}${errLine(S.errAt === 'wise')}
    ${list.length ? `${entryWeeks('wise', list.map(w => { const net = num(w.eur) - num(w.fee); return {id: w.id, d: pd(w.date), sum: num(w.eur), draw: () => ({what: esc(w.purpose || 'Transfer'), amt: money(w.eur),
      body: `<div class="kv"><span>Wise fee</span><span>${w.fee ? money(w.fee) : '—'}</span><span>Received</span><span>${w.brl ? reais(w.brl) : '—'}</span><span>Rate</span><span>${w.brl && net > 0 ? `R$ ${(num(w.brl) / net).toFixed(3)}` : '—'}</span></div>${S.canWrite ? `<button class="btn small danger" data-act="wiseDel" data-id="${esc(w.id)}">Delete</button>` : ''}`})}; }))}<p class="mut fs85">Rate is reais received for each euro after the Wise fee. Fees so far: ${money(list.reduce((a, w) => a + num(w.fee), 0))}.</p>` : '<p class="mut">No transfers logged yet.</p>'}
  </section>`;
}
function vTransfersPage(){
  const fl = flow();
  if (!fl.configured) return `<div class="stack">${addLine()}${movesPanel()}<section class="panel"><header><h2>Weekly transfers</h2></header>${emptyBox('Add both incomes and the weekly transfers in Settings first.', 'goSetup', 'Open Settings')}</section>${vWise()}</div>`;
  const mv = dueMoves(today(), 27);
  return `<div class="stack">
    ${addLine()}
    ${movesPanel()}
    <section class="panel"><header><h2>Money to move before a bill</h2><span class="mut fs85">Next 4 weeks</span></header>
      <p class="mut">Bills saved in a Vault, or paid in Brazil, need one extra move before they are due.</p>
      ${mv.length ? `<ul class="xsteps nonum">${mv.map(m => `<li class="xstep${moveDone(m) ? ' done' : ''}">${xRoute(m.from, m.to, m.abroad ? 'personal' : 'bills')}<div class="amt">${money(m.amount)}</div>
        <div class="when">Send by ${fWD.format(m.sendBy)} ${dshort(m.sendBy)} · ${esc(m.b.name)} due ${dshort(m.due)}</div>
        <div class="note">${m.toCard ? 'Charged straight to the card: send the Vault money to AIB savings and pay it off the card.' : m.abroad ? `Wise converts it to reais${m.b.brlAmount ? ` (the bill is ${reais(m.b.brlAmount)})` : ''}. Send it 3 days early, then log it below.` : 'Move it the day before, so the direct debit finds the money.'}</div>
        <label class="chk"><input type="checkbox" data-act="wkToggle" data-k="${esc(m.id)}" data-w="${m.w}"${moveDone(m) ? ' checked' : ''}${S.canWrite ? '' : ' disabled'}> Done</label></li>`).join('')}</ul>` : '<p class="mut">Nothing to move in the next four weeks. Bills that come every 2 months or once a year, and bills paid in Brazil, show up here when they are close.</p>'}</section>
    ${vWise()}</div>`;
}
