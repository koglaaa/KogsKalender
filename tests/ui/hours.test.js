// The lines of the week calendar are exactly at the full hours, at every zoom level and on every day.
const assert = require('assert'), app = require('./harness.js'), { seed, events } = require('./seed.js');

/* distance from the top of the grid: the lines of each day, the middle of the hour labels, the events */
const measure = page => page.evaluate(() => {
  const all = (root, sel) => [...root.querySelectorAll(sel)], box = e => e.getBoundingClientRect();
  const top = box(document.querySelector('.ptimes .pbody')).top;
  return {
    days: all(document, '.pcol .pbody').map(d => all(d, '.hln').map(l => box(l).top - top)),
    labels: all(document, '.ptimes .hl span').slice(1).map(l => (box(l).top + box(l).bottom) / 2 - top),
    first: +document.querySelector('.ptimes .hl span').textContent.slice(0, 2),
    events: all(document, '.pev').map(e => [+e.querySelector('b').textContent.slice(0, 2), box(e).top - top])
  };
});
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.6, `${what}: ${a} and ${b}`);

app(seed, async ({ page, T, go }) => {
  for (const zoom of [0.55, 0.8, 1, 1.25, 1.5625, 2.6]) {
    await T(`setZoom(${zoom})`); await go();
    const m = await measure(page);
    assert.equal(m.days.length, 7);
    assert.ok(m.events.length >= 5);
    for (const day of m.days) {
      assert.equal(day.length, m.labels.length, 'one line per hour, also on weekends');
      day.forEach((y, i) => near(y, m.labels[i], `zoom ${zoom}, line and label ${m.first + i + 1}:00`));
    }
    for (const [h, y] of m.events) near(y, h === m.first ? 0 : m.days[0][h - m.first - 1], `zoom ${zoom}, event at ${h}:00`);
  }
}, { events }).catch(app.die);
