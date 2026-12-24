// F1: deleting a task that has parts - three outcomes, one Undo, failed writes, keyboard, archive hours.
const assert = require('assert'), app = require('./harness.js'), { task, entry, event, iso } = require('./seed.js');
const { reset, failNthWrite } = require('./util.js');

const block = (id, day, h) => ({ plan: { start: iso(day, h).slice(0, 16), end: iso(day, h + 1).slice(0, 16),
  calId: 'u', eventId: id } });
const appEvent = (id, title, day, h) => ({ ...event(id, title, day, h, h + 1), description: 'Scheduled from ToDo' });
const kid = (title, extra = {}) => task(title, '', '', { parent: 'p', ...extra });
const seed = {
  p: task('Task A', 'Uni', '2026-12-30', { time: '12:00', ...block('ev-p', 28, 14), subs: [
    { t: 'Part 1', d: false, child: 'c1' }, { t: 'Part 2', d: false, child: 'c2' },
    { t: 'Part 3', d: false, child: 'c3' }, { t: 'Part 4', d: true }] }),
  c1: kid('Task A – Part 1', { done: true, doneAt: Date.parse(iso(21, 12)) }),
  c2: kid('Task A – Part 2', { cat: 'Uni', due: '2026-12-29', ...block('ev-2', 28, 9) }),
  c3: kid('Task A – Part 3'),
  _tl_1: entry(21, 9, 0, 10, 30, 'c1', 'Task A – Part 1'),
  _tl_2: entry(22, 9, 0, 10, 0, 'p', 'Task A')
};
const events = { u: [appEvent('ev-p', 'Task A', 28, 14), appEvent('ev-2', 'Part 2', 28, 9)], t: [], p: [] };

/* tasks as they are, without nulls and without the ids of the Google events */
const clean = docs => Object.fromEntries(Object.entries(docs).filter(([id]) => !id.startsWith('_')).map(([id, v]) =>
  [id, JSON.parse(JSON.stringify(v, (k, x) => x === null ? undefined : k === 'eventId' ? 'ev' : x))]));

(async () => {
  await app(seed, async ({ page, T, go, docs }) => {
    const uni = () => page.evaluate(() => window.__events.u.map(e => e.summary).sort());
    const msg = () => page.locator('#tMsg').innerText();
    const button = () => page.locator('#delYes').innerText();
    const archive = async () => Object.fromEntries(Object.entries(await docs()).filter(([id]) => id.startsWith('_ar_'))
      .map(([id, v]) => [id, [v.net, v.sessions]]));
    const logged = async () => Object.entries(await docs()).filter(([id]) => id.startsWith('_tl_'));
    const start = async () => {
      await reset(page, go, seed);
      await page.evaluate(e => { window.__events.u = structuredClone(e); }, events.u);
      await T('tlArchSync()'); await go(1000);
    };
    const open = async () => { await T("openForm('p')"); await go(); await page.click('#fDel'); await go(); };
    const tick = async (...names) => {
      await page.check('#delForm input[value="keep"]');
      for (const n of names) await page.getByLabel(n).check();
    };
    const linked = async () => {
      const d = await docs(), ids = await page.evaluate(() => window.__events.u.map(e => e.id));
      return Object.values(clean(d)).length && Object.entries(d).filter(([id, x]) => !id.startsWith('_') && x.plan).map(([, x]) => x).every(x => ids.includes(x.plan.eventId));
    };
    const undo = async (before, hours) => {
      await page.click('#tUndo'); await go(2000);
      assert.deepEqual(clean(await docs()), clean(before), 'Undo restores the earlier state');
      assert.deepEqual(await uni(), ['Part 2', 'Task A']);
      assert.ok(await linked(), 'blocks are linked again');
      assert.deepEqual(await archive(), hours);
    };

    // 1: delete everything (preselected, list hidden)
    await start();
    let before = await docs(), hours = await archive(), entries = await logged();
    assert.ok(Object.keys(hours).length, 'there is an archive to compare');
    await open();
    assert.equal(await page.locator('#delH').innerText(), 'Delete "Task A" and its 4 parts?');
    assert.equal(await page.locator('#delKeep').isVisible(), false);
    assert.equal(await button(), 'Delete 1 task and 4 parts');
    await page.click('#delYes'); await go(2000);
    assert.deepEqual(Object.keys(clean(await docs())), []);
    assert.deepEqual(await uni(), []);
    assert.match(await msg(), /2 calendar blocks removed/);
    assert.deepEqual(await logged(), entries, 'logged time stays');
    await T('tlArchSync()'); await go(1000);
    assert.deepEqual(await archive(), hours, 'hours unchanged');
    await undo(before, hours);

    // 2: keep parts as separate tasks
    await start(); await open();
    await page.check('#delForm input[value="keep"]');
    assert.equal(await page.locator('#delList input:checked').count(), 0, 'nothing ticked at first');
    assert.match(await page.locator('#delList').innerText(), /Part 1 · done[\s\S]*Part 2 · Mon 28\.12\. 09:00/);
    await tick(/^Part 1/, /^Part 3/, /^Part 4/);
    assert.equal(await button(), 'Delete 1 task and 1 part');
    before = await docs(); hours = await archive();
    await page.click('#delYes'); await go(2000);
    let d = await docs();
    assert.deepEqual([d.p, d.c2], [undefined, undefined]);
    assert.ok(!d.c1.parent && !d.c3.parent);
    assert.deepEqual([d.c1.cat, d.c1.due, d.c1.done], ['Uni', '2026-12-30', true]);
    assert.deepEqual([d.c3.cat, d.c3.due, d.c3.time], ['Uni', '2026-12-30', '12:00']);
    const fresh = Object.values(clean(d)).filter(x => x.title === 'Task A – Part 4');
    assert.equal(fresh.length, 1, 'the plain subtask became a task');
    assert.deepEqual([fresh[0].done, fresh[0].cat, fresh[0].due], [true, 'Uni', '2026-12-30']);
    assert.deepEqual(await uni(), []);
    assert.deepEqual(await archive(), hours);
    await undo(before, hours);

    // 3: keep parts as one group
    await start(); await open(); await tick(/^Part 2/, /^Part 4/);
    await page.check('#delForm input[value="group"]');
    await page.fill('#delForm input[name="gname"]', 'Group B');
    assert.equal(await button(), 'Delete 2 parts');
    before = await docs(); hours = await archive();
    await page.click('#delYes'); await go(2000);
    d = await docs();
    assert.equal(d.p.title, 'Group B');
    assert.deepEqual(d.p.subs.map(s => s.t), ['Part 2', 'Part 4']);
    assert.ok(!d.p.plan && !d.p.planGone, 'own block released');
    assert.deepEqual([d.c1, d.c3], [undefined, undefined]);
    assert.equal(d.c2.parent, 'p');
    assert.deepEqual(await uni(), ['Part 2'], 'the kept part keeps its block');
    await undo(before, hours);

    // a failed write at any step: everything is put back and the app says so
    for (const choice of ['all', 'tasks', 'group']) {
      const run = async () => {
        await start(); await open();
        if (choice !== 'all') await tick(/^Part 2/, /^Part 4/);
        if (choice === 'group') await page.check('#delForm input[value="group"]');
      };
      await run(); await page.evaluate(() => { window.__log.length = 0; });
      await page.click('#delYes'); await go(2000);
      const writes = await page.evaluate(() => window.__log.filter(([, id]) => !id.startsWith('_')).length);
      assert.ok(writes >= 3, choice);
      for (let k = 1; k <= writes; k++) {
        await run();
        before = await docs();
        await failNthWrite(page, k);
        await page.click('#delYes'); await go(3000);
        assert.match(await msg(), /Deleting failed\. Nothing was changed\./, choice + ' write ' + k);
        assert.deepEqual(clean(await docs()), clean(before), choice + ' write ' + k);
        assert.deepEqual(await uni(), ['Part 2', 'Task A'], choice + ' write ' + k);
        assert.ok(await linked(), choice + ' write ' + k);
      }
    }

    // keyboard only: cancel with Escape, then keep one part and confirm with Enter
    await start(); await open();
    await page.keyboard.press('Escape'); await go();
    assert.equal(await page.locator('#delDlg').evaluate(x => x.open), false);
    await open();
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.locator('#delKeep').isVisible(), true);
    await page.keyboard.press('Tab'); await page.keyboard.press('Space');
    assert.equal(await page.locator('#delList input').first().isChecked(), true);
    for (let i = 0; i < 12 && await page.evaluate(() => document.activeElement.id) !== 'delYes'; i++)
      await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'delYes');
    await page.keyboard.press('Enter'); await go(2000);
    d = await docs();
    assert.equal(d.p, undefined);
    assert.equal(d.c1.title, 'Task A – Part 1');

    // a task without parts (plain checklist only) is deleted as before, without a dialog
    await reset(page, go, { q: task('Plain', 'Uni', '', { subs: [{ t: 'x', d: false }] }) });
    await T("openForm('q')"); await go(); await page.click('#fDel'); await go(1000);
    assert.equal(await page.locator('#delDlg').evaluate(x => x.open), false);
    assert.equal((await docs()).q, undefined);
  }, { events });
})().catch(app.die);
