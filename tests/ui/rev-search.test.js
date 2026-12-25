// Search and keyboard use: matching and marking, the task table, finished tasks, recipes, the palette, dialogs, names and
// contrast on every page. Made-up data only. Run: node tests/ui/rev-search.test.js [name of one part]
const assert = require('assert'), app = require('./harness.js');
const { seed, events, task } = require('./seed.js');
const { spring } = require('./life-seed.js');
const open = (docs, fn, extra = {}) => app(structuredClone(docs), async ctx => { await ctx.go(1000); await fn(ctx); },
  { events: structuredClone(events), ...extra });
const inSpring = (fn, docs = {}, extra = {}) => open({ ...spring.docs, ...docs }, fn, { now: spring.now, events: structuredClone(spring.events), ...extra });

const matching = () => open({}, async ({ T }) => {
  const rank = (q, t) => T(`sxRank(${JSON.stringify(q)}, ${JSON.stringify(t)})`), mark = (q, t) => T(`sxMarkHtml(${JSON.stringify(q)}, ${JSON.stringify(t)})`);
  // the whole text, its start, the start of a word, inside a word, all words in any order
  const order = [];
  for (const t of ['Goal', 'Goal list', 'My goal', 'Megagoal']) order.push(await rank('goal', t));
  assert.deepStrictEqual(order, [5, 4, 3, 2]);
  assert.strictEqual(await rank('4 projekt', 'Projekt 4'), 1);
  assert.strictEqual(await rank('projekt 5', 'Projekt 4'), 0);
  // umlauts and ß in both ways to write them, also mixed in one query
  for (const [q, t] of [['Mueller', 'Müller'], ['muller', 'Müller'], ['Müller', 'Mueller'], ['strasse', 'Straße'], ['Straße', 'Strasse'], ['kuerbis fur', 'Kürbis für zwei']]) assert.ok(await rank(q, t), q + ' finds ' + t);
  // the second letter of ae or ss is no letter of the text
  for (const [q, t] of [['es', 'Grüße'], ['el', 'Müll'], ['se', 'Maß elf']]) assert.strictEqual(await rank(q, t), 0, q + ' is not in ' + t);
  // whole letters are marked, once, in the order of the text
  assert.strictEqual(await mark('strasse', 'Alte Straße 5'), 'Alte <b class="sx">Straße</b> 5');
  assert.strictEqual(await mark('kuerb', 'Kürbis'), '<b class="sx">Kürb</b>is');
  assert.strictEqual(await mark('rice chicken', 'Chicken with rice'), '<b class="sx">Chicken</b> with <b class="sx">rice</b>');
  assert.strictEqual(await mark('market', 'Supermarket visit'), 'Super<b class="sx">market</b> visit');
  assert.strictEqual(await mark('to go', 'Go to the photo'), '<b class="sx">Go</b> <b class="sx">to</b> the photo');
  assert.strictEqual(await mark('<b>', 'a <b> & [c'), 'a <b class="sx">&lt;b&gt;</b> &amp; [c');
  for (const q of ['C++', '[', '\\', '(']) assert.ok(await rank(q, 'x ' + q + ' y'), q);
  // letters that take more than one place, and marks that stand alone
  assert.strictEqual(await mark('plan', '😀 plan'), '😀 <b class="sx">plan</b>');
  assert.strictEqual(await mark('muller', 'Mu\u0308ller x'), '<b class="sx">Müller</b> x');
  // a typing mistake is only corrected to a word that exists
  const fix = (q, ...t) => T(`sxCorrect(${JSON.stringify(q)}, ${JSON.stringify(t)})`);
  assert.strictEqual(await fix('calender', 'Calendar and tasks'), 'calendar');
  assert.strictEqual(await fix('Kürbsi suppe', 'Suppe mit Kürbis'), 'kürbis suppe');
  assert.strictEqual(await fix('projcet', 'All projects'), 'project');
  assert.strictEqual(await fix('project', 'All projects'), '');
  assert.strictEqual(await fix('gym', 'Gum'), '');
  assert.strictEqual(await fix('2027-04-01', '2027-04-02'), '');
});

const lists = async () => {
  const docs = { ...seed, k: task('Kürbis für Müller', 'Privat', '', { done: true, doneAt: 1782000000000 }), n: task('Order books', 'Uni', '2026-12-29', { note: 'x '.repeat(40) + 'at the Straße of books, second shelf' }) };
  await open(docs, async ({ page, T, go }) => {
    const search = async q => { await page.fill('#q', q); await go(200); return page.locator('#list').innerText(); };
    await T('setTab("aufgaben")'); await go(300);
    assert.match(await search('strasse shelf'), /Order books\s+… .*Straße of books, second shelf/, 'the note says why');
    const near = await search('worksheeet');
    assert.match(near, /Prepare sample worksheet/); assert.match(near, /Nothing matches “worksheeet”. Shown: “worksheet”/);
    assert.match(await search('qqqqq'), /No open tasks match “qqqqq”/);
    // the finished ones are found in the same way
    await T('st.view = "done"; render()'); await go(200);
    assert.match(await search('mueller kuerbis'), /1 of 2 finished tasks[^]*Kürbis für Müller/);
    assert.strictEqual(await page.locator('.dkarch .sx').count(), 2);
    assert.match(await search('qqqqq'), /No finished tasks match “qqqqq”/);
    await page.click('[data-dkclear="q"]'); await go(200);
    assert.match(await page.locator('#list').innerText(), /Tidy the desk/);
    assert.strictEqual(await T('document.activeElement.id'), 'q');
  });
  const recipe = (name, ...ing) => ({ name, serves: 2, tags: ['soup'], ing: ing.map(n => ({ n, q: 1, u: 'pc' })) });
  await inSpring(async ({ page, go }) => {
    const search = async q => { await page.fill('#lmvQ', q); await go(200); return page.locator('#lmvList').innerText(); };
    assert.match(await search('suppe kuerbis'), /Kürbissuppe/);
    const s = await search('spinach'); assert.match(s, /Big bowl[^]*with Baby spinach/, 'the ingredient is named: ' + s);
  }, { _mr_a: recipe('Kürbissuppe', 'Kürbis'), _mr_b: recipe('Big bowl', 'Rice', 'Baby spinach') }, { hash: '#table/meals' });
};

/* a task that a search or filter hides: nothing can be done with it, picked ones too */
const hidden = () => open(seed, async ({ page, T, go }) => {
  await T('setTab("aufgaben")'); await go(300);
  await T('dkSelect("a")'); await go(100);
  for (const id of ['a', 'e']) await page.click(`[data-dkpick="${id}"]`);
  assert.match(await page.locator('.dkbulk').innerText(), /2 selected/);
  await page.fill('#q', 'summary'); await go(200);
  assert.match(await page.locator('.dkbulk').innerText(), /1 selected · 1 more hidden/);
  assert.match(await page.locator('.dkdet').innerText(), /Select a task/);
  await page.click('.dkbulk [data-dkb="done"]'); await go(1500);
  const { a, e } = await page.evaluate(() => Object.fromEntries(window.__docs));
  assert.ok(e.done && !a.done, 'only the visible one');
  await T('dkPick.add("a"); st.q = "chapter"; render()'); await go(200);
  assert.strictEqual(await page.locator('.dkbulk').count(), 0);
  assert.strictEqual(await T('dkPicked().length'), 0);
});

const parts = { matching, lists, hidden };
(async () => {
  for (const [name, t] of Object.entries(parts)) { if (process.argv[2] && name !== process.argv[2]) continue; await t(); console.log('ok ' + name); }
})().catch(app.die);
