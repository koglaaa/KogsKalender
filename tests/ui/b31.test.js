// B31: a chosen weekend day gets a free slot, on a quarter hour.
const assert = require('assert'), app = require('./harness.js'), { seed, events } = require('./seed.js');

(async () => {
  await app(seed, async ({ T }) => {
    // 26.12.2026 is a Saturday; weekend planning 10:00-18:00, one block at most 3 h
    const slot = (min, opts, busy = '[]', from = "new Date('2026-12-22T14:00')") =>
      T(`(findSlot(${busy},${from},new Date('2027-01-02T00:00'),${min},${opts})||[]).map(pKey)`);
    const sat = "{day:'2026-12-26'}";
    assert.deepEqual(await slot(60, sat), ['2026-12-26T10:00', '2026-12-26T11:00']);
    assert.deepEqual(await slot(240, sat), ['2026-12-26T10:00', '2026-12-26T14:00'], 'no weekend limit');
    assert.deepEqual(await slot(60, '{}', '[]', "new Date('2026-12-26T10:07')"),
      ['2026-12-28T08:00', '2026-12-28T09:00'], 'working days still come first');
    assert.deepEqual(await slot(60, sat, '[]', "new Date('2026-12-26T10:07')"),
      ['2026-12-26T10:15', '2026-12-26T11:15']);
    assert.deepEqual(await slot(60, "{day:'2026-12-28',after:new Date('2026-12-28T10:07')}"),
      ['2026-12-28T10:15', '2026-12-28T11:15']);
    assert.deepEqual(await slot(60, sat, "[[new Date('2026-12-26T09:00'),new Date('2026-12-26T17:00')]]"), []);
  }, { events });
})().catch(app.die);
