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
module.exports = { reset, failNthWrite, todo, aiAdd };
