// I3: the hours archive folder is a setting with a neutral default, an installation that used another folder
// keeps it, and the app never removes files on the computer.
const assert = require('assert'), fs = require('fs'), path = require('path'), app = require('./harness.js');
const { entry } = require('./seed.js');
const { fakeDisk, files } = require('./util.js');

const DEF = '~/Documents/KogsKalender/Hours archive', OLD = 'D:/work/repo/Hours archive';
const seed = { _tl_1: entry(21, 9, 0, 10, 0, '', 'Sample task') };
const EMPTY_ROOT = 'const PRIVATE_DISK_ROOT = "";';
const asPrivate = html => html.replace(EMPTY_ROOT, `const PRIVATE_DISK_ROOT = "${OLD}";`);
const WEEK = '/2026/2026-Q4/2026-12 December/2026-W52 (21.12.-27.12.).csv';
const setup = async (T, go) => { await T('tlDiskSetup()'); await go(5000); };
const trashed = page => page.evaluate(() => window.__trashed);
const disk = async (page, start = {}) => {
  await fakeDisk(page, start);
  await page.evaluate(() => {
    window.__trashed = [];
    window.__disk.shell.trashItem = async p => { window.__trashed.push(p); };
  });
};

(async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
  assert.ok(html.includes(EMPTY_ROOT), 'empty in the public code');
  assert.doesNotMatch(html, /[A-Z]:[/\\]{1,2}GitHub|trashItem/);

  await app(seed, async ({ page, T, go }) => {
    // files older versions made or moved to the Recycle Bin stay
    const extra = [DEF + '/README.txt', DEF + WEEK.replace('.csv', ' plan vs actual.csv'),
      DEF + WEEK.replace('.csv', ' raw.json')];
    await disk(page, Object.fromEntries(extra.map(p => [p, 'keep'])));
    await setup(T, go);
    assert.equal(await T('tlDisk.root'), DEF);
    await T('tlSaveLogs()'); await go(1000);
    await page.evaluate(() => document.getElementById('savedlg').close());
    await T('tlDisk.stale.add("_ar_w_2026-W52");localStorage.setItem("todo-arch-fmt-hours","0")');
    await setup(T, go);
    let now = await files(page);
    assert.match(now[DEF + WEEK], /Sample task/);
    for (const p of extra) assert.equal(now[p], 'keep', p);
    assert.deepEqual(await trashed(page), []);

    // the folder can be changed in the Archive view
    await T("tlView='archive';setTab('time');renderTime()"); await go();
    await page.click('#time [data-tlgo="diskroot"]');
    assert.equal(await page.inputValue('#rootIn'), '');
    await page.fill('#rootIn', 'somewhere');
    await page.click('#rootForm [type=submit]'); await go();
    assert.match(await page.locator('#rootdlg .dlgErr').innerText(), /full folder path/);
    await page.fill('#rootIn', 'E:\\Sheets\\Hours\\');
    await page.click('#rootForm [type=submit]'); await go(2000);
    assert.equal(await page.locator('#rootdlg').evaluate(d => d.open), false);
    now = await files(page);
    assert.match(now['E:/Sheets/Hours' + WEEK], /Sample task/, 'written to the new folder');
    assert.match(now[DEF + WEEK], /Sample task/, 'the old files stay');
    assert.match(await page.locator('#time .tlDisk').innerText(), /E:\\Sheets\\Hours/);
    assert.equal(await page.evaluate(() => localStorage.getItem('todo-arch-root')), 'E:/Sheets/Hours');
    await setup(T, go);
    assert.equal(await T('tlDisk.root'), 'E:/Sheets/Hours', 'remembered');
    // empty goes back to the standard folder
    await page.click('#time [data-tlgo="diskroot"]');
    await page.fill('#rootIn', '');
    await page.click('#rootForm [type=submit]'); await go(2000);
    assert.equal(await T('tlDisk.root'), DEF);
    assert.deepEqual(await trashed(page), []);
  });

  // a private copy: the folder used before stays, without any action
  await app(seed, async ({ page, T, go }) => {
    await disk(page);
    await page.evaluate(d => window.__disk.fs.mkdir(d), 'D:/work/repo');
    await page.evaluate(d => window.__disk.fs.mkdir(d), 'D:/work/repo/.git');
    await setup(T, go);
    assert.equal(await T('tlDisk.root'), OLD);
    assert.match((await files(page))[OLD + WEEK] || '', /Sample task/);
    assert.match((await files(page))['D:/work/repo/.gitignore'], /^Hours archive\/$/m);
  }, { edit: asPrivate });

  // the same copy on a computer without that folder uses the standard one
  await app(seed, async ({ page, T, go }) => {
    await disk(page);
    await setup(T, go);
    assert.equal(await T('tlDisk.root'), DEF);
  }, { edit: asPrivate });
})().catch(app.die);
