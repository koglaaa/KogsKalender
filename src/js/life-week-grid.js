/* ---- Life, next week: the week calendar ----
   Seven days from an hour before the working window to 23:00 (longer when something lies outside). Existing events
   are solid and fixed, drafts are dashed and can be dragged, resized, moved with the arrow keys and opened. Times are
   placed by the clock, so days with a clock change look like every other day. */
const NW_DRAG_PX = 4;
let nwDrag = null,
  nwDragged = 0;

/* minutes after midnight on day d as the clock shows them; 0 and 1440 outside the day */
function nwMinOn(d, ms) {
  if (ms <= lwAt(d, 0)) return 0;
  if (ms >= lwAt(d, 1440)) return 1440;
  const x = new Date(ms);
  return x.getHours() * 60 + x.getMinutes();
}
/* first and last hour drawn */
function nwHours(list) {
  const days = nwDays();
  let a = Math.min(...days.map((d) => Math.floor(dayWindow(lfParse(d)).from))) - 1,
    b = 23;
  for (const x of list)
    for (const d of days) {
      if (x.e <= lwAt(d, 0) || x.s >= lwAt(d, 1440)) continue;
      a = Math.min(a, Math.floor(nwMinOn(d, x.s) / 60));
      b = Math.max(b, Math.ceil(nwMinOn(d, x.e) / 60));
    }
  return [Math.max(0, a), Math.min(24, b)];
}
/* side by side where times overlap: Map item → [lane, lanes] */
function nwLanes(list) {
  const out = new Map();
  let group = [],
    ends = [],
    until = 0;
  const close = () => group.forEach((x) => (out.get(x)[1] = ends.length));
  for (const x of [...list].sort((a, b) => a.s - b.s || b.e - a.e)) {
    if (x.s >= until) {
      close();
      group = [];
      ends = [];
    }
    let i = ends.findIndex((e) => e <= x.s);
    if (i < 0) i = ends.length;
    ends[i] = x.e;
    out.set(x, [i, 1]);
    group.push(x);
    until = Math.max(until, x.e);
  }
  close();
  return out;
}

/* ---------- drawing ---------- */
function nwBox(d, x, [h0, h1], lane = [0, 1]) {
  const span = (h1 - h0) * 60,
    a = Math.max(nwMinOn(d, x.s), h0 * 60) - h0 * 60,
    b = Math.min(nwMinOn(d, x.e), h1 * 60) - h0 * 60;
  const pct = (n) => lfRound((n / span) * 100, 3);
  return `top:${pct(a)}%;height:${pct(Math.max(15, b - a))}%;left:calc(var(--o, 0px) + (100% - var(--o, 0px) - 4px) * ${lfRound(lane[0] / lane[1], 4)});width:calc((100% - var(--o, 0px) - 4px) * ${lfRound(1 / lane[1], 4)} - 1px)`;
}
/* how much text fits: the name alone, or one line each for name and time */
const nwShort = (x) => ((x.e - x.s) / 6e4 < 45 ? " short" : (x.e - x.s) / 6e4 < 90 ? " mid" : "");
function nwEventHtml(d, x, hours, lane, own) {
  const time = nwClock(x.s) + "–" + nwClock(x.e),
    cls = "nwEv" + nwShort(x) + (x.free ? " free" : "") + (x.e < Date.now() ? " past" : "");
  const label = `${x.name}, ${time}${x.free ? ", does not block" : ""}`;
  const role = own
    ? `role="button" tabindex="0" data-lf="nwOpenEv" data-ev="${esc(x.id)}" aria-label="${esc(label + ", added by the app. Arrow keys move it.")}" title="${esc(label + ". Added by the app: drag it to another time, or click")}"`
    : `role="img" aria-label="${esc(label)}" title="${esc(label)}"`;
  return `<div class="${cls}${own ? " mine" : ""}" style="--c:var(${tlCatVar(x.cat)});${nwBox(d, x, hours, lane)}" ${role}><b>${esc(x.name)}</b><small>${time}</small></div>`;
}
const NW_LOCK = '<svg class="nwLc" viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="5.5" width="8" height="5.5" rx="1"/><path d="M4 5.5V4a2 2 0 0 1 4 0v1.5"/></svg>';
const NW_KIND = {
  session: "Session",
  cook: "Cooking",
  shop: "Shopping",
  task: "Task",
  rest: "Kept free",
  event: "Event",
};
function nwOpState(ctx, o) {
  const hits = nwHits(ctx, o),
    allowed = (ctx.conf.get(o.id) || []).filter((c) => c.ok);
  if (hits.length) return { cls: " clash", mark: "!", text: hits.map(nwHitText).join(", ") };
  if (o.status === "failed") return { cls: " clash", mark: "!", text: "not written: " + (o.err || "failed") };
  if (allowed.length) return { cls: "", mark: "", text: allowed.map(nwHitText).join(", ") + ", you allowed it" };
  return { cls: "", mark: "", text: [o.mv ? `moved from ${nwWhen(o.mv)}` : "", o.locked ? "stays where you put it" : ""].filter(Boolean).join(", ") };
}
function nwOpHtml(ctx, d, o, hours, lane) {
  const time = nwClock(o.s) + "–" + nwClock(o.e),
    st = nwOpState(ctx, o),
    saved = !nwOpen(o);
  const cls = `nwOp k-${o.kind}${st.cls}${nwShort(o)}${o.locked ? " locked" : ""}${o.mv ? " mv" : ""}${saved ? " saved" : ""}`;
  const facts = `${NW_KIND[o.kind] || "Block"} ${saved ? "in your calendar" : "planned"}: ${o.name}, ${lfDayText(d)} ${time}${st.text ? ", " + st.text : ""}`;
  const keys =
    saved ? "" : ". Arrow keys move it, Shift and up or down change its length, Delete removes it.";
  return `<div class="${cls}" role="button" tabindex="0" data-lf="nwOpen" data-op="${esc(o.id)}" style="${nwBox(d, o, hours, lane)}" aria-label="${esc(facts + keys)}" title="${esc(facts)}"><b>${esc(o.name)}</b><small>${time}</small>${st.mark ? `<i aria-hidden="true">${st.mark}</i>` : o.locked && !saved ? NW_LOCK : ""}${saved ? "" : '<u aria-hidden="true"></u>'}</div>`;
}
/* the free times of the chosen item, worked out once for a drawing */
function nwSelZones(ctx) {
  if (!ctx.zones) {
    const it = nwTrayItem(ctx);
    ctx.zones = it ? nwZones(ctx, it) : [];
  }
  return ctx.zones;
}
/* special days as a band: what is away is shaded, what is not decided is striped */
function nwTripBands(ctx, d) {
  const lo = lwAt(d, 0),
    hi = lwAt(d, 1440);
  return nw.trips
    .filter((t) => t.is !== "usual" && t.is !== "home")
    .flatMap((t) => lrSpans(t).map(([s, e]) => ({ is: t.is, s: Math.max(s, lo), e: Math.min(e, hi), word: !t.is || t.is === "later" ? "Not answered" : t.is === "free" ? "Kept free" : "Away" })))
    .filter((x) => x.e > x.s);
}
function nwColHtml(ctx, d, hours, preview) {
  const lo = lwAt(d, hours[0] * 60),
    hi = lwAt(d, hours[1] * 60),
    on = (x) => x.s < hi && x.e > lo;
  const inCal = new Set(ctx.busy.map((x) => x.id));
  const events = ctx.busy.filter((x) => x.kind === "event" && on(x)),
    ops = nw.ops.filter((o) => on(o) && !(o.eventId && inCal.has(o.eventId)));
  const lanes = nwLanes([...events, ...ops]);
  const zones = nw.step === "self" && nw.sel && !nw.run ? nwSelZones(ctx).filter((z) => z.d === d).map((z) => `<div class="nwZn${z.good ? " good" : ""}" style="${nwBox(d, z, hours)}"></div>`) : [];
  const trips = nwTripBands(ctx, d).map((t) => `<div class="nwKp trip${t.is === "" || t.is === "later" ? " open" : ""}" style="${nwBox(d, t, hours)}"><small>${esc(t.word)}</small></div>`);
  const keep = ctx.keepfree
    .filter((k) => k.d === d)
    .map(lwSpan)
    .map(([s, e]) => `<div class="nwKp" style="${nwBox(d, { s, e }, hours)}"><small>Kept free</small></div>`)
    .concat(trips);
  const strips = ctx.busy.filter((x) => x.kind === "multi" && nwTimed(x) && on(x));
  const lines = strips.map(
    (x, i) =>
      `<div class="nwLn" style="--c:var(${tlCatVar(x.cat)});--i:${i};${nwBox(d, x, hours)}" role="img" aria-label="${esc(x.name)}" title="${esc(x.name)}"></div>`,
  );
  const ghosts = preview
    .filter(on)
    .map(
      (x) =>
        `<div class="nwGh${nwShort(x)}" aria-hidden="true" data-gh="${preview.indexOf(x)}" style="${nwBox(d, x, hours)}"><b>${esc(x.name)}</b><small>${nwClock(x.s)}–${nwClock(x.e)}</small></div>`,
    );
  const now = ctx.now,
    line =
      now >= lo && now < hi
        ? `<div class="nwNw" style="${nwBox(d, { s: now, e: now }, hours)}" title="Now"></div>`
        : "";
  const win = dayWindow(lfParse(d)),
    work = win.work ? `<div class="nwWk" style="${nwBox(d, { s: +win.a, e: +win.b }, hours)}"></div>` : "";
  const body = [
    ...[work, ...keep, ...zones, ...lines, ...ghosts],
    ...events.map((x) => nwEventHtml(d, x, hours, lanes.get(x), nwOwnEvents(ctx).has(x.id))),
    ...ops.map((o) => nwOpHtml(ctx, d, o, hours, lanes.get(o))),
    line,
  ];
  return `<div class="nwCo${d === lfToday() ? " td" : ""}${d < lfToday() ? " past" : ""}${strips.length ? " ln" : ""}" data-d="${d}" style="--o:${strips.length ? strips.length * 7 : 0}px">${body.join("")}</div>`;
}
/* a multi-day entry with a time of day ("(Tag 1/4)") becomes a line in its days, an all-day one a line on top */
const nwTimed = (x) => new Date(x.s).getHours() + new Date(x.e).getHours() > 0;
function nwHeadHtml(ctx, d) {
  const holiday = lwHolidays(d.slice(0, 4)).get(d),
    l = ctx.cap.days.find((x) => x.d === d);
  const small = holiday || (d < lfToday() ? "" : ctx.cal.ok ? `${hTxt(l.open)} free` : "");
  return `<div class="nwHd${d === lfToday() ? " td" : ""}${d < lfToday() ? " past" : ""}"><b aria-label="${lfDayText(d)}">${lfDayText(d).replace(/\d+\.$/, "")}</b><small title="${esc(small)}">${esc(small)}</small></div>`;
}
/* all-day entries in at most two rows; longer ones run as a line through their days */
function nwAllDay(ctx) {
  const list = ctx.busy.filter((x) => x.kind !== "event" && !nwTimed(x)),
    rows = [];
  for (const x of list) {
    const row = rows.find((r) => r.every((y) => y.e <= x.s || y.s >= x.e));
    if (row) row.push(x);
    else rows.push([x]);
  }
  if (!rows.length) return "";
  const cell = (d) => {
    const a = lwAt(d, 0),
      b = lwAt(d, 1440);
    const at = (r) => r.find((x) => x.s < b && x.e > a);
    const chip = (x) => {
      if (!x) return "<span></span>";
      const first = x.s >= a || d === nw.week;
      return `<span class="${x.kind}" style="--c:var(${tlCatVar(x.cat)})" title="${esc(x.name)}">${first ? esc(x.name) : ""}</span>`;
    };
    const more = rows.slice(2).filter(at).length;
    return `<div class="nwAd">${rows
      .slice(0, 2)
      .map((r) => chip(at(r)))
      .join("")}${more ? `<em>+${more}</em>` : ""}</div>`;
  };
  return `<div class="nwAr"><div class="nwTi">all day</div>${nwDays().map(cell).join("")}</div>`;
}
function nwGridHtml(ctx, preview) {
  const shown = ctx.busy.filter((x) => x.kind === "event"),
    hours = nwHours([...shown, ...nw.ops, ...preview]),
    n = hours[1] - hours[0];
  const ticks = Array.from(
    { length: n },
    (_, i) => `<span style="top:${lfRound((i / n) * 100, 3)}%">${lfPad(hours[0] + i)}:00</span>`,
  );
  const days = nwDays();
  return `<div class="nwG" data-h0="${hours[0]}" data-h1="${hours[1]}" style="--n:${n}"><div class="nwTop"><div class="nwHr"><div class="nwTi"></div>${days.map((d) => nwHeadHtml(ctx, d)).join("")}</div>${nwAllDay(ctx)}</div><div class="nwBo"><div class="nwTi">${ticks.join("")}</div>${days.map((d) => nwColHtml(ctx, d, hours, preview)).join("")}</div></div>`;
}

/* ---------- moving a draft ---------- */
/* a new time inside the week, on quarter hours and within one day */
function nwMove(id, s, e, merge = "") {
  const op = nw.ops.find((o) => o.id === id);
  if (!op || !nwOpen(op) || !nwInWeek(s)) return false;
  const d = lfYmd(s);
  if (e > lwAt(d, 1440) || e - s < LW_STEP || (s === op.s && e === op.e)) return false;
  nwDo(() => {
    nw.ops = nw.ops.map((o) => (o.id === id ? { ...o, s, e, src: "user", locked: true } : o));
  }, merge);
  return true;
}
function nwRemove(id) {
  const op = nw.ops.find((o) => o.id === id);
  if (!op || !nwOpen(op)) return;
  lfPopClose();
  nwDo(() => {
    nw.ops = nw.ops.filter((o) => o.id !== id);
  });
  const at = nw.undo.length;
  toast(op.mv ? `“${op.name}” stays where it is` : `Removed from the plan: ${op.name}`, () => nw.undo.length === at && LF_ACT.nwUndo());
}
/* n minutes later by the clock, on the same day */
function nwLater(ms, minutes) {
  const d = lfYmd(ms);
  return lwAt(d, nwMinOn(d, ms) + minutes);
}
function nwKey(e) {
  const el = e.target.closest?.("#nwCalP :is(.nwOp,.nwEv,.nwDs button):is([data-op],[data-ev])");
  if (!el || tab !== "life" || e.ctrlKey || e.metaKey || e.altKey) return;
  /* the arrows follow the picture: by day the time runs to the right and the days run down */
  const byDay = !!el.closest(".nwDs"),
    [back, on, before, next] = byDay ? ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"] : ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
  const { ev } = el.dataset,
    op = ev ? nwOwnEvents(nwCtx()).get(ev) : nw?.ops.find((o) => o.id === el.dataset.op),
    minutes = { [back]: -15, [on]: 15 }[e.key],
    day = { [before]: -1, [next]: 1 }[e.key];
  if (e.key === " " && !byDay) {
    e.preventDefault();
    el.click();
  } else if (e.key === "Delete" || e.key === "Backspace") {
    e.preventDefault();
    if (op && !ev) nwRemove(op.id);
  } else if (op && (minutes || day)) {
    e.preventDefault();
    if (ev && e.shiftKey) return;
    if (minutes && e.shiftKey) return nwMove(op.id, op.s, nwLater(op.e - 1, minutes + 1), "size" + op.id);
    if (e.shiftKey) return;
    const to = day ? lwAt(lfAdd(lfYmd(op.s), day), nwMinOn(lfYmd(op.s), op.s)) : nwLater(op.s, minutes);
    if (lfYmd(to) !== lfYmd(op.s) && minutes) return;
    if (ev) return nwFocusOp(nwMoveEv(ev, to, to + op.e - op.s));
    nwMove(op.id, to, to + op.e - op.s, "move" + op.id);
  }
}
document.addEventListener("keydown", nwKey);

/* ---------- dragging ---------- */
const nwGridEl = () => document.querySelector("#life .nwG");
function nwDown(e) {
  const row = e.target.closest?.(".nwTr");
  if (row && nw?.step === "self" && !e.button && !nw.run && (nwGridEl() || nwDaysEl())) {
    const it = nwTrayItem(nwCtx(), row.dataset.key);
    if (it) nwDrag = { row, it, el: row, days: !nwGridEl(), on: false, x0: e.clientX, y0: e.clientY, off: 8, op: { s: lwAt(nw.week, 720), e: lwAt(nw.week, 720 + it.minutes) } };
    return;
  }
  const got = nw && !e.button && nwGrab(e.target);
  if (!got) return;
  const { el, op, place } = got,
    size = e.target.tagName === "U",
    r = el.getBoundingClientRect(),
    days = !!el.closest(".nwDs");
  nwDrag = { el, op, place, days, band: days && el.tagName === "I", size, on: false, x0: e.clientX, y0: e.clientY, off: e.clientY - r.top, s: op.s, e: op.e };
}
/* the time under the pointer: day column and quarter hour */
function nwAtPoint(x, y) {
  const g = nwGridEl(),
    cols = [...g.querySelectorAll(".nwCo")];
  const col = cols.find((c) => x < c.getBoundingClientRect().right) || cols.at(-1),
    r = col.getBoundingClientRect(),
    [h0, h1] = [+g.dataset.h0, +g.dataset.h1];
  const min = h0 * 60 + lfClamp(0, 1, (y - r.top) / r.height) * (h1 - h0) * 60;
  return { col, min: Math.round(min / 15) * 15, hours: [h0, h1] };
}
const nwOverList = (e) => {
  const r = $("nwAskP")?.getBoundingClientRect();
  return !!r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
};
function nwDragTo(d, e) {
  nwDragScroll(e);
  if (d.days) return nwDaysTo(d, e);
  d.out = nwOverList(e);
  d.el.classList.toggle("out", d.out);
  if (d.out && d.row) return;
  const from = lfYmd(d.op.s),
    len = (d.op.e - d.op.s) / 6e4;
  const p = nwAtPoint(d.size ? d.x0 : e.clientX, d.size ? e.clientY : e.clientY - d.off);
  if (d.size) d.e = lwAt(from, lfClamp(nwMinOn(from, d.op.s) + 15, p.hours[1] * 60, p.min));
  else {
    const day = p.col.dataset.d;
    d.s = lwAt(day, Math.min(p.min, p.hours[1] * 60 - len));
    d.e = d.s + len * 6e4;
    if (d.el.parentElement !== p.col) p.col.append(d.el);
  }
  d.el.style.cssText = nwBox(lfYmd(d.s), { s: d.s, e: d.e }, p.hours);
  d.el.querySelector("small").textContent = nwClock(d.s) + "–" + nwClock(d.e);
}
document.addEventListener("pointerdown", nwDown);
document.addEventListener("pointermove", (e) => {
  const d = nwDrag;
  if (!d) return;
  if (!d.on && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < NW_DRAG_PX) return;
  if (!d.on) {
    d.on = true;
    lfPopClose();
    if (d.days) nwDaysStart(d);
    else if (d.row) {
      d.el = document.createElement("div");
      d.el.className = "nwOp";
      d.el.innerHTML = `<b>${esc(d.it.name)}</b><small></small>`;
      nwGridEl().querySelector(".nwCo").append(d.el);
    }
    if (!d.days) d.el.classList.add("drag");
    document.body.classList.add("nwDragging");
  }
  nwDragTo(d, e);
});
function nwDragEnd(keep) {
  const d = nwDrag;
  nwDrag = null;
  document.body.classList.remove("nwDragging");
  if (!d?.on) return;
  nwDragged = Date.now();
  if (d.days) nwDaysEnd(d);
  if (keep && d.row && !d.out && d.s) return nwPut(d.it, d.s, d.e), nwRedrawBack();
  if (keep && !d.row && d.out && nw.step === "self" && nw.ops.some((o) => o.id === d.op.id)) return nwRemove(d.op.id);
  if (keep && !d.row && !d.out && d.place(d.s, d.e)) return;
  nwRedrawBack();
}
function nwRedrawBack() {
  /* the element was moved by hand: draw the old place again */
  document.querySelector("#life .lfBody").lfLast = "";
  lfDraw();
}
document.addEventListener("pointerup", () => nwDragEnd(true));
document.addEventListener("pointercancel", () => nwDragEnd(false));
document.addEventListener(
  "keydown",
  (e) => {
    if (e.key !== "Escape" || !nwDrag?.on) return;
    e.stopPropagation();
    nwDragEnd(false);
  },
  true,
);

/* ---------- the popover of a draft ---------- */
let nwPopAt = null;
/* the draft with the typed time, checked like the stored one */
function nwTyped(op, val) {
  const s = val.startMs,
    e = val.endMs;
  if (!nwInWeek(s) || e > lwAt(lfYmd(s), 1440)) return { bad: "Choose a time inside this week, on one day." };
  const ctx = nwCtx(),
    next = { ...op, s, e },
    ops = nw.ops.map((o) => (o.id === op.id ? next : o));
  if (op.id === "new") ops.push(next);
  const hits = lwConflicts(ops, ctx.busy, { now: ctx.now, keepfree: ctx.keepfree, blocksFor: nwBlocksFor }).get(op.id) || [];
  return { hits: hits.filter((c) => !c.ok), next };
}
function nwTypedText(op, val) {
  const r = nwTyped(op, val);
  if (r.bad) return { text: r.bad, warn: true };
  return r.hits.length ? { text: "This " + r.hits.map(nwHitText).join(", ") + ".", warn: true } : { text: "Free", warn: false };
}
function nwPopHtml(op) {
  if (!nwOpen(op))
    return `<div class="nwPo"><h4>${esc(op.name)}</h4><p class="lfAskT">${esc(nwSpanOf(op))}, in your Google calendar “${esc(op.cat)}”.</p></div>`;
  const button = (lf, text, cls = "") =>
    `<button type="button" class="tb ${cls}" data-lf="${lf}" data-op="${esc(op.id)}">${text}</button>`;
  return `<div class="nwPo"><h4>${esc(op.name)}</h4><div id="nwTf"></div><label class="nwCk"><input type="checkbox" id="nwOv"${op.overlapOk ? " checked" : ""}>Keep it even if it overlaps</label><p class="lfErr" id="nwPe" role="alert"></p><label class="nwCk"><input type="checkbox" data-lfc="nwLock" data-op="${esc(op.id)}"${op.locked ? " checked" : ""}>Keep this time when I plan again</label><div class="lfPopA">${button("nwDrop", op.mv ? "Keep the old time" : "Remove")}${op.taskId && !op.mv && op.e - op.s >= 60 * LW_MIN ? button("nwHalf", "Split in two") : ""}<span class="lfSp"></span>${button("nwPopSave", "Use this time", "pri").replace("<button", "<button data-enter")}</div></div>`;
}
LF_ACT.nwOpen = (el) => {
  if (Date.now() - nwDragged < 300 || nw.run) return;
  const op = nw.ops.find((o) => o.id === el.dataset.op),
    pop = op && lfPop(el, nwPopHtml(op), "Change: " + op.name);
  if (!pop || !nwOpen(op)) return;
  nwPopAt = timeFields($("nwTf"), {
    ids: { date: "nwPd", s: "nwPs", d: "nwPl", e: "nwPx" },
    message: (val) => nwTypedText(op, val),
    onChange: () => ($("nwPe").textContent = ""),
  });
  const d = lfYmd(op.s);
  nwPopAt.set({ date: d, s: nwMinOn(d, op.s), d: (op.e - op.s) / 6e4 }, { calc: "e" });
  lfPopPlace(pop, el.getBoundingClientRect());
  nwPopAt.focus("s");
};
LF_ACT.nwPopSave = (b) => {
  const op = nw.ops.find((o) => o.id === b.dataset.op),
    val = nwPopAt.read();
  if (!op) return lfPopClose();
  const r = val.ready ? nwTyped(op, val) : { bad: val.error || "Enter a start and a length." };
  if (r.bad) return ($("nwPe").textContent = r.bad);
  const ok = $("nwOv").checked,
    plain = { ...r.next, overlapOk: false, okWith: [] };
  lfPopClose();
  nwDo(() => {
    const next = ok ? lwAccept(plain, r.hits.concat((op.okWith || []).map((key) => ({ key })))) : plain;
    nw.ops = nw.ops.map((o) => (o.id === op.id ? { ...next, src: "user", locked: next.locked || next.s !== op.s || next.e !== op.e } : o));
  });
};
LF_ACT.nwDrop = (b) => nwRemove(b.dataset.op);
LF_ACT.nwLock = (f) => {
  nwDo(() => {
    nw.ops = nw.ops.map((o) => (o.id === f.dataset.op ? { ...o, locked: f.checked } : o));
  });
};
/* accepts exactly the overlaps that are there now */
LF_ACT.nwAllow = (b) => {
  const hits = nwCtx().conf.get(b.dataset.op) || [];
  nwDo(() => {
    nw.ops = nw.ops.map((o) => (o.id === b.dataset.op ? lwAccept(o, hits) : o));
  });
};
