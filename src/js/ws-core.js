/* ---- Workspace: what all its pages share (web only) ----
   The workspace is a layer around the calendar app: a sidebar and four pages of their own, "today", "assistant",
   "food" (Morrow Table) and "train" (Morrow Train). Everything it shows belongs to someone else: tasks and events to the calendar app, goals to
   Life, food to Morrow Table. It keeps only the documents below.

   DOCUMENTS (collection `todos`, never a field "title")
     _ws   settings {cards: {<card>: false = hidden}, order: [card ids], money: true = amounts shown, scopes: {…},
           foodSheet: id of the Google Sheet of Morrow Table, backup: see ws-backup.js}
     _wn   last summary read from a Morrow Table backup (ws-food-core.js); rev: its number when it came from the sheet
     _wa   the conversation with the assistant and its proposals (ws-ask.js)
     wsDoc(id) → copy | null       wsPut(id, data | null) → true when stored; the user has been told otherwise

   A PAGE     wsAddPage({id, label, render(el)}); render is called on every refresh. Use lfHtml(el, html).
   A CARD     wsAddCard({id, label, order, need(), render()}) for Today. need() false = nothing to show at all.
              render() → {html, rows}; html is an lfPanel, rows its rough height in lines
   A PRODUCT  WS_PRODUCTS below: the one place that knows which apps exist and where they open
   Clicks     data-lf="name" → LF_ACT.name, as in Life. LF_ACT.wsGo opens data-to, see wsGo. */
const WS_ID = /^_(ws|wn|wa)$/;
const WS_PAGES = [];
const WS_CARDS = [];
const WS_TABS = ["today", "assistant", "food", "train", "ledger", "utility"];
const WS_FOOD_URL = "https://koglaaa.github.io/KogsScanner/nutrition/";
/* the same as in package.json (tests/build.test.js); shown under Settings */
const APP_VERSION = "3.4.0-beta.1";
const WS_FOLD_KEY = "todo-ws-fold";
const WS_OFF_KEY = "todo-ws-off";
const wsDocs = new Map();
const wsIsPage = (t = tab) => WS_TABS.includes(t);
function wsAddPage(page) {
  WS_PAGES.push(page);
}
function wsAddCard(card) {
  WS_CARDS.push({ need: () => true, order: 99, ...card });
}

/* ---------- stored documents ---------- */
/* true when the document belongs to the workspace: it is then never a task */
function wsRead(id, x) {
  if (!WS_ID.test(id)) return false;
  wsDocs.set(id, x || {});
  return true;
}
const wsDoc = (id) => (wsDocs.has(id) ? structuredClone(wsDocs.get(id)) : null);
/* one write after the other, so that an older one never lands last */
let wsQueue = Promise.resolve();
function wsPut(id, data) {
  /* before the first read a change would replace what is stored with the defaults */
  if (!col || !loaded) {
    toast(col ? "Still loading. Please try again in a moment." : "No connection to storage.");
    return Promise.resolve(false);
  }
  const clean = data && JSON.parse(JSON.stringify(data)),
    before = wsDocs.get(id);
  if (clean) wsDocs.set(id, clean);
  else wsDocs.delete(id);
  const run = async () => {
    try {
      await (clean ? col.doc(id).set(clean) : col.doc(id).delete());
      return true;
    } catch (e) {
      if (wsDocs.get(id) === clean || !clean) {
        if (before) wsDocs.set(id, before);
        else wsDocs.delete(id);
      }
      fail(e);
      return false;
    }
  };
  wsQueue = wsQueue.then(run);
  return wsQueue;
}
const wsSet = () => ({ cards: {}, order: [], money: false, scopes: {}, ...wsDoc("_ws") });
const wsSave = (fields) => wsPut("_ws", { ...wsSet(), ...fields });

/* ---------- on this device only ---------- */
function wsLocal(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key) === "1";
    localStorage.setItem(key, value ? "1" : "0");
  } catch (e) {
    console.warn("not remembered on this device", e);
  }
  return value || false;
}
let wsFolded = wsLocal(WS_FOLD_KEY),
  wsOff = wsLocal(WS_OFF_KEY);
/* a phone has the bar at the bottom in place of the sidebar, always; elsewhere the sidebar is the only way to the pages */
const wsOn = () => !wsOff || isPhone();

/* ---------- the products ---------- */
/* id: of PRODUCTS in brand.js · to: where a click leads (wsGo). Every product opens inside Morrow, none leads out. */
const WS_PRODUCTS = [
  { id: "plan", icon: "cal", to: "calendar", tabs: ["plan", "aufgaben", "kalender", "time", "life"] },
  { id: "table", icon: "food", to: "food", tabs: ["food"] },
  { id: "train", icon: "gym", to: "train", tabs: ["train"], tip: "sessions and training goals" },
  { id: "ledger", icon: "coin", to: "ledger", tabs: ["ledger"], tip: "savings goals and spending limits" },
  { id: "utility", icon: "file", to: "utility", tabs: ["utility"], tip: "the Markdown converter" },
];
let wsLastTab = "plan";
/* the product the page on screen belongs to; Today and Insights are shared and stay neutral */
function wsProduct() {
  if (wsIsPage()) return { today: "morrow", assistant: "guide", food: "table", train: "train", ledger: "ledger", utility: "utility" }[tab];
  return tab === "life" && lfCurrentView()?.id === "insights" ? "morrow" : "plan";
}
const WS_TITLES = { today: "Today", plan: "Overview", aufgaben: "Tasks", kalender: "Calendar", time: "Time", life: "Life" };
/* "Tasks · Morrow Plan" */
const wsTitle = () => [wsOn() || !wsIsPage() ? WS_TITLES[tab] : "", PRODUCTS[wsProduct()].name].filter(Boolean).join(" · ");
/* calendar = the last used tab of Morrow Plan; week = Your next week; insights, goals = those views of Life */
function wsGo(to) {
  if (to === "calendar") return setTab(wsLastTab);
  if (to === "week" || to === "insights" || to === "goals" || to === "meals") return lfGo(lfHasView(to) ? to : "dash");
  return setTab(to);
}
LF_ACT.wsGo = (b) => wsGo(b.dataset.to);
LF_ACT.wsTask = (b) => openForm(b.dataset.id);
/* capture is one click from every page; the planner has its own button in the header */
const WS_NEW = `<button type="button" class="tb" data-lf="wsNew" title="New task (n)">+ New task</button>`;
const wsAgo = (ms) => {
  const d = lfDiff(lfYmd(ms), lfToday());
  return d <= 0 ? "today " + lfTime(ms) : d === 1 ? "yesterday" : d + " days ago";
};
