// The calendar of Morrow Plan: the chosen week survives Month, the month has only its own weeks and fits the window,
// a short overlap keeps the long block wide, the side panel can be put away. Made-up data only.
// Run: node tests/ui/plan-cal.test.js
const assert = require('assert'), app = require('./harness.js');
const ev = (id, day, from, to, summary = id) =>
  ({ id, summary, start: { dateTime: `${day}T${from}:00+01:00` }, end: { dateTime: `${day}T${to}:00+01:00` } });
const events = { p: [
  ev('long', '2026-12-25', '14:00', '16:00', 'Long block'), ev('short', '2026-12-25', '15:45', '16:15', 'Call'),
  ev('a', '2026-12-23', '09:00', '11:00'), ev('b', '2026-12-23', '10:00', '12:00'),
  ...Array.from({ length: 12 }, (_, i) => ev('m' + i, '2026-12-08', `${String(8 + i).padStart(2, '0')}:00`, `${String(8 + i).padStart(2, '0')}:30`)),
] };

app({}, async ({ page, go, T }) => {
  await go(1000); await T('(wsOpen("#calendar"),0)'); await go(600);
  const box = id => page.locator(`.pbody a.pev[data-e1="${id}"]`).boundingBox();
  const col = await page.locator('.pbody[data-pday="2026-12-25"]').boundingBox();
  const long = await box('long'), short = await box('short');
  assert.ok(long.width > col.width - 8, 'a 15 minute overlap does not halve the long block');
  assert.ok(short.x > long.x + 10 && short.width > col.width / 2, 'the short one lies on top, on the right');
  assert.ok((await box('a')).width < col.width / 1.5, 'long overlaps keep two lanes');
  await page.mouse.click(short.x + short.width / 2, short.y + short.height - 6); await go(400);
  assert.match(await page.locator('dialog[open]').innerText(), /Call/); await page.keyboard.press('Escape'); await go(200);

  await page.click('#wNext'); await go(400);
  assert.match(await page.locator('#wLbl').innerText(), /^28\.12\.2026–3\.1\.2027/);
  await page.click('#calMode [data-mode=month]'); await go(600);
  await page.click('#calMode [data-mode=week]'); await go(600);
  assert.match(await page.locator('#wLbl').innerText(), /^28\.12\.2026–3\.1\.2027/, 'Week, Month, Week: the same week');

  await page.click('#calMode [data-mode=month]'); await go(600);
  await page.click('#wPrev'); await go(600);
  assert.strictEqual(await page.locator('#wLbl').innerText(), 'December 2026');
  const days = await page.locator('.mc').evaluateAll(l => l.map(e => e.dataset.day));
  assert.deepStrictEqual([days.length, days[0], days.at(-1)], [35, '2026-11-30', '2027-01-03'], 'December 2026 is five weeks');
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), 'the month fits the window');
  const full = page.locator('.mc[data-day="2026-12-08"]');
  assert.match(await full.locator('.more').innerText(), /^\+\d+ more$/);
  assert.ok(await full.evaluate(c => [...c.querySelectorAll('.es > :not([hidden])')].every(e => e.getBoundingClientRect().bottom <= c.getBoundingClientRect().bottom + 0.5)), 'nothing is cut');
  const before = await full.boundingBox();
  await full.locator('.n').click(); await go(300);
  assert.match(await page.locator('.mdlist').innerText(), /m11/);
  assert.deepStrictEqual(await full.boundingBox(), before, 'the day list moves nothing');
  await page.keyboard.press('Escape'); await go(300); assert.strictEqual(await page.locator('.mdlist').count(), 0);
  await full.locator('.more').click(); await go(600);
  assert.match(await page.locator('#wLbl').innerText(), /^7\.–13\.12\./, '"+n more" opens that week');

  const width = () => page.locator('.pwrap.ov > .pgrid').evaluate(e => e.offsetWidth), open = await width();
  await page.click('#plan [data-side]'); await go(300);
  assert.ok(await width() > open + 150, 'the calendar takes the room of the panel');
  assert.strictEqual(await T('localStorage.getItem("todo-side")'), '0');
  assert.strictEqual(await page.locator('.todaybox').count(), 0);
  await page.click('#plan [data-side]'); await go(300); assert.strictEqual(await width(), open);
}, { now: '2026-12-25T14:35:00+01:00', events, viewport: { width: 1440, height: 852 } }).catch(app.die);
