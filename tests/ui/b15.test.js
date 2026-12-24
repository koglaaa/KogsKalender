// B15: on the Time tab, arrows and "t" move the visible day, not the hidden calendar week.
const assert = require('assert'), app = require('./harness.js'), { seed, events } = require('./seed.js');

(async () => {
  await app(seed, async ({ page, T, go }) => {
    await T("setTab('time')"); await go(1000);
    const day = () => T('ymd(tlDayD)'), week = () => T('ymd(anchor)');
    const press = async k => { await page.keyboard.press(k); await go(300); };
    const start = await week();
    await press('ArrowLeft'); await press('ArrowLeft');
    assert.equal(await day(), '2026-12-20');
    await press('ArrowRight');
    assert.equal(await day(), '2026-12-21');
    await press('t');
    assert.equal(await day(), '2026-12-22');
    assert.equal(await week(), start, 'the Overview week did not move');
    // the buttons use the same step
    await page.click('#time [data-tlday="-1"]'); await go(300);
    assert.equal(await day(), '2026-12-21');
    // on the Overview the arrows still move the week
    await T("setTab('plan')"); await go(500);
    await press('ArrowRight');
    assert.equal(await week(), '2026-12-29');
  }, { events });
})().catch(app.die);
