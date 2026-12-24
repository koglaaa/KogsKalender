// Screenshots of the questionnaire and "What if" with made-up data.
// Run: node tests/ui/life-wizard-shots.js <outdir> [name filter]
const fs = require('fs'), path = require('path');
const app = require('./harness.js'), { spring, december, at } = require('./life-seed.js');

const out = process.argv[2], only = process.argv[3] || '';
if (!out) { console.error('usage: node tests/ui/life-wizard-shots.js <outdir> [filter]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

const big = { width: 1440, height: 900 }, small = { width: 1280, height: 720 };
/* four January weeks with appointments, so that the calendar can suggest the fixed hours */
const hour = 36e5, weeks = ['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18'];
const ev = (id, d, h, n) => ({ id, summary: 'Sample class', start: { dateTime: new Date(at(d, h)).toISOString() }, end: { dateTime: new Date(at(d, h) + n * hour).toISOString() } });
const events = { u: weeks.slice(1).flatMap((d, i) => [ev('a' + i, d, 9, 5), ev('b' + i, d, 15, 3 + i * 4)]), t: weeks.map((d, i) => ev('c' + i, d, 14, 1)), p: [] };

const run = (name, seed, colorScheme, viewport, walk) => only && !name.includes(only) ? null : app(seed.docs || {}, async ctx => {
  const { page, go } = ctx;
  await go(1500);
  await walk({ ...ctx, shot: async label => { await go(2500); await page.screenshot({ path: path.join(out, `${name}-${label}.png`) }); },
    at: () => page.locator('#lfWzQ').getAttribute('data-q') });
}, { now: seed.now, events: seed.events || events, colorScheme, viewport, hash: '#life' });

const ANSWERS = { gym: 3, gymMin: 60, sport: 2, readDays: 5, readMin: 30, books: 24, balanced: 5, home: 4, cook: 1, study: 4, studyMin: 3, saving: 3, track: 1, spend: 2 };
const wizard = async ({ page, go, shot, at }) => {
  await page.click('[data-lf="wizard"]'); await go(400);
  await shot('look');
  await page.click('[data-lf="wzNext"]'); await go();
  for (const k of ['1', '2', '3', '4', '6']) { await page.keyboard.press(k); await go(); }
  await shot('areas');
  await page.keyboard.press('Enter'); await go();
  for (let i = 0; i < 40; i++) {
    const q = await at();
    if (['gym', 'books', 'saving', 'track', 'when', 'cues', 'capacity', 'modes', 'notify', 'summary'].includes(q)) await shot(q);
    if (q === 'summary') return;
    if (q === 'when') await page.keyboard.press('3');
    else if (ANSWERS[q]) await page.click(`.lfzO >> nth=${['gymMin', 'readMin'].includes(q) ? 1 : ({ gym: 2, sport: 1, readDays: 3, books: 3, balanced: 2, home: 2, cook: 1, study: 3, studyMin: 2, saving: 2, track: 0, spend: 1 })[q] ?? 0}`);
    else await page.keyboard.press('Enter');
    await go();
  }
};
const again = async ({ page, go, shot, T }) => { await T('lfWzOpen()'); await go(500); await shot('again'); await T('lfWzTo("gym")'); await shot('again-gym'); await page.click('[data-lf="wzOver"]'); await shot('over'); };
const sim = async ({ page, go, shot, T }) => {
  for (const id of ['savings', 'gym', 'books', 'paper', 'eatout', 'thesis']) { await T(`lfGo("sim","${id}")`); await go(500); await shot(id); }
};
const full = async ({ page, go, shot, T }) => {
  await T(`lfWzOpen(); Object.assign(lfWz.ans, {areas:["fitness","reading","study","private"], gym:5, sport:3, readDays:7, readMin:30, study:30, social:3, hobby:3, evenings:3, capacity:{sleep:8,daily:3,fixed:40,buffer:.15}}); lfWzTo("capacity")`);
  await shot('over'); await page.click('[data-lf="wzLater"]'); await shot('later');
  await T('lfWzTo("summary")'); await go(); await page.click('[data-lf="wzOwn"][data-steps]'); await shot('milestones');
};
const moved = async ({ page, go, shot, T }) => {
  await T('lfGo("sim","savings")'); await go(400);
  await page.evaluate(() => { const r = document.querySelector('[data-wi="amount"]'); r.value = 450; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  await T('lfWiLv.gym="stretch"; lfWiDraw()'); await shot('savings');
};

(async () => {
  await run('wizard-light', { now: december.now }, 'light', big, wizard);
  await run('wizard-dark', { now: december.now }, 'dark', big, wizard);
  await run('wizard-small', { now: december.now }, 'light', small, wizard);
  await run('again', spring, 'light', big, again);
  for (const c of ['light', 'dark']) await run('sim-' + c, spring, c, big, sim);
  await run('full', { now: december.now }, 'light', big, full);
  await run('moved', spring, 'light', big, moved);
  await run('sim-small', spring, 'light', small, sim);
  await run('sim-early', december, 'light', big, sim);
  console.log('screenshots in ' + out);
})().catch(app.die);
