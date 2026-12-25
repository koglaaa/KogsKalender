// The toolbar of Morrow Plan: the same three fields on every page, the search of Calendar and Time, the line under the
// tabs, Insights on Today, and Ctrl+F. Made-up data only.   Run: node tests/ui/plan-bar.test.js
const assert = require('assert'), app = require('./harness.js'), { spring } = require('./life-seed.js');
const open = (size, fn, events = spring.events) => app(structuredClone(spring.docs), async c => { await c.go(1000); await fn(c); },
  { now: spring.now, events: structuredClone(events), viewport: { width: size[0], height: size[1] } });

const FIELDS = [['#cats', '#views', '#tvw'], ['#fBtn', '#repB'], ['#q']];
const boxes = page => page.evaluate(fields => fields.map(names => {
  const seen = names.map(n => document.querySelector(n)).filter(e => e.offsetWidth);
  if (seen.length !== 1) return names + ': ' + seen.length + ' visible';
  const r = seen[0].getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join();
}).concat([...document.querySelectorAll('#tabs .chip')].map(e => Math.round(e.getBoundingClientRect().x)).join()), FIELDS);
const same = size => open(size, async ({ page, go, T }) => {
  let first;
  for (const p of ['calendar', 'calendar/month', 'tasks', 'time', 'projects', 'calendar']) {
    await T(`(wsOpen("#${p}"),0)`); await go(600);
    const now = await boxes(page);
    assert.ok(!now.some(x => /visible/.test(x)), p + ' ' + now); first ||= now;
    assert.deepStrictEqual(now, first, `${size} ${p}: nothing moves`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.filters .segc')].every(e => e.scrollWidth <= e.clientWidth + 1)), p + ' fits');
  }
  assert.strictEqual(await T(`(st.f = { ...FDEF, sched: "yes" }, renderFilter(), 0)`), 0);
  assert.deepStrictEqual(await boxes(page), first, 'a filter that is on keeps the size of its button');
});

const later = { ...structuredClone(spring.events) };
later.p = [...later.p, { id: 'far', summary: 'Dentist <b>visit</b>', start: { dateTime: '2027-07-06T09:00:00+02:00' }, end: { dateTime: '2027-07-06T10:00:00+02:00' } }];
const search = () => open([1081, 750], async ({ page, go, T }) => {
  const list = () => page.locator('#qhL [role=option]').allInnerTexts(), key = async k => { await page.keyboard.press(k); await go(300); };
  await T('(wsOpen("#calendar"),0)'); await go(500);
  await page.fill('#q', 'gym'); await go(800);
  assert.ok((await list()).length >= 2 && (await list()).every(t => /gym/i.test(t)));
  assert.strictEqual(await T('tab'), 'plan', 'typing stays on the page');
  await key('ArrowDown'); assert.strictEqual(await page.getAttribute('#q', 'aria-activedescendant'), 'qh1');
  await key('Escape'); assert.ok(await page.locator('#qHits').isHidden());
  await page.fill('#q', 'dentist'); assert.match(await page.locator('#qhN').innerText(), /Looking through/); await go(800);
  assert.deepStrictEqual((await list()).length, 1); assert.match((await list())[0], /Dentist <b>visit<\/b>/, 'text, not HTML');
  await key('Enter'); await go(1500);
  assert.match(await page.locator('#wLbl').innerText(), /^5\.–11\.7\./, 'the week of the event');
  assert.match(await page.locator('dialog[open]').innerText(), /Dentist/); await key('Escape');
  await page.fill('#q', 'xqzv'); await go(800); assert.match(await page.locator('#qhN').innerText(), /No event matches “xqzv”/);
  await page.evaluate(() => { window.__calFail = t => t === 'list_events'; }); await page.fill('#q', 'seminar'); await go(800);
  assert.match(await page.locator('#qhN').innerText(), /could not be read/);
  await page.evaluate(() => { window.__calFail = () => false; });

  await T('(wsOpen("#time"),0)'); await go(500);
  assert.strictEqual(await page.inputValue('#q'), '', 'another page, another search');
  await page.fill('#q', 'thesis'); await go(300); assert.ok((await list()).length > 2);
  await key('Enter'); await go(500);
  assert.ok(await page.evaluate(() => document.activeElement.matches('tr[data-tledit]')), 'the session of that day has the focus');
  await page.click('#tvw [data-v=archive]'); await go(600); assert.ok(await page.locator('.arGrid').isVisible());
  await page.click('#tvw [data-v=day]'); await go(300); assert.ok(await page.locator('.tlGrid').isVisible());
  await page.click('#repB'); await go(600); assert.ok(await page.locator('.arRep').isVisible());
  assert.strictEqual(await page.getAttribute('#tvw [data-v=archive]', 'aria-pressed'), 'true');

  await T('(wsOpen("#tasks"),0)'); await go(500);
  await page.fill('#q', 'plants'); await go(300); assert.match(await page.locator('#list').innerText(), /Water the plants/);
  await T('(wsOpen("#calendar"),0)'); await go(500); assert.strictEqual(await page.inputValue('#q'), '');
  await T('(wsOpen("#tasks"),0)'); await go(500); assert.strictEqual(await page.inputValue('#q'), 'plants', 'the task list keeps its search');
}, later);

const line = () => open([1081, 750], async ({ page, go, T }) => {
  const fits = row => page.evaluate(s => { const r = document.querySelector(s), l = r.querySelectorAll('.tabLn'), on = r.querySelector('[aria-pressed="true"]').getBoundingClientRect(), b = l[0].getBoundingClientRect();
    return l.length === 1 && Math.abs(b.x - on.x) < 1.5 && Math.abs(b.width - on.width) < 1.5 && Math.round(b.height) + ' ' + getComputedStyle(l[0]).borderRadius; }, row);
  const heights = [];
  for (const [p, row] of [['tasks', '#tabs'], ['time', '#tabs'], ['goals', '#life .wsTabs .lfVs'], ['goals/list', '#life .wsTabs .lfVs'], ['table', '#ws .wsTabs .lfVs'], ['table/meals', '#life .wsTabs .lfVs']]) {
    await T(`(wsOpen("#${p}"),0)`); await go(600);
    await Promise.all(await page.evaluate(() => document.getAnimations().filter(a => a.effect.target?.className === 'tabLn').map(a => (a.finish(), 0))));
    heights.push(await fits(row));
  }
  assert.ok(heights[0] && new Set(heights).size === 1, heights.join('; '));
  assert.match(heights[0], / 0px$/, 'flat');
  const starts = [];
  for (const p of ['tasks', 'goals', 'table']) { await T(`(wsOpen("#${p}"),0)`); await go(600); starts.push(await page.evaluate(() => [...document.querySelectorAll('#tabs, .wsTabs .lfVs')].find(e => e.offsetWidth).firstElementChild.getBoundingClientRect().x.toFixed(1))); }
  assert.strictEqual(new Set(starts).size, 1, 'the first tab stands at the same place in every product: ' + starts);
  await T('(wsOpen("#goals/list"),0)'); await go(400); await T('(setUiSize("large"),0)'); await page.waitForTimeout(450); assert.ok(await fits('#life .wsTabs .lfVs'), 'it fits after another text size');
});

const insights = () => open([1081, 750], async ({ page, go, T }) => {
  assert.strictEqual(await page.locator('#wsNav [data-to="insights"]').count(), 0);
  await T('(wsOpen("#today"),0)'); await go(1000);
  assert.ok(await page.locator('#wsNav [data-to="today"] .lfBdg').count());
  const rows = () => page.locator('#ivBox .ivR').count(), some = await rows();
  assert.strictEqual(some, 4);
  await page.click('[data-lf=insMore]'); await go(300); const all = await rows(); assert.strictEqual(all, await T('lfNiNow().list.length'));
  await page.click('[data-lf=insMore]'); await go(300); assert.strictEqual(await rows(), some);
  await T('(wsSave({cards:{decide:false}}),0)'); await go(500); assert.strictEqual(await page.locator('#ivBox').count(), 0);
  await T('(wsOpen("#calendar"),0)'); await go(300); await T('(location.hash="insights",0)'); await go(800);
  assert.strictEqual(await T('tab'), 'today'); assert.strictEqual(await rows(), all, 'an old link shows the whole list, also when the card is off');
  assert.strictEqual(await page.evaluate(() => scrollY), 0);
  await T('(wsSwitch(false),0)'); await go(500); await T('(lfGo("insights"),0)'); await go(500);
  assert.ok(await page.locator('#life #ivBox').isVisible(), 'without the sidebar it is a view of Goals');
});

const keys = () => open([1081, 750], async ({ page, go }) => {
  const on = () => page.locator('#cmdk[open]').count();
  await page.keyboard.press('Control+k'); await go(200); assert.strictEqual(await on(), 0, 'Ctrl+K is gone');
  await page.keyboard.press('Control+f'); await go(200); assert.strictEqual(await on(), 1);
  assert.match(await page.locator('#cmdk .ckf').innerText(), /Ctrl\s*F/);
});

(async () => {
  for (const size of [[1440, 852], [1081, 750], [1024, 700], [720, 700]]) await same(size);
  await search(); await line(); await insights(); await keys();
  console.log('ok plan-bar');
})().catch(app.die);
