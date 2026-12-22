// B14: "Mark done" for several tasks has one Undo - parts, repeating tasks and calendar blocks included.
const assert = require('assert'), app = require('./harness.js'), { task, event } = require('./seed.js');
const { failNthWrite } = require('./util.js');

const block = (eventId, h) => ({ plan: { start: `2026-12-23T${h}:00`, end: `2026-12-23T${h + 1}:00`,
  calId: 'u', eventId } });
const seed = {
  p: task('Parent', 'Uni', '2026-12-30', { subs: [{ t: 'One', d: false, child: 'c1' }] }),
  c1: task('Parent – One', 'Uni', '2026-12-30', { parent: 'p', ...block('e1', 10) }),
  r: task('Weekly', 'Uni', '2026-12-28', { repeat: 'weekly', ...block('e2', 12) }),
  s1: task('Shared one', 'Uni', '2026-12-30', block('e3', 14)),
  s2: task('Shared two', 'Uni', '2026-12-30', block('e3', 14))
};
const appEvent = (id, title, h) => ({ ...event(id, title, 23, h, h + 1), description: 'Scheduled from ToDo' });
const events = { u: [appEvent('e1', 'One', 10), appEvent('e2', 'Weekly', 12), appEvent('e3', 'Shared', 14)],
  t: [], p: [] };

const shape = docs => Object.fromEntries(Object.entries(docs).filter(([id]) => !id.startsWith('_')).map(([id, v]) =>
  [id, JSON.parse(JSON.stringify(v, (k, x) => x === null ? undefined : k === 'eventId' ? 'ev' : x))]));

(async () => {
  await app(seed, async ({ page, T, go, docs }) => {
    await T("setTab('aufgaben')"); await go();
    const uni = () => page.evaluate(() => window.__events.u.map(e => e.summary).sort());
    const pick = () => page.evaluate(() => window.T("dkPick.clear();['p','r','s1','s2'].forEach(i=>dkPick.add(i));renderDesk()"));
    const before = await docs();
    await pick(); await page.click('[data-dkb="done"]'); await go(3000);
    let d = await docs();
    assert.deepEqual(['p', 'c1', 'r', 's1', 's2'].map(i => d[i].done), [true, true, true, true, true]);
    assert.equal(Object.keys(shape(d)).length, 6, 'one next copy');
    assert.deepEqual(await uni(), []);
    assert.match(await page.locator('#tMsg').innerText(), /4 tasks done/);
    await page.click('#tUndo'); await go(3000);
    d = await docs();
    assert.deepEqual(shape(d), shape(before), 'everything is as before');
    assert.equal((await uni()).length, 3, 'blocks are back');
    const ids = await page.evaluate(() => window.__events.u.map(e => e.id));
    for (const id of ['c1', 'r', 's1', 's2']) assert.ok(ids.includes(d[id].plan.eventId), id + ' is linked');
    assert.equal(d.s1.plan.eventId, d.s2.plan.eventId);
    // doing it again works, with one next copy
    await go(1000); await pick(); await page.click('[data-dkb="done"]'); await go(3000);
    assert.equal(Object.keys(shape(await docs())).length, 6);
    // an Undo that cannot be saved says so
    await failNthWrite(page, 1);
    await page.click('#tUndo'); await go(3000);
    assert.match(await page.locator('#tMsg').innerText(), /could not|failed/i);
  }, { events });
})().catch(app.die);
