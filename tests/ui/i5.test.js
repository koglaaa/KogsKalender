// I5: the course filter and the signature line are in the Archive view and its print; the old hours window is gone.
const assert = require('assert'), app = require('./harness.js'), { at, entry, task } = require('./seed.js');
const { fakeDisk, files } = require('./util.js');

const block = { start: '2026-12-21T08:00:00+01:00', end: '2026-12-21T09:00:00+01:00', cal: 'u', eventId: 'ev-b' };
const seed = { a: task('Sample prep', 'Uni', '2026-12-30'), b: task('Sample other', 'Uni', '', { plan: block }),
  _tl_1: entry(21, 10, 0, 11, 0, 'a', 'Sample prep', { course: 'Alpha course' }),
  _tl_2: entry(21, 11, 0, 13, 0, 'a', 'Sample prep', { course: 'Beta course' }) };
const events = { u: [{ id: 'ev-b', summary: 'Sample other', start: { dateTime: block.start },
  end: { dateTime: block.end } }] };
const fakeDownloads = page => page.evaluate(() => {
  const use = window.claude.use;
  window.__saved = [];
  window.claude.use = async k => k === 'downloads' ? { save: async f => { window.__saved.push(f); } } : use(k);
});
const saved = page => page.evaluate(() => window.__saved.at(-1));

(async () => {
  await app(seed, async ({ page, T, go }) => {
    await fakeDownloads(page);
    await fakeDisk(page);
    await T('tlDiskSetup()'); await go(5000);
    await T("tlView='archive';tlArchSel='w:2026-W52';setTab('time');renderTime()"); await go(1000);
    assert.equal(await page.locator('#hrsdlg, #hrCsv, .hrt').count(), 0, 'the old hours window is gone');
    const report = () => page.locator('#time .arRep .pnb').innerText();
    const total = () => page.locator('#time .kpi', { hasText: 'Total' }).locator('b').innerText();
    assert.equal(await total(), '3:00');

    await page.locator('#arF').pressSequentially('alpha');
    await go(100);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'arF', 'typing keeps the field');
    assert.equal(await page.inputValue('#arF'), 'alpha');
    assert.equal(await total(), '1:00');
    assert.match(await report(), /Alpha course/);
    assert.doesNotMatch(await report(), /Beta course/);
    assert.match(await page.locator('#time [data-v="w:2026-W52"]').innerText(), /1:00/);

    await page.click('#time [data-tlgo="acsv"]'); await go();
    const csv = await saved(page);
    assert.match(csv.filename, /filtered/);
    assert.match(csv.data, /Alpha course/);
    assert.doesNotMatch(csv.data, /Beta course|Sample other/, 'no other course, no unrelated planned block');

    // files on the PC stay complete
    await T('tlSaveLogs()'); await go(1000);
    await page.evaluate(() => document.getElementById('savedlg').close());
    const disk = Object.entries(await files(page)).filter(([p]) => p.endsWith('.csv'));
    assert.equal(disk.length, 4);
    for (const [p, text] of disk) assert.match(text, /Beta course/, p);

    // print: report and signature line, no filter field or buttons
    assert.equal(await page.locator('#time .sig').isVisible(), false);
    await page.evaluate(() => document.body.classList.add('printArch'));
    await page.emulateMedia({ media: 'print' });
    assert.match(await page.locator('#time .sig').innerText(), /^Signature: _+\s+Date: _+$/);
    assert.match(await report(), /Only course or part containing .alpha./);
    for (const s of ['#arF', '#time [data-tlgo="acsv"]']) assert.equal(await page.locator(s).isVisible(), false, s);
    await page.pdf({ path: '/dev/null', format: 'A4' });
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => document.body.classList.remove('printArch'));

    // the year view is filtered too, and a filter without matches says so
    await T("tlArchSel='y:2026';renderTime()"); await go();
    assert.equal(await total(), '1:00');
    await page.fill('#arF', 'nothing like this'); await go(100);
    assert.match(await report(), /Nothing matches the filter/);
    await page.fill('#arF', ''); await go(100);
    assert.equal(await total(), '3:00');
    await page.click('#time [data-tlgo="acsv"]'); await go();
    const all = await saved(page);
    assert.doesNotMatch(all.filename, /filtered/);
    assert.match(all.data, /Sample other/);
  }, { events });
})().catch(app.die);
