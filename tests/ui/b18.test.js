// B18: repeated and duplicated tasks start clean - nothing from the old block or its parts.
const assert = require('assert'), app = require('./harness.js'), { task } = require('./seed.js');

const old = { lastPlan: { start: '2026-12-01T09:00', end: '2026-12-01T10:00', calId: 'u', eventId: 'x' },
  planGone: true, subs: [{ t: 'One', d: true, child: 'c' }, { t: 'Two', d: true }, { t: 'Dead', d: true, child: 'no' }],
  note: 'keep me', effort: 45, flexible: true };
const seed = {
  r: task('Repeats', 'Uni', '2026-12-28', { ...old, repeat: 'weekly' }),
  c: task('Repeats – One', 'Uni', '2026-12-28', { parent: 'r', done: true }),
  d: task('Original', 'Uni', '2026-12-28', { ...old, done: true, doneAt: 5, nextMade: true, parent: 'gone',
    plan: { start: '2026-12-29T09:00', end: '2026-12-29T10:00', calId: 'u', eventId: 'y' } })
};
const GONE = ['doneAt', 'plan', 'lastPlan', 'planGone', 'nextMade', 'parent'];

(async () => {
  await app(seed, async ({ T, go, docs }) => {
    const check = (copy, name) => {
      assert.deepEqual(GONE.filter(k => copy[k] != null), [], name);
      assert.equal(copy.done, false);
      assert.deepEqual(copy.subs, [{ t: 'One', d: false }, { t: 'Two', d: false }], name);
      assert.deepEqual([copy.note, copy.effort, copy.flexible], ['keep me', 45, true], name);
    };
    await T("toggle('r')"); await go(1500);
    check(Object.values(await docs()).find(x => x.title === 'Repeats' && !x.done), 'repeat');
    await T("openForm('d')"); await go();
    await T("$('fDup').click()"); await go(1000);
    check(Object.values(await docs()).find(x => x.title === 'Original (copy)'), 'duplicate');
  });
})().catch(app.die);
