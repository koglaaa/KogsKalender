// B11: a database change or calendar refresh must not wipe what is being typed; the held redraw must not eat clicks.
const assert = require('assert'), app = require('./harness.js'), { task } = require('./seed.js');
const { todo, aiAdd } = require('./util.js');

const seed = {
  a: task('Alpha', 'Uni', '2026-12-30'), b: task('Beta', 'Uni', '2026-12-30'),
  _templates: { list: [{ name: 'Sheet', title: 'Sheet #', cat: 'Uni', days: 7, subs: [['Write', 60]] }] }
};

(async () => {
  await app(seed, async ({ page, T, go, docs }) => {
    /* another device saves something and the calendar answers again */
    const poke = async () => {
      await page.evaluate(() => {
        const v = window.__docs.get('b');
        window.__docs.set('b', { ...v, title: v.title + '+' });
        window.__emit(); window.__fire();
      });
      await go(500);
    };
    const active = () => page.evaluate(() => {
      const a = document.activeElement;
      return { value: a.value, at: a.selectionStart, tag: a.tagName };
    });
    const list = () => page.locator('#list').innerText();
    const type = async (sel, text) => { await page.click(sel); await page.keyboard.type(text); };
    await T("setTab('aufgaben')"); await go();

    // template form: typed text and focus survive, the other change appears once the field is left
    await page.click('[data-dktpls]'); await go(); await page.click('[data-tpl="0"]'); await go();
    const title = '[data-tplform] input[name="t"]';
    await page.fill(title, '');
    await type(title, 'Half typed');
    await poke();
    assert.deepEqual(await active(), { value: 'Half typed', at: 10, tag: 'INPUT' });
    assert.doesNotMatch(await list(), /Beta\+/, 'redraw held while typing');
    await page.click('.dktpl h2'); await go();
    assert.match(await list(), /Beta\+/, 'drawn after leaving the field');
    assert.equal(await page.inputValue(title), 'Half typed', 'kept across the redraw');
    // clicking Create right after typing works
    await type(title, ' 2'); await poke();
    await page.click('[data-tplform] button[type="submit"]'); await go(1000);
    assert.ok(Object.values(await docs()).some(x => x.title === 'Half typed 2'), 'click not swallowed');

    // bulk deadline and category
    await page.check('[data-dkpick="a"]'); await go();
    await page.selectOption('#dkBCat', 'Privat');
    const due = '.dkbulk input.eud';
    await type(due, '07.01.20');
    await poke();
    assert.equal((await active()).value, '07.01.20');
    await page.keyboard.type('27');
    await page.click('[data-dkb="due"]'); await go(1000);
    assert.equal((await docs()).a.due, '2027-01-07', 'click right after typing');
    assert.equal(await page.inputValue('#dkBCat'), 'Privat');
    assert.equal(await page.inputValue('#dkBDue'), '2027-01-07');

    // keyboard: Tab from the date to "Set" while a redraw is held keeps the focus on the button
    await type(due, ''); await poke();
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await go();
    assert.equal(await page.evaluate(() => document.activeElement.dataset.dkb), 'due');

    // search field
    await type('#q', 'Alp'); await poke();
    assert.deepEqual(await active(), { value: 'Alp', at: 3, tag: 'INPUT' });
    await page.fill('#q', '');

    // Time tab: the start time of the running timer
    await T("tlStart('a')"); await go(500);
    await T("setTab('time')"); await go(500);
    await T('tlPopOpen()'); await go();
    await page.fill('#tpIn', ''); await type('#tpIn', '13:'); await poke();
    assert.equal((await active()).value, '13:');
    await T('tlPopClose()');

    // Add with AI: title, note, part names
    const card = todo('Card', { subs: [{ t: 'One', d: false, min: 60, start: '' }] });
    await aiAdd(page, T, go, [card, { kind: 'event', title: 'Meet', cat: 'Uni', allDay: false,
      start: '2026-12-28T10:00', end: '2026-12-28T11:00', location: '' }]);
    const redraw = async () => { await T('renderPending()'); await poke(); };
    for (const sel of ['#aiOut [data-i="0"][data-e="title"]', '#aiOut [data-i="0"][data-e="note"]',
      '#aiOut [data-i="0"][data-ps="t"]', '#aiOut [data-i="1"][data-e="loc"]']) {
      await page.fill(sel, ''); await type(sel, 'typed'); await redraw();
      await page.keyboard.type(' on'); await redraw();
      assert.deepEqual([(await active()).value, (await active()).at], ['typed on', 8], sel);
    }
    await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight'); await redraw();
    assert.equal((await active()).at, 1, 'cursor position kept');
    assert.deepEqual(await T('[pending[0].title,pending[0].note,pending[0].subs[0].t,pending[1].location]'),
      ['typed on', 'typed on', 'typed on', 'typed on']);
    // a date typed into the card while it is redrawn is still taken
    const dd = '#aiOut .euw:has([data-i="0"][data-e="due"]) .eud';
    await page.fill(dd, ''); await type(dd, '08.01.2027'); await redraw();
    assert.equal((await active()).value, '08.01.2027');
    await page.keyboard.press('Tab'); await go(300);
    assert.equal(await T('pending[0].due'), '2027-01-08');
    // clicking a button right after typing into a date field works
    await page.fill(dd, ''); await type(dd, '09.01.2027');
    await page.click('#aiOut [data-rm="1"]'); await go(500);
    assert.equal(await T('pending.length'), 1, 'click not swallowed');
    assert.equal(await T('pending[0].due'), '2027-01-09');
  });
})().catch(app.die);
