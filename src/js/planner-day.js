/* planner-only day plan: shifts never touch Google Calendar */
const tlCatVar = (c) => (c === "Uni" ? "--uni" : c === "Tutoring" ? "--tut" : c === "Privat" ? "--pri" : "--mute");
function tlPlanItems(day) {
  const k = ymd(day),
    dp = tlDayPlans[k] || {},
    moves = dp.moves || {},
    out = [],
    linked = new Set();
  for (const it of items.values()) {
    const p = it.plan || (it.done ? it.lastPlan : null);
    if (!p?.start || !p?.end || p.start.slice(0, 10) !== k) continue;
    if (p.eventId) linked.add(p.eventId);
    const key = "t:" + it.id + "|" + p.start,
      s0 = parseDT(p.start).getTime(),
      e0 = parseDT(p.end).getTime(),
      mv = moves[key];
    if (mv?.gone) continue;
    out.push({
      key,
      kind: "task",
      taskId: it.id,
      title: it.title || "",
      cat: it.cat || "",
      s: mv ? mv.s : s0,
      e: mv ? mv.e : e0,
      os: s0,
      oe: e0,
      moved: !!mv,
      done: !!it.done,
    });
  }
  for (const x of dp.extras || [])
    out.push({ ...x, kind: "task", extra: true, moved: true, os: x.s, oe: x.e, done: !!items.get(x.taskId)?.done });
  let all = [];
  try {
    all = dayEvents(allEvents(false), day);
  } catch (e) {}
  for (const x of all) {
    if (x.allDay) continue;
    const id = x.ev?.id;
    if (id && linked.has(id)) continue;
    out.push({
      key: "e:" + (id || +x.s),
      kind: isBlk(x.ev) ? "multi" : "event",
      title: x.ev?.summary || "",
      cat: x.cat,
      s: +x.s,
      e: +x.end,
      muted: !!x.dld,
    });
  }
  return out.sort((a, b) => a.s - b.s);
}
/* planned, not yet finished blocks of these tasks: calendar blocks (at their planner place) and planner-only ones */
function tlOpenBlocks(ids) {
  const now = Date.now(),
    out = [];
  for (const id of ids) {
    const p = items.get(id)?.plan;
    if (!p?.start || !p?.end) continue;
    const day = p.start.slice(0, 10),
      key = "t:" + id + "|" + p.start,
      mv = tlDayPlans[day]?.moves?.[key];
    const s = mv ? mv.s : +parseDT(p.start),
      e = mv ? mv.e : +parseDT(p.end);
    if (!mv?.gone && e > now) out.push({ key, day, s, e, cal: true, moved: !!mv });
  }
  const from = ymd(today());
  for (const [day, dp] of Object.entries(tlDayPlans))
    if (day >= from)
      for (const x of dp.extras || [])
        if (ids.includes(x.taskId) && x.e > now) out.push({ key: x.key, day, s: x.s, e: x.e });
  return out.sort((a, b) => a.s - b.s);
}
/* progress of an open task with logged time or a start set by hand, else null. A parent adds up its parts */
function tlProgOf(it) {
  if (!it || it.done) return null;
  const kids = kidDocs(it),
    partIds = kids.map((k) => k.id),
    ids = [it.id, ...partIds];
  const all = kids.length && kids.every((k) => +k.effort);
  const effort = all ? kids.reduce((m, k) => m + +k.effort, 0) : +it.effort || 0;
  const p = tlProgress(
    { id: it.id, done: false, effort, progress: it.progress, partIds },
    [...tlMap.values()],
    tlOpenBlocks(ids),
  );
  return (p.min || it.progress) && tlProgText(p) ? p : null;
}
/* the text for a row or card; the percentage opens the field to set it by hand */
function progHtml(it) {
  const p = tlProgOf(it);
  if (!p) return "";
  const pct =
    p.pct === null
      ? ""
      : `<button type="button" class="pgbtn" data-prog="${esc(it.id)}" ` +
        `title="Progress. Click to set it by hand">${p.pct}%</button>`;
  const rest = tlProgText({ ...p, pct: null });
  return `<span class="prg">${pct}${rest ? `<span class="prgs">${pct ? " · " : ""}${rest}</span>` : ""}</span>`;
}
