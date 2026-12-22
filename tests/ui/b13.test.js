// B13: changing a category must not silently leave a second event or the block in the wrong calendar.
const assert = require('assert'), app = require('./harness.js'), { task, event } = require('./seed.js');

const planned = (title, h, id) => task(title, 'Uni', '2026-12-30',
  { plan: { start: `2026-12-23T${h}:00`, end: `2026-12-23T${h + 1}:00`, calId: 'u', eventId: id } });
const block = (id, title, h) => ({ ...event(id, title, 23, h, h + 1), description: 'Scheduled from ToDo' });
const events = { u: [block('e1', 'One', 10), block('e2', 'Two', 12)], t: [], p: [] };
const seed = { a: planned('One', 10, 'e1'), b: planned('Two', 12, 'e2') };
const where = page => page.evaluate(() => Object.fromEntries(Object.entries(window.__events)
  .map(([cal, list]) => [cal, list.map(e => e.summary)])));
const bulk = async (page, T, go, ids) => {
  await T("setTab('aufgaben')"); await go();
  await page.evaluate(k => { window.T(k.map(i => `dkPick.add('${i}')`).join(';') + ';renderDesk()'); }, ids);
  await page.selectOption('#dkBCat', 'Privat');
  await page.click('[data-dkb="cat"]'); await go(2000);
};

(async () => {
  // the old event cannot be deleted: one retry, then the user is told
  await app(seed, async ({ page, T, go, docs }) => {
    await page.evaluate(() => {
      window.__tries = 0;
      window.__calFail = t => t === 'delete_event' && ++window.__tries > 0;
    });
    await bulk(page, T, go, ['a']);
    assert.equal(await page.evaluate(() => window.__tries), 2, 'deleted once more');
    assert.match(await page.locator('#tMsg').innerText(), /old event is still in Google Calendar/);
    assert.equal((await docs()).a.cat, 'Privat');
  }, { events });

  // a delete that fails once works on the retry, without a message
  await app(seed, async ({ page, T, go }) => {
    await page.evaluate(() => { let n = 0; window.__calFail = t => t === 'delete_event' && ++n === 1; });
    await bulk(page, T, go, ['a']);
    assert.doesNotMatch(await page.locator('#tMsg').innerText(), /old event/);
    assert.deepEqual((await where(page)).u, ['Two']);
  }, { events });

  // the block cannot be moved: the category stays and the task counts as failed
  await app(seed, async ({ page, T, go, docs }) => {
    await page.evaluate(() => { window.__calFail = (t, a) => t === 'create_event' && a.summary === 'One'; });
    await bulk(page, T, go, ['a', 'b']);
    const d = await docs();
    assert.deepEqual([d.a.cat, d.a.plan.calId, d.b.cat, d.b.plan.calId], ['Uni', 'u', 'Privat', 'p']);
    assert.match(await page.locator('#tMsg').innerText(), /1 updated · 1 failed/);
    assert.deepEqual(await where(page), { u: ['One'], t: [], p: ['Two'] });
  }, { events });
})().catch(app.die);
