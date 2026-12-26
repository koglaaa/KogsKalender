// The phone: bar, More, one goal at a time, check in, timer over the bar; no page is wider than the screen. Made-up data only.
// Run: node tests/ui/ws-phone.test.js
const assert = require('assert'), app = require('./harness.js'), { spring } = require('./life-seed.js');

const open = (test, size) => app(structuredClone(spring.docs), async kit => {
  const { page, go } = kit;
  const see = async () => { await page.waitForTimeout(80); await go(700); };
  const tap = async sel => { await page.locator(sel).first().tap(); await see(); };
  await test({ ...kit, see, tap, at: () => page.locator('#wsNav [aria-current] > span:not(.lfBdg)').innerText(), shown: sel => page.locator(sel).first().isVisible() });
}, { now: spring.now, events: structuredClone(spring.events), phone: true, ...(size && { viewport: size }) });

const barAndMore = () => open(async ({ page, T, tap, see, at, shown, docs }) => {
  assert.equal(await T('tab'), 'today', 'a phone starts with Today');
  assert.equal(await at(), 'Today');
  for (const [name, tab] of [['Calendar', 'kalender'], ['Tasks', 'plan'], ['Goals', 'life'], ['Today', 'today']]) {
    await page.locator('.wsBi', { hasText: name }).tap(); await see();
    assert.deepEqual([await T('tab'), await at()], [tab, name]);
  }
  assert.ok(!(await shown('#tabs')) && !(await shown('.wsLogo')));
  for (const to of ['assistant', 'week', 'time', 'food', 'meals', 'ledger', 'train']) {
    await page.locator('.wsBi', { hasText: 'More' }).tap(); await see();
    await tap(`#wsMoreDlg [data-to="${to}"]`);
    assert.ok(!(await shown('#wsMoreDlg')), to);
    assert.equal((await at()).replace(/\d/g, '').trim(), 'More', to);
  }
  await page.locator('.wsBi', { hasText: 'More' }).tap(); await see();
  assert.match(await page.locator('#wsMoreDlg').innerText(), /Morrow Utility runs only on a Windows computer/);
  await tap('#wsMoreDlg [data-to="settings"]');
  assert.ok(await page.getByRole('heading', { name: 'Cards on Today' }).isVisible());
});

const goalsAndLogging = () => open(async ({ page, T, tap, shown }) => {
  await tap('.wsBi:has-text("Goals")');
  await tap('[data-lf="view"][data-view="goals"]');
  assert.ok(await shown('.lfList, #lfList, [data-goal]') && !(await shown('.wsUp')), 'the list first');
  await T('lfGo("goals","gym")'); await page.waitForTimeout(100);
  assert.ok(await shown('.wsUp') && await shown('#lfGoalP, .lfDet, [data-lf="editGoal"]'));
  await tap('.wsUp');
  assert.ok(!(await shown('.wsUp')) && !(await shown('[data-lf="editGoal"]')));
  // a check in is saved
  await tap('.wsBi:has-text("Goals")');
  const before = await T('JSON.stringify(lfEntries(lfGoal("gym")).length)');
  await tap('[data-lf="checkin"]');
  const box = await page.locator('#lfPop').boundingBox(), h = page.viewportSize().height;
  assert.ok(box.x === 0 && Math.abs(box.y + box.height - h) < 2, 'the sheet stands on the lower edge');
  await tap('#lfPop [type="submit"], #lfPop .pri');
  assert.equal(+(await T('JSON.stringify(lfEntries(lfGoal("gym")).length)')), +before + 1);
});

const timer = () => open(async ({ page, T, go }) => {
  await T('tlStart("","",true)'); await go(600);
  const [chip, bar] = [await page.locator('#tlChip').boundingBox(), await page.locator('.wsBar').boundingBox()];
  assert.ok(chip.y + chip.height <= bar.y && chip.x >= 0 && chip.x + chip.width <= page.viewportSize().width, 'the timer stands above the bar');
  const [stop, bin] = [await page.locator('#tlChipA').boundingBox(), chip];
  assert.ok(stop.width > 0 && bin.height < 130);
});

/* the addresses of the widget lead to the right page, also while the app is already open; Train works with and without a goal */
const addresses = () => open(async ({ page, T, see, at }) => {
  for (const [hash, tab, bar] of [['calendar', 'kalender', 'Calendar'], ['train', 'train', 'More'], ['today', 'today', 'Today']]) {
    await page.evaluate(h => { location.hash = h; }, hash); await see();
    assert.deepEqual([await T('tab'), (await at()).replace(/\d/g, '').trim()], [tab, bar], hash);
  }
  await T('setTab("train")'); await see();
  assert.match(await page.locator('#ws').innerText(), /Training this week[\s\S]*Sessions\s+This week[\s\S]*Thu 1\.4\./);
  await T('[...lf.goals.values()].forEach(g => { if (g.area === "fitness") lf.goals.delete(g.id); }),wsDraw()'); await see();
  assert.match(await page.locator('#ws').innerText(), /No training goal yet/);
});

/* nothing sticks out to the right, except in rows that scroll by themselves */
const widths = size => open(async ({ page, T, go }) => {
  const pages = ['setTab("today")', 'setTab("plan")', 'setTab("aufgaben")', 'setTab("kalender")', 'setTab("time")', 'setTab("assistant")', 'setTab("food")', 'setTab("train")',
    ...['dash', 'goals', 'week', 'insights', 'review', 'meals', 'sim'].map(v => `lfGo("${v}")`), 'lfGo("goals","gym")', 'lfGo("review",{key:"2027-03"})', 'lfGo("review",{key:"2027"})',
    'openForm()', 'openLog("")', 'lfGoalForm("gym")', 'LF_ACT.wsLinks()', 'LF_ACT.wsSettings()', 'LF_ACT.wsMore()', 'LF_ACT.wizard(document.body)'];
  for (const p of pages) {
    await T(p); await go(600);
    const wide = await page.evaluate(() => {
      const scrolls = e => { for (let p = e; p && p !== document.body; p = p.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return true; return false; };
      if (document.documentElement.scrollWidth > innerWidth) return ['the page: ' + document.documentElement.scrollWidth];
      return [...document.querySelectorAll('body *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 2 && !scrolls(e)).map(e => e.tagName + '.' + e.className).slice(0, 5);
    });
    assert.deepEqual(wide, [], `${p} at ${size.width}`);
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  }
}, size);

(async () => {
  await barAndMore(); console.log('ok bar and More');
  await goalsAndLogging(); console.log('ok goals and logging');
  await addresses(); console.log('ok addresses');
  await timer(); console.log('ok timer');
  for (const size of [{ width: 375, height: 667 }, { width: 430, height: 932 }]) { await widths(size); console.log('ok ' + size.width); }
})().catch(app.die);
