// Every tab opens without a page error, light and dark, with tasks, events and logged time.
const assert = require('assert'), app = require('./harness.js'), { seed, events } = require('./seed.js');

const run = colorScheme => app(seed, async ({ page, go }) => {
  const tab = async name => { await page.click(`#tabs [data-tab="${name}"]`); await go(); };
  const text = sel => page.locator(sel).innerText();
  assert.match(await text('#plan'), /Grade practice quiz/, 'Overview shows the planned task');
  assert.match(await text('#plan'), /Sample lesson/, 'Overview shows a calendar event');
  await tab('aufgaben');
  assert.match(await text('#list'), /Prepare sample worksheet/, 'Tasks lists an open task');
  await tab('time');
  assert.match(await text('#time'), /Read chapter three/, 'Time day view shows a logged session');
  await page.click('#time [data-tlgo="view"][data-v="archive"]');
  await go(1000);
  assert.match(await text('#time h2'), /Archive/, 'Time archive view opens');
  assert.match(await text('#time'), /2026/, 'Time archive view lists periods');
  await tab('plan');
  assert.match(await text('#plan'), /Grade practice quiz/, 'Overview opens again');
  const dark = await page.evaluate(() => getComputedStyle(document.body).backgroundColor !== 'rgb(255, 255, 255)');
  assert.equal(dark, colorScheme === 'dark', 'colour scheme applied');
}, { events, colorScheme });

(async () => { await run('light'); await run('dark'); })().catch(app.die);
