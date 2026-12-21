/* ==== Week: what to pay or move today, the transfers, the money check, the report ==== */
/* ---------- Week ---------- */
function vWeek(){
  const cur = weekStartOf(today()), ws = S.reportWeek ? pd(S.reportWeek) : cur, isCur = iso(ws) === iso(cur), fl = flow(), wsI = iso(ws), wk = S.weeks[wsI] || {};
  const head = `<section class="panel weekbar"><button type="button" class="ios-iconbtn back" data-act="wkPrev" aria-label="Previous week">${ico('chev')}</button><span><b>${weekLabel(ws)}</b>${isCur ? '' : '<button type="button" class="linkbtn" data-act="wkNow">Back to this week</button>'}</span><button type="button" class="ios-iconbtn" data-act="wkNext" aria-label="Next week"${isCur ? ' disabled' : ''}>${ico('chev')}</button></section>`;   // each step's state is on its own line below
  if (!fl.configured) return `<div class="stack">${head}<section class="panel">${emptyBox('Add both incomes and the weekly transfers in Settings first.', 'goSetup', 'Open Settings')}</section></div>`;
  const D = reportData(ws);
  const note = S.canWrite ? `<div class="fld"><label for="f_note_${wsI}">Note for Rory <small>Shown on page 1. Keep it short.</small></label><textarea id="f_note_${wsI}" data-f="note.${wsI}" placeholder="Anything Rory should know this week, in your own words.">${esc(S.f.note[wsI] ?? wk.note ?? '')}</textarea></div><div class="actions"><button class="btn" data-act="wkNote">Save note</button></div>` : (wk.note ? `<p class="prewrap">${esc(wk.note)}</p>` : '');
  const report = `<section class="panel"><header><h2><span class="stepn">3</span> Report for Rory</h2>${wk.sent ? `<span class="chip ok">✓ Sent ${dshort(pd(wk.sent))}</span>` : `<span class="chip idle">Not sent yet</span>${S.canWrite ? '<button class="btn small" data-act="wkSent">Mark as sent</button>' : ''}`}</header>
    ${note}
    <div class="actions"><button class="btn strong" data-act="pdf"${S.busy ? ' disabled' : ''}>${S.busy ? 'Making the PDF…' : 'Download PDF for Rory'}</button></div>
    <details><summary>See the report as Rory sees it</summary><div class="preview mt10">${reportFull(ws, D)}</div></details>
    <details><summary>All the detail, only for you</summary><div class="nest">${reportBackstage(ws, false, D, true)}</div></details></section>`;
  return `<div class="stack">${head}${isCur && S.canWrite ? payTodayPanel() : ''}${transfersPanel(ws)}${checkFormPanel(ws)}${report}</div>`;
}
