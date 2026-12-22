// B20: a block must never be created without its task, or twice on a retry.
const assert = require('assert'), app = require('./harness.js');
const { aiAdd, todo } = require('./util.js');

const eventCount = page => page.evaluate(() => Object.values(window.__events).flat().length);
const tasks = d => Object.values(d).filter(x => x.title);

(async () => {
  // quick add without an event id: the task is saved without a block, and says so
  await app({}, async ({ page, T, go, docs }) => {
    await T("mcp.callTool=(c=>async(s,t,a)=>{const r=await c(s,t,a);return t==='create_event'?{payload:{}}:r})" +
      '(mcp.callTool)');
    await T("qa={day:'2026-12-28',startMin:540,dur:60,cat:'Uni',kind:'task',el:document.createElement('div')};" +
      "qa.el.innerHTML='<input class=qat value=Quick>';saveQA()");
    await go(1500);
    const t = tasks(await docs());
    assert.equal(t.length, 1, 'the task is saved');
    assert.equal(t[0].plan, undefined);
    assert.match(await page.locator('#tMsg').innerText(), /could not be linked/);
  });

  // Add with AI: the link write fails, the second try only saves the link
  await app({}, async ({ page, T, go, docs }) => {
    await aiAdd(page, T, go, [todo('Linked later', { block: ['2026-12-28T09:00', '2026-12-28T10:00'] })]);
    await page.evaluate(() => { window.__dbFail = op => op === 'update'; });
    await page.click('#aiSave'); await go(1500);
    assert.equal(await eventCount(page), 1);
    await page.evaluate(() => { window.__dbFail = () => false; });
    await page.click('#aiSave'); await go(1500);
    assert.equal(await eventCount(page), 1, 'no second event');
    const t = tasks(await docs());
    assert.equal(t.length, 1, 'no second task');
    assert.ok(t[0].plan.eventId);
  });
})().catch(app.die);
