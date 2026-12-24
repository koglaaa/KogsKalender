// Screenshots of Overview, Tasks and Time at 1440x900, light and dark, with made-up data.
// Run: node tests/ui/shots.js <outdir>
const fs = require('fs'), path = require('path');
const app = require('./harness.js'), { seed, events } = require('./seed.js');

const out = process.argv[2];
if (!out) { console.error('usage: node tests/ui/shots.js <outdir>'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

const shoot = colorScheme => app(seed, async ({ page, go }) => {
  for (const [tab, name] of [['plan', 'overview'], ['aufgaben', 'tasks'], ['time', 'time']]) {
    await page.click(`#tabs [data-tab="${tab}"]`);
    await go(1500);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: path.join(out, `${name}-${colorScheme}.png`), animations: 'disabled' });
  }
}, { events, colorScheme });

(async () => { await shoot('light'); await shoot('dark'); console.log('screenshots in ' + out); })().catch(app.die);
