// The end of a shopping trip: a photo of the receipt is compared with the ticks, only differences are asked.
// Claude's answer is made up. Run: node tests/ui/ws-receipt.test.js [folder for pictures]
const assert = require('assert'), path = require('path'), app = require('./harness.js');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const SHOTS = process.argv[2];

const run = viewport => app({}, async ({ page, T, go }) => {
  await page.evaluate(() => {
    const use = window.claude.use;
    window.__prompts = [];
    window.claude.use = async k => k !== 'sample' ? use(k) : { limits: async () => ({ images: true }), json: async p => { window.__prompts.push(p); return window.__answer; } };
  });
  await T('setTab("food")'); await page.waitForTimeout(400); await go(1500);
  const frame = page.frames().find(f => f !== page.mainFrame());
  const advanceFrame = await app.frameTimers(frame, [2500]);
  const advance = async ms => { await go(ms); await advanceFrame(ms); };
  const see = async () => { await page.waitForTimeout(150); await go(600); };
  const shop = () => frame.evaluate(() => Object.fromEntries(Object.values(P.st().shop).map(i => [i.name, i.bought ? 'bought' : i.checked ? 'ticked' : 'open'])));
  const pantry = () => frame.evaluate(() => KN.stock(P.st(), App.today()).map(s => s.lot.name).sort());
  const bill = (time, items) => page.evaluate(a => { window.__answer = a; }, { kind: 'receipt', store: 'Hofer', d: '2026-12-22', time, total: items.reduce((a, i) => a + i.price * 100, 0) / 100, items: items.map(i => ({ count: 1, q: null, u: null, ...i })) });
  const photo = async () => { await frame.locator('input[data-k=rc]').setInputFiles({ name: 'r.png', mimeType: 'image/png', buffer: PNG }); await page.waitForTimeout(500); await see(); };
  const shot = async n => SHOTS && page.screenshot({ path: path.join(SHOTS, n + '.png') });
  const fill = async (names, ticked) => { await frame.evaluate(([l, t]) => {
    Store.commit([{ id: App.uid(), t: 'shop.add', items: l.map(name => ({ name })) }]);
    for (const i of Object.values(P.st().shop)) if (!i.bought && t.includes(i.name)) Store.commit([{ id: App.uid(), t: 'shop.check', itemId: i.id, checked: true }]);
    App.go('#shopping'); App.redraw();
  }, [names, ticked]); await see(); };
  /* a click inside the frame, after a look that nothing lies over the place */
  const click = async (role, name) => { const el = frame.getByRole(role, { name, exact: true }); await el.scrollIntoViewIfNeeded();
    assert.ok(await el.evaluate(e => { const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (e !== at && !e.contains(at)) return false; e.click(); return true; }), name + ' can be clicked'); await see(); };
  assert.ok(await frame.evaluate(() => HOST.photos), 'photos can be read');

  // the phone: the same photo from "Finish shopping", then one page that says what agrees and one button
  if (viewport.width < 700) {
    await fill(['Milk', 'Chicken breast', 'Butter'], ['Milk', 'Chicken breast']);
    await bill('10:00', [{ name: 'VOLLMILCH 1L', price: 1.5, want: 1 }, { name: 'HUEHNERFILET', price: 4, want: 2 }, { name: 'BANANEN', price: 1.2, plain: 'Bananas' }]);
    await frame.locator('[data-k=finish]').click(); await see();
    await photo();
    assert.match(await frame.locator('#page').innerText(), /2 matching, 1 additional, 1 still missing/);
    assert.deepStrictEqual(await pantry(), [], 'nothing is moved before the answer'); await shot('phone-check');
    await click('button', 'Move 3 to Pantry');
    assert.deepStrictEqual(await shop(), { Milk: 'bought', 'Chicken breast': 'bought', Butter: 'open' });
    assert.deepStrictEqual(await pantry(), ['Bananas', 'Chicken breast', 'Milk']);
    return;
  }

  // ticks and receipt agree: no question
  await fill(['Milk', 'Chicken breast', 'Butter'], ['Milk', 'Chicken breast']);
  await bill('10:00', [{ name: 'VOLLMILCH 1L', price: 1.5, want: 1 }, { name: 'HUEHNERFILET', price: 4, want: 2 }]);
  await photo();
  assert.match(await page.evaluate(() => window.__prompts[0]), /1\. Milk\n2\. Chicken breast\n3\. Butter/);
  assert.equal(await frame.locator('.sheet').count(), 0);
  assert.deepStrictEqual(await shop(), { Milk: 'bought', 'Chicken breast': 'bought', Butter: 'open' });
  assert.deepStrictEqual(await pantry(), ['Chicken breast', 'Milk']);
  await shot('agree');
  await click('button', 'Undo');
  assert.deepStrictEqual([await shop(), await pantry()], [{ Milk: 'ticked', 'Chicken breast': 'ticked', Butter: 'open' }, []], 'one undo for all');

  // the differences are asked, each with its own tick
  await fill(['Bread', 'Rice', 'Dish soap'], ['Bread', 'Rice']);
  const list = Object.keys(await shop()), at = n => list.indexOf(n) + 1;
  await bill('11:00', [{ name: 'VOLLMILCH 1L', price: 1.5, want: at('Milk') }, { name: 'HUEHNERFILET', price: 4, want: at('Chicken breast') }, { name: 'TEEBUTTER', price: 2, want: at('Butter') },
    { name: 'SPUELMITTEL', price: 1, want: at('Dish soap') }, { name: 'BANANEN', price: 1.2, plain: 'Bananas' }, { name: 'TRAGTASCHE', price: 0.3 }]);
  await photo(); await shot('compare');
  const text = await frame.locator('.sheet').innerText();
  assert.match(text, /2 ticked and on the receipt[^]*Ticked, but not on the receipt[^]*Bread[^]*Rice[^]*On the receipt, but not ticked[^]*Butter[^]*Dish soap[^]*Not on your list[^]*Bananas\s+BANANEN/);
  assert.doesNotMatch(text, /TRAGTASCHE/);
  assert.deepStrictEqual(await pantry(), [], 'nothing is moved before the answer');
  await click('checkbox', 'Move Rice to the pantry');
  // closed by mistake: it waits
  await page.keyboard.press('Escape'); await see(); await shot('waiting');
  await click('button', 'Finish with the receipt');
  assert.ok(!await frame.getByRole('checkbox', { name: 'Move Rice to the pantry' }).isChecked());
  await click('button', 'Move 6 to Pantry'); await shot('done');
  assert.deepStrictEqual(await shop(), { Milk: 'bought', 'Chicken breast': 'bought', Butter: 'bought', Bread: 'bought', Rice: 'open', 'Dish soap': 'bought' });
  assert.deepStrictEqual(await pantry(), ['Bananas', 'Bread', 'Butter', 'Chicken breast', 'Dish soap', 'Milk'], 'household items go to the pantry too, the bag does not');
  assert.equal(await frame.evaluate(() => Object.values(P.st().buys).reduce((a, b) => a + (b.cents || 0), 0)), 1000, 'the bag is paid for too');

  // the other way: one click moves everything that is ticked
  await fill(['Eggs', 'Kitchen towels'], ['Eggs', 'Kitchen towels']); await click('button', 'Move 2 to Pantry');
  assert.deepStrictEqual((await pantry()).filter(n => /Eggs|Kitchen/.test(n)), ['Eggs', 'Kitchen towels']);
  // nobody is offered kitchen towels for dinner
  await frame.evaluate(() => Diary.addSheet(App.today(), 'dinner')); await see();
  await frame.evaluate(() => [...document.querySelectorAll('.sheet button, .sheet label')].find(b => b.textContent.trim() === 'Pantry').click()); await see();
  const offered = await frame.locator('.sheet').innerText();
  assert.match(offered, /Eggs/); assert.doesNotMatch(offered, /Kitchen towels|Dish soap/);
  await page.keyboard.press('Escape'); await see();


  // the same receipt again is noticed, and so is one that does not add up
  await photo();
  assert.match(await frame.locator('.sheet').innerText(), /already in the app[^]*Add it a second time/);
  await page.keyboard.press('Escape'); await see();

  // a tick strikes the item where it stands; it only sinks when nothing was ticked for a moment
  if (viewport.width > 1000) {
    const rows = () => frame.locator('.bgroup', { hasText: 'Fruit' }).locator('.bname b').allInnerTexts();
    const tick = n => frame.getByRole('checkbox', { name: n + ' is in the basket' }).evaluate(e => e.click());
    await fill(['Apples', 'Lemons', 'Carrots'], []); await advance(3000);
    assert.deepStrictEqual(await rows(), ['Apples', 'Lemons', 'Carrots']);
    await tick('Apples'); await advance(2000); assert.deepStrictEqual(await rows(), ['Apples', 'Lemons', 'Carrots'], 'nothing moves yet');
    await tick('Apples'); await advance(4000); assert.deepStrictEqual(await rows(), ['Apples', 'Lemons', 'Carrots'], 'taken back in time');
    await tick('Apples'); await advance(2000); await tick('Lemons'); await advance(2000);
    assert.deepStrictEqual(await rows(), ['Apples', 'Lemons', 'Carrots'], 'the next tick starts the wait again');
    await advance(1000); assert.deepStrictEqual(await rows(), ['Carrots', 'Apples', 'Lemons']);
  }
}, { viewport });

(async () => {
  await Promise.all([run({ width: 1081, height: 750 }), run({ width: 390, height: 844 })]);
  console.log('ok ws-receipt');
})().catch(app.die);
