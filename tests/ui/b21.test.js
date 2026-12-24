// B21: a quiet notice when the device's clock differs from Vienna, and the day line keeps the real length of a
// day on which the clocks change.
const assert = require('assert'), app = require('./harness.js');

const NOTE = /not on Vienna time/;
const notes = async (tz, now) => {
  let n;
  await app({}, async ({ page }) => { n = await page.locator('#plan').innerText(); }, { tz, now });
  return NOTE.test(n);
};
const at = (day, h, off) => Date.parse(`${day}T${String(h).padStart(2, '0')}:00:00${off}`);
const session = (day, off) => ({ startMs: at(day, 12, off), endMs: at(day, 13, off), pauses: [], taskId: '',
  title: 'Sample session', activity: 'Admin', note: '', source: 'timer' });

async function dayLine(day, off, labels) {
  await app({ _tl_1: session(day, off) }, async ({ page, T, go }) => {
    await T(`tlDayD=parse('${day}');tlFull=true;setTab('time');renderTime()`); await go();
    const axis = await page.$$eval('#time .tlH', x => x.map(h => [h.textContent, parseFloat(h.style.left)]));
    assert.deepEqual(axis.map(a => a[0]), labels);
    assert.equal(axis[0][1], 0);
    assert.equal(axis.at(-1)[1], 100);
    const pos = text => axis.find(a => a[0] === text)[1];
    const bar = await page.locator('#time .tlA').evaluate(b => [parseFloat(b.style.left), parseFloat(b.style.width)]);
    assert.ok(Math.abs(bar[0] - pos('12:00')) < 0.01, `bar at ${bar[0]}, 12:00 at ${pos('12:00')}`);
    assert.ok(Math.abs(bar[1] - (pos('13:00') - pos('12:00'))) < 0.01);
    // dragging from 15:00 to 16:00 gives exactly these times
    const lane = await page.locator('#time .tlLane.ac').boundingBox();
    const x = text => lane.x + lane.width * pos(text) / 100;
    await page.mouse.move(x('15:00'), lane.y + 20); await page.mouse.down();
    await page.mouse.move(x('16:00'), lane.y + 20, { steps: 4 });
    assert.match(await page.locator('#time .tlDrag').innerText(), /^15:00–16:00/);
    await page.mouse.up(); await go();
    assert.equal(await page.locator('#logdlg').evaluate(d => d.open), true);
  }, { now: `${day}T20:00:00${off}` });
}

(async () => {
  assert.equal(await notes('Europe/Vienna'), false);
  assert.equal(await notes('Europe/Berlin'), false, 'same clock, no notice');
  assert.equal(await notes('America/New_York'), true);
  // Lagos has Vienna's time in winter, not in summer: only a range that reaches into summer time says so
  assert.equal(await notes('Africa/Lagos'), false);
  assert.equal(await notes('Africa/Lagos', '2027-03-25T12:00:00+01:00'), true);

  const hours = list => [...list.map(h => String(h).padStart(2, '0') + ':00'), '24:00'];
  const all = [...Array(24).keys()];
  await dayLine('2027-03-28', '+02:00', hours(all.filter(h => h !== 2)));
  await dayLine('2027-10-31', '+01:00', hours([0, 1, 2, ...all.slice(2)]));
})().catch(app.die);
