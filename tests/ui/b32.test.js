// B32: a failed "Add with AI" card stays editable and can be tried again; finished steps are not repeated.
const assert = require('assert'), app = require('./harness.js');
const { reset, failNthWrite, todo, aiAdd } = require('./util.js');

const events = page => page.evaluate(() => Object.values(window.__events).flat()
  .map(e => e.summary + ' ' + (e.start.dateTime || e.start.date).slice(11, 16)).sort());
const titles = d => Object.values(d).filter(x => x.title).map(x => x.title).sort();
const linked = d => Object.values(d).filter(x => x.plan).map(x => x.title).sort();
const block = ['2026-12-28T09:00', '2026-12-28T10:00'];
const parts = () => todo('Big one', { effort: 120, partBlocks: true, subs: [
  { t: 'First', min: 60, start: '2026-12-28T09:00' }, { t: 'Second', min: 60, start: '2026-12-28T10:00' }] });

(async () => {
  await app({}, async ({ page, T, go, docs }) => {
    const clean = async () => {
      await page.evaluate(() => { window.__events.u = []; window.T("pending=[];$('aiOut').innerHTML=''"); });
      await reset(page, go, {});
    };
    const add = async () => { await page.click('#aiSave'); await go(2000); };
    const card = page.locator('#aiOut .pv').first();
    const heal = () => page.evaluate(() => { window.__dbFail = () => false; window.__calFail = () => false; });

    // Google fails: the card keeps its fields, shows why, offers "Try again"; an edit is used
    await clean();
    await aiAdd(page, T, go, [todo('Call', { block })]);
    await page.evaluate(() => { window.__calFail = t => t === 'create_event'; });
    await add();
    assert.match(await card.innerText(), /Task saved\. The calendar block failed/);
    assert.equal(await page.inputValue('#aiOut [data-e="title"]'), 'Call');
    assert.equal(await page.locator('#aiSave').innerText(), 'Try again');
    await page.fill('#aiOut [data-e="title"]', 'Call back');
    await page.locator('#aiOut [data-e="title"]').blur(); await go();
    await heal(); await add();
    assert.match(await card.innerText(), /Added/);
    assert.deepEqual(titles(await docs()), ['Call back']);
    assert.deepEqual(await events(page), ['Call back 09:00']);

    // one card with a block: each write fails in turn, then "Try again"
    for (const k of [1, 2]) {
      await clean();
      await aiAdd(page, T, go, [todo('Call', { block })]);
      await failNthWrite(page, k); await add();
      assert.equal(await page.locator('#aiSave').innerText(), 'Try again', 'write ' + k);
      await heal(); await add();
      assert.deepEqual(titles(await docs()), ['Call'], 'write ' + k);
      assert.deepEqual(linked(await docs()), ['Call'], 'write ' + k);
      assert.deepEqual(await events(page), ['Call 09:00'], 'write ' + k);
    }

    // parts: how many writes does a clean run make, then fail each one
    await clean();
    await aiAdd(page, T, go, [parts()]); await add();
    const writes = await page.evaluate(() => window.__log.length);
    assert.deepEqual(linked(await docs()), ['Big one – First', 'Big one – Second']);
    for (let k = 1; k <= writes; k++) {
      await clean();
      await aiAdd(page, T, go, [parts()]);
      await failNthWrite(page, k); await add();
      assert.equal(await page.locator('#aiSave').innerText(), 'Try again', 'part write ' + k);
      await heal(); await add();
      const d = await docs();
      assert.deepEqual(titles(d), ['Big one', 'Big one – First', 'Big one – Second'], 'part write ' + k);
      assert.deepEqual(linked(d), ['Big one – First', 'Big one – Second'], 'part write ' + k);
      assert.deepEqual(await events(page), ['Big one – First 09:00', 'Big one – Second 10:00'], 'write ' + k);
      const main = Object.values(d).find(x => x.title === 'Big one');
      assert.ok(main.subs.every(s => s.child && d[s.child]), 'part write ' + k + ': parts linked to the task');
    }
    // one part's block fails in Google
    await clean();
    await aiAdd(page, T, go, [parts()]);
    await page.evaluate(() => { window.__calFail = (t, a) => t === 'create_event' && /Second/.test(a.summary); });
    await add();
    assert.match(await card.innerText(), /1 of 2 parts could not be booked/);
    await heal(); await add();
    assert.deepEqual(await events(page), ['Big one – First 09:00', 'Big one – Second 10:00']);
    assert.equal(titles(await docs()).length, 3);

    // time log: an error keeps the card editable
    await clean();
    await aiAdd(page, T, go, [{ kind: 'log', ref: '', title: 'Desk work', date: '2026-12-22',
      ls: { s: '09:00', d: '1:00', e: '' }, activity: '', note: '' }]);
    await page.evaluate(() => { window.__dbFail = () => true; });
    await add();
    assert.equal(await page.inputValue('#aiOut [data-e="lS"]'), '09:00');
    assert.equal(await page.locator('#aiSave').innerText(), 'Try again');
    await heal(); await add();
    assert.equal(Object.keys(await docs()).filter(k => k.startsWith('_tl_')).length, 1);
  });
})().catch(app.die);
