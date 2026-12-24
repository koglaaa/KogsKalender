/* ---- Workspace: the Morrow Table page and its card on Today ----
   The page is Morrow Table itself, in a frame (ws-table.js); above it stand its name, how it is kept the same on all devices,
   and the recipes that can be taken over into the meals of Morrow Plan. The card on Today shows the summary _wn. */

/* ---------- taking over recipes ---------- */
let wfOffered = [];
function wfOffer(recipes) {
  const diff = wfRecipeDiff(recipes, new Map(lfDocs("_mr_").map((r) => [r.id, r])));
  wfOffered = [
    ...diff.fresh.map((r) => ({ ...r, fresh: true })),
    ...diff.changed.map((r) => ({ ...r, fresh: false })),
  ];
  if (!wfOffered.length) return;
  const rows = wfOffered
    .map(
      (r, i) =>
        `<li><label class="chk"><input type="checkbox" data-i="${i}"${r.fresh ? " checked" : ""}><span>${esc(r.data.name)}</span><small>${r.fresh ? "new" : "differs from the one here"}</small></label></li>`,
    )
    .join("");
  const note = diff.changed.length
    ? `<p class="lfQuiet">A recipe that differs replaces yours when ticked. Favourite and note stay.</p>`
    : "";
  lfDlg("wfDlg", {
    title: `Take over ${lfCount(wfOffered.length, "recipes")} into Morrow Plan’s meals`,
    body: `${note}<ul class="wfPick">${rows}</ul>`,
    foot: `<span class="lfSp"></span><button type="button" class="tb" data-lf="close">Not now</button><button type="button" class="tb pri" data-once data-lf="wfTake">Take over</button>`,
  });
}
async function wfUndo(done) {
  for (const r of [...done].reverse()) if (!(await r.undo())) return false;
  return true;
}
LF_ACT.wfTake = async () => {
  const picked = [...$("wfDlg").querySelectorAll("input:checked")].map((x) => wfOffered[x.dataset.i]),
    done = [];
  for (const { id, data } of picked) {
    const r = await lfSaveDoc(id, data);
    if (!r) break;
    done.push(r);
  }
  $("wfDlg").close();
  if (!picked.length) return;
  if (!done.length) return toast("No recipe was saved. Please try again.");
  const all = done.length === picked.length;
  lfDid(
    { undo: () => wfUndo(done) },
    all
      ? `${lfCount(done.length, "recipes")} taken over`
      : `Only ${done.length} of ${picked.length} recipes were saved.`,
  );
};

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
function wfPageHtml(food) {
  const recipes = wfNewRecipes();
  return wsHeadHtml({
    note: wfStateHtml(food),
    acts: `${recipes ? `<button type="button" class="tb" data-lf="wfRecipesOf">Take ${lfCount(recipes, "recipes")} into Meals</button>` : ""}<button type="button" class="tb" data-lf="wfSheetDlg">${wfLink.id ? "Google Sheet" : "Connect a Google Sheet"}</button>`,
  });
}
wsAddPage({
  id: "food",
  label: PRODUCTS.table.name,
  render(el) {
    lfHtml(el, wfPageHtml(wsDoc("_wn")));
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
  if (buy) lines.push(`${lfCount(buy, "things")} to buy`);
  return lines.length ? lines : ["Nothing to use soon and nothing to buy."];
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
