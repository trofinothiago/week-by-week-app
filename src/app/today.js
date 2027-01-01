/* ==== Today: what needs us now, the tiles, the To do list ==== */
function vTodayIOS(){   // how much there is, the one thing to do, and the rest one tap away
  const fl = flow(), t = today(), ws = weekStartOf(t), we = addDays(ws, 6), cs = cardState(), sk = streak(), pr = project(0);
  const J = jointShow(ws), P = fl.configured ? planState() : null, known = essentialsKnown();
  const todos = todoList(), R = lastWeekOpen() ? null : route(), nx = R && !(todos[0] && todos[0].st === 'bad') && !payToDo().some(x => !inRoute(x)) ? {html: '', used: 0} : iosNext(todos), rest = todos.slice(nx.used);
  const ef = P ? P.sim.e0.amount : num(PL().efBalance), big = J.now != null ? J.now : J.v, N = woNow(), AD = fl.configured ? advisor() : null, wait = !!R && !R.ready && R.now != null && R.now < R.left;   // before payday the Joint can hold less than the week's limit: the smaller one is what we have
  const stat = (label, v, sub, to, icon, col, part) => `<button type="button" class="ios-row" data-act="tab" data-to="${to}"><span class="ios-chip ${col}">${ico(icon)}</span><span class="txt">${label}<small>${sub}</small></span><span class="end"><b>${v}</b>${ico('chev')}</span>${part == null ? '' : `<span class="bar ${col}" aria-hidden="true"><i style="width:${Math.round(Math.min(1, Math.max(0, part)) * 100)}%"></i></span>`}</button>`;
  const lim = num(st().cardLimit), card = stat('Card owes', cs ? m0(cs.bal) : '—', cs ? (pr && pr.payoff ? `€0 by ${fMYL.format(pr.payoff).replace(/ 20/, ' ’')}` : 'not clear yet') : 'Log it', 'debts', 'card', 'c-card', cs && lim > 0 ? cs.bal / lim : null), fund = stat('Emergency fund', m0(ef), P ? `of ${m0(P.sim.T.starter)}` : '', 'plan', 'umbrella', 'c-bills', P && P.sim.T.starter > 0 ? ef / P.sim.T.starter : null);
  const main = (to, label, v, neg, rest) => `<button type="button" class="hn" data-act="tab" data-to="${to}"><small>${label}${ico('chev')}</small><b class="${neg ? 'neg' : ''}">${v}</b>${rest}</button>`;
  const hero = `<section class="ios-hero">${N ? todayTop(main, R, N, AD, wait)
      : main('spending', J.now != null ? 'In the Joint now' : known ? 'Free money' : 'Joint, for the shop', fl.configured ? money(big) : '—', big < 0, `<small>${!fl.configured ? 'Set up the incomes' : jointSub(J, money, `(${fWD.format(J.when || t)} ${(J.when || t).getDate()})`)}</small>`)}
    ${quickRow()}<div class="hs">${N && !wait ? stat(J.now != null ? 'In the Joint now' : 'Joint', fl.configured ? m0(big) : '—', fl.configured ? jointSub(J, m0, '') : 'Set up the incomes', 'spending', 'wallet', 'c-joint') : ''}${card}${fund}${N ? '' : stat('No slips', sk ? `${sk.days} day${sk.days === 1 ? '' : 's'}` : '—', keptByNo() > 0 ? `${m0(keptByNo())} kept` : 'in a row', 'rules', 'medal', 'c-pocket')}</div></section>`;
  const shown = S.todoAll ? rest : rest.slice(0, 4);
  const todoRow = x => { const [t1, t2] = todoParts(x.txt), act = x.act && x.btn && S.canWrite ? `data-act="${x.act}" data-id="${esc(x.id || '')}"` : x.to ? `data-act="tab" data-to="${x.to}"` : ''; return `<button type="button" class="ios-row long" ${act}><span class="dot ${x.st}"></span><span class="txt"><b>${esc(t1)}</b>${t2 ? `<small>${esc(t2)}</small>` : ''}</span><span class="end">${x.act && x.btn && S.canWrite ? `<span class="tint">${esc(x.btn)}</span>` : ''}${act ? ico('chev') : ''}</span></button>`; };
  const items = billsInRange(t, we), fD = new Intl.DateTimeFormat('en-IE', {weekday: 'short'}), left = items.filter(it => !itemPaid(it)), still = left.reduce((a, it) => a + itemAmt(it), 0);
  const outRow = it => { const paid = itemPaid(it), acc = it.b ? ACC[it.b.account]?.short || '' : it.kl ? 'Klarna' : it.ln ? 'Finance' : it.due ? 'AIB card' : 'Card'; return `<div class="ios-row${paid ? ' done' : ''}"><span class="ios-day"><small>${esc(fD.format(it.d))}</small><b>${it.d.getDate()}</b></span><span class="txt">${esc(String(itemName(it)))}<small>${esc(acc)}${paid ? ' · paid' : ''}</small></span><span class="end">${paid ? ico('check') : ''}${it.due ? 'Pay' : `${it.b && it.b.variable && !paid ? '≈ ' : ''}${money(itemAmt(it))}`}</span></div>`; };
  const bad = rest.filter(x => x.st === 'bad').length, open = S.wishlist.filter(w => w.status === 'waiting').length;
  return `<div class="stack">${hero}${lastWeekOpen() ? '' : routePanel()}${nx.html}${achTodayCard()}<div class="ios-list folds">
    ${rest.length ? foldRow('today:todo', 'check', 'c-joint', 'To do', bad ? `${bad} need${bad === 1 ? 's' : ''} attention` : 'When you have a minute', `${shown.map(todoRow).join('')}${rest.length > 4 ? `<button class="ios-more" data-act="todoAll">${S.todoAll ? 'Show less' : `Show all ${rest.length}`}</button>` : ''}`, rest.length) : ''}
    ${foldRow('today:out', 'week', 'c-bills', 'Going out this week', left[0] ? `Next: ${esc(String(itemName(left[0])))}, ${fD.format(left[0].d)} ${left[0].d.getDate()}` : 'Nothing else goes out', items.map(outRow).join('') || '<p class="mut">Nothing else goes out this week.</p>', money(still))}
    ${S.canWrite ? `<button type="button" class="ios-row" data-act="todayOpen" data-v="need"><span class="ios-chip c-personal">${ico('wallet')}</span><span class="txt"><b>I need money</b><small>What each account would cost</small></span><span class="end">${ico('chev')}</span></button>` : ''}
    ${open ? foldRow('today:more', 'leaf', 'c-pocket', 'Wishlist', `${open} waiting`, wishPanel(AD, {compact: true})) : ''}</div></div>`;
}
const lastWeekOpen = () => once('lastWeekOpen', () => {   // how many of last week's transfers nobody confirmed: every balance waits for them. A card payment on its own isn't counted: the way out already follows what was really paid
  const w0 = addDays(weekStartOf(today()), -7), W0 = S.weeks[iso(w0)] || {}, tr = W0.transfers || {}, s0 = pd(st().startedOn); if (!flow().configured || !s0 || s0 > w0) return 0;
  const n = stepsFor(w0).filter(x => x.amount > 0 && !['aib', 'card'].includes(x.id) && !tr[x.id]).length;
  return n ? n + (weekCardPay(iso(w0)) ? 0 : 1) : 0;
});
function todayTop(main, R, N, AD, wait){   // Today's big number while the way out runs: what's left to live on, or what the Joint really holds until payday when that's less
  const v = weekLeft(), open = lastWeekOpen(), less = !R && v < N.left - .005, more = open ? '<small class="neg">Last week isn’t confirmed yet: this number will change.</small>' : `${AD ? `<small>For wants: ${money(AD.allowance)} · ${MODE[AD.mode].label.toLowerCase()} week</small>` : ''}${N.slips.length && !N.P.done ? `<small class="neg">This week repeats its step: ${N.slips.map(x => WO_SLIP[x]).join(', ')}.</small>` : ''}`;
  if (wait) return main('spending', 'In the Joint until payday', money(R.now), R.now < 0, `<small>Payday is ${fDay.format(R.day)} ${dshort(R.day)}. Then ${money(R.left)} to live on until Sunday.</small>${more}`);
  const owes = (cardState() || {}).bal > 0; return main('wayout', N.P.done ? 'Our week' : `Way out · step ${N.w.k} of ${N.P.W.steps}`, money(v), v < 0, `<small>${v < 0 ? 'over this week’s limit' : less ? 'all the Joint has until payday' : 'left to live on this week'}${owes ? ` · ${money(N.w.card)} to the card` : ''}</small>${more}`);
}
const QUICK = [['todayOpen', 'log', 'plus', 'Log'], ['todayOpen', 'check', 'shield', 'Check'], ['todayOpen', 'add', 'addin', 'Add money'], ['tab', 'week', 'euro', 'Pay'], ['tab', 'bills', 'pay', 'Bills'], ['tab', 'wayout', 'steps', 'Way out']];
function quickRow(){   // the things done most, one tap away: the row slides sideways
  if (!S.canWrite) return '';
  return `<div class="ios-quick">${QUICK.map(([act, to, icon, label]) => `<button type="button" data-act="${act}" ${act === 'tab' ? 'data-to' : 'data-v'}="${to}"><span>${ico(icon)}</span>${label}</button>`).join('')}</div>`;
}
/* ---------- Today ---------- */
function todoList(){   // Today's To do list: everything that needs us, worst first
  const out = [], t = today(), ws = weekStartOf(t), C = {t, ws, wsI: iso(ws), fl: flow(), cs: cardState()};
  const add = (st2, txt, to, btn) => out.push({st: st2, txt, to, btn});
  todoSetup(C, add); todoMonth(C, add);
  for (const v of varTodos()) add(v.st, v.txt, 'bills', 'Log it');
  for (const v of energyTodos()) add(v.st, v.txt, 'energy', 'Electricity');
  for (const v of reviewTodos()) out.push({id: '', ...v});
  for (const v of cmpTodos()) out.push(v);
  woTodos(out);
  for (const v of prepTodos()){ if (v.top) out.unshift(v); else out.push(v); }   // Ready: an official warning goes first
  todoRecords(C, out); todoBills(C, add); todoPots(C, add); brTodos(add); todoIncome(C, add); todoWeek(C, add, out);
  const rank = {bad: 0, warn: 1, idle: 2, ok: 3};
  return out.sort((a, b) => rank[a.st] - rank[b.st]);
}
function todoSetup({t, fl, cs}, add){   // what's missing, what doesn't add up, and money to send to Brazil
  if (!fl.configured) add('bad', 'Add both incomes and the weekly transfers.', 'setup', 'Open Settings');
  if (!S.bills.length) add('bad', 'Add your bills, starting with the mortgage.', 'bills', 'Add bills');
  if (!cs) add('warn', 'Log the AIB card balance from the AIB app.', 'week', 'Money check');
  const r = latestRec(); if (r && !r.ok && !r.note) add('bad', `${recHeadline(r)} Log it or explain it.`, 'week', 'Sort it out');
  { const H = selfCheck(), bad = H.items.filter(x => x.st === 'bad'); if (bad.length) add('bad', `System check: ${bad.length === 1 ? bad[0].t.replace(/\.$/, '') : `${bad.length} things in the data don’t fit`}. Settings → System shows what and where.`, 'system', 'Open'); }
  if (fl.configured) for (const m of dueMoves(addDays(t, 1), 3).filter(m => m.abroad && !moveDone(m))) add('idle', `${m.b.name}: send ${money(m.amount)} through Wise on ${fWD.format(m.sendBy)} ${dshort(m.sendBy)}. It shows up in Pay that day.`, '', '');
}
function todoMonth({t, fl, cs}, add){   // the card's statement and payment, the month heading for red, and what to do today in Week
  { const ci = cardIntTodo(); if (ci) add('warn', `The AIB statement of ${dshort(ci.c.S)} is out: type the interest it charged (“Interest Charged”, page 1). Until then the system uses an estimate, about ${money(ci.est)}.`, 'debts', 'Type it'); }
  const cc = cardCycles(); if (cc && cs && cs.bal > 0){ const c = cc.list.filter(x => x.D && x.D >= t && x.S < t).sort((a, b) => a.D - b.D)[0];   // the minimum payment: never missed
    if (c){ const M = cardMinFor(c), left = Math.round((M.due - cardPaidIn(c)) * 100) / 100, by = cardMinBy(c); if (left > .005 && dayDiff(t, by) <= 7) add('bad', `Pay ${money(left)} to the AIB card by ${fWD.format(by < t ? t : by)} ${dshort(by < t ? t : by)}: we pay ${money(M.due)} of the ${dshort(c.S)} statement (10%, or the minimum of ${money(M.min)} if more), due ${dshort(c.D)}. A missed minimum costs a €7 fee.`, 'debts', 'Open'); } }
  { const m0 = monthResult(t), e = m0 && !m0.partial ? monthEnding(m0) : null; if (fl.configured && e != null && e < 0) add('bad', `This month is on track to end ${money(-e)} in the red.`, 'balance', 'See why'); }
  { const pn = payToDo().filter(x => !inRoute(x)); if (pn.length){ const n = k => pn.filter(x => x.kind === k).length, parts = [n('step') ? `${n('step')} transfer${n('step') > 1 ? 's' : ''}` : '', n('move') ? `${n('move')} Vault move${n('move') > 1 ? 's' : ''}` : '', n('card') ? 'the card payment' : '', n('stmt') ? 'the card statement' : '', n('bill') ? `${n('bill')} bill${n('bill') > 1 ? 's' : ''}` : ''].filter(Boolean); add(pn.some(x => x.late && (x.kind === 'move' || (x.kind === 'bill' && !['bills', 'card'].includes(x.b.account)))) ? 'bad' : 'warn', `To do today in Week: ${parts.join(', ')}.`, 'week', 'Open Week'); } }
}
function todoRecords({t}, out){   // the monthly backup, a transfer to Brazil with no bill behind it, and last year's report to close
  { const y = yearToClose(); if (y) out.push({st: 'warn', txt: `${y} is over: check its year report and close it for good. Rory is told it’s ready.`, to: 'year'}); }
  if (S.canWrite && S.bills.length && pd(st().startedOn) && dayDiff(pd(st().startedOn), t) >= 7){ const a = backupAge(); if (a == null || a >= 31) out.push({st: 'idle', txt: a == null ? 'Download a backup of the system: one file with everything in it. Once a month is enough.' : `Monthly backup: the last one was ${a} days ago.`, act: 'backup', id: '', btn: 'Download'}); }
  for (const w of wiseUnlinked()) out.push({st: 'warn', txt: `${w.purpose || 'A transfer to Brazil'} (${dshort(pd(w.date))}, ${money(w.eur)}) isn’t a bill yet: nothing is being saved for the next transfer. Add it as a bill.`, act: 'wiseToBill', id: w.id, btn: 'Add it'});
}
const dipTodo = () => { const T = pocketTop(); return !!T && dayDiff(today(), T.first.d) <= 45 && !(woNow() && T.days.length); };   // a dip in the Bills Pocket no payday's route is left to fill: To do says it, with what was taken by hand inside
function todoBills({t}, add){   // will every bill find its money, is there room for new ones, and next year's instalments
  { const A = dueAdvice(), R = billRoom();   // will every bill find its money, and is there room for new ones
    const T = pocketTop(), top = !!T && dayDiff(t, T.first.d) <= 45; if (dipTodo()) add('bad', `Put ${money(T.amt)} in the Bills Pocket: once, by ${fWD.format(T.by)} ${dshort(T.by)}, for ${T.first.name}. The weekly transfer stays at ${money(st().transferBills)}.`, 'budget', 'See why');
    else if (A && !woPlan()) for (const x of A.list.slice(0, 1)) add('idle', `${x.b.name} would sit better on the ${ordinal(x.day)} of the month.`, 'budget', 'See why');
    if (A && A.joint && A.joint.first && dayDiff(t, A.joint.first.d) <= 45) add('bad', `Joint account: ${money(A.joint.first.short)} short on ${fWD.format(A.joint.first.d)} ${dshort(A.joint.first.d)}, before the next pay. Keep ${money(Math.ceil(-A.joint.min.v))} more aside after payday.`, 'budget', 'See why');
    const why = R && R.st === 'bad' ? R.why.filter(w => !(top && /^the Bills Pocket would be/.test(w))) : [];   // a Bills Pocket short is already the top-up above
    if (why.length) add('warn', `Don’t take on any new bill or payment plan right now: ${why.join('; ')}.`, 'budget', 'See why'); }
  for (const b of activeBills().filter(x => x.freq === 'instal' && x.renews !== false)){   // a yearly plan that ends: next year's amount has to come in
    const x = instStatus(b); if (!x || x.later) continue;
    const dl = dayDiff(t, x.last.d);
    if (dl < 0) add('warn', `${b.name}: this period’s ${x.n} payment${x.n === 1 ? '' : 's'} ended on ${dshort(x.last.d)}. When next year’s amount arrives, add it (Bills → Edit → Add the next period), so the Bills Pocket and the plan keep up.`, 'bills', 'Open Bills');
    else if (dl <= 30) add('idle', `${b.name}: the last payment (${x.last.k}/${x.last.n}) is on ${dshort(x.last.d)}. When next year’s amount arrives, add it in Bills → Edit → Add the next period.`, 'bills', 'Open Bills');
  }
}
function todoPots({t}, add){   // money taken from the emergency fund, the Bills Pocket or the Vault: put it back
  { const e = efSeries();   // the emergency fund: refill what was taken, and count its interest
    const os = e.outs.filter(o => dayDiff(pd(o.day), t) <= 365 && e.amount < o.before - .5), o = os[os.length - 1];   // one line, however many times it was used
    if (o) add('warn', `Refill the emergency fund: it’s ${money(efOwed())} short of where it was${os.length > 1 ? ` (used ${os.length} times, the last on ${dshort(pd(o.day))}${o.m && o.m.note ? `: ${o.m.note}` : ''})` : `, after ${money(-o.v)} was taken out on ${dshort(pd(o.day))}${o.m && o.m.note ? ` (${o.m.note})` : ''}`}. Its weekly transfer refills it first (rule 8).`, 'transfers', 'Log a move');
    for (const [acc, rule, nm] of [['bills', 1, 'the Bills Pocket']]){   // money taken from it by hand: put it back. The Vault's comes back when each bill has its money by its date (rule 2, agreed 28 Dec 2026): what's really missing is in the route, or short above
      const {took, from, owe} = potOwed(acc), R = route(), onWay = R && R.steps.some(s => s.id === acc && !s.done && s.extra > .005);
      if (owe > 0.5 && (onWay || !dipTodo())) add('warn', `Put ${money(owe)} back in ${nm}: ${(() => { const g = [...new Map(took.map(x => [x.receipt || x.id, x])).values()], buys = g.filter(x => x.what), nm = x => String(x.what).split(' · ')[0];
        return g.length === 1 ? (buys.length ? `it paid for ${nm(g[0])} on ${dshort(pd(g[0].date))}` : `it was taken out by hand on ${dshort(pd(g[0].date))}`)
          : buys.length === g.length ? `it paid for ${g.length} purchases since ${dshort(pd(from))}: ${g.map(nm).join(' and ')}` : `it was used ${g.length} times since ${dshort(pd(from))}`; })()} (rule ${rule}). ${onWay ? `It’s in ${routeName(R)}.` : woNow() ? 'The next payday’s route brings it back.' : `When it’s back, log the move to ${nm} (not as the planned transfer).`}`, 'transfers', 'Log a move');
    }
    if (efInUse() && !(efAer() > 0)) add('idle', `If the emergency fund is in a savings account that pays interest, add its rate (AER) in Settings → Plan settings so the fund counts it. Revolut’s joint savings shows ${fact('revolutSavingsAer').v}% now.`, 'setup', 'Add it'); }
}
function todoIncome({t, ws}, add){   // paydays moved by a bank holiday, social welfare changes, the Irish rules and rates
  for (const who of ['thiago', 'rory']){ const p2 = payDate(who, ws), p3 = payDate(who, addDays(ws, 7));   // bank holidays: the money comes early
    for (const [x, w] of [[p2, ws], [p3, addDays(ws, 7)]]) if (!((S.weeks[iso(w)] || {}).transfers || {})[who] && x && x.moved && x.d >= t && dayDiff(t, x.d) <= 7) add('idle', `${x.why.replace(/\.$/, '')}: ${WHO_INC[who].name}’s ${incWord(who)} comes on ${fWD.format(x.d)} ${dshort(x.d)} instead of ${fWD.format(x.base)} ${dshort(x.base)}. Pay shows the transfer that day.`, 'pay', 'Open Pay'); }
  for (const who of ['thiago', 'rory'].filter(w => incType(w) === 'welfare')){ const ib = fact('illnessBenefit'), nx = ib.next, inc = incWeekly(who), nm = WHO_INC[who].name;   // social welfare changes that touch our income
    const B = benefitRise(), R = route(); if (B && B.who === who){ if (lastWeekOpen() || !(R && R.steps.some(s => s.id === who))) add('idle', benefitNote(B), 'week', 'Open Week'); }
    else if (nx && pd(nx.from) && inc > 0 && inc < num(nx.v) - .005 && dayDiff(today(), pd(nx.from)) <= 21 && dayDiff(pd(nx.from), t) <= 35) add('idle', `Social welfare goes up in January (Illness Benefit maximum ${money(ib.v).replace('.00', '')} → ${money(nx.v).replace('.00', '')} a week). When ${nm}’s first new payment lands, change the income in Settings, then confirm that pay.`, 'setup', 'Open Settings');
    const cb = fact('christmasBonus'), w = pd(cb.week); if (w && inc > 0 && dayDiff(t, w) <= 21 && dayDiff(w, t) <= 7) add('idle', `Christmas Bonus, week of ${dshort(w)}: Illness Benefit gets it only after 12 months on the payment. If it arrives, log it in Transfers (${nm} → Joint, an extra move) and decide together where it goes.`, 'transfers', 'Transfers'); }
  if (dayDiff(pd(factsCheckedOn()), t) > 9) add('idle', `Irish rules and rates were last checked on ${dshort(pd(factsCheckedOn()))}. Claude’s Sunday review may have missed a week: see Settings → Rules.`, 'rules', 'See them');
}
function todoWeek({t, ws, wsI, fl}, add, out){   // the week: card charges to log, the money check, the advisor, the plan, the report to Rory
  for (const e of S.cardlog.filter(e => e.type === 'scheduled' && !S.spending.some(x => x.sched === e.id))) out.push({st: 'bad', txt: `Log ${e.note || 'a card charge'} as a purchase: ${money(e.amount)}, on the card ${dshort(pd(e.date))}. Rory’s report doesn’t show it yet. Say who it’s for, need or want, and whether Rory knew.`, act: 'schLog', id: e.id, btn: 'Log it'});
  { const miss = lastWeekOpen(); if (miss) out.splice(out.filter(x => x.top).length, 0, {st: 'bad', txt: `Confirm last week’s transfers first: ${miss === 1 ? '1 is' : `${miss} are`} still open. Until then the balances here aren’t right. One that wasn’t made: save it as 0.`, act: 'wkLast', id: '', btn: 'Open'}); }   // under an official warning, above everything else
  const lastChk = sortedChecks().pop();
  if (fl.configured && (!lastChk || pd(lastChk.date) < ws)) add('idle', 'This week’s money check: copy 6 balances, 2 minutes.', 'week', 'Do it');
  { const AD = fl.configured ? advisor() : null;   // the advisor's week: tighten, Sunday's sweep, wishlist answers
    if (AD && AD.mode === 'tighten' && !woNow()) add('warn', `Tighten week, needs only: ${AD.red.join('; ')}.`, 'plan', 'Why');   // with the way out running, Today's top says it
    if (AD && t.getDay() === 0 && AD.sweep >= 1) add('idle', `Sunday: after the shop, cigarettes and drinks, about ${money(AD.sweep)} of free money is left. If it’s really there, send it to ${AD.sweepName} (Money → Transfers). If not, nothing goes.`, 'transfers', 'Log it');
    if (AD && !AD.hasBudgets) add(AD.learned && AD.learned.none ? 'warn' : 'idle', AD.learned && AD.learned.none ? `No shop, cigarettes or drinks logged in ${AD.learned.weeks} weeks, so nothing in the Joint account counts as free and nothing goes to the plan on Sunday. Log them each time (Today → Log a purchase; “Split a receipt” for a mixed one), under Groceries, Cigarettes or Drinks.` : `Log the shop, cigarettes and drinks each time you buy them${AD.learned && AD.learned.from ? `: from ${dshort(addDays(AD.learned.from, 14))} the system knows what they really cost each week` : ''}.`, '', '');
    const okW = AD ? wishItems().filter(w => wishVerdict(w, AD).st === 'ok') : []; if (okW.length) add('idle', `Wishlist: ${okW.map(w => `${w.what} (${money(w.price)})`).join(', ')} ${okW.length > 1 ? 'are' : 'is'} OK to buy now, with Rory.`, 'plan', 'See');
    const told = wishItems().filter(w => w.told !== 'yes'); if (told.length) add('idle', `Tell Rory about ${told.map(w => w.what).join(', ')} on the wishlist: until then the answer is wait.`, 'plan', 'Open'); }
  if (fl.configured && !woNow()){ const m = planMoves(planState()).find(x => (x.st === 'bad' || x.st === 'warn') && !/money check|left the accounts|isn’t logged|more than expected|Bills Pocket review|in the Bills Pocket once|a week on average now/.test(x.t)); if (m) add(m.st, m.t.replace(/<[^>]+>/g, ''), 'plan', 'Open the plan'); }
  const wk = S.weeks[wsI] || {};
  if (fl.configured) add(wk.sent ? 'ok' : 'idle', wk.sent ? `This week’s report went to Rory on ${dshort(pd(wk.sent))}.` : 'Send this week’s report to Rory.', 'week', wk.sent ? '' : 'Report');
}
