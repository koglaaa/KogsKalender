// Time and Projects: fitted working hours, running time named, legend, New project.
const app = require('./harness.js'), assert = require('assert');
app({}, async ({ page, go, T }) => {
  await go(1500);
  await T(`(wsOpen('#time'),0)`);
  await go(1500);
  const t = await page.evaluate(() => {
    const sc = document.querySelector('#time .tlScroll');
    return {
      over: getComputedStyle(sc).overflowX,
      worked: document.querySelector('#time .kpi:nth-child(2)').innerText,
      diff: document.querySelector('#time .kpi:nth-child(3) span').innerText,
      legend: document.querySelector('#time .tlLeg').innerText,
      axis: [...document.querySelectorAll('#time .tlH')].filter(h => ['07:00', '22:00'].includes(h.textContent))
        .map(h => h.getBoundingClientRect()).map(r => [r.left, r.right]),
      box: sc.getBoundingClientRect().toJSON(),
    };
  });
  assert.strictEqual(t.over, 'clip');
  assert.ok(t.axis[0][0] >= t.box.left - 1 && t.axis[1][1] <= t.box.right + 1, '07:00 and 22:00 are in view ' + JSON.stringify(t));
  assert.match(t.worked, /incl\. 35m running/);
  assert.strictEqual(t.diff, 'Difference');
  assert.ok(!/Early|Carried|Moved|Late/.test(t.legend), 'only what is on screen: ' + t.legend);
  await T(`(wsOpen('#projects'),0)`);
  await go(1500);
  assert.strictEqual(await page.locator('#list .dkbar .dkgrp').count(), 0, 'nothing to group without projects');
  await page.click('#list .empty [data-dknewproj]');
  await go(300);
  assert.ok(await page.locator('#dlg #fSubs').isVisible(), 'the form opens with the parts field');
}, { preview: true, now: '2026-12-25T14:35:00+01:00', viewport: { width: 1366, height: 768 } }).catch(app.die);
