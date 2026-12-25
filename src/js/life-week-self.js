/* ---- Life, next week: "I'll plan myself" ----
   Left what still needs time, right the week by the hour. Three ways lead to the same block: drag an item into the week ·
   click an item, then a time (free times are marked, the best ones named) · click a time, then an item. By keyboard the
   named times are buttons, and "Another time" takes a typed one. What is placed by hand is locked: planning again
   leaves it where it is.
     nw.sel   the key of the chosen item     nwTray(ctx) → [{label, items}]     nwPut(item, s, e) */
function nwTray(ctx) {
  const tasks = nwTaskList(),
    group = (label, items) => ({ label, items: items.filter(Boolean) });
  const pack = (list, more = {}) => list.length && { ...list[0], n: list.length, ...more };
  const task = (t) =>
    pack(nwTaskItems(t, nw.ops), {
      note: [t.late ? "overdue" : t.due ? "due " + lfDayText(t.due) : "", t.how === "assumed" ? "length assumed" : ""]
        .filter(Boolean)
        .join(" · "),
      bad: t.late,
    });
  const goals = ctx.goals.filter((g) => !["ignore"].includes(g.auto));
  const goal = (g) =>
    pack(nwGoalItems(ctx, nw.ops, [g]), {
      note: `${lfNum(Math.min(g.have + nw.ops.filter((o) => o.goalId === g.id && nwOpen(o)).length, 99))} of ${lfNum(g.target)}`,
    });
  const flex = (g) => ({
    ...{
      key: "flex:" + g.id,
      q: "goal:" + g.id,
      name: g.name,
      minutes: g.minutes,
      prefs: g.prefs,
      windows: ctx.windows,
      n: Math.ceil(g.flex),
    },
    note: "optional",
    op: { kind: "session", goalId: g.id, cat: g.cat || "Privat" },
  });
  const wanted = tasks.filter((t) => ["plan", "self", "flex"].includes(t.pick)),
    rest = tasks.filter((t) => t.pick === "leave" || t.pick === "next");
  return [
    group("Tasks", wanted.map(task)),
    group("Goals", goals.filter((g) => g.auto !== "flex").map(goal)),
    group(
      "Meals and errands",
      [...nwPrepItems(ctx, nw.ops), ...nwMealItems(ctx, nw.ops)].map((x) => ({ ...x, n: 1 })),
    ),
    group("Optional, only if you like", goals.filter((g) => g.flex > 0).map(flex)),
    group("Can wait", rest.map(task)),
  ].filter((g) => g.items.length);
}
const nwTrayItem = (ctx, key = nw.sel) =>
  nwTray(ctx)
    .flatMap((g) => g.items)
    .find((x) => x.key === key);
/* the best free times of an item; by hand no daily limit applies */
function nwBest(ctx, it, max = 4) {
  const item = { ...it, ...it.op };
  const q = {
    ...lwItemQuery(nwAsked(ctx, nw.ops), item, nw.ops, ctx.now),
    avoid: nw.answers.avoid?.[it.op.goalId],
    windows: it.windows || ctx.windows,
    max,
  };
  return lwSlots(q);
}
/* free stretches that are long enough: [{d, s, e, good}] */
function nwZones(ctx, it) {
  const item = { ...it, ...it.op },
    q = { ...lwItemQuery({ ...nwAsked(ctx, nw.ops), buffer: 0 }, item, nw.ops, ctx.now), keepfree: ctx.keepfree },
    blocked = lwBlocked(q);
  return nwDays().flatMap((d) => {
    const lo = Math.max(lwAt(d, 420), ctx.now),
      hi = lwAt(d, 1320);
    return lrMinus(lo, Math.max(lo, hi), blocked)
      .filter(([s, e]) => e - s >= it.minutes * LW_MIN)
      .flatMap(([s, e]) => {
        const p = it.prefs;
        if (!p || !lwInPrefs({ days: p.days }, s, s, d)) return [{ d, s, e }];
        const [a, b] = [Math.max(s, lwAt(d, lfMinOfDay(p.from, 0))), Math.min(e, lwAt(d, lfMinOfDay(p.to, 1440)))];
        return b - a >= it.minutes * LW_MIN
          ? [
              { d, s, e },
              { d, s: a, e: b, good: true },
            ]
          : [{ d, s, e }];
      });
  });
}
/* a block where the user wants it; clashes are allowed to stand and are marked */
function nwPut(it, s, e = s + it.minutes * LW_MIN) {
  if (!nwInWeek(s) || e > lwAt(lfYmd(s), 1440)) return toast("A block has to stay inside one day of this week.");
  if (s < Date.now()) return toast("This time is over.");
  const ctx = nwCtx();
  nwDo(() => {
    nw.ops.push(nwNewOp({ ...it.op, name: it.name, q: it.q, s, e, src: "user", locked: true }));
    const id = it.op.taskId || (it.op.step && "step:" + it.op.step),
      g = !it.op.step && ctx.goals.find((x) => x.id === it.op.goalId);
    if (id && !["plan", "self"].includes(nwTaskById(id)?.pick || "plan")) nw.answers.tasks = { ...nw.answers.tasks, [id]: "self" };
    const n = g && Math.ceil(g.have) + nw.ops.filter((o) => o.goalId === g.id && !o.step && nwOpen(o)).length;
    if (g && n > g.target) nw.answers.want = { ...nw.answers.want, [g.id]: n };
    nwForget(it.key);
    if (!(it.n > 1)) nw.sel = "";
  });
}

/* ---------- the list ---------- */
function nwTrayRow(ctx, it) {
  const on = nw.sel === it.key;
  const row = `<button type="button" class="nwTr" data-lf="nwSel" data-key="${esc(it.key)}" aria-pressed="${on}" title="${esc(it.name)}: click, then choose a time, or drag it into the week"><b>${esc(it.name.replace(/ \(\d+\/\d+\)$/, ""))}</b><small${it.bad ? ' class="red"' : ""}>${esc(it.note || "")}</small><em>${effTxt(it.minutes)}${it.n > 1 ? ` ×${it.n}` : ""}</em></button>`;
  if (!on) return `<li>${row}</li>`;
  const best = nwBest(ctx, it),
    why = best[0]
      ? `Best: ${nwWhen(best[0])}, ${best[0].why}.`
      : lwWhyNot(
          { ...nwAsked(ctx, nw.ops), windows: it.windows || ctx.windows },
          { ...it, ...it.op },
          lwItemQuery(nwAsked(ctx, nw.ops), { ...it, ...it.op }, nw.ops, ctx.now),
        ) + ".";
  const chips = best.map((x) => `<button type="button" class="tb" data-lf="nwPutAt" data-s="${x.s}">${esc(nwWhen(x))}</button>`).join("");
  return `<li class="on">${row}<div class="nwTb"><p>${esc(why[0].toUpperCase() + why.slice(1))}</p>${chips}<button type="button" class="tb" data-lf="nwPutElse">Another time …</button></div></li>`;
}
function nwSelfHtml(ctx) {
  const tray = nwTray(ctx),
    main = tray.filter((g) => g.label !== "Can wait"),
    wait = tray.find((g) => g.label === "Can wait"),
    left = lfSum(main.filter((g) => !g.label.startsWith("Opt")).flatMap((g) => g.items.map((x) => x.n)));
  const open = nw.trips.find((t) => !t.is || t.is === "later"),
    ask = open
      ? `<div class="nwRe"><span>“${esc(open.name)}” is not answered yet. Blocks on these days are marked.</span><button type="button" class="tb" data-lf="nwStep" data-q="${esc(nwTripId(open))}:what">Answer</button></div>`
      : "";
  const list = (g) => `<h4>${g.label}</h4><ul class="nwTy">${g.items.map((x) => nwTrayRow(ctx, x)).join("")}</ul>`;
  const chosen = tray.flatMap((g) => g.items).find((x) => x.key === nw.sel);
  const text = chosen
    ? "Click a time in the week. Green times are free."
    : left
      ? "Drag one into the week, or click it and then click a time."
      : nw.ops.some((o) => o.kind !== "rest")
        ? "Everything has its time."
        : "Click a free time to add an appointment.";
  const all = left
    ? `<div class="nwAc"><button type="button" class="tb" data-lf="nwFill">Find times for the rest</button>${chosen ? `<button type="button" class="tb" data-lf="nwSel" data-key="">Cancel</button>` : ""}</div>`
    : "";
  return nwCard(
    chosen
      ? `When do you want “${chosen.name.replace(/ \(\d+\/\d+\)$/, "")}”?`
      : left
        ? `${left} still ${left === 1 ? "needs" : "need"} a time`
        : nw.ops.some((o) => o.kind !== "rest")
          ? "All done"
          : "Nothing left to plan",
    text,
    `${ask}${all}${main.map(list).join("")}${wait ? `<details class="nwDt" data-keep="nwWait"><summary>${lfCount(wait.items.length, "tasks")} can wait</summary><ul class="nwTy">${wait.items.map((x) => nwTrayRow(ctx, x)).join("")}</ul></details>` : ""}`,
  );
}
LF_ACT.nwSel = (b) => {
  if (Date.now() - nwDragged < 300) return;
  nw.sel = nw.sel === b.dataset.key ? "" : b.dataset.key;
  lfDraw();
};
LF_ACT.nwPutAt = (b) => {
  const it = nwTrayItem(nwCtx());
  if (it) nwPut(it, +b.dataset.s);
};
LF_ACT.nwFill = () =>
  nwDo(() => {
    const ctx = nwCtx();
    nw.sel = "";
    if (nw.answers.spread === "manual") nw.answers.spread = "balanced";
    const before = nw.ops,
      un = [];
    for (const it of nwTray(ctx)
      .filter((g) => !/^(Opt|Can)/.test(g.label))
      .flatMap((g) => g.items)) {
      const items = it.key.startsWith("task:")
        ? nwTaskItems(nwTaskById(it.key.slice(5)), nw.ops)
        : it.key.startsWith("goal:")
          ? nwGoalItems(ctx, nw.ops, [ctx.goals.find((g) => "goal:" + g.id === it.key)])
          : [it];
      const r = nwPlace(ctx, nw.ops, items);
      nw.ops = [...nw.ops, ...r.ops];
      un.push(...r.un);
    }
    nw.answers.un = un.length ? { self: un } : {};
    if (un.length)
      setTimeout(
        () =>
          toast(
            `${lfCount(nw.ops.length - before.length, "blocks")} added. No free time for ${nwList(un.slice(0, 3).map((u) => u.name))}: ${un[0].why}.`,
            null,
            9000,
          ),
        0,
      );
  });
/* a typed time for the chosen item */
LF_ACT.nwPutElse = (b) => {
  const it = nwTrayItem(nwCtx());
  if (!it) return;
  const pop = lfPop(
    b,
    `<div class="nwPo"><h4>${esc(it.name)}</h4><div id="nwTf"></div><p class="lfErr" id="nwPe" role="alert"></p><div class="lfPopA"><span class="lfSp"></span><button type="button" class="tb pri" data-enter data-lf="nwPutTyped">Use this time</button></div></div>`,
    "Another time",
  );
  if (!pop) return;
  const probe = { id: "new", ...it.op, name: it.name };
  nwPopAt = timeFields($("nwTf"), {
    ids: { date: "nwPd", s: "nwPs", d: "nwPl", e: "nwPx" },
    message: (val) => nwTypedText(probe, val),
    onChange: () => ($("nwPe").textContent = ""),
  });
  nwPopAt.set({ date: nwDays().find((d) => d >= lfToday()) || nw.week, d: it.minutes });
  lfPopPlace(pop, b.getBoundingClientRect());
  nwPopAt.focus("s");
};
LF_ACT.nwPutTyped = () => {
  const val = nwPopAt.read(),
    it = nwTrayItem(nwCtx());
  const r = val.ready ? nwTyped({ id: "new", ...it?.op }, val) : { bad: val.error || "Enter a start." };
  if (r.bad) return ($("nwPe").textContent = r.bad);
  lfPopClose();
  if (it) nwPut(it, val.startMs, val.endMs);
};

/* ---------- a click into the week ---------- */
/* a time first: what fits there. An item first: it goes there */
function nwGridClick(e) {
  const col = e.target.closest?.(".nwCo");
  if (!col || nw?.step !== "self" || nw.run || Date.now() - nwDragged < 300 || e.target.closest(".nwOp,.nwEv")) return;
  const at = nwAtPoint(e.clientX, e.clientY),
    s = lwAt(col.dataset.d, at.min),
    ctx = nwCtx(),
    it = nw.sel && nwTrayItem(ctx);
  if (it) return nwPut(it, s);
  if (s < ctx.now) return;
  const items = nwTray(ctx).flatMap((g) => g.items),
    fits = (x) => nwZones(ctx, x).some((z) => z.d === col.dataset.d && s >= z.s && s + x.minutes * LW_MIN <= z.e);
  const list = items.filter(fits).slice(0, 8);
  const row = (x) =>
    `<button type="button" class="nwA" data-lf="nwPutHere" data-key="${esc(x.key)}" data-s="${s}"><b>${esc(x.name)}</b><small>${effTxt(x.minutes)}</small></button>`;
  const spot = document.createElement("button");
  Object.assign(spot, { type: "button", className: "nwSpot", tabIndex: -1 });
  spot.style.cssText = `position:fixed;left:${e.clientX}px;top:${e.clientY}px;width:1px;height:1px;opacity:0`;
  $("life").append(spot);
  lfPop(
    spot,
    `<div class="nwPo"><h4>${esc(lfDayText(col.dataset.d))} ${nwClock(s)}</h4>${list.length ? `<div class="nwAs">${list.map(row).join("")}</div>` : `<p class="lfAskT">Nothing from your list fits here.</p>`}<div class="lfPopA"><button type="button" class="tb" data-lf="nwAddEvent" data-d="${col.dataset.d}" data-min="${at.min}">Add an appointment</button></div></div>`,
    "What goes here?",
  );
  setTimeout(() => spot.remove(), 0);
}
document.addEventListener("click", nwGridClick);
LF_ACT.nwPutHere = (b) => {
  const it = nwTrayItem(nwCtx(), b.dataset.key);
  lfPopClose();
  if (it) nwPut(it, +b.dataset.s);
};
/* half of a task now, the other half at the next good time */
LF_ACT.nwHalf = (b) => {
  const op = nw.ops.find((o) => o.id === b.dataset.op),
    half = Math.round((op.e - op.s) / 2 / LW_STEP) * LW_STEP;
  lfPopClose();
  const ctx = nwCtx(),
    first = { ...op, e: op.s + half },
    n = nw.ops.filter((o) => o.taskId === op.taskId).length + 1;
  const others = nw.ops.map((o) => (o === op ? first : o));
  const { id, s, e, status, src, name, q, ...rest } = op;
  const base = op.name.replace(/ \(\d+\/\d+\)$/, "");
  const r = nwPlace(ctx, others, [
    {
      key: "task:" + op.taskId,
      q,
      name: base,
      minutes: (op.e - first.e) / LW_MIN,
      due: nwTaskById(op.taskId)?.due || "",
      op: { ...rest, locked: false },
    },
  ]);
  if (!r.ops.length) return toast(`No free time for the second half: ${r.un[0].why}.`);
  nwDo(() => {
    nw.ops = nwNumber([...others, ...r.ops], op.taskId, base, n);
  });
};
/* the sessions of one task in time order: "Name (1/3)" */
function nwNumber(ops, taskId, base, n) {
  let i = 0;
  return nwSorted(ops).map((o) => (o.taskId === taskId ? { ...o, part: ++i, parts: n, name: `${base} (${i}/${n})` } : o));
}
