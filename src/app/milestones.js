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
function achTodayCard(){   // Today: a new surprise first, else the newest milestone, for ACH_NEW days; a tap opens them all
  if (!S.canWrite) return '';
  const r = rwNew()[0], a = r ? null : achNew()[0]; if (!r && !a) return '';
  const [t1, t2] = r ? [`Surprise unlocked: ${r.t}`, `${r.why}. Enjoy it, then tap Done in Plan → Way out.`] : [`New milestone: ${a.t}`, `${dlong(a.at)}. It counts the total: it never resets.`];
  return `<button type="button" class="ios-win" data-act="tab" data-to="wayout"><span class="c">${ico('medal')}</span><span class="txt"><b>${esc(t1)}</b><small>${esc(t2)}</small></span>${ico('chev')}</button>`;
}
function achPanel(){   // Plan → Way out: each group, the last mark reached and how far the next one is
  const A = achReached(), fresh = new Set(achNew().map(a => a.id));
  const rows = ACH_G.map(G => { const got = A.filter(a => a.g === G.g), last = got[got.length - 1], next = achNext(G.g);
    if (!last && !next) return '';
    const sub = [last ? `${G.t} · ${dshort(last.at)}${achCheer(last.id) ? ' · Rory cheered' : ''}` : '', next ? `next: ${next.replace(/^(The|A) /, w => w.toLowerCase())}` : 'all done'].filter(Boolean).join(' · ');
    return `<div class="ios-row"><span class="ios-chip ${last ? 'c-joint' : 'c-muted'}">${ico(last ? 'medal' : 'steps')}</span><span class="txt"><b>${esc(last ? last.t : G.t)}${last && fresh.has(last.id) ? ' <span class="chip ok">New</span>' : ''}</b><small>${esc(sub)}</small></span></div>`; }).join('');
  return `<section class="panel"><header><h2>Milestones</h2><span class="mut fs85">${A.length} reached</span></header>
    <div class="ios-list">${rows}</div><p class="mut fs85">A milestone never goes away: it counts the total, never a streak. Nothing resets, and nothing compares the two of us.</p></section>`;
}
/* ---------- rewards (option A, Thiago 23 Dec 2026): free only until the card is at €0, and a surprise: the list stays hidden, each one shows when it's unlocked ---------- */
const RW_FROM = '2026-12-23';   // milestones reached from here on unlock a reward (the older ones were done before the rewards)
const RW_KEEP = 14;   // a week's surprise not enjoyed within 14 days quietly goes
const RW_WEEK = [   // after each clean week, one of these, drawn from the week (the same on both phones)
  'Film night: one of you picks the film, the other makes the popcorn from the week’s shop',
  'A lie-in: the other one does the morning',
  'Breakfast in bed, made from what’s already in the fridge',
  'The other one does tonight’s dishes and the tidy-up',
  'Pick the music for the whole evening',
  'A games night together, phones in another room',
  'A 15-minute shoulder massage from the other one',
  'An evening walk somewhere you both like, phones in pockets',
  'One evening with no chores at all for either of you',
  'Choose Sunday’s dinner: the other one cooks it from the week’s shop'];
const RW_ACH = {   // a bigger surprise at some milestones
  'clean.1': 'A Sunday film double bill: blankets, two films, no chores',
  'clean.2': 'A day out on foot: a beach or forest walk with a packed lunch from the week’s shop',
  'clean.4': 'A lazy day: no plans, no chores, and the other one cooks',
  'clean.8': 'A games tournament night: the loser does the dishes for a week',
  'clean.12': 'A free day trip on foot or by bike, a packed lunch, and a photo for the fridge',
  'clean.26': 'Half a year of clean weeks: a whole free weekend together, planned your way',
  'step.99': 'Every step done: write each other a short thank-you note and read it out',
  'card.1500': 'A home cinema night: the best film on the shelf, lights off, the room set up properly',
  'card.1000': 'One wish each: something free the other one does for you this weekend',
  'card.500': 'Restaurant night at home: cook together from the week’s shop and set the table properly',
  'card.0': 'The card is at €0: a day to celebrate together. From now on a reward can cost a little money, if you both agree',
  'ef.250': 'A slow morning: a long breakfast together, no screens',
  'ef.500': 'A sunset walk on the beach with a flask of tea from home',
  'ef.1000': 'The starter fund is full: a picnic day wherever you like, from the week’s shop',
  'ten.3': 'Three statements paid on time: the one who did the money checks gets a lie-in',
  'chk.26': 'Pick the theme of the next film night: the other one has to go along with it',
  'chk.52': 'A year of money checks: a night looking back at the year’s photos together'};
const rwHash = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
function rwData(){ return once('rwData', () => {   // the rewards unlocked so far, newest first: {id, t, why, at, used}
  const used = PL().rewardsUsed || {}, out = [], t = today(), from = pd(RW_FROM);
  for (const a of achReached()) if (RW_ACH[a.id] && a.at >= from) out.push({id: a.id, t: RW_ACH[a.id], why: a.t, at: a.at, used: used[a.id] || null});
  if (woPlan()){ let prev = -1;
    for (const w of woTrack().weeks.filter(x => x.clean && x.ws >= addDays(from, -6))){ let i = rwHash(iso(w.ws)) % RW_WEEK.length; if (i === prev) i = (i + 1) % RW_WEEK.length; prev = i;   // never the same twice in a row
      const id = `wk.${iso(w.ws)}`, at = addDays(w.ws, 7);
      if (at <= t && (used[id] || dayDiff(at, t) <= RW_KEEP)) out.push({id, t: RW_WEEK[i], why: `A clean week (${dshort(w.ws)})`, at, used: used[id] || null}); } }
  return out.sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
}); }
const rwNew = () => rwData().filter(r => !r.used && dayDiff(r.at, today()) < ACH_NEW);
function rwNextAt(){   // where the next surprises are: a clean week, and the nearest milestones that hold one (never what they are)
  const got = new Set(achReached().map(a => a.id)), seen = new Set(), out = [];
  for (const id of Object.keys(RW_ACH)){ const g = id.split('.')[0]; if (got.has(id) || seen.has(g)) continue; seen.add(g);
    const n = id.split('.')[1]; out.push(g === 'step' ? 'every step done' : ACH_BY[g].say(n === '0' ? 0 : +n).replace(/^(The|A) /, w => w.toLowerCase())); }
  return out.slice(0, 3);
}
function rwPanel(){   // Plan → Way out: the surprises unlocked, each with Done; the next ones, never what they are
  const R = rwData(), open = R.filter(r => !r.used), done = R.filter(r => r.used), nx = rwNextAt();
  const row = r => `<div class="ios-row"><span class="ios-chip ${r.used ? 'c-muted' : 'c-joint'}">${ico(r.used ? 'check' : 'medal')}</span><span class="txt"><b>${esc(r.t)}</b><small>${esc(r.why)} · ${dshort(r.at)}${r.used ? ` · enjoyed ${dshort(pd(r.used))}` : ''}</small></span>${S.canWrite ? `<span class="end"><button type="button" class="linkbtn" data-act="${r.used ? 'rwUndo' : 'rwUse'}" data-id="${esc(r.id)}">${r.used ? 'Undo' : 'Done'}</button></span>` : ''}</div>`;
  return `<section class="panel"><header><h2>Rewards</h2><span class="mut fs85">${open.length ? `${open.length} to enjoy` : 'free, and a surprise'}</span></header>
    ${R.length ? `<div class="ios-list">${open.concat(done.filter(r => dayDiff(pd(r.used), today()) < 7)).map(row).join('')}</div>` : ''}
    <p class="mut fs90">A surprise after every clean week, and a bigger one at some milestones${nx.length ? `: next at ${esc(nx.join(', '))}` : ''}. What it is shows only when it’s unlocked. Free until the card is at €0.</p></section>`;
}
async function rwAction(a, id){   // Done marks a reward as enjoyed; Undo takes it back
  const r = rwData().find(x => x.id === id); if (!r) return;
  const used = {...(PL().rewardsUsed || {})}; if (a === 'rwUse') used[id] = iso(today()); else delete used[id];
  if (await planWrite({rewardsUsed: used}, [])) await logChange('plan', `${a === 'rwUse' ? 'Reward enjoyed' : 'Undone: reward enjoyed'}: ${r.t}`, {tell: ''});
  render();
}
/* ---------- Rory: he sees them, cheers a milestone with one tap, and his phone is told (step 3, with Rory's yes) ---------- */
const ACH_RORY = 7;   // Rory's report shows the milestones and surprises of the last 7 days
const achCheer = id => S.answers.find(a => a.kind === 'cheer' && a.ref === id) || null;
function roryWinsCard(){   // Rory's report, live: what we've done lately, a cheer for each milestone
  const t = today(), A = achReached().filter(a => dayDiff(a.at, t) < ACH_RORY).reverse(), R = rwData().filter(r => dayDiff(r.at, t) < ACH_RORY);
  if (!A.length && !R.length) return '';
  const row = (title, sub, cheer) => `<div class="brow"><span class="bi ok">✓</span><span><b>${esc(title)}</b><small>${esc(sub)}</small></span>${cheer}</div>`;
  const cheer = a => { const c = achCheer(a.id); return c ? '<span class="bsmall">You cheered</span>' : S.canAnswer ? `<button type="button" class="btn small" data-act="cheer" data-id="${esc(a.id)}">Cheer</button>` : ''; };
  return `<div class="board"><section class="bcard wide"><h3>Well done this week <span class="bh">milestones and surprises</span></h3><div class="blist">
    ${A.map(a => row(a.t, `${ACH_BY[a.g].t} · ${dshort(a.at)}`, cheer(a))).join('')}${R.map(r => row(`Surprise: ${r.t}`, `${r.why}${r.used ? ' · enjoyed' : ''}`, '')).join('')}</div>
    <p class="bsmall">The app counts these from what we do. They never reset.${S.canAnswer ? ' A cheer goes to Thiago’s phone.' : ''}</p></section></div>`;
}
async function roryCheer(id){   // from Rory's own account only: the database writes the History line and tells Thiago
  const a = achReached().find(x => x.id === id); if (!S.db || !S.canAnswer || !a || achCheer(id)) return;
  try { await S.db.collection('answers').add({kind: 'cheer', ref: id, asked: iso(a.at), answer: 'yes', said: 'Well done!', what: a.t}); toast('Sent to Thiago'); render(); } catch (e) { writeErr(e); }
}
let achSaying = false;
async function achAnnounce(){   // Thiago's app: a new milestone or surprise gets one History line for Rory's phone, once (config/plan.achSaid)
  if (achSaying || !S.canWrite || !S.db) return;
  const said = PL().achSaid || {}, t = today();
  const items = [...achNew().map(a => [a.id, `New milestone: ${a.t}`]), ...rwNew().map(r => [r.id, `Surprise unlocked: ${r.t}`])].filter(([id]) => !said[id]);
  if (!items.length) return;
  achSaying = true;
  try { const keep = Object.fromEntries(Object.entries(said).filter(([, d]) => dayDiff(pd(d), t) < 60));
    for (const [id] of items) keep[id] = iso(t);
    if (await planWrite({achSaid: keep}, [])) await logChange('plan', items.map(([, x]) => x).join(' · '), {tell: 'wins'}); }
  finally { achSaying = false; }
}
