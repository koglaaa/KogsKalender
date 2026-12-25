// Forms after the review of 25.12.2026: a day that does not exist is not saved as another one, typed text needs a second
// Escape, cents stay, the running task is not offered again, and a click by keyboard keeps its place. Made-up data only.
const assert = require('assert'), app = require('./harness.js'), { spring } = require('./life-seed.js');

app(structuredClone(spring.docs), async ({ page, go, T, docs }) => {
  const el = (id, f) => page.evaluate(([i, code]) => { const e = document.getElementById(i); return new Function('e', 'return ' + code)(e); }, [id, f]);
  await go(1000);
  await T('(openForm(),0)'); await go(200);
  await page.fill('#fTitle', 'Made-up task');
  await page.locator('#dlg .eud').first().fill('31.4.2027');
  await page.click('#fSave'); await go(500);
  assert.ok(await el('dlg', 'e.open'), 'the form stays open');
  assert.match(await page.evaluate(() => document.activeElement.validationMessage), /day that exists/);
  await page.keyboard.press('Escape'); await go(100);
  assert.ok(await el('dlg', 'e.open'), 'the first Escape warns');
  assert.match(await el('dlg', 'e.innerText'), /Not saved yet/);
  await page.keyboard.press('Escape'); await go(100);
  assert.ok(!await el('dlg', 'e.open'), 'the second closes');
  await T('(openForm(),0)'); await go(200);
  assert.ok(!/Not saved yet/.test(await el('dlg', 'e.innerText')));
  await page.fill('#fTitle', 'Made-up task');
  await page.locator('#dlg .eud').first().fill('30.4.2027');
  await page.click('#fSave'); await go(800);
  assert.deepStrictEqual(Object.values(await docs()).filter(d => d.title === 'Made-up task').map(d => d.due), ['2027-04-30']);

  await T('(wsSave({money:true}),wsOpen("#ledger"),0)'); await go(1000);
  await page.locator('#wl_savings .tb.pri').click(); await go(200);
  await page.fill('#lfV', '12.5');
  const day = page.locator('#lfPop .eud');
  await day.fill('31.4.2027'); await day.press('Enter'); await go(400);
  assert.ok(await el('lfPop', '!!e'), 'nothing is booked on another day');
  await day.fill('30.3.2027'); await day.press('Enter'); await go(800);
  assert.match(await el('tMsg', 'e.textContent'), /\+€12\.50, Tue 30\.3\./);

  await T('(wsOpen("#insights"),0)'); await go(800);
  const first = page.locator('.ivR .ivA button').first();
  assert.equal(await first.innerText(), 'Yes', 'Yes before No, as on Today');
  await first.focus(); await page.keyboard.press('Enter'); await go(300); await page.waitForTimeout(150); await go(800);
  assert.ok(await page.evaluate(() => !!document.activeElement.closest('#ivBox')), 'the focus stays in the list');

  await page.keyboard.press('Escape'); await T('(wsOpen("#today"),0)'); await go(500);
  const task = await page.locator('.hmTk .nm').first().innerText();
  await page.locator('.hmTk [data-do=start]').first().click(); await go(6e5);
  assert.match(await page.locator('.hmNow').innerText(), new RegExp(task + '[^]*Pause'));
}, { now: spring.now, events: structuredClone(spring.events), viewport: { width: 1440, height: 900 } }).then(() => console.log('ok rev-forms'), app.die);
