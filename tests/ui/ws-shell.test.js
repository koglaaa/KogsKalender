// The sidebar and Today: pages, folding, switching it off, masked money, card settings, the phone. Made-up data only.
// Run: node tests/ui/ws-shell.test.js
const assert = require('assert'), app = require('./harness.js');

app({}, async ({ page, T, go, docs }) => {
  const see = async () => { await page.waitForTimeout(100); await go(600); };
  const click = async sel => { await page.click(sel); await see(); };
  const shown = sel => page.locator(sel).first().isVisible();
  const current = () => page.locator('#wsNav [aria-current]').innerText();

  assert.strictEqual(await T('tab'), 'plan', 'a new user starts where the app always started');
  assert.match(await current(), /\bPlan$/);
  assert.ok(await shown('header'));
  await click('#wsNav [data-to="today"]');
  assert.strictEqual(await T('tab'), 'today');
  assert.ok(!(await shown('header')) && await shown('#wsAgenda') && await shown('.hmCol'));
  await click('#wsNav [data-to="train"]');
  assert.match(await current(), /\bTrain$/);
  await click('#wsNav [data-to="today"]');

  // back to the calendar: the last tab, with the marker measured in a visible header
  await page.evaluate(() => setTab('aufgaben')); await see();
  await click('#wsNav [data-to="today"]');
  await click('#wsNav [data-to="calendar"]');
  assert.strictEqual(await T('tab'), 'aufgaben', 'a product opens where it was left');
  await click('#wsNav [data-to="calendar"]');
  assert.strictEqual(await T('tab'), 'plan', 'a second click leads to its overview');

  // cards: hidden, stored in _ws
  await click('#wsNav [data-to="today"]');
  await click('#wsNav [data-lf="wsSettings"]');
  await click('#wsSt_today'); await click('#wsC_agenda');
  assert.ok(!(await shown('#wsAgenda')));
  const set = (await docs())._ws;
  assert.strictEqual(set.cards.agenda, false);
  assert.ok(!('title' in set), 'never a task for older versions');

  // money: masked until asked for
  assert.strictEqual(await T('wsSet().money'), false);
  await click('#wsMoney');
  assert.strictEqual((await docs())._ws.money, true);

  await T('$("wsSetDlg").close()');

  // Ledger is a page of its own: the empty page leads to a first goal
  await click('#wsNav [data-to="ledger"]');
  assert.strictEqual(await T('tab'), 'ledger');
  await click('[data-lf="wlNew"][data-kind="total"]');
  assert.strictEqual(await T('lfForm.goal.area + lfForm.goal.kind'), 'financetotal');
  await T('$("lfGoalDlg").close()');

  // Utility: one tool, and without the installed app the button says why it cannot open it
  await click('#wsNav [data-to="utility"]');
  assert.ok(await page.locator('[data-lf="wuOpen"]').isDisabled());
  assert.match(await page.locator('#wuConv').innerText(), /installed Morrow app/);
  // in the installed app it starts the program and nothing else
  await page.evaluate(() => { window.__run = []; T(`PRIVATE.converter = "X:/Tools/Converter"`);
    window.__dk = { childProcess: { spawn: (c, a) => { window.__run.push([c, a]); return { on: (e, f) => e === 'exit' && setTimeout(() => f(0), 5) }; } }, fs: { exists: async () => true } }; });
  await T('wuInit(window.__dk)'); await see();
  await click('[data-lf="wuOpen"]');
  assert.deepStrictEqual(await T('window.__run'), [['wscript.exe', ['X:\\Tools\\Converter\\Launch-MarkItDown.vbs']]]);
  assert.match(await page.locator('#wuConv').innerText(), /open in its own window/);
  // no product leads out of the app
  assert.strictEqual(await page.locator('#wsNav a[href]').count(), 0);
  await click('#wsNav [data-lf="wsSettings"]');

  // off: the app looks as before, the menu brings it back
  await click('#wsSt_look'); await click('#wsOffC');
  assert.ok(!(await shown('#wsNav')) && await shown('header'));
  assert.strictEqual(await T('tab'), 'plan');
  await T('setTab("today")'); await see();
  assert.strictEqual(await T('tab'), 'plan', 'no way to the pages without the sidebar');
  await click('#setM summary');
  await click('#wsShow');
  assert.ok(await shown('#wsNav'));

  // folding stays on this device
  await click('[data-lf="wsFold"]');
  assert.ok(await T('document.documentElement.classList.contains("wsSlim")'));
  assert.strictEqual(await T('localStorage.getItem("todo-ws-fold")'), '1');

  // a phone gets the same pages with the bar at the bottom (more in ws-phone.test.js)
  await T('setTab("today")'); await see();
  await page.setViewportSize({ width: 390, height: 800 });
  await T('render()'); await see();
  assert.strictEqual(await page.locator('#wsNav .wsBi').count(), 5);
  assert.strictEqual(await T('tab'), 'today');
  console.log('ok ws-shell');
}).catch(app.die);
