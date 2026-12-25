/* ---- Workspace: the Morrow Table page and its card on Today ----
   The page is Morrow Table itself, in a frame (ws-table.js); above it stand its name, its tabs and how it is kept the same on
   all devices. The card on Today shows the summary _wn. */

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

/* ---------- the card on Today ---------- */
/* today's lunch and dinner as planned in Morrow Plan's own meals */
function wfPlanned() {
  if (!lfHasView("meals")) return [];
  const day = lfToday(),
    week = lmvWeek(lmvWeekId(day));
  return ["lunch", "dinner"].flatMap((meal) => {
    const slot = week.slots[day + "." + meal],
      name = slot && (week.batches[slot.batch]?.name || LMV_KINDS[slot.kind]);
    return name && slot.kind !== "none" ? [`${LMV_MEAL_NAMES[meal]}: ${name}`] : [];
  });
}
function wfCardLines(food) {
  const s = wfStock(food, lfToday()),
    names = (list) => list.slice(0, 3).map((x) => x.name).join(", ") + (list.length > 3 ? ` +${list.length - 3}` : ""),
    buy = food.shop.filter((x) => !x.checked).length,
    due = [...s.check, ...s.soon],
    lines = [];
  if (s.blocked.length) lines.push(`Use by passed, do not use: ${names(s.blocked)}`);
  if (due.length) lines.push(`Use soon: ${names(due)}`);
  if (s.portions.length) lines.push(`Portions ready: ${names(s.portions)}`);
  if (buy) lines.push(`${lfCount(buy, "things")} on your shopping list`);
  const draft = lfHasView("meals") && mgOpenDraft();
  if (draft?.items.length) lines.push(`${buy ? "" : "Shopping list empty, "}${lfCount(draft.items.length, "ingredients")} in your draft for ${draft.label}`);
  return lines.length ? lines : ["Nothing to use soon and nothing on your shopping list."];
}
wsAddCard({
  id: "food",
  label: "Food",
  order: 60,
  render() {
    const food = wsDoc("_wn"),
      lines = [...wfPlanned(), ...(food ? wfCardLines(food) : ["Nothing in Morrow Table yet."])];
    const fresh = food
      ? `<p class="wsNext">Last change ${esc(wsAgo(food.at))}${wfOld(food) ? ", may be out of date" : ""}</p>`
      : "";
    return {
      rows: lines.length + 1,
      html: lfPanel("wsFood", {
        title: "Food",
        cls: "pTable",
        body: `<ul class="wfCard">${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>${fresh}`,
        actions: `<button type="button" class="tb" data-lf="wsGo" data-to="food">Open</button>`,
      }),
    };
  },
});
