// Screenshots of the Life tab with made-up data: every registered view and the main dialogs.
// Run: node tests/ui/life-shots.js <outdir> [name filter]
const fs = require('fs'), path = require('path');
const app = require('./harness.js'), { spring, december } = require('./life-seed.js');

const out = process.argv[2], only = process.argv[3] || '';
if (!out) { console.error('usage: node tests/ui/life-shots.js <outdir> [filter]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

const big = { width: 1440, height: 900 }, small = { width: 1280, height: 720 };
const run = (name, seed, colorScheme, viewport, walk) => {
  if (only && !name.includes(only) && !only.includes(name)) return null;
  return app(seed.docs || {}, async ({ page, go, T }) => {
    const shot = async label => {
      await go(900);
      await page.screenshot({ path: path.join(out, `${name}-${label}.png`), animations: 'disabled' });
    };
    await go(1500);
    await walk({ page, go, T, shot, view: async (id, arg) => { await T(`lfGo("${id}"${arg ? `,"${arg}"` : ''})`); await go(600); } });
  }, { now: seed.now, events: seed.events, colorScheme, viewport, hash: '#life' });
};
const views = async ({ T, view, shot }) => {
  for (const id of await T('LF_VIEWS.filter(v => v.show()).map(v => v.id)')) { await view(id); await shot(id); }
};
const details = async ({ view, shot }) => {
  for (const id of ['run', 'savings', 'paper', 'eatout', 'books', 'cook', 'swim', 'course', 'piano']) { await view('goals', id); await shot('goal-' + id); }
};
const dialogs = async ({ page, go, view, shot, T }) => {
  await view('dash');
  await page.click('[data-lf="checkin"]'); await shot('checkin'); await page.keyboard.press('Escape');
  await page.click('.lfBr .cAsk'); await shot('ask'); await page.keyboard.press('Escape');
  for (const kind of ['rhythm', 'total', 'steps', 'limit']) {
    await T(`lfGoalForm(null,{kind:"${kind}"${kind === 'limit' ? ',area:"finance"' : ''}})`); await go(300);
    await shot('form-' + kind);
    if (kind === 'rhythm') { await page.click('.lfMore summary'); await shot('form-more'); }
    await T('$("lfGoalDlg").close()');
  }
  await T('lfGoalForm("gym")'); await shot('form-edit'); await T('$("lfGoalDlg").close()');
  await view('goals', 'gym');
  await page.click('[data-lf="goalMore"]'); await page.click('[data-lf="delGoal"]'); await shot('delete');
};

(async () => {
  for (const c of ['light', 'dark']) {
    await run('spring-' + c, spring, c, big, async x => { await views(x); await details(x); });
    await run('december-' + c, december, c, big, views);
  }
  await run('dialogs-light', spring, 'light', big, dialogs);
  await run('dialogs-dark', spring, 'dark', big, dialogs);
  await run('small', spring, 'light', small, async x => { await views(x); await x.view('goals', 'savings'); await x.shot('goal-savings'); });
  await run('empty', { now: december.now }, 'light', big, views);
  console.log('screenshots in ' + out);
})().catch(app.die);
