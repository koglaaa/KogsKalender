// Independent review, data and security: nothing foreign runs, nothing is overwritten, lost or given away.
// Run: node tests/ui/rev-data.test.js [test name]
const assert = require('assert'), app = require('./harness.js');
const { seed, events, at, iso, task } = require('./seed.js'), { spring } = require('./life-seed.js');

const tests = {};
const winter = (fn, { docs = {}, ...extra } = {}) => app({ ...structuredClone(seed), ...docs }, fn, { events: structuredClone(events), ...extra });
const inSpring = (fn, { docs = {}, ...extra } = {}) =>
  app({ ...structuredClone(spring.docs), ...docs }, fn, { now: spring.now, events: structuredClone(spring.events), ...extra });
const toast = page => page.locator('#tMsg').innerText();
/* another device changes a document: this window hears of it (now) or not yet */
const elsewhere = (page, id, fields, now = true) => page.evaluate(([i, f, n]) => {
  window.__docs.set(i, { ...window.__docs.get(i), ...f });
  if (n) window.__emit();
}, [id, fields, now]);
/* calendar calls of this tool wait until free() is called */
const hold = (page, tool) => page.evaluate(t => {
  const use = window.claude.use, gate = new Promise(r => { window.__free = r; });
  window.claude.use = async k => {
    const m = await use(k);
    return k !== 'mcp' ? m : { ...m, callTool: async (s, name, a, o) => { if (name === t) await gate; return m.callTool(s, name, a, o); } };
  };
  return window.T('mcp=null;window.claude.use("mcp").then(m=>{mcp=m})') && null;
}, tool);
const free = page => page.evaluate(() => window.__free());

/* D01: the description of an invitation comes from outside and must stay text */
tests.html = () => winter(async ({ page, T, go }) => {
  await go(500);
  await page.evaluate(() => {
    window.T(`evs.Uni.find(e=>e.id==='ev-1').description='Room 4<br>second <img src="nothing:" onerror="window.__ran=1"><b>line</b>'`);
  });
  await T('openEvDetails("Uni","ev-1")');
  assert.equal(await page.locator('.ddn').innerText(), 'Room 4\nsecond line');
  await T('$("ddlg").close();openEvEdit("Uni","ev-1")');
  assert.equal(await page.inputValue('#eNote'), 'Room 4\nsecond line');
  await new Promise(r => setTimeout(r, 300));
  assert.equal(await page.evaluate(() => window.__ran), undefined, 'code from an event was run');
});

(async () => {
  const only = process.argv[2];
  for (const [name, fn] of Object.entries(tests)) {
    if (only && name !== only) continue;
    await fn();
    console.log('ok ' + name);
  }
})().catch(app.die);
