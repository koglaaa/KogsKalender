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

module.exports = { reset, failNthWrite };
