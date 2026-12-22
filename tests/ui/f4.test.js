// F4 + B7: working hours per day in Settings, used for "Outside hours" and for the slot finder.
const assert = require('assert'), app = require('./harness.js'), { task, entry } = require('./seed.js');

const old = { d0: 8, d1: 20, w0: 10, w1: 18, wmax: 180, daycap: 180 };
// Friday 18.12. 09-10 (inside), Saturday 19.12. 11-13 (outside), Monday 21.12. 19:30-21:00 (60 outside)
const seed = { a: task('Task one', 'Uni', '2026-12-30'), _settings: { hours: { ...old, later: 'keep' }, other: 1 },
  _tl_1: entry(18, 9, 0, 10, 0, 'a', 'Task one'), _tl_2: entry(19, 11, 0, 13, 0, 'a', 'Task one'),
  _tl_3: entry(21, 19, 30, 21, 0, 'a', 'Task one') };
const open = async (T, go) => { await T("$('hrsB').click()"); await go(); };
const save = async (page, go) => { await page.click('#whSave'); await go(); };
const outside = list => `tlFmt(tlOutside([...tlMap.values()].filter(e=>${list})))`;
const slot = day => `(()=>{const d=new Date(2027,0,${day}),r=findSlot([],d,addDays(d,5),60);return r&&ymd(r[0])+' '+hm(r[0])})()`;

(async () => {
  await app(seed, async ({ page, T, go, docs }) => {
    // settings saved before the update
    assert.equal(await T(outside('true')), '3:00');
    await open(T, go);
    const on = () => page.$$eval('#whDays input[type=checkbox]', x => x.map(c => c.checked));
    assert.deepEqual(await on(), [true, true, true, true, true, false, false], 'Monday to Friday');
    assert.equal(await page.inputValue('#whDays [name=f1]'), '08:00');
    assert.equal(await page.inputValue('#whDays [name=t5]'), '20:00');

    // an impossible row is refused and nothing is saved
    await page.fill('#whDays [name=f2]', '21:00');
    await save(page, go);
    assert.equal(await page.locator('#whdlg').evaluate(d => d.open), true);
    assert.match(await page.locator('#whdlg .dlgErr').innerText(), /Tuesday: .*before/);
    assert.equal((await docs())._settings.hours.days, undefined);
    await page.fill('#whDays [name=f2]', '08:00');

    await page.fill('#whDays [name=f1]', '07:00');
    await page.click('#whCopy');
    assert.equal(await page.inputValue('#whDays [name=f5]'), '07:00');
    assert.equal(await page.inputValue('#whDays [name=f6]'), '08:00', 'days off stay as they are');
    await page.fill('#whDays [name=f1]', '08:00');
    await page.click('#whCopy');
    await page.uncheck('#whDays [name=on5]');
    await save(page, go);
    assert.equal(await page.locator('#whdlg').evaluate(d => d.open), false);
    const s = (await docs())._settings;
    assert.equal(s.other, 1, 'unknown fields survive');
    assert.equal(s.hours.later, 'keep');
    assert.deepEqual(s.hours.days.map(v => v.from), ['', '2026-12-22']);
    assert.equal(s.hours.days[1].days[5].on, false);
    assert.equal(await T(outside('true')), '3:00', 'old weeks keep their figures');
    // Friday 01.01.2027 is off now: the next working day is Monday
    assert.equal(await T(slot(1)), '2027-01-04 08:00');
    assert.equal(await T("dayWindow(new Date(2027,0,1)).work"), false);
    await T('tlArchSync()'); await go(1000);
    await T("tlView='archive';tlArchSel='y:2026';setTab('time');renderTime()"); await go(1000);
    const kpi = await page.locator('#time .kpi', { hasText: 'Outside hours' }).innerText();
    assert.match(kpi, /3:00/);
    assert.doesNotMatch(await page.locator('body').innerText(), /After 20:00/);
  });
  // a failed save keeps the dialog and the old hours
  await app(seed, async ({ page, T, go }) => {
    await open(T, go);
    await page.evaluate(() => { window.__dbFail = (op, id) => id === '_settings'; });
    await page.uncheck('#whDays [name=on5]');
    await save(page, go);
    assert.equal(await page.locator('#whdlg').evaluate(d => d.open), true);
    assert.equal(await T("dayWindow(new Date(2027,0,1)).work"), true);
  });
})().catch(app.die);
