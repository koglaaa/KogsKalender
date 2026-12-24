// Shared by the F3 page tests: made-up blocks and a few helpers.
const assert = require('assert'), app = require('./harness.js'), { task, iso } = require('./seed.js');

const at = (d, h, m = 0) => iso(d, h, m).slice(0, 16);
const ms = (d, h, m = 0) => Date.parse(iso(d, h, m));
const ev = (id, d1, h1, d2, h2, summary = id) => ({ id, summary,
  start: { dateTime: iso(d1, h1) }, end: { dateTime: iso(d2, h2) } });
const block = (title, d, h1, h2, id, extra = {}) => task(title, 'Uni', '2026-12-30',
  { effort: (h2 - h1) * 60, plan: { start: at(d, h1), end: at(d, h2), calId: 'u', eventId: id }, ...extra });
const key = (id, d, h) => `t:${id}|${at(d, h)}`;
const MIN = 60000;

const seed = () => ({ a: block('Task one', 22, 14, 16, 'ea'), b: task('Task two', 'Uni', '2026-12-30') });
const events = () => ({ u: [ev('ea', 22, 14, 22, 16)], t: [], p: [] });

/* open the app and give the test a few helpers */
const run = (fn, { docs: d = seed(), cal = events(), now = iso(22, 14) } = {}) => app(d, async ctx => {
  const { page, T, go, docs } = ctx;
  const h = {
    ...ctx,
    msg: () => page.locator('#tMsg').innerText(),
    async start(id, blockKey = '', min = 0) {
      await T(`tlStart('${id}','${blockKey}',true)`); await go(200);
      if (min) { await page.clock.fastForward(min * MIN); await go(200); }
    },
    async later() { await page.click('#tlChipS'); await go(1500); },
    async finish() { await page.click('#tlChipF'); await go(1500); },
    async undo() { await page.click('#tUndo'); await go(1500); },
    async change(what) {
      await page.click('#tLog'); await go(1000);
      await page.click(`#mvdlg [data-mv="${what}"]`); await go(1000);
    },
    entries: async () => Object.entries(await docs()).filter(([k]) => k.startsWith('_tl_')).map(([, v]) => v),
    extras: async day => ((await docs())['_dp_2026-12-' + day]?.extras || [])
      .map(x => ({ taskId: x.taskId, s: x.s, e: x.e })),
    writes: () => page.evaluate(() => window.__calls.filter(c => /create|update|delete/.test(c[0]))),
    /* everything stored, without the archive the app writes by itself */
    state: async () => Object.fromEntries(Object.entries(await docs()).filter(([k]) => !k.startsWith('_ar_'))),
    fail: src => page.evaluate(s => { window.__dbFail = new Function('op', 'id', 'return ' + s); }, src)
  };
  await fn(h);
}, { events: cal, now });

const extra = (taskId, s, e) => ({ taskId, s, e });

/* run all tests, or the one named on the command line */
const all = async tests => {
  const only = process.argv[2];
  for (const [name, fn] of Object.entries(tests))
    if (!only || only === name) await fn().catch(e => { e.message = name + ': ' + e.message; throw e; });
};
module.exports = { assert, app, task, iso, at, ms, ev, block, key, MIN, seed, events, run, extra, all };
