
const CATS = ["Uni", "Tutoring", "Privat"];
const VIEWS = [
  ["open", "Open"],
  ["week", "This week"],
  ["done", "Done"],
  ["all", "All"],
];
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const REP = { daily: "daily", weekly: "weekly", biweekly: "every 2 weeks", monthly: "monthly" };
const $ = (s) => document.getElementById(s);
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
/* the header of the planner carries its product; the browser tab says which page is open (renderTop) */
document.querySelector(".htop h1").innerHTML = brandLogo("plan");
let st = { cat: "all", view: "open", q: "" };
try {
  const s = JSON.parse(localStorage.getItem("todo-ui") || "null");
  if (s) {
    st = { ...st, ...s, q: "" };
    if (!("ovc" in s)) st.compact = null;
  }
} catch {
  /* no stored view (storage blocked or not readable): the default stays */
}
let items = new Map(),
  db = null,
  col = null,
  loaded = false,
  editId = null,
  fCat = "Uni",
  toastT = null,
  undoFn = null,
  logActFn = null,
  tlMap = new Map(),
  tlTimer = null,
  tlDismissed = new Set(),
  tlDayD = null,
  tlSel = null,
  tlDayPlans = {},
  tlNoOffer = false,
  tlRevCache = [];
