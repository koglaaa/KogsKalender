// B4: a moved entry is not "deleted", and Restore keeps the link to the calendar event.
const assert = require('assert'), app = require('./harness.js'), { entry, at, event } = require('./seed.js');

const seed = {
  _tl_m: entry(9, 9, 0, 10, 0, '', 'Moved entry'),
  _tl_e: entry(9, 11, 0, 12, 0, '', 'Event entry',
    { eventKey: 'e:ev1', cat: 'Uni', blockKey: 'e:ev1', created: 12345 })
};
const gone = d => d._ar_w_2026_W50 || d['_ar_w_2026-W50'];
const openArchive = async (T, go) => {
  await T("tlView='archive';tlArchSel='w:2026-W50';setTab('time')");
  await T('tlArchSync().then(renderTime)'); await go(1000);
};

(async () => {
  await app(seed, async ({ page, T, go, docs }) => {
    await T('tlArchSync()'); await go(1000);
    assert.equal(gone(await docs()).entries.length, 2);

    // move one entry to the current week
    await T("openLog(null,'m',{})"); await go();
    await page.fill('#lDate', '2026-12-22');
    await page.click('#lSave'); await go(5000);
    await T('tlArchSync()'); await go(1000);
    let d = await docs();
    assert.deepEqual(gone(d).entries.map(e => e.id), ['e'], 'not listed in the old week any more');
    assert.deepEqual(d['_ar_w_2026-W52'].entries.map(e => [e.id, !!e.removed]), [['m', false]]);

    // delete the other one and restore it
    await T("openLog(null,'e',{})"); await go();
    await page.click('#lDel'); await go(5000);
    await T('tlArchSync()'); await openArchive(T, go);
    assert.ok(gone(await docs()).entries[0].removed, 'deleted entry is kept in the archive');
    await page.click('#time [data-tlgo="arestore"]'); await go();
    const r = (await docs())._tl_e;
    assert.deepEqual([r.eventKey, r.cat, r.blockKey, r.created], ['e:ev1', 'Uni', 'e:ev1', 12345]);

    // a stale Restore button for an entry that exists again does nothing
    await page.evaluate(() => { window.__docs.get('_tl_e').note = 'edited since'; window.__emit(); });
    await go();
    await T("(()=>{const b=document.createElement('button');b.dataset.tlgo='arestore';b.dataset.k='e';" +
      "tlArchAll().find(x=>x.id==='e').removed=1;document.getElementById('time').append(b);b.click()})()");
    await go();
    assert.equal((await docs())._tl_e.note, 'edited since');
    assert.match(await page.locator('#tMsg').innerText(), /This entry still exists/);
  }, { events: { u: [event('ev1', 'Event entry', 9, 11, 12)] } });
})().catch(app.die);
