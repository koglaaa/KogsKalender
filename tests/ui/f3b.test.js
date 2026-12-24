// F3: longer work, Finish, Move, the timer bar, Add with AI, old data and failed writes.
const { assert, task, ms, ev, block, key, MIN, seed, events, run, extra, all, app } = require('./f3kit.js');

const tests = {};

/* the running block grows; later task blocks it covers move back once, fixed events never */
tests.longer = () => run(async h => {
  const { page, T, go, docs } = h;
  await h.start('a', key('a', 22, 14), 100);
  await page.click('#tabs [data-tab="time"]'); await go(31000);
  const w = sel => page.$eval(`#time [data-tlsel="${sel}"]`, e => parseFloat(e.style.width));
  assert.ok(await w(key('a', 22, 14)) > 100 / 1440 * 100, 'wider than its 60 minutes');
  await page.evaluate(() => { window.__log.length = 0; });
  await h.later();
  assert.match(await h.msg(), /1 later block moved back/);
  const moves = (await docs())['_dp_2026-12-22'].moves;
  assert.deepEqual(moves[key('b', 22, 15)], { s: ms(22, 17), e: ms(22, 18) }, 'after the fixed event');
  const writes = await page.evaluate(k => window.__log.filter(l => l[1].startsWith('_dp_')
    && l[2]?.moves?.[k]).length, key('b', 22, 15));
  assert.equal(writes, 1, 'written once');
  assert.ok(!moves[key('a', 22, 14)], 'the block that ran long keeps its planned time');
  assert.deepEqual(await h.writes(), []);
  await h.undo();
  assert.ok(!(await docs())['_dp_2026-12-22'], 'one Undo puts the moved block back');
}, { docs: { a: block('Task one', 22, 14, 15, 'ea', { effort: 180 }), b: block('Task two', 22, 15, 16, 'eb') },
  cal: { u: [ev('ea', 22, 14, 22, 15), ev('eb', 22, 15, 22, 16)], t: [], p: [ev('fix', 22, 16, 22, 17)] } });

tests.finish = () => run(async h => {
  const { page, docs } = h;
  await h.start('a', '', 30);
  const before = await h.state();
  await h.finish();
  assert.match(await h.msg(),
    /^✓ Task one done · logged 0:30 · removed later blocks: tomorrow 10:00, Thu 24\.12\. 09:00$/);
  const d = await docs();
  assert.equal(d.a.done, true);
  assert.ok(!d.a.plan, 'the future calendar block is released');
  assert.deepEqual(await h.extras(23), []);
  assert.equal((await h.writes()).filter(c => c[0] === 'delete_event').length, 1);
  assert.equal(await page.locator('#tLog').isVisible(), false, 'nothing to change');
  await h.undo();
  const after = await h.state();
  assert.equal(after.a.done, false);
  assert.equal(after.a.plan.start, before.a.plan.start, 'its block is back');
  assert.deepEqual(after['_dp_2026-12-23'], before['_dp_2026-12-23']);
  assert.deepEqual(after._timer, before._timer);
  assert.equal((await h.entries()).length, 0);
}, { docs: { a: block('Task one', 24, 9, 10, 'ea'), '_dp_2026-12-23': { moves: {}, extras: [
  { key: 'x:a|1', taskId: 'a', title: 'Task one', cat: 'Uni', s: ms(23, 10), e: ms(23, 11) }] } },
cal: { u: [{ ...ev('ea', 24, 9, 24, 10), description: 'Scheduled from ToDo' }], t: [], p: [] } });

tests.notPlanned = () => run(async h => {
  await h.start('a', key('a', 22, 14), 70); await h.later();
  assert.equal(await h.msg(), 'Logged 1:10 · Rest not planned');
  assert.equal(await h.page.locator('#tLog').isVisible(), false);
  assert.deepEqual(await h.extras(22), []);
}, { docs: { a: block('Task one', 22, 14, 15, 'ea') }, cal: { u: [ev('ea', 22, 14, 22, 15)], t: [], p: [] } });

/* "Move" on a past block without logged time; "Change" on the new block's card later */
tests.move = () => run(async h => {
  const { page, T, go, docs } = h;
  await page.click('#tabs [data-tab="time"]'); await go(1500);
  await page.click(`#time [data-tlsel="${key('a', 22, 9)}"]`); await go(200);
  assert.equal(await page.locator('#time [data-tlgo="mvrest"]').innerText(), 'Move …');
  await page.click('#time [data-tlgo="mvrest"]'); await go(1000);
  await page.click('#mvdlg [data-mv="tom"]'); await go(1500);
  assert.equal(await h.msg(), 'Rest 1:00 tomorrow 08:00');
  assert.equal(await page.locator(`#time [data-tlsel="${key('a', 22, 9)}"]`).count(), 0, 'left its old place');
  assert.deepEqual(await h.extras(23), [extra('a', ms(23, 8), ms(23, 9))]);
  await h.undo();
  assert.ok(!(await docs())['_dp_2026-12-22'] && !(await docs())['_dp_2026-12-23']);
  await page.click('#time [data-tlgo="mvrest"]'); await go(1000);
  await page.click('#mvdlg [data-mv="tom"]'); await go(1500);
  await page.click('#time [data-tlday="1"]'); await go(1500);
  await page.click('#time .tlB[data-tlsel^="x:a|"]'); await go(200);
  assert.equal(await page.locator('#time [data-tlgo="mvrest"]').innerText(), 'Change …');
  await page.click('#time [data-tlgo="mvrest"]'); await go(1000);
  await page.click('#mvdlg [data-mv="later"]'); await go(1500);
  assert.deepEqual(await h.extras(23), []);
  assert.equal((await docs()).a.rest.min, 60);
  assert.deepEqual(await h.writes(), []);
}, { docs: { a: block('Task one', 22, 9, 10, 'ea') }, cal: { u: [ev('ea', 22, 9, 22, 10)], t: [], p: [] } });

tests.buttons = () => run(async h => {
  const { page, T, go } = h;
  const width = () => page.$eval('#tlChip', e => Math.round(e.getBoundingClientRect().width));
  const shown = () => page.$$eval('#tlChip button.tcB', l => l.filter(b => !b.hidden).map(b => b.textContent));
  await h.start('a', key('a', 22, 14), 2);
  const w = await width();
  await page.click('#tlChipP'); await go(300);
  assert.equal(await width(), w, 'paused');
  assert.deepEqual(await shown(), ['▶ Resume', '→ Continue later', '✓ Finish']);
  for (const [sel, label] of [['#tlChipS', /^Continue later: /], ['#tlChipF', /^Finish: /]])
    assert.match(await page.getAttribute(sel, 'aria-label'), label);
  await page.focus('#tlChipS'); await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'tlChipF');
  // the bin is the last button; a short press only explains it, a full hold discards, with Undo
  assert.equal(await page.$$eval('#tlChip > button', l => l.at(-1).id), 'tlChipD');
  const running = async () => !!(await h.docs())._timer;
  await page.hover('#tlChipD');
  await page.mouse.down(); await go(400); await page.mouse.up(); await go(1500);
  assert.match(await h.msg(), /^Hold the bin/);
  assert.equal(await running(), true, 'short press');
  await page.mouse.down(); await go(400); await page.hover('#tlChipE'); await go(1500); await page.mouse.up();
  assert.equal(await running(), true, 'pointer moved away');
  await page.hover('#tlChipD');
  await page.mouse.down(); await go(1200);
  assert.equal(await running(), false, 'held');
  await page.mouse.up();
  await h.undo();
  assert.equal(await running(), true, 'Undo');
  await page.focus('#tlChipD');
  await page.keyboard.down(' '); await go(1200); await page.keyboard.up(' '); await go(300);
  assert.equal(await running(), false, 'held with the keyboard');
  await T("tlStart('','',true)"); await page.clock.fastForward(2 * MIN); await go(200);
  assert.deepEqual(await shown(), ['❚❚ Pause', '■ Stop']);
  assert.equal(await width(), w, 'without a task');
  await page.click('#tlChipS'); await go(500);
  assert.match(await h.msg(), /^Stopped · logged /);
  await h.undo();
  assert.equal(await T('!!tlTimer && !tlTimer.taskId'), true, 'Undo restores the timer');
  await T('tlStop(true)'); await go(500);
  await T("tlStart('', 'e:ex', true)"); await page.clock.fastForward(2 * MIN); await go(200);
  assert.deepEqual(await shown(), ['❚❚ Pause', '■ Stop'], 'calendar event');
  assert.equal(await width(), w);
}, { cal: { u: [ev('ea', 22, 14, 22, 16), ev('ex', 22, 18, 22, 19)], t: [], p: [] } });

/* the pencil: another task, an event or none while the timer runs; the time stays */
tests.pencil = () => run(async h => {
  const { page, T, go, docs } = h;
  const width = () => page.$eval('#tlChip', e => Math.round(e.getBoundingClientRect().width));
  const timer = async () => (await docs())._timer;
  await h.start('a', key('a', 22, 14), 10);
  const before = await timer(), w = await width();
  const pick = async v => {
    await page.click('#tlChipR'); await go(200);
    assert.equal(await width(), w, 'the bar keeps its size');
    await page.selectOption('#tlChipA', v); await go(400);
  };
  await page.click('#tlChipR'); await go(1500);
  assert.equal(await page.$eval('#tlChipA', e => e.value), 'a', 'the current task is selected');
  await T("document.activeElement.blur()"); await go(200);
  assert.deepEqual(await timer(), before, 'leaving the list changes nothing');
  assert.equal(await page.locator('#tlChipT').innerText(), 'Task one');
  await pick('b');
  let t = await timer();
  assert.deepEqual([t.taskId, t.title, t.blockKey, t.startMs, t.entryId], ['b', 'Task two', '', before.startMs, before.entryId]);
  assert.equal(await page.locator('#tlChipT').innerText(), 'Task two');
  await pick('e:ex');
  t = await timer();
  assert.deepEqual([t.taskId, t.eventKey, t.blockKey], ['', 'e:ex', 'e:ex']);
  await pick('a');
  t = await timer();
  assert.deepEqual([t.taskId, t.eventKey, t.blockKey, t.cat], ['a', '', key('a', 22, 14), '']);
  await page.click('#tlChipR'); await h.fail("id==='_timer'");
  await page.selectOption('#tlChipA', 'b'); await go(400);
  assert.match(await h.msg(), /^Could not change/);
  assert.equal(await page.locator('#tlChipT').innerText(), 'Task one');
  await h.fail('false');
  await pick('');
  assert.deepEqual([(await timer()).taskId, (await timer()).title], ['', '']);
  assert.equal(await page.locator('#tlChipR').isVisible(), false, 'without a task the list itself is shown');
  await page.selectOption('#tlChipA', 'b'); await go(400);
  await page.click('#tlChipS'); await go(1500);
  const [e] = await h.entries();
  assert.deepEqual([e.taskId, e.startMs, !!e.eventKey], ['b', before.startMs, false]);
}, { cal: { u: [ev('ea', 22, 14, 22, 16), ev('ex', 22, 18, 22, 19)], t: [], p: [] } });

/* "Add with AI": stop = Continue later, finish = Finish */
tests.ai = () => run(async h => {
  const { page, T, go, docs } = h;
  const say = async action => {
    await page.evaluate(a => window.T(`pending=[{kind:'timer',action:'${a}',ref:'',title:'',since:''}];
      aiOpen('');renderPending()`), action);
    await go(500);
    const label = await page.locator('#aiOut .aiT .t').innerText();
    /* keep the card itself: a late close of the dialog may empty the list, which made this test fail on a busy machine */
    await T('window.__card=pending[0];aiSaveTime(window.__card)'); await go(2000);
    return [label, await T('window.__card.okMsg||window.__card.err')];
  };
  await h.start('a', key('a', 22, 14), 48);
  const [label, msg] = await say('stop');
  assert.equal(label, 'Continue later · task stays open');
  assert.match(msg, /Logged 0:48 · rest 1:12 today 15:00/);
  assert.equal((await docs()).a.done, false);
  /* the browser sends the close event, which clears the cards, in its own time: wait for it */
  await page.evaluate(() => new Promise(done => {
    document.getElementById('aidlg').addEventListener('close', done, { once: true });
    window.T("$('aidlg').close()");
  }));
  assert.equal(await T('pending.length'), 0);
  await h.start('a', '', 5);
  assert.match((await say('finish'))[1], /Task one done/);
  assert.equal((await docs()).a.done, true);
});

/* a timer and a planner day saved by the old version */
tests.oldData = () => run(async h => {
  const { docs } = h;
  await h.later();
  const d = await docs();
  assert.equal((await h.entries()).length, 1);
  assert.match(await h.msg(), /Logged 1:00 · rest 1:00 today/);
  assert.equal(d['_dp_2026-12-22'].extras.length, 2, 'the old extra stays');
}, { docs: { a: block('Task one', 22, 13, 15, 'ea'),
  _timer: { taskId: 'a', blockKey: '', title: 'Task one', activity: 'Preparation', startMs: ms(22, 13),
    pauses: [], pausedAt: null },
  '_dp_2026-12-22': { extras: [{ key: 'x:z|1', taskId: 'z', title: 'Old', cat: 'Uni', s: ms(22, 18),
    e: ms(22, 19) }] } }, cal: { u: [ev('ea', 22, 13, 22, 15)], t: [], p: [] } });

/* every write fails once or for good: nothing is lost, and the message says what happened */
tests.failures = () => run(async h => {
  const { page, T, go, docs } = h;
  const start = async () => {
    await h.fail('false'); await T('tlTimer && tlStop(true)'); await go(300);
    await page.evaluate(d => {
      window.__docs.clear();
      for (const [id, v] of Object.entries(d)) window.__docs.set(id, v);
      window.__emit();
    }, seed());
    await go(300);
    await h.start('a', key('a', 22, 14), 48);
  };
  // the entry cannot be written: the timer keeps running
  await start(); await h.fail("id.startsWith('_tl_')"); await h.later();
  assert.match(await h.msg(), /Could not stop the timer/);
  assert.ok((await docs())._timer && !(await docs())['_dp_2026-12-22']);
  // the timer cannot be removed: it keeps running; stopping again logs once
  await h.fail("op === 'delete' && id === '_timer'"); await h.later();
  assert.ok((await docs())._timer);
  await h.fail('false'); await h.later();
  assert.equal((await h.entries()).length, 1);
  // the planner cannot be written: logged, nothing moved, and Change can try again
  await start(); await h.fail("id.startsWith('_dp_')"); await h.later();
  assert.match(await h.msg(), /^Logged 0:48 · the planner could not be saved, nothing was moved$/);
  assert.ok(!(await docs())['_dp_2026-12-22']);
  assert.equal((await h.entries()).length, 1);
  await page.click('#tLog'); await go(1000);
  await page.click('#mvdlg [data-mv="tom"]'); await go(1000);
  assert.match(await page.locator('#mvErr').innerText(), /Saving failed, nothing was moved/);
  await h.fail('false');
  await page.click('#mvdlg [data-mv="tom"]'); await go(1000);
  assert.equal((await h.extras(23)).length, 1);
  // Undo fails: it says so and can be pressed again
  await h.fail("id === '_timer'"); await h.undo();
  assert.match(await h.msg(), /Undo could not be finished/);
  assert.equal((await h.entries()).length, 1, 'time not lost');
  await h.fail('false'); await h.undo();
  const s = await h.state();
  assert.ok(s._timer && !s['_dp_2026-12-23'] && !s['_dp_2026-12-22']);
  assert.equal((await h.entries()).length, 0);
  // the task cannot be marked done
  await start(); await h.fail("id === 'a'"); await h.finish();
  assert.match(await h.msg(), /time logged, but not marked done/);
  assert.equal((await h.entries()).length, 1);
  assert.equal((await docs()).a.done, false);
  // the calendar cannot be read: nothing is placed by guessing
  await start(); await page.evaluate(() => { window.__calFail = t => t === 'list_events'; });
  await h.later();
  assert.match(await h.msg(), /rest 1:12 not planned: the calendar could not be read/);
  assert.deepEqual(await h.extras(22), []);
  assert.equal(await page.locator('#tLog').innerText(), 'Change');
});

/* a block that has not begun leaves its place; an old, missed block worked later pushes nothing */
tests.earlyAndLate = () => run(async h => {
  const { docs } = h;
  await h.start('a', key('a', 23, 9), 30); await h.later();
  assert.deepEqual((await docs())['_dp_2026-12-23'].moves[key('a', 23, 9)].gone, true);
  assert.match(await h.msg(), /rest 0:30 today 14:45$/);
  await h.undo();
  assert.ok(!(await docs())['_dp_2026-12-23']);
  await h.start('b', key('b', 22, 9), 30); await h.later();
  assert.doesNotMatch(await h.msg(), /moved back|stays/);
  assert.ok(!(await docs())['_dp_2026-12-22'].moves[key('c', 22, 10)]);
}, { docs: { a: block('Task one', 23, 9, 10, 'ea'), b: block('Task two', 22, 9, 10, 'eb'),
  c: block('Task three', 22, 10, 11, 'ec') }, cal: { u: [ev('ea', 23, 9, 23, 10)], t: [], p: [] } });

/* when the task cannot be marked done, its planner blocks stay */
tests.notDone = () => run(async h => {
  await h.start('a', '', 10); await h.fail("id === 'a'"); await h.finish();
  assert.match(await h.msg(), /not marked done/);
  assert.equal((await h.extras(23)).length, 1);
}, { docs: { a: task('Task one', 'Uni', ''), '_dp_2026-12-23': { moves: {}, extras: [
  { key: 'x:a|1', taskId: 'a', title: 'Task one', cat: 'Uni', s: ms(23, 10), e: ms(23, 11) }] } } });

all(tests).catch(app.die);
