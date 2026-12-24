// B5: no success message may follow a failed write, and a failed task save creates no Google event.
const assert = require('assert'), app = require('./harness.js'), { task, event, iso } = require('./seed.js');
const { reset, failNthWrite } = require('./util.js');

const planned = (title, extra = {}) => task(title, 'Uni', '2026-12-30',
  { plan: { start: '2026-12-23T09:00', end: '2026-12-23T10:00', calId: 'u', eventId: 'ev-p' }, ...extra });
const events = { u: [{ ...event('ev-p', 'Planned one', 23, 9, 10), description: 'Scheduled from ToDo' }],
  t: [], p: [] };
const seed = {
  a: task('Task one', 'Uni', '2026-12-30'),
  s: task('Split me', 'Uni', '2026-12-30', { subs: [{ t: 'First', d: false }, { t: 'Second', d: false }] })
};
const repeat = { r: planned('Planned one', { repeat: 'weekly' }) };
const BAD = /fail|could not|not (saved|linked|added)/i;

(async () => {
  await app(seed, async ({ page, T, go, docs, calls }) => {
    const msg = () => page.evaluate(() => document.querySelector('#toast.on') ? window.T("$('tMsg').textContent") : '');
    const failAll = () => page.evaluate(() => { window.__dbFail = () => true; });
    const uni = () => page.evaluate(() => window.__events.u.map(e => e.summary));
    const newForm = async (title, block) => {
      await T("openForm()"); await go();
      await page.fill('#fTitle', title);
      if (block) {
        await page.evaluate(() => { const c = document.querySelector('#fKind [data-tk="event"]'); c.click(); });
        await page.fill('#fbDate', '2026-12-28'); await page.fill('#fbTime', '09:00');
        await page.fill('#fbDur', '1:00');
      }
      await page.click('#fSave'); await go(1500);
    };
    const start = async () => { await reset(page, go, seed); await go(); await page.evaluate(() => {
      window.__calls.length = 0; document.querySelectorAll('dialog[open]').forEach(d => d.close());
      window.__events.u = window.__events.u.filter(e => e.id === 'ev-p'); }); };

    // task save fails: form stays open with the text, nothing goes to Google
    await start(); await failAll();
    await newForm('Keep my text', true);
    assert.equal(await page.locator('#dlg').evaluate(d => d.open), true, 'form still open');
    assert.equal(await page.inputValue('#fTitle'), 'Keep my text');
    assert.match(await page.locator('#dlg .dlgErr').innerText(), BAD);
    assert.equal((await calls('create_event')).length, 0, 'no Google event');
    // and works on the second try
    await page.evaluate(() => { window.__dbFail = () => false; });
    await page.click('#fSave'); await go(1500);
    assert.equal(await page.locator('#dlg').evaluate(d => d.open), false);
    assert.equal((await calls('create_event')).length, 1);

    // each write of "task with block" fails in turn
    for (const k of [1, 2]) {
      await start(); await failNthWrite(page, k);
      await newForm('With block', true);
      assert.match(await msg(), BAD, 'write ' + k);
      assert.doesNotMatch(await msg(), /Blocked in calendar/);
      assert.deepEqual((await uni()).filter(x => x === 'With block'), [], 'write ' + k + ': no stray event');
    }

    // event form: Google fails, the form stays open
    await start(); await T("openForm()"); await go();
    await page.fill('#fTitle', 'Only an event');
    await page.evaluate(() => { document.querySelector('#fKind [data-tk="event"]').click();
      document.querySelector('#fKind [data-tk="task"]').click(); window.__calFail = t => t === 'create_event'; });
    await page.fill('#fbDate', '2026-12-28'); await page.fill('#fbTime', '09:00');
    await page.fill('#fbDur', '1:00');
    await page.click('#fSave'); await go(1500);
    assert.equal(await page.locator('#dlg').evaluate(d => d.open), true);
    assert.equal(await page.inputValue('#fTitle'), 'Only an event');

    // bulk actions report both numbers
    await start(); await T("setTab('aufgaben')"); await go();
    await page.evaluate(() => { window.T("dkPick.add('a');dkPick.add('s');renderDesk()"); });
    await page.fill('#dkBDue', '2027-01-05');
    await failNthWrite(page, 1);
    await page.click('[data-dkb="due"]'); await go(1000);
    assert.equal(await msg(), '1 updated · 1 failed');
    await start(); await failAll();
    await page.evaluate(() => { window.T("dkPick.clear();dkPick.add('a');renderDesk()"); });
    await page.fill('#dkBDue', '2027-01-05');
    await page.click('[data-dkb="due"]'); await go(1000);
    assert.equal(await msg(), '0 updated · 1 failed');
    await T("dkBulk('done')"); await go(1000);
    assert.equal(await msg(), '0 updated · 1 failed');
    await T("dkBulk('cat')"); await go(1000);
    assert.doesNotMatch(await msg(), /^Category set to \w+$/);

    // other actions: none may say it worked
    const nothingSaved = [
      ["toggle('a')", /Done:/], ["toggleSub('s',0,true)", /Part done/], ["tplSave([{name:'x'}])", /Saved/],
      ["(async()=>{dkTpl=[{name:'n',title:'t',cat:'Uni',subs:[]}];await tplCreate(0,'T','')})()", /Task created/],
      ["(async()=>{editId='a';$('fDup').click()})()", /Duplicated/],
      ["(async()=>{editId='s';$('fSplit').click()})()", /^Split into/],
      ["(async()=>{dlQ.push({id:'a',newEnd:new Date(2027,0,5,10),dateOnly:true});dlNext();$('dlNew').click()})()",
        /Deadline moved/],
      ["(async()=>{$('whForm').requestSubmit()})()", /Working hours saved/]
    ];
    for (const [code, success] of nothingSaved) {
      await start(); await failAll();
      await T(code); await go(1500);
      assert.match(await msg(), BAD, code);
      assert.doesNotMatch(await msg(), success, code);
    }

    // splitting: each write fails in turn, nothing is left half done
    for (const k of [1, 2, 3]) {
      await start(); await failNthWrite(page, k);
      await T("(async()=>{editId='s';$('fSplit').click()})()"); await go(1500);
      assert.match(await msg(), /Splitting failed/, 'split write ' + k);
      assert.deepEqual(Object.keys(await docs()).sort(), ['a', 's'], 'split write ' + k);
    }

    // schedule dialog: the new block is removed again
    await start(); await T("openPlan('a')"); await go(2000);
    await page.click('#plNext .sug >> nth=0'); await go(100); await failAll(); await page.click('#pOk'); await go(1500);
    assert.equal(await page.locator('#pdlg').evaluate(d => d.open), true);
    assert.match(await page.locator('#pBody').innerText(), /removed again/);
    assert.deepEqual(await uni(), ['Planned one']);

    // event details -> task
    await start(); await T("openEvDetails('Uni','ev-p')"); await go();
    await failAll(); await page.evaluate(() => document.getElementById('dTask').click()); await go(1000);
    assert.equal(await page.locator('#ddlg').evaluate(d => d.open), true);
    assert.match(await page.locator('#ddlg .dlgErr').innerText(), BAD);

    // booking parts: each write fails in turn; no unlinked block stays unmentioned
    const book = "bookParts('s',[{key:'sub:s:0',a:new Date(2026,11,28,9),b:new Date(2026,11,28,10)}," +
      "{key:'sub:s:1',a:new Date(2026,11,28,10),b:new Date(2026,11,28,11)}])";
    await start(); await T(book); await go(2000);
    const writes = await page.evaluate(() => window.__log.length);
    assert.match(await msg(), /^Booked 2 parts/);
    for (let k = 1; k <= writes; k++) {
      await start(); await failNthWrite(page, k);
      await T(book); await go(2000);
      assert.match(await msg(), BAD, 'book write ' + k);
      const d = await docs(), linked = Object.values(d).map(x => x.plan?.eventId).filter(Boolean);
      const made = await page.evaluate(() => window.__events.u.filter(e => e.id !== 'ev-p').map(e => e.id));
      assert.deepEqual(made.filter(id => !linked.includes(id)), [], 'book write ' + k + ': no unlinked block');
    }
  }, { events });

  // finishing a repeating task with a block: every write fails in turn
  await app(repeat, async ({ page, T, go, docs }) => {
    await T("toggle('r')"); await go(1500);
    const writes = await page.evaluate(() => window.__log.length);
    assert.equal(writes, 4, 'done, next copy, mark, released block');
    for (let k = 1; k <= writes; k++) {
      await reset(page, go, repeat);
      await page.evaluate(e => { window.__events.u = e; }, events.u);
      await failNthWrite(page, k);
      await T("toggle('r')"); await go(1500);
      const text = await page.locator('#tMsg').innerText();
      assert.match(text, BAD, 'finish write ' + k);
      const copies = Object.values(await docs()).filter(x => !x.done);
      assert.ok(copies.length <= 1, 'finish write ' + k + ': at most one open copy');
    }
  }, { events });
})().catch(app.die);
