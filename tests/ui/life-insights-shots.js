// Screenshots of the views Insights and Review with made-up data.
// Run: node tests/ui/life-insights-shots.js <outdir> [name filter]
const fs = require('fs'), path = require('path');
const app = require('./harness.js'), { spring, december, at, iso, add } = require('./life-seed.js');

const out = process.argv[2], only = process.argv[3] || '';
if (!out) { console.error('usage: node tests/ui/life-insights-shots.js <outdir> [filter]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const big = { width: 1440, height: 900 }, small = { width: 1280, height: 720 };

/* planned blocks of twelve weeks, as the time archive keeps them: mornings happen, evenings often do not */
const archive = () => {
  const docs = {};
  for (let w = 0; w < 12; w++) {
    const monday = add('2027-01-04', w * 7), key = '2027-W' + String(w + 1).padStart(2, '0');
    const block = (d, h, worked, cat) => ({ key: 't:x' + d + h, day: d, title: 'Sample block', cat, kind: 'task', taskId: '', sessions: [],
      planStart: at(d, h), planEnd: at(d, h + 1), plannedMin: 60, workedMin: worked, done: false });
    docs['_ar_w_' + key] = { entries: [], events: [{ key: 'e' + w, day: monday, title: 'Sample seminar', cat: 'Uni', start: at(monday, 9), end: at(monday, 21) }],
      blocks: [block(monday, 9, 80, 'Uni'), block(add(monday, 2), 18, w % 3 ? 0 : 70, 'Uni')] };
  }
  return docs;
};
const rich = { ...spring, docs: { ...spring.docs, ...archive() } };
const run = (name, seed, colorScheme, viewport, walk) => {
  if (only && !name.includes(only)) return null;
  return app(seed.docs || {}, async ({ page, go, T }) => {
    const shot = async label => { await go(900); await page.screenshot({ path: path.join(out, `${name}-${label}.png`), animations: 'disabled' }); };
    await T('clearTimeout(tlArchT)'); // it would work out the made-up blocks again
    await go(1500); await T('clearTimeout(tlArchT)');
    await walk({ page, go, T, shot, click: async s => { await page.click(s); await go(500); },
      view: async (id, arg) => { await T(`lfGo("${id}"${arg ? ',' + JSON.stringify(arg) : ''})`); await go(700); } });
  }, { now: seed.now, events: seed.events, colorScheme, viewport, hash: '#life' });
};
const walk = async ({ page, go, view, shot, click }) => {
  await view('dash'); await shot('dash');
  await view('insights'); await go(300); await shot('insights');
  await click('.ivR .lfTx'); await shot('why'); await page.keyboard.press('Escape');
  await click('.ivR .ivL'); await shot('later'); await page.keyboard.press('Escape');
  await view('review', { key: '2027-W12' }); await shot('week-old');
  await view('review', { key: '2027-W13' });
};
const reviews = async ({ page, view, shot, click }) => {
  await view('review', { key: '2027' }); await shot('year');
  await view('review', { key: '2027-W12' }); await shot('week-done');
  await click('[data-lf="rvAgain"]'); await shot('week-1');
  await click('[data-v="right"]'); await click('[data-v="normal"]'); await click('[data-id="run"][data-v="less"]'); await click('[data-id="gym"][data-v="more"]');
  await shot('week-3'); await click('[data-lf="rvNext"]'); await page.fill('#rvNote', 'Keep Friday free'); await shot('week-4');
  await click('[data-lf="rvNext"]'); await shot('week-5');
  await view('review', { key: '2027-03' }); await click('[data-id="evening"][data-v="less"]'); await shot('month-1');
  await view('review', { key: '2027-Q1' }); await shot('quarter-1');
  await click('[data-lf="rvDelete"]'); await shot('delete');
};

(async () => {
  for (const c of ['light', 'dark']) { await run('ins-' + c, rich, c, big, walk); await run('rev-' + c, rich, c, big, reviews); }
  await run('few-light', spring, 'light', big, async x => { await x.view('insights'); await x.go(300); await x.shot('insights'); });
  await run('dec-light', december, 'light', big, async x => { for (const v of ['dash', 'insights', 'review']) { await x.view(v); await x.shot(v); } });
  await run('small-light', rich, 'light', small, async x => { await x.view('insights'); await x.go(300); await x.shot('insights'); await reviews(x); });
  await run('empty-light', { now: december.now }, 'light', big, async x => { for (const v of ['insights', 'review']) { await x.view(v); await x.shot(v); } });
  await run('print', rich, 'dark', big, async x => {
    await x.view('review', { key: '2027' });
    await x.page.evaluate(() => document.body.classList.add('printYear'));
    await x.page.pdf({ path: path.join(out, 'year.pdf'), preferCSSPageSize: true, printBackground: true });
  });
  console.log('screenshots in ' + out);
})().catch(app.die);
