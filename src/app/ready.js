/* ==== Ready: our emergency plan for the two of us ==== */
/* ---------- Ready: our emergency preparedness, for the two of us (Plan → Ready) ----------
   Built from official guidance only (EU 72-hour guidelines, Ireland's Be Emergency Ready). The kit lives in the "prep" collection;
   config/prep holds the cash plan, the Starlink and power plan, our household plan, the official updates and why they're being given.
   Claude's Sunday review looks at the official sources and writes config/prep; anything from a source not on the list is hidden.
   Met Éireann's warnings come from config/weather: the database reads them every 30 minutes (supabase/006_watch.sql). */
const PREP_STAGE = {1: {n: 'Free steps', why: 'Cost nothing. Do these first.'}, 2: {n: '72 hours for 2', why: 'The EU and Irish baseline: three days without power, water or shops.'}, 3: {n: 'One week for 2', why: 'A longer outage, like Storm Éowyn’s.'}, 4: {n: 'Stay connected', why: 'Starlink Mini and the power to run it when the grid is down.'}};
const HOME = 'IE';   // where we live: the money rules (bank holidays, welfare, tax, accounts) are always Ireland's, wherever we are
const REGIONS = ['Europe', 'North America', 'Latin America', 'Asia', 'Middle East', 'Oceania', 'Africa'];
const PLACES = {   // where we can be: each country's region, emergency numbers and official sources (the only ones that can ask us to act). Another country is one more line here.
  IE: {r: 'Europe', name: 'Ireland', emergency: '112 or 999', official: ['gov.ie', 'met.ie', 'esbnetworks.ie', 'water.ie', 'hse.ie', 'citizensinformation.ie', 'wexfordcoco.ie', 'ireland.ie', 'dfa.ie', 'centralbank.ie', 'oireachtas.ie', 'garda.ie', 'defence.ie'], sources: 'gov.ie (Office of Emergency Planning, Be Emergency Ready, Defence, the Taoiseach), Met Éireann, ESB Networks, Uisce Éireann, HSE, Wexford County Council, Foreign Affairs, the Central Bank'},
  GB: {r: 'Europe', name: 'the UK', emergency: '999 or 112', official: ['gov.uk', 'nhs.uk', 'police.uk', 'bankofengland.co.uk', 'parliament.uk', 'nationalgrid.com', 'gov.scot', 'gov.wales', 'nidirect.gov.uk'], sources: 'gov.uk (the Met Office, the Environment Agency, the Foreign Office), the NHS, the police, National Grid'},
  AT: {r: 'Europe', name: 'Austria', emergency: '112; 133 police, 144 ambulance, 122 fire', official: ['gv.at', 'geosphere.at'], sources: 'the government (gv.at), GeoSphere Austria (weather)'},
  BE: {r: 'Europe', name: 'Belgium', emergency: '112; 101 police', official: ['belgium.be', 'fgov.be', 'crisiscenter.be', 'meteo.be'], sources: 'belgium.be, the National Crisis Centre, the Royal Meteorological Institute'},
  BG: {r: 'Europe', name: 'Bulgaria', emergency: '112', official: ['gov.bg', 'government.bg', 'meteo.bg'], sources: 'the government (gov.bg), the National Institute of Meteorology'},
  HR: {r: 'Europe', name: 'Croatia', emergency: '112; 192 police, 194 ambulance, 193 fire', official: ['gov.hr', 'meteo.hr'], sources: 'the government (gov.hr, civil protection), the Meteorological Service'},
  CY: {r: 'Europe', name: 'Cyprus', emergency: '112 or 199', official: ['gov.cy'], sources: 'the government (gov.cy, civil defence and weather)'},
  CZ: {r: 'Europe', name: 'Czechia', emergency: '112; 158 police, 155 ambulance, 150 fire', official: ['gov.cz', 'chmi.cz'], sources: 'the government (gov.cz, the Fire Rescue Service), the Hydrometeorological Institute'},
  DK: {r: 'Europe', name: 'Denmark', emergency: '112', official: ['regeringen.dk', 'borger.dk', 'brs.dk', 'politi.dk', 'dmi.dk'], sources: 'the government, the Emergency Management Agency, the police, DMI (weather)'},
  EE: {r: 'Europe', name: 'Estonia', emergency: '112', official: ['valitsus.ee', 'eesti.ee', 'kriis.ee', 'rescue.ee', 'ilmateenistus.ee'], sources: 'the government, kriis.ee, the Rescue Board, the Weather Service'},
  FI: {r: 'Europe', name: 'Finland', emergency: '112', official: ['valtioneuvosto.fi', 'suomi.fi', 'ilmatieteenlaitos.fi', 'fmi.fi'], sources: 'the government, suomi.fi, the Meteorological Institute'},
  FR: {r: 'Europe', name: 'France', emergency: '112; 17 police, 15 ambulance, 18 fire', official: ['gouv.fr', 'service-public.fr', 'meteofrance.com', 'meteofrance.fr'], sources: 'gouv.fr (the Interior Ministry, civil protection), Météo-France'},
  DE: {r: 'Europe', name: 'Germany', emergency: '112 fire and ambulance, 110 police', official: ['bund.de', 'bundesregierung.de', 'dwd.de'], sources: 'the federal government (bund.de, the Federal Office of Civil Protection, NINA warnings), the German Weather Service'},
  GR: {r: 'Europe', name: 'Greece', emergency: '112; 100 police, 166 ambulance, 199 fire', official: ['gov.gr', 'emy.gr'], sources: 'the government (gov.gr, civil protection), the National Meteorological Service'},
  HU: {r: 'Europe', name: 'Hungary', emergency: '112', official: ['kormany.hu', 'katasztrofavedelem.hu', 'met.hu'], sources: 'the government, the Disaster Management Directorate, the Meteorological Service'},
  IT: {r: 'Europe', name: 'Italy', emergency: '112; 113 police, 118 ambulance, 115 fire', official: ['gov.it', 'governo.it', 'meteoam.it'], sources: 'the government (gov.it, Civil Protection), the Air Force Meteorological Service'},
  LV: {r: 'Europe', name: 'Latvia', emergency: '112', official: ['gov.lv', 'lvgmc.lv'], sources: 'the government (gov.lv, the Fire and Rescue Service), the Environment, Geology and Meteorology Centre'},
  LT: {r: 'Europe', name: 'Lithuania', emergency: '112', official: ['lrv.lt', 'gov.lt', 'meteo.lt'], sources: 'the government, the Fire and Rescue Department, the Hydrometeorological Service'},
  LU: {r: 'Europe', name: 'Luxembourg', emergency: '112; 113 police', official: ['gouvernement.lu', 'public.lu', 'meteolux.lu'], sources: 'the government, public.lu, MeteoLux'},
  MT: {r: 'Europe', name: 'Malta', emergency: '112', official: ['gov.mt'], sources: 'the government (gov.mt, civil protection and weather)'},
  NL: {r: 'Europe', name: 'the Netherlands', emergency: '112', official: ['rijksoverheid.nl', 'government.nl', 'overheid.nl', 'crisis.nl', 'knmi.nl'], sources: 'the government, crisis.nl, the KNMI (weather)'},
  PL: {r: 'Europe', name: 'Poland', emergency: '112; 997 police, 999 ambulance, 998 fire', official: ['gov.pl', 'imgw.pl'], sources: 'the government (gov.pl, the Government Centre for Security), the IMGW (weather)'},
  PT: {r: 'Europe', name: 'Portugal', emergency: '112', official: ['gov.pt', 'ipma.pt'], sources: 'the government (gov.pt, civil protection), the IPMA (weather)'},
  RO: {r: 'Europe', name: 'Romania', emergency: '112', official: ['gov.ro', 'igsu.ro', 'meteoromania.ro'], sources: 'the government, the Emergency Situations Inspectorate, the National Meteorological Administration'},
  SK: {r: 'Europe', name: 'Slovakia', emergency: '112; 158 police, 155 ambulance, 150 fire', official: ['gov.sk', 'shmu.sk'], sources: 'the government (gov.sk), the Hydrometeorological Institute'},
  SI: {r: 'Europe', name: 'Slovenia', emergency: '112; 113 police', official: ['gov.si'], sources: 'the government (gov.si, civil protection, ARSO weather)'},
  ES: {r: 'Europe', name: 'Spain', emergency: '112; 091 police', official: ['gob.es', 'proteccioncivil.es', 'aemet.es'], sources: 'the government (gob.es), Civil Protection, AEMET (weather)'},
  SE: {r: 'Europe', name: 'Sweden', emergency: '112', official: ['regeringen.se', 'government.se', 'krisinformation.se', 'msb.se', 'smhi.se'], sources: 'the government, krisinformation.se, the Civil Contingencies Agency, SMHI (weather)'},
  NO: {r: 'Europe', name: 'Norway', emergency: '112 police, 113 ambulance, 110 fire', official: ['regjeringen.no', 'government.no', 'dsb.no', 'politiet.no', 'met.no'], sources: 'the government, the Directorate for Civil Protection, the police, MET Norway'},
  CH: {r: 'Europe', name: 'Switzerland', emergency: '112; 117 police, 144 ambulance, 118 fire', official: ['admin.ch', 'ch.ch'], sources: 'the federal government (admin.ch, MeteoSwiss, Alertswiss)'},
  IS: {r: 'Europe', name: 'Iceland', emergency: '112', official: ['government.is', 'island.is', 'almannavarnir.is', 'vedur.is'], sources: 'the government, Civil Protection, the Met Office'},
  TR: {r: 'Europe', name: 'Türkiye', emergency: '112', official: ['gov.tr'], sources: 'the government (gov.tr, AFAD disaster management, the State Meteorological Service)'},
  US: {r: 'North America', name: 'the US', emergency: '911', official: ['gov'], sources: 'the federal, state and local governments (.gov: FEMA, the National Weather Service, the State Department)'},
  CA: {r: 'North America', name: 'Canada', emergency: '911', official: ['canada.ca', 'gc.ca'], sources: 'the government (canada.ca, Public Safety, Environment Canada weather)'},
  MX: {r: 'North America', name: 'Mexico', emergency: '911', official: ['gob.mx'], sources: 'the government (gob.mx, Civil Protection, the National Weather Service)'},
  BR: {r: 'Latin America', name: 'Brazil', emergency: '190 police, 192 ambulance, 193 fire, 199 Civil Defence', official: ['gov.br', 'leg.br', 'jus.br'], sources: 'gov.br (INMET, the Civil Defence, the Ministry of Health, the state and city governments), the Central Bank'},
  AR: {r: 'Latin America', name: 'Argentina', emergency: '911; 101 police, 107 ambulance, 100 fire', official: ['gob.ar'], sources: 'the government (argentina.gob.ar, the National Weather Service)'},
  CL: {r: 'Latin America', name: 'Chile', emergency: '133 police, 131 ambulance, 132 fire', official: ['gob.cl', 'senapred.cl'], sources: 'the government (gob.cl), SENAPRED (disaster management), the Meteorological Directorate'},
  CO: {r: 'Latin America', name: 'Colombia', emergency: '123', official: ['gov.co'], sources: 'the government (gov.co, the Disaster Risk Management Unit, IDEAM weather)'},
  PE: {r: 'Latin America', name: 'Peru', emergency: '105 police, 106 ambulance, 116 fire', official: ['gob.pe'], sources: 'the government (gob.pe, INDECI civil defence, SENAMHI weather)'},
  UY: {r: 'Latin America', name: 'Uruguay', emergency: '911', official: ['gub.uy'], sources: 'the government (gub.uy, SINAE emergencies, INUMET weather)'},
  EC: {r: 'Latin America', name: 'Ecuador', emergency: '911', official: ['gob.ec'], sources: 'the government (gob.ec, risk management, INAMHI weather)'},
  CR: {r: 'Latin America', name: 'Costa Rica', emergency: '911', official: ['go.cr'], sources: 'the government (go.cr, the National Emergency Commission, the Meteorological Institute)'},
  PA: {r: 'Latin America', name: 'Panama', emergency: '911', official: ['gob.pa'], sources: 'the government (gob.pa, SINAPROC civil protection)'},
  DO: {r: 'Latin America', name: 'the Dominican Republic', emergency: '911', official: ['gob.do'], sources: 'the government (gob.do, the Emergency Operations Centre, the Meteorological Institute)'},
  JP: {r: 'Asia', name: 'Japan', emergency: '110 police, 119 fire and ambulance', official: ['go.jp'], sources: 'the government (go.jp, the Japan Meteorological Agency, the Cabinet Office)'},
  KR: {r: 'Asia', name: 'South Korea', emergency: '112 police, 119 fire and ambulance', official: ['go.kr'], sources: 'the government (go.kr, the Ministry of the Interior and Safety, the Korea Meteorological Administration)'},
  CN: {r: 'Asia', name: 'China', emergency: '110 police, 120 ambulance, 119 fire', official: ['gov.cn'], sources: 'the government (gov.cn, the China Meteorological Administration)'},
  HK: {r: 'Asia', name: 'Hong Kong', emergency: '999', official: ['gov.hk'], sources: 'the government (gov.hk, the Hong Kong Observatory)'},
  TW: {r: 'Asia', name: 'Taiwan', emergency: '110 police, 119 fire and ambulance', official: ['gov.tw'], sources: 'the government (gov.tw, the Central Weather Administration)'},
  SG: {r: 'Asia', name: 'Singapore', emergency: '999 police, 995 fire and ambulance', official: ['gov.sg'], sources: 'the government (gov.sg, the Civil Defence Force, the Meteorological Service)'},
  TH: {r: 'Asia', name: 'Thailand', emergency: '191 police, 1669 ambulance, 199 fire, 1155 tourist police', official: ['go.th'], sources: 'the government (go.th, Disaster Prevention and Mitigation, the Meteorological Department)'},
  VN: {r: 'Asia', name: 'Vietnam', emergency: '113 police, 115 ambulance, 114 fire', official: ['gov.vn'], sources: 'the government (gov.vn, the Hydro-Meteorological Forecasting Centre)'},
  MY: {r: 'Asia', name: 'Malaysia', emergency: '999', official: ['gov.my'], sources: 'the government (gov.my, NADMA disaster management, MetMalaysia)'},
  ID: {r: 'Asia', name: 'Indonesia', emergency: '112; 110 police, 119 ambulance', official: ['go.id'], sources: 'the government (go.id, BNPB disaster management, BMKG weather)'},
  PH: {r: 'Asia', name: 'the Philippines', emergency: '911', official: ['gov.ph'], sources: 'the government (gov.ph, the NDRRMC, PAGASA weather)'},
  IN: {r: 'Asia', name: 'India', emergency: '112', official: ['gov.in'], sources: 'the government (gov.in, the National Disaster Management Authority, the India Meteorological Department)'},
  AE: {r: 'Middle East', name: 'the UAE', emergency: '999 police, 998 ambulance, 997 fire', official: ['gov.ae', 'u.ae'], sources: 'the government (u.ae, NCEMA emergencies, the National Centre of Meteorology)'},
  QA: {r: 'Middle East', name: 'Qatar', emergency: '999', official: ['gov.qa'], sources: 'the government (gov.qa, the Ministry of Interior, the Meteorology Department)'},
  IL: {r: 'Middle East', name: 'Israel', emergency: '100 police, 101 ambulance, 102 fire', official: ['gov.il'], sources: 'the government (gov.il, the Home Front Command, the Meteorological Service)'},
  AU: {r: 'Oceania', name: 'Australia', emergency: '000 (112 from a mobile)', official: ['gov.au'], sources: 'the federal and state governments (gov.au, the Bureau of Meteorology, Smartraveller)'},
  NZ: {r: 'Oceania', name: 'New Zealand', emergency: '111', official: ['govt.nz', 'metservice.com'], sources: 'the government (govt.nz, the National Emergency Management Agency), MetService'},
  ZA: {r: 'Africa', name: 'South Africa', emergency: '10111 police, 10177 ambulance (112 from a mobile)', official: ['gov.za', 'weathersa.co.za'], sources: 'the government (gov.za, the National Disaster Management Centre), the South African Weather Service'},
  MA: {r: 'Africa', name: 'Morocco', emergency: '19 police, 15 fire and ambulance, 177 gendarmerie', official: ['gov.ma'], sources: 'the government (gov.ma, Civil Protection, the National Meteorology Directorate)'},
  EG: {r: 'Africa', name: 'Egypt', emergency: '122 police, 123 ambulance, 180 fire', official: ['gov.eg'], sources: 'the government (gov.eg, the Egyptian Meteorological Authority)'}
};
const PREP_INTL = ['europa.eu', 'nato.int', 'un.org', 'riksbank.se', 'dnb.nl', 'msb.se'];   // EU and international official sources, wherever we are
const PREP_OFFICIAL = PREP_INTL.concat(...Object.values(PLACES).map(p => p.official));   // official sources: the only ones that can ask us to act
const PREP_MEDIA = {'telegraph.co.uk': 'The Telegraph', 'thetimes.com': 'The Times', 'thetimes.co.uk': 'The Times', 'wsj.com': 'The Wall Street Journal', 'independent.ie': 'Irish Independent', 'spectator.co.uk': 'The Spectator', 'gbnews.com': 'GB News', 'foxnews.com': 'Fox News', 'washingtonexaminer.com': 'Washington Examiner', 'nationalreview.com': 'National Review', 'gript.ie': 'Gript'};   // news: centre-right and conservative outlets, for background and the reasons only (our choice, 7 Nov 2026)
const PREP_NEWS = PREP_OFFICIAL.concat(Object.keys(PREP_MEDIA));
const PREP_PRICE = PREP_NEWS.concat(['starlink.com', 'revolut.com', 'currys.ie', 'harveynorman.ie', 'jackery.com', 'anker.com', 'ecoflow.com']);
const PREP_LVL = {act: 'Act now', watch: 'Keep an eye on it', info: 'Background'};
const PREP0 = {county: 'Wexford', people: 2, cash: {target: 200, step: 50, every: 4, from: 'ef', first: '2026-11-13'}, starlink: {kit: 199, standby: 10, roam: 45, wh: 1024, wAvg: 32, hours: 4}, plan: {}, alerts: [], why: [], agreed: null, checkedAt: null};
const PC = () => { const c = S.prepCfg || {}; return {...PREP0, ...c, cash: {...PREP0.cash, ...(c.cash || {})}, starlink: {...PREP0.starlink, ...(c.starlink || {})}, plan: {...(c.plan || {})}, alerts: c.alerts || [], why: c.why || []}; };
function placeNow(){   // where Thiago is now (config/prep.where, set by Claude from the chat or by hand in Plan → Ready); home when unknown
  const c = PC(), w = c.where || {}, code = PLACES[w.country] ? w.country : HOME;
  return {code, ...PLACES[code], home: code === HOME, place: code === HOME ? c.county : String(w.place || ''), since: w.since || null, by: w.by || null};
}
function prepHost(u){ try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; } }
function prepAllowed(u, list = PREP_NEWS){ const h = prepHost(u); return !!h && !/wiki/.test(h) && list.some(d => h === d || h.endsWith('.' + d)); }
const prepOfficial = u => prepAllowed(u, PREP_OFFICIAL);
const prepAlertOk = a => a && a.t && prepAllowed(a.url) && (a.level === 'info' || prepOfficial(a.url));   // only an official source can ask us to act or watch
const prepLive = a => !a.until || (String(a.until).includes('T') ? new Date(a.until) > new Date() : a.until >= iso(today()));   // a warning with an end time goes when it ends
const prepDate = d => { const x = pd(String(d || '').slice(0, 10)); return !x ? '' : x.getFullYear() === today().getFullYear() ? dshort(x) : `${dshort(x)} ${x.getFullYear()}`; };
const prepAgreed = () => (PC().agreed || {}).rory === 'yes';
const prepItems = () => S.prep.filter(x => x.status !== 'dropped').sort((a, b) => num(a.stage) - num(b.stage) || num(a.order) - num(b.order) || String(a.name).localeCompare(String(b.name)));
function prepHave(x){   // how much of it we have, 0 to qty (the wishlist "Bought it" counts too)
  const q = Math.max(1, num(x.qty)), w = x.wishId && S.wishlist.find(y => y.id === x.wishId);
  if (w && w.status === 'bought') return q;
  if (x.cat === 'docs' && x.auto === 'plan') return prepPlanDone() ? q : 0;
  return Math.max(0, Math.min(q, num(x.have)));
}
const prepFrac = x => prepHave(x) / Math.max(1, num(x.qty));
function prepStage(n){
  const L = prepItems().filter(x => num(x.stage) === n && x.status !== 'later');
  const done = L.length ? L.reduce((t, x) => t + prepFrac(x), 0) / L.length : 0;
  const left = L.reduce((t, x) => t + num(x.cost) * (1 - prepFrac(x)), 0), cost = L.reduce((t, x) => t + num(x.cost), 0);
  return {n, L, done, pct: Math.round(done * 100), left: Math.round(left * 100) / 100, cost: Math.round(cost * 100) / 100};
}
function prepNow(){   // the stage we're working on: the first one not finished
  const st4 = [1, 2, 3, 4].map(prepStage), cur = st4.find(s => s.done < .999) || st4[3];
  const s72 = (st4[0].done + st4[1].done) / 2, cp = cashPlan(), c72 = Math.min(1, cp.have / 140);
  return {stages: st4, cur, pct72: Math.round((s72 * .85 + c72 * .15) * 100)};
}
function prepExpiring(days = 30){
  const t = today();
  return prepItems().filter(x => x.exp && pd(x.exp) && prepHave(x) > 0).map(x => ({x, d: pd(x.exp), dl: dayDiff(t, pd(x.exp))})).filter(e => e.dl <= days).sort((a, b) => a.dl - b.dl);
}
const prepMeds = () => prepItems().filter(x => x.cat === 'meds' && x.med);
function prepPlanDone(){ const p = PC().plan; return !!(String(p.meet || '').trim() && String(p.contacts || '').trim() && String(p.mprn || '').trim()); }
/* cash at home: part of the emergency fund (rule 8), built in small steps */
function cashHomeAt(di){
  di = di || iso(today()); let v = 0;
  for (const m of S.moves){ if (!pd(m.date) || m.date > di) continue; if (m.to === 'cash') v += num(m.amount); if (m.from === 'cash') v -= num(m.amount); }
  for (const x of S.spending) if (x.paidFrom === 'cash' && pd(x.date) && x.date <= di) v -= num(x.amount);
  return Math.round(v * 100) / 100;
}
function prepGate(){ return once('prepGate', () => {   // what Ready can do now, from the money (decided with Rory, 13 Nov 2026): the advisor's mode, the week's plan, the emergency fund, the card
  const fl = flow(), AD = fl.configured ? advisor() : null, short = fl.configured ? Math.max(0, -num(fl.free)) : 0, cs = cardState(), card = cs ? Math.max(0, cs.bal) : 0;
  const why = [short > .005 ? {s: `the plan is ${m0(short)} a week short`, u: `the week’s plan fits again (now ${money(short)} short)`} : null, !AD || AD.mode === 'tighten' ? {s: 'a tighten week', u: 'the tighten weeks end'} : null].filter(Boolean);   // s: the short reason for a row; u: "waits until …" for the detail
  return {spend: !why.length, why, wants: AD ? AD.allowance : 0, card, payoff: card > .005 ? (project(0) || {}).payoff : null, ef: efSeries().amount, keep: num(PC().cash.keep) || 250};
}); }
function prepOpen(n, G){   // a stage of the kit: can we spend on it now? (free steps always; the 72-hour kit and the week from the wants money, outside a tighten week; staying connected once the card is at €0)
  if (n === 1) return {ok: true, t: 'free: do them now'};
  if (n === 4) return G.card > .005 ? {ok: false, t: `waits for the AIB card at €0${G.payoff ? ` (about ${fMYL.format(G.payoff)})` : ''}`, u: `the AIB card is at €0${G.payoff ? ` (about ${fMYL.format(G.payoff)} at the weekly payment)` : ''}`} : prepStage(3).pct >= 100 ? {ok: true, t: 'through the wishlist and Compare, with Rory’s yes'} : {ok: false, t: 'after the week’s kit', u: 'the kit for a week is done'};
  if (!G.spend) return {ok: false, t: `waits: ${G.why[0].s}`, u: G.why.map(x => x.u).join(' and ')};
  if (n === 3 && prepStage(2).pct < 100) return {ok: false, t: 'after the 72-hour kit', u: 'the 72-hour kit is done'};
  return {ok: true, t: `one item at a time from the wants money (${m0(G.wants)} this week)`};
}
function cashPlan(){ return once('cashPlan', () => {
  const c = PC().cash, have = cashHomeAt(), tgt = num(c.target) || 200, step = num(c.step) || 50, every = Math.max(1, num(c.every) || 4), t = today();
  const ins = S.moves.filter(m => m.to === 'cash' && pd(m.date)).sort((a, b) => a.date.localeCompare(b.date)), last = ins[ins.length - 1];
  const spent = last && S.spending.some(x => x.paidFrom === 'cash' && x.date >= last.date);
  let next = null;
  if (have < tgt - .005){ next = last ? addDays(pd(last.date), every * 7) : (pd(c.first) || t); if (spent && next > t) next = t; }
  const amt = Math.round(Math.min(step, tgt - have) * 100) / 100, left = have < tgt - .005 ? Math.ceil((tgt - have) / step - 1e-9) : 0;
  const from = c.from === 'joint' ? 'joint' : 'ef', efAcc = efSeries().amount;
  const can = from !== 'ef' || efAcc >= amt - .005, G = prepGate(), keep = G.keep, wait = [...G.why, from === 'ef' && efAcc - amt < keep - .005 ? {s: `the fund keeps ${m0(keep)} first`, u: `the emergency fund can keep ${money(keep)} after a step (it has ${money(efAcc)})`} : null].filter(Boolean);
  return {have, tgt, step, every, amt, next, left, doneBy: next ? addDays(next, Math.max(0, left - 1) * every * 7) : null, agreed: prepAgreed(), from, can, efAcc, due: prepAgreed() && !!next && next <= t, ins, keep, open: !wait.length, wait};
}); }
/* official updates: only from the sources on the list */
const wxWhen = d => `${fWD.format(d)} ${dshort(d)} ${fHM.format(d)}`;
function wxAlerts(){   // Met Éireann's warnings, in its own words (t, what), with a short line of ours for the To do list and Rory's report (s)
  return ((S.weather || {}).alerts || []).filter(a => a && a.t && a.from && a.until).map(a => {
    const f = new Date(a.from), u = new Date(a.until), lv = String(a.level || '');
    return {id: a.id, date: iso(localDay(a.issued || a.from)), level: !a.home ? 'info' : lv === 'yellow' ? 'watch' : 'act', t: a.t, what: a.what || '', until: a.until, url: 'https://www.met.ie/warnings', when: `${wxWhen(f)} to ${wxWhen(u)}`,
      s: `${lv.charAt(0).toUpperCase() + lv.slice(1)} ${String(a.type || 'weather').toLowerCase()} warning, ${wxWhen(f)} to ${iso(f) === iso(u) ? fHM.format(u) : wxWhen(u)}`};
  });
}
function prepAlerts(scope = 'both'){   // home: Ireland (Rory's report); both: home plus the country Thiago is in (his Ready and To do)
  const r = {act: 0, watch: 1, info: 2}, here = placeNow().code, want = a => (a.country || HOME) === HOME ? true : scope !== 'home' && a.country === here;
  return PC().alerts.concat(wxAlerts()).filter(a => prepAlertOk(a) && prepLive(a) && want(a)).sort((a, b) => (r[a.level] ?? 2) - (r[b.level] ?? 2) || String(b.date || '').localeCompare(String(a.date || ''))); }
const prepWhy = () => PC().why.filter(a => a && a.t && prepAllowed(a.url)).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
const prepSrcName = u => { const h = prepHost(u), m = Object.keys(PREP_MEDIA).find(d => h === d || h.endsWith('.' + d)); return m ? PREP_MEDIA[m] : h; };
const prepSrc = u => { const h = prepHost(u); return h ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(prepSrcName(u))}</a>${prepOfficial(u) ? ' · official' : ''}` : ''; };
/* power for Starlink: how long the power station keeps it going */
function prepPower(){
  const s = PC().starlink, wh = num(s.wh) || 1024, use = wh * .85, w = num(s.wAvg) || 32, h = num(s.hours) || 4, phones = 30;
  return {wh, use: Math.round(use), w, hours: Math.round(use / w), days: Math.round(use / (w * h + phones) * 10) / 10, h, yearly: Math.round(num(s.standby) * 12)};
}
/* ---------- the screen ---------- */
function readyNow(G, nowRow, cp){
  return `<section class="ios-sec"><h2>What we can do now <small>${G.spend ? 'the money allows it' : 'free steps only'}</small></h2><div class="ios-list">
    ${[1, 2, 3, 4].filter(n => prepStage(n).pct < 100).map(n => nowRow(n, '', n === 1 ? `${prepStage(1).L.filter(x => prepFrac(x) >= 1).length} of ${prepStage(1).L.length}` : `≈ ${m0(prepStage(n).left)}`)).join('')}
    ${cp.have < cp.tgt - .005 ? nowRow(0, cp.open ? `${m0(cp.amt)} every ${cp.every} weeks` : `waits: ${cp.wait[0].s}`, `${m0(cp.have)} of ${m0(cp.tgt)}`) : ''}
  </div><p class="mut fs85 tnote">Ready follows the money: the bills, the shop and the card come first (decided together, 13 Nov 2026).</p></section>`;
}
function readyHead(cfg, P, cp){
  return `<section class="panel"><header><h2>Ready for emergencies</h2><span class="mut fs85">For the two of us · ${esc(cfg.county)}</span></header>
    <div class="verdict ${P.pct72 >= 100 ? 'ok' : P.pct72 >= 50 ? 'warn' : 'idle'}"><h3>${P.pct72 >= 100 ? '✓ We can manage 72 hours on our own' : `${P.pct72}% ready for 72 hours`}</h3><p>Working on: <b>${esc(PREP_STAGE[P.cur.n].n)}</b> (${P.cur.pct}%). ${esc(PREP_STAGE[P.cur.n].why)}</p></div>
    <div class="kv">${P.stages.map(s => `<span>${esc(PREP_STAGE[s.n].n)}<small>${s.left > .5 ? `about ${money(s.left)} still to buy` : s.n === 1 ? 'free' : 'all bought'}</small></span><span>${s.pct}%</span>`).join('')}<span>Cash at home<small>part of the emergency fund</small></span><span>${money(cp.have)} of ${money(cp.tgt)}</span></div>
    <p class="mut fs85">${prepAgreed() ? `✓ Rory agreed to this plan${(cfg.agreed || {}).on ? ` on ${dshort(pd(cfg.agreed.on))}` : ''}.` : 'Rory hasn’t agreed to this plan yet: the cash steps wait for him.'} Buying the kit goes one step at a time, from money that’s really free; big items go on the wishlist.</p>
    ${prepAgreeBox()}</section>`;
}
function readyNews(chk, cfg, al, here){
  const lvlDot = l => l === 'act' ? 'bad' : l === 'watch' ? 'warn' : 'idle';
  return `<section class="panel"><header><h2>What’s happening</h2><span class="mut fs85">${chk == null ? 'Not checked yet' : `News checked ${chk === 0 ? 'today' : chk === 1 ? 'yesterday' : `${chk} days ago`}${chk <= 1 ? ` at ${fHM.format(new Date(cfg.checkedAt))}` : ''}`}</span></header>
    ${al.length ? `<div class="ledger">${al.slice(0, 8).map(a => `<div class="lrow"><span class="d"><span class="dot ${lvlDot(a.level)}"></span> ${esc(PREP_LVL[a.level] || 'Background')}${(a.country || HOME) !== HOME ? ` · ${esc(PLACES[a.country].name)}` : ''}${a.date ? ` · ${prepDate(a.date)}` : ''}</span><span class="n"><b>${esc(a.t)}</b>${a.when ? `<small><b>${esc(a.when)}</b></small>` : ''}${a.what ? `<small class="prewrap">${esc(a.what)}</small>` : ''}<small class="src">${prepSrc(a.url)}</small></span></div>`).join('')}</div>` : `<p class="mut">No official warning for ${esc(cfg.county)} or Ireland${here.home ? '' : ` or ${esc(here.name)}`} right now.</p>`}
    ${cfg.summary ? `<p class="fs92">${esc(cfg.summary)}</p>` : ''}
    ${(S.weather || {}).at ? `<p class="mut fs85">Weather: ${wxAlerts().some(a => a.level !== 'info' && prepLive(a)) ? '' : `no warning for ${esc(cfg.county)}. `}Met Éireann’s own warnings, read every 30 minutes; orange and red ones reach Thiago’s phone.</p>` : ''}</section>`;
}
function readyStarlink(cfg, pw){
  return `<section class="panel"><header><h2>Starlink and power</h2><span class="mut fs85">Internet when the broadband and the grid are down</span></header>
    <div class="kv"><span>Dish<small>uses 20–40 W, runs on a 100 W USB-C source</small></span><span>Starlink Mini ${money(cfg.starlink.kit)}</span>
    <span>Plan<small>low-speed, for messages and news; switch to Roam (from ${money(cfg.starlink.roam)} a month) only when we need it</small></span><span>Standby Mode, about ${money(cfg.starlink.standby)} a month</span>
    <span>Power<small>LiFePO4 battery, Irish plug, about ${pw.wh} Wh</small></span><span>Power station</span>
    <span>How long it lasts<small>${pw.use} Wh usable, Mini at about ${pw.w} W</small></span><span>${pw.hours} hours non-stop</span>
    <span>Used ${pw.h} hours a day<small>plus both phones charged every day</small></span><span>about ${pw.days} days</span>
    <span>First year<small>kit and power station once, then the plan each month</small></span><span>about ${money(num(cfg.starlink.kit) + num((prepItems().find(x => x.key === 'station') || {}).cost) + pw.yearly)}</span></div>
    <p class="mut fs85">Why the Mini: it uses about half the power of the Standard dish, so the same battery keeps it going twice as long. No official guidance asks households for satellite internet: the radio and power banks in the 72-hour kit come first. Starlink’s plan goes through Compare, with Rory’s yes, like any new bill.</p>
    ${S.canWrite ? `<div class="actions"><button class="btn" data-act="prepCompare">Compare the Starlink plans</button></div>` : ''}</section>`;
}
function vReady(){
  const P = prepNow(), cp = cashPlan(), al = prepAlerts(), why = prepWhy(), cfg = PC(), exp = prepExpiring(30), pw = prepPower(), t = today(), here = placeNow();
  const chk = cfg.checkedAt ? dayDiff(localDay(cfg.checkedAt), t) : null, G = prepGate();
  const nowRow = (n, sub, end) => { const o = n ? prepOpen(n, G) : null, ok = n ? o.ok : cp.open; return `<div class="ios-row"><span class="dot ${ok ? 'ok' : 'idle'}"></span><span class="txt">${n ? esc(PREP_STAGE[n].n) : 'Cash at home'}<small>${esc(sub || o.t)}</small></span><span class="end">${end}</span></div>`; };
  const now = readyNow(G, nowRow, cp);
  const head = readyHead(cfg, P, cp);
  const news = readyNews(chk, cfg, al, here);
  const whyP = `<section class="panel"><header><h2>Why the warnings</h2><span class="mut fs85">Official sources, and centre-right news backed by them</span></header>
    ${why.length ? `<div class="ledger">${why.slice(0, 10).map(a => `<div class="lrow"><span class="d">${a.date ? prepDate(a.date) : ''}</span><span class="n"><b>${esc(a.t)}</b>${a.what ? `<small>${esc(a.what)}</small>` : ''}<small class="src">${prepSrc(a.url)}</small></span></div>`).join('')}</div>` : '<p class="mut">Nothing saved yet.</p>'}</section>`;
  const stages = [1, 2, 3, 4].map(n => prepStageHTML(n)).join('');
  const cash = prepCashHTML(cp);
  const sl = readyStarlink(cfg, pw);
  const act = al.some(a => a.level === 'act');   // something to act on goes above everything else
  return `<div class="stack">${act ? news : ''}${now}${head}${prepWhereHTML(here)}${exp.length ? `<section class="panel"><header><h2>Use it and replace it</h2></header><div class="ledger">${exp.map(e => `<div class="lrow"><span class="d">${e.dl < 0 ? 'Expired' : e.dl === 0 ? 'Today' : `In ${e.dl} days`}</span><span class="n"><b>${esc(e.x.name)}</b><small>${e.dl < 0 ? 'expired' : 'expires'} ${dshort(e.d)}: use it in the weekly shop and buy a new one</small></span>${S.canWrite ? `<button class="linkbtn" data-act="prepBuy" data-id="${esc(e.x.id)}">Replaced</button>` : ''}</div>`).join('')}</div></section>` : ''}
    ${stages}${cash}${sl}${prepMedHTML()}${prepPlanHTML()}${act ? '' : news}${whyP}
    <section class="panel"><header><h2>Where the information comes from</h2></header><p class="fs92"><b>Official, always first:</b> the European Commission and Council, ${esc(PLACES[HOME].sources)}, NATO and the UN (weather warnings: Met Éireann’s open data, in its own words); away from home, the official sources of the country we’re in (its government, weather service and civil protection${here.home ? '' : `; now ${esc(here.name)}: ${esc(here.sources)}`}). Only these can ask us to act or keep an eye on something.</p><p class="fs92"><b>News, for the background and the reasons:</b> centre-right and conservative outlets: The Telegraph, The Times, The Wall Street Journal, the Irish Independent, The Spectator, GB News, Fox News, the Washington Examiner, National Review and Gript. A news report is saved only when an official source backs up the facts.</p><p class="mut fs85">Never Wikipedia or any other site: anything else is hidden and the system check flags it. Claude looks for news every Sunday evening.</p></section></div>`;
}
function prepWhereHTML(here){   // where Thiago is: Ready follows the country; the money rules stay Ireland's
  const label = p => p.name.replace(/^the /, ''), opt = ([k, p]) => `<option value="${k}"${here.code === k ? ' selected' : ''}>${esc(label(p))}${k === HOME ? ' (home)' : ''}</option>`;
  const groups = REGIONS.map(r => `<optgroup label="${r}">${Object.entries(PLACES).filter(([, p]) => p.r === r).sort((a, b) => a[0] === HOME ? -1 : b[0] === HOME ? 1 : label(a[1]).localeCompare(label(b[1]))).map(opt).join('')}</optgroup>`).join('');
  return `<section class="panel"><header><h2>Where we are</h2><span class="mut fs85">${here.by === 'chat' ? 'set by Claude from the chat' : here.by === 'hand' ? 'set by hand' : 'home'}${here.since ? ` · since ${prepDate(here.since)}` : ''}</span></header>
    <div class="kv"><span>Country<small>${here.home ? 'home' : 'away from home'}</small></span><span>${esc(here.name.replace(/^the /, 'The '))}${here.place ? `, ${esc(here.place)}` : ''}</span><span>Emergency<small>${here.home ? 'Ireland' : esc(here.name)}</small></span><span>${esc(here.emergency)}</span></div>
    ${S.canWrite ? `<div class="fld"><label for="f_prep_where">We are in <small>${Object.keys(PLACES).length} countries; changing it is saved straight away</small></label><select id="f_prep_where" data-act="prepWhere">${groups}</select></div>` : ''}
    <p class="mut fs85">${here.home ? 'Away from home, this page also shows the official warnings and the emergency numbers of the country we’re in.' : `This page also shows the official warnings for ${esc(here.name)}; the ones for Wexford and Ireland stay, and Rory’s report keeps home only.`} The money rules (bank holidays, welfare, tax, the accounts) stay Ireland’s wherever we are.</p></section>`;
}
function prepAgreeBox(){
  if (!S.canWrite) return '';
  const f = S.f.ppag || (S.f.ppag = {}), cp = PC().cash;
  return `<details${prepAgreed() ? '' : ' open'}><summary class="mut fs90">${prepAgreed() ? 'Change the agreement' : 'Decide it with Rory'}</summary>
    <p class="fs92">The plan: the kit below for the two of us, bought one step at a time from money that’s really free; ${money(cp.target)} cash at home in small notes, ${money(cp.step)} every ${cp.every} weeks from ${cp.from === 'joint' ? 'the Joint account' : 'the emergency fund'} (it stays emergency money: rule 8); big items (Starlink, power station) through the wishlist and Compare.</p>
    <div class="fld"><span class="label">Did you decide this with Rory?</span>${seg('ppag', 'ag', [['yes', 'Yes, together'], ['no', 'Not yet']])}</div>
    <div class="form">${field('ppag', 'said', 'What Rory said (optional)', {wide: true, ph: 'Fine by me, small steps'})}</div>
    ${formEnd(S.errAt === 'ppag', 'prepAgree', 'Save')}</details>`;
}
function prepStageHTML(n){
  const s = prepStage(n), later = prepItems().filter(x => num(x.stage) === n && x.status === 'later');
  const row = x => {
    const have = prepHave(x), q = num(x.qty), full = have >= q - 1e-9, w = x.wishId && S.wishlist.find(y => y.id === x.wishId);
    const state = full ? '✓ Have' : have > 0 ? `${have} of ${q}` : x.status === 'later' ? 'Later' : 'To get';
    const sub = [q > 1 || x.unit ? `${q}${x.unit ? ' ' + x.unit : ''}` : '', x.how || '', x.exp && have > 0 ? `use by ${dshort(pd(x.exp))}` : '', w ? `on the wishlist${w.status === 'bought' ? ': bought' : ''}` : ''].filter(Boolean).join(' · ');
    const btns = !S.canWrite || x.auto ? '' : full ? `<button class="linkbtn" data-act="prepUndo" data-id="${esc(x.id)}">${S.confirmPrep === x.id ? 'Tap again to undo' : 'Undo'}</button>`
      : `${num(x.cost) > 0 ? `<button class="linkbtn" data-act="prepBuy" data-id="${esc(x.id)}">Bought it</button>` : ''}<button class="linkbtn" data-act="prepHave" data-id="${esc(x.id)}">${num(x.cost) > 0 ? 'Already have it' : 'Done'}</button>${num(x.cost) >= 100 && !w ? `<button class="linkbtn" data-act="prepWish" data-id="${esc(x.id)}">Wishlist</button>` : ''}`;
    return `<div class="lrow prow${full ? ' done' : ''}"><span class="d"><span class="dot ${full ? 'ok' : have > 0 ? 'warn' : 'idle'}"></span> ${esc(state)}${num(x.cost) > 0 ? ` · ${money(x.cost)}` : ''}</span><span class="n"><b>${esc(x.name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}${x.note ? `<small>${esc(x.note)}</small>` : ''}</span>${btns ? `<span class="pbtns">${btns}</span>` : ''}</div>${S.prepBuy === x.id ? prepBuyForm(x) : ''}`;
  };
  if (!s.L.length && !later.length) return '';
  const o = prepOpen(n, prepGate());
  return `<section class="panel"><header><h2>${n}. ${esc(PREP_STAGE[n].n)}</h2><span class="mut fs85">${s.pct}%${s.cost > 0 ? ` · about ${money(s.cost)}` : ''}</span></header><p class="mut fs85">${esc(PREP_STAGE[n].why)}</p>
    ${s.pct < 100 ? `<p class="fs90"><span class="chip ${o.ok ? 'ok' : 'idle'}">${o.ok ? 'Now' : 'Waits'}</span> ${esc(o.ok ? o.t.charAt(0).toUpperCase() + o.t.slice(1) : `Until ${o.u}`)}.</p>` : ''}
    <div class="ledger">${s.L.map(row).join('')}${later.map(row).join('')}</div></section>`;
}
function prepBuyForm(x){
  const k = 'ppb_' + x.id, f = S.f[k] || (S.f[k] = {amount: num(x.cost) ? String(num(x.cost).toFixed(2)) : '', paidFrom: 'joint', date: iso(today()), exp: x.life ? iso(addDays(today(), Math.round(num(x.life) * 30.4))) : ''});
  return `<div class="formbox"><div class="form">${field(k, 'amount', 'What it cost (€)', {money: true})}${field(k, 'date', 'Date', {type: 'date'})}${field(k, 'paidFrom', 'Paid from', {select: [['joint', 'Joint account'], ['card', 'AIB credit card'], ['thiago', 'Thiago’s personal account'], ['rory', 'Rory’s personal account']]})}${x.life ? field(k, 'exp', 'Use by', {type: 'date', hint: 'the earliest date on the pack'}) : ''}</div>
    ${f.paidFrom === 'card' ? '<p class="mvnote">Rule 3 is about wants: this is a need from the plan, but it still adds to the card.</p>' : ''}
    ${errLine(S.errAt === k)}
    <div class="actions"><button class="btn strong" data-act="prepBuySave" data-id="${esc(x.id)}">Log the purchase</button><button class="btn" data-act="prepBuy" data-id="">Cancel</button></div>
    <p class="mut fs85">It’s logged as a need (Home${x.cat === 'meds' ? ' / Health' : ''}), not as the shop, so the weekly shop isn’t learned higher.</p></div>`;
}
function prepCashHTML(cp){
  const list = S.moves.filter(m => m.to === 'cash' || m.from === 'cash').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const used = S.spending.filter(x => x.paidFrom === 'cash').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  return `<section class="panel"><header><h2>Cash at home</h2><span class="mut fs85">${money(cp.have)} of ${money(cp.tgt)}</span></header>
    <div class="kv"><span>Target<small>€70–€100 each is what the Netherlands, Austria and Ireland’s coming advice use; Sweden says a week’s shopping</small></span><span>${money(cp.tgt)} for 2</span>
    <span>How<small>${cp.from === 'joint' ? 'from the Joint account' : 'from the emergency fund: Our Savings → Joint, then the ATM'}, in €5, €10 and €20 notes plus some coins</small></span><span>${money(cp.step)} every ${cp.every} weeks</span>
    <span>Next step${cp.next ? `<small>${cp.left} step${cp.left === 1 ? '' : 's'} left${cp.open ? `, done by ${dshort(cp.doneBy)}` : ''}</small>` : ''}</span><span>${!cp.next ? '✓ Target reached' : !cp.agreed ? 'Waits for Rory' : !cp.open ? 'Waits' : dshort(cp.next)}</span></div>
    ${cp.next && cp.agreed && !cp.open ? `<p class="fs90">It waits until ${esc(cp.wait.map(x => x.u).join(', and '))}. The money comes first; then ${money(cp.amt)} every ${cp.every} weeks.</p>` : ''}
    <p class="mut fs85">It counts as part of the emergency fund and follows rule 8: real emergencies only. Revolut Standard gives 5 free ATM withdrawals or €200 a month, so one €50 withdrawal never costs a fee. Keep it in one known place, out of sight; home insurance often covers only a few hundred euro in cash.${cp.from === 'ef' && !cp.can ? ` The emergency fund has ${money(cp.efAcc)} now: the next step waits until it has ${money(cp.amt)}.` : ''}</p>
    ${S.canWrite && cp.due && cp.can && cp.open ? `<div class="actions"><button class="btn strong" data-act="prepCash">Done: ${money(cp.amt)} is at home</button></div>` : ''}
    ${list.length || used.length ? `<div class="ledger">${list.map(m => `<div class="lrow"><span class="d">${dshort(pd(m.date))}</span><span class="n"><b>${esc(mvRoute(m))}</b>${m.note ? `<small>${esc(m.note)}</small>` : ''}</span><span class="a">${m.to === 'cash' ? '+' : '−'}${money(m.amount)}</span>${S.canWrite ? `<button class="linkbtn" data-act="mvDel" data-id="${esc(m.id)}">${S.confirmMv === m.id ? 'Tap again to undo' : 'Undo'}</button>` : ''}</div>`).join('')}${used.map(x => `<div class="lrow"><span class="d">${dshort(pd(x.date))}</span><span class="n"><b>Paid in cash: ${esc(x.what)}</b><small>rule 8: put it back with the next step</small></span><span class="a">−${money(x.amount)}</span></div>`).join('')}</div>` : ''}</section>`;
}
function prepMedHTML(){
  const L = prepMeds(), f = S.f.ppmed || (S.f.ppmed = {who: ''});
  return `<section class="panel"><header><h2>Regular medicines</h2><span class="mut fs85">Keep at least 7 days spare</span></header>
    ${L.length ? `<div class="ledger">${L.map(x => { const have = num(x.have), low = have < num(x.qty); return `<div class="lrow prow"><span class="d"><span class="dot ${low ? 'warn' : 'ok'}"></span> ${have} days spare</span><span class="n"><b>${esc(x.name)}</b><small>${esc(WHO[x.who] || '')}${low ? ` · ask for the repeat prescription: keep ${num(x.qty)} days` : ''}</small></span>${S.canWrite ? `<span class="pbtns"><button class="linkbtn" data-act="prepMedDays" data-id="${esc(x.id)}">Update</button><button class="linkbtn" data-act="prepDrop" data-id="${esc(x.id)}">${S.confirmPrep === 'd' + x.id ? 'Tap again' : 'Remove'}</button></span>` : ''}</div>${S.prepMed === x.id ? `<div class="formbox"><div class="form">${field('ppmd', 'days', 'Days of spare supply now', {money: true})}</div><div class="actions"><button class="btn strong" data-act="prepMedDaysSave" data-id="${esc(x.id)}">Save</button></div></div>` : ''}`; }).join('')}</div>` : '<p class="mut">None listed. Add any medicine either of us takes every day, so the kit always has a week spare.</p>'}
    ${S.canWrite ? `<details><summary class="mut fs90">Add a medicine</summary><div class="form">${field('ppmed', 'name', 'Medicine', {ph: 'Name and strength'})}${field('ppmed', 'days', 'Days of spare supply now', {money: true, ph: '3'})}</div><div class="fld"><span class="label">Whose?</span>${seg('ppmed', 'who', [['thiago', 'Thiago'], ['rory', 'Rory']])}</div>${formEnd(S.errAt === 'ppmed', 'prepMedAdd', 'Add')}</details>` : ''}
    <p class="mut fs85">Only the name and the days spare are kept, nothing about why. A copy of each prescription goes in the documents bag.</p></section>`;
}
const PREP_PLAN = [['contacts', 'Emergency contacts', 'GP, pharmacy, a neighbour, family: names and numbers'], ['meet', 'Where we meet if we’re apart', 'e.g. the church car park; a second place in town'], ['brazil', 'Family in Brazil', 'Who to tell we’re OK, and how (WhatsApp, SMS)'], ['mprn', 'MPRN and GPRN', 'From the electricity and gas bills'], ['shutoff', 'Where to switch off', 'Fuse board, gas valve, water stopcock'], ['notes', 'Anything else', 'Pets, spare keys, who checks on whom']];
function prepPlanHTML(){
  const p = PC().plan;
  if (!S.canWrite) return '';
  if (!S.f.ppplan) S.f.ppplan = Object.fromEntries(PREP_PLAN.map(([k]) => [k, p[k] || '']));
  return `<section class="panel"><header><h2>Our household plan</h2><span class="mut fs85">${prepPlanDone() ? '✓ Filled in' : 'Fill in once, check every 6 months'}</span></header>
    <div class="form">${PREP_PLAN.map(([k, l, ph]) => field('ppplan', k, l, {area: true, wide: true, ph})).join('')}</div>
    <div class="actions"><button class="btn strong" data-act="prepPlanSave">Save the plan</button></div>
    <p class="mut fs85">The same as the important-information page of the Be Emergency Ready booklet: write it there too and keep the booklet where we can both find it. Emergency services: 112 or 999.</p></section>`;
}
/* ---------- To do, the report, the system check ---------- */
function prepTodos(){
  const out = [], t = today();
  for (const a of prepAlerts().filter(a => a.level === 'act').slice(0, 2)) out.push({st: 'bad', txt: `Official warning${(a.country || HOME) !== HOME ? ` in ${PLACES[a.country].name}` : ''}: ${a.s || a.t} (${prepHost(a.url)}). Plan → Ready says what to do.`, to: 'ready', btn: 'Open', top: true});
  for (const e of prepExpiring(30).slice(0, 2)) out.push({st: e.dl < 0 ? 'bad' : 'warn', txt: `Ready kit: ${e.x.name} ${e.dl < 0 ? 'expired' : 'expires'} ${dshort(e.d)}. Use it in the weekly shop and replace it.`, to: 'ready', btn: 'Open'});
  for (const x of prepMeds().filter(x => num(x.have) < num(x.qty)).slice(0, 2)) out.push({st: 'warn', txt: `${WHO[x.who] || 'Medicine'}: ${x.name} has ${num(x.have)} days spare. Ask for the repeat prescription to keep ${num(x.qty)}.`, to: 'ready', btn: 'Open'});
  const cp = cashPlan();
  if (!prepAgreed() && S.prep.length) out.push({st: 'idle', txt: 'Ready: show Rory the emergency plan (kit for 2, cash at home) and record his answer.', to: 'ready', btn: 'Open'});
  else if (cp.due && cp.can && cp.open) out.push({st: 'warn', txt: `Cash at home: take out ${money(cp.amt)} in small notes (${cp.from === 'ef' ? 'Our Savings → Joint, then the ATM' : 'from the Joint account at the ATM'}). It stays part of the emergency fund.`, act: 'prepCash', id: '', btn: 'Done'});
  { const s1 = prepStage(1), nx = s1.L.find(x => prepFrac(x) < 1 && !x.auto); if (nx && prepAgreed()) out.push({st: 'idle', txt: `Ready, a free step: ${nx.name}.`, to: 'ready', btn: 'Open'}); }
  return out;
}
function prepHealth(add){
  for (const a of (S.prepCfg || {}).alerts || []) if (a && a.url && !prepAllowed(a.url)) add('bad', 'Ready', `An update from ${prepHost(a.url) || 'an unknown site'} isn’t from an allowed source. It’s hidden; remove it from config/prep.`); else if (a && a.url && a.level !== 'info' && !prepOfficial(a.url)) add('warn', 'Ready', `“${String(a.t || '').slice(0, 50)}” comes from ${prepSrcName(a.url)}: only an official source can raise a warning. It’s hidden until an official source confirms it.`);
  { const w = (S.prepCfg || {}).where; if (w && w.country && !PLACES[w.country]) add('warn', 'Ready', `Where we are is set to “${w.country}”, which isn’t on the list of countries; Ready shows home.`); }
  for (const a of (S.prepCfg || {}).alerts || []) if (a && a.country && !PLACES[a.country]) add('warn', 'Ready', `A warning is for “${a.country}”, a country that isn’t on the list; it’s hidden.`);
  for (const a of (S.prepCfg || {}).why || []) if (a && a.url && !prepAllowed(a.url)) add('bad', 'Ready', `A reason from ${prepHost(a.url) || 'an unknown site'} isn’t from an allowed source. It’s hidden; remove it from config/prep.`);
  for (const x of S.prep){ if (!String(x.name || '').trim() || !(num(x.qty) > 0)) add('warn', 'Ready', `A kit item has no name or quantity (${x.id}).`); if (x.life && prepHave(x) > 0 && !pd(x.exp)) add('idle', 'Ready', `${x.name}: add the use-by date so the system can remind us to rotate it.`); if (x.src && !prepAllowed(x.src, PREP_PRICE)) add('warn', 'Ready', `${x.name}: its price source isn’t on the list.`); if (x.spendId && !S.spending.some(y => y.id === x.spendId)) add('idle', 'Ready', `${x.name}: its purchase was deleted. Tap Undo on it in Plan → Ready if we don’t have it.`); }
  if (cashHomeAt() < -.005) add('bad', 'Ready', `Cash at home is below zero (${money(cashHomeAt())}): a cash purchase or move is logged twice or the wrong way.`);
}
function prepReport(ws, D, icon){
  if (!S.prep.length) return null;
  const P = prepNow(), cp = cashPlan(), exp = prepExpiring(14), al = prepAlerts('home').filter(a => a.level !== 'info').slice(0, 1);
  const rows = [
    [P.pct72 >= 100 ? 'ok' : 'idle', `Kit: ${P.pct72}% ready for 72 hours`, `${PREP_STAGE[P.cur.n].n} next: ${prepOpen(P.cur.n, prepGate()).t.replace(/^free: /, '')}`],
    [cp.have >= cp.tgt - .005 ? 'ok' : 'idle', `Cash at home ${money(cp.have)} of ${money(cp.tgt)}`, cp.have >= cp.tgt - .005 || cp.open ? 'part of the emergency fund, rule 8' : 'waits until the money allows it'],
    ...exp.map(e => ['warn', `${e.x.name}: ${e.dl < 0 ? 'expired' : 'use by'} ${dshort(e.d)}`, 'use it in the shop and replace it']),
    ...al.map(a => [a.level === 'act' ? 'bad' : 'warn', `Official: ${String(a.s || a.t).slice(0, 90)}`, prepHost(a.url)])
  ];
  return {k: 'ready', t: 'Ready for emergencies', s: `${P.pct72}% ready`, bad: rows.some(([s0]) => s0 === 'bad'), wide: true, body: `<div class="blist">${rows.map(([s, b, sm]) => `<div class="brow">${icon(s)}<span><b>${esc(b)}</b><small>${esc(sm)}</small></span><i></i></div>`).join('')}</div><p class="bsmall"><span>${prepAgreed() ? 'Agreed together.' : 'Not agreed yet.'}</span></p>`};
}
function prepHeads(ws){
  const out = [], a = iso(ws), z = iso(addDays(ws, 6));
  for (const x of prepAlerts('home').filter(x => x.level === 'act').slice(0, 1)) out.push({st: 'bad', i: '!', t: `Official warning: ${String(x.s || x.t).slice(0, 70)}`});
  const used = S.spending.filter(x => x.paidFrom === 'cash' && x.date >= a && x.date <= z); if (used.length) out.push({st: 'warn', i: '€', t: `Cash at home used: ${money(sumAmt(used))} (rule 8)`});
  return out;
}
/* ---------- actions ---------- */
async function prepCfgSet(patch){ const r = S.db.doc('config/prep'); if (S.prepCfg && Object.keys(S.prepCfg).length) await r.update(patch); else await r.set(patch); }
async function prepSet(x, patch, text, extra){ await S.db.doc('prep/' + x.id).update({...patch, at: new Date().toISOString()}); if (text) await logChange('ready', text, extra); }
async function prepAction(a, b){
  const id = b.dataset.id, x = S.prep.find(y => y.id === id);
  if (a === 'prepBuy'){ S.prepBuy = S.prepBuy === id ? null : id || null; S.err = ''; render(); return; }
  if (a === 'prepMedDays'){ S.prepMed = S.prepMed === id ? null : id; S.f.ppmd = {days: x ? String(num(x.have)) : ''}; render(); return; }
  if (a === 'prepCompare'){ cmpNewForm({name: 'Starlink Mini (emergency internet)'}); const f = S.f.cmp, P = PC().starlink; f.plans = [];
    for (const [nm, pr, ft] of [['Standby Mode', P.standby, 'Emergency messaging, Low-speed internet'], ['Roam 100 GB', P.roam, 'Emergency messaging, Low-speed internet, Fast internet 100 GB'], ['Roam Unlimited', 95, 'Emergency messaging, Low-speed internet, Fast internet unlimited']]){ const k = cmpKey(); S.f['cp_' + k] = {name: nm, price: String(pr), per: 'month', covers: '2', feats: ft}; f.plans.push(k); }
    S.tab = 'plan'; S.sub.plan = 'compare'; render(); window.scrollTo({top: 0}); toast('Rate each service, then decide it with Rory'); return; }
  if (!needDb()) return;
  const at = new Date().toISOString();
  try {
    if (a === 'prepHave' && x){ await prepSet(x, {have: num(x.qty), haveAt: at}, `Ready kit: we have ${x.name}`); toast('Ticked'); }
    else if (a === 'prepUndo' && x){ if (S.confirmPrep !== id){ S.confirmPrep = id; render(); return; } S.confirmPrep = null;
      if (x.spendId && S.spending.some(y => y.id === x.spendId)) await S.db.doc('spending/' + x.spendId).delete();
      await prepSet(x, {have: 0, exp: null, spendId: null, haveAt: null}, `Ready kit: ${x.name} undone${x.spendId ? ' (its purchase removed)' : ''}`, x.spendId ? {tell: 'edits'} : {}); toast('Undone'); }
    else if (a === 'prepBuySave' && x){ const k = 'ppb_' + x.id, f = S.f[k] || {}, amt = Math.round(num(f.amount) * 100) / 100; S.errAt = k;
      if (!(amt > 0)) { S.err = 'Enter what it cost.'; render(); return; }
      if (!pd(f.date) || f.date > iso(today())) { S.err = 'Pick the day it was bought.'; render(); return; }
      if (x.life && !pd(f.exp)) { S.err = 'Add the use-by date from the pack.'; render(); return; }
      S.err = ''; const sid = 'sp' + Date.now() + Math.random().toString(36).slice(2, 6), cat = x.cat === 'meds' ? 'Health' : 'Home';
      await S.db.doc('spending/' + sid).set({date: f.date, what: `Ready kit: ${x.name}`, amount: amt, who: 'both', cat, paidFrom: f.paidFrom || 'joint', kind: 'need', told: prepAgreed() ? 'before' : 'after', note: 'Ready kit (Plan → Ready)', at, prepId: x.id});
      await prepSet(x, {have: num(x.qty), spendId: sid, haveAt: at, exp: x.life ? f.exp : null}, `Ready kit: bought ${x.name} for ${money(amt)}${x.life ? `, use by ${dshort(pd(f.exp))}` : ''}`, spendTell([[cat, amt]], f.paidFrom || 'joint'));
      S.prepBuy = null; delete S.f[k]; toast('Logged'); }
    else if (a === 'prepWish' && x){ const wid = 'wi' + Date.now() + Math.random().toString(36).slice(2, 6);
      await S.db.doc('wishlist/' + wid).set({what: `Ready: ${x.name}`, price: num(x.cost), who: 'both', kind: 'need', prio: num(x.stage) <= 3 ? '1' : '2', told: prepAgreed() ? 'yes' : 'no', by: '', note: 'Emergency kit (Plan → Ready)', addedAt: at, status: 'waiting', prepId: x.id});
      await prepSet(x, {wishId: wid}); await logChange('wishlist', `On the wishlist: Ready: ${x.name} ${money(x.cost)} (need, emergency kit${prepAgreed() ? ', Rory knows' : ', Rory doesn’t know yet'})`); toast('On the wishlist: the advisor says when'); }
    else if (a === 'prepDrop' && x){ if (S.confirmPrep !== 'd' + id){ S.confirmPrep = 'd' + id; render(); return; } S.confirmPrep = null; await prepSet(x, {status: 'dropped'}, `Ready: removed ${x.name}`); toast('Removed'); }
    else if (a === 'prepMedAdd'){ const f = S.f.ppmed || {}; S.errAt = 'ppmed';
      if (!String(f.name || '').trim()) { S.err = 'Write the medicine.'; render(); return; }
      if (!WHO[f.who] || f.who === 'both') { S.err = 'Whose is it?'; render(); return; }
      S.err = ''; await S.db.doc('prep/med' + Date.now()).set({stage: 2, cat: 'meds', med: true, name: String(f.name).trim(), who: f.who, qty: 7, unit: 'days spare', have: Math.max(0, Math.round(num(f.days))), cost: 0, order: 90, status: 'active', at});
      await logChange('ready', `Ready: ${WHO[f.who]}’s regular medicine added to the kit list`); S.f.ppmed = {who: ''}; toast('Added'); }
    else if (a === 'prepMedDaysSave' && x){ const d = Math.max(0, Math.round(num((S.f.ppmd || {}).days))); await prepSet(x, {have: d}, `Ready: ${x.name} now ${d} days spare`); S.prepMed = null; toast('Saved'); }
    else if (a === 'prepWhere'){ const c = b.value, was = placeNow(); if (!PLACES[c] || c === was.code) return;
      await prepCfgSet({where: {country: c, place: c === HOME ? PC().county : '', since: iso(today()), by: 'hand', at}});
      await logChange('ready', `Where we are: ${PLACES[c].name} (set by hand; was ${was.name}). Ready ${c === HOME ? 'shows the warnings for Wexford and Ireland' : `also shows the official warnings and emergency numbers for ${PLACES[c].name}`}; the money rules stay Ireland’s.`); toast(`Where we are: ${PLACES[c].name}`); }
    else if (a === 'prepPlanSave'){ const f = S.f.ppplan || {}, plan = Object.fromEntries(PREP_PLAN.map(([k]) => [k, String(f[k] || '').trim()]));
      await prepCfgSet({plan, planAt: at}); await logChange('ready', 'Ready: our household plan saved'); toast('Plan saved'); }
    else if (a === 'prepAgree'){ const f = S.f.ppag || {}; S.errAt = 'ppag';
      if (!['yes', 'no'].includes(f.ag)) { S.err = 'Say whether you decided it with Rory.'; render(); return; }
      S.err = ''; const said = String(f.said || '').trim();
      await prepCfgSet({agreed: {rory: f.ag, on: iso(today()), at, said}});
      await logChangeAg(f.ag, 'ready', `Ready plan: kit for 2, ${money(PC().cash.target)} cash at home${said ? ` (Rory: “${said}”)` : ''}`); S.f.ppag = {}; toast('Saved'); }
    else if (a === 'prepCash'){ const cp = cashPlan(); if (!cp.due || !cp.can || !cp.open || !(cp.amt > 0)) { toast('No cash step today'); return; }
      const mid = 'mv' + Date.now() + Math.random().toString(36).slice(2, 6);
      await S.db.doc('moves/' + mid).set({date: iso(today()), from: cp.from, to: 'cash', amount: cp.amt, note: 'Cash at home (Ready plan), small notes', at, prep: true});
      await logChange('transfer', `Cash at home: ${money(cp.amt)} taken out from ${mvName(cp.from)}. Now ${money(cp.have + cp.amt)} at home; it stays part of the emergency fund (rule 8).`); toast(`${money(cp.amt)} at home`); }
    render();
  } catch (e) { writeErr(e); render(); }
}
