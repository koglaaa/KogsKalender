// "Sample recipes" inside Morrow: the recipes of the example become the person's own, with their photos.
const assert = require('assert'), app = require('./harness.js');
app({}, async ({ page, T, go }) => {
  const dot = 'data:image/jpeg;base64,' + await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 40; c.getContext('2d').fillRect(0, 0, 40, 40); return c.toDataURL('image/jpeg').split(',')[1]; });
  await page.route('**/table/*.txt', r => { const f = r.request().url().split('/').pop(); const body = f === 'sample-recipes.txt' ? require('fs').readFileSync('table/sample-recipes.txt', 'utf8') : f === 'recipe-photos.txt' ? JSON.stringify(Object.fromEntries(JSON.parse(require('fs').readFileSync('table/sample-recipes.txt', 'utf8')).map(r => [r.name, dot]))) : null; return body ? r.fulfill({ body }) : r.continue(); });
  await T('setTab("food")'); const until = async (f, what) => { for (let i = 0; i < 100; i++) { if (await f().catch(() => false)) return; await go(150); await page.waitForTimeout(50); } throw new Error('did not happen: ' + what); };
  await until(async () => page.frames().length > 1, 'frame'); const t = page.frames().at(-1);
  await until(() => t.evaluate(() => !!window.App?.go), 'app'); await t.evaluate(() => App.go('#more/samples'));
  const n = () => t.evaluate(() => [Object.keys(Store.state.recipes).filter(i => i.startsWith('pv-')).length, Object.values(Store.state.media || {}).filter(m => m.kind === 'cover').length]);
  const press = name => t.getByRole('button', { name }).evaluate(b => b.click());
  await press('Add to my recipes');
  await until(async () => (await n()).join() === '30,30', 'recipes with photos');
  if (process.argv[2]) { await go(8000); await page.screenshot({ path: process.argv[2] }); }
  await press('Add to my recipes'); await go(600); assert.deepStrictEqual(await n(), [30, 30]); console.log('ok   30 recipes and photos, a second tap adds nothing');
  await press('Remove all 30'); await until(async () => (await n()).join() === '0,0', 'removed');
  await press('Add to my recipes'); await until(async () => (await n()).join() === '30,30', 'added again');
  console.log('ok   removed together and added again');
}, { persist: true }).then(() => console.log('ok ws-samples')).catch(app.die);
