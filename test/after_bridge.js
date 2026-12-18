// Test kit only: files the page saves (backup, Rory's PDF) are recorded instead of downloaded, like the kit's mock.js.
(() => {
  const use = window.wbw.use;
  const downloads = {save: async x => { window.__saved.push({name: x.filename, size: x.data && x.data.size}); }};
  // the page never changes a document in place (a change is always a new object, so the kept sums see it): here every document it gets is frozen, and trying to is an error
  window.__freeze = x => { if (x && typeof x === 'object' && !Object.isFrozen(x)){ if (!(x instanceof Date || x instanceof Map || x instanceof Set)) Object.freeze(x); Object.values(x).forEach(window.__freeze); } return x; };
  const frozen = o => ({...o, onSnapshot: cb => o.onSnapshot(s => cb(s.docs ? {docs: s.docs.map(d => ({id: d.id, data: () => window.__freeze(d.data())}))} : {exists: s.exists, data: () => window.__freeze(s.data())}))});
  let mine = null;
  const db = async () => { const d = await use('db'); return mine ||= {...d, collection: c => frozen(d.collection(c)), doc: p => frozen(d.doc(p))}; };
  window.wbw.use = name => name === 'downloads' ? Promise.resolve(downloads) : name === 'db' ? db() : use(name);
})();
