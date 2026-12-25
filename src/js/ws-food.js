/* ---- Workspace: the Morrow Table page ----
   The page is Morrow Table itself, in a frame (ws-table.js); above it stand its name, its tabs and how it is kept the same on
   all devices. The card on Today is in ws-today-side.js. */

/* ---------- words ---------- */
/* "500 g", "2 portions"; an unknown amount is left out */
function wfAmount({ q, u }) {
  if (q === null || q === undefined) return "";
  if (u === "portion") return lfCount(q, "portions");
  return `${Math.round(q * 100) / 100}${u ? " " + (u === "pc" ? "pcs" : u) : ""}`;
}
function wfDateWords(x) {
  if (!x.date) return "";
  const kind = x.date.kind === "use_by" ? "use by" : "best before",
    day = lfDayText(x.date.d);
  if (x.state === "blocked") return `use by ${day} passed, do not use`;
  if (x.state === "check") return `best before ${day} passed, check it`;
  return x.state === "soon" ? `${kind} ${day}` : `${kind} ${lfDM(x.date.d)}`;
}
/* more than three days old */
const wfOld = (food) => !wfLive() && !!wfLink.id && lfDiff(lfYmd(food.at), lfToday()) > 3;

/* ---------- the page ---------- */
function wfStateHtml(food) {
  if (!wfLink.id) return "Kept on this device only";
  if (wfLive()) return food ? `Last change ${esc(wsAgo(food.at))}` : "Connected";
  return `<span class="${wfLink.state === "error" ? "wfOld" : ""}">${esc(wfSyncText())}</span>`;
}
wsAddPage({
  id: "food",
  label: PRODUCTS.table.name,
  render(el) {
    lfHtml(el, wtHeadHtml(wtPage() || "today"));
    wtShow();
  },
});
