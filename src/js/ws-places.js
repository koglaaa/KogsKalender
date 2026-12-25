/* ---- Workspace: the map of all places, their addresses, and the head that every page has ----
   A PLACE is one entry of the sidebar. Moving, renaming or merging a page is a change of its line here; what the page
   shows is drawn elsewhere and does not know where it stands.
     id       where wsGo(id) leads
     at       what belongs to it: tabs, or single views of lfAddView() as "life/<view>"; the exact view counts first.
              "life" is only the technical name of the tab that holds these views; nobody sees it
     product  its colour and its logo (PRODUCTS in brand.js); "morrow" = shared by all, no logo but a title
     shared   true: above the products, with a line icon
     tip      what it is good for, for the tooltip, the command palette and "More" on a phone
   AN ADDRESS   what stands behind # for each page: ws-address.js
   THE HEAD
     wsHeadHtml({title, note, mid, acts, tabs}) → HTML. The logo of the product, or the title of a shared place, always
     has the same size and place; mid is HTML in the middle, acts are the buttons on the right, tabs the second row. */
const WS_PLACES = [
  { id: "today", at: ["today"], product: "morrow", shared: true, icon: "today", text: "Today", tip: "What comes next and what to do first" },
  { id: "week", at: ["life/week"], product: "morrow", shared: true, icon: "week", text: "Your next week", tip: "A few questions, then a draft to check" },
  { id: "assistant", at: ["assistant"], product: "guide", shared: true, icon: "ask", text: "Guide", tip: "Ask about your week, goals or food", badge: () => wsOpenProposals() },
  { id: "insights", at: ["life/insights"], product: "morrow", shared: true, icon: "bell", text: "Insights", tip: "What needs a decision", badge: () => lfBadge(), badgeText: "should not wait" },
  { id: "calendar", at: ["plan", "kalender", "aufgaben", "time"], product: "plan", icon: "cal", tip: "Calendar, tasks, time and projects" },
  { id: "goals", at: ["life"], product: "goals", icon: "goal", tip: "Goals, forecasts and reviews" },
  { id: "food", at: ["food", "life/meals"], product: "table", icon: "food", tip: "Meals, recipes, pantry and shopping" },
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
/* the tabs of Morrow Goals: every view that is not a place of its own or part of another product */
const wsGoalViews = () => LF_VIEWS.filter((v) => v.show() && !(wsOn() && WS_PLACES.some((p) => p.at.includes("life/" + v.id))));

/* names of the tabs of Morrow Plan, for the title of the window: "Tasks · Morrow Plan" */
const WS_TITLES = { today: "Today", plan: "Calendar", aufgaben: "Tasks", kalender: "Calendar", time: "Time" };
function wsTitle() {
  const own = tab === "life" ? lfCurrentView()?.label : tab === "aufgaben" && dkProjects ? "Projects" : wsOn() || !wsIsPage() ? WS_TITLES[tab] : "";
  return [...new Set([own, PRODUCTS[wsProduct()].name])].filter(Boolean).join(" · ");
}

/* ---------- addresses ---------- */
function wsWhere() {
  if (tab === "life") return "life/" + lfCurrentView().id;
  if (tab === "aufgaben" && dkProjects) return "projects";
  const page = tab === "food" ? wtPage() : "";
  return page && page !== "today" ? "food/" + page : tab;
}
let wsMoving = false;
/* after every change of the page: the address follows, and the way back leads to the page before */
function wsAddress() {
  const hash = "#" + wsHashOf(wsWhere());
  if (location.hash === hash) return;
  try {
    history[wsMoving || !location.hash || !loaded ? "replaceState" : "pushState"](null, "", hash);
  } catch {
    /* the address bar keeps its old hash */
  }
}
/* opens the page of an address */
function wsOpen(hash) {
  const to = wsReadHash(hash);
  if (!to) return;
  wsMoving = true;
  try {
    if (to.view) lfGo(to.view);
    else if (to.tab === "food") wtGo("#" + (to.page || "today"));
    else {
      dkProjects = !!to.projects;
      setTab(to.tab);
    }
  } finally {
    wsMoving = false;
  }
}
for (const event of ["popstate", "hashchange"])
  addEventListener(event, () => {
    if (location.hash && location.hash !== "#" + wsHashOf(wsWhere())) wsOpen(location.hash);
  });

/* a place opens where it starts: the calendar for Morrow Plan, the overview for Morrow Goals. Morrow Table keeps its page,
   because a receipt or a recipe may be half done there; a second click leads to its overview */
function wsGo(to) {
  if (to === "calendar") return setTab("plan");
  if (to === "goals" || to === "life") return lfGo("dash");
  if (to === "food") return wsPlace()?.id === "food" ? wtGo("#today") : setTab("food");
  if (to === "projects") return wsOpen("#projects");
  if (["week", "insights", "meals"].includes(to)) return lfGo(lfHasView(to) ? to : "dash");
  return setTab(to);
}

function wsHeadHtml({ title = "", note = "", mid = "", acts = "", tabs = "", cls = "" }) {
  const name = title ? `<span class="wsHt">${esc(title)}</span>` : brandLogo(wsProduct());
  /* the name of the page is its first heading; on a phone the bar above says it */
  return `<div class="wsHead ${cls}"><h2${isPhone() ? "" : ' aria-level="1"'}>${name}${note ? `<small>${note}</small>` : ""}</h2>${mid}${acts ? `<span class="lfHr">${acts}</span>` : ""}</div>${
    tabs ? `<div class="wsTabs">${tabs}</div>` : ""
  }`;
}
