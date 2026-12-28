/* ---- Workspace: Morrow Table, the whole app, on its page ----
   Morrow Table is an app of its own (repository KogsScanner). build.js puts a copy of it (src/table/app.html, see table.js)
   into the page as text; here it runs in a frame of its own beside the pages of the workspace, so it keeps its place while
   another page is open. The frame is sandboxed: it has no storage, no network and no access to this page. What it needs it
   asks for (host.js in Morrow Table):
     store     keeps one piece of its storage in this browser
     pictures, keep, forget   the pictures of recipes, in this browser
     sheet     reads or writes the Google Sheet, in the words of its Apps Script: {op: "get", rev} or {op: "put", base, data}
     summary   without a sheet: its data, for the card on Today and the recipes for Meals
     look      asks Open Food Facts; only the installed app can (curl)
     photos    ws-table-photo.js
     photo     {do, t, …}: where the app keeps its photos
     samples   the recipes of the example, with their photos
     file      a barcode or PDF reader from the folder table/, loaded when first needed
     save, copy, search
     at        which of its pages is open; the tabs above the frame (wtHeadHtml) and the address follow
     plan      a meal that was changed in Morrow Table, see ws-table-plan.js; water: a glass, one taken back or the target
     net, netOpen, netClose, netAllow   the way to the person's own database and Drive, see ws-net.js
     added     how many things came onto the shopping list
     cooked    a recipe was cooked: {recipeId, portions}
     answer    to wtAsk()
     open      "meals": back to Meal planning
   And it is told: plan (what Meal planning has for this week and the next one), go (open a page), theme, tabs (its own row of sections is not needed), stored, sheet, add, recipe (keep this recipe), ask.
     wtAsk("state" | "shop", arg) → its answer; rejects when none comes in time. Nothing counts as done before
     wtFood()       what is at home and on the list, as new as it is known; wtFreshFood() asks for it
   wtShow() is called by the page, wtPlace() with every redraw of the shell. */
const WT_KEY = /^kogsnutrition-[a-z0-9-]{1,60}$/;
const WT_DATA = "kogsnutrition-v1";
const WT_FILES = { barcode: ["barcode-1", "barcode-2"], pdf: ["pdf-1", "pdf-2"] };
const WT_LOOK = /^https:\/\/(world|search)\.openfoodfacts\.org\/[\w./?=&%,:+*-]+$/;
const WT_TABS = { nutrition: 400, "recipe-pictures": 900 };
const WT_CHUNK = 45000;
/* frame: the iframe; sheet: the sheet it was made for; hash: the page to open first; ready: it can be told something;
   later: what it is told as soon as it can */
let wtApp = { frame: null, sheet: "", hash: "", ready: false, later: [] };
let wtAt = wsReadHash(location.hash)?.page || "";
const wtMem = new Map();
/* the last summary from the frame itself; it is ahead of the sheet */
let wtLive = null;
const wtFood = () => {
  const stored = wsDoc("_wn");
  return wtLive && !(stored?.at > wtLive.at) ? wtLive : stored;
};
const wtFail = (code, text = "") => Object.assign(new Error(text || code), { code, text });

/* ---------- storage ---------- */
function wtStored() {
  const all = Object.fromEntries(wtMem);
  try {
    for (const k of Object.keys(localStorage)) if (WT_KEY.test(k)) all[k] = localStorage.getItem(k);
  } catch (e) {
    console.warn("storage", e);
  }
  if (dm?.table) all[WT_DATA] = dmTableIn(all[WT_DATA]);
  return all;
}
function wtStore({ k, v: said }) {
  if (!WT_KEY.test(k)) return;
  if (k === WT_DATA && said) dmTableKeep(said);
  const v = k === WT_DATA ? dmTableOut(said) : said;
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
    wtMem.delete(k);
  } catch (e) {
    console.error(e);
    wtMem.set(k, v);
    toast("This browser could not keep the change of Morrow Table. It is there until you close the page.");
  }
}
addEventListener("storage", (e) => {
  if (!pvOn && e.key && WT_KEY.test(e.key))
    wtSay({ say: "stored", k: e.key, v: e.key === WT_DATA ? dmTableIn(e.newValue) : e.newValue });
});
let wtDb = null;
const wtPics = () =>
  (wtDb ||= new Promise((yes, no) => {
    const r = indexedDB.open("morrow-table-pictures", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("p", { keyPath: "id" });
    r.onsuccess = () => yes(r.result);
    r.onerror = () => no(wtFail("blocked"));
  }));
async function wtPicWork(mode, run) {
  const db = await wtPics();
  return new Promise((yes, no) => {
    const t = db.transaction("p", mode),
      r = run(t.objectStore("p"));
    t.oncomplete = () => yes(r?.result);
    t.onerror = t.onabort = () => no(wtFail(t.error?.name === "QuotaExceededError" ? "full" : "blocked"));
  });
}

/* The photos of Morrow Table. Its frame has no storage, so they are kept here: card (small), full (original, until it is
   in Drive) and todo (picked, not yet worked on). In the example they stay in memory. */
const WT_SHELF = ["card", "full", "todo"],
  wtShelfMem = new Map();
let wtShelfDb = null;
const wtShelf = () =>
  (wtShelfDb ||= new Promise((yes, no) => {
    const r = indexedDB.open("morrow-table-photos", 1);
    r.onupgradeneeded = () => WT_SHELF.forEach((t) => r.result.createObjectStore(t, { keyPath: "id" }));
    r.onsuccess = () => yes(r.result);
    r.onerror = r.onblocked = () => {
      wtShelfDb = null;
      no(wtFail("blocked"));
    };
  }));
async function wtPhotoShelf(q) {
  if (q?.do !== "wipe" && !WT_SHELF.includes(q?.t)) throw wtFail("bad");
  if (pvOn) {
    const key = (id) => q.t + "|" + id;
    if (q.do === "all") return [...wtShelfMem].filter(([k]) => k.startsWith(q.t + "|")).map(([, r]) => r);
    if (q.do === "get") return wtShelfMem.get(key(q.id));
    if (q.do === "put") return void wtShelfMem.set(key(q.r.id), q.r);
    if (q.do === "del") return void wtShelfMem.delete(key(q.id));
    return void wtShelfMem.clear();
  }
  const db = await wtShelf();
  const stores = q.do === "wipe" ? WT_SHELF : [q.t];
  return new Promise((yes, no) => {
    const t = db.transaction(stores, q.do === "all" || q.do === "get" ? "readonly" : "readwrite"),
      s = t.objectStore(stores[0]);
    let r;
    if (q.do === "all") r = s.getAll();
    else if (q.do === "get") r = s.get(q.id);
    else if (q.do === "put") s.put(q.r);
    else if (q.do === "del") s.delete(q.id);
    else if (q.do === "wipe") stores.forEach((n) => t.objectStore(n).clear());
    t.oncomplete = () => yes(r?.result);
    t.onerror = t.onabort = () => no(wtFail(t.error?.name === "QuotaExceededError" ? "full" : "blocked"));
  });
}

/* The example keeps its pictures in memory. They come from table/recipe-photos.txt ({name of the recipe: JPEG}), a file that
   only the own app has; without it every recipe shows its drawing */
let pvPics = null;
const pvPicList = () =>
  (pvPics ||= fetch("table/recipe-photos.txt")
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then(
      (all) =>
        new Map(
          Object.values(JSON.parse(wtStored()[WT_DATA] || "{}").recipes || {}).flatMap((r) =>
            all[r.name] ? [[r.id, { id: r.id, data: all[r.name], up: 1 }]] : [],
          ),
        ),
    ));
/* the pictures of the recipes, also for Meal planning: id over there → JPEG */
let wtPicMap = null;
async function wtPicsAll() {
  const list = pvOn ? [...(await pvPicList()).values()] : await wtPicWork("readonly", (s) => s.getAll());
  wtPicMap = new Map(list.filter((r) => r.data).map((r) => [r.id, r.data]));
  if (tab === "life") lfDraw();
  return list;
}
async function wtPicKeep(list) {
  if (pvOn) for (const r of list) (await pvPicList()).set(r.id, r);
  else await wtPicWork("readwrite", (s) => list.forEach((r) => s.put(r)));
  wtPicsAll().catch(console.error);
}
async function wtPicForget() {
  if (pvOn) (await pvPicList()).clear();
  else await wtPicWork("readwrite", (s) => s.clear());
  wtPicMap = new Map();
}
/* the photo of a recipe, or its drawing */
function wtPicOf(r) {
  if (!wtPicMap) {
    wtPicMap = new Map();
    wtPicsAll().catch(console.error);
  }
  return wtPicMap.get(lmvTid(r.id)) || Dishes.url({ ...r, tags: r.tags || [], ing: r.ing || [] });
}

/* ---------- the Google Sheet ----------
   A1 = {rev, at, len, parts}, below it the data in pieces, each with "~" in front. The Apps Script of the sheet has a lock,
   this side has none. So a state written here gets a much higher rev than the script would give: should the iPhone write in
   the same second, no device can take the wrong state for its own, and the next round joins both. */
async function wtSheet(q) {
  const rows = WT_TABS[q.app],
    spreadsheetId = wtApp.sheet;
  if (!rows || !spreadsheetId) throw wtFail("bad");
  const m = await appUse("mcp");
  if (!m) return { ok: false, code: "connector" };
  let noTab = false;
  const read = async (to) => {
    try {
      const r = await m.callTool(
        WF_GS,
        "get_values",
        { spreadsheetId, range: `${q.app}!A1:A${to}` },
        { cache: { staleTime: 0 } },
      );
      return r?.payload?.values;
    } catch (e) {
      if (wfNoTab(e)) {
        noTab = true;
        return [];
      }
      throw e;
    }
  };
  const whole = async (extra) => {
    const got = wfDecode(await read(rows));
    if (got && !got.ok) return { ok: false, code: "damaged" };
    return {
      ...extra,
      rev: got ? got.rev : 0,
      data: got ? (q.app === "nutrition" ? dmTableIn(got.text) : got.text) : null,
    };
  };
  try {
    const first = (await read(1))?.[0]?.[0],
      meta = first ? JSON.parse(first) : { rev: 0, parts: 0 };
    if (q.op === "get") return q.rev === meta.rev ? { ok: true, rev: meta.rev, same: true } : await whole({ ok: true });
    if (q.op !== "put" || typeof q.data !== "string") throw wtFail("bad");
    if (q.base !== meta.rev) return await whole({ ok: false, code: "conflict" });
    const parts = [],
      data = q.app === "nutrition" ? dmTableOut(q.data) : q.data;
    for (let i = 0; i < data.length; i += WT_CHUNK) parts.push(["~" + data.slice(i, i + WT_CHUNK)]);
    if (parts.length >= rows) return { ok: false, code: "full" };
    const rev = meta.rev + 1000 + Math.floor(Math.random() * 1000),
      values = [[JSON.stringify({ rev, at: q.at, len: data.length, parts: parts.length })], ...parts];
    while (values.length < meta.parts + 1) values.push([""]);
    /* Google makes a new tab only through the script of the sheet, so the iPhone has to come first */
    if (noTab) return { ok: false, code: "notab" };
    await m.callTool(WF_GS, "update_values", { spreadsheetId, range: `${q.app}!A1:A${values.length}`, values });
    if (q.app === "nutrition") wfTake(wfLink, values).catch(fail);
    return { ok: true, rev };
  } catch (e) {
    console.error(e);
    if (WF_ERRORS[e?.code]) return { ok: false, code: "connector" };
    throw wtFail("offline");
  }
}

/* ---------- Open Food Facts, through a program of Windows: only the address goes out, and only to that website ---------- */
function wtLook(url) {
  if (!WT_LOOK.test(url)) throw wtFail("bad");
  if (!wuDesk) throw wtFail("app", "Products can be looked up only in the installed Morrow app on the laptop.");
  return new Promise((yes, no) => {
    let out = "";
    const run = wuDesk.childProcess.spawn("curl.exe", [
      "-sS",
      "--max-time",
      "7",
      "--proto",
      "=https",
      "-A",
      "MorrowTable",
      "-w",
      "\\n%{http_code}",
      url,
    ]);
    run.stdout.on("data", (s) => (out += s));
    run.on("error", (e) =>
      no(
        wtFail(
          "app",
          /^EPERM/.test(e.message) ? "Morrow was not allowed to look products up. Search again and choose Allow." : "",
        ),
      ),
    );
    run.on("close", (code) => {
      const cut = out.lastIndexOf("\n");
      if (code || cut < 0) return no(wtFail("offline"));
      return yes({ status: +out.slice(cut + 1), text: out.slice(0, cut) });
    });
  });
}

async function wtFiles(name) {
  const files = WT_FILES[name];
  if (!files) throw wtFail("bad");
  return Promise.all(
    files.map(async (f) => {
      const r = await fetch(`table/${f}.txt`);
      if (!r.ok) throw wtFail("load");
      return r.text();
    }),
  );
}
/* the recipes of the example with their photos, for the person who wants to keep them */
async function wtSamples() {
  const get = async (f) => {
    const r = await fetch(`table/${f}.txt`);
    if (!r.ok) throw wtFail("load");
    return r.json();
  };
  return { recipes: await get("sample-recipes"), photos: await get("recipe-photos").catch(() => null) };
}
async function wtSaveFile({ name, text }) {
  const dl = await appUse("downloads");
  if (!dl) throw wtFail("unavailable");
  await dl.save({ filename: String(name).replace(/[^\w.-]/g, "-"), data: dmTableOut(text) });
}
const wtAsks = new Map();
let wtAskN = 0;
const WT_WAIT = { ms: 15000 };
function wtAsk(ask, arg, ms = WT_WAIT.ms) {
  return new Promise((yes, no) => {
    const n = ++wtAskN,
      end = (f) => (x) => {
        clearTimeout(timer);
        wtAsks.delete(n);
        f(x);
      },
      timer = setTimeout(() => end(no)(wtFail("no_answer")), ms);
    wtAsks.set(n, { yes: end(yes), no: end(no) });
    wtTell({ say: "ask", n, ask, arg });
  });
}
function wtAnswer({ n, ok, value, code } = {}) {
  const w = wtAsks.get(n);
  if (w) ok ? w.yes(value) : w.no(wtFail(code || "error"));
}
async function wtFreshFood() {
  const read = wfParse(await wtAsk("state"));
  if (!read.ok) throw wtFail("bad");
  wtLive = read.summary;
  wfLink.recipes = read.recipes;
}
/* Today shows what Morrow Table has. With a sheet that comes from the sheet, without one straight from here */
async function wtSummary({ first, text }) {
  const read = wfParse(text);
  if (!read.ok) return;
  /* an empty copy that still waits for the sheet knows nothing */
  if (wtApp.sheet && first) return;
  wtLive = read.summary;
  wfLink.recipes = read.recipes;
  if (wtApp.sheet) {
    if (tab === "life" && !typingIn()) lfDraw();
    return;
  }
  /* opening the app changes nothing, and another device may have told more */
  if (!first)
    await wsPut("_wn", { ...(dm?.table ? wfParse(dmTableOut(text)).summary : read.summary), readAt: Date.now() });
  if (tab === "life") lfDraw();
  else wsDraw();
}
const WT_OPS = {
  store: wtStore,
  pictures: wtPicsAll,
  keep: wtPicKeep,
  forget: wtPicForget,
  sheet: async (body) => JSON.stringify(await wtSheet(JSON.parse(body))),
  summary: wtSummary,
  look: wtLook,
  photos: wtPhotos,
  file: wtFiles,
  samples: wtSamples,
  photo: wtPhotoShelf,
  save: wtSaveFile,
  copy: (text) => navigator.clipboard.writeText(String(text)),
  search: () => ckOpen(),
  at: wtNow,
  answer: wtAnswer,
  open: (to) => to === "meals" && lfGo("meals", mgOpenDraft()?.mon),
  cooked: (x) => mgCookedThere(x || {}),
  added: (n) => toast(`${lfCount(n, "items")} added to Shopping in Morrow Table`),
};
const wtSay = (m) => wtApp.frame?.contentWindow?.postMessage({ table: 1, ...m }, "*");
addEventListener("message", async (e) => {
  const m = e.data;
  if (!wtApp.frame || e.source !== wtApp.frame.contentWindow || m?.table !== 1) return;
  /* a question Morrow does not know is answered too: without an answer the app would wait for ever */
  if (!Object.hasOwn(WT_OPS, m.op)) return void (m.id && wtSay({ id: m.id, ok: false, code: "unknown" }));
  let answer;
  try {
    answer = { ok: true, value: await WT_OPS[m.op](m.arg) };
  } catch (x) {
    if (!x?.code) console.error(x);
    answer = { ok: false, code: x?.code || "error", text: x?.text || "" };
  }
  if (m.id && e.source === wtApp.frame?.contentWindow) wtSay({ id: m.id, ...answer });
});

/* ---------- its pages, as tabs of Morrow ---------- */
/* the first part of its address, "" before it was open */
const wtPage = () => wtAt.replace(/^#/, "").split("/")[0];
function wtNow(hash) {
  wtApp.ready = true;
  for (const m of wtApp.later.splice(0)) wtSay(m);
  wtPlanSay();
  if (wtAt === hash) return;
  wtAt = hash;
  if (tab !== "food") return;
  wsAddress();
  wsDraw();
}
const wtTabs = () => wsOn();
const WT_PAGES = [
  ["today", "Overview"],
  ["meals", "Meal planning"],
  ["cook", "Recipes"],
  ["pantry", "Pantry"],
  ["shopping", "Shopping"],
];
/* at: the page that is open, "meals" for the one that Morrow draws itself */
function wtTabsHtml(at) {
  const tabs = WT_PAGES.map(
    ([id, label]) =>
      `<button type="button" class="chip" data-lf="wtTab" data-page="${id}" aria-pressed="${id === at || (id === "pantry" && at === "receipt")}">${label}</button>`,
  ).join("");
  return `<div class="dkgrp lfVs">${tabs}</div>`;
}
function wtHeadHtml(at) {
  const more = `<button type="button" class="tb" data-lf="wtMore" aria-haspopup="dialog">More ▾</button>`;
  return wsHeadHtml({
    note: wfStateHtml(wsDoc("_wn")),
    acts: `<button type="button" class="tb" data-lf="wtTab" data-page="scan">Scan a product</button><button type="button" class="tb" data-lf="wtTab" data-page="receipt">Add a receipt</button>${more}`,
    tabs: wtTabsHtml(at),
  });
}
LF_ACT.wtTab = (b) => {
  lfPopClose();
  const { page } = b.dataset;
  return page === "meals" ? lfGo("meals") : wtGo("#" + page);
};
LF_ACT.wtMore = (b) =>
  lfPop(
    b,
    `<div class="lfMenu"><button type="button" class="tb" data-lf="wtTab" data-page="week">Week report</button><button type="button" class="tb" data-lf="wtTab" data-page="more">Settings of Morrow Table</button><button type="button" class="tb" data-lf="wfSheetDlg">${wfLink.id ? "Google Sheet" : "Connect a Google Sheet"}</button></div>`,
    "More of Morrow Table",
  );
/* tells Morrow Table something, also when its page was not open yet */
function wtTell(m) {
  wtShow();
  if (wtApp.ready) wtSay(m);
  else wtApp.later.push(m);
}

/* ---------- the frame ---------- */
const wtDark = () => {
  const set = document.documentElement.dataset.theme;
  return set ? set === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
};
const wtTheme = () => wtSay({ say: "theme", dark: wtDark() });
new MutationObserver(wtTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", wtTheme);
/* the planned meals that Morrow Table shows as "Planned for today"; what was skipped is not planned any more.
   slot is what an entry made from it carries, see lmvAte */
/* this week and the next one, and yesterday on a Monday */
function wtDays(today) {
  const mon = lfWeekStart(today);
  return Array.from({ length: 15 }, (_, i) => lfAdd(mon, i - 1));
}
function wtPlan() {
  if (!lfHasView("meals")) return [];
  const batches = lmvBatches(),
    today = lfToday();
  return wtDays(today).flatMap((d) => {
    const { slots } = lmvWeek(lmvWeekId(d)),
      /* an entry made from a demo meal belongs to the demo: its slot says so */
      demo = dm?.part[lmvWeekId(d)]?.slots || {};
    return [...LM_MEALS, "snack"].flatMap((meal) => {
      const key = d + "." + meal,
        slot = slots[key];
      if (!slot) return [];
      const batch = batches.get(slot.batch);
      return [
        {
          d,
          meal,
          slot: key + (demo[key] ? "#" + DM_MARK : ""),
          kind: slot.kind,
          ok: !!slot.ok && !slot.log,
          name: slot.kind === "none" ? slot.note || "Skipped" : lmvSlotText(key, slot, batches).name,
          batch: slot.batch || null,
          ...(slot.t && { t: slot.t }),
          recipeId: lmvTid(batch?.recipe),
          done: !!batch?.done,
          portions: batch?.made || null,
          cook: batch?.d || "",
          ...(slot.n != null && { n: slot.n }),
          ...(slot.courses?.length && {
            courses: slot.courses.map((course) => ({
              ...course,
              recipeId: lmvTid(course.recipe) || course.recipe || course.recipeId || "",
            })),
          }),
        },
      ];
    });
  });
}
/* the next cooking session of a saved plan */
function wtNextPrep() {
  const now = Date.now(),
    next = lmvWeeks()
      .flatMap((w) => Object.values(w.sessions || {}).map((s) => ({ ...s, batches: w.batches })))
      .filter((s) => s.e > now && s.dishes?.some((id) => s.batches?.[id] && !s.batches[id].done))
      .sort((a, b) => a.s - b.s)[0];
  return (
    next && {
      d: ymd(new Date(next.s)),
      from: hm(new Date(next.s)),
      to: hm(new Date(next.e)),
      what: next.dishes.map((id) => next.batches[id]?.name).filter(Boolean),
    }
  );
}
/* what only Morrow knows, for the pages of Morrow Table */
/* how each meal of these days stands: eaten, planned, out, skip, open (wanted and empty) or free (not asked for) */
function wtCover() {
  return Object.fromEntries(
    wtDays(lfToday()).map((d) => {
      const mon = lfWeekStart(d),
        { slots } = lmvWeek(lmvWeekId(mon)),
        scope = lmvScope(mon),
        covered = lmvProposals(mon);
      return [
        d,
        LM_MEALS.map((m) => {
          const s = slots[d + "." + m];
          /* a meal in the calendar probably covers it */
          if (!s) return covered.has(d + "." + m) ? "out" : scope(d + "." + m) ? "open" : "free";
          if (s.kind === "none") return "skip";
          return s.ok ? "eaten" : s.kind === "out" || s.kind === "takeaway" ? "out" : "planned";
        }),
      ];
    }),
  );
}
function wtMore() {
  /* until the store itself has answered there is only what this computer remembers: nothing may be deleted elsewhere because of it */
  if (!archReady && !pvOn) return { days: {}, wait: true };
  const water = hwState();
  if (!lfHasView("meals")) return { water, days: {} };
  const draft = mgOpenDraft(),
    mon = lfWeekStart(lfToday()),
    planned = Object.entries(lmvWeek(lmvWeekId(mon)).slots).filter(
      ([k, s]) => k.slice(0, 10) >= lfToday() && s && s.kind !== "none" && !s.ok,
    ).length,
    prep = wtNextPrep();
  const cover = wtCover(),
    events = allEvents(false);
  return {
    water,
    days: Object.fromEntries(Object.keys(cover).map((d) => [d, { cover: cover[d], cal: wtCal(d, events) }])),
    week: { planned, open: lmvOpenSlots(mon).length },
    prep,
    draft: draft && { label: draft.label, items: draft.items.map(({ name, q, u, need }) => ({ name, q, u, need })) },
  };
}
let wtPlanSaid = "";
function wtPlanSay() {
  if (!wtApp.frame || !wtApp.ready) return;
  const plan = wtPlan(),
    more = wtMore(),
    text = JSON.stringify([plan, more]);
  if (text === wtPlanSaid) return;
  wtPlanSaid = text;
  wtSay({ say: "plan", plan, more });
}
/* what changes while another page is open: told once things are quiet */
let wtLater = 0;
function wtPlanLater() {
  if (!wtApp.frame) return;
  clearTimeout(wtLater);
  wtLater = setTimeout(wtPlanSay, 300);
}
function wtMake(sheet) {
  const box = $("wtBox"),
    frame = document.createElement("iframe"),
    boot = {
      store: wtStored(),
      sync: !!sheet,
      /* whether Claude can really be asked shows at the first photo, with a reason if not */
      photos: !!window.claude?.use,
      example: pvOn,
      dark: wtDark(),
      hash: wtApp.hash || wtAt.replace(/^#?(?=.)/, "#"),
      tabs: wtTabs(),
      plan: wtPlan(),
      more: wtMore(),
    };
  wtPlanSaid = JSON.stringify([boot.plan, boot.more]);
  wtLive = null;
  wnCloseAll();
  Object.assign(frame, { id: "wtFrame", title: PRODUCTS.table.name, className: "new" });
  frame.addEventListener("load", () => frame.classList.remove("new"));
  frame.setAttribute("sandbox", "allow-scripts allow-forms");
  const text = JSON.parse($("tableApp").textContent);
  frame.srcdoc = text.replace(
    "<!--morrow-->",
    () =>
      `<script>${pvOn ? `Date=class extends Date{constructor(...a){a.length?super(...a):super(Date.now())}static now(){return super.now()+${pvShift}}};` : ""}window.MORROW=${JSON.stringify(boot).replace(/</g, "\\u003c")}</` +
      "script>",
  );
  wtApp = { frame, sheet, hash: "", ready: false, later: wtApp.later };
  box.replaceChildren(frame);
}
/* the page is open: make the frame when there is none for this sheet yet */
function wtShow() {
  const sheet = wfSheetId(wsDocs.get("_ws")?.foodSheet);
  if (!wtApp.frame || wtApp.sheet !== sheet) wtMake(sheet);
}
/* opens a page of Morrow Table, for example "#scan" */
function wtGo(hash) {
  if (wtApp.frame) wtSay({ say: "go", hash });
  else wtApp.hash = hash;
  wtAt = hash;
  setTab("food");
}
/* With live sync Morrow Table is opened out of sight soon after the start, so that Today knows at once about the glass or the
   purchase from the phone */
let wtEarlyAsked = false;
function wtEarly() {
  if (wtEarlyAsked || !loaded || pvOn || wtApp.frame) return;
  wtEarlyAsked = true;
  if (wtStored()["kogsnutrition-live"]) setTimeout(() => wtApp.frame || wtShow(), 1500);
}
/* the frame takes the rest of the window; its content scrolls inside */
function wtFit() {
  const box = $("wtBox");
  if (box.hidden) return;
  /* k: the page may be drawn smaller or larger than its own pixels */
  const r = box.getBoundingClientRect(),
    k = box.offsetHeight && r.height ? box.offsetHeight / r.height : 1,
    top = r.top + scrollY,
    nav = isPhone() ? document.querySelector("#wsNav")?.offsetHeight || 0 : 0;
  box.style.height = Math.max(320, ((isPhone() ? innerHeight - nav : fitBottom()) - top) * k) + "px";
}
function wtPlace(on) {
  const box = $("wtBox");
  box.hidden = !(on && tab === "food" && loaded);
  if (!box.hidden) wtPlanSay();
  else wtPlanLater();
  wtEarly();
  wtFit();
  requestAnimationFrame(wtFit);
}
addEventListener("resize", () => {
  wtFit();
  wtSay({ say: "tabs", on: wtTabs() });
});
