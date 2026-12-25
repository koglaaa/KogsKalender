/* ---- Meals view: cooking this week, and what is missing for it ---- */

/* ---------- cooking this week ---------- */
function lmvBatchRow(b, days) {
  const id = esc(b.id),
    dayOpts = [["", "No day"], ...days.map((d) => [d, lfDayText(d)])];
  if (b.d && !days.includes(b.d)) dayOpts.push([b.d, lfDayText(b.d)]);
  const assigned = `${b.planned} of ${lmNumber(b.made)} assigned`;
  return `<div class="lmvBatch${b.done ? " cooked" : ""}" draggable="true" data-lmvdrag="b:${id}"><b title="${esc(b.name)}">${esc(b.name)}</b><span class="lmvStep"><button type="button" class="tb" data-lf="lmvPortions" data-id="${id}" data-by="-1" aria-label="Fewer portions"${b.made <= 1 ? " disabled" : ""}>−</button><em>${esc(lfNum(b.made))}</em><button type="button" class="tb" data-lf="lmvPortions" data-id="${id}" data-by="1" aria-label="More portions">+</button></span><select class="lfSel" data-lfc="lmvDay" data-id="${id}" aria-label="Cooking day of ${esc(b.name)}">${lfOptions(dayOpts, b.d || "")}</select><span class="lmvAs${b.over ? " lmvWarn" : ""}">${b.over ? `${b.over} more than made` : assigned}</span><label class="lmvDone"><input type="checkbox" data-lfc="lmvCooked" data-id="${id}"${b.done ? " checked" : ""}>cooked</label><button type="button" class="lfX" data-lf="lmvDrop" data-id="${id}" aria-label="Remove ${esc(b.name)}" title="Remove">×</button></div>`;
}
/* portions of earlier weeks that are still free */
function lmvEarlier(ctx) {
  const mine = ctx.week.batches;
  return [...ctx.batches.values()].filter(
    (b) => !mine[b.id] && b.left && b.d && b.d < ctx.mon && lfDiff(b.d, ctx.mon) <= 7,
  );
}
function lmvCookPanel(ctx) {
  const own = [...ctx.batches.values()]
    /* also what is cooked in these days for the week after; breakfast is a routine and stands in the week only */
    .filter((b) => (ctx.week.batches[b.id] || (b.d >= ctx.mon && b.d <= lfAdd(ctx.mon, 6))) && !lmvIsBreakfast(b))
    .sort((a, b) => String(a.d || "9").localeCompare(String(b.d || "9")) || a.name.localeCompare(b.name));
  const rows = own.map((b) => lmvBatchRow(b, lmvDays())).join("");
  const earlier = lmvEarlier(ctx)
    .map(
      (b) =>
        `<span class="lmvLeft" draggable="true" data-lmvdrag="b:${esc(b.id)}"><b>${esc(b.name)}</b> ${lfCount(b.left, "portions")} free · ${esc(lmvWhen(b, lfToday() > ctx.mon ? lfToday() : ctx.mon))}</span>`,
    )
    .join("");
  const bars = mgSesBar(ctx, (s) => s.d >= ctx.mon);
  const body =
    (bars ? `<div class="mgBars">${bars}</div>` : "") +
    (rows ||
      (bars || mgOn() ? "" : `<div class="lfNone"><p>Nothing to cook yet. Click an empty meal, or drag a recipe onto a day.</p></div>`)) +
    (earlier
      ? `<div class="lmvEarlier"><span class="lmvSec">Left from last week, drag onto a meal</span>${earlier}</div>`
      : "");
  /* a panel without anything to say would only take the room */
  if (!body) return "";
  const open = lmvOpenSlots(ctx.mon).filter((k) => !(mgOn() && mg.d.plan[k])).length;
  return lfPanel("lmvCookP", {
    title: "Cooking this week",
    sub: own.length ? "Drag a dish onto a meal to use a portion" : "",
    actions: open ? `<span class="lmvCount">${lfCount(open, "meals")} to plan</span>` : "",
    body,
    cls: rows ? "lfGrow" : "",
    flush: true,
  });
}
/* changes one batch of the shown week */
const lmvBatch = (batchId, fields, text) =>
  lmvDo(
    () =>
      lmvChange(lmvBatches().get(batchId)?.doc || lmvShown(), (w) => {
        const b = w.batches[batchId];
        if (!b) return null;
        w.batches[batchId] = { ...b, ...(typeof fields === "function" ? fields(b) : fields) };
        return ["batches"];
      }),
    text,
  );
const lmvNameOf = (batchId) => lmvBatches().get(batchId)?.name || "Dish";
LF_ACT.lmvPortions = (b) =>
  lmvBatch(
    b.dataset.id,
    (x) => ({ portions: Math.max(1, (lmNumber(x.portions) || 0) + +b.dataset.by) }),
    `${lmvNameOf(b.dataset.id)}: portions changed`,
  );
LF_ACT.lmvDay = (f) =>
  lmvBatch(f.dataset.id, { d: f.value || null }, `${lmvNameOf(f.dataset.id)}: cooking day changed`);
LF_ACT.lmvCooked = (f) =>
  lmvBatch(f.dataset.id, { done: f.checked }, `${lmvNameOf(f.dataset.id)}: ${f.checked ? "cooked" : "not cooked yet"}`);
/* the batch and every meal that was to use it */
LF_ACT.lmvDrop = (b) => {
  const id = b.dataset.id,
    name = lmvNameOf(id),
    block = lmvWeeks().some((w) => w.batches?.[id]?.eventId);
  return lmvDo(
    () => {
      const changes = {};
      for (const w of lmvWeeks())
        Object.assign(
          changes,
          lmvChange(w.id, (week) => {
            const keys = [];
            for (const [k, s] of Object.entries(week.slots))
              if (s?.batch === id) (delete week.slots[k], (keys[0] = "slots"));
            if (week.batches[id]) (delete week.batches[id], keys.push("batches"));
            return keys.length ? keys : null;
          }),
        );
      return changes;
    },
    `${name} removed from cooking${block ? ". Its block stays in your calendar" : ""}`,
  );
};

/* ---------- what the week still needs ---------- */
/* The shopping list itself is in Morrow Table: what is missing here goes there with one click, and what is bought there
   comes back as stock. */
const lmvAmounts = (list) => list.map((a) => lmQty(a)).join(" + ");
const lmvMissing = (item) => item.buy.length > 0 && !item.bought;
/* names on the shopping list of Morrow Table, as keys */
const lmvListed = () => new Set((wsDoc("_wn")?.shop || []).map((x) => lmKey(x.name)));
function lmvItemHtml(item, listed, preview) {
  const k = esc(item.key),
    missing = lmvMissing(item),
    why = item.ticked ? "you have it" : item.bought ? "bought" : "in stock",
    tip = item.from.length ? "For " + item.from.join(", ") : "Added by hand";
  const ask =
    item.uncertain && missing
      ? `<small class="lmvCheck">Check: ${esc(item.stock.map((s) => lmQty(s) + (s.at && s.at !== lfToday() ? " from " + lfDM(s.at) : " at home")).join(", "))}</small>`
      : "";
  const drop =
    !preview && item.extra && !item.from.length
      ? `<button type="button" class="lfX" data-lf="lmvUnextra" data-key="${k}" aria-label="Remove ${esc(item.n)}" title="Remove">×</button>`
      : "";
  const have =
    !preview && (missing || item.ticked)
      ? `<button type="button" class="tb lmvMini" data-lf="lmvHave" data-key="${k}" aria-label="${esc(item.n)}: ${item.ticked ? "needed after all" : "I have it"}">${item.ticked ? "Needed" : "Have it"}</button>`
      : "";
  return `<li class="lmvItem${missing ? "" : " own"}"><span data-tip="${esc(tip)}"><b>${esc(item.n)}</b>${ask}</span><em>${esc(missing ? lmvAmounts(item.buy) : why)}</em>${
    missing && listed.has(item.key) ? '<i class="lmvOn">on Shopping</i>' : ""
  }${have}${drop}</li>`;
}
function lmvPantryHtml() {
  const rows = Object.entries(lmvOwnStock())
    .filter(([, x]) => x)
    .map(
      ([key, x]) =>
        `<li><span>${esc(x.n || key)}</span><em>${esc(x.q == null ? "some" : lmQty(x))}${x.at ? " · " + lfDM(x.at) : ""}</em><button type="button" class="lfX" data-lf="lmvGone" data-key="${esc(key)}" aria-label="Remove ${esc(x.n || key)}">×</button></li>`,
    )
    .join("");
  return rows
    ? `<details class="lmvPantry" data-keep="lmvPantry"><summary>Noted here before Morrow Table had a pantry</summary><ul>${rows}</ul></details>`
    : "";
}
function lmvShopData(week) {
  return lmShopping(week, lmvRecipes(), lmvPantry());
}
/* missing and not yet on the list of Morrow Table */
function lmvToSend(week) {
  const listed = lmvListed();
  /* what a demo dish needs stays here: Shopping is shared with other devices */
  return lmvShopData(dmStrip(week)).flatMap((g) => g.items.filter((x) => lmvMissing(x) && !listed.has(x.key)).map((x) => ({ ...x, aisle: g.aisle })));
}
function lmvShopPanel(ctx) {
  const groups = lmvShopData(ctx.week),
    listed = lmvListed(),
    all = groups.flatMap((g) => g.items),
    missing = all.filter(lmvMissing),
    rest = all.filter((x) => !lmvMissing(x)),
    send = lmvToSend(ctx.week).length;
  const list = groups
    .map((g) => [g.aisle, g.items.filter(lmvMissing)])
    .filter(([, items]) => items.length)
    .map(([aisle, items]) => `<section><h5>${esc(aisle)}</h5><ul>${items.map((x) => lmvItemHtml(x, listed, ctx.preview)).join("")}</ul></section>`)
    .join("");
  const none = all.length ? "Everything for this week is at home." : "Pick a dish for a day, and what is missing for it stands here.";
  const body =
    ((list && `<div class="lmvCols">${list}</div>`) || `<div class="lfNone"><p>${none}</p></div>`) +
    (rest.length
      ? `<details class="lmvPantry" data-keep="lmvRest"><summary>At home or bought (${rest.length})</summary><ul>${rest.map((x) => lmvItemHtml(x, listed, ctx.preview)).join("")}</ul></details>`
      : "") +
    lmvPantryHtml() +
    mgStaplesHtml(ctx);
  return lfPanel("lmvShopP", {
    title: ctx.preview ? "Missing for your draft" : "Missing for this week",
    sub: missing.length ? lfCount(missing.length, "items") : "",
    actions: missing.length && !ctx.preview ? `<button type="button" class="tb" data-lf="lmvCopy">Copy as text</button>` : "",
    body,
    foot: missing.length
      ? `<button type="button" class="tb" data-lf="wtTab" data-page="shopping">Open Shopping</button><span class="lfSp"></span>${
          send && !ctx.preview ? `<button type="button" class="tb pri" data-lf="lmvSend">Add ${lfCount(send, "items")} to Shopping</button>` : ""
        }`
      : "",
    cls: `${all.length ? "lfGrow " : ""}lmvShop`,
    flush: true,
  });
}
LF_ACT.lmvSend = () => lmvTell(lmvToSend(lmvWeek(lmvShown())));
function lmvTell(list) {
  const items = list.flatMap((x) =>
    /* two amounts that cannot be added up are two lines on the list */
    x.buy.map((a) => ({ name: x.n, foodId: null, q: a.q, u: a.q === null ? null : a.u === "pcs" ? "pc" : a.u, aisle: "", need: x.from, src: "recipe" })),
  );
  if (items.length) wtTell({ say: "add", items });
}
const lmvShown = () => lmvWeekId(lmvMonday());
const lmvItem = (key) =>
  lmvShopData(lmvWeek(lmvShown()))
    .flatMap((g) => g.items)
    .find((i) => i.key === key);
/* changes the pantry items; edit(items) returns false when there is nothing to do */
function lmvStockChange(edit) {
  const items = { ...lmvOwnStock() };
  return edit(items) === false ? null : { _mp: { items } };
}
LF_ACT.lmvHave = (b) => {
  const key = b.dataset.key,
    item = lmvItem(key);
  if (!item) return;
  return lmvDo(
    () =>
      lmvChange(lmvShown(), (w) => {
        if (item.ticked) delete w.have[key];
        else w.have[key] = true;
        return ["have"];
      }),
    `${item.n}: ${item.ticked ? "needed after all" : "you have it"}`,
  );
};
/* pantry entries are matched by name, whatever key they were stored under */
const lmvStockKeys = (items, key) => Object.keys(items).filter((k) => items[k] && lmKey(items[k].n || k) === key);
LF_ACT.lmvGone = (b) =>
  lmvDo(
    () =>
      lmvStockChange((items) => {
        for (const k of lmvStockKeys(items, b.dataset.key)) delete items[k];
      }),
    "Removed from the pantry",
  );
LF_ACT.lmvUnextra = (b) =>
  lmvDo(
    () =>
      lmvChange(lmvShown(), (w) => {
        w.extra = w.extra.filter((x) => lmKey(x.n) !== b.dataset.key);
        return ["extra"];
      }),
    "Removed from the list",
  );
/* what is still to buy, by aisle */
function lmvShopText() {
  const groups = lmvShopData(lmvWeek(lmvShown()));
  const blocks = groups
    .map((g) => {
      const lines = g.items
        .filter((i) => i.buy.length && !i.bought)
        .map((i) => `- ${i.n}${i.buy.some((a) => a.q !== null) ? ": " + lmvAmounts(i.buy) : ""}`);
      return lines.length ? g.aisle[0].toUpperCase() + g.aisle.slice(1) + "\n" + lines.join("\n") : "";
    })
    .filter(Boolean);
  return [`Shopping ${lmvWeekLabel(lmvMonday())}`, ...blocks].join("\n\n");
}
LF_ACT.lmvCopy = async () => {
  const text = lmvShopText();
  try {
    await navigator.clipboard.writeText(text);
    toast("Shopping list copied");
  } catch (e) {
    console.error(e);
    const d = lfDlg("lmvCopyDlg", {
      title: "Copy the list",
      sub: "Copying is blocked here. Press Ctrl+C or Cmd+C.",
      cls: "small",
      body: `<textarea class="lmvCopyT" rows="14" readonly aria-label="Shopping list">${esc(text)}</textarea>`,
    });
    d.querySelector("textarea").select();
  }
};
