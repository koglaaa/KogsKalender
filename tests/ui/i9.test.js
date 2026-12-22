// I9: the day timeline and the work log work with the keyboard; overlapping sessions share the row height.
const assert = require('assert'), app = require('./harness.js'), { at, iso, task, entry } = require('./seed.js');

const plan = (h, eventId) => ({ start: iso(22, h), end: iso(22, h + 1), cal: 'u', eventId });
const seed = { a: task('Task A', 'Uni', '2026-12-30', { plan: plan(9, 'ev-a') }),
  b: task('Task B', 'Uni', '2026-12-30', { plan: plan(12, 'ev-b') }),
  _tl_1: entry(22, 9, 15, 10, 0, 'a', 'Task A', { blockKey: 't:a|' + iso(22, 9) }),
  _tl_2: entry(22, 10, 30, 11, 30, '', 'Sample admin'),
  _tl_3: entry(22, 11, 0, 11, 45, 'a', 'Task A', { pauses: [{ from: at(22, 11, 10), to: at(22, 11, 20) }] }) };
const u = (id, title, h) => ({ id, summary: title, start: { dateTime: iso(22, h) }, end: { dateTime: iso(22, h + 1) } });
const events = { u: [u('ev-a', 'Task A', 9), u('ev-b', 'Task B', 12), u('ev-c', 'Sample seminar', 16)] };

(async () => {
  await app(seed, async ({ page, go }) => {
    await page.click('#tabs [data-tab="time"]'); await go(1000);
    const bar = label => page.locator(`#time .tlIn [role="button"][aria-label^="${label}"]`);
    const planned = bar('Planned block, Task A');
    assert.equal(await planned.getAttribute('aria-label'),
      'Planned block, Task A, 09:00 to 10:00, 15 minutes late, 99%, session 2');
    assert.equal(await bar('Planned block, Task B').getAttribute('aria-label'),
      'Planned block, Task B, 12:00 to 13:00, not logged');
    assert.equal(await bar('Calendar event, Sample seminar, 16:00 to 17:00').count(), 1);
    assert.equal(await bar('Worked, Task A, 09:15 to 10:00').count(), 1);

    // Tab reaches the bar and shows a focus ring; Enter and Space select it, the focus stays
    for (let i = 0; i < 80 && !await planned.evaluate(b => b === document.activeElement); i++)
      await page.keyboard.press('Tab');
    assert.equal(await planned.evaluate(b => b.matches(':focus-visible') && getComputedStyle(b).outlineStyle), 'solid');
    await page.keyboard.press('Enter'); await go();
    assert.equal(await planned.getAttribute('aria-pressed'), 'true');
    assert.equal(await planned.evaluate(b => b === document.activeElement), true, 'focus stays on the block');
    await page.keyboard.press('Space'); await go();
    assert.equal(await planned.getAttribute('aria-pressed'), 'false');
    // a redraw on its own keeps the focus too
    await page.evaluate(() => window.T('renderTime()'));
    assert.equal(await planned.evaluate(b => b === document.activeElement), true);

    const open = () => page.locator('#logdlg').evaluate(d => d.open);
    const close = () => page.evaluate(() => document.getElementById('logdlg').close());
    await bar('Worked, Task A, 09:15').focus();
    await page.keyboard.press('Enter'); await go();
    assert.equal(await open(), true, 'Enter on a worked bar opens it');
    await close();
    await page.locator('#time tr[data-tledit="2"]').focus();
    await page.keyboard.press('Enter'); await go();
    assert.equal(await open(), true, 'Enter on a work log row opens it');
    assert.equal(await page.inputValue('#lCourse'), '');
    await close();

    // dragging on the Worked row still adds time
    const lane = await page.locator('#time .tlLane.ac').boundingBox();
    const x = h => lane.x + lane.width * h / 24;
    await page.mouse.move(x(14), lane.y + 20); await page.mouse.down();
    await page.mouse.move(x(15), lane.y + 20, { steps: 5 }); await page.mouse.up(); await go();
    assert.equal(await open(), true, 'drag opens the dialog');
    await close();

    // 10:30-11:30 and 11:00-11:45 overlap: one above the other, inside the same row
    /* layout pixels: the desktop page is zoomed, so bounding boxes would be scaled */
    const box = l => l.evaluate(b => ({ y: b.offsetTop, height: b.offsetHeight }));
    const two = await box(bar('Worked, Sample admin')), three = await box(bar('Worked, Task A, 11:00').first());
    const one = await box(bar('Worked, Task A, 09:15'));
    const row = await box(page.locator('#time .tlLane.ac'));
    assert.equal(row.height, 52, 'the row keeps its height');
    assert.equal(one.height, 38);
    assert.ok(two.y + two.height <= three.y + 0.5, `no cover: ${JSON.stringify([two, three])}`);
    assert.ok(two.y >= one.y - 0.5 && three.y + three.height <= one.y + one.height + 0.5, 'within the row');
    const pz = await box(page.locator('#time .tlPz'));
    assert.ok(Math.abs(pz.y - three.y) < 1 && pz.height <= three.height + 0.5, 'the pause covers its session only');
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  }, { events });
})().catch(app.die);
