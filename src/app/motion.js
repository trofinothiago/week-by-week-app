/* ==== motion: how one screen becomes the next, numbers that count up, sheets that follow the finger, and amounts out of sight ==== */
/* It changes no number: whatever moves ends exactly as the screen was drawn. render() calls motionBefore and motionAfter, so every way of changing the screen moves the same. */
const EASE = 'cubic-bezier(.22,1,.36,1)', MOVE_MS = 420, COUNT_MS = 700;
let shown = null;   // the screen on show: {tab, sub, sheet, qc}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden;   // the iPhone's Reduce Motion: nothing moves
const glide = (el, frames, ms = MOVE_MS, delay = 0) => el.animate(frames, {duration: ms, delay, easing: EASE, fill: 'backwards'});
function motionBefore(){   // before the new screen replaces the old one: what kind of move it is, and the old screen kept aside to slide away
  const now = {tab: S.tab, sub: S.sub[S.tab] || '', sheet: S.todayOpen && S.tab === 'today' ? S.todayOpen : '', qc: false}, was = shown, view = $('#view'), same = !!was && was.tab === now.tab && was.sub === now.sub; shown = now;
  if (!was || calm()) return {kind: was ? '' : 'tab', now, same};
  if (was.sheet && !now.sheet){   // a sheet goes down from where the finger left it
    const old = view.querySelector('.ios-sheet');
    if (old){ aside(old, 'motion-sheet', old); const sh = old.querySelector('.sh'); glide(sh, [{transform: getComputedStyle(sh).transform}, {transform: 'translateY(100%)'}], 300); glide(old, [{}, {backgroundColor: 'transparent'}], 300).onfinish = () => old.remove(); }
  }
  const kind = was.sheet || now.sheet ? '' : was.tab !== now.tab ? now.sub ? 'push' : 'tab' : was.sub === now.sub ? '' : now.sub ? 'push' : 'pop';
  if (kind === 'push' || kind === 'pop'){
    const old = document.createElement('main'); old.append(...view.childNodes); old.style.top = `${view.getBoundingClientRect().top}px`; aside(old, 'motion-old', $('.wrap'));
    glide(old, [{opacity: 1}, {opacity: 0, offset: .4}, {opacity: 0, transform: `translateX(${kind === 'push' ? '-28%' : '70%'})`}], MOVE_MS * .8).onfinish = () => old.remove();
  }
  return {kind, now, same, qc: was.qc};
}
function aside(el, cls, home){   // a piece of the old screen, only to be seen: no ids, no taps, not read aloud
  el.classList.add(cls); el.setAttribute('aria-hidden', 'true'); el.inert = true;
  for (const x of [el, ...el.querySelectorAll('[id]')]) x.removeAttribute('id');
  (home === el ? document.body : home).append(el);
}
function motionAfter(m){   // the new screen is drawn: bring it in
  const view = $('#view'), qc = view.querySelector('.ios-qc'); m.now.qc = !!qc;
  tabMark();
  if (calm()) return;
  if (qc && !m.qc) glide(qc, [{transform: 'translateY(120%)', opacity: 0}, {transform: 'none', opacity: 1}]);
  if (!m.kind) return;
  const parts = [...view.children].filter(x => !x.matches('.ios-sheet,.ios-qc'));
  if (m.kind === 'tab'){
    const cards = parts.flatMap(x => x.matches('.stack,.ios-grid') ? [...x.children] : x.matches('.ios-title') ? [] : [x]);
    cards.slice(0, 12).forEach((x, i) => glide(x, [{opacity: 0, transform: 'translateY(22px)'}, {opacity: 1, transform: 'none'}], MOVE_MS, i * 45));
  } else parts.forEach(x => glide(x, [{opacity: 0, transform: `translateX(${m.kind === 'push' ? '70%' : '-28%'})`}, {opacity: 1, offset: .3}, {opacity: 1, transform: 'none'}]));
  view.querySelectorAll('.bar i,.ht i').forEach(x => glide(x, [{transform: 'scaleX(0)'}, {transform: 'none'}], 900, 120));
  if (!S.hide) countUp();
}
function tabMark(){   // the capsule behind the chosen tab slides from the last one
  const nav = $('#iostabs'), on = nav.querySelector('[aria-selected="true"]'), mark = nav.querySelector('.mark'); if (!mark) return;
  mark.hidden = !on; if (!on) return;
  const x = on.offsetLeft, was = +nav.dataset.x; mark.style.cssText = `left:${x}px;width:${on.offsetWidth}px`; nav.dataset.x = x;
  if (was && was !== x && !calm()) glide(mark, [{transform: `translateX(${was - x}px)`}, {transform: 'none'}]);
}
let counting = 0;
function countUp(){   // the big numbers climb to their value; a redraw on the way picks up where it was, and the last frame is the text as drawn
  const run = ++counting, t0 = performance.now(), full = new Map(), put = new Map();   // the text as drawn, and what this wrote over it
  const step = () => {
    if (run !== counting) return;
    const k = Math.min(1, (performance.now() - t0) / COUNT_MS), e = 1 - (1 - k) ** 4;
    for (const b of document.querySelectorAll('#view :is(.ios-hero .hn > b,.ios-hero .hs b,.ios-tile > b,.acclist .a)')){
      if (put.get(b) !== b.textContent) full.set(b, b.textContent);
      const t = full.get(b), m = /^([−-]?€)([\d,]+)(\.\d\d)?$/.exec(t); if (!m) continue;
      b.textContent = k === 1 || S.hide ? t : m[1] + (+m[2].replace(/,/g, '') * e).toLocaleString('en-IE', {minimumFractionDigits: m[3] ? 2 : 0, maximumFractionDigits: m[3] ? 2 : 0});
      put.set(b, b.textContent);
    }
    if (S.hide) hideAmounts($('#view')); else if (k < 1) requestAnimationFrame(step);
  };
  step();
}
/* ---------- amounts out of sight: the eye on top; only how this phone shows them, never the data ---------- */
const HIDE_KEY = 'wbw.hide';
try { S.hide = localStorage.getItem(HIDE_KEY) === '1'; } catch { S.hide = false; }
function hideToggle(){ S.hide = !S.hide; try { localStorage.setItem(HIDE_KEY, S.hide ? '1' : ''); } catch { /* a private window: it lasts until the app closes */ } }
function hideAmounts(root){   // every euro amount written on the screen; what's typed in a box stays
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) if (n.data.includes('€') && !n.parentElement.closest('textarea,option,.ios-sheet')) n.data = n.data.replace(/€\s?\d[\d,]*(\.\d+)?/g, '€••••');
}
/* ---------- the finger: a sheet that is pulled down, and a line that opens ---------- */
let pull = null;
document.addEventListener('touchstart', e => { const sh = e.target.closest('.ios-sheet .sh'); pull = sh && (e.target.closest('.grab,.shh') || sh.scrollTop <= 0) && !e.target.closest('input,textarea,select') ? {sh, y: e.touches[0].clientY, dy: 0} : null; }, {passive: true});
document.addEventListener('touchmove', e => { if (!pull) return; if (pull.sh.scrollTop > 0) pull.y = e.touches[0].clientY; pull.dy = Math.max(0, e.touches[0].clientY - pull.y); pull.sh.style.transform = pull.dy ? `translateY(${pull.dy}px)` : ''; }, {passive: true});
for (const end of ['touchend', 'touchcancel']) document.addEventListener(end, () => {
  const p = pull; pull = null; if (!p || !p.dy) return;
  if (end === 'touchend' && p.dy > 110){ S.todayOpen = ''; S.err = ''; render(); return; }
  p.sh.style.transform = ''; if (!calm()) glide(p.sh, [{transform: `translateY(${p.dy}px)`}, {transform: 'none'}], 300);
}, {passive: true});
document.addEventListener('click', e => {   // a line opens and closes like a drawer
  const s = e.target.closest('#view summary'), d = s && s.parentElement; if (!d || e.defaultPrevented || calm() || 'later' in d.dataset) return;
  if (!d.open){ requestAnimationFrame(() => { if (d.isConnected && d.open) drawer(d, s.offsetHeight, d.offsetHeight); }); return; }
  e.preventDefault(); drawer(d, d.offsetHeight, s.offsetHeight).onfinish = () => { d.open = false; };
});
function drawer(d, a, z){ return d.animate([{height: `${a}px`, overflow: 'hidden'}, {height: `${z}px`, overflow: 'hidden'}], {duration: 280, easing: EASE}); }
