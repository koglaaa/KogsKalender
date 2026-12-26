// F7: the one-time feature tour after an update.
const assert = require('assert'), app = require('./harness.js'), { seed, events, task } = require('./seed.js');

const STEPS = 'RELEASES.flatMap(r => r.steps).length';
const card = page => page.locator('#tourCard');
const open = page => page.evaluate(() => document.getElementById('tourDlg').open);
const text = (page, id) => page.locator('#' + id).textContent();
const title = page => text(page, 'tourH');
const press = async (page, go, name) => {
  await card(page).getByRole('button', { name, exact: true }).click();
  await go(500);
};
const key = async (page, go, k) => { await page.keyboard.press(k); await go(500); };
const docsOf = page => page.evaluate(() => Object.fromEntries(window.__docs));
const wrote = page => page.evaluate(() => window.__log.map(l => l[1]));
const calWrites = page => page.evaluate(() => window.__calls.filter(c => /^(create|update|delete)_/.test(c[0])));
const tabNow = T => T('tab');
/* reload the same browser: the documents stay on the "server", localStorage stays on the device */
const reload = async (page, go) => { await page.reload(); await go(500); await go(5000); };
const run = (fn, o = {}) => app(o.seed || seed, fn, { events, tour: true, persist: true, ...o });

/* the documents after the app has done its own background writes, so that any later write is the tour's */
const settled = () => app(seed, async ({ page, go, docs }) => {
  await go(20000);
  const d = await docs();
  delete d._tour;
  return d;
}, { events });

const onceAfterUpdate = base => run(async ({ page, T, go }) => {
  await go(3000);
  assert.ok(await open(page), 'the tour appears after the update');
  assert.strictEqual(await title(page), "What's new: Morrow Table, redesigned");
  const n = await T(STEPS);
  for (const k of await T('RELEASES.map(r => r.steps.length)')) assert.ok(k >= 5 && k <= 12, 'short tour: ' + k);
  await press(page, go, 'Start tour');
  assert.strictEqual(await text(page, 'tourN'), '1 of ' + (n + 1));
  for (let i = 1; i <= n; i++) await press(page, go, 'Next');
  assert.strictEqual(await title(page), 'All changes');
  for (const h of ['New', 'Fixed', 'Under the hood'])
    assert.strictEqual(await page.locator('#tourList h4', { hasText: h }).count(), 1, h);
  assert.ok(await page.$eval('#tourList', e => e.scrollHeight > e.clientHeight), 'the list scrolls in the card');
  assert.strictEqual((await wrote(page)).length, 0, 'nothing written before the end');
  await press(page, go, 'Done');
  assert.ok(!(await open(page)));
  assert.deepStrictEqual(await wrote(page), ['_tour']);
  assert.deepStrictEqual(await calWrites(page), []);
  const after = await docsOf(page);
  assert.deepStrictEqual(after._tour, { seen: ['2027-01-l', '2027-01-k', '2027-01-j', '2027-01-h', '2027-01-g', '2027-01-f', '2027-01-e', '2027-01-d', '2027-01-c', '2027-01-b', '2027-01-a', '2026-12-a'] });
  delete after._tour;
  assert.deepStrictEqual(after, base, 'no other document changed');
  assert.strictEqual(await T('items.has("_tour")'), false, 'the loader ignores the document');
  assert.strictEqual(await tabNow(T), 'plan');
  await reload(page, go);
  assert.ok(!(await open(page)), 'not after the next reload');
  return await docsOf(page);
}, { seed: base });

const secondBrowser = docs => run(async ({ page, go }) => {
  await go(6000);
  assert.ok(!(await open(page)), 'not in a second browser');
}, { seed: docs });

const notNowBackSkip = () => run(async ({ page, T, go }) => {
  await go(3000);
  await press(page, go, 'Not now, show me later');
  assert.ok(!(await open(page)));
  await go(10000);
  assert.ok(!(await open(page)), 'not again in the same opening');
  assert.deepStrictEqual((await wrote(page)).filter(id => id === '_tour'), []);
  await reload(page, go);
  assert.ok(await open(page), 'comes back at the next opening');
  assert.strictEqual(await title(page), "What's new: Morrow Table, redesigned");
  await press(page, go, 'Start tour');
  await press(page, go, 'Next');
  const second = await title(page);
  await press(page, go, 'Next');
  await press(page, go, 'Back');
  assert.strictEqual(await title(page), second, 'Back');
  await press(page, go, 'Back');
  await press(page, go, 'Back');
  assert.strictEqual(await title(page), "What's new: Morrow Table, redesigned", 'Back leads to the start card');
  await press(page, go, 'Skip');
  assert.ok(!(await open(page)));
  assert.deepStrictEqual((await docsOf(page))._tour, { seen: ['2027-01-l', '2027-01-k', '2027-01-j', '2027-01-h', '2027-01-g', '2027-01-f', '2027-01-e', '2027-01-d', '2027-01-c', '2027-01-b', '2027-01-a', '2026-12-a'] });
  await reload(page, go);
  assert.ok(!(await open(page)), 'skipped counts as seen');
});

const resume = () => run(async ({ page, T, go }) => {
  await go(5000);
  await press(page, go, 'Start tour');
  await key(page, go, "ArrowRight");
  const at = [await text(page, 'tourN'), await title(page)];
  assert.strictEqual(await tabNow(T), 'life');
  await reload(page, go);
  assert.ok(await open(page));
  assert.deepStrictEqual([await text(page, 'tourN'), await title(page)], at, 'continues at the same step');
  await key(page, go, 'Escape');
  assert.strictEqual(await tabNow(T), 'aufgaben', 'back to the tab the user was on');
}, { hash: '#tasks' });

const writeFails = () => run(async ({ page, go }) => {
  await go(3000);
  await page.evaluate(() => { window.__dbFail = (op, id) => id === '_tour'; });
  await press(page, go, 'Skip');
  await go(1000);
  assert.strictEqual((await docsOf(page))._tour, undefined);
  assert.deepStrictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('todo-tour-seen'))), ['2027-01-l', '2027-01-k', '2027-01-j', '2027-01-h', '2027-01-g', '2027-01-f', '2027-01-e', '2027-01-d', '2027-01-c', '2027-01-b', '2027-01-a', '2026-12-a']);
  await reload(page, go);
  assert.ok(!(await open(page)), 'this device remembers');
});

const reopen = () => app(seed, async ({ page, T, go }) => {
  await go(3000);
  await page.click('#tabs [data-tab="time"]');
  await go(500);
  await page.click('#tvw [data-v="archive"]');
  await go(5000);
  const before = await wrote(page);
  await page.click('#setM > summary');
  await page.click('[data-set="tour"]');
  await go(500);
  assert.ok(await open(page), 'reopened from the gear');
  while (await tabNow(T) !== 'time' || (await title(page)) !== 'Three ways to stop') await key(page, go, 'ArrowRight');
  await key(page, go, "ArrowRight");
  assert.strictEqual(await T('tlView'), 'day');
  await key(page, go, 'Escape');
  assert.ok(!(await open(page)));
  assert.strictEqual(await T('tab'), 'time');
  assert.strictEqual(await T('tlView'), 'archive', 'back to the Time sub-view');
  assert.deepStrictEqual(await wrote(page), before, 'already seen: nothing written');
}, { events });

const newUser = () => run(async ({ page, T, go }) => {
  await go(8000);
  assert.ok(!(await open(page)), 'no tour for a new user');
  assert.strictEqual((await docsOf(page))._tour, undefined);
  await page.click('#setM > summary');
  await page.click('[data-set="tour"]');
  await go(500);
  await press(page, go, 'Start tour');
  const n = await T(STEPS);
  for (let i = 0; i < n; i++) await key(page, go, 'Enter');
  await press(page, go, 'Done');
  assert.deepStrictEqual((await wrote(page)).filter(id => id === '_tour'), []);
}, { seed: {} });

const onlyTimeEntries = () => run(async ({ page, go }) => {
  await go(4000);
  assert.ok(await open(page), 'a time entry alone makes an existing user');
}, { seed: { _tl_1: seed._tl_1 } });

const severalReleases = () => run(async ({ page, T, go }) => {
  await T(`RELEASES.unshift({ id: "2027-02-a", title: "Newer", steps: [{ title: "Newest step", text: "x",
    art: "filter" }], changes: { new: ["A newer thing."], fixed: [], inside: [] } })`);
  await page.evaluate(() => window.__emit());
  await go(4000);
  assert.strictEqual(await title(page), 'Newer');
  await press(page, go, 'Start tour');
  assert.strictEqual(await title(page), 'Newest step', 'newest first, in one tour');
  const n = await T(STEPS);
  assert.strictEqual(await text(page, 'tourN'), '1 of ' + (n + 1));
  for (let i = 0; i < n; i++) await key(page, go, 'ArrowRight');
  assert.ok((await text(page, 'tourList')).indexOf('A newer thing.') < (await text(page, 'tourList')).indexOf('slot'));
  await press(page, go, 'Done');
  assert.deepStrictEqual((await docsOf(page))._tour.seen.sort(), ['2026-12-a', '2027-01-a', '2027-01-b', '2027-01-c', '2027-01-d', '2027-01-e', '2027-01-f', '2027-01-g', '2027-01-h', '2027-01-j', '2027-01-k', '2027-01-l', '2027-02-a']);
}, { dbHold: true });

/* highlight on the target, card inside the window and beside the target when there is room */
const measure = page => page.evaluate(() => {
  const box = el => { const r = el.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const step = window.T('tour.steps[tour.i]');
  if (!step) return { card: box(document.getElementById('tourCard')), vw: innerWidth, vh: innerHeight };
  const found = (step.targets || []).map(s => [s, document.querySelector(s)]);
  const shown = found.find(([, el]) => el && el.getClientRects().length && el.getBoundingClientRect().width > 0);
  const spot = document.getElementById('tourSpot');
  return { card: box(document.getElementById('tourCard')), vw: innerWidth, vh: innerHeight,
    missing: found.filter(([, el]) => !el).map(([s]) => s), targets: (step.targets || []).length,
    target: shown ? box(shown[1]) : null, spot: spot.classList.contains('none') ? null : box(spot),
    art: step.art ? !!window.T('TOUR_ART')[step.art] : null, words: step.text.split(/[.!?](\s|$)/).length };
});
function checkPlaces(m, where) {
  const c = m.card;
  assert.ok(c.l >= 0 && c.t >= 0 && c.r <= m.vw + 1 && c.b <= m.vh + 1, where + ': card inside ' + JSON.stringify(c));
  if (!m.target) return;
  const t = m.target;
  for (const k of ['l', 't', 'w', 'h'])
    assert.ok(Math.abs(m.spot[k] - t[k]) <= 2, where + ': highlight ' + k + ' ' + m.spot[k] + ' vs ' + t[k]);
  const gaps = 45; // its distance to the target and to the edge, and a scrollbar
  const room = t.l - gaps >= c.w || m.vw - t.r - gaps >= c.w || t.t - gaps >= c.h || m.vh - t.b - gaps >= c.h;
  const over = c.l < t.r && c.r > t.l && c.t < t.b && c.b > t.t;
  assert.ok(!room || !over, where + ': card covers the target');
}
const places = (viewport, colorScheme) => run(async ({ page, T, go }) => {
  await go(4000);
  checkPlaces(await measure(page), 'start');
  await press(page, go, 'Start tour');
  const n = await T(STEPS);
  for (let i = 0; i < n; i++) {
    const m = await measure(page), where = viewport.width + ' step ' + (i + 1);
    assert.deepStrictEqual(m.missing, [], where + ': a target selector matches nothing');
    assert.ok(m.targets || m.art, where + ': needs a target or a picture');
    if (m.targets) assert.ok(m.target && m.spot, where + ': no target on screen');
    assert.notStrictEqual(m.art, false, where + ': unknown picture');
    checkPlaces(m, where);
    await key(page, go, 'ArrowRight');
  }
  checkPlaces(await measure(page), 'list');
  const bg = await page.$eval('#tourCard', e => getComputedStyle(e).backgroundColor);
  assert.strictEqual(bg, colorScheme === 'dark' ? 'rgb(15, 21, 27)' : 'rgb(255, 255, 255)');
}, { viewport, colorScheme });

const redrawAndDialog = () => run(async ({ page, T, go }) => {
  await go(4000);
  await press(page, go, 'Start tour');
  checkPlaces(await measure(page), 'before');
  await page.evaluate(d => { window.__docs.set('new1', d); window.__emit(); },
    task('Urgent extra', 'Uni', '2026-12-19'));
  await go(1000);
  checkPlaces(await measure(page), 'after data arrived');
  const at = await text(page, 'tourN');
  await T('openForm()');
  await go(500);
  assert.ok(!(await open(page)), 'steps aside for a dialog of the app');
  await page.evaluate(() => document.getElementById('dlg').close());
  await go(500);
  assert.ok(await open(page));
  assert.strictEqual(await text(page, 'tourN'), at);
  checkPlaces(await measure(page), 'after the dialog');
});

const midnight = () => run(async ({ page, T, go }) => {
  await go(4000);
  await press(page, go, 'Start tour');
  for (let i = 0; i < 7; i++) await key(page, go, 'ArrowRight');
  await go(90000);
  assert.ok(await open(page));
  checkPlaces(await measure(page), 'after midnight');
}, { now: '2026-12-22T23:59:00+01:00' });

const keyboard = () => run(async ({ page, T, go }) => {
  await go(4000);
  assert.strictEqual(await page.getAttribute('#tourDlg', 'aria-labelledby'), 'tourH');
  await key(page, go, 'Enter');
  assert.ok((await text(page, 'tourLive')).startsWith('Step 1 of '), 'announced');
  for (const k of ['n', '2', 'w', '/', 'f', 'Control+f']) await key(page, go, k);
  assert.strictEqual(await T('tab'), 'food');
  assert.strictEqual(await T('!!tlTimer'), false);
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll('dialog[open]').length), 1);
  for (let i = 0; i < 6; i++) {
    await key(page, go, i % 2 ? 'Shift+Tab' : 'Tab');
    await key(page, go, 'Tab');
    assert.ok(await page.evaluate(() => !!document.activeElement.closest('#tourCard')), 'focus stays in the card');
  }
  await key(page, go, 'ArrowRight');
  assert.ok((await text(page, 'tourN')).startsWith('2 of'));
  await key(page, go, 'ArrowLeft');
  assert.ok((await text(page, 'tourN')).startsWith('1 of'));
  await key(page, go, 'Escape');
  assert.ok(!(await open(page)), 'Esc skips');
  assert.deepStrictEqual((await docsOf(page))._tour, { seen: ['2027-01-l', '2027-01-k', '2027-01-j', '2027-01-h', '2027-01-g', '2027-01-f', '2027-01-e', '2027-01-d', '2027-01-c', '2027-01-b', '2027-01-a', '2026-12-a'] });
});

const reducedMotion = () => run(async ({ page, go }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await go(4000);
  assert.strictEqual(await page.$eval('#tourCard', e => getComputedStyle(e).animationName), 'none');
});

const waits = () => run(async ({ page, go }) => {
  await page.focus('#aiq');
  await page.evaluate(() => window.__emit());
  await go(8000);
  assert.ok(!(await open(page)), 'not while typing');
  await page.evaluate(() => document.activeElement.blur());
  await go(1000);
  assert.ok(await open(page));
}, { dbHold: true });

const phone = () => run(async ({ page, go }) => {
  await go(8000);
  assert.ok(!(await open(page)), 'no tour on a phone');
  assert.deepStrictEqual((await wrote(page)).filter(id => id === '_tour'), []);
  assert.strictEqual(await page.$eval('[data-set="tour"]', e => getComputedStyle(e).display), 'none');
}, { viewport: { width: 390, height: 844 } });

module.exports = { places };
// f7-places.test.js runs every step at three window sizes: both together take too long for one file on GitHub
if (require.main === module) (async () => {
  const base = await settled();
  await secondBrowser(await onceAfterUpdate(base));
  await notNowBackSkip();
  await resume();
  await writeFails();
  await reopen();
  await newUser();
  await onlyTimeEntries();
  await severalReleases();
  await redrawAndDialog();
  await midnight();
  await keyboard();
  await reducedMotion();
  await waits();
  await phone();
  console.log('ok f7');
})().catch(app.die);
