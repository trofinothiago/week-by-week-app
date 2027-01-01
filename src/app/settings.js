/* ==== Settings: setup, rules, system health, backup, notifications, History ==== */
const SETF = [
  ['incomeThiago', 'Thiago’s income per week (€)', 'Illness benefit'],
  ['incomeRory', 'Rory’s income per week (€)', 'Salary after tax'],
  ['keepThiago', 'Thiago keeps per week (€)', 'Stays in his personal account', '0'],
  ['keepRory', 'Rory keeps per week (€)', 'Pension, LeapCard, his own room', '0'],
  ['transferBills', 'Weekly transfer to the Bills Pocket (€)', 'From the Joint account; Vaults are worked out from the bills'],
  ['cardWeekly', 'Weekly transfer to AIB savings (€)', 'From the Joint account; pays the AIB credit card'],
  ['cardLimit', 'AIB credit card limit (€)', ''],
  ['cardDueDay', 'AIB card payment due day', 'Day of the month, e.g. 29'],
  ['cardStatementDay', 'AIB card statement day', 'Printed on the statement as “Statement date”'],
  ['cardApr', 'AIB credit card APR (%)', 'Used until the first statement’s interest is typed, and as the upper limit'],
  ['ruleThreshold', 'Wishlist rule starts at (€)', '€20 if empty', '20'],
  ['coolHours', 'Wishlist waiting time (hours)', '48 if empty', '48']
];
function setPayday(w, v, ro){   // how often each of us is paid, and on which day
  const W = WHO_INC[w], f = FREQ_PAY[v[W.freq]] ? v[W.freq] : 'weekly', k = W.day;
  const freqSel = `<div class="fld"><label for="f_set_${W.freq}">${W.name} is paid</label><select id="f_set_${W.freq}" data-f="set.${W.freq}"${ro ? ' disabled' : ''}>${Object.entries(FREQ_PAY).map(([x, l]) => `<option value="${x}"${f === x ? ' selected' : ''}>${l}</option>`).join('')}</select></div>`;
  const daySel = f === 'weekly' ? `<div class="fld"><label for="f_set_${k}">${W.name}’s payday</label><select id="f_set_${k}" data-f="set.${k}"${ro ? ' disabled' : ''}><option value=""${!has(v[k]) ? ' selected' : ''}>Not set</option>${DAYS.map((d, i) => `<option value="${i}"${has(v[k]) && String(v[k]) === String(i) ? ' selected' : ''}>${d}</option>`).join('')}</select></div>`
    : f === 'fortnightly' ? `<div class="fld"><label for="f_set_${W.anchor}">A recent payday <small>Any one: the rest follow every 14 days</small></label><input id="f_set_${W.anchor}" type="date" data-f="set.${W.anchor}" value="${esc(v[W.anchor] ?? '')}"${ro ? ' disabled' : ''}></div>`
    : `<div class="fld"><label for="f_set_${W.mday}">Paid on <small>A weekend or bank holiday moves it to the working day before</small></label><select id="f_set_${W.mday}" data-f="set.${W.mday}"${ro ? ' disabled' : ''}><option value=""${!has(v[W.mday]) ? ' selected' : ''}>Not set</option>${Array.from({length: 31}, (_, i) => `<option value="${i + 1}"${String(v[W.mday]) === String(i + 1) ? ' selected' : ''}>The ${ordinal(i + 1)}</option>`).join('')}<option value="last"${v[W.mday] === 'last' ? ' selected' : ''}>The last working day</option></select></div>`;
  return freqSel + daySel;
}
function vSetup(){
  const v = S.f.set || setFormFrom(st());
  const ro = !S.canWrite;
  return `<section class="panel"><header><h2>The fixed numbers</h2></header><p class="mut">Changing any of them is recorded in History and shows in that week’s report.</p>
    <div class="form"><h3>What comes in</h3>${['thiago', 'rory'].map(w => { const k = WHO_INC[w].type, cur = v[k] || WHO_INC[w].def; return `<div class="fld"><label for="f_set_${k}">${WHO_INC[w].name}’s income is <small>For bank holidays and reminders</small></label><select id="f_set_${k}" data-f="set.${k}"${ro ? ' disabled' : ''}>${Object.entries(INC_TYPE).map(([x, l]) => `<option value="${x}"${cur === x ? ' selected' : ''}>${l}</option>`).join('')}</select></div>`; }).join('')}
${['thiago', 'rory'].map(w => setPayday(w, v, ro)).join('')}
      ${SETF.map(([k, l, h, ph = '']) => { const head = {transferBills: 'What goes out each week', cardLimit: 'The AIB card', ruleThreshold: 'The wishlist rule'}[k], wP = /Thiago$/.test(k) ? 'thiago' : /Rory$/.test(k) ? 'rory' : null, fP = wP && /^(income|keep)/.test(k) ? (FREQ_PAY[v[WHO_INC[wP].freq]] ? v[WHO_INC[wP].freq] : 'weekly') : null;
        if (fP) l = l.replace('per week', PER_PAY[fP]);
        if (k === 'incomeThiago' || k === 'incomeRory'){ const w = k === 'incomeThiago' ? 'thiago' : 'rory', ty = v[WHO_INC[w].type] || WHO_INC[w].def, ib = fact('illnessBenefit'); h = ty === 'welfare' ? `Social welfare, e.g. Illness Benefit · maximum ${money(factV('illnessBenefit')).replace('.00', '')} a week${ib.next && iso(today()) < ib.next.from ? `, ${money(ib.next.v).replace('.00', '')} from ${dshort(pd(ib.next.from))}` : ''}` : ty === 'salary' ? 'Take-home pay, after tax' : 'What arrives each time'; }
        if (fP && fP !== 'weekly' && num(v[k]) > 0){ const wv = fP === 'fortnightly' ? num(v[k]) / 2 : num(v[k]) * 12 / 52; h = `${h ? h + ' · ' : ''}about ${money(wv)} a week, ${money(wv * 52 / 12)} a month`; } return `${head ? `<h3>${head}</h3>` : ''}<div class="fld"><label for="f_set_${k}">${l}${h ? ` <small>${h}</small>` : ''}</label><input id="f_set_${k}" data-f="set.${k}" inputmode="decimal" value="${esc(v[k] ?? '')}" placeholder="${ph}"${ro ? ' disabled' : ''}></div>`; }).join('')}
      <h3>How the app counts</h3><div class="fld"><label for="f_set_weekStart">Week starts on</label><select id="f_set_weekStart" data-f="set.weekStart"${ro ? ' disabled' : ''}>${['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((d, i) => `<option value="${i}"${String(v.weekStart ?? 1) === String(i) ? ' selected' : ''}>${d}</option>`).join('')}</select></div>
      <div class="fld"><label for="f_set_vaultMode">Vaults for bills that don’t come monthly</label><select id="f_set_vaultMode" data-f="set.vaultMode"${ro ? ' disabled' : ''}><option value="one"${(v.vaultMode || 'one') === 'one' ? ' selected' : ''}>One for all (recommended)</option><option value="each"${v.vaultMode === 'each' ? ' selected' : ''}>One per bill</option></select></div>
      <div class="fld wide"><label class="chk"><input type="checkbox" id="f_set_holdBills" data-f="set.holdBills"${v.holdBills ? ' checked' : ''}${ro ? ' disabled' : ''}> Some bills aren’t in the system yet: keep the extra in the Bills Pocket as a reserve</label><small class="mut">Untick once every bill is added. Plan → Budget → Bills Pocket review then shows if less is enough and where the rest goes.</small></div>
      <div class="fld"><label for="f_set_startedOn">System start date <small>The streak counts from here</small></label><input id="f_set_startedOn" type="date" data-f="set.startedOn" value="${esc(v.startedOn ?? '')}"${ro ? ' disabled' : ''}></div>
      <div class="fld wide"><label for="f_set_reasons">Why we’re doing this <small>One reason per line. They show in Rules.</small></label><textarea id="f_set_reasons" data-f="set.reasons" placeholder="So Rory can trust the numbers again.&#10;So the card reaches €0 and stays there."${ro ? ' disabled' : ''}>${esc(v.reasons ?? '')}</textarea></div>
    </div>
    ${errLine()}
    ${ro ? '' : `<div class="actions"><button class="btn strong" data-act="setSave">Save setup</button>${S.f.set ? '<button class="btn" data-act="setCancel">Discard changes</button>' : ''}</div>`}
  </section>`;
}
function setFormFrom(s){ const o = {}; SETF.forEach(([k]) => { o[k] = has(s[k]) ? String(s[k]) : ''; }); o.typeThiago = s.typeThiago || 'welfare'; o.typeRory = s.typeRory || 'salary'; for (const w of ['rory', 'thiago']){ const W = WHO_INC[w]; o[W.freq] = s[W.freq] || 'weekly'; o[W.anchor] = s[W.anchor] || ''; o[W.mday] = has(s[W.mday]) ? String(s[W.mday]) : ''; } o.weekStart = String(s.weekStart ?? 1); o.paydayRory = has(s.paydayRory) ? String(s.paydayRory) : ''; o.paydayThiago = has(s.paydayThiago) ? String(s.paydayThiago) : ''; o.startedOn = s.startedOn || ''; o.vaultMode = s.vaultMode || 'one'; o.holdBills = !!s.holdBills; o.reasons = (s.reasons || []).join('\n'); return o; }
async function settingsWrite(patch){ const out = {...st(), ...patch, updatedAt: new Date().toISOString()}; delete out.id; await S.db.doc('config/settings').set(out); }
async function setSave(){
  const v = S.f.set; if (!v){ toast('Nothing changed'); return; }
  if (!needDb()) return;
  const old = st(); const out = {...old}; const diffs = [];
  for (const [k, l] of SETF){
    const nv = has(v[k]) ? Math.round(num(v[k]) * 100) / 100 : null;
    const ov = has(old[k]) ? num(old[k]) : null;
    const fmtS = v => v == null ? 'not set' : k === 'cardApr' ? v + '%' : k === 'coolHours' ? v + 'h' : /Day$/.test(k) ? 'day ' + v : money(v);
    const wP = /^(income|keep)(Thiago|Rory)$/.test(k) ? (k.endsWith('Rory') ? 'rory' : 'thiago') : null, lab = wP ? l.replace('per week', PER_PAY[FREQ_PAY[v[WHO_INC[wP].freq]] ? v[WHO_INC[wP].freq] : 'weekly']) : l;
    if (nv !== ov){ diffs.push(`${lab.replace(/ \(.*\)$/, '')}: ${fmtS(ov)} → ${fmtS(nv)}`); }
    if (nv == null) delete out[k]; else out[k] = nv;
  }
  const wsN = Math.round(num(v.weekStart)); if (wsN !== num(old.weekStart ?? 1)){ diffs.push(`Week now starts on ${['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][wsN]}`); } out.weekStart = wsN;
  for (const [k, who] of [['paydayRory', 'Rory'], ['paydayThiago', 'Thiago']]){
    const nv = has(v[k]) ? Math.round(num(v[k])) : null, ov = has(old[k]) ? Math.round(num(old[k])) : null;
    if (nv !== ov) diffs.push(`${who}’s payday: ${ov == null ? 'not set' : DAYS[ov]} → ${nv == null ? 'not set' : DAYS[nv]}`);
    if (nv == null) delete out[k]; else out[k] = nv;
  }
  for (const w of ['rory', 'thiago']){   // how often each is paid, and when
    const W = WHO_INC[w], nf = FREQ_PAY[v[W.freq]] ? v[W.freq] : 'weekly', of = old[W.freq] || 'weekly';
    if (nf === 'fortnightly' && !pd(v[W.anchor])) return (S.err = `Pick a recent payday for ${W.name}: the next ones follow every 14 days.`, render());
    if (nf === 'monthly' && !has(v[W.mday])) return (S.err = `Choose the day of the month ${W.name} is paid.`, render());
    if (nf !== of) diffs.push(`${W.name} is now paid ${FREQ_PAY[nf].toLowerCase()} (was ${FREQ_PAY[of].toLowerCase()})`);
    out[W.freq] = nf;
    if (nf === 'fortnightly'){ if ((old[W.anchor] || '') !== v[W.anchor]) diffs.push(`${W.name}’s 2-weekly payday from ${dlong(pd(v[W.anchor]))} (${DAYS[pd(v[W.anchor]).getDay()]})`); out[W.anchor] = v[W.anchor]; } else delete out[W.anchor];
    if (nf === 'monthly'){ const md = v[W.mday] === 'last' ? 'last' : Math.round(num(v[W.mday])); if (String(old[W.mday] ?? '') !== String(md)) diffs.push(`${W.name} paid ${md === 'last' ? 'on the last working day of the month' : `on the ${ordinal(md)} of the month`}`); out[W.mday] = md; } else delete out[W.mday];
  }
  for (const w of ['thiago', 'rory']){ const k = WHO_INC[w].type, nv = INC_TYPE[v[k]] ? v[k] : WHO_INC[w].def, ov = old[k] || WHO_INC[w].def; if (nv !== ov) diffs.push(`${WHO_INC[w].name}’s income: ${INC_TYPE[ov]} → ${INC_TYPE[nv]}`); out[k] = nv; }
  if ((v.startedOn || '') !== (old.startedOn || '')){ diffs.push(`System start date: ${v.startedOn ? dlong(pd(v.startedOn)) : 'cleared'}`); }
  if (v.startedOn && pd(v.startedOn)) out.startedOn = v.startedOn; else delete out.startedOn;
  const reasons = String(v.reasons || '').split('\n').map(x => x.trim()).filter(Boolean);
  if (JSON.stringify(reasons) !== JSON.stringify(old.reasons || [])) diffs.push('Updated the reasons for the shield');
  out.reasons = reasons;
  if (!!v.holdBills !== !!old.holdBills) diffs.push(v.holdBills ? 'Bills list marked as incomplete: the extra in the Bills Pocket is kept as a reserve' : 'Bills list marked as complete: the Bills Pocket reserve is no longer kept'); out.holdBills = !!v.holdBills;
  const vm = v.vaultMode === 'each' ? 'each' : 'one'; if (vm !== (old.vaultMode || 'one')) diffs.push(vm === 'one' ? `Vaults: one Vault (“${VAULT_ONE}”) for all bills that don’t come monthly` : 'Vaults: one Vault per bill'); out.vaultMode = vm;
  out.updatedAt = new Date().toISOString();
  S.err = '';
  try {
    if (diffs.length) await freezeTicked(['rory', 'thiago', 'bills']);
    await S.db.doc('config/settings').set(out);
    for (const d of diffs) await logChange('settings', d);
    S.f.set = null; toast('Setup saved'); render();
  } catch (e) { writeErr(e); }
}
function factsPanel(){   // the Irish rules and rates the system uses, with where each one comes from
  const age = dayDiff(pd(factsCheckedOn()), today()), live = !!(S.facts && S.facts.checkedOn);
  const val = (k, f) => k === 'bankHolidays' ? (() => { const n = nextHolidays(today(), 370)[0]; return n ? `next ${dshort(n.d)}` : ''; })() : k === 'pia' ? `opens ${dshort(pd(f.opens))}` : k === 'christmasBonus' ? `week of ${dshort(pd(f.week))}` : ['illnessBenefit'].includes(k) ? money(f.v).replace('.00', '') : k === 'degiro' ? money(f.v) : `${f.v}${f.unit && f.unit.startsWith('%') ? '%' : f.unit || ''}`;
  return `<section class="panel"><header><h2>Irish rules and rates</h2><span class="chip ${age > 9 ? 'warn' : 'ok'}">Checked ${dshort(pd(factsCheckedOn()))}</span></header>
    <p class="mut fs90">Revenue, Social Welfare, Revolut and DEGIRO. Claude re-checks them every Sunday evening and updates this list; the interest on the emergency fund, the €1M road and the To do list follow on their own.${live ? '' : ' Showing the built-in values until the first weekly check runs.'}</p>
    <div class="facts">${FACT_ORDER.map(k => { const f = fact(k); return `<div class="fact"><div class="fh"><b>${esc(f.label || k)}</b><b>${esc(val(k, f))}</b></div><small>${k === 'bankHolidays' ? `<b>Next 12 months:</b> ${esc(nextHolidays(today(), 365).map(x => `${x.n} ${fWD.format(x.d)} ${dshort(x.d)}`).join(' · '))}. ` : ''}${esc(f.note || '')}${f.next ? ` From ${esc(dlong(pd(f.next.from)))}: ${esc(val(k, {...f, v: f.next.v}))}${k === 'illnessBenefit' ? ' a week' : ''}.` : ''}${f.url ? ` <a href="${esc(f.url)}" target="_blank" rel="noopener">Source</a>` : ''}</small></div>`; }).join('')}</div>
    <p class="mut fs85">General information, not financial or tax advice. For personal advice: a qualified adviser, or MABS for free money advice.</p></section>`;
}
function vRules(){
  const hrs = num(st().coolHours) || 48, reasons = (st().reasons || []).filter(r => String(r).trim()), p = PL();
  return `<div class="stack"><section class="panel"><header><h2>Our rules</h2><span class="mut fs85">Only Thiago and Rory together can change them</span></header><ol class="rules">
    <li>The Bills Pocket is never touched by hand. Only bills leave it. If it ever has to pay for something else, it’s logged as it happened and put back.</li>
    <li>Vault money is never spare money. If some is ever taken, it’s logged, and it’s put back when every bill has its money by its date.</li>
    <li>Wants never go on the AIB credit card while it owes anything.</li>
    <li>Tell Rory before buying, never after. Pre-orders and reservations count.</li>
    <li>Wants over ${money(num(st().ruleThreshold) || 20)} wait ${hrs} hours on the wishlist.</li>
    <li>When the Joint account’s free money is gone, we wait for next week.</li>
    <li>Every purchase gets logged. The weekly report goes to Rory every week, without editing.</li>
    ${p.ruleEf ? '<li>The emergency fund is only for real emergencies. If it’s used, refilling it comes first.</li>' : ''}
  </ol>${p.ruleEf ? '' : '<p class="mut fs88">Rule 8, for the emergency fund, is proposed in Plan.</p>'}</section>
  <section class="panel"><header><h2>How the weekly money is used</h2><span class="mut fs85">The advisor follows this every week</span></header><ol class="rules">
    <li>The shop, cigarettes and drinks come first. Nothing in the Joint account is called free until they’re covered.</li>
    <li>Wants only come out of what’s free after them: all of it in a grow week, half in a steady week, nothing in a tighten week.</li>
    <li>On Sunday, only what is really left in the Joint account goes to the next goal (the emergency fund or the card). If nothing is left, nothing goes.</li>
    <li>When the week’s plan doesn’t fit (the shop, cigarettes and drinks need more than stays in the Joint account), nothing goes anywhere on Sunday: what’s left stays for next week’s shop, and closing the gap comes first.</li>
    <li>The Bills Pocket gets what its bills cost on average each week, rounded up to €5. A dip ahead is filled once, by its date; it never raises the weekly amount. Only bills that cost more do, and then we decide together: drop a bill, or send more.</li>
    <li>When less would be enough (tested day by day, with a cushion of ${money(POCKET_FLOOR)}), what it frees goes, in order: to close the shop gap, then to the starter emergency fund (€1,000), then to the AIB card, then to the full fund. Only both of us together change it (Plan → Budget → Bills Pocket review).</li>
  </ol></section>
  ${factsPanel()}
  <section class="panel"><header><h2>Why we’re doing this</h2></header>${reasons.length ? `<ul class="reasons">${reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : '<p class="mut">Write your reasons in Settings, one per line. They join the daily shield.</p>'}</section></div>`;
}
/* ---------- system health: the page checks itself every time it opens; the database checks every morning that the Sunday review, the weather warnings and the notifications work (config/watch) ---------- */
const APP_VERSION = '2027.01.01';
const SUNDAY = [['the money review', () => (S.advice || {}).at || (S.advice || {}).date], ['the rules and rates', () => (S.facts || {}).checkedAt || factsCheckedOn()], ['the preparedness news', () => PC().checkedAt]];   // what Claude's Sunday review saves, and when it last did
function watchItems(){   // what the morning check found, less what was put right since; when that check itself stops, the page looks at the review's dates on its own
  const W = S.watch || {}, on = W.at && localDay(W.at), since = at => at && new Date(at) > new Date(W.at);
  if (on && dayDiff(on, today()) <= 1) return (W.items || []).filter(x => x && x.t && !(x.id === 'sunday' && SUNDAY.every(([, at]) => since(at()))) && !(x.id === 'weather' && since((S.weather || {}).at)));
  const late = SUNDAY.filter(([, at]) => { const d = localDay(at()); return !d || dayDiff(d, today()) > 8; }).map(([n]) => n);
  return [on ? {t: `The morning check hasn’t run since ${dshort(on)}.`} : null, late.length ? {t: `Claude’s Sunday review hasn’t saved ${late.join(', ')} for over a week.`} : null].filter(Boolean);
}
function checkBills(add, dOK){
  for (const b of S.bills){
    const nm = b.name || 'A bill';
    if (!FREQ[b.freq || 'monthly']) add('bad', 'Bills', `${nm}: unknown frequency “${b.freq}”.`);
    if (b.active === false) continue;
    const f = b.freq || 'monthly';
    if (f === 'monthly' && !(num(b.dueDay) >= 1 && num(b.dueDay) <= 31)) add('bad', 'Bills', `${nm}: no due day.`);
    if (['bimonthly', 'quarterly', 'annual', 'ndays'].includes(f) && !dOK(b.anchor)) add('bad', 'Bills', `${nm}: no date for the next payment.`);
    if (f === 'instal' && !instCycles(b).length) add('bad', 'Bills', `${nm}: a payment plan with no period.`);
    if (f !== 'instal' && b.id !== 'electricity' && !(num(b.amount) > 0)) add('warn', 'Bills', `${nm}: the amount is €0.`);
    const days = (b.history || []).map(h => h.date).filter(Boolean), dup = days.filter((d, i) => days.indexOf(d) !== i);
    if (dup.length) add('warn', 'Bills', `${nm}: paid twice on ${dshort(pd(dup[0]))} in its history.`);
    { const amt = b.vault ? vaultAmt(b, nextDue(b)) : 0; if (amt > 0 && num(b.saved) > amt * 1.05 + 1) add('warn', 'Vault', `${nm}: the Vault holds ${money(b.saved)} for a ${money(amt)} bill.`); }
  }
}
function checkPurchases(dOK, add, okNum){
  const accOK = ['joint', 'card', 'bills', 'thiago', 'rory', 'cash'];
  for (const x of S.spending){
    const nm = x.what || 'A purchase';
    if (!dOK(x.date) || !(num(x.amount) > 0)) add('bad', 'Purchases', `${nm}: missing date or amount.`);
    else if (!accOK.includes(x.paidFrom)) add('bad', 'Purchases', `${nm} (${dshort(pd(x.date))}): unknown account “${x.paidFrom}”.`);
    if (x.sched && !S.cardlog.some(e => e.id === x.sched)) add('warn', 'Purchases', `${nm}: its card charge is gone.`);
  }
  for (const e of S.cardlog){
    if (!okNum(e.amount) || !dOK(e.date)) add('bad', 'Card', `A card entry (${e.type || '?'}) has no amount or date.`);
    if (e.type === 'scheduled' && !e.klarna && !S.spending.some(x => x.sched === e.id)) add('warn', 'Card', `Upcoming card charge “${e.note || 'charge'}” has no purchase logged with it.`);
  }
}
function checkMoves(dOK, add){
  for (const m of S.moves){
    if (!dOK(m.date) || !(num(m.amount) > 0)) add('bad', 'Transfers', `A move (${mvRoute(m)}) has no date or amount.`);
    if (m.from === m.to) add('bad', 'Transfers', `A move goes from ${mvShort(m.from)} to itself.`);
    if (m.bill && !S.bills.some(b => b.id === m.bill)) add('warn', 'Transfers', `A Vault move points to a bill that’s gone (${dshort(pd(m.date))}).`);
    if (isAdd(m) && (!ADD_WHO[m.added.who] || !ADD_HOW[m.added.how])) add('warn', 'Transfers', `Money added on ${dshort(pd(m.date))} is missing who or where from.`);
  }
  for (const w of S.wise) if (!(num(w.eur) > 0) || !dOK(w.date)) add('bad', 'Wise', 'A Wise transfer has no date or amount.');
}
function selfCheck(){ return once('selfCheck', () => {   // cheap checks on the data, run on every open: things that don't fit, and what looks after the app
  const items = [], t = today(), add = (st2, area, txt) => items.push({st: st2, area, t: txt});
  const okNum = v => typeof v === 'number' ? isFinite(v) : has(v) && isFinite(Number(v));
  const dOK = v => !!pd(v);
  try {
    cardIntHealth(add);
    // bills
    checkBills(add, dOK);
    // purchases
    checkPurchases(dOK, add, okNum);
    // moves and money added
    checkMoves(dOK, add);
    // weeks and money checks
    for (const [k, wk] of Object.entries(S.weeks)) for (const [id, a] of Object.entries(wk.amounts || {})) if (a && has(a.a) && !okNum(a.a)) add('bad', 'Transfers', `Week of ${dshort(pd(k))}: the real amount for ${a.n || id} isn’t a number.`);
    for (const c of S.checks){ for (const k of CHK_KEYS) if (has(c[k]) && !okNum(c[k])) add('bad', 'Money check', `The money check of ${dshort(pd(c.date))}: ${k} isn’t a number.`); if (!dOK(c.date)) add('bad', 'Money check', 'A money check has no date.'); }
    // electricity
    { const rs = (EN().readings || []).filter(r => r.upTo).slice().sort((a, b) => a.upTo.localeCompare(b.upTo));
      for (let i = 1; i < rs.length; i++) if (rs[i].upTo.slice(0, 7) === rs[i - 1].upTo.slice(0, 7) && num(rs[i].kwh) < num(rs[i - 1].kwh)) add('bad', 'Electricity', `The ${dshort(pd(rs[i].upTo))} reading (${rs[i].kwh} kWh) is lower than the one before.`); }
    for (const x of enSuspect()) add('bad', 'Electricity', `The ${dshort(pd(x.r.upTo))} reading (${num(x.r.kwh)} kWh, ${x.rate.toFixed(0)} kWh a day) looks like last month’s total saved as ${enMonth(pd(x.r.upTo))}.`);
    // settings
    const s = st();
    if (!(num(s.transferBills) > 0)) add('bad', 'Setup', 'No weekly Bills Pocket transfer set.');
    if (!(num(s.incomeThiago) > 0) || !(num(s.incomeRory) > 0)) add('warn', 'Setup', 'An income is missing in Setup.');
    if (cardState() && !(num(s.cardApr) > 0)) add('warn', 'Setup', 'The card APR is missing, so interest can’t be worked out.');
    // money that should add up
    const r = latestRec(); if (r && !r.ok && !r.note) add('warn', 'Money check', recHeadline(r));
    { const o = potOwed('bills').owe; if (o > .5) add('idle', 'Bills Pocket', `${money(o)} still to put back in the Bills Pocket (rule 1).`); }
    // what looks after the app is running
    if (pd(st().startedOn) && dayDiff(pd(st().startedOn), t) > 8) for (const x of watchItems()) add('warn', 'What looks after the app', x.t);
    { const a = backupAge(); if (a == null || a > 35) add('idle', 'Backup', a == null ? 'No backup downloaded yet.' : `Last backup ${a} days ago.`); }
    cmpHealth(add);
    taxHealth(add);   // Tax summary: every rule from an official source
    yearHealth(add);   // a closed year report that can't be read
    prepHealth(add);   // Ready: official updates only from allowed sources, kit items, cash at home   // Compare: comparisons pointing at bills or a switch that aren't there any more
  } catch (e) { console.error(e); add('bad', 'System', 'The self-check itself hit an error: ' + (e && e.message || e)); }
  return {items, st: items.some(x => x.st === 'bad') ? 'bad' : items.some(x => x.st === 'warn') ? 'warn' : 'ok'};
}); }
function screenCheck(){   // draws every section, the three Today sheets and both pages of Rory's report (this week and last) off screen, and reports anything broken
  const keep = {tab: S.tab, sub: {...S.sub}, open: S.todayOpen}, bad = [];
  const list = [['today'], ['week'], ['money', ''], ['plan', ''], ['settings', ''], ...SUBS.money.map(([v]) => ['money', v]), ...SUBS.plan.map(([v]) => ['plan', v]), ...SUBS.settings.filter(([v]) => v !== 'health').map(([v]) => ['settings', v]), ...['plus', 'check', 'log', 'add'].map(v => ['today', null, v])];
  const look = (nm, fn) => { let h = ''; try { h = fn(); } catch (e) { bad.push(`${nm}: ${e.message || e}`); return; }
    const txt = h.replace(/<[^>]+>/g, ' '); for (const w of ['NaN', 'undefined', 'Invalid Date']) if (txt.includes(w)) bad.push(`${nm}: shows “${w}”`); };
  try {
    for (const [tab, sub, sheet] of list){ S.tab = tab; if (sub != null && SUBS[tab]) S.sub[tab] = sub; S.todayOpen = sheet || ''; look(`${tab}${sub ? ' → ' + sub : ''}${sheet ? ' → ' + sheet : ''}`, () => sheet ? iosSheet() : VIEWS[tab]()); }
    const ws = weekStartOf(today());
    look('Rory’s report', () => reportFull(ws, reportData(ws)));
    look('Rory’s report (last week)', () => reportFull(addDays(ws, -7), reportData(addDays(ws, -7))));
  } finally { S.tab = keep.tab; S.sub = keep.sub; S.todayOpen = keep.open; }
  return {n: list.length + 2, bad, at: new Date().toISOString()};
}
function vHealth(){
  const H = selfCheck(), C = S.health || {}, sc = S._sc;
  const stLabel = {ok: 'All good', warn: 'Worth a look', bad: 'Needs fixing'};
  const ids = new Set(watchItems().map(x => x.id)), care = (n, sub, at, bad) => `<div class="ios-row"><span class="dot ${bad ? 'warn' : at ? 'ok' : 'idle'}"></span><span class="txt">${n}<small>${sub}</small></span><span class="end">${at ? dayDiff(localDay(at), today()) < 1 ? 'today' : dshort(new Date(at)) : 'not yet'}</span></div>`;
  const rows = L => `<ul class="todo">${L.map(x => `<li class="${x.st}">${x.area ? `<b>${esc(x.area)}</b> ` : ''}<small>${esc(x.t)}</small></li>`).join('')}</ul>`;
  const sugOpen = (C.suggestions || []).map((x, i) => ({x, i})).filter(({x}) => x && x.title && (!x.status || x.status === 'proposed'));   // the number stays the idea's place in the list, so “aprovo a N” always means the same idea
  const news = S.changelog.filter(c => ['system', 'update'].includes(c.kind) && c.date).sort((a, b) => (b.at || b.date).localeCompare(a.at || a.date)).slice(0, 12);
  const byDay = []; for (const c of news){ const g = byDay.find(x => x.d === c.date); if (g) g.l.push(c); else byDay.push({d: c.date, l: [c]}); }
  return `<div class="stack">
    <section class="panel"><header><h2>System health</h2><span class="mut fs85">Version ${APP_VERSION}</span></header>
      <p class="bigline"><b>${H.st === 'ok' ? 'Everything fits' : stLabel[H.st]}</b> <span class="mut">· live check, every time the page opens</span></p>
      ${H.items.length ? rows(H.items) : '<p class="mut">Bills, purchases, transfers, money checks, the card, the Vault, electricity and Setup all fit together. What looks after the app is running.</p>'}
      <div class="actions"><button class="btn" data-act="screenCheck">Check every screen now</button>${sc ? `<span class="mut fs85">${sc.bad.length ? `${sc.bad.length} problem${sc.bad.length > 1 ? 's' : ''}` : `All ${sc.n} sections draw cleanly`}</span>` : ''}</div>
      ${sc && sc.bad.length ? rows(sc.bad.map(b => ({st: 'bad', area: 'Screen', t: b}))) : ''}
    </section>
    <section class="ios-sec"><h2>What looks after the app</h2><div class="ios-list">
      ${care('Every 30 minutes', 'Met Éireann’s warnings for Wexford', (S.weather || {}).at, ids.has('weather'))}
      ${care('Every morning', 'Did everything save, and did the phones get it?', (S.watch || {}).at, !S.watch || !S.watch.at || dayDiff(localDay(S.watch.at), today()) > 1)}
      ${care('Every Sunday, 21:57', 'Claude: the money review, the rules and rates, the preparedness news', SUNDAY.map(([, at]) => at()).sort()[0], ids.has('sunday'))}
      <div class="ios-row"><span class="dot ok"></span><span class="txt">Every change to the app<small>the whole kit of tests on GitHub, before it goes out, and once a week</small></span></div></div></section>
    ${C.at ? `<section class="panel"><header><h2>The last full check with Claude</h2><span class="mut fs85">${esc(dshort(new Date(C.at)))}${C.tests ? ` · ${esc(C.tests)}` : ''}</span></header><p><b>${esc(C.summary || stLabel[C.status] || '')}</b></p>
      ${(C.checks || []).length ? rows(C.checks) : ''}
      ${(C.fixes || []).length ? `<h3>Fixed then</h3>${rows(C.fixes.map(f => ({st: 'ok', t: f.t || f})))}` : ''}</section>` : ''}
    ${sugOpen.length ? `<section class="panel"><header><h2>Ideas waiting for your OK</h2><span class="mut fs85">Nothing is built until Thiago says yes</span></header>
      <div class="ledger">${sugOpen.map(({x, i}) => `<div class="lrow"><span class="n"><b>${i + 1}. ${esc(x.title)}</b><small>${esc(x.why || '')}${x.effort ? ` · Effort: ${esc(x.effort)}` : ''}${x.value ? ` · Value: ${esc(x.value)}` : ''}</small></span></div>`).join('')}</div>
    </section>` : ''}
    ${byDay.length ? `<section class="panel"><header><h2>What’s new</h2><span class="mut fs85">${news.length} recent change${news.length === 1 ? '' : 's'}</span></header>
      ${byDay.map(g => `<h3>${esc(dlong(pd(g.d)))}</h3><ul class="plain">${g.l.map(c => `<li>${esc(capital(bare(c)))}</li>`).join('')}</ul>`).join('')}
    </section>` : ''}
  </div>`;
}
/* ---------- backup: everything in the app, in one file ---------- */
const DATA_COLLS = ['bills', 'cardlog', 'spending', 'wishlist', 'changelog', 'weeks', 'wise', 'checks', 'klarna', 'loans', 'assets', 'moves', 'compare', 'answers', 'prep', 'years', 'brazil'];   // every collection the page uses: loaded on open and saved in the backup. A new feature's collection goes here, and nowhere else
const BK_COLLS = DATA_COLLS.filter(k => k !== 'weeks');
function backupData(){
  const strip = o => { const x = {...o}; return x; };
  return {app: 'Week by Week', kind: 'backup', format: 1, savedAt: new Date().toISOString(),
    config: {settings: strip(S.settings), plan: strip(S.plan), facts: strip(S.facts), advice: strip(S.advice), prep: strip(S.prepCfg || {}), brazil: strip(S.brazilCfg || {}), energy: strip(S.energy), health: strip(S.health)},
    weeks: Object.fromEntries(Object.entries(S.weeks).map(([k, v]) => [k, strip(v)])),
    ...Object.fromEntries(BK_COLLS.map(k => [k, (S[k] || []).map(strip)]))};
}
async function backupDownload(){
  const dl = await appUse('downloads');
  if (!await histAll()) return;   // the whole History goes into the file
  const data = backupData(), blob = new Blob([JSON.stringify(data, null, 1)], {type: 'application/json'}); let saved = false;
  try {
    await dl.save({filename: `Week by Week backup ${iso(today())}.json`, data: blob}); saved = true;
    if (S.db && S.canWrite) await S.db.doc('config/settings').update({lastBackup: iso(today()), lastBackupAt: data.savedAt});
    await logChange('settings', `Backup downloaded: everything in the system on ${dlong(today())} (${S.bills.length} bills, ${S.spending.length} purchases, ${S.checks.length} money checks, ${Object.keys(S.weeks).length} weeks, ${S.changelog.length} History lines).`);
    toast('Backup saved'); render();
  } catch (e) { if (saved) return toast('The file is saved, but the app couldn’t note its date. Try again when the connection is back.');
    if (e && e.code !== 'declined') toast(e && e.code === 'rate_limited' ? 'A save is already waiting. Try again in a moment.' : 'The backup couldn’t be saved here.'); }
}
const backupAge = () => { const d = pd(st().lastBackup); return d ? dayDiff(d, today()) : null; };
function backupPanel(){
  const a = backupAge(), d = pd(st().lastBackup);
  return `<section class="panel" id="backupPanel"><header><h2>Backup</h2><span class="mut fs85">Everything in the system, in one file</span></header>
    <p>${d ? `Last backup: <b>${dlong(d)}</b>${a ? ` (${a} day${a === 1 ? '' : 's'} ago)` : ' (today)'}.` : 'No backup yet.'} Once a month is enough: the To do list reminds you.</p>
    <p class="mut fs88">It saves every bill, purchase, transfer, money check, card payment, electricity reading, setting and the whole History as one file (.json). Keep it in iCloud Drive or Files. If anything is ever deleted by mistake, send the file to Claude and it can be put back.</p>
    <div class="actions"><button class="btn strong" data-act="backup">⬇ Download a backup</button></div></section>`;
}
/* ---------- notifications on this phone (the app's data layer gives 'notify'; each of us chooses for ourselves) ---------- */
const NTF_KINDS = {viewer: [['asks', 'Thiago is asking you'], ['decided', 'Decisions, and anything decided without you'], ['buys', 'Purchases and card charges'], ['shop', 'The shop, cigarettes and drinks'], ['pots', 'Bills Pocket, Vault or emergency fund used'], ['moves', 'Bills paid, transfers and money added'], ['edits', 'Anything changed, undone or deleted'], ['report', 'The weekly report'], ['wins', 'Milestones and surprises']],
  editor: [['answers', 'Rory’s answers and cheers'], ['weather', 'Orange and red weather warnings for Wexford'], ['system', 'Something in the app stopped working']]};
const NTF_STATE = {install: 'To get notifications, open Week by Week from its icon on the Home Screen (in Safari: Share → Add to Home Screen). The iPhone only allows them there, from iOS 16.4.',
  unsupported: 'This browser can’t show notifications from Week by Week.', blocked: 'Notifications are blocked for Week by Week on this phone. Turn them on in the iPhone’s Settings → Notifications → Week by Week, then come back here.',
  off: 'Off on this phone.', on: 'On for this phone.'};
const ntfRole = () => S.canWrite ? 'editor' : 'viewer';
const ntfForm = p => ({...Object.fromEntries(NTF_KINDS[ntfRole()].map(([k]) => [k, p[k] || 'now'])), digestAt: p.digestAt || '21:00', quiet: p.quiet ? 'yes' : 'no', qFrom: (p.quiet || {}).from || '23:00', qTo: (p.quiet || {}).to || '08:00'});
async function ntfLoad(api){ try { const [state, prefs] = await Promise.all([api.state(), api.prefs()]); S.ntf = {api, state, prefs}; S.f.ntf = ntfForm(prefs || {}); } catch (e) { console.warn(e); S.ntf = null; } render(); }
function ntfBody(){
  const N = S.ntf, f = S.f.ntf || {}, kinds = NTF_KINDS[ntfRole()], busy = N.busy ? ' disabled' : '';
  const t = x => `<div class="fld"><span class="label">${esc(x[1])}</span>${seg('ntf', x[0], [['now', 'Right away'], ['evening', 'Evening'], ['off', 'Off']])}</div>`;
  return `<p>${esc(NTF_STATE[N.state] || '')}</p>
    ${N.state === 'off' ? `<div class="actions"><button class="btn strong" data-act="ntfOn"${busy}>Turn on for this phone</button></div>` : N.state === 'on' ? `<div class="actions"><button class="btn" data-act="ntfTest"${busy}>Send me a test</button><button class="btn" data-act="ntfOff"${busy}>Turn off</button></div>` : ''}
    <div class="form">${kinds.map(t).join('')}
      ${kinds.some(([k]) => f[k] === 'evening') ? field('ntf', 'digestAt', 'Evening summary at', {type: 'time'}) : ''}
      <div class="fld"><span class="label">Quiet hours <small>What comes in them waits until they end${ntfRole() === 'editor' ? '; a red weather warning doesn’t wait' : ''}</small></span>${seg('ntf', 'quiet', [['yes', 'Quiet hours'], ['no', 'None']])}</div>
      ${f.quiet === 'yes' ? `${field('ntf', 'qFrom', 'From', {type: 'time'})}${field('ntf', 'qTo', 'To', {type: 'time'})}` : ''}</div>
    ${formEnd(S.errAt === 'ntf', 'ntfSave', 'Save my choices', busy)}
    <p class="mut fs85">Your own choices, on your own account: nobody else sees or changes them. ${ntfRole() === 'viewer' ? 'The shop, cigarettes and drinks can come together in the evening, with the totals.' : 'Rory chooses his in his own app.'}</p>`;
}
function ntfPanel(){ return S.ntf ? `<section class="panel" id="ntfPanel"><header><h2>Notifications</h2><span class="mut fs85">On this phone</span></header>${ntfBody()}</section>` : ''; }
function ntfRoryCard(){ return S.ntf ? `<div class="board">${bsec({k: 'ntf', cls: 'ntf', t: 'Notifications', s: S.ntf.state === 'on' ? 'on for this phone' : 'off on this phone', open: S.ntf.state !== 'on', body: ntfBody()}, false)}</div>` : ''; }
async function ntfDo(fn, after){   // fn runs straight from the tap: the iPhone only asks for permission from a tap
  const N = S.ntf; if (!N || N.busy) return;
  let p; try { p = fn(N.api); } catch (e) { p = Promise.reject(e); }
  N.busy = true; S.errAt = 'ntf'; S.err = ''; render();
  try { const r = await p; const msg = after(r); if (msg) toast(msg); }
  catch (e) { console.warn(e); S.err = /tests in 10 minutes/.test((e && e.message) || '') ? e.message : e && e.code === 'unsupported' ? NTF_STATE.unsupported : 'Couldn’t reach the notifications. Check the connection and try again.'; }
  N.busy = false; render();
}
function ntfSave(){
  const f = S.f.ntf || {}, hm = /^([01]\d|2[0-3]):[0-5]\d$/, kinds = NTF_KINDS[ntfRole()];
  S.errAt = 'ntf';
  if (kinds.some(([k]) => f[k] === 'evening') && !hm.test(f.digestAt || '')) return (S.err = 'Choose the time of the evening summary.', render());
  if (f.quiet === 'yes' && (!hm.test(f.qFrom || '') || !hm.test(f.qTo || ''))) return (S.err = 'Choose when the quiet hours start and end.', render());
  if (f.quiet === 'yes' && f.qFrom === f.qTo) return (S.err = 'The quiet hours start and end at the same time.', render());
  const prefs = {...Object.fromEntries(kinds.map(([k]) => [k, f[k] || 'now'])), digestAt: f.digestAt || '21:00', quiet: f.quiet === 'yes' ? {from: f.qFrom, to: f.qTo} : null};
  return ntfDo(n => n.save(prefs), r => { S.ntf.prefs = r; S.f.ntf = ntfForm(r || {}); return 'Saved'; });
}
/* ---------- History ---------- */
/* History is loaded from last month on (every decision too); the older lines come when they're needed: a tap in History, an older week of the report, the backup */
const histFrom = () => S.db ? S.db.history.from() : null;
async function histAll(){ try { await S.db.history.all(); return true; } catch (e) { console.warn(e); toast('Couldn’t load the older History. Check the connection and try again.'); return false; } }
const bare = c => String(c.text || '').replace(/^System (fix|update)( \([^)]*\))?: /, '');   // a History line without the words its tag already says
function vHistory(){
  const list = S.changelog.slice().sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  const KN = {bill:'Bill', settings:'Setup', card:'Card', decision:'Decision', wishlist:'Wishlist', transfer:'Transfer', check:'Money check', loan:'Loan', plan:'Plan', balance:'Balance', spending:'Purchase', facts:'Rules and rates'};
  return `<div class="stack">
    ${S.canWrite ? `<section class="panel"><header><h2>Record a decision</h2></header><p class="mut">Big choices worth remembering: a purchase you agreed on, a new rule, a plan for the card.</p>
      <div class="form">${field('dec', 'text', 'What did you decide', {area:true, wide:true, ph:'We agreed: no new games until the card is at €0.'})}</div>
      <div class="actions"><button class="btn strong" data-act="decSave">Save to history</button></div></section>` : ''}
    <section class="panel"><header><h2>Every change</h2><span class="mut fs85">Recorded automatically</span></header>
    ${list.length ? entryWeeks('hist', list.map(c => ({id: c.id, d: pd(c.date) || localDay(c.at), draw: () => ({what: esc(capital(bare(c).replace(/^(Purchase|Week of [^:]+): /, '')).slice(0, 90)), amt: `<span class="chip idle">${esc(KN[c.kind] || capital(String(c.kind || '')))}</span>`, body: `<p class="fs90">${esc(c.text || '')}</p>`})}))) : '<p class="mut">Nothing yet. The first bill you add will show up here.</p>'}
    ${histFrom() ? `<div class="actions"><button class="btn" data-act="histAll"${S.busy ? ' disabled' : ''}>${S.busy ? 'Getting it…' : `Show History before ${dlong(pd(histFrom()))}`}</button></div>` : ''}</section></div>`;
}
