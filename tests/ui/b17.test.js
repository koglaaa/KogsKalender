// B17: monthly tasks keep their day of month; the next copy has a fixed id, so two devices create only one.
const assert = require('assert'), app = require('./harness.js'), { task } = require('./seed.js');
const { reset } = require('./util.js');

const seed = { m: task('Monthly', 'Uni', '2027-01-31', { repeat: 'monthly' }),
  old: task('Old monthly', 'Uni', '2027-03-28', { repeat: 'monthly' }) };

(async () => {
  await app(seed, async ({ page, T, go, docs }) => {
    const open = async () => Object.entries(await docs()).filter(([, x]) => !x.done && x.title === 'Monthly');
    const finish = async id => { await T(`toggle('${id}')`); await go(1500); };
    const dues = [];
    let id = 'm';
    for (let i = 0; i < 4; i++) {
      await finish(id);
      const next = await open();
      assert.equal(next.length, 1);
      id = next[0][0]; dues.push(next[0][1].due);
    }
    assert.deepEqual(dues, ['2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
    // old monthly tasks without the stored day keep working
    await finish('old');
    assert.equal(Object.values(await docs()).find(x => !x.done && x.title === 'Old monthly').due, '2027-04-28');

    // a deadline or repeat the user changes replaces the stored day
    await T(`openForm('${id}')`); await go();
    await page.fill('#fDue', '2027-06-15'); await page.click('#fSave'); await go(1000);
    assert.ok(!(await docs())[id].repeatDom);
    await finish(id);
    [[id]] = await open();
    assert.equal((await docs())[id].due, '2027-07-15');
    await T(`put('${id}',{...bare(items.get('${id}')),repeat:'weekly'})`); await go(500);
    assert.ok(!(await docs())[id].repeatDom, 'changing the repeat resets it');

    // two devices finish the same task: the second sees the old task, the copy already exists
    await reset(page, go, seed);
    await finish('m');
    const [[first]] = await open();
    await page.evaluate(([copy, m]) => {
      window.__docs.set(copy, { ...window.__docs.get(copy), note: 'edited elsewhere' });
      window.__docs.set('m', m); window.__emit();
    }, [first, seed.m]);
    await go(1000);
    await finish('m');
    assert.deepEqual((await open()).map(([k]) => k), [first], 'one copy');
    assert.equal((await docs())[first].note, 'edited elsewhere', 'and it is left as it is');
    await page.click('#tUndo'); await go(1500);
    assert.ok((await docs())[first], 'Undo does not remove a copy this device did not create');

    // undo, then finish again: the same id is used again
    await reset(page, go, seed);
    await finish('m');
    await page.click('#tUndo'); await go(1500);
    assert.equal((await docs())[first], undefined);
    await finish('m');
    assert.deepEqual((await open()).map(([k]) => k), [first]);
  });
})().catch(app.die);
