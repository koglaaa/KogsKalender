// Shared helpers for the failure-path page tests.

/* Put the database back to `docs` and let the app read it. */
const reset = async (page, go, docs) => {
  await page.evaluate(d => {
    window.__dbFail = () => false;
    window.__calFail = () => false;
    window.__docs.clear();
    for (const [id, v] of Object.entries(d)) window.__docs.set(id, structuredClone(v));
    window.__log.length = 0;
    window.__emit();
  }, docs);
  await go(100);
};

/* Make only the n-th database write from now on fail (1 = the next one). */
const failNthWrite = (page, n) => page.evaluate(k => {
  let i = 0;
  window.__dbFail = () => ++i === k;
}, n);


/* A card as "Add with AI" would have it, put into the dialog without asking the AI. */
const todo = (title, extra = {}) => {
  const { block, ...rest } = extra;
  return { kind: 'todo', title, cat: 'Uni', due: '2026-12-30', time: '', effort: 60, repeat: '', note: '', subs: [],
    ...(block ? { block: { start: block[0], end: block[1] } } : {}), ...rest };
};
const aiAdd = async (page, T, go, cards) => {
  await page.evaluate(c => { window.T(`pending=${JSON.stringify(c)};aiOpen('');renderPending()`); }, cards);
  await go(500);
};

/* A file system as the desktop app gives it, in memory. window.__files: path -> text; a path in
   window.__locked cannot be written (like a CSV that is open in Excel). The app uses it from now on. */
const fakeDisk = (page, files = {}) => page.evaluate(f => {
  const all = window.__files = new Map(Object.entries(f)), dirs = new Set();
  window.__locked = new Set();
  window.__disk = {
    fs: {
      exists: async p => all.has(p) || dirs.has(p),
      mkdir: async p => { dirs.add(p); },
      readFile: async p => all.get(p),
      writeFile: async (p, t) => {
        if (window.__locked.has(p)) throw new Error('mock: ' + p + ' is locked');
        all.set(p, t);
      } },
    shell: { trashItem: async p => { all.delete(p); } },
    os: { platform: async () => 'linux' } };
  window.T('tlDisk.dk=window.__disk');
}, files);
const files = page => page.evaluate(() => Object.fromEntries(window.__files));
module.exports = { reset, failNthWrite, todo, aiAdd, fakeDisk, files };
