// F2: progress on a partly finished task, on its blocks and rows, and set by hand.
const assert = require('assert'), app = require('./harness.js'), { task, entry, event, iso } = require('./seed.js');

const at = (d, h) => iso(d, h).slice(0, 16);
const block = (d, h1, h2, id) => ({ start: at(d, h1), end: at(d, h2), calId: 'u', eventId: id });
const key = (id, d, h) => `t:${id}|${at(d, h)}`;
const ent = (d, h1, m1, h2, m2, id, extra = {}) => entry(d, h1, m1, h2, m2, id, id, extra);
const seed = {
  a: task('Partly done', 'Uni', '2026-12-30', { effort: 120, plan: block(22, 9, 10, 'ea') }),
  over: task('Over estimate', 'Uni', '2026-12-30', { effort: 120 }),
  none: task('No estimate', 'Uni', '2026-12-30', { effort: 0 }),
  hand: task('Set by hand', 'Uni', '2026-12-30', { effort: 120, progress: { pct: 50, atMin: 60 } }),
  par: task('Parent', 'Uni', '2026-12-30', { effort: 0, subs: [{ t: 'one', d: false, child: 'k1' },
    { t: 'two', d: false, child: 'k2' }] }),
  k1: task('Parent – one', 'Uni', '2026-12-30', { effort: 60, parent: 'par' }),
  k2: task('Parent – two', 'Uni', '2026-12-30', { effort: 60, parent: 'par' }),
  fresh: task('Untouched', 'Uni', '2026-12-30'),
  _tl_1: ent(22, 9, 0, 9, 48, 'a', { blockKey: key('a', 22, 9) }),
  _tl_2: ent(21, 9, 0, 13, 0, 'over'),
  _tl_3: ent(21, 14, 0, 14, 30, 'none'),
  _tl_4: ent(21, 15, 0, 16, 30, 'hand'),
  _tl_5: ent(21, 17, 0, 17, 30, 'k1'),
  '_dp_2026-12-23': { moves: {}, extras: [{ key: 'x:a|1', taskId: 'a', title: 'Partly done', cat: 'Uni',
    s: Date.parse(iso(23, 10)), e: Date.parse(iso(23, 11)) }] }
};
const events = { u: [event('ea', 'Partly done', 22, 9, 10)], t: [], p: [] };

const run = (fn, opts) => app(seed, fn, { events, ...opts });
const rowText = (page, id) => page.$$eval(`#list li[data-id="${id}"] .meta .prg`,
  l => l.map(x => x.textContent).join('|'));
const box = (page, sel) => page.$eval(sel, e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.height]; });

(async () => {
  await run(async ({ page, T, go, docs }) => {
    await page.click('#tabs [data-tab="time"]'); await go(1500);
    /* a narrow block shows the percentage only; the whole text is in it and in its tooltip */
    const blockText = () => page.locator(`#time [data-tlsel="${key('a', 22, 9)}"] .tlPg`).textContent();
    assert.equal(await blockText(), '40% · session 1/2', 'ended block');
    await page.click('#time [data-tlday="1"]'); await go(1000);
    assert.equal(await page.locator('#time [data-tlsel="x:a|1"] .tlPg').textContent(), '40% · session 1/2',
      'later block');
    assert.match(await page.getAttribute('#time [data-tlsel="x:a|1"]', 'title'), /40% · session 1\/2/);
    const text = id => T(`tlProgText(tlProgOf(items.get('${id}')))`);
    assert.equal(await text('over'), '99% · session 1');
    assert.equal(await text('none'), 'session 1');
    assert.equal(await text('hand'), '75% · session 1', '50 % at 60 min plus 30 of 120');
    assert.equal(await text('par'), '25% · session 1', 'parts add up');
    assert.equal(await T("tlProgOf(items.get('fresh'))"), null);

    // the card: the percentage opens a small field; typed value is the new starting point
    await page.click('#time [data-tlsel="x:a|1"]'); await go(200);
    const card = '#time .tlSelP';
    const before = await box(page, card + ' .tlBtns');
    await page.click(card + ' [data-prog="a"]'); await go(100);
    assert.deepEqual(await box(page, card + ' .tlBtns'), before, 'opening the field moves nothing');
    assert.equal(await page.inputValue('#pgIn'), '40');
    await page.fill('#pgIn', '60'); await page.press('#pgIn', 'Enter'); await go(300);
    assert.deepEqual((await docs()).a.progress, { pct: 60, atMin: 48 });
    assert.equal(await text('a'), '60% · session 1/2');
    await page.click('#tUndo'); await go(300);
    assert.equal(await text('a'), '40% · session 1/2');
    // Escape closes without saving, a wrong value is refused, an empty one removes the manual start
    await page.click(card + ' [data-prog="a"]'); await page.fill('#pgIn', '150');
    await page.press('#pgIn', 'Enter'); await go(200);
    assert.equal(await page.locator('#pgPop').isVisible(), true);
    assert.match(await page.locator('#pgInfo').innerText(), /0 to 99/);
    await page.press('#pgIn', 'Escape'); await go(100);
    assert.equal(await page.locator('#pgPop').isVisible(), false);
    await T("openProgress(document.body,'hand')");
    await page.fill('#pgIn', ''); await page.press('#pgIn', 'Enter'); await go(300);
    assert.ok(!(await docs()).hand.progress, 'manual start removed');
    assert.equal(await text('hand'), '75% · session 1', '90 of 120 min');

    // a failed save keeps the field open and says so
    await T("openProgress(document.body,'a')");
    await page.evaluate(() => { window.__dbFail = () => true; });
    await page.fill('#pgIn', '70'); await page.press('#pgIn', 'Enter'); await go(300);
    assert.match(await page.locator('#pgInfo').innerText(), /Not saved/);
    assert.ok(!(await docs()).a.progress);
  });

  // task rows, in each row style
  for (const style of ['list', 'inbox', 'detail']) {
    await run(async ({ page, T, go }) => {
      await T(`st.vw={today:'${style}',soon:'${style}',later:'${style}'};laterOpen=true;render()`); await go(500);
      const sel = '#plan li[data-id="a"] .meta .prg';
      assert.match(await page.locator(sel).first().innerText(), /^40%/, style);
      assert.equal(await page.locator(sel).first().isVisible(), true, style);
    });
  }
  await run(async ({ page, go }) => {
    await page.click('#tabs [data-tab="aufgaben"]'); await go(1000);
    assert.equal(await page.locator('#list tr[data-dsel="a"] .prg').innerText(), '40% · session 1/2');
    await page.click('#list tr[data-dsel="a"] [data-prog="a"]'); await go(200);
    assert.equal(await page.locator('#pgPop').isVisible(), true);
    assert.equal(await page.locator('#dlg').isVisible(), false, 'the task form stays closed');
  });
})().catch(app.die);
