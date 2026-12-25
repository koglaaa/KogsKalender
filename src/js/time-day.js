/* ---- Time tab, day view: the HTML of each part, drawn from timeModel(day) ---- */
const TL_ROW = 44,
  TL_TOP = 4,
  TL_MARKS = 62;
/* where a time sits on the day's axis; a day with a clock change has 23 or 25 hours */
const tlPct = (m, ms) => (((Math.min(Math.max(ms, m.d0), m.d1) - m.d0) / (m.d1 - m.d0)) * 100).toFixed(3) + "%";
const tlWid = (m, a, b) => (((Math.min(b, m.d1) - Math.max(a, m.d0)) / (m.d1 - m.d0)) * 100).toFixed(3) + "%";
const tlPos = (m, a, b) => `left:${tlPct(m, a)};width:${tlWid(m, a, b)}`;
const tlSpan = (a, b) => hmMs(a) + "–" + hmMs(b);
const tlHoursIn = (m) => Math.round((m.d1 - m.d0) / 36e5);
const tlPlanHeight = (m) => m.lanes.n * TL_ROW + TL_TOP * 2 + (m.multi.length ? 8 : 0);
const tlSigned = (v) => (v < 0 ? "−" : "+") + tlFmt(Math.abs(v));

function tlAxisHtml(m) {
  const hours = tlHoursIn(m);
  return [...Array(hours + 1).keys()]
    .map((h) => {
      const at = m.d0 + h * 36e5;
      return `<span class="tlH" style="left:${tlPct(m, at)}">${h === hours ? "24:00" : hmMs(at)}</span>`;
    })
    .join("");
}

/* ----- the Plan row ----- */
const tlTip = (x) =>
  esc(x.title) + " · " + tlSpan(x.s, x.e) + (x.moved ? " (moved in planner, calendar unchanged)" : "");
/* progress on an ended block with logged time, and on later blocks of the same task */
function tlBlockProg(m, x) {
  const z = m.stats.get(x.key),
    it = x.kind === "task" && items.get(x.taskId);
  return it && (z?.first != null || x.e > m.now) ? tlProgText(tlProgOf(it)) : "";
}
/* a running block that takes longer grows until now (or until it was paused) */
function tlGrownEnd(m, x) {
  const run = m.run;
  const over = x.kind === "task" && run && x.key === m.runBlockKey && run.startMs < x.e && run.endMs > x.e;
  return over ? run.endMs : x.e;
}
const tlProgSmall = (pg) =>
  pg
    ? `<small class="tlPg">${pg.replace(/( · )?(session.*)$/, (_, dot, s) => (dot ? `<span class="pgS"> · ${s}</span>` : s))}</small>`
    : "";
function tlPlanBarHtml(m, x0, cls, extra) {
  const x = { ...x0, e: tlGrownEnd(m, x0) },
    pg = tlBlockProg(m, x0);
  if (x.e > x0.e) cls += " grown";
  const kind = x.kind === "task" ? "Planned block" : "Calendar event",
    notes = tlPlanNotes(x0, m.stats.get(x0.key), pg.replace(/ · /g, ", "));
  const lab = tlBarLabel(kind, x.title, x0.s, x0.e, notes);
  return `<div class="tlB ${cls}" role="button" tabindex="0" aria-label="${esc(lab)}" aria-pressed="${tlSel === x.key}" data-tlsel="${esc(x.key)}" style="${tlPos(m, x.s, x.e)};top:${x.row * TL_ROW + TL_TOP}px;--c:var(${tlCatVar(x.cat)})" title="${tlTip(x)}${pg ? " · " + pg : ""}">${extra || ""}<span>${esc(x.title)}</span>${tlProgSmall(pg)}<small>${tlSpan(x.s, x.e)}</small></div>`;
}
function tlPlanItemHtml(m, x) {
  const sel = tlSel === x.key ? " sel" : "";
  if (x.kind !== "task") return tlPlanBarHtml(m, x, `tlP event${x.muted ? " muted" : ""}${sel}`);
  const cls = `tlP task${x.done ? " done" : ""}${x.moved ? " moved" : ""}${m.stats.get(x.key)?.missed ? " missed" : ""}${sel}`;
  return tlPlanBarHtml(m, x, cls, x.done ? "<b>✓</b>" : "");
}
const tlMultiHtml = (m, x) =>
  `<div class="tlMulti" style="${tlPos(m, x.s, x.e)};top:${m.lanes.n * TL_ROW + TL_TOP + 2}px;--c:var(${tlCatVar(x.cat)})" title="${tlTip(x)}"></div>`;
const tlPlanRowHtml = (m) =>
  m.lanes.items.map((x) => tlPlanItemHtml(m, x)).join("") + m.multi.map((x) => tlMultiHtml(m, x)).join("");

/* ----- the Start / End marks between the two rows ----- */
function tlLateMarks(m, b, z) {
  const prev = z.from ? m.blocks.find((x) => x.key === z.from) : null,
    mid = b.s + z.inh * 6e4;
  let h = "";
  if (z.inh)
    h += `<span class="tlM inh" style="${tlPos(m, b.s, mid)}" title="Started ${z.delay} min after plan: ${z.inh} min carried over because ${esc(prev?.title || "the previous block")} ran late${z.own > 0 ? ", " + z.own + " min own delay" : ", no own delay"}">+${z.inh}′ carried</span>`;
  if (z.own >= 1)
    h += `<span class="tlM ${z.own >= TL_LATE_MIN ? "late" : "minor"}" style="${tlPos(m, mid, z.first)}" title="Own delay ${z.own} min${z.own < TL_LATE_MIN ? " (under " + TL_LATE_MIN + " min, counts as on time)" : ""}">+${z.own}′ ${z.inh ? "own" : "late"}</span>`;
  return h;
}
function tlStartMarks(m, b, z) {
  if (z.delay != null && z.delay >= 1) return tlLateMarks(m, b, z);
  if (z.delay != null && z.delay <= -1)
    return `<span class="tlM early" style="${tlPos(m, z.first, b.s)}" title="Started ${-z.delay} min before the planned start"><b>−${-z.delay}′ early</b></span>`;
  return z.missed ? `<span class="tlM miss" style="${tlPos(m, b.s, b.e)}">not logged</span>` : "";
}
function tlEndMark(m, b, z) {
  if (z.last == null) return "";
  const extra = z.act - tlBlockMin(b);
  if (extra < TL_LATE_MIN) return "";
  const from = Math.max(z.first, z.last - extra * 6e4);
  return `<span class="tlM over" style="${tlPos(m, from, z.last)}" title="Worked ${extra} min longer than planned">+${extra}′ longer</span>`;
}
const tlMarksHtml = (m) =>
  m.blocks
    .map((b) => {
      const z = m.stats.get(b.key);
      return tlStartMarks(m, b, z) + tlEndMark(m, b, z);
    })
    .join("");

/* ----- the Worked row ----- */
function tlPauseHtml(m, e, css) {
  return (e.pauses || [])
    .filter((p) => Math.min(p.to, e.endMs) > Math.max(p.from, e.startMs))
    .map((p) => {
      const from = Math.max(p.from, e.startMs),
        to = Math.min(p.to, e.endMs);
      return `<div class="tlPz" style="${tlPos(m, from, to)}${css}" title="Pause ${tlFmt(Math.round((to - from) / 6e4))}"></div>`;
    })
    .join("");
}
function tlSessionHtml(m, e, stack) {
  const css = tlStackCss(stack.get(e.id)),
    c = tlCatVar(items.get(e.taskId)?.cat || e.cat || (e.taskId ? "" : "x"));
  const act = e.running ? `role="img"` : `role="button" tabindex="0"`,
    what = e.running ? "Running timer" : "Worked";
  const bars = tlSegments(e)
    .map(
      (sg) =>
        `<div class="tlB tlA${e.running ? " run" : ""}" ${act} aria-label="${esc(tlBarLabel(what, e.title || "General work", sg.s, sg.e))}" data-tledit="${esc(e.id)}" data-from="${sg.s}" style="${tlPos(m, sg.s, sg.e)};--c:var(${c})${css}" title="${esc(e.title || "")} · ${tlSpan(sg.s, sg.e)}${e.running ? " (running)" : " · click to edit"}"><span>${esc(e.title || "")}</span><small>${tlSpan(sg.s, sg.e)}</small></div>`,
    )
    .join("");
  return bars + tlPauseHtml(m, e, css);
}
const tlGapHtml = (m, g) =>
  `<div class="tlG" style="${tlPos(m, g.from, g.to)}" title="No time logged ${tlSpan(g.from, g.to)} · click or drag here to add time">${g.min >= 20 ? tlFmt(g.min) : ""}</div>`;
function tlWorkRowHtml(m) {
  const stack = tlStack(m.acts);
  return m.acts.map((e) => tlSessionHtml(m, e, stack)).join("") + m.gaps.map((g) => tlGapHtml(m, g)).join("");
}
/* the legend names only what is on screen */
function tlLegendHtml(m) {
  const z = [...m.stats.values()],
    has = [
      ["ev", "Calendar event", m.plan.some((x) => x.kind !== "task")],
      ["tk", "Task block", m.plan.some((x) => x.kind === "task")],
      ["mv", "Moved", m.plan.some((x) => x.moved)],
      ["ac", "Worked", m.acts.length],
      ["lt", "Late (own)", z.some((x) => x.own >= TL_LATE_MIN)],
      ["ih", "Carried over", z.some((x) => x.inh)],
      ["ea", "Early", z.some((x) => x.delay != null && x.delay <= -1)],
    ].filter((x) => x[2]);
  return has.length ? `<span class="tlLeg">${has.map(([c, l]) => `<i class="lg ${c}"></i>${l}`).join(" ")}</span>` : "";
}
/* the hours the fitted timeline shows: 07–22, wider when something is planned, worked or running outside them */
function tlWindow(m) {
  const spans = [...m.plan.filter((x) => x.kind !== "multi"), ...m.acts.map((e) => ({ s: e.startMs, e: e.endMs }))];
  if (m.isToday) spans.push({ s: m.now, e: m.now });
  const hours = tlHoursIn(m),
    hour = (ms) => Math.min(Math.max((ms - m.d0) / 36e5, 0), hours);
  const from = Math.floor(Math.min(7, ...spans.map((x) => hour(x.s)))),
    to = Math.ceil(Math.max(22, ...spans.map((x) => hour(x.e))));
  return { from, span: to - from };
}
function timelineHtml(m) {
  const hEv = tlPlanHeight(m),
    hAc = TL_ROW + TL_TOP * 2,
    w = tlWindow(m),
    nowL = m.isToday ? `<div class="tlNow" style="left:${tlPct(m, m.now)}"><span>${hmMs(m.now)}</span></div>` : "";
  return `<section class="pn"><div class="pnh">Day timeline<span class="pnr"><button type="button" class="tb" data-tlgo="full">${tlFull ? "Show working hours" : "Show whole day"}</button></span></div>
  <div class="tlWrap"><div class="tlLbls"><div style="height:29px"></div><div style="height:${hEv}px">Plan</div><div class="tlMkL" style="height:${TL_MARKS}px"><span title="Start: how far the first session started from the planned start (late, carried over, early)">Start</span><span title="End: how much longer than planned the block ran">End</span></div><div style="height:${hAc}px">Worked</div></div>
  <div class="tlScroll"><div class="tlIn${tlFull ? " full" : ""}" style="--hours:${tlHoursIn(m)};--from:${w.from};--span:${w.span}"><div class="tlAxis">${tlAxisHtml(m)}</div>
   <div class="tlLane ev" style="height:${hEv}px">${tlPlanRowHtml(m)}</div>
   <div class="tlMk" style="height:${TL_MARKS}px">${tlMarksHtml(m)}</div>
   <div class="tlLane ac" style="height:${hAc}px" data-tladd="1">${tlWorkRowHtml(m)}<div class="tlDrag" hidden></div></div>${nowL}</div></div></div>
  <div class="tlHint">${tlLegendHtml(m)}<b>Click or drag in the Worked row to add time you forgot</b></div></section>`;
}

/* ----- figures ----- */
const tlKpi = (l, v, sub, cls, ttl) =>
  `<div class="kpi${cls ? " " + cls : ""}"${ttl ? ` title="${esc(ttl)}"` : ""}><span>${l}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
/* the running timer counts as worked but is not in the work log yet: say how much that is */
function tlWorkedKpi(m) {
  const run = m.run ? m.kpis.actual - tlSum(m.log) : 0;
  const h = Math.floor(run / 60);
  return tlKpi("Worked", tlFmt(m.kpis.actual), run > 0 ? "incl. " + (h ? h + "h " : "") + (run % 60) + "m running" : "");
}
/* worked against the plan up to now; a day still to come has nothing to compare */
function tlDiffKpi(m) {
  const k = m.kpis,
    known = (m.isToday || m.d1 <= m.now) && k.plannedSoFar,
    diff = k.actual - k.plannedSoFar;
  return tlKpi(
    "Difference",
    known ? tlSigned(diff) : "–",
    known ? "worked against plan" : "nothing to compare yet",
    known && diff < -15 ? "warn" : "",
  );
}
function tlLateKpi(k) {
  const sub = [
    k.late && "⌀ +" + k.lateAvg + " min own",
    k.carried && k.carried + " min carried",
    k.early && k.early + " early",
  ]
    .filter(Boolean)
    .join(" · ");
  const about = "Only your own delay counts, from 5 minutes. Delay carried over from a block that ran late is shown separately.";
  return tlKpi("Late starts", String(k.late), sub, k.late ? "bad" : "", about);
}
function kpiHtml(m) {
  const k = m.kpis,
    today = m.isToday;
  return `<div class="kpis tlKp">${tlKpi(today ? "Planned so far" : "Planned", tlFmt(today ? k.plannedSoFar : k.planned), today ? "of " + tlFmt(k.planned) + " today" : "")}
  ${tlWorkedKpi(m)}
  ${tlDiffKpi(m)}
  <div class="tlKp2">${tlKpi("On plan", k.plannedSoFar ? Math.round((k.onPlan / k.plannedSoFar) * 100) + " %" : "–", "", "", "Share of the planned time so far that you actually worked during the block")}
  ${tlLateKpi(k)}
  ${tlKpi("Pauses", tlFmt(k.pauses))}
  ${tlKpi("Not logged", String(k.missed), k.missed ? "past blocks" : "", k.missed ? "warn" : "")}
  ${tlKpi("Outside hours", tlFmt(k.outside), "", k.outside ? "bad" : "")}</div></div>`;
}

/* ----- side column ----- */
function tlRunningCardHtml(m) {
  const t = tlTimer,
    min = tlMinutes({ startMs: t.startMs, endMs: t.pausedAt || m.now, pauses: t.pauses || [] });
  return `<section class="pn"><div class="pnh">${t.pausedAt ? "Paused" : "Working on"}<span class="pnr"><span class="tlLive${t.pausedAt ? " off" : ""}"></span></span></div><div class="pnb"><div class="tlNowT">${esc(t.title || "General work")}</div>
  <div class="muted"><b class="tlRun">${tlFmt(min)}</b> since <button type="button" class="tlLink" data-tlgo="since" title="Change start time">${hmMs(t.startMs)} ✎</button></div></div></section>`;
}
function tlNextCardHtml(m) {
  const nx = m.blocks.filter((b) => !b.done && b.e > m.now).sort((a, b) => a.s - b.s)[0];
  const body = nx
    ? `<div class="tlNowT">${esc(nx.title)}</div><div class="muted">${tlSpan(nx.s, nx.e)}${nx.moved ? " · moved" : ""}</div><div class="tlBtns"><button type="button" class="pri" data-tlgo="start" data-k="${esc(nx.key)}" data-t="${esc(nx.taskId)}">▶ Start</button></div>`
    : `<div class="muted">No more planned blocks ${m.isToday ? "today" : "this day"}.</div>`;
  return `<section class="pn"><div class="pnh">Next up</div><div class="pnb">${body}</div></section>`;
}
const nowCardHtml = (m) => (tlTimer ? tlRunningCardHtml(m) : tlNextCardHtml(m));

const tlNumRow = (l, v, c) => `<span>${l}</span><b${c ? ` class="${c}"` : ""}>${v}</b>`;
function tlCalendarRow(sel) {
  if (sel.extra) return tlNumRow("In calendar", "not in Google, planner only");
  return sel.moved ? tlNumRow("In calendar", tlSpan(sel.os, sel.oe)) : "";
}
function tlStartRow(z) {
  if (!z || z.delay == null) return "";
  const sign = z.delay > 0 ? "+" : z.delay < 0 ? "−" : "",
    split = z.inh ? " = " + z.inh + " carried + " + z.own + " own" : "";
  return tlNumRow("Start", sign + Math.abs(z.delay) + " min" + split, z.own >= TL_LATE_MIN ? "over" : "");
}
function tlWorkedRows(m, sel, z) {
  if (!z) return ["", ""];
  const worked = z.first != null;
  const span = worked ? tlSpan(z.first, z.last) + " · " + tlFmt(z.act) : "–";
  const vs = worked
    ? tlNumRow("vs planned", tlSigned(z.act - tlBlockMin(sel)), z.act > tlBlockMin(sel) + 5 ? "over" : "")
    : "";
  return [tlNumRow("Worked", span), vs];
}
function tlBlockNumsHtml(m, sel, z) {
  const [worked, vs] = tlWorkedRows(m, sel, z);
  const carried = z && z.inh ? m.blocks.find((x) => x.key === z.from)?.title || "previous block" : null;
  const prog = sel.kind === "task" ? progHtml(items.get(sel.taskId) || {}) : "";
  return (
    tlNumRow("Planned", tlSpan(sel.s, sel.e) + (sel.moved ? " · moved" : "")) +
    tlCalendarRow(sel) +
    worked +
    tlStartRow(z) +
    (carried === null ? "" : tlNumRow("Carried from", esc(carried))) +
    vs +
    (prog ? tlNumRow("Progress", prog) : "")
  );
}
const tlStartBtn = (key, task) =>
  `<button type="button" class="pri" data-tlgo="start" data-k="${esc(key)}" data-t="${esc(task)}">▶ Start</button>`;
function tlBlockBtnsHtml(m, sel, z) {
  if (sel.kind !== "task" && sel.kind !== "event") return "";
  const isTask = sel.kind === "task";
  const canStart = isTask
    ? !sel.done && (!tlTimer || tlTimer.taskId !== sel.taskId)
    : !tlTimer || tlTimer.eventKey !== sel.key;
  const start = canStart ? tlStartBtn(sel.key, isTask ? sel.taskId : "") : "";
  const planned =
    !z?.es.length && sel.e <= m.now
      ? `<button type="button" data-tlgo="logplan" data-k="${esc(sel.key)}">Log as planned</button>`
      : "";
  const other = `<button type="button" data-tlgo="logfor" data-t="${esc(isTask ? sel.taskId : sel.key)}">Log other time …</button>`;
  const move =
    isTask && tlCanMove(sel, !!z?.es.length)
      ? `<button type="button" data-tlgo="mvrest" data-k="${esc(sel.key)}">${sel.e > m.now ? "Change …" : "Move …"}</button>`
      : "";
  return `<div class="tlBtns">${start}${planned}${other}${move}</div>`;
}
function blockCardHtml(m) {
  const sel = m.plan.find((x) => x.key === tlSel);
  if (!sel) return "";
  const z = m.stats.get(sel.key);
  return (
    `<section class="pn tlSelP"><div class="pnh"><span class="dot" style="background:var(${tlCatVar(sel.cat)})"></span>${sel.kind === "task" ? "Planned block" : "Calendar event"}<span class="pnr"><button type="button" class="x" data-tlsel="${esc(sel.key)}" aria-label="Close">×</button></span></div><div class="pnb"><div class="tlNowT">${esc(sel.title)}</div><div class="tlNums">${tlBlockNumsHtml(m, sel, z)}</div>` +
    tlBlockBtnsHtml(m, sel, z) +
    `</div></section>`
  );
}
function reviewHtml(list) {
  if (!list.length) return "";
  const rows = list
    .map(
      (c) =>
        `<div class="tlRow"><span><b class="tnum">${hmMs(c.startMs)}</b> ${esc(c.title)}</span><span class="tlBtns" style="margin:0"><button type="button" data-tlgo="rlog" data-k="${esc(c.key)}" title="Log the planned time">Log</button><button type="button" data-tlgo="rno" data-k="${esc(c.key)}" title="I did not work on it">Skip</button></span></div>`,
    )
    .join("");
  return `<section class="pn"><div class="pnh">To review<small>${list.length} block${list.length === 1 ? "" : "s"} without time</small></div><div class="pnb">${rows}</div></section>`;
}
/* planned and worked time against the estimate, for one task with a deadline */
function tlDeadlineRow(it) {
  const est = estOf(it) || 0,
    pl = tlPlannedFor(it),
    dn = tlSum(tlFor(it.id).concat(...kidDocs(it).map((k) => tlFor(k.id))));
  const share = (v) => Math.min(100, (v / est) * 100).toFixed(0);
  const plW = est ? share(pl) : pl ? 100 : 0,
    dnW = est ? share(dn) : 0;
  const tip = `Worked ${tlFmt(dn)} · planned ${tlFmt(pl)}${est ? " · estimate " + tlFmt(est) : ""}`;
  return `<div class="tlDl"><span class="dot" style="background:var(${tlCatVar(it.cat)})"></span><span class="tlDlT">${esc(it.title)}</span><span class="tlDlD">${esc(dshort(parse(it.due)))}</span><span class="tlDlB" title="${tip}"><i class="pl" style="width:${plW}%"></i><i class="wk" style="width:${dnW}%"></i></span><small class="${est && pl < est ? "over" : ""}">${est ? `${tlFmt(pl)} of ${tlFmt(est)} planned` : `${tlFmt(pl)} planned`}</small></div>`;
}
function deadlinesHtml() {
  const t0 = today(),
    t7 = addDays(t0, 8);
  const list = [...items.values()]
    .filter((it) => !it.done && !isPart(it) && it.due && parse(it.due) >= t0 && parse(it.due) < t7)
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, 8);
  const body = list.length
    ? list.map(tlDeadlineRow).join("")
    : '<div class="muted">No deadlines in the next 7 days.</div>';
  return `<section class="pn"><div class="pnh">Deadlines<small>next 7 days</small></div><div class="pnb">${body}</div></section>`;
}
/* time by category; the courses inside a category stand under it, so that nothing is read as an extra sum */
function tlCourseBars(list) {
  const by = new Map(),
    total = tlSum(list) || 1;
  for (const e of list) {
    const cat = items.get(e.taskId)?.cat || e.cat || "Other",
      g = by.get(cat) || { min: 0, parts: {} },
      part = e.course && e.course !== cat ? e.course : "";
    g.min += tlMinutes(e);
    if (part) g.parts[part] = (g.parts[part] || 0) + tlMinutes(e);
    by.set(cat, g);
  }
  const part = ([name, min]) => `<div class="tlRow in"><span>${esc(name)}</span><span class="tnum">${tlFmt(min)}</span></div>`;
  return [...by]
    .sort((a, b) => b[1].min - a[1].min)
    .map(
      ([cat, g]) =>
        `<div class="tlRow"><span>${esc(cat)}</span><b class="tnum">${tlFmt(g.min)}</b></div><div class="tlBar"><i style="width:${((g.min / total) * 100).toFixed(1)}%;--c:var(${tlCatVar(cat)})"></i></div>${Object.entries(g.parts)
          .sort((a, b) => b[1] - a[1])
          .map(part)
          .join("")}`,
    )
    .join("");
}
function weekCardHtml(m) {
  const wk = tlInRange([...tlMap.values()], tlRange("week", m.d0)),
    weekend = tlWeekendMin(wk),
    outside = tlOutside(wk);
  return `<section class="pn"><div class="pnh">This week<small>${tlFmt(tlSum(wk))} worked</small><span class="pnr"><button type="button" class="tb" data-tlgo="report">Report</button></span></div><div class="pnb">${tlCourseBars(wk) || '<div class="muted">Nothing logged this week.</div>'}
  <div class="tlNums tlLim"><span>Weekend (max 3:00)</span><b class="${weekend > TL_WEEKEND_LIMIT ? "over" : ""}">${tlFmt(weekend)}</b><span>Outside hours</span><b class="${outside ? "over" : ""}">${tlFmt(outside)}</b></div></div></section>`;
}

/* ----- work log ----- */
const tlSourceText = (x) => (x === "timer" ? "Timer" : x === "plan" ? "As planned" : "Added");
const tlSessionRow = (e, i) =>
  `<tr data-tledit="${esc(e.id)}" tabindex="0"><td class="tnum">${i + 1}. ${tlSpan(e.startMs, e.endMs)}</td><td>${esc(e.part || "")}</td><td>${esc(e.activity || "")}</td><td class="muted">${tlSourceText(e.source)}</td><td class="muted">${esc(e.note || "")}</td><td class="num muted">${tlPauseMin(e) ? tlFmt(tlPauseMin(e)) : ""}</td><td class="num">${tlFmt(tlMinutes(e))}</td></tr>`;
function tlGroupRows(g) {
  const first = items.get(g.sessions[0].taskId);
  const cat = first?.cat || items.get(first?.parent)?.cat;
  return (
    `<tr class="tlGrp"><td colspan="5"><span class="dot" style="background:var(${tlCatVar(cat)})"></span><b>${esc(g.task)}</b> <small>${g.sessions.length} session${g.sessions.length === 1 ? "" : "s"}</small></td><td class="num muted">${g.pause ? tlFmt(g.pause) : ""}</td><td class="num"><b>${tlFmt(g.net)}</b></td></tr>` +
    g.sessions.map(tlSessionRow).join("")
  );
}
function workLogHtml(ents) {
  const table = ents.length
    ? `<table class="tlEnt"><thead><tr><th>Session</th><th>Part / course</th><th>Activity</th><th>Source</th><th>Note</th><th class="num">Pause</th><th class="num">Net</th></tr></thead><tbody>${tlTaskGroups(ents, tlInfo).map(tlGroupRows).join("")}</tbody></table>`
    : `<div class="tlEmpty">Nothing logged on this day. Press “Add time”, or drag in the Worked row above.</div>`;
  return `<section class="pn tlEntP"><div class="pnh">Work log<small>by task · ${ents.length} session${ents.length === 1 ? "" : "s"} · ${tlFmt(tlSum(ents))}</small></div><div class="pnb flush">${table}</div></section>`;
}

/* ----- the whole day ----- */
const tlDayTopHtml = (m) =>
  `<div class="tlTop">${isPhone() ? tlViewSeg() : ""}<div class="segc"><button type="button" class="chip" data-tlday="-1" aria-label="Previous day">‹</button><button type="button" class="chip" data-tlday="0">Today</button><button type="button" class="chip" data-tlday="1" aria-label="Next day">›</button></div><h2>${esc(dshort(m.day))} ${m.day.getFullYear()}${m.isToday ? " <small>today</small>" : ""}</h2>
  <span class="pnr">${isPhone() ? '<button type="button" class="tb" data-tlgo="report">Week report</button>' : ""}<button type="button" class="tb" data-tlgo="save" title="Tidy very short pauses and sessions (with Undo), then save the weekly, monthly, quarterly and yearly files">Save logs</button><button type="button" class="tb pri" data-tlgo="log">+ Add time</button></span></div>`;
function dayHtml(m, review) {
  return `${tlDayTopHtml(m)}${tlDisk.state === "ready" ? "" : tlDiskBar()}
 ${kpiHtml(m)}
 <div class="tlGrid" data-fit><div class="tlMain">
  ${timelineHtml(m)}
  ${workLogHtml(m.log)}</div>
  <aside class="tlSide">${blockCardHtml(m)}${nowCardHtml(m)}${reviewHtml(review)}${deadlinesHtml()}${weekCardHtml(m)}</aside></div>`;
}
