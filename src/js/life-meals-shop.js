/* ---- Meals view: cooking this week, the shopping list and the optional pantry ---- */
const LMV_STOCK_KEY = "todo-meals-pantry";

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
    .filter((b) => ctx.week.batches[b.id])
    .sort((a, b) => String(a.d || "9").localeCompare(String(b.d || "9")) || a.name.localeCompare(b.name));
  const rows = own.map((b) => lmvBatchRow(b, lmvDays())).join("");
  const earlier = lmvEarlier(ctx)
    .map(
      (b) =>
        `<span class="lmvLeft" draggable="true" data-lmvdrag="b:${esc(b.id)}"><b>${esc(b.name)}</b> ${lfCount(b.left, "portions")} free · ${esc(lmvWhen(b, lfToday() > ctx.mon ? lfToday() : ctx.mon))}</span>`,
    )
    .join("");
  const body =
    (rows ||
      `<div class="lfNone"><p>Nothing to cook yet. Click an empty meal, press “Cook” beside a recipe, or drag one onto a day.</p></div>`) +
    (earlier
      ? `<div class="lmvEarlier"><span class="lmvSec">Left from last week, drag onto a meal</span>${earlier}</div>`
      : "");
  const open = lmvOpenSlots(ctx.mon).length;
  return lfPanel("lmvCookP", {
    title: "Cooking this week",
    sub: own.length ? "Drag a dish onto a meal to use a portion" : "",
    actions: open ? `<span class="lmvCount">${lfCount(open, "open meals")}</span>` : "",
    body,
    cls: "lfGrow",
    flush: true,
  });
}
/* changes one batch of the shown week */
const lmvBatch = (batchId, fields, text) =>
  lmvDo(
    () =>
      lmvChange(lmvWeekId(lmvMonday()), (w) => {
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

/* ---------- shopping list ---------- */
const lmvAmounts = (list) => list.map((a) => lmQty(a)).join(" + ");
function lmvItemHtml(item) {
  const k = esc(item.key),
    amount = item.ticked ? "" : item.buy.length ? lmvAmounts(item.buy) : "in stock";
  const tip = item.from.length ? "For " + item.from.join(", ") : "Added by hand";
  const check = item.uncertain
    ? `<span class="lmvCheck"><i>please check: ${esc(item.stock.map((s) => lmQty(s) + (s.at ? " from " + lfDM(s.at) : "")).join(", "))}</i><button type="button" class="tb lmvMini" data-lf="lmvStill" data-key="${k}">Still have it</button><button type="button" class="tb lmvMini" data-lf="lmvGone" data-key="${k}">Gone</button></span>`
    : "";
  const drop =
    item.extra && !item.from.length
      ? `<button type="button" class="lfX" data-lf="lmvUnextra" data-key="${k}" aria-label="Remove ${esc(item.n)}" title="Remove">×</button>`
      : "";
  return `<li class="lmvItem${item.bought ? " got" : ""}${item.ticked ? " own" : ""}"><label data-tip="${esc(tip)}"><input type="checkbox" data-lfc="lmvBought" data-key="${k}" aria-label="Bought: ${esc(item.n)}"${item.bought ? " checked" : ""}><span>${esc(item.n)}</span><em>${esc(amount)}</em></label><button type="button" class="tb lmvMini${item.ticked ? " on" : ""}" data-lf="lmvHave" data-key="${k}" aria-pressed="${item.ticked}">have it</button>${drop}${check}</li>`;
}
function lmvPantryHtml() {
  const rows = Object.entries(lmvPantry().items)
    .filter(([, x]) => x)
    .map(
      ([key, x]) =>
        `<li><span>${esc(x.n || key)}</span><em>${esc(x.q == null ? "some" : lmQty(x))}${x.at ? " · " + lfDM(x.at) : ""}</em><button type="button" class="lfX" data-lf="lmvGone" data-key="${esc(key)}" aria-label="Remove ${esc(x.n || key)} from the pantry">×</button></li>`,
    )
    .join("");
  return `<details class="lmvPantry" data-keep="lmvPantry"><summary>Pantry (optional)</summary><label class="lmvRemember"><input type="checkbox" data-lfc="lmvRemember"${lmvRemember() ? " checked" : ""}>Remember what I mark “have it”. After ${LM_STOCK_DAYS} days I am asked again.</label><ul>${rows}</ul></details>`;
}
function lmvShopData(week) {
  return lmShopping(week, lmvRecipes(), lmvPantry());
}
function lmvShopPanel(ctx) {
  const groups = lmvShopData(ctx.week),
    all = groups.flatMap((g) => g.items),
    buy = all.filter((i) => i.buy.length && !i.bought).length;
  const list = groups.map((g) => `<h5>${esc(g.aisle)}</h5><ul>${g.items.map(lmvItemHtml).join("")}</ul>`).join("");
  const body =
    (list || `<div class="lfNone"><p>Empty. It fills from what you cook; you can also add items below.</p></div>`) +
    lmvPantryHtml();
  return lfPanel("lmvShopP", {
    title: "Shopping list",
    sub: all.length ? (buy ? `${buy} to buy` : "all done") : "",
    actions: `<button type="button" class="tb" data-lf="lmvCopy"${all.length ? "" : " disabled"}>Copy as text</button>`,
    body,
    foot: `<input id="lmvAdd" class="lmvIn" autocomplete="off" maxlength="80" placeholder="Add an item, e.g. 2 l milk" aria-label="Add an item to the shopping list"><button type="button" class="tb" data-lf="lmvAddItem">Add</button>`,
    cls: "lfGrow lmvShop",
    flush: true,
  });
}
const lmvShown = () => lmvWeekId(lmvMonday());
const lmvItem = (key) =>
  lmvShopData(lmvWeek(lmvShown()))
    .flatMap((g) => g.items)
    .find((i) => i.key === key);
/* sets or removes week.have / week.bought */
function lmvTick(field, key, on, text) {
  return lmvDo(
    () =>
      lmvChange(lmvShown(), (w) => {
        if (on) w[field][key] = on;
        else delete w[field][key];
        return [field];
      }),
    text,
  );
}
/* keeps how much was bought, so that a dish added later asks for the rest */
LF_ACT.lmvBought = (f) => {
  const item = lmvItem(f.dataset.key),
    got = (item?.got || []).map((a) => ({ ...a }));
  for (const a of item?.buy || []) lmAddAmount(got, a);
  const text = `${item?.n || "Item"}: ${f.checked ? "bought" : "open again"}`;
  return lmvTick("bought", f.dataset.key, f.checked && (got.length ? got : true), text);
};
function lmvRemember() {
  try {
    return localStorage.getItem(LMV_STOCK_KEY) === "1";
  } catch (e) {
    console.error(e);
    return false;
  }
}
LF_ACT.lmvRemember = (f) => {
  try {
    localStorage.setItem(LMV_STOCK_KEY, f.checked ? "1" : "0");
  } catch (e) {
    console.error(e);
  }
};
/* changes the pantry items; edit(items) returns false when there is nothing to do */
function lmvStockChange(edit) {
  const items = { ...lmvPantry().items };
  return edit(items) === false ? null : { _mp: { items } };
}
LF_ACT.lmvHave = (b) => {
  const key = b.dataset.key,
    item = lmvItem(key);
  if (!item) return;
  const on = !item.ticked,
    need = item.need.find((a) => a.q !== null) || { q: null, u: "" };
  return lmvDo(
    () => {
      const week = lmvChange(lmvShown(), (w) => {
        if (on) w.have[key] = true;
        else delete w.have[key];
        return ["have"];
      });
      if (!on || !lmvRemember()) return week;
      return { ...week, ...lmvStockChange((items) => void (items[key] = { n: item.n, ...need, at: lfToday() })) };
    },
    `${item.n}: ${on ? "have it" : "needed again"}`,
  );
};
/* pantry entries are matched by name, whatever key they were stored under */
const lmvStockKeys = (items, key) => Object.keys(items).filter((k) => items[k] && lmKey(items[k].n || k) === key);
LF_ACT.lmvStill = (b) =>
  lmvDo(
    () =>
      lmvStockChange((items) => {
        for (const k of lmvStockKeys(items, b.dataset.key)) items[k] = { ...items[k], at: lfToday(), exp: undefined };
      }),
    "Pantry updated",
  );
LF_ACT.lmvGone = (b) =>
  lmvDo(
    () =>
      lmvStockChange((items) => {
        for (const k of lmvStockKeys(items, b.dataset.key)) delete items[k];
      }),
    "Removed from the pantry",
  );
LF_ACT.lmvAddItem = async () => {
  const field = $("lmvAdd"),
    text = field.value,
    item = lmParseIng(text);
  if (!item || !lmKey(item.n)) return field.focus();
  field.value = "";
  const ok = await lmvDo(
    () =>
      lmvChange(lmvShown(), (w) => {
        const key = lmKey(item.n);
        w.extra.push(item);
        delete w.bought[key];
        delete w.have[key];
        return ["extra", "bought", "have"];
      }),
    `${item.n} added to the list`,
  );
  if (!ok && $("lmvAdd")) $("lmvAdd").value = text;
};
LF_ACT.lmvUnextra = (b) =>
  lmvDo(
    () =>
      lmvChange(lmvShown(), (w) => {
        w.extra = w.extra.filter((x) => lmKey(x.n) !== b.dataset.key);
        return ["extra"];
      }),
    "Removed from the list",
  );
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.repeat && e.target.id === "lmvAdd") LF_ACT.lmvAddItem();
});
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
