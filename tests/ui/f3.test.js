// F3: Pause, Continue later, Finish; where the rest goes, and Change. One Undo for all of it.
const { assert, task, iso, at, ms, ev, block, key, MIN, run, extra, all, app } = require('./f3kit.js');

const tests = {};

tests.basic = () => run(async h => {
  const { page, T, go, docs } = h;
  await h.start('a', key('a', 22, 14), 48);
  const before = await h.state();
  assert.deepEqual(await page.$$eval('#tlChip button.tcB', l => l.filter(b => !b.hidden).map(b => b.textContent)),
    ['❚❚ Pause', '→ Continue later', '✓ Finish', '▾']);
  await h.later();
  assert.match(await h.msg(), /^Logged 0:48 · rest 1:12 today 15:00$/);
  assert.equal(await page.locator('#tLog').innerText(), 'Change');
  const d = await docs();
  assert.equal(d.a.done, false, 'Continue later never marks a task done');
  assert.ok(!d._timer);
  assert.equal((await h.entries()).length, 1);
  const cut = d['_dp_2026-12-22'].moves[key('a', 22, 14)];
  assert.deepEqual([cut.s, Math.round(cut.e / MIN)], [ms(22, 14), ms(22, 14, 48) / MIN], 'ends when work ended');
  assert.deepEqual(await h.extras(22), [extra('a', ms(22, 15), ms(22, 16, 12))]);
  assert.equal(await T("tlProgText(tlProgOf(items.get('a')))"), '40% · session 1/2');
  assert.deepEqual(await h.writes(), [], 'nothing written to Google');
  await h.undo();
  const after = await h.state();
  assert.deepEqual(after._timer, before._timer, 'timer restored');
  assert.equal((await h.entries()).length, 0, 'entry removed');
  assert.ok(!after['_dp_2026-12-22'], 'blocks put back');
  assert.equal(await h.msg(), 'Undone');
  await go(100);
  assert.equal(await T('!!tlTimer'), true);
});

tests.change = () => run(async h => {
  const { page, T, go, docs } = h;
  await h.start('a', key('a', 22, 14), 48); await h.later();
  await page.click('#tLog'); await go(1000);
  assert.match(await page.locator('#mvTomTxt').innerText(), /^08:00–09:12$/);
  await page.click('#mvdlg [data-mv="cancel"]'); await go(300);
  assert.match(await h.msg(), /rest 1:12 today/, 'the message is back after Cancel');
  await h.change('tom');
  assert.equal(await h.msg(), 'Rest 1:12 tomorrow 08:00');
  assert.deepEqual(await h.extras(22), []);
  assert.deepEqual(await h.extras(23), [extra('a', ms(23, 8), ms(23, 9, 12))]);
  await h.change('later');
  assert.equal(await h.msg(), 'Rest 1:12 left to plan');
  assert.deepEqual(await h.extras(23), []);
  assert.equal((await docs()).a.rest.min, 72);
  assert.equal(await T("workOf(items.get('a')).un"), 72, 'shows under To plan');
  await h.change('pick');
  assert.equal(await page.locator('#pdlg').isVisible(), true);
  assert.equal(await page.locator('#pTitle').innerText(), 'Move the rest of “Task one”');
  await page.fill('#plDate', '24.12.'); await page.fill('#plStart', '10:00'); await page.press('#plStart', 'Tab');
  await go(1000);
  await page.click('#pOk'); await go(1500);
  assert.equal(await h.msg(), 'Rest 1:12 Thu 24.12. 10:00');
  assert.deepEqual(await h.extras(24), [extra('a', ms(24, 10), ms(24, 11, 12))]);
  assert.ok(!(await docs()).a.rest, 'no longer to plan');
  assert.deepEqual(await h.writes(), [], 'nothing written to Google');
  await h.undo();
  const s = await h.state();
  assert.equal(s._timer.taskId, 'a', 'one Undo also after several changes');
  assert.ok(!s['_dp_2026-12-22'] && !s['_dp_2026-12-23'] && !s['_dp_2026-12-24'], 'every block put back');
  assert.ok(!s.a.rest);
  assert.equal((await h.entries()).length, 0);
});

/* "after the deadline" is said for the automatic place and before "tomorrow" is chosen */
tests.deadline = () => run(async h => {
  const { page, go } = h;
  await h.start('a', key('a', 22, 14), 48); await h.later();
  assert.match(await h.msg(), /today 15:00 · after the deadline$/);
  await page.click('#tLog'); await go(1000);
  assert.match(await page.locator('#mvTomTxt').innerText(), /after the deadline/);
  await page.click('#mvdlg [data-mv="pick"]'); await go(1500);
  assert.match(await page.locator('#plTimes .tfMsg').innerText(), /after the deadline/i);
  await page.click('#pCancel'); await go(300);
  assert.match(await h.msg(), /rest 1:12 today/, 'the message with Undo is back');
}, { docs: { a: block('Task one', 22, 14, 16, 'ea', { due: '2026-12-22', time: '15:00' }) } });

tests.otherTimer = () => run(async h => {
  const { page, T, go, docs } = h;
  await h.start('a', key('a', 22, 14), 48); await h.later();
  await page.evaluate(() => { window.__undo = window.T('undoFn'); });
  await h.start('b');
  await page.evaluate(() => window.__undo()); await go(500);
  assert.match(await h.msg(), /Another timer is running, so nothing was undone/);
  assert.equal((await docs())._timer.taskId, 'b');
  assert.equal((await h.entries()).length, 1);
  assert.equal((await h.extras(22)).length, 1);
});

/* today is full until 22:00: the next working day, named */
tests.fullDay = () => run(async h => {
  await h.start('a', key('a', 22, 14), 48); await h.later();
  assert.match(await h.msg(), /rest 1:12 tomorrow 08:00$/);
  assert.deepEqual(await h.extras(22), []);
}, { cal: { u: [ev('ea', 22, 14, 22, 16)], t: [], p: [ev('x', 22, 15, 22, 22)] } });

/* Friday evening with the weekend off: Monday. A day off in a multi-day appointment is skipped too */
tests.weekend = () => run(async h => {
  await h.start('a', key('a', 25, 19), 30); await h.later();
  assert.match(await h.msg(), /rest 1:30 Mon 28\.12\. 08:00$/);
  assert.deepEqual(await h.extras(28), [extra('a', ms(28, 8), ms(28, 9, 30))]);
}, { now: iso(25, 21, 10), docs: { a: block('Task one', 25, 19, 21, 'ea') },
  cal: { u: [ev('ea', 25, 19, 25, 21)], t: [], p: [] } });

tests.multiDay = () => run(async h => {
  await h.start('a', key('a', 22, 14), 48); await h.later();
  assert.match(await h.msg(), /rest 1:12 Thu 24\.12\. 08:00$/);
}, { cal: { u: [ev('ea', 22, 14, 22, 16)], t: [], p: [{ id: 'trip', summary: 'Trip',
  start: { date: '2026-12-22' }, end: { date: '2026-12-24' } }] } });

/* a block that was moved in the planner is busy at its new place, and free at its calendar time */
tests.plannerBusy = () => run(async h => {
  await h.start('a', key('a', 22, 14), 48); await h.later();
  assert.match(await h.msg(), /rest 1:12 today 17:15$/);
}, { docs: { a: block('Task one', 22, 14, 16, 'ea'), b: block('Task two', 22, 19, 20, 'eb'),
  '_dp_2026-12-22': { moves: { [key('b', 22, 19)]: { s: ms(22, 15), e: ms(22, 17) } }, extras: [] } },
cal: { u: [ev('ea', 22, 14, 22, 16), ev('eb', 22, 19, 22, 20)], t: [], p: [] } });

tests.afterMidnight = () => run(async h => {
  const { docs } = h;
  await h.start('a', key('a', 22, 22), 90); await h.later();
  const d = await docs();
  assert.match(await h.msg(), /^Logged 1:30 · rest 0:30 today 08:00$/);
  assert.deepEqual(await h.extras(23), [extra('a', ms(23, 8), ms(23, 8, 30))]);
  assert.ok(!d['_dp_2026-12-22'], 'the block ran its whole time and longer: it stays');
  assert.equal((await h.entries())[0].blockKey, key('a', 22, 22));
}, { now: iso(22, 23), docs: { a: block('Task one', 22, 22, 23, 'ea', { effort: 120 }) },
  cal: { u: [ev('ea', 22, 22, 22, 23)], t: [], p: [] } });

all(tests).catch(app.die);
