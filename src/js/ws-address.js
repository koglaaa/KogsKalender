/* ---- Workspace: what stands behind # for each page ----
   Loaded before the tabs, because the address decides which page is drawn first.
     wsHashOf(at)     at: a tab, "projects", "life/<view>" or "food/<page of Morrow Table>" → the address without #
     wsReadHash(hash) → {tab, view, page, projects} or null; old addresses keep working
   What happens when a page changes: wsAddress() and wsOpen() in ws-places.js. */
const WS_HASH = {
  plan: "calendar",
  kalender: "calendar/month",
  aufgaben: "tasks",
  time: "time",
  assistant: "guide",
  food: "table",
  "food/cook": "table/recipes",
  "life/week": "next-week",
  "life/insights": "insights",
  "life/meals": "table/meals",
  "life/dash": "goals",
  "life/goals": "goals/list",
  "life/sim": "goals/what-if",
  "life/review": "goals/reviews",
};
/* names from before 3.5 and other words for the same place */
const WS_OLD_HASH = { life: "life/dash", overview: "plan", heute: "plan", kalender: "plan", zeit: "time", assistant: "assistant", food: "food", gym: "train", scan: "food/scan" };
/* on a phone the calendar is the view by day and the first tab holds the tasks */
const WS_PHONE = { kalender: "calendar", plan: "tasks" };
const wsSmallScreen = () => matchMedia("(max-width:700px)").matches;
const wsHashOf = (at) => (wsSmallScreen() && WS_PHONE[at]) || WS_HASH[at] || at.replace(/^food\//, "table/");
function wsReadHash(hash) {
  const h = decodeURIComponent(String(hash || "").replace(/^#/, "")).toLowerCase();
  if (!h) return null;
  if (h === "projects") return { tab: "aufgaben", projects: true };
  const small = wsSmallScreen() && Object.keys(WS_PHONE).find((k) => WS_PHONE[k] === h);
  if (small) return { tab: small };
  const at = Object.keys(WS_HASH).find((k) => WS_HASH[k] === h) || WS_OLD_HASH[h] || h.replace(/^table\//, "food/"),
    [name, view] = at.split("/");
  if (name === "life") return { tab: "life", view };
  if (name === "food") return { tab: "food", page: view || "" };
  return ["today", "plan", "kalender", "aufgaben", "time", "assistant", "train", "ledger", "utility"].includes(name) && !view ? { tab: name } : null;
}
