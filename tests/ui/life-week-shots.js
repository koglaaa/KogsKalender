// Pictures of "Your next week" with made-up data: a week with four days away, planned in all three ways.
// Run: node tests/ui/life-week-shots.js <width>x<height> <light|dark> <folder> [full: the wide sidebar]
const app = require('./harness.js'), fs = require('fs'), path = require('path');
const { december, goals, iso } = require('./life-seed.js'), { task } = require('./seed.js');

const [size = '1081x750', colorScheme = 'light', out = '/tmp/week', side = ''] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const away = (n, d) => ({ id: 'at' + n, summary: `Silvester am Attersee (Tag ${n}/4)`, start: { dateTime: iso(d, 8) }, end: { dateTime: iso(d, 22) } });
const { hist, ...gym } = goals.gym;
const docs = { ...structuredClone(december.docs), _lg_gym: { ...gym, from: '2026-12-01' }, _lg_evening: { ...goals.evening, from: '2026-12-01' },
  c1: task('Korrektur sample course A', 'Tutoring', '2026-12-30', { effort: 300 }), c2: task('Prepare the sample seminar presentation for January', 'Uni', '2027-01-04', { effort: 120 }),
  c3: task('Call the insurance', 'Privat', '2026-12-29', {}), c4: task('Sort old photos', 'Privat', '', { effort: 60 }) };
const events = { u: [{ id: 's', summary: 'Sample seminar', start: { dateTime: iso('2026-12-28', 9) }, end: { dateTime: iso('2026-12-28', 12) } }],
  p: [away(1, '2026-12-30'), away(2, '2026-12-31'), away(3, '2027-01-01'), away(4, '2027-01-02')], t: [] };

app(docs, async ({ page, T, go, errs }) => {
  fs.mkdirSync(out, { recursive: true });
  let n = 0;
  const shot = async (name) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const cut = await page.evaluate(() => [...document.querySelectorAll('#life .pn, #life .pn *')].filter(el => { const p = el.closest('.pn').getBoundingClientRect(), r = el.getBoundingClientRect(); return r.width && (r.right > p.right + 1 || r.left < p.left - 1); }).slice(0, 3).map(el => el.className + ' ' + el.textContent.slice(0, 30)));
    if (cut.length) console.log(name, 'out of its panel:', cut);
    if (over > 0) console.log(`${name}: ${over} px too wide`);
    await page.screenshot({ path: path.join(out, `${String(++n).padStart(2, '0')}-${name}.png`) });
  };
  const click = async (sel) => { await page.locator(sel).first().click({ timeout: 4000 }); await go(400); await page.waitForTimeout(120); };
  await go(1000); await T('lfGo("week")'); await go(1000);
  if (side) await click('.wsFold');
  await shot('start'); await click('[data-way="guided"]');
  for (let i = 0; i < 14; i++) {
    const step = await T('nw.step');
    await shot(step.replace(/[^a-z]/gi, '_').slice(0, 20));
    if (step === 'review') break;
    await click('.nwC .nwA.pri');
  }
  await T('nwLookNow = "days", nwGoTo("review"), 1'); await go(400);
  const chip = await page.locator('.nwDc [data-op]').first().boundingBox(), row = await page.locator('.nwDy').nth(1).boundingBox();
  await page.mouse.move(chip.x + 20, chip.y + 10); await page.mouse.down(); await page.mouse.move(chip.x + 90, chip.y + 20); await page.mouse.move(chip.x + 260, row.y + 40, { steps: 3 });
  await shot('dragging'); await page.keyboard.press('Escape'); await page.mouse.up(); await go(400);
  await click('[data-way="self"]'); await shot('self'); await click('.nwTr'); await shot('self-chosen');
  await click('[data-way="auto"]'); await go(500); await shot('auto'); await click('[data-lf="nwCompare"]'); await shot('compare');
  await click('[data-v="changes"]'); await shot('changes'); await click('[data-lf="nwPrefs"]'); await page.waitForTimeout(300); await shot('preferences');
  if (errs.length) console.log(errs);
}, { now: december.now, events, hash: '#life', viewport: { width, height }, colorScheme }).catch(app.die);
