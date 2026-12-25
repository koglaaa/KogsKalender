/* ---- Time tab: day timeline plan vs actual (web only) ---- */
/* what a screen reader says for a bar of the day timeline */
function tlBarLabel(kind, title, from, to, notes) {
  return [kind, title, hmMs(from) + " to " + hmMs(to), ...(notes || []).filter(Boolean)].join(", ");
}
function tlPlanNotes(x, z, prog) {
  const late = z && z.own >= TL_LATE_MIN ? z.own + " minutes late" : "",
    early = z && z.delay <= -1 ? -z.delay + " minutes early" : "";
  const carried = z?.inh ? z.inh + " minutes carried over" : "";
  return [
    late,
    early,
    carried,
    z?.missed && "not logged",
    x.done && "done",
    x.moved && "moved in planner",
    x.muted && "muted",
    prog,
  ];
}
/* sessions at the same time share the row: for each id its place and the number of places in that group */
function tlStack(list) {
  const out = new Map();
  let group = [],
    ends = [],
    until = -Infinity;
  const close = () => {
    for (const g of group) out.set(g.id, { row: g.row, n: ends.length });
    group = [];
    ends = [];
  };
  for (const e of [...list].sort((a, b) => a.startMs - b.startMs)) {
    if (e.startMs >= until) close();
    let row = 0;
    while (ends[row] > e.startMs) row++;
    ends[row] = e.endMs;
    until = Math.max(until, e.endMs);
    group.push({ id: e.id, row });
  }
  close();
  return out;
}
/* top and height of a session in the Worked row; nothing to set when it is alone */
function tlStackCss(at) {
  if (!at || at.n < 2) return "";
  const h = 38 / at.n;
  return `;top:${(4 + at.row * h).toFixed(2)}px;height:${(h - 1).toFixed(2)}px`;
}
/* what has the focus on the timeline or in the work log, to give it back after the redraw */
function tlHeldKey() {
  const held = document.activeElement;
  return held?.matches?.("#time .tlIn [tabindex],#time tr[data-tledit]") ? focusKey(held) : "";
}
/* the side column and a scrolled timeline stay where they were */
function tlRestoreView(el, m, keep, keepSide, heldKey) {
  const sd = el.querySelector(".tlSide");
  if (sd && keepSide) sd.scrollTop = keepSide;
  const sc = el.querySelector(".tlScroll");
  /* desktop fits the working hours by CSS; a narrow window scrolls and starts at 07:00 */
  if (sc && !tlFull && sc.scrollWidth > sc.clientWidth) {
    const seven = (sc.scrollWidth * parseFloat(tlPct(m, new Date(m.day).setHours(7)))) / 100;
    /* the label of the hour stands on its line, half of it before it */
    sc.scrollLeft = keep ?? seven - 18;
  }
  if (heldKey) el.querySelector(heldKey)?.focus({ preventScroll: true });
}
function renderTime() {
  const el = $("time");
  if (!el) return;
  if (!loaded) {
    el.innerHTML = '<p class="empty">Loading …</p>';
    return;
  }
  if (!tlDayD) tlDayD = today();
  if (tlView === "archive") {
    renderArchiveView(el);
    return;
  }
  const keep = el.querySelector(".tlScroll")?.scrollLeft,
    keepSide = el.querySelector(".tlSide")?.scrollTop,
    heldKey = tlHeldKey();
  const m = timeModel(tlDayD, {
    now: Date.now(),
    plan: tlPlanItems(new Date(tlDayD)),
    entries: [...tlMap.values()],
    timer: tlTimer,
    hours: hourVersions(),
  });
  tlRevCache = tlUnlogged(
    tlCandidates().filter((c) => c.startMs >= m.d0 && c.startMs < m.d1),
    [...tlMap.values()],
    tlDismissed,
  );
  el.innerHTML = dayHtml(m, tlRevCache);
  fitPanes(el);
  tlRestoreView(el, m, keep, keepSide, heldKey);
}
/* fitted panes end 14 px above the window edge, and above the timer bar while it is there: it never lies on a row */
function fitBottom() {
  const bar = $("tlChip"),
    own = bar && !isPhone() ? bar.getBoundingClientRect() : null;
  return own?.height ? own.top - 10 : innerHeight - 14;
}
/* the timer bar came or went */
function fitAgain() {
  const el = document.querySelector("#time:not([hidden]),#life:not([hidden]),#ws:not([hidden]),#list.desk:not([hidden])");
  if (el) fitPanes(el);
  fitOv();
  fitMonth();
}
/* at once, so that nothing is seen in a wrong size, and again when the frame around it has settled */
function fitPanes(root) {
  const fit = () => {
    for (const e of root.querySelectorAll("[data-fit]")) {
      if (!e.offsetParent) continue;
      if (!matchMedia("(min-width:1001px)").matches) {
        e.style.removeProperty("height");
        e.style.removeProperty("max-height");
        continue;
      }
      const r = e.getBoundingClientRect(),
        k = e.offsetHeight && r.height ? e.offsetHeight / r.height : 1,
        bot = fitBottom(),
        h = Math.max(260, (bot - r.top) * k) + "px";
      if (e.dataset.fit === "max") e.style.maxHeight = h;
      else e.style.height = h;
    }
  };
  fit();
  requestAnimationFrame(fit);
}
addEventListener("resize", () => {
  const t = document.querySelector("#time:not([hidden]),#life:not([hidden]),#ws:not([hidden]),#list.desk");
  if (t) fitPanes(t);
});
let tlFull = false;
try {
  tlFull = localStorage.getItem("todo-tlfull") === "1";
} catch {
  /* no stored width setting (storage blocked or not readable): the default stays */
}
function tlViewSeg() {
  return `<div class="dkgrp tlVs"><button type="button" class="chip" data-tlgo="view" data-v="day" aria-pressed="${tlView === "day"}">Day</button><button type="button" class="chip" data-tlgo="view" data-v="archive" aria-pressed="${tlView === "archive"}">Archive</button></div>`;
}
/* "Course or part" filter of the Archive view: list, totals, CSV button and print. Files on the PC stay complete. */
const tlArchNeedle = () => tlArchFilter.trim();
const tlArchMatch = (e) => {
  const f = tlArchNeedle();
  return !f || sxRank(f, (e.part || "") + "\n" + (tlMap.get(e.id)?.course || "")) > 0;
};
/* what the CSV button saves. Filtered: only the matching sessions and the planned blocks that belong to them */
function tlArchCsv(rg) {
  const list = tlArchAll().filter((x) => !x.removed && x.startMs >= rg.from && x.startMs < rg.to && tlArchMatch(x));
  const blocks = tlBlocksIn(rg.from, rg.to);
  const ids = new Set(list.map((e) => e.id)),
    ofList = (b) => (b.sessions?.length ? b.sessions.some((i) => ids.has(i)) : tlArchMatch({ part: b.part }));
  return tlCsvTasks(list, (x) => ({ task: x.task, part: x.part }), tlArchNeedle() ? blocks.filter(ofList) : blocks);
}
function tlPlannedFor(it) {
  let m = 0;
  const add = (x) => {
    if (x.plan?.start && x.plan?.end) m += Math.max(0, (parseDT(x.plan.end) - parseDT(x.plan.start)) / 6e4);
  };
  add(it);
  for (const k of typeof kidDocs === "function" ? kidDocs(it) : []) add(k);
  return Math.round(m);
}
let tlDragSt = null;
$("time").addEventListener("pointerdown", (e) => {
  const lane = e.target.closest(".tlLane.ac");
  if (!lane || e.button !== 0 || e.target.closest(".tlA")) return;
  const r = lane.getBoundingClientRect(),
    day = new Date(tlDayD || today());
  day.setHours(0, 0, 0, 0);
  const len = addDays(day, 1) - day;
  const at = (x) => {
    const f = Math.min(1, Math.max(0, (x - r.left) / r.width));
    return day.getTime() + Math.round((f * len) / 3e5) * 3e5;
  };
  tlDragSt = { lane, r, at, len, a: at(e.clientX), b: at(e.clientX), moved: false, day };
  lane.setPointerCapture(e.pointerId);
  e.preventDefault();
});
$("time").addEventListener("pointermove", (e) => {
  const d = tlDragSt;
  if (!d) return;
  d.b = d.at(e.clientX);
  if (Math.abs(d.b - d.a) >= 5 * 6e4) d.moved = true;
  if (!d.moved) return;
  const g = d.lane.querySelector(".tlDrag"),
    s0 = Math.min(d.a, d.b),
    e0 = Math.max(d.a, d.b),
    t0 = d.day.getTime();
  g.hidden = false;
  g.style.left = ((s0 - t0) / d.len) * 100 + "%";
  g.style.width = ((e0 - s0) / d.len) * 100 + "%";
  g.textContent = hmMs(s0) + "–" + hmMs(e0) + " · " + tlFmt(Math.round((e0 - s0) / 6e4));
});
$("time").addEventListener("pointerup", () => {
  const d = tlDragSt;
  if (!d) return;
  tlDragSt = null;
  let s0 = Math.min(d.a, d.b),
    e0 = Math.max(d.a, d.b);
  if (!d.moved) {
    s0 = Math.floor(d.a / 9e5) * 9e5;
    e0 = s0 + 36e5;
  }
  if (e0 - s0 < 5 * 6e4) return;
  const blk = tlPlanItems(d.day)
    .filter((x) => x.kind === "task" && x.s < e0 && x.e > s0)
    .sort((x, y) => Math.min(y.e, e0) - Math.max(y.s, s0) - (Math.min(x.e, e0) - Math.max(x.s, s0)))[0];
  const sd = new Date(s0);
  openLog(blk?.taskId || "", null, { start: ymd(sd) + "T" + hm(sd), minutes: Math.round((e0 - s0) / 6e4) });
  const g = d.lane.querySelector(".tlDrag");
  if (g) g.hidden = true;
});
$("time").addEventListener("input", (e) => {
  if (e.target.id !== "arF") return;
  const at = e.target.selectionStart;
  tlArchFilter = e.target.value;
  renderTime();
  $("arF").focus();
  $("arF").setSelectionRange(at, at);
});
/* Enter or Space on a bar, Enter on a work log row: the same as a click */
$("time").addEventListener("keydown", (e) => {
  const t = e.target,
    bar = t.matches('.tlIn [role="button"]'),
    row = t.matches("tr[data-tledit]");
  if (!(bar && (e.key === "Enter" || e.key === " ")) && !(row && e.key === "Enter")) return;
  e.preventDefault();
  if (!e.repeat) t.click();
});
/* the Time tab's day: n days further, or today for 0 */
function tlGoDay(n) {
  tlDayD = n ? addDays(tlDayD || today(), n) : today();
  tlSel = null;
  rangeKey = "";
  watchRange();
  renderTime();
}
