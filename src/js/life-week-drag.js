/* ---- Your next week: what can be taken to another time, and dragging in the view by day ----
   Three things can be moved, in both views: a block of the draft · a proposal of the open question, which becomes a block
   of the draft · a block the app has put into the calendar earlier, which becomes a move that is written after the check.
   Appointments of the user never move. nwGrab(target) → {el, op:{s, e, name, …}, place(s, e) → true when it moved}

   By day: up and down changes the day. The time stays until the pointer has clearly gone sideways, then the block starts
   under it. The pointer events are those of life-week-grid.js; by keyboard ← → change the time and ↑ ↓ the day. */
const NW_HOLD_PX = 24;
let nwGhosts = [];

/* the blocks of the app that can still move, by event */
function nwOwnEvents(ctx) {
  ctx.mine ??= new Map(nwMovable(ctx, [0, Infinity]).map((x) => [x.id, x]));
  return ctx.mine;
}
const nwFitsWeek = (s, e) => nwInWeek(s) && e <= lwAt(lfYmd(s), 1440) && e - s >= LW_STEP;
function nwMoveEv(id, s, e) {
  const x = nwOwnEvents(nwCtx()).get(id);
  if (!x || nw.run || !nwFitsWeek(s, e) || (s === x.s && e === x.e)) return "";
  const op = nwNewOp({ ...nwMvFields(x), name: x.name, q: "replan", s, e, src: "user", locked: true });
  nwDo(() => {
    nw.ops = [...nw.ops.filter((o) => o.eventId !== id && o.mv?.eventId !== id), op];
    /* these pages have no button that leads to the check */
    if (["start", "replan", "done"].includes(nw.step)) Object.assign(nw, { step: "review", pick: null, jump: true });
  });
  return op.id;
}
/* times that are being chosen on the card change there, everything else becomes a block that stays */
function nwPlaceGhost(g, s, e) {
  if (nw.run || !nwFitsWeek(s, e) || (s === g.s && e === g.e)) return false;
  const row = nw.pick?.id === nw.step && nw.pick.id !== "prep" && nw.pick.list.find((x) => x.s === g.s && x.e === g.e);
  if (row) {
    Object.assign(row, { s, e, ...(row.label && { label: nwSpanOf({ s, e }) }) });
    lfDraw();
    return true;
  }
  const { id, ...fields } = g;
  nwDo(() => {
    nw.ops = [...nw.ops, nwNewOp({ ...fields, s, e, src: "user", locked: true })];
  });
  return true;
}
function nwGrab(target) {
  const el = target.closest?.("#nwCalP :is([data-op],[data-gh],[data-ev])");
  if (!el || nw.run || el.closest(".nwCv")) return null;
  const { op: id, gh, ev } = el.dataset;
  if (id) {
    const op = nw.ops.find((o) => o.id === id);
    return op && nwOpen(op) ? { el, op, place: (s, e) => nwMove(id, s, e) } : null;
  }
  if (gh) return nwGhosts[+gh] ? { el, op: nwGhosts[+gh], place: (s, e) => nwPlaceGhost(nwGhosts[+gh], s, e) } : null;
  const x = nwOwnEvents(nwCtx()).get(ev);
  return x ? { el, op: { ...nwMvFields(x), name: x.name, s: x.s, e: x.e }, place: (s, e) => nwMoveEv(ev, s, e) } : null;
}

/* ---------- by day ---------- */
const nwDaysEl = () => document.querySelector("#life .nwDs");
function nwDaysStart(d) {
  const ctx = nwCtx(),
    self = d.op.id || "drag";
  d.piece = Object.assign(document.createElement("i"), { className: "op drag" });
  d.tip = Object.assign(document.createElement("div"), { className: "nwDt2" });
  document.body.append(d.tip);
  d.el.classList.add("dragsrc");
  d.hits = (s, e) =>
    lwConflicts([...nw.ops.filter((o) => o.id !== self), { ...d.op, id: self, s, e, overlapOk: false, okWith: [] }], ctx.busy, {
      ...{ now: ctx.now, keepfree: ctx.keepfree, blocksFor: nwBlocksFor },
    }).get(self) || [];
}
function nwDaysTo(d, e) {
  d.out = nwOverList(e);
  d.tip.hidden = d.out;
  d.piece.hidden = d.out;
  if (d.out) return;
  const rows = [...nwDaysEl().children],
    row = rows.find((r) => e.clientY < r.getBoundingClientRect().bottom) || rows.at(-1),
    band = row.querySelector(".nwDr"),
    r = band.getBoundingClientRect(),
    day = row.dataset.d;
  const [from, to] = NW_RIBBON.map((h) => h * 60),
    len = (d.op.e - d.op.s) / 6e4,
    base = nwMinOn(lfYmd(d.op.s), d.op.s),
    dx = e.clientX - d.x0;
  /* once it has gone sideways every time can be reached, also the one above the place it was taken from */
  d.side ||= !!d.row || Math.abs(dx) >= (d.band ? NW_DRAG_PX : NW_HOLD_PX);
  const quarter = (n) => Math.round(n / 15) * 15,
    { side } = d;
  const min = !side ? base : quarter(d.band ? base + (dx / r.width) * (to - from) : from + ((e.clientX - r.left) / r.width) * (to - from));
  d.s = lwAt(day, side ? lfClamp(Math.min(from, 1440 - len), Math.max(from, to - len), min) : base);
  d.e = d.s + len * 6e4;
  if (d.piece.parentElement !== band) band.append(d.piece);
  const pct = (n) => lfClamp(0, 100, (n / (to - from)) * 100),
    a = pct(nwMinOn(day, d.s) - from);
  d.piece.style.cssText = `left:${a}%;width:${Math.max(1, pct(nwMinOn(day, d.s) + len - from) - a)}%`;
  const at = d.s + "-" + d.e;
  if (d.at !== at) {
    const hits = d.hits(d.s, d.e);
    d.at = at;
    d.piece.classList.toggle("clash", hits.length > 0);
    d.tip.innerHTML = `<b>${esc(nwSpanOf(d))}</b>${hits.length ? `<small>${esc(hits.map(nwHitText).join(", "))}</small>` : ""}`;
  }
  const own = d.tip.getBoundingClientRect(),
    k = own.width ? d.tip.offsetWidth / own.width : 1;
  d.tip.style.left = lfClamp(8, innerWidth - own.width - 8, e.clientX + 14) * k + "px";
  d.tip.style.top = (e.clientY + own.height + 24 > innerHeight ? e.clientY - own.height - 10 : e.clientY + 16) * k + "px";
}
function nwDaysEnd(d) {
  d.piece?.remove();
  d.tip?.remove();
  d.el.classList.remove("dragsrc");
}
/* a full week is longer than its panel */
function nwDragScroll(e) {
  const box = document.querySelector("#nwCalP .pnb"),
    r = box.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right) return;
  if (e.clientY > r.bottom - 28) box.scrollTop += 14;
  else if (e.clientY < r.top + 28) box.scrollTop -= 14;
}

/* ---------- by keyboard, and with typed times ---------- */
/* the same block after the week was drawn again */
function nwFocusOp(id) {
  document.querySelector(`#nwCalP [data-op="${CSS.escape(id)}"]`)?.focus();
}
LF_ACT.nwOpenEv = (el) => {
  if (Date.now() - nwDragged < 300 || nw.run) return;
  const x = nwOwnEvents(nwCtx()).get(el.dataset.ev);
  const pop =
    x &&
    lfPop(
      el,
      `<div class="nwPo"><h4>${esc(x.name)}</h4><p class="lfAskT">In your Google calendar. A new time is saved there after you check it.</p><div id="nwTf"></div><p class="lfErr" id="nwPe" role="alert"></p><div class="lfPopA"><span class="lfSp"></span><button type="button" class="tb pri" data-enter data-lf="nwEvSave" data-ev="${esc(x.id)}">Use this time</button></div></div>`,
      "Move: " + x.name,
    );
  if (!pop) return;
  nwPopAt = timeFields($("nwTf"), {
    ids: { date: "nwPd", s: "nwPs", d: "nwPl", e: "nwPx" },
    message: (val) => nwTypedText({ id: "new", ...nwMvFields(x), name: x.name }, val),
    onChange: () => ($("nwPe").textContent = ""),
  });
  const d = lfYmd(x.s);
  nwPopAt.set({ date: d, s: nwMinOn(d, x.s), d: (x.e - x.s) / 6e4 }, { calc: "e" });
  lfPopPlace(pop, el.getBoundingClientRect());
  nwPopAt.focus("s");
};
LF_ACT.nwEvSave = (b) => {
  const val = nwPopAt.read(),
    bad = !val.ready ? val.error || "Enter a start and a length." : nwFitsWeek(val.startMs, val.endMs) ? "" : "Choose a time inside this week, on one day.";
  if (bad) return ($("nwPe").textContent = bad);
  lfPopClose();
  nwMoveEv(b.dataset.ev, val.startMs, val.endMs);
};
