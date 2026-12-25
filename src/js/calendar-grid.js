/* ---- the week / days time grid of the Overview and the Calendar ---- */
/* the hours shown: 08-20, widened to the events of the days and to the current time */
function gridHours(ds, all) {
  let lo = 8,
    hi = 20;
  const k0 = ymd(ds[0]),
    k1 = ymd(ds[ds.length - 1]),
    now = new Date();
  for (const x of all)
    if (!x.allDay && ymd(x.s) >= k0 && ymd(x.s) <= k1) {
      const a = x.s.getHours(),
        b = ymd(x.end) > ymd(x.s) ? 24 : x.end.getHours() + (x.end.getMinutes() ? 1 : 0);
      if (a < lo) lo = a;
      if (b > hi) hi = b;
    }
  if (ds.some((d) => ymd(d) === ymd(today()))) {
    const h = now.getHours();
    if (h < lo && h >= 6) lo = h;
    if (h + 1 > hi) hi = Math.min(24, h + 1);
  }
  PH0 = Math.max(0, lo);
  PH1 = Math.min(24, Math.max(hi, PH0 + 6));
}
/* overlapping events stand next to each other: for each its column i of n in its group */
function gridColumns(group, lane) {
  const ends = [];
  for (const x of group) {
    let i = ends.findIndex((t) => t <= x.s);
    if (i < 0) {
      i = ends.length;
      ends.push(0);
    }
    ends[i] = +x.end;
    lane.set(x, { i, n: 0 });
  }
  for (const x of group) lane.get(x).n = ends.length;
}
const gridBusy = (x) => x.ev.transparency !== "transparent";
const gridClash = (x, o) => o !== x && o.s < x.end && o.end > x.s && gridBusy(o) && gridBusy(x);
function gridLanes(timed) {
  const lane = new Map();
  let group = [],
    end = 0;
  for (const x of [...timed].sort((p, q) => p.s - q.s || q.end - p.end)) {
    if (group.length && +x.s >= end) {
      gridColumns(group, lane);
      group = [];
    }
    group.push(x);
    end = Math.max(end, +x.end);
  }
  if (group.length) gridColumns(group, lane);
  for (const x of timed) {
    const L = lane.get(x);
    if (L.n > 1) L.ov = timed.some((o) => gridClash(x, o));
  }
  return lane;
}
/* A short overlap (a quarter of an hour at the end of a long block) does not halve the long one: the
   short entry lies on top of it, on the right. At most 30 minutes and a third of the longer one. */
const gridDur = (x) => x.end - x.s;
const gridShared = (a, b) => Math.min(+a.end, +b.end) - Math.max(+a.s, +b.s);
const gridLight = (x, o) => gridDur(o) > gridDur(x) && gridShared(x, o) <= Math.min(18e5, gridDur(o) / 3);
function gridLayout(timed) {
  const top = new Map();
  for (const x of [...timed].sort((p, q) => gridDur(q) - gridDur(p))) {
    const over = timed.filter((o) => o !== x && gridShared(x, o) > 0);
    if (over.length && over.every((o) => gridLight(x, o) && !top.has(o))) top.set(x, over);
  }
  const lane = gridLanes(timed.filter((x) => !top.has(x)));
  for (const [x, under] of top) {
    const base = under[0],
      L = lane.get(base),
      busy = under.some((o) => gridClash(x, o));
    lane.set(x, { i: L.i, n: L.n, top: true, ov: busy });
    for (const o of under) {
      const b = lane.get(o);
      b.under = true;
      b.ov ||= gridClash(o, x);
      /* lies over the start of the long one: its name begins below */
      if (x.s <= o.s) b.from = Math.max(b.from || 0, (x.end - o.s) / 36e5);
    }
  }
  return lane;
}
/* share of the column's width to the right of a lane, in percent */
const gridRight = (L) => (((L.n - L.i - 1) / L.n) * 100).toFixed(3);
/* where an entry on top begins: a third into the lane it lies on */
const TOP_AT = 0.22;
const gridLanePos = (L) =>
  !L || (L.n < 2 && !L.top)
    ? ""
    : `left:calc(var(--bo,0px) + ${(((L.i + (L.top ? TOP_AT : 0)) / L.n) * 100).toFixed(3)}% + 2px);right:calc(${gridRight(L)}% + 2px);`;
/* distance of a time from the top of the grid */
const gridY = (col, t) => (t.getHours() + t.getMinutes() / 60 - PH0) * col.px;
/* the part of an event inside the shown hours of the column's day; null when nothing is */
function gridClip(col, x) {
  const a = new Date(Math.max(x.s, new Date(col.d).setHours(PH0, 0, 0, 0))),
    b = new Date(Math.min(x.end, new Date(col.d).setHours(PH1, 0, 0, 0)));
  return b <= a ? null : { a, b };
}
/* grey placeholders on a working day while the calendar loads */
function gridSkeleton(col) {
  if (!calBusy || calErr || col.timed.length || col.we) return "";
  return [
    [9, 1.5],
    [13, 1],
    [15.5, 2],
  ]
    .filter((_, j) => (col.d.getDate() + j) % 3 !== 0)
    .map(([h, l]) => `<div class="pskel" style="top:${(h - PH0) * col.px}px;height:${l * col.px - 4}px"></div>`)
    .join("");
}
/* what an event block has to do with a task: the selected one (or its parts), or the task it blocks time for */
function gridLinks(sel, ev) {
  const mine = !!sel && (sel.plan?.eventId === ev.id || kidDocs(sel).some((k) => !k.done && k.plan?.eventId === ev.id));
  const linked = [...items.values()].find((it) => !it.done && it.plan?.eventId && it.plan.eventId === ev.id);
  return { mine, linked };
}
const endsSameDay = (x) => ymd(x.s) === ymd(new Date(+x.end - 1));
function gridEventClass(x, L, height, mine, linked) {
  return [
    "pev c-" + esc(x.cat),
    x.dld && "dld",
    x.ev.transparency === "transparent" && "tr",
    L?.ov && "ovl",
    L?.top && "ontop",
    L?.n > 1 && "lane",
    height < 34 && "sm",
    mine && "mine",
    linked && "linked",
  ]
    .filter(Boolean)
    .join(" ");
}
function gridEventTip(x, L) {
  const place = x.ev.location ? " · " + x.ev.location : "",
    over = L?.ov ? " · overlaps another entry" : "";
  return esc((x.ev.summary || "Event") + " · " + hm(x.s) + "–" + hm(x.end) + place + over);
}
/* a deadline event shows its subject with a tick, everything else its title */
const gridEventName = (x) =>
  x.dld
    ? `<span class="dlck" aria-label="done">✓</span> ` +
      esc(String(x.ev.summary || "").replace(/^\s*(?:deadline|frist|abgabe)\s*[:\-–]\s*/i, ""))
    : esc(x.ev.summary || "Event");
function gridEventText(x, height, linked, L) {
  const place = height > 60 && x.ev.location ? `<small>${esc(x.ev.location)}</small>` : "";
  const grips =
    x.ev.id && endsSameDay(x) && height > 26 ? `<i class="eg t" data-eg="s"></i><i class="eg b" data-eg="e"></i>` : "";
  /* two lines of room: the name on top, the time below it. Less: one line, the time first, as it lies on the scale */
  const time = `<b class="pt">${hm(x.s)}${height > 40 ? `<span class="pe">–${hm(x.end)}</span>` : ""}</b>`,
    name = `<span class="pn1">${gridEventName(x)}</span>`;
  /* the tag only where it has a line of its own: never half hidden */
  const tag = linked && height > 70 && !(L?.n > 1) && !L?.top && !L?.under ? `<i class="tk">task</i>` : "";
  return `${height > 40 ? name + time : time + " " + name}${place}${tag}${grips}`;
}
function gridEditBtn(x, L, top) {
  if (!x.ev.id) return "";
  const side = L?.n > 1 || L?.top ? `right:calc(${gridRight(L)}% + 4px)` : "";
  return `<button type="button" class="pedit pe2" style="top:${top + 2}px;${side}" data-editev="${esc(x.ev.id)}" data-editcat="${esc(x.cat)}" aria-label="Edit ${esc(x.ev.summary || "event")}" title="Edit">✎</button>`;
}
function gridEventHtml(col, x) {
  const clip = gridClip(col, x);
  if (!clip) return "";
  const { mine, linked } = gridLinks(col.sel, x.ev),
    L = col.lane.get(x);
  const top = gridY(col, clip.a),
    height = gridY(col, clip.b) - top;
  const cls = gridEventClass(x, L, height, mine, linked),
    draggable =
      x.ev.id && endsSameDay(x) ? `data-evid="${esc(x.ev.id)}" data-evcat="${esc(x.cat)}" draggable="false"` : "";
  /* the name takes as many whole lines as fit above the time */
  const lines = Math.max(1, Math.floor((height - 22 - (L?.from || 0) * col.px) / 15)),
    shift = L?.from ? `padding-top:${Math.round(L.from * col.px) + 2}px;` : "";
  return `<a data-e1="${esc(x.ev.id || "")}" data-c1="${esc(x.cat)}" class="${cls}" ${linked ? `data-evtask="${esc(linked.id)}"` : ""} ${draggable} role="button" tabindex="0" title="${gridEventTip(x, L)}" style="--l:${lines};${shift}top:${top}px;height:${Math.max(18, height - 2)}px;${gridLanePos(L)}">${gridEventText(x, height, linked, L)}</a>${gridEditBtn(x, L, top)}`;
}
/* a multi-day entry is a narrow bar at the side: the day stays free to plan */
function gridMultiHtml(col, x, j) {
  const clip = gridClip(col, x);
  if (!clip) return "";
  const nm = x.ev.summary || "Event",
    m = nm.match(/\s*\(Tag (\d+)\s*\/\s*(\d+)\)/i),
    base = m ? nm.replace(m[0], "").trim() : nm;
  const top = gridY(col, clip.a),
    place = x.ev.location ? " · " + x.ev.location : "";
  return `<a data-e1="${esc(x.ev.id || "")}" data-c1="${esc(x.cat)}" class="pev blk c-${esc(x.cat)}" role="button" tabindex="0" title="${esc(nm + " · " + hm(x.s) + "–" + hm(x.end) + place + " · multi-day: the day stays free to plan")}" style="top:${top}px;height:${Math.max(18, gridY(col, clip.b) - top - 2)}px;left:${2 + j * 10}px"><span class="mdh"><b>${hm(x.s)}–${hm(x.end)}</b> ${esc(base)}${m ? ` · ${m[1]}/${m[2]}` : ""}${x.ev.location && x.ev.location !== base ? `<small>${esc(x.ev.location)}</small>` : ""}</span><i class="mds"></i></a>`;
}
const gridDoneDue = (it) =>
  `<div class="pdue dn" role="button" tabindex="0" data-open="${esc(it.id)}" title="Done: ${esc(it.title)}">✓ ${esc(it.title)}</div>`;
function gridDue(col, it) {
  const late = col.k < col.t0;
  return `<div class="pdue${col.sel && col.sel.id === it.id ? " on" : ""}${late ? " late" : ""}" role="button" tabindex="0" data-open="${esc(it.id)}" title="${late ? "Overdue" : "Deadline"}: ${esc(it.title)} · click to open">⚑ ${esc(it.title)}</div>`;
}
function gridMoreDue(col, hidden, shown) {
  const tip = esc(hidden.map((it) => it.title).join("\n"));
  const text = shown ? "+" + hidden.length + " more due" : "⚑ " + hidden.length + " due";
  return `<div class="pdue more${col.k < col.t0 ? " late" : ""}" title="${tip}">${text}</div>`;
}
/* deadlines in the column's head: done ones fill what the open ones leave free */
function gridDues(col, open, allDayCount) {
  const { k, sel } = col;
  const due = open
    .filter((it) => it.due === k && !(it.plan?.start && it.plan.start.slice(0, 10) === k))
    .sort((x, y) => (sel && y.id === sel.id) - (sel && x.id === sel.id));
  const cap = Math.max(1, 2 - allDayCount),
    shown = due.length > cap ? due.slice(0, cap - 1) : due;
  const done = [...items.values()]
    .filter((it) => it.done && !isPart(it) && it.due === k && (st.cat === "all" || it.cat === st.cat))
    .slice(0, Math.max(0, cap - shown.length));
  const more = due.length > shown.length ? gridMoreDue(col, due.slice(shown.length), shown.length) : "";
  return done.map(gridDoneDue).join("") + shown.map((it) => gridDue(col, it)).join("") + more;
}
function gridNowLine(col) {
  const now = new Date();
  const shown = col.k === col.t0 && now.getHours() >= PH0 && now.getHours() < PH1;
  return shown ? `<div class="pnow" style="top:${gridY(col, now)}px"></div>` : "";
}
function gridColClass(col) {
  const { k, t0, sel } = col;
  return `pcol${col.we ? " we" : ""}${k === t0 ? " today" : ""}${k < t0 ? " past" : ""}${sel && sel.due === k ? " duecol" : ""}`;
}
/* one day */
function gridColHtml(d, { px, sel, open, all }) {
  const de = dayEvents(all, d),
    blk = de.filter((x) => !x.allDay && isBlk(x.ev)),
    timed = de.filter((x) => !x.allDay && !isBlk(x.ev));
  const col = {
    d,
    k: ymd(d),
    t0: ymd(today()),
    we: d.getDay() === 0 || d.getDay() === 6,
    px,
    sel,
    timed,
    lane: gridLayout(timed),
  };
  const { a: ws, b: we } = dayWindow(d);
  const evh = gridSkeleton(col) + timed.map((x) => gridEventHtml(col, x)).join(""),
    bkh = blk.map((x, j) => gridMultiHtml(col, x, j)).join("");
  const due = gridDues(col, open, de.filter((x) => x.allDay).length);
  const allday = de
    .filter((x) => x.allDay)
    .map((x) => `<div class="pall c-${esc(x.cat)}">${esc(x.ev.summary || "Event")}</div>`)
    .join("");
  const winTop = gridY(col, ws),
    winH = gridY(col, we) - winTop;
  const lines = Array.from(
    { length: PH1 - PH0 - 1 },
    (_, i) => `<div class="hln" style="top:${(i + 1) * px}px"></div>`,
  ).join("");
  return `<div class="${gridColClass(col)}"><div class="phead"><b>${WD[d.getDay()]} ${d.getDate()}</b>${allday}${due}</div><div class="pbody${blk.length ? " hasblk" : ""}" data-pday="${col.k}" style="height:${(PH1 - PH0) * px}px;${blk.length ? `--bo:${blk.length * 10 + 2}px` : ""}"><div class="pwin" style="top:${winTop}px;height:${winH}px"></div>${lines}${bkh}${evh}${gridNowLine(col)}</div></div>`;
}
function gridHtml(ds, sel, open, all) {
  const px = PXH();
  gridHours(ds, all);
  const hours = Array.from(
    { length: PH1 - PH0 },
    (_, i) => `<div class="hl" style="top:${i * px}px"><span>${pad(PH0 + i)}:00</span></div>`,
  ).join("");
  const cols = ds.map((d) => gridColHtml(d, { px, sel, open, all })).join("");
  return `<div class="pgrid${ds.length < 7 ? " g" + ds.length : ""}"><div class="ptimes"><div class="phead"></div><div class="pbody" style="height:${(PH1 - PH0) * px}px">${hours}</div></div>${cols}</div>`;
}
