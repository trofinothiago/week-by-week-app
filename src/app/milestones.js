/* ==== milestones: what we've done, counted from what the app already keeps (asked by Thiago, 23 Dec 2026; built like Puff by Puff and Bite by Bite) ==== */
/* the rules: the total counts, never a streak; nothing resets; each one is worked out from the data, nobody claims one by hand.
   A milestone is new for ACH_NEW days after the day it was reached: Today shows the newest one, once a day at most */
const ACH_NEW = 3;
const ACH_G = [   // each group: its marks, and how one mark is said
  {g: 'clean', t: 'Clean weeks', marks: [1, 2, 4, 8, 12, 26, 52], say: n => `${n} clean week${n > 1 ? 's' : ''}`},
  {g: 'step', t: 'The way out’s steps', marks: [], say: n => n === 1 ? 'The way out began' : n === 99 ? 'Every step done' : `Step ${n} reached`},
  {g: 'card', t: 'The card coming down', marks: [2000, 1500, 1000, 500, 250, 0], say: n => n ? `The AIB card below ${m0(n)}` : 'The AIB card at €0'},
  {g: 'ten', t: 'AIB’s 10% in on time', marks: [1, 3, 6, 12, 24], say: n => n === 1 ? 'A statement’s 10% in on time' : `${n} statements’ 10% in on time`},
  {g: 'ef', t: 'Emergency fund', marks: [250, 500, 750, 1000], say: n => n >= 1000 ? `The starter fund: ${m0(n)}` : `The emergency fund at ${m0(n)}`},
  {g: 'chk', t: 'Money checks', marks: [1, 4, 12, 26, 52, 104], say: n => `${n} money check${n > 1 ? 's' : ''} done`},
  {g: 'told', t: 'Told Rory first', marks: [10, 25, 50, 100, 250, 500], say: n => `${n} purchases told before buying`},
  {g: 'debt', t: 'Debts paid', marks: [], say: n => n}];
const ACH_BY = Object.fromEntries(ACH_G.map(x => [x.g, x]));
function achData(){ return once('achData', () => {   // every milestone reached so far ({id, g, n, at, t}, oldest first) and how many times each counted thing happened
  const out = [], cnt = {}, t = today(), push = (g, n, at, title) => { if (at && at <= t) out.push({id: `${g}.${n}`, g, n, at, t: title || ACH_BY[g].say(n)}); };
  const nth = (g, dates) => { cnt[g] = dates.length; for (const n of ACH_BY[g].marks) if (dates.length >= n) push(g, n, dates[n - 1]); };   // the n-th time something happened reaches mark n
  if (woPlan()){ const T = woTrack(), live = T.weeks.filter(w => w.past || w.now), seen = new Set();
    nth('clean', T.weeks.filter(w => w.clean).map(w => addDays(w.ws, 6)));
    for (const w of live) if (!seen.has(w.k)){ seen.add(w.k); push('step', w.k, w.ws); }
    if (T.done) push('step', 99, addDays(T.done, 6)); }
  { const bals = S.cardlog.filter(e => e.type === 'balance' && pd(e.date)).sort((a, b) => a.date.localeCompare(b.date));   // the card's real balance, from the money checks
    for (const m of ACH_BY.card.marks){ const e = bals.find(x => m ? num(x.amount) < m : num(x.amount) <= .005); if (e) push('card', m, pd(e.date)); } }
  { const s0 = pd(st().startedOn), done = [];   // each statement since we started: its 10% (or its minimum, if more) in by six days before the due date
    if (s0 && cardCycles()) for (let m = s0.getFullYear() * 12 + s0.getMonth(); m <= t.getFullYear() * 12 + t.getMonth(); m++){
      const c = cardCycleAt(Math.floor(m / 12), m % 12); if (c.S < s0 || c.S >= t) continue;
      const due = cardMinFor(c).due, by = cardMinBy(c); let sum = 0;
      for (const e of S.cardlog.filter(x => x.type === 'payment' && x.date > iso(c.S) && x.date <= iso(by)).sort((a, b) => a.date.localeCompare(b.date))){ sum += num(e.amount); if (sum >= due - .005){ done.push(pd(e.date)); break; } }
    }
    nth('ten', done.sort((a, b) => a - b)); }
  { const vals = sortedChecks().filter(c => has(c.ef));   // the emergency fund, from the money checks
    for (const m of ACH_BY.ef.marks){ const c = vals.find(x => num(x.ef) >= m - .005); if (c) push('ef', m, pd(c.date)); } }
  nth('chk', [...new Set(sortedChecks().map(c => c.date))].map(pd));
  nth('told', S.spending.filter(x => x.told === 'before' && pd(x.date)).sort((a, b) => a.date.localeCompare(b.date) || (a.at || '').localeCompare(b.at || '')).map(x => pd(x.date)));
  { const ends = [];   // a loan paid off on its last instalment; every debt at €0 once the card is too
    for (const l of S.loans){ const ks = loanInst(l), last = ks[ks.length - 1]; if (last && last.paid){ ends.push(last.d); push('debt', `l-${l.id}`, last.d, `${l.lender ? l.lender + ' · ' : ''}${l.what || 'Loan'} paid off`); } }
    const card0 = out.find(x => x.id === 'card.0'), dz = debts();
    if (card0 && dz.total <= .005) push('debt', 'all', [card0.at, ...ends].reduce((a, d) => d > a ? d : a), 'Every debt at €0'); }
  return {list: out.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id)), cnt};
}); }
const achReached = () => achData().list;
const achNew = () => achReached().filter(a => dayDiff(a.at, today()) < ACH_NEW).reverse();   // newest first
function achNext(g){   // how far the next mark is: a short line, or '' when there's none
  const got = new Set(achReached().filter(a => a.g === g).map(a => a.n)), G = ACH_BY[g], m = G.marks.find(x => !got.has(x));
  const T = woPlan() ? woTrack() : null, cs = cardState();
  const left = m == null ? 0 : m - (achData().cnt[g] || 0);
  if (g === 'clean') return T && m != null ? `${G.say(m)} · ${left} to go` : '';
  if (g === 'step'){ if (!T || T.done) return ''; const w = T.weeks.find(x => x.now); return w && w.k < T.W.steps ? `step ${w.k + 1} after a clean week` : w ? 'every step done after a clean week' : ''; }
  if (g === 'card') return m == null || !cs ? '' : `${G.say(m)} · ${money(Math.max(0, cs.bal - m))} to go`;
  if (g === 'ef') return m == null ? '' : `${G.say(m)} · ${money(Math.max(0, m - planState().sim.e0.amount))} to go`;
  if (['chk', 'told', 'ten'].includes(g)) return m == null ? '' : `${G.say(m)} · ${left} to go`;
  if (g === 'debt'){ const L = S.loans.map(l => ({l, ks: loanInst(l)})).filter(x => x.ks.some(k => !k.paid)).sort((a, b) => a.ks[a.ks.length - 1].d - b.ks[b.ks.length - 1].d)[0]; return L ? `${L.l.lender || L.l.what}: last payment ${dlong(L.ks[L.ks.length - 1].d)}` : ''; }
  return '';
}
/* ---------- where they show ---------- */
function achTodayCard(){   // Today: the newest milestone, for ACH_NEW days, a tap opens them all
  const a = S.canWrite ? achNew()[0] : null; if (!a) return '';
  return `<button type="button" class="ios-win" data-act="tab" data-to="wayout"><span class="c">${ico('medal')}</span><span class="txt"><b>New milestone: ${esc(a.t)}</b><small>${esc(dlong(a.at))}. It counts the total: it never resets.</small></span>${ico('chev')}</button>`;
}
function achPanel(){   // Plan → Way out: each group, the last mark reached and how far the next one is
  const A = achReached(), fresh = new Set(achNew().map(a => a.id));
  const rows = ACH_G.map(G => { const got = A.filter(a => a.g === G.g), last = got[got.length - 1], next = achNext(G.g);
    if (!last && !next) return '';
    const sub = [last ? `${G.t} · ${dshort(last.at)}` : '', next ? `next: ${next.replace(/^(The|A) /, w => w.toLowerCase())}` : 'all done'].filter(Boolean).join(' · ');
    return `<div class="ios-row"><span class="ios-chip ${last ? 'c-joint' : 'c-muted'}">${ico(last ? 'medal' : 'steps')}</span><span class="txt"><b>${esc(last ? last.t : G.t)}${last && fresh.has(last.id) ? ' <span class="chip ok">New</span>' : ''}</b><small>${esc(sub)}</small></span></div>`; }).join('');
  return `<section class="panel"><header><h2>Milestones</h2><span class="mut fs85">${A.length} reached</span></header>
    <div class="ios-list">${rows}</div><p class="mut fs85">A milestone never goes away: it counts the total, never a streak. Nothing resets, and nothing compares the two of us.</p></section>`;
}
