/* ==== Today: what needs us now, the tiles, the To do list ==== */
function todayHeading(AD, P){
  const md = MODE[AD.mode], f = AD.order[AD.nowIdx], sig = signals(), L = trendLight(trendData(), sig), T = trendLines(sig), [state, head] = L.head.split(': ');
    const line = (cls, mark, x) => `<span class="tline ${cls}"><b class="inl">${mark}</b> ${esc(x.t)}${x.cost ? `<small>${esc(x.cost)}</small>` : ''}</span>`;
    return `<details data-fold="today:head"${(S.eOpen || {})['today:head'] ? ' open' : ''}><summary class="ios-row"><span class="tlight ${L.st}" role="img" aria-label="${esc(L.head)}"><i class="r"></i><i class="a"></i><i class="g"></i></span><span class="txt"><b>${esc(capital(head || state))}</b><small>${md.label} week${T.bad[0] ? ` · ${T.bad.length} thing${T.bad.length === 1 ? '' : 's'} sinking us` : ''}</small></span><span class="end">${ico('chev')}</span></summary>
      <div class="foldbody">${L.why ? `<p class="mut">${head ? `${esc(state)}. ` : ''}${esc(L.why.replace(/([▲▼]) /g, '$1\u00a0'))}</p>` : ''}${T.bad.map(x => line('bad', '✕', x)).join('')}${T.good.map(x => line('ok', '✓', x)).join('')}
      <div class="kv">${P ? `<span>Stage</span><span>${P.cur + 1} of 6</span>` : ''}<span>For wants this week</span><span>${money(AD.allowance)}</span></div>${f ? `<p class="mut">Focus: ${esc(f.t)}</p>` : ''}
      <button class="btn" data-act="tab" data-to="advisor">Open the Advisor</button></div></details>`;
}
function vTodayIOS(){   // how much there is, the one thing to do, and the rest one tap away
  const fl = flow(), t = today(), ws = weekStartOf(t), we = addDays(ws, 6), cs = cardState(), sk = streak(), pr = project(0);
  const J = jointShow(ws), P = fl.configured ? planState() : null, known = essentialsKnown();
  const todos = todoList(), nx = iosNext(todos), rest = todos.slice(nx.used);
  const ef = P ? P.sim.e0.amount : num(PL().efBalance), big = J.now != null ? J.now : J.v;
  const stat = (label, v, sub, to) => `<button type="button" data-act="tab" data-to="${to}"><small>${label}</small><b>${v}</b><small>${sub}</small></button>`;
  const hero = `<section class="ios-hero"><button type="button" class="hn" data-act="tab" data-to="spending"><small>${J.now != null ? 'In the Joint now' : known ? 'Free money' : 'Joint, for the shop'}</small><b class="${big < 0 ? 'neg' : ''}">${fl.configured ? money(big) : '—'}</b><small>${!fl.configured ? 'Set up the incomes' : jointSub(J, money, `(${fWD.format(J.when || t)} ${(J.when || t).getDate()})`)}</small></button>
    <div class="hs">${stat('Card owes', cs ? m0(cs.bal) : '—', cs ? (pr && pr.payoff ? `€0 by ${fMYL.format(pr.payoff).replace(/ 20/, ' ’')}` : 'not clear yet') : 'Log it', 'debts')}${stat('Emergency fund', m0(ef), P ? `of ${m0(P.sim.T.starter)}` : '', 'plan')}${stat('No slips', sk ? `${sk.days} day${sk.days === 1 ? '' : 's'}` : '—', keptByNo() > 0 ? `${m0(keptByNo())} kept` : 'in a row', 'rules')}</div></section>`;
  const AD = fl.configured ? advisor() : null;
  const adv = AD ? todayHeading(AD, P) : '';
  const shown = S.todoAll ? rest : rest.slice(0, 4);
  const todoRow = x => { const [t1, t2] = todoParts(x.txt), act = x.act && x.btn && S.canWrite ? `data-act="${x.act}" data-id="${esc(x.id || '')}"` : x.to ? `data-act="tab" data-to="${x.to}"` : ''; return `<button type="button" class="ios-row long" ${act}><span class="dot ${x.st}"></span><span class="txt"><b>${esc(t1)}</b>${t2 ? `<small>${esc(t2)}</small>` : ''}</span><span class="end">${x.act && x.btn && S.canWrite ? `<span class="tint">${esc(x.btn)}</span>` : ''}${act ? ico('chev') : ''}</span></button>`; };
  const items = billsInRange(t, we), fD = new Intl.DateTimeFormat('en-IE', {weekday: 'short'}), left = items.filter(it => !itemPaid(it)), still = left.reduce((a, it) => a + itemAmt(it), 0);
  const outRow = it => { const paid = itemPaid(it), acc = it.b ? ACC[it.b.account]?.short || '' : it.kl ? 'Klarna' : it.ln ? 'Finance' : it.due ? 'AIB card' : 'Card'; return `<div class="ios-row${paid ? ' done' : ''}"><span class="ios-day"><small>${esc(fD.format(it.d))}</small><b>${it.d.getDate()}</b></span><span class="txt">${esc(String(itemName(it)))}<small>${esc(acc)}${paid ? ' · paid' : ''}</small></span><span class="end">${paid ? ico('check') : ''}${it.due ? 'Pay' : `${it.b && it.b.variable && !paid ? '≈ ' : ''}${money(itemAmt(it))}`}</span></div>`; };
  const wish = wishPanel(AD, {compact: true}), bad = rest.filter(x => x.st === 'bad').length, open = S.wishlist.filter(w => w.status === 'waiting').length;
  return `<div class="stack">${hero}${nx.html}<div class="ios-list folds">${woTodayRow()}${adv}
    ${rest.length ? foldRow('today:todo', 'check', 'c-joint', 'To do', bad ? `${bad} need${bad === 1 ? 's' : ''} attention` : 'When you have a minute', `${shown.map(todoRow).join('')}${rest.length > 4 ? `<button class="ios-more" data-act="todoAll">${S.todoAll ? 'Show less' : `Show all ${rest.length}`}</button>` : ''}`, rest.length) : ''}
    ${foldRow('today:out', 'week', 'c-bills', 'Going out this week', left[0] ? `Next: ${esc(String(itemName(left[0])))}, ${fD.format(left[0].d)} ${left[0].d.getDate()}` : 'Nothing else goes out', items.map(outRow).join('') || '<p class="mut">Nothing else goes out this week.</p>', money(still))}
    ${foldRow('today:more', 'leaf', 'c-pocket', 'Wishlist and reminder', open ? `${open} waiting` : 'Nothing waiting', `${wish}<p class="ios-quote">“${esc(todaysShield())}”</p>`)}</div></div>`;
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
  todoRecords(C, out); todoBills(C, add); todoPots(C, add); todoIncome(C, add); todoWeek(C, add, out);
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
function todoMonth({t, fl, cs}, add){   // the card's statement and payment, the month heading for red, and what to do today in Pay
  { const ci = cardIntTodo(); if (ci) add('warn', `The AIB statement of ${dshort(ci.c.S)} is out: type the interest it charged (“Interest Charged”, page 1). Until then the system uses an estimate, about ${money(ci.est)}.`, 'debts', 'Type it'); }
  const cc = cardCycles(); if (cc && cs && cs.bal > 0){ const c = cc.list.filter(x => x.D && x.D >= t && x.S < t).sort((a, b) => a.D - b.D)[0];   // the minimum payment: never missed
    if (c){ const M = cardMinFor(c), left = Math.round((M.min - cardPaidIn(c)) * 100) / 100, by = cardMinBy(c); if (left > .005 && dayDiff(t, by) <= 7) add('bad', `Pay ${money(left)} to the AIB card by ${fWD.format(by < t ? t : by)} ${dshort(by < t ? t : by)}: the minimum (${money(M.min)}) is due ${dshort(c.D)}. A missed minimum costs a €7 fee.`, 'debts', 'Open'); } }
  { const m0 = monthResult(t), e = m0 && !m0.partial ? monthEnding(m0) : null; if (fl.configured && e != null && e < 0) add('bad', `This month is on track to end ${money(-e)} in the red.`, 'balance', 'See why'); }
  { const pn = payToDo(); if (pn.length){ const n = k => pn.filter(x => x.kind === k).length, parts = [n('step') ? `${n('step')} transfer${n('step') > 1 ? 's' : ''}` : '', n('move') ? `${n('move')} Vault move${n('move') > 1 ? 's' : ''}` : '', n('card') ? 'the card payment' : '', n('stmt') ? 'the card statement' : '', n('bill') ? `${n('bill')} bill${n('bill') > 1 ? 's' : ''}` : ''].filter(Boolean); add(pn.some(x => x.late && (x.kind === 'move' || (x.kind === 'bill' && !['bills', 'card'].includes(x.b.account)))) ? 'bad' : 'warn', `To do today in Pay: ${parts.join(', ')}.`, 'pay', 'Open Pay'); } }
}
function todoRecords({t}, out){   // the monthly backup, a transfer to Brazil with no bill behind it, and last year's report to close
  { const y = yearToClose(); if (y) out.push({st: 'warn', txt: `${y} is over: check its year report and close it for good. Rory is told it’s ready.`, to: 'year'}); }
  if (S.canWrite && S.bills.length && pd(st().startedOn) && dayDiff(pd(st().startedOn), t) >= 7){ const a = backupAge(); if (a == null || a >= 31) out.push({st: 'idle', txt: a == null ? 'Download a backup of the system: one file with everything in it. Once a month is enough.' : `Monthly backup: the last one was ${a} days ago.`, act: 'backup', id: '', btn: 'Download'}); }
  for (const w of wiseUnlinked()) out.push({st: 'warn', txt: `${w.purpose || 'A transfer to Brazil'} (${dshort(pd(w.date))}, ${money(w.eur)}) isn’t a bill yet: nothing is being saved for the next transfer. Add it as a bill.`, act: 'wiseToBill', id: w.id, btn: 'Add it'});
}
function todoBills({t}, add){   // will every bill find its money, is there room for new ones, and next year's instalments
  { const A = dueAdvice(), R = billRoom();   // will every bill find its money, and is there room for new ones
    const T = pocketTop(); if (T && dayDiff(t, T.first.d) <= 45) add('bad', `Put ${money(T.amt)} in the Bills Pocket: once, by ${fWD.format(T.by)} ${dshort(T.by)}, for ${T.first.name}. The weekly transfer stays at ${money(st().transferBills)}.`, 'budget', 'See why');
    else if (A) for (const x of A.list.slice(0, 1)) add('idle', `${x.b.name} would sit better on the ${ordinal(x.day)} of the month.`, 'budget', 'See why');
    if (A && A.joint && A.joint.first && dayDiff(t, A.joint.first.d) <= 45) add('bad', `Joint account: ${money(A.joint.first.short)} short on ${fWD.format(A.joint.first.d)} ${dshort(A.joint.first.d)}, before the next pay. Keep ${money(Math.ceil(-A.joint.min.v))} more aside after payday.`, 'budget', 'See why');
    if (R && R.st === 'bad') add('warn', `Don’t take on any new bill or payment plan right now: ${R.why.join('; ')}.`, 'budget', 'See why'); }
  for (const b of activeBills().filter(x => x.freq === 'instal' && x.renews !== false)){   // a yearly plan that ends: next year's amount has to come in
    const x = instStatus(b); if (!x || x.later) continue;
    const dl = dayDiff(t, x.last.d);
    if (dl < 0) add('warn', `${b.name}: this period’s ${x.n} payment${x.n === 1 ? '' : 's'} ended on ${dshort(x.last.d)}. When next year’s amount arrives, add it (Bills → Edit → Add the next period), so the Bills Pocket and the plan keep up.`, 'bills', 'Open Bills');
    else if (dl <= 30) add('idle', `${b.name}: the last payment (${x.last.k}/${x.last.n}) is on ${dshort(x.last.d)}. When next year’s amount arrives, add it in Bills → Edit → Add the next period.`, 'bills', 'Open Bills');
  }
}
function todoPots({t}, add){   // money taken from the emergency fund, the Bills Pocket or the Vault: put it back
  { const e = efSeries();   // the emergency fund: refill what was taken, and count its interest
    for (const o of e.outs) if (dayDiff(pd(o.day), t) <= 365 && e.amount < o.before - .5) add('warn', `Refill the emergency fund: ${money(-o.v)} was taken out on ${dshort(pd(o.day))}${o.m && o.m.note ? ` (${o.m.note})` : ''}. It’s ${money(o.before - e.amount)} short of where it was.`, 'transfers', 'Log a move');
    for (const [acc, rule, nm] of [['bills', 1, 'the Bills Pocket'], ['vaults', 2, 'the Vault']]){   // money taken from a pot by hand: put it back
      const {took, from, owe} = potOwed(acc), T = acc === 'bills' && pocketTop();
      if (owe > 0.5 && !(T && dayDiff(t, T.first.d) <= 45)) add('warn', `Put ${money(owe)} back in ${nm}: ${(() => { const g = [...new Map(took.map(x => [x.receipt || x.id, x])).values()], buys = g.filter(x => x.what), nm = x => String(x.what).split(' · ')[0];
        return g.length === 1 ? (buys.length ? `it paid for ${nm(g[0])} on ${dshort(pd(g[0].date))}` : `it was taken out by hand on ${dshort(pd(g[0].date))}`)
          : buys.length === g.length ? `it paid for ${g.length} purchases since ${dshort(pd(from))}: ${g.map(nm).join(' and ')}` : `it was used ${g.length} times since ${dshort(pd(from))}`; })()} (rule ${rule}). When it’s back, log the move to ${nm} (not as the planned transfer).`, 'transfers', 'Log a move');
    }
    if (efInUse() && !(efAer() > 0)) add('idle', `If the emergency fund is in a savings account that pays interest, add its rate (AER) in Settings → Plan settings so the fund counts it. Revolut’s joint savings shows ${fact('revolutSavingsAer').v}% now.`, 'setup', 'Add it'); }
}
function todoIncome({t, ws}, add){   // paydays moved by a bank holiday, social welfare changes, the Irish rules and rates
  for (const who of ['thiago', 'rory']){ const p2 = payDate(who, ws), p3 = payDate(who, addDays(ws, 7));   // bank holidays: the money comes early
    for (const x of [p2, p3]) if (x && x.moved && x.d >= t && dayDiff(t, x.d) <= 7) add('idle', `${x.why}: ${WHO_INC[who].name}’s ${incWord(who)} comes on ${fWD.format(x.d)} ${dshort(x.d)} instead of ${fWD.format(x.base)} ${dshort(x.base)}. Pay shows the transfer that day.`, 'pay', 'Open Pay'); }
  for (const who of ['thiago', 'rory'].filter(w => incType(w) === 'welfare')){ const ib = fact('illnessBenefit'), nx = ib.next, inc = incWeekly(who), nm = WHO_INC[who].name;   // social welfare changes that touch our income
    if (nx && pd(nx.from) && inc > 0 && inc < num(nx.v) - .005 && dayDiff(t, pd(nx.from)) <= 21 && dayDiff(pd(nx.from), t) <= 35) add('idle', `Social welfare goes up from ${dlong(pd(nx.from))} (Illness Benefit maximum ${money(ib.v).replace('.00', '')} → ${money(nx.v).replace('.00', '')} a week). When ${nm}’s first new payment lands, change the income in Settings so every transfer follows.`, 'setup', 'Open Settings');
    const cb = fact('christmasBonus'), w = pd(cb.week); if (w && inc > 0 && dayDiff(t, w) <= 21 && dayDiff(w, t) <= 7) add('idle', `Christmas Bonus, week of ${dshort(w)}: Illness Benefit gets it only after 12 months on the payment. If it arrives, log it in Transfers (${nm} → Joint, an extra move) and decide together where it goes.`, 'transfers', 'Transfers'); }
  if (dayDiff(pd(factsCheckedOn()), t) > 9) add('idle', `Irish rules and rates were last checked on ${dshort(pd(factsCheckedOn()))}. Claude’s Sunday review may have missed a week: see Settings → Rules.`, 'rules', 'See them');
}
function todoWeek({t, ws, wsI, fl}, add, out){   // the week: card charges to log, the money check, the advisor, the plan, the report to Rory
  for (const e of S.cardlog.filter(e => e.type === 'scheduled' && !S.spending.some(x => x.sched === e.id))) out.push({st: 'bad', txt: `Log ${e.note || 'a card charge'} as a purchase: ${money(e.amount)}, on the card ${dshort(pd(e.date))}. Rory’s report doesn’t show it yet. Say who it’s for, need or want, and whether Rory knew.`, act: 'schLog', id: e.id, btn: 'Log it'});
  const lastChk = sortedChecks().pop();
  if (fl.configured && (!lastChk || pd(lastChk.date) < ws)) add('idle', 'This week’s money check: copy 6 balances, 2 minutes.', 'week', 'Do it');
  { const AD = fl.configured ? advisor() : null;   // the advisor's week: tighten, Sunday's sweep, wishlist answers
    if (AD && AD.mode === 'tighten') add('warn', `Tighten week, needs only: ${AD.red.join('; ')}.`, 'advisor', 'Why');
    if (AD && t.getDay() === 0 && AD.sweep >= 1) add('idle', `Sunday: after the shop, cigarettes and drinks, about ${money(AD.sweep)} of free money is left. If it’s really there, send it to ${AD.sweepName} (Money → Transfers). If not, nothing goes.`, 'transfers', 'Log it');
    if (AD && !AD.hasBudgets) add(AD.learned && AD.learned.none ? 'warn' : 'idle', AD.learned && AD.learned.none ? `No shop, cigarettes or drinks logged in ${AD.learned.weeks} weeks, so nothing in the Joint account counts as free and nothing goes to the plan on Sunday. Log them each time (Today → Log a purchase; “Split a receipt” for a mixed one), under Groceries, Cigarettes or Drinks.` : `Log the shop, cigarettes and drinks each time you buy them${AD.learned && AD.learned.from ? `: from ${dshort(addDays(AD.learned.from, 14))} the system knows what they really cost each week` : ''}.`, '', '');
    const okW = AD ? wishItems().filter(w => wishVerdict(w, AD).st === 'ok') : []; if (okW.length) add('idle', `Wishlist: ${okW.map(w => `${w.what} (${money(w.price)})`).join(', ')} ${okW.length > 1 ? 'are' : 'is'} OK to buy now, with Rory.`, 'advisor', 'See');
    const told = wishItems().filter(w => w.told !== 'yes'); if (told.length) add('idle', `Tell Rory about ${told.map(w => w.what).join(', ')} on the wishlist: until then the answer is wait.`, 'advisor', 'Open'); }
  if (fl.configured){ const m = planMoves(planState()).find(x => (x.st === 'bad' || x.st === 'warn') && !/money check|left the accounts|isn’t logged|more than expected|Bills Pocket review|in the Bills Pocket once|a week on average now/.test(x.t)); if (m) add(m.st, m.t.replace(/<[^>]+>/g, ''), 'plan', 'Open the plan'); }
  const wk = S.weeks[wsI] || {};
  if (fl.configured) add(wk.sent ? 'ok' : 'idle', wk.sent ? `This week’s report went to Rory on ${dshort(pd(wk.sent))}.` : 'Send this week’s report to Rory.', 'week', wk.sent ? '' : 'Report');
}
