/* ---- Workspace: the map of all places, and the head that every page has ----
   A PLACE is one entry of the sidebar. Moving, renaming or merging a page is a change of its line here; what the page
   shows is drawn elsewhere and does not know where it stands.
     id       where wsGo(id) leads
     at       what belongs to it: tabs, or views of Life as "life/<view>"; the first match in the list counts
     product  its colour and its logo (PRODUCTS in brand.js); "morrow" = shared by all, no logo but a title
     shared   true: above the products, with a line icon
     tip      what it is good for, for the tooltip and for "More" on a phone
     show     false hides it
   THE HEAD
     wsHeadHtml({title, note, mid, acts, tabs}) → HTML. The logo of the product, or the title of a shared place, always
     has the same size and place; mid is HTML in the middle, acts are the buttons on the right, tabs the second row. */
const WS_PLACES = [
  { id: "today", at: ["today"], product: "morrow", shared: true, icon: "today", text: "Today" },
  { id: "assistant", at: ["assistant"], product: "guide", shared: true, icon: "ask", text: "Guide", tip: "Ask about your week, goals or food", badge: () => wsOpenProposals() },
  { id: "insights", at: ["life/insights"], product: "morrow", shared: true, icon: "bell", text: "Insights", tip: "What needs a decision", badge: () => lfBadge() },
  { id: "calendar", at: ["plan", "aufgaben", "kalender", "time", "life/week"], product: "plan", icon: "cal", tip: "Calendar, tasks and time" },
  { id: "life", at: ["life"], product: "life", icon: "goal", tip: "Goals, meals, forecasts and reviews" },
  { id: "food", at: ["food"], product: "table", icon: "food", tip: "Diary, pantry, scanner, recipes and shopping" },
  { id: "train", at: ["train"], product: "train", icon: "gym", tip: "Sessions and training goals" },
  { id: "ledger", at: ["ledger"], product: "ledger", icon: "coin", tip: "Savings goals and spending limits" },
  { id: "utility", at: ["utility"], product: "utility", icon: "file", tip: "The Markdown converter" },
];
const wsPlaceText = (p) => p.text || PRODUCTS[p.product].name;
/* the place of the page on screen */
function wsPlace() {
  const view = tab === "life" ? "life/" + lfCurrentView()?.id : tab;
  return WS_PLACES.find((p) => p.at.includes(view)) || WS_PLACES.find((p) => p.at.includes(tab)) || WS_PLACES[0];
}
const wsProduct = () => wsPlace().product;
/* the views of Life that are a place of their own or a step of another product are not among its tabs */
const wsLifeViews = () => LF_VIEWS.filter((v) => v.show() && !(wsOn() && WS_PLACES.some((p) => p.id !== "life" && p.at.includes("life/" + v.id))));

/* names of the tabs of Morrow Plan, for the title of the window: "Tasks · Morrow Plan" */
const WS_TITLES = { today: "Today", plan: "Overview", aufgaben: "Tasks", kalender: "Calendar", time: "Time" };
function wsTitle() {
  const own = tab === "life" ? lfCurrentView()?.label : wsOn() || !wsIsPage() ? WS_TITLES[tab] : "";
  return [own, PRODUCTS[wsProduct()].name].filter(Boolean).join(" · ");
}

/* calendar = the last used tab of Morrow Plan; life = its last used view; a view of Life by its name */
let wsLastTab = "plan",
  wsLastView = "dash";
function wsRemember() {
  if (tab === "life") {
    if (wsLifeViews().some((v) => v.id === lfCurrentView().id)) wsLastView = lfCurrentView().id;
  } else if (!wsIsPage()) wsLastTab = tab;
}
function wsGo(to) {
  if (to === "calendar") return setTab(wsLastTab);
  if (to === "life") return lfGo(wsLastView);
  if (["week", "insights", "goals", "meals"].includes(to)) return lfGo(lfHasView(to) ? to : "dash");
  return setTab(to);
}

function wsHeadHtml({ title = "", note = "", mid = "", acts = "", tabs = "", cls = "" }) {
  const name = title ? `<span class="wsHt">${esc(title)}</span>` : brandLogo(wsProduct());
  return `<div class="wsHead ${cls}"><h2>${name}${note ? `<small>${note}</small>` : ""}</h2>${mid}${acts ? `<span class="lfHr">${acts}</span>` : ""}</div>${
    tabs ? `<div class="wsTabs">${tabs}</div>` : ""
  }`;
}
