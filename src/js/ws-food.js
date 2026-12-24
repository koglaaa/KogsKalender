/* ---- Workspace: the Morrow Table page and its card on Today ----
   Read-only: Morrow Table owns the food. A backup file is read (ws-food-core.js), the summary is kept in _wn and
   recipes can be taken over into the meals of this app. Stock is never changed here. */
let wfError = "";
const WF_STEPS = [
  "On the iPhone, in Morrow Table (its icon may still say KogsNutrition): More > Backup > Save.",
  "Get the file to this computer, for example by AirDrop, mail or a cloud folder.",
  "Choose the file here, or drop it on this page.",
];

/* ---------- reading a copy ---------- */
function wfFail(text) {
  wfError = text;
  toast(text);
  wsDraw();
  return false;
}
async function wfImport(text) {
  const read = wfParse(text);
  if (!read.ok) return wfFail(read.error);
  const old = wsDoc("_wn");
  if (
    old &&
    read.at < old.at &&
    !(await lfAsk({
      title: "Older copy",
      text: `This file is from ${wsAgo(read.at)}. The copy here is newer, from ${wsAgo(old.at)}. Replace it anyway?`,
      yes: "Use the older copy",
    }))
  )
    return false;
  if (!(await wsPut("_wn", { ...read.summary, readAt: Date.now() }))) return false;
  wfError = "";
  if ($("wfPaste")) $("wfPaste").value = "";
  toast("Copy read.");
  wsDraw();
  wfOffer(read.recipes);
  return true;
}
async function wfReadFile(file) {
  if (!file) return;
  if (file.size > WF_MAX.text) return wfFail("This file is too large to be a Morrow Table backup.");
  let text;
  try {
    text = await file.text();
  } catch (e) {
    console.error(e);
    return wfFail("This file could not be read.");
  }
  return wfImport(text);
}
/* one input outside the page: a redraw while the file window is open must not lose the choice */
const wfFile = document.createElement("input");
Object.assign(wfFile, { type: "file", id: "wfFile", accept: ".json,application/json", hidden: true });
document.body.append(wfFile);
wfFile.addEventListener("change", () => {
  const file = wfFile.files[0];
  wfFile.value = "";
  wfReadFile(file).catch(fail);
});
const wfDropping = (e) => tab === "food" && wsOn() && e.dataTransfer?.types.includes("Files") && $("ws").contains(e.target);
document.addEventListener("dragover", (e) => {
  if (wfDropping(e)) e.preventDefault();
});
document.addEventListener("drop", (e) => {
  if (!wfDropping(e)) return;
  e.preventDefault();
  wfReadFile(e.dataTransfer.files[0]).catch(fail);
});
LF_ACT.wfPick = () => wfFile.click();
LF_ACT.wfPasted = () => {
  const text = $("wfPaste").value.trim();
  return text ? wfImport(text) : wfFail("Paste the text of the backup file first.");
};
LF_ACT.wfRemove = async () => {
  if (wfLink.id) return toast("Disconnect the Google Sheet first, or the copy comes back.");
  const sure = await lfAsk({
    title: "Remove copy",
    text: "The copy is removed from Morrow Plan. Morrow Table and recipes already taken over stay as they are.",
    yes: "Remove",
    danger: true,
  });
  if (sure && (await wsPut("_wn", null))) toast("Copy removed.");
  wsDraw();
  return undefined;
};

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
const wfOld = (food) => !wfLive() && lfDiff(lfYmd(food.at), lfToday()) > 3;
/* with the sheet it is the time of the last change, not of a copy */
function wfFreshHtml(food) {
  const at = esc(wsAgo(food.at));
  if (wfLive()) return `Last change ${at} · updates by itself`;
  const how = wfLink.state === "error" ? esc(wfLink.text) : "does not update by itself";
  return `Copy from ${at} · ${how}${wfOld(food) ? ` · <span class="wfOld">may be out of date</span>` : ""}`;
}
const wfRow = (x) =>
  `<li class="${x.state}"><span><b>${esc(x.name)}</b><small>${esc([x.loc, wfDateWords(x)].filter(Boolean).join(" · "))}</small></span><em>${esc(wfAmount(x))}</em></li>`;
const wfRows = (list, none) =>
  list.length ? `<ul class="wfL">${list.map(wfRow).join("")}</ul>` : `<p class="lfQuiet">${esc(none)}</p>`;

/* ---------- the page ---------- */
const wfAisles = (shop) =>
  LM_AISLES.map((aisle) => [aisle, shop.filter((x) => x.aisle === aisle)]).filter(([, list]) => list.length);
/* what is not ticked yet, by aisle */
const wfListText = (shop) =>
  wfAisles(shop.filter((x) => !x.checked))
    .map(([aisle, list]) => [aisle, ...list.map((x) => ["-", wfAmount(x), x.name].filter(Boolean).join(" "))].join("\n"))
    .join("\n\n");
LF_ACT.wfCopy = async () => {
  try {
    await navigator.clipboard.writeText(wfListText(wsDoc("_wn")?.shop || []));
    toast("Shopping list copied.");
  } catch (e) {
    console.warn("clipboard", e);
    toast("Could not copy the list.");
  }
};
function wfShopBody(shop) {
  if (!shop.length) return `<p class="lfQuiet">Nothing open on the shopping list.</p>`;
  const row = (x) =>
    `<li class="${x.checked ? "ticked" : ""}"><span><b>${esc(x.name)}</b>${x.checked ? "<small>ticked</small>" : ""}</span><em>${esc(wfAmount(x))}</em></li>`;
  return wfAisles(shop)
    .map(([aisle, list]) => `<h5>${esc(aisle)}</h5><ul class="wfL">${list.map(row).join("")}</ul>`)
    .join("");
}
const wfPasteHtml = () =>
  `<details class="wfAlt" data-keep="wfAlt"><summary>Paste the text instead</summary><textarea id="wfPaste" rows="5" aria-label="Text of the backup file"></textarea><button type="button" class="tb" data-once data-lf="wfPasted">Read the pasted text</button></details>`;
const wfOpenLink = () =>
  `<a class="tb pri" href="${esc(WS_FOOD_URL)}" target="_blank" rel="noopener">Open Morrow Table ↗</a>`;
function wfStartHtml() {
  const steps = WF_STEPS.map((s) => `<li>${esc(s)}</li>`).join("");
  const body = `<p>${wfLink.id ? esc(wfSyncText()) + " Until then a backup file brings a copy here." : "Morrow Table keeps its data on the iPhone only. A backup file brings a read-only copy here."}</p><ol>${steps}</ol><div class="wfDrop"><button type="button" class="tb pri" data-lf="wfPick">Choose the file</button><span>or drop it here</span></div><p class="wfErr" role="alert">${esc(wfError)}</p>${wfPasteHtml()}${wfSheetHtml()}`;
  return `<div class="wsHead"><h2>${brandLogo("table")}</h2><span class="lfHr">${WS_NEW}${wfOpenLink()}</span></div>
<div class="wsBody" data-fit><div class="wfStart" data-keep="wfStart">${lfPanel("wfStartP", { title: "No copy yet", body })}</div></div>`;
}
function wfPageHtml(food) {
  const s = wfStock(food, lfToday()),
    due = [...s.blocked, ...s.check, ...s.soon],
    n = isPhone() ? 1 : innerWidth > 1250 ? 3 : 2,
    open = food.shop.filter((x) => !x.checked).length,
    log = food.logged,
    recipes = wfNewRecipes();
  const soon = lfPanel("wfSoon", { title: "Use soon", body: wfRows(due, "Nothing has a date in the next three days.") });
  const portions = lfPanel("wfPortions", { title: "Portions ready", body: wfRows(s.portions, "No cooked portions in stock.") });
  const shop = lfPanel("wfShop", {
    title: "Shopping",
    sub: open ? `${open} to buy` : "",
    body: wfShopBody(food.shop),
    actions: open ? `<button type="button" class="tb" data-lf="wfCopy">Copy list</button>` : "",
  });
  const pantry = lfPanel("wfPantry", { title: "Pantry", body: wfRows(s.rest, "Nothing else in stock.") });
  const diary = lfPanel("wfDiary", {
    title: "Diary",
    body: log
      ? `<p class="wfDays">${log.days} of the last 7 days logged</p><p class="lfQuiet">${esc(`${lfDayText(log.from)} to ${lfDayText(log.to)}`)}</p>`
      : `<p class="lfQuiet">This copy has no diary.</p>`,
  });
  const more = lfPanel(
    "wfMore",
    wfLive()
      ? { title: "Sync", body: wfSheetHtml() }
      : {
          title: "A newer copy",
          body: `<p class="lfQuiet">Save a backup on the iPhone, then ${isPhone() ? "choose the file with Read a new copy" : "drop the file on this page"}.</p>${wfPasteHtml()}${wfSheetHtml()}`,
        },
  );
  const cols = n === 3 ? [[soon, portions], [shop], [pantry, diary, more]] : n === 2 ? [[soon, portions, diary], [shop, pantry, more]] : [[shop, soon, portions, pantry, diary, more]];
  return `<div class="wsHead wfHead"><h2>${brandLogo("table")}<small>${wfFreshHtml(food)}</small></h2><span class="lfHr">${WS_NEW}${wfOpenLink()}<a class="tb" href="${esc(WS_FOOD_URL + "#scan")}" target="_blank" rel="noopener">Scan ↗</a>${recipes ? `<button type="button" class="tb" data-lf="wfRecipesOf">Recipes (${recipes})</button>` : ""}${wfLive() ? "" : `<button type="button" class="tb" data-lf="wfPick">Read a new copy</button>`}${wfLink.id ? "" : `<button type="button" class="tb" data-lf="wfRemove">Remove copy</button>`}</span></div>
<div class="wsBody" data-fit><div class="wsCols n${n}" data-keep="wfCols">${cols.map((c) => `<div class="wsCol">${c.join("")}</div>`).join("")}</div></div>`;
}
wsAddPage({
  id: "food",
  label: PRODUCTS.table.name,
  render(el) {
    const food = wsDoc("_wn");
    lfHtml(el, food ? wfPageHtml(food) : wfStartHtml());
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
      lines = [...wfPlanned(), ...(food ? wfCardLines(food) : ["No copy of Morrow Table yet."])];
    const fresh = food
      ? `<p class="wsNext">${wfLive() ? "Last change" : "Copy from"} ${esc(wsAgo(food.at))}${wfOld(food) ? ", may be out of date" : ""}</p>`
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
