/* ==== what every part uses: money, dates, words, the page's state, small pieces of a screen ==== */
/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const EUR = new Intl.NumberFormat('en-IE', {style:'currency', currency:'EUR'});
const money = n => { const t = EUR.format((Math.round((+n || 0) * 100) / 100) || 0); return t[0] === '-' && document.documentElement.dataset.look === 'ios' ? '−' + t.slice(1) : t; };   // one minus sign everywhere, and no line breaks after it (Rory's view and the PDF keep theirs)
const niceUp = v => { if (!(v > 0)) return 0; const p = Math.pow(10, Math.floor(Math.log10(v))); return [1, 2, 2.5, 5, 10].find(k => k * p >= v) * p; };   // a round number at or above v, for chart axes
const narrowScreen = () => window.innerWidth < 600;
const chartW = (wide, pdf) => !pdf && narrowScreen() ? 360 : wide;   // a chart's width: narrower on a phone screen (the PDF keeps the wide one)
const monoText = (x, y, t, fill, o = {}) => `<text x="${x}" y="${y}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''} font-size="${o.fs || 11}"${o.bold ? ' font-weight="600"' : ''} fill="${fill}" font-family="IBM Plex Mono, monospace">${t}</text>`;   // a chart's label in the numbers font
const yGrid = (ticks, y, L, W, R, o = {}) => { const C = o.C || RC_LIVE, fmt = o.fmt || (v => money(Math.round(v)).replace('.00', ''));   // a chart's horizontal grid lines with their labels; o: C (colours), stroke(v) and sw(v) for a line drawn stronger, dx, fs, fmt
  return ticks.filter((v, i, a) => a.indexOf(v) === i).map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="${o.stroke ? o.stroke(v) : C.rule}"${o.sw ? ` stroke-width="${o.sw(v)}"` : ''}/>${monoText(L - (o.dx || 6), (y(v) + 4).toFixed(1), esc(String(fmt(v))), C.muted, {anchor: 'end', fs: o.fs})}`).join(''); };
const num = v => { const n = parseFloat(String(v ?? '').replace(/[€\s]/g,'').replace(',', '.')); return isFinite(n) ? n : 0; };
const has = v => v !== undefined && v !== null && String(v).trim() !== '';
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const pd = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
/* the big sums are worked out once and kept until a document changes (every change puts a new object in S) or the day does, so going from screen to screen works nothing out again.
   A kept sum reads only SUM_DOCS and today's date: never the time of day, the forms or History. Nobody changes a kept result or a document in place. */
const SUM_DOCS = ['settings', 'plan', 'facts', 'energy', 'prepCfg', 'brazilCfg', 'advice', 'health', 'weather', 'watch', 'bills', 'cardlog', 'spending', 'wishlist', 'weeks', 'wise', 'checks', 'klarna', 'loans', 'assets', 'moves', 'compare', 'answers', 'prep', 'years', 'brazil'];
const kept = {on: '', docs: [], v: new Map()};
let drawing = false;   // the data can't change in the middle of a drawing: it's looked at once, before it
function keptFresh(){ const on = iso(today()), docs = SUM_DOCS.map(k => S[k]); if (on !== kept.on || docs.some((d, i) => d !== kept.docs[i])) Object.assign(kept, {on, docs, v: new Map()}); }
const once = (k, f) => { if (!drawing) keptFresh(); if (!kept.v.has(k)) kept.v.set(k, f()); return kept.v.get(k); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const today = () => { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); };
const dim = (y, m) => new Date(y, m+1, 0).getDate();
const dayDiff = (a, b) => Math.round((b - a) / 86400000);
const fD = new Intl.DateTimeFormat('en-IE', {day:'numeric', month:'short'});
const fDY = new Intl.DateTimeFormat('en-IE', {day:'numeric', month:'short', year:'numeric'});
const fWD = new Intl.DateTimeFormat('en-IE', {weekday:'short'}), fHM = new Intl.DateTimeFormat('en-IE', {hour: '2-digit', minute: '2-digit', hour12: false});
const fMY = new Intl.DateTimeFormat('en-IE', {month:'short', year:'2-digit'});
const dshort = d => d ? fD.format(d) : '';
const dlong = d => d ? fDY.format(d) : '';
function addMonthsClamp(a, k){ const m = a.getMonth() + k; const y = a.getFullYear() + Math.floor(m/12); const mm = ((m % 12) + 12) % 12; return new Date(y, mm, Math.min(a.getDate(), dim(y, mm))); }
function weekStartOf(d){ const ws = num(S.settings.weekStart ?? 1); const diff = (d.getDay() - ws + 7) % 7; return addDays(d, -diff); }
function weekLabel(ws){ const we = addDays(ws, 6); return ws.getMonth() === we.getMonth() ? `${ws.getDate()}–${we.getDate()} ${new Intl.DateTimeFormat('en-IE',{month:'short',year:'numeric'}).format(we)}` : `${dshort(ws)} – ${dlong(we)}`; }
/* ---------- vocabulary ---------- */
const ACC = {
  bills:  {label:'Bills Pocket (Joint account)', short:'Bills Pocket', c:'bills'},
  joint:  {label:'Joint account (day to day)', short:'Joint', c:'joint'},
  aib:    {label:'AIB savings', short:'AIB savings', c:'pocket'},
  thiago: {label:"Thiago's personal account", short:'Thiago', c:'personal'},
  rory:   {label:"Rory's personal account",   short:'Rory',   c:'personal'},
  nubank: {label:'Nubank (Brazil), sent via Wise', short:'Nubank', c:'personal'},
  card:   {label:'AIB credit card', short:'AIB card', c:'card'},
  cash:   {label:'Cash at home (emergency fund)', short:'Cash', c:'personal'}
};
const BRL = new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'});
const reais = n => BRL.format(Math.round((+n || 0) * 100) / 100);
const accChip = k => ACC[k] ? `<span class="acc c-${ACC[k].c}">${esc(ACC[k].short)}</span>` : '';
const CATS = ['Groceries','Cigarettes','Drinks','Games','Books','Clothes','Eating out','Takeaway','Transport','Health','Home','Gifts','Subscriptions','Unexplained','Other'];
const WHO = {thiago:'Thiago', rory:'Rory', both:'Together'};
const WHO_C = {thiago:'c-pocket', rory:'c-personal', both:'c-joint', unset:'c-muted'};   // each person's colour class
function whoHtml(list, opts = {}){
  if (!list.length) return `<p class="mut">${opts.empty || 'No purchases logged.'}</p>`;
  const keys = ['thiago', 'rory', 'both'].concat(list.some(x => !WHO[x.who]) ? ['unset'] : []);
  const total = list.reduce((a, x) => a + num(x.amount), 0) || 1;
  return `<div class="whogrid">${keys.map(k => {
    const arr = list.filter(x => (WHO[x.who] ? x.who : 'unset') === k);
    const t = arr.reduce((a, x) => a + num(x.amount), 0);
    const cats = {}; arr.forEach(x => { const c = x.cat || 'Other'; cats[c] = (cats[c] || 0) + num(x.amount); });
    const slips = arr.filter(isSlip).length, card = arr.filter(x => x.paidFrom === 'card').reduce((a, x) => a + num(x.amount), 0);
    return `<div class="whocard ${WHO_C[k]}"><span class="label">${k === 'unset' ? 'Not recorded' : WHO[k]}</span>
      <b>${money(t)}</b><small class="mut">${Math.round(t / total * 100)}% of the spending · ${arr.length} purchase${arr.length === 1 ? '' : 's'}</small>
      ${arr.length ? `<div class="kv">${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<span>${esc(c)}</span><span>${money(v)}</span>`).join('')}</div>` : ''}
      ${slips ? `<span class="chip bad">${slips} slip${slips > 1 ? 's' : ''}</span>` : ''}${card ? ` <span class="chip warn">${money(card)} on the card</span>` : ''}</div>`;
  }).join('')}</div>`;
}
const TOLD = {before:'Before buying', after:'After buying', no:'Not yet'};
/* ---------- state ---------- */
const S = {
  tab:'today', sub:{money:'', plan:'', settings:''}, todayOpen:'', db:null, noDb:false, canWrite:true, canAnswer:false, ntf:null,
  settings:{}, plan:{}, facts:{}, advice:{}, energy:{}, health:{}, assets:[], bills:[], cardlog:[], spending:[], wishlist:[], changelog:[], weeks:{}, wise:[], checks:[], klarna:[], loans:[], moves:[], compare:[], answers:[], prep:[], years:[], brazil:[], prepCfg:{}, brazilCfg:{},
  got:{}, reportWeek:null, billOpen:false, err:'', busy:false,
  f:{
    bill:null, set:null, plan:null,
    bal:{date:'', amount:''}, pay:{date:'', amount:'', note:''}, sch:{date:'', amount:'', note:''},
    year:{y: '', view: 'year'}, rory:{tab: 'week', y: ''}, spend:{date:'', what:'', amount:'', cat:'', paidFrom:'joint', who:'', kind:'need', told:'before', note:''}, as:{name:'', kind:'cash', value:'', date:'', side:'own'}, unk:{date:'', paidFrom:'joint'},
    check:{what:'', price:'', paidFrom:'joint', who:'', need:'', told:''}, add:{date:'', amount:'', to:'joint', who:'', how:'', note:''},
    dec:{text:''}, note:{}, wise:{date:'', eur:'', fee:'', brl:'', purpose:'Psychologist'}, chk:{date:'', joint:'', bills:'', vaults:'', ef:'', aib:'', card:'', note:''}, kl:{what:'', total:'', date:'', n:'3', every:'month', first:'', paidFrom:'card', who:''}, wi:{what:'', monthly:'', months:'', start:''}, wiRm:{}, mv:{date:'', from:'', to:'', amount:'', note:'', kind:'', bill:''}, en:{upTo:'', kwh:'', eur:''}, enb:{}, ln:{what:'', lender:'', financed:'', instalment:'', n:'', every:'month', start:'', first:'', paidFrom:'bills', lastAmount:'', who:'both', note:''}
  }
};
const newest = (a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || '').localeCompare(a.at || ''), oldest = (a, b) => -newest(a, b);   // entries by date, then by when they were logged
function resetDates(){ const t = iso(today()); S.f.as.date ||= t; S.f.bal.date ||= t; S.f.pay.date ||= t; S.f.sch.date ||= t; S.f.spend.date ||= t; S.f.wise.date ||= t; S.f.chk.date ||= t; S.f.unk.date ||= t; S.f.kl.date ||= t; S.f.mv.date ||= t; S.f.en.upTo ||= iso(addDays(today(), -1)); }
resetDates();
document.documentElement.dataset.look = 'ios';   // the iPhone look is the only one for Thiago; Rory's view-only report and the PDF keep their own look (data-look="classic")
/* ---------- small renderers ---------- */
function emptyBox(text, act, btn){ return `<div class="empty"><p>${text}</p>${act && S.canWrite ? `<button class="btn" data-act="${act}">${btn}</button>` : ''}</div>`; }
function ledgerRow(it, opts = {}){
  const past = opts.markPast && it.d < today();
  if (it.kl) return `<div class="lrow${past ? ' past' : ''}"><span class="d">${fWD.format(it.d)} ${it.d.getDate()}</span><span class="n">${esc(klarnaLabel(it.kl))} <small>${accChip(it.kl.p.paidFrom || 'card')} instalment</small></span><span class="a">${money(it.kl.amount)}</span></div>`;
  if (it.ln) return `<div class="lrow${past ? ' past' : ''}"><span class="d">${fWD.format(it.d)} ${it.d.getDate()}</span><span class="n">${esc(loanLabel(it.ln))} <small>${accChip(it.ln.l.paidFrom || 'bills')} finance instalment</small></span><span class="a">${money(it.ln.amount)}</span></div>`;
  if (it.due) return `<div class="lrow${past ? ' past' : ''}"><span class="d">${fWD.format(it.d)} ${it.d.getDate()}</span><span class="n"><b>AIB card payment due</b> <small>${accChip('card')} pay from AIB savings · statement of ${dshort(it.due.S)}</small></span><span class="a">Pay</span></div>`;
  if (it.card) return `<div class="lrow${past ? ' past' : ''}"><span class="d">${fWD.format(it.d)} ${it.d.getDate()}</span><span class="n">${esc(it.card.note || 'Card charge')} <small>${accChip('card')} scheduled charge</small></span><span class="a">${money(it.card.amount)}</span></div>`;
  const b = it.b;
  const extra = [accChip(b.account), b.vault ? 'from vault' : ''].filter(Boolean).join(' · ');
  const paid = itemPaid(it);
  return `<div class="lrow${past || paid ? ' past' : ''}"><span class="d">${fWD.format(it.d)} ${it.d.getDate()}</span><span class="n">${esc(b.name)} <small>${extra}${paid ? ' · <b class="pos">✓ paid</b>' : ''}</small></span><span class="a">${b.variable && !paid ? '≈ ' : ''}${money(occAmount(b, it.d))}</span></div>`;
}
const utilState = u => u > .8 ? 'bad' : u > .3 ? 'warn' : 'ok';
function utilBar(opts = {}){
  const cs = cardState(), lim = num(st().cardLimit);
  if (!cs || !(lim > 0)) return '';
  const u = Math.max(0, cs.bal) / lim, pr = project(0), peak = pr ? Math.max(cs.bal, pr.peak) / lim : u;
  const stt = utilState(u), col = stt === 'bad' ? 'var(--bad)' : stt === 'warn' ? 'var(--warn)' : 'var(--ok)';
  const w = v => `${(Math.min(1, v) * 100).toFixed(1)}%`;
  return `<div class="util${opts.compact ? ' compact' : ''}">
    ${opts.compact ? '' : `<div class="uhead"><span class="label">Card limit used</span><span><b class="mono">${Math.round(u * 100)}%</b> ${sigChip(stt)}</span></div>`}
    <div class="utrack" role="img" aria-label="${Math.round(u * 100)}% of the ${money(lim)} limit used${peak > u + .005 ? `, rising to ${Math.round(peak * 100)}% after scheduled charges` : ''}">
      ${peak > u + .005 ? `<i class="ughost" style="width:${w(peak)}"></i>` : ''}<i class="ufill" style="width:${w(u)};background:${col}"></i>
      <s class="l30"></s><s class="l80"></s></div>
    <div class="uscale"><span>0%</span><span class="l30">30%</span><span class="l80">80%</span><span class="l100">100%</span></div>
    <p class="${opts.compact ? 'mut' : ''} fs88">${opts.compact ? `${money(cs.bal)} of ${money(lim)} · <b>${Math.round(u * 100)}% used</b> · ${money(Math.max(0, lim - cs.bal))} available` : `${money(Math.max(0, lim - cs.bal))} available of ${money(lim)}`}${peak > u + .005 ? ` · up to ${Math.round(peak * 100)}% after the scheduled charges` : ''}</p>
    ${opts.compact ? '' : `<p class="mut fs85">Under 30% is healthy. Above 80% leaves almost no room, and one surprise could take the card over its limit.</p>`}
  </div>`;
}
function field(form, key, label, opts = {}){   // one labelled control bound to S.f[form][key]; opts: hint, select, area, type, money, ph, wide, dflt (shown until something is typed)
  const v0 = (S.f[form] || {})[key] ?? '', v = v0 === '' && opts.dflt != null ? opts.dflt : v0;
  const id = `f_${form}_${key}`;
  const lab = `<label for="${id}">${label}${opts.hint ? ` <small>${opts.hint}</small>` : ''}</label>`;
  let ctl;
  if (opts.select) ctl = `<select id="${id}" data-f="${form}.${key}">${opts.select.map(([val, txt]) => `<option value="${esc(val)}"${String(v) === String(val) ? ' selected' : ''}>${esc(txt)}</option>`).join('')}</select>`;
  else if (opts.area) ctl = `<textarea id="${id}" data-f="${form}.${key}" placeholder="${esc(opts.ph || '')}">${esc(v)}</textarea>`;
  else ctl = `<input id="${id}" data-f="${form}.${key}" type="${opts.type || 'text'}"${opts.money ? ' inputmode="decimal"' : ''} value="${esc(v)}" placeholder="${esc(opts.ph || '')}" autocomplete="off">`;
  return `<div class="fld${opts.wide ? ' wide' : ''}">${lab}${ctl}</div>`;
}
const formEnd = (show, act, label, attrs = '') => `${errLine(show)}<div class="actions"><button class="btn strong" data-act="${act}"${attrs}>${label}</button></div>`;   // a small form's last line: its error, then its save button
const errLine = (show = true) => S.err && show ? `<p class="err">${esc(S.err)}</p>` : '';   // the last error, under the form it belongs to
const noteRow = (name, value, note, day) => `<div class="lrow nrow">${day ? `<span class="d">${day}</span>` : ''}<span class="n">${name}</span><span class="a">${value}</span>${note ? `<small>${note}</small>` : ''}</div>`;   // a name and its number on one line, and a longer note with the whole width under them
function pickList(key, label, act, rows){   // bills to choose from, any number of them: one line each with its monthly amount, folded until it's needed. rows: [id, name, a month, chosen]
  const on = rows.filter(r => r[3]);
  return `<details data-fold="${key}"${(S.eOpen || {})[key] ?? on.length > 0 ? ' open' : ''}><summary>${label}${on.length ? ` <span class="mut fw4">· ${esc(on.map(r => r[1]).join(', '))}</span>` : ''}</summary><div class="ios-list">${rows.map(([id, n, m, sel]) => `<button type="button" class="ios-row bare" data-act="${act}" data-k="${esc(id)}" aria-pressed="${!!sel}"><span class="txt">${esc(n)}</span><span class="end">${money(m).replace('.00', '')}${ico('check')}</span></button>`).join('')}</div></details>`;
}
function seg(form, key, choices){
  const v = (S.f[form] || {})[key] ?? '';
  return `<div class="seg${choices.length % 2 === 0 && choices.reduce((n, c) => n + String(c[1]).length, 0) > 30 ? ' two' : ''}" role="group">${choices.map(([val, txt]) => `<button type="button" data-act="seg" data-form="${form}" data-key="${key}" data-val="${esc(val)}" aria-pressed="${String(v) === String(val)}">${esc(txt)}</button>`).join('')}</div>`;
}
/* ---------- a small picture of one line over time, and how fast it goes ---------- */
function slopePerWeek(pts){
  if (pts.length < 2) return null;
  if (dayDiff(pts[0].d, pts[pts.length - 1].d) < 6) return null;   // two numbers a day apart say nothing about a trend: wait for about a week of data
  const x = pts.map(p => dayDiff(pts[0].d, p.d) / 7), y = pts.map(p => p.v), n = pts.length;
  const mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0; for (let i = 0; i < n; i++){ sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; }
  return sxx > 0 ? sxy / sxx : null;
}
