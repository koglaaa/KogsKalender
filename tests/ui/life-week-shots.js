// Screenshots of "Your next week" and the life modes with made-up data.
// Run: node tests/ui/life-week-shots.js <outdir> [name filter]
const fs = require('fs'), path = require('path');
const app = require('./harness.js'), { spring, december, goals, iso, at } = require('./life-seed.js'), { task } = require('./seed.js');

const out = process.argv[2], only = process.argv[3] || '';
if (!out) { console.error('usage: node tests/ui/life-week-shots.js <outdir> [filter]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

const big = { width: 1440, height: 900 }, small = { width: 1280, height: 720 };
const ev = (id, summary, d, h1, h2, more = {}) => ({ id, summary, start: { dateTime: iso(d, h1) }, end: { dateTime: iso(d, h2) }, ...more });
const allDay = (id, summary, from, to) => ({ id, summary, start: { date: from }, end: { date: to } });
const week = () => {
  const s = structuredClone(spring);
  Object.assign(s.docs, { late: task('Return the library books', 'Privat', '2027-03-30', { effort: 45 }) });
  s.events.p.push(ev('p5', 'Lunch with a friend', '2027-04-07', 13, 14), ev('p6', 'Haircut', '2027-04-10', 11, 12), ev('p7', 'Optional concert', '2027-04-09', 20, 22, { transparency: 'transparent' }),
    allDay('p8', 'Short trip to the hills', '2027-04-10', '2027-04-12'), allDay('p9', 'Birthday of a friend', '2027-04-08', '2027-04-09'));
  s.events.u.push(ev('m1', 'Project days (Tag 1/2)', '2027-04-06', 8, 20), ev('m2', 'Project days (Tag 2/2)', '2027-04-07', 8, 20), allDay('x1', 'Exam week', '2027-05-10', '2027-05-15'));
  return s;
};
const christmas = () => {
  const s = structuredClone(december);
  s.now = '2026-12-17T10:00:00+01:00';
  for (const id of ['gym', 'evening']) s.docs['_lg_' + id] = { ...structuredClone(goals[id]), hist: null, from: '2026-12-01', to: '2027-12-31' };
  s.docs.a.due = '2026-12-22';
  return s;
};
const run = (name, seed, colorScheme, viewport, walk) => {
  if (only && !name.includes(only)) return null;
  return app(seed.docs || {}, async ({ page, go, T }) => {
    const shot = async label => { await go(400); await page.screenshot({ path: path.join(out, `${name}-${label}.png`), animations: 'disabled' }); };
    const click = async sel => { await page.locator(sel).first().click(); await go(500); };
    await go(1500);
    await T('lfGo("week")'); await go(1500);
    await walk({ page, go, T, shot, click });
  }, { now: seed.now, events: seed.events, colorScheme, viewport, hash: '#life', edit: seed.edit });
};
const flow = async ({ page, go, T, shot, click }) => {
  await shot('1-week');
  await click('[data-lf="nwType"][data-type="normal"]'); await shot('2-tasks');
  await click('[data-lf="nwTasks"]'); await shot('3-goal');
  await click('[data-lf="nwOther"]'); await shot('4-other'); await click('[data-lf="nwNoPick"]');
  for (let i = 0; i < 6 && await page.locator('[data-lf="nwTake"][data-q^="goal"]').count(); i++) await click('[data-lf="nwTake"]');
  await shot('5-rest');
  await click('[data-lf="nwTake"]');
  await page.fill('#nwSay', 'Keep Tuesday free from 14 to 16'); await page.press('#nwSay', 'Enter'); await go(500); await shot('6-review');
  await T('nwDo(()=>{const o=nw.ops.find(x=>x.kind==="session"); o.s=lwAt("2027-04-05",600); o.e=lwAt("2027-04-05",660)})'); await go(300); await shot('7-conflict');
  await click('.nwOp.clash'); await shot('8-popover'); await page.keyboard.press('Escape');
  await click('[data-lf="nwElse"]');
  await page.evaluate(() => { let n = 0; window.__calFail = t => t === 'create_event' && ++n === 2; });
  await click('[data-lf="nwApply"]'); await go(4000); await shot('9-failed');
  await click('[data-lf="nwApply"]'); await go(4000); await shot('10-done');
};
const xmas = async ({ shot, click }) => {
  await shot('1-week');
  await click('[data-type="special"]'); await shot('2-family');
  await click('[data-lf="nwPick"]'); await click('[data-lf="nwTake"]'); await shot('3-gifts');
  await click('[data-lf="nwTake"]'); await shot('4-next');
};
const meals = html => html.replace('/* ---- Life: life-meals ---- */', 'function lfWeekMeals(k){return {cook:[{batchId:"b1",name:"Vegetable curry",minutes:60},{batchId:"b2",name:"Lentil soup",minutes:45}],shop:{minutes:45,n:14},open:3}}');
const modes = async ({ page, go, shot, click }) => { await click('.lfHead [data-lf="mode"]'); await go(800); await shot('modes'); await page.keyboard.press('Escape'); };

(async () => {
  for (const c of ['light', 'dark']) await run('flow-' + c, week(), c, big, flow);
  await run('small', week(), 'light', small, async x => { await x.shot('1-week'); await x.click('[data-type="normal"]'); await x.shot('2-tasks'); await x.click('[data-lf="nwTasks"]'); await x.shot('3-goal'); });
  await run('xmas', christmas(), 'light', big, xmas);
  await run('meals', { ...week(), edit: meals }, 'light', big, async x => { await x.click('[data-type="normal"]'); await x.click('[data-lf="nwTasks"]'); await x.shot('card'); });
  for (const c of ['light', 'dark']) await run('dialog-' + c, week(), c, big, modes);
  await run('newyear', december, 'light', big, x => x.shot('1'));
  console.log('screenshots in ' + out);
})().catch(app.die);
