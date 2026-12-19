/* ==== the Irish rules and rates, bank holidays, and when each income arrives ==== */
/* ---------- Irish rules and rates the system relies on (config/facts, re-checked every week; these are the fallbacks) ---------- */
const FACTS0 = {
  checkedOn: '2026-10-19',
  revolutSavingsAer: {v: 1.5, label: 'Revolut Joint Instant Access Savings', unit: '% AER', note: 'Rate shown in our Revolut app on 19 Oct 2026. Interest is worked out daily and paid the next day, after DIRT. The website lists 2.00% AER for Standard, Plus and Premium; the app is what we really get.', url: 'https://www.revolut.com/en-IE/savings/joint-savings-account/'},
  dirt: {v: 33, label: 'DIRT on savings interest', unit: '%', note: 'Taken by the bank before the interest is paid. No change in Budget 2027.', url: 'https://www.raisin.com/en-ie/dirt'},
  exitTax: {v: 38, next: {v: 35, from: '2027-01-01'}, label: 'Exit tax on funds and most ETFs', unit: '%', note: '41% in 2025, 38% in 2026, 35% from 1 Jan 2027 (Budget 2027).', url: 'https://www.askpaul.ie/blog/blog-budget-2027-ireland-explained/'},
  deemedDisposal: {v: 8, label: 'Deemed disposal', unit: ' years', note: 'Every 8 years, gains in funds and ETFs are taxed as if sold. Unchanged in Budget 2027; still under review.', url: 'https://www.askpaul.ie/blog/blog-budget-2027-ireland-explained/'},
  cgt: {v: 31, label: 'Capital gains tax (single shares)', unit: '%', note: 'Down from 33% to 31% for disposals after 7 Oct 2026 (Budget 2027).', url: 'https://www.irishtimes.com/your-money/2026/10/06/budget-ireland-2027-main-points/'},
  pia: {v: 12000, opens: '2027-07-01', taxFree: 50000, charge: 1, label: 'Personal Investment Account', unit: ' a year each', note: 'Announced in Budget 2027, still to be passed into law. From 1 Jul 2027: one account per adult, up to €12,000 a year in, the first €50,000 tax-free, then 1% a year on the value above. No exit tax and no deemed disposal. Shares, bonds, funds and ETFs.', url: 'https://www.citizensinformation.ie/en/money-and-tax/budgets/budget-2027/'},
  illnessBenefit: {v: 254, next: {v: 264, from: '2027-01-01'}, label: 'Illness Benefit, maximum personal rate', unit: ' a week', note: '+€10 from the first payment in January 2027 (Budget 2027). Lower rates apply if past earnings were lower; they rise too.', url: 'https://www.citizensinformation.ie/en/money-and-tax/budgets/social-welfare-rates-announced-in-budget-2027/'},
  christmasBonus: {v: 100, week: '2026-12-07', label: 'Christmas Bonus', unit: '% of one week', note: 'Paid the week starting 7 Dec 2026. Illness Benefit qualifies only after 12 months on the payment.', url: 'https://www.citizensinformation.ie/en/social-welfare/irish-social-welfare-system/christmas-bonus/'},
  degiro: {v: 1, label: 'DEGIRO, Core Selection ETF trade', unit: ' fee', note: 'Other ETFs €2 + €1 handling. €2.50 a year per non-home exchange. Auto FX 0.25%. No Irish tax statement: exit tax and deemed disposal are worked out and paid by us.', url: 'https://etf.ie/blog/degiro-ireland-review/'},
  bankHolidays: {v: 10, label: 'Bank holidays (Ireland)', unit: ' a year', extra: [], welfareEarly: [], note: 'Worked out every year: 1 Jan, St Brigid’s Day (first Monday of February, or 1 Feb if a Friday), 17 Mar, Easter Monday, first Monday of May, June and August, last Monday of October, 25 and 26 Dec. Good Friday isn’t a public holiday, but banks and welfare payments treat it like one. When a holiday falls on a weekend, banks close the next weekday. Social welfare due on a bank holiday, or on the Friday before a bank holiday Monday, is paid the working day before.', url: 'https://www.citizensinformation.ie/en/employment/employment-rights-and-conditions/leave-and-holidays/public-holidays/'},
  autoEnrol: {v: 1.5, label: 'Auto-enrolment (MyFutureFund)', unit: '% each', note: '2026–2028: 1.5% from the employee, 1.5% from the employer, 0.5% State top-up, on pay up to €80,000. Not for jobs that already pay into a pension through payroll. Rises to 3% in 2029.', url: 'https://www.gov.ie/en/department-of-social-protection/publications/myfuturefund-contribution-examples-for-employees'},
  taxYear: {label: 'Rules for the yearly tax summary (Ireland)', checked: '2026-11-13', rules: [
    {id: 'year', t: 'The tax year is the calendar year. A refund for a year can be claimed until 31 December four years later (for 2022, until 31 December 2026).', url: 'https://www.revenue.ie/en/additional-incomes/documents/dirt/form54-claims.pdf'},
    {id: 'single', t: 'Couples who live together but aren’t married or in a civil partnership are taxed as single people: each of us is taxed on his own income and claims his own reliefs.', url: 'https://www.revenue.ie/en/life-events-and-personal-circumstances/marital-status/cohabiting-couples/index.aspx'},
    {id: 'ib', t: 'Illness Benefit is taxable in full (no PRSI or USC). The Department of Social Protection tells Revenue how much was paid, and Revenue collects any tax by reducing tax credits: nothing to declare.', url: 'https://www.revenue.ie/en/jobs-and-pensions/taxation-of-social-welfare-payments/illness-occupational-injury-partial-capacity-benefits.aspx'},
    {id: 'salary', t: 'A salary is taxed through payroll. The Employment Detail Summary in myAccount shows the pay and the tax, PRSI and USC taken, from January after the year.', url: 'https://www.citizensinformation.ie/en/employment/employment-rights-and-conditions/pay-and-employment/employment-detail-summary/'},
    {id: 'health', t: 'Health expenses get relief at 20%, paid as a refund of tax paid that year. Each person claims the part he paid. Claim within 4 years; keep the receipts for 6 years.', url: 'https://www.revenue.ie/en/personal-tax-credits-reliefs-and-exemptions/health-and-age/health-expenses/how-do-you-claim-health-expenses.aspx'},
    {id: 'doctor', t: 'A doctor’s or consultant’s fees count. Care abroad counts when the practitioner is registered to practise medicine in that country.', url: 'https://www.revenue.ie/en/personal-tax-credits-reliefs-and-exemptions/health-and-age/health-expenses/what-are-qualifying-expenses.aspx'},
    {id: 'psych', t: 'A psychologist or psychotherapist counts only if he or she is a registered doctor, or a doctor referred you for a diagnostic procedure.', url: 'https://www.revenue.ie/en/personal-tax-credits-reliefs-and-exemptions/health-and-age/health-expenses/what-are-qualifying-expenses.aspx'},
    {id: 'meds', t: 'Medicines count only when a doctor prescribed them (or a pharmacist through the Common Conditions Service).', url: 'https://www.revenue.ie/en/tax-professionals/tdm/income-tax-capital-gains-tax-corporation-tax/part-15/15-01-12.pdf'},
    {id: 'hearing', t: 'A hearing aid used on a doctor’s advice counts, and so do its running costs, such as batteries.', url: 'https://www.revenue.ie/en/tax-professionals/tdm/income-tax-capital-gains-tax-corporation-tax/part-15/15-01-12.pdf'},
    {id: 'dirt', t: 'Irish savings interest: the bank takes DIRT (33%) and that settles the tax; nothing to declare unless you already file a return. The bank’s yearly statement shows the interest before and after DIRT.', url: 'https://www.revenue.ie/en/additional-incomes/dirt/what-dirt-rate-is-applicable.aspx'},
    {id: 'foreign', t: 'Interest from a bank outside the EU (Nubank, in Brazil) is taxable in Ireland and must be declared: at least 33%, or 40% if it isn’t declared on time.', url: 'https://www.revenue.ie/en/additional-incomes/dirt/foreign-deposit-income.aspx'},
    {id: 'peoys', t: 'From mid-January, each of us can see the year’s Preliminary End of Year Statement in myAccount (Review your tax for the previous 4 years): it shows whether too much or too little tax was paid, and health expenses are claimed there.', url: 'https://www.citizensinformation.ie/en/money-and-tax/tax/income-tax/how-to-review-your-paye-tax/'}
  ]}
};
const FACT_ORDER = ['bankHolidays', 'revolutSavingsAer', 'dirt', 'illnessBenefit', 'christmasBonus', 'pia', 'exitTax', 'deemedDisposal', 'cgt', 'degiro', 'autoEnrol'];
const factsCheckedOn = () => (S.facts && S.facts.checkedOn) || FACTS0.checkedOn;
function fact(k){ const live = (S.facts || {})[k]; return live && typeof live === 'object' ? {...FACTS0[k], ...live} : FACTS0[k] || {}; }
/* ---------- bank holidays in Ireland, and when each income really arrives ---------- */
function easterSunday(y){ const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), dy = ((h + l - 7 * m + 114) % 31) + 1; return new Date(y, mo - 1, dy); }
function holidaysFor(y){ return once(`holidays|${y}`, () => {   // {iso: name}: public holidays, Good Friday, and the weekday banks close instead of a weekend holiday
  const firstMon = m => { let d = new Date(y, m, 1); while (d.getDay() !== 1) d = addDays(d, 1); return d; };
  const lastMon = m => { let d = new Date(y, m + 1, 0); while (d.getDay() !== 1) d = addDays(d, -1); return d; };
  const E = easterSunday(y), feb1 = new Date(y, 1, 1), map = {};
  const list = [[new Date(y, 0, 1), 'New Year’s Day'], [feb1.getDay() === 5 ? feb1 : firstMon(1), 'St Brigid’s Day'], [new Date(y, 2, 17), 'St Patrick’s Day'], [addDays(E, -2), 'Good Friday'], [addDays(E, 1), 'Easter Monday'], [firstMon(4), 'May bank holiday'], [firstMon(5), 'June bank holiday'], [firstMon(7), 'August bank holiday'], [lastMon(9), 'October bank holiday'], [new Date(y, 11, 25), 'Christmas Day'], [new Date(y, 11, 26), 'St Stephen’s Day']];
  for (const [d, n] of list) map[iso(d)] = n;
  for (const [d, n] of list) if (d.getDay() === 0 || d.getDay() === 6){ let x = addDays(d, 1); while (x.getDay() === 0 || x.getDay() === 6 || map[iso(x)]) x = addDays(x, 1); map[iso(x)] = `${n} (banks closed)`; }
  for (const x of fact('bankHolidays').extra || []) if (pd(x.date) && pd(x.date).getFullYear() === y) map[x.date] = x.name || 'Bank holiday';
  return map;
}); }
const holidayOn = d => d ? holidaysFor(d.getFullYear())[iso(d)] || null : null;
const bankClosed = d => d.getDay() === 0 || d.getDay() === 6 || !!holidayOn(d);
function prevWorkingDay(d){ let x = addDays(d, -1); while (bankClosed(x)) x = addDays(x, -1); return x; }
function nextWorkingDay(d){ let x = addDays(d, 1); while (bankClosed(x)) x = addDays(x, 1); return x; }
/* when a bill is charged (14 Nov 2026, asked by Thiago): App Store and card charges go on their day, weekends too; direct debits only on working days, so a weekend or bank holiday moves them to the next one; some we pay by hand */
const CHARGE = {any: 'Any day, weekends too', work: 'Working days only', hand: 'I pay it by hand'};
const billLeaves = (b, due) => b.charge === 'work' && !b.manual && bankClosed(due) ? nextWorkingDay(due) : due;   // the day its money is expected to leave; not known yet: its due day, the earliest it can go
const chargeLeft = (b, due, date) => !autoBill(b) || !bankClosed(due) ? null : date === iso(due) ? 'due' : date === iso(nextWorkingDay(due)) ? 'next' : null;   // a weekend or bank holiday payment confirmed in Pay: did it leave on its day, or the next working day?
function chargeLearned(b, hist){   // two such payments in a row that left the same way teach the bill when it's charged
  if (b.manual) return null;
  const L = hist.filter(x => x.left).sort((p, q) => (p.due || p.date).localeCompare(q.due || q.date)).slice(-2);
  if (L.length < 2 || L[0].left !== L[1].left) return null;
  const want = L[1].left === 'due' ? 'any' : 'work';
  return (b.charge || '') === want ? null : want;
}
const chargeLog = (b, want) => logChange('bill', `${b.name}: learned from its last 2 weekend or bank holiday payments that it’s charged ${want === 'any' ? 'on its day, weekends too' : 'on working days only (a weekend or bank holiday moves it to the next working day)'}`, {tell: ''});
function nextHolidays(from, days){ const out = []; for (let d = from; d <= addDays(from, days); d = addDays(d, 1)){ const n = holidayOn(d); if (n) out.push({d, n}); } return out; }
const INC_TYPE = {welfare: 'Social welfare payment', salary: 'Salary from work', other: 'Other income'};
const WHO_INC = {rory: {name: 'Rory', day: 'paydayRory', type: 'typeRory', def: 'salary', freq: 'freqRory', anchor: 'anchorRory', mday: 'mdayRory', inc: 'incomeRory', keep: 'keepRory'}, thiago: {name: 'Thiago', day: 'paydayThiago', type: 'typeThiago', def: 'welfare', freq: 'freqThiago', anchor: 'anchorThiago', mday: 'mdayThiago', inc: 'incomeThiago', keep: 'keepThiago'}};
const FREQ_PAY = {weekly: 'Every week', fortnightly: 'Every 2 weeks', monthly: 'Every month'};
const PER_PAY = {weekly: 'per week', fortnightly: 'every 2 weeks', monthly: 'per month'};
const payFreq = who => FREQ_PAY[st()[WHO_INC[who].freq]] ? st()[WHO_INC[who].freq] : 'weekly';
const perWeek = (who, v) => { const f = payFreq(who); return f === 'fortnightly' ? v / 2 : f === 'monthly' ? v * 12 / 52 : v; };   // a pay turned into its weekly share
const incPay = who => num(st()[WHO_INC[who].inc]), keepPay = who => num(st()[WHO_INC[who].keep]);
const toJointPay = who => Math.max(0, incPay(who) - keepPay(who));   // what each pay sends to the Joint account
const incWeekly = who => perWeek(who, incPay(who)), keepWeekly = who => perWeek(who, keepPay(who)), toJointWeekly = who => perWeek(who, toJointPay(who));
const anyNotWeekly = () => ['rory', 'thiago'].some(w => payFreq(w) !== 'weekly' && incPay(w) > 0);
function payBases(who, a, z){   // the pay dates on the calendar from a to z (before any bank holiday move)
  const W = WHO_INC[who], s = st(), f = payFreq(who), out = [];
  if (f === 'weekly'){ if (!has(s[W.day])) return out; for (let d = a; d <= z; d = addDays(d, 1)) if (d.getDay() === num(s[W.day])) out.push(d); return out; }
  if (f === 'fortnightly'){ const A = pd(s[W.anchor]); if (!A) return out; let k = Math.floor(dayDiff(A, a) / 14) - 1; for (let d = addDays(A, 14 * k); d <= z; d = addDays(d, 14)) if (d >= a) out.push(d); return out; }
  const md = s[W.mday]; if (!has(md)) return out;
  for (let m = new Date(a.getFullYear(), a.getMonth() - 1, 1); m <= z; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)){
    let d = md === 'last' ? new Date(m.getFullYear(), m.getMonth() + 1, 0) : dayIn(m.getFullYear(), m.getMonth(), Math.round(num(md)));
    if (md === 'last') while (bankClosed(d)) d = addDays(d, -1);   // the last working day of the month
    if (d >= a && d <= z) out.push(d);
  }
  return out;
}
const hasPayday = who => { const W = WHO_INC[who], s = st(), f = payFreq(who); return f === 'weekly' ? has(s[W.day]) : f === 'fortnightly' ? !!pd(s[W.anchor]) : has(s[W.mday]); };
function payText(who){   // "Thursday", "Every 2 weeks, Friday", "Monthly, on the 25th"
  const W = WHO_INC[who], s = st(), f = payFreq(who);
  if (f === 'weekly') return has(s[W.day]) ? DAYS[num(s[W.day])] : '';
  if (f === 'fortnightly'){ const A = pd(s[W.anchor]); return A ? `Every 2 weeks, ${DAYS[A.getDay()]}` : 'Every 2 weeks'; }
  const md = s[W.mday]; return has(md) ? (md === 'last' ? 'Monthly, last working day' : `Monthly, on the ${ordinal(Math.round(num(md)))}`) : 'Monthly';
}
const incType = who => st()[WHO_INC[who].type] || WHO_INC[who].def;
const incWord = who => incType(who) === 'welfare' ? 'benefit' : incType(who) === 'salary' ? 'pay' : 'money';
function payDate(who, ws){   // the day the money really arrives that week (null if no pay that week): welfare is paid early around bank holidays, pay on a bank holiday comes the working day before
  const base = payBases(who, ws, addDays(ws, 6))[0]; if (!base) return null;
  const wk = base.getDay() === 0 || base.getDay() === 6, ty = incType(who);
  if (wk && payFreq(who) !== 'weekly'){ const d = prevWorkingDay(base); return {d, base, moved: true, why: 'weekend'}; }   // a monthly or 2-weekly pay on a weekend comes the Friday before
  let d = base, why = '';
  const early = (fact('bankHolidays').welfareEarly || []).find(x => x.due === iso(base) && pd(x.paid));   // a date the Department announced
  if (ty === 'welfare' && early){ d = pd(early.paid); why = early.why || 'early payment announced'; }
  else if (!wk && holidayOn(base)){ d = prevWorkingDay(base); why = holidayOn(base); }
  else if (ty === 'welfare' && base.getDay() === 5 && holidayOn(addDays(base, 3))){ d = prevWorkingDay(base); why = `${holidayOn(addDays(base, 3))} on ${fWD.format(addDays(base, 3))} ${dshort(addDays(base, 3))}`; }
  return {d, base, moved: +d !== +base, why};
}
function factV(k, dIso){ const f = fact(k), d = dIso || iso(today()); return f.next && f.next.from && d >= f.next.from ? num(f.next.v) : num(f.v); }
function payWeek(ws){   // what Pay says about a week, for the report
  const s0 = pd(st().startedOn), a = s0 && s0 > ws ? s0 : ws, z = addDays(ws, 6) < today() ? addDays(ws, 6) : today();
  const items = a <= z ? payItems(a, z) : [];
  const unpaid = items.filter(x => !x.logged && !autoBill(x.b));
  let over = 0;
  for (const x of items){ const h = x.logged; if (!h || h.amount == null || !x.b) continue; const plan = h.planned != null ? num(h.planned) : h.held != null ? num(h.held) : null; if (plan != null) over += num(h.amount) - plan; }
  const cp = cardPayday(ws), cardMissing = num(st().cardWeekly) > 0 && !weekCardPay(iso(ws)) && cp <= today() && (!s0 || addDays(ws, 6) >= s0);
  return {unpaid, over: Math.round(over * 100) / 100, cardMissing};
}
function paydayRows(a, z){   // what each payday really brought into the Joint account: the day it arrived and its real amount once ticked; the plan for a payday not ticked; at = when it landed (the tick on the day, else midday)
  const s = st(), fl = flow(), out = [];
  for (let ws = weekStartOf(addDays(a, 1)); ws <= z; ws = addDays(ws, 7)){
    const w = S.weeks[iso(ws)] || {}, tr = w.transfers || {}, at = w.transfersAt || {}, am = w.amounts || {};
    for (const [id, key, plan] of [['rory', 'paydayRory', toJointPay('rory')], ['thiago', 'paydayThiago', toJointPay('thiago')]]){
      const pdx = payDate(id, ws); if (!pdx && payFreq(id) !== 'weekly') continue;   // no pay that week
      const due = pdx ? pdx.d : addDays(ws, 4);   // bank holidays included
      let d = due, amt = plan, stamp = '';
      if (tr[id]){ const td = at[id] ? localDay(at[id]) : null; if (td && td < due) d = td;   // money that came early counts the day it came; a late tick still counts on payday
        if (td && td <= due) stamp = at[id];
        amt = am[id] && has(am[id].a) ? num(am[id].a) : am[id] && has(am[id].p) ? num(am[id].p) : plan; }
      if (d && d > a && d <= z && amt > 0) out.push({kind: 'in', name: `${STEP_IN[id]} → Joint${tr[id] ? '' : ' (planned, not ticked yet)'}`, amt, d, who: id, done: !!tr[id], at: stamp || `${iso(d)}T12:00:00`});
    }
  }
  return out;
}
