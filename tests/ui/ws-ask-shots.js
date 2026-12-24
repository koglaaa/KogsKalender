// Screenshots of the assistant with made-up data. Run: node tests/ui/ws-ask-shots.js <outdir>
const fs = require('fs'), path = require('path');
const app = require('./harness.js'), { spring } = require('./life-seed.js');

const out = process.argv[2];
if (!out) { console.error('usage: node tests/ui/ws-ask-shots.js <outdir>'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const block = (type, d, h, m, min, more) => {
  const two = n => String(n).padStart(2, '0'), at = x => `${d}T${two(Math.floor(x / 60))}:${two(x % 60)}`;
  return { type, start: at(h * 60 + m), end: at(h * 60 + m + min), ...more };
};
const first = [block('session', '2027-04-02', 14, 0, 60, { goalId: 'gym' }), block('session', '2027-04-04', 11, 0, 60, { goalId: 'gym' })];
const second = [block('block', '2027-04-02', 10, 0, 90, { taskId: 'a' }), block('event', '2027-04-02', 15, 30, 60, { name: 'Coffee with a friend', cat: 'Privat', place: 'City café' }),
  { type: 'task', name: 'Return the library books', cat: 'Privat', due: '2027-04-06', effort: 30 }, { type: 'buy', items: [{ n: 'Oats', q: 500, u: 'g' }, { n: 'Lentils', q: 250, u: 'g' }] }];
const run = (name, colorScheme, viewport) => app(structuredClone(spring.docs), async ({ page, go, T }) => {
  const shot = async label => { await go(500); await page.screenshot({ path: path.join(out, `${name}-${label}.png`), animations: 'disabled' }); };
  await go(1000);
  await page.evaluate(() => {
    const use = window.claude.use;
    const sample = async (input, opts) => {
      for (const [n, x] of window.__reply.tools) await opts.tools.find(t => t.name === n).execute(x);
      return { text: window.__reply.text };
    };
    window.claude.use = async k => k === 'sample' ? sample : use(k);
  });
  await T('setTab("assistant")'); await go(1000); await shot('start');
  const ask = async (q, text, tools) => {
    await page.evaluate(r => { window.__reply = r; }, { text, tools });
    await page.fill('#waQ', q); await page.press('#waQ', 'Enter'); await go(3000);
  };
  const days = { from: '2027-04-01', to: '2027-04-04' };
  await ask('Plan two gym sessions this week', 'I propose **two sessions** of one hour each:\n\n- Fri 2.4. 14:00, before the lesson\n- Sun 4.4. 11:00\n\nSaturday already has one at 10:00.',
    [['calendar_free_time', days], ['goals_get', {}], ['propose', { actions: first }]]);
  await shot('first'); await page.click('[data-lf="waAdd"]'); await go(5000);
  await ask('And what else has to be done until Tuesday?', 'The worksheet is due tomorrow, so it comes first. The library books have no time yet, a reminder is enough.\n\nThe coffee runs into your lesson at 16:00. Choose another time if you want to keep it.',
    [['tasks_list', {}], ['calendar_get_days', days], ['propose', { actions: second }]]);
  await shot('talk');
  await page.click('[data-lf="waEdit"] >> nth=1'); await shot('edit');
}, { now: spring.now, events: structuredClone(spring.events), colorScheme, viewport });
(async () => {
  await run('light', 'light', { width: 1440, height: 900 });
  await run('dark', 'dark', { width: 1100, height: 720 });
})().catch(app.die);
