/* ---------- busy times for the slot planner and the part planner (F5) ----------
   Loaded in ranges and kept while the window is open, so that a click never asks Google again. */
const PL_STEPS = [1, 2, 5, 12]; // months shown: at opening, and after each "More"
const PL_MONTH = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
function addMonths(d, n) {
  const x = new Date(d.getFullYear(), d.getMonth() + n, 1);
  x.setDate(Math.min(d.getDate(), new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()));
  return x;
}
/* feed.list: [start,end,event,cat] as from busyBetween, for all days before feed.to */
function busyFeed(ignore) {
  const feed = { to: today(), list: [], seen: new Set(), version: 0, chain: Promise.resolve(), index: null };
  feed.load = (to) => {
    const next = feed.chain.then(() => feedRead(feed, to, ignore));
    /* the next load starts after this one, also when it failed; the caller gets the failure */
    feed.chain = next.catch(() => {});
    return next;
  };
  return feed;
}
async function feedRead(feed, to, ignore) {
  while (feed.to < to) {
    const first = +feed.to === +today(),
      a = first ? addDays(feed.to, -1) : feed.to,
      step = addMonths(feed.to, 3),
      b = to < step ? to : step;
    for (const x of await busyBetween(a, b, ignore)) {
      const key = x[3] + " " + x[2].id;
      if (!feed.seen.has(key)) {
        feed.seen.add(key);
        feed.list.push(x);
      }
    }
    feed.list.sort((x, y) => x[0] - y[0]);
    feed.to = b;
    feed.version++;
    feed.index = null;
  }
}
/* entries by every day they touch */
function byDay(list) {
  const map = new Map();
  for (const x of list) {
    for (let d = new Date(x[0].getFullYear(), x[0].getMonth(), x[0].getDate()); d < x[1]; d = addDays(d, 1)) {
      const k = ymd(d);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(x);
    }
  }
  return map;
}
const feedDay = (feed, k) => (feed.index ||= byDay(feed.list)).get(k) || [];
/* flexible = may be moved: see movInfo. Multi-day and started appointments are fixed. */
function plFlexible(x, now) {
  const [a, b, ev, cat] = x;
  return (
    a > now &&
    !!ev.start?.dateTime &&
    ymd(a) === ymd(new Date(+b - 1)) &&
    !/\(tag \d/i.test(ev.summary || "") &&
    movInfo(ev, cat).movable
  );
}
function plWeekHead(d) {
  const a = addDays(d, -((d.getDay() + 6) % 7)),
    b = addDays(a, 6);
  const first =
    a.getDate() +
    "." +
    (a.getMonth() === b.getMonth() ? "" : " " + PL_MONTH[a.getMonth()]) +
    (a.getFullYear() === b.getFullYear() ? "" : " " + a.getFullYear());
  return `<div class="plWk">${first} – ${b.getDate()}. ${PL_MONTH[b.getMonth()]} ${b.getFullYear()}</div>`;
}
const plDmy = (d) => WD[d.getDay()] + " " + pad(d.getDate()) + "." + pad(d.getMonth() + 1) + ".";
const plDate = (d) => plDmy(d) + d.getFullYear();
/* the "More" button: the next step that shows something new, else a note */
function plMoreHtml(step, shownTo) {
  const i = PL_STEPS.findIndex((n, k) => k > step && addMonths(today(), n) > shownTo);
  if (i < 0) return '<p class="plEnd">One year ahead. For later dates, type the date.</p>';
  const n = PL_STEPS[i] - PL_STEPS[i - 1];
  return (
    `<button type="button" class="plMore" data-plmore="${i}">Show ${n === 1 ? "1 more month" : n + " more months"}, until ` +
    `${plDate(addMonths(today(), PL_STEPS[i]))}</button>`
  );
}
const PL_LOADING = '<div class="plLoad" role="status"><span>Loading …</span><i></i><i></i><i></i></div>';

/* ---------- Slot planner (F5) ----------
   openPlanner({task,minutes,after,title,onSave})
     task     task object or id (title, cat, due, time, note, plan, effort are read)
     minutes  length of the block; default: the planned block, else the estimate
     after    Date: suggest nothing earlier, and preselect the first free slot from there
     title    heading of the window
     onSave   async({start,end,task}): the caller stores the choice (planner only). Nothing is written to Google
              then, and every appointment counts as fixed. Throw an Error to keep the window open with its message.
     where    with onSave: where the caller stores it, shown at the bottom; default "in the planner only"
     planner  {hide:Set of event ids, blocks:[[start,end,{id,summary},cat]]}: show the planner's places instead
   day / at: a day or time chosen by drag and drop. */
let pl = null;
function openPlan(id, day, at) {
  const it = items.get(id);
  if (!it) return;
  if (!it.plan && allSplit(it) && partRows(it).length) return openParts(id);
  return openPlanner({ task: it, day, at });
}
function plState(task, o) {
  const planned = task.plan?.start ? Math.round((parseDT(task.plan.end) - parseDT(task.plan.start)) / 6e4) : 0;
  const own = task.plan?.eventId && !o.onSave ? [task.plan.eventId] : [];
  return {
    task,
    onSave: o.onSave || null,
    where: o.where || "in the planner only",
    after: o.after || null,
    minutes: o.minutes || +task.effort || planned || 0,
    planner: o.planner || null,
    feed: busyFeed(own),
    st: tfNew(),
    api: null,
    step: 0,
    extra: null,
    drawn: today(),
    man: new Map(),
    auto: new Map(),
    stuck: [],
    slot: null,
    key: "",
    marks: new Set(),
    blocks: [],
    orig: new Map(),
    version: -1,
    free: new Map(),
    goto: "",
    lastDate: "",
    drag: null,
    dragged: 0,
    hover: "",
    saving: false,
  };
}
async function openPlanner(o = {}) {
  const task = typeof o.task === "string" ? items.get(o.task) : o.task;
  if (!task) return;
  const me = (pl = plState(task, o));
  plFrame(o.title);
  if (!$("pdlg").open) $("pdlg").showModal();
  $("plDate").focus();
  try {
    await me.feed.load(addMonths(today(), 1));
  } catch (e) {
    if (pl === me)
      $("plList").innerHTML = `<p class="calnote plFail">${esc(e?.code ? errText(e) : "Slot search failed.")}</p>`;
    return console.error(e);
  }
  if (pl !== me) return;
  plLoaded();
  plFirstPick(o);
  me.feed
    .load(addMonths(today(), 2))
    .then(() => {
      if (pl === me) plLoaded();
    })
    .catch((e) => console.error(e));
}
/* the empty window: everything in it keeps its size */
function plFrame(title) {
  const it = pl.task,
    est = pl.minutes ? "length " + tfLen(pl.minutes) : "no estimate";
  $("pTitle").textContent = title || (it.plan ? "Move “" : "Schedule “") + it.title + "”";
  const now = it.plan && !pl.onSave ? ["now " + planTxt(it.plan)] : [];
  const facts = [it.cat, est, it.due ? "due " + dueTxt(it) : "no deadline", ...now];
  $("pSub").innerHTML = `<span class="dot d-${esc(it.cat)}"></span><span>${esc(facts.join(" · "))}</span>`;
  const [p0, p1] = plScale(),
    ticks = [];
  for (let h = Math.ceil((p0 + 1) / 2) * 2; h < p1; h += 2)
    ticks.push(`<i style="left:${((h - p0) / (p1 - p0)) * 100}%">${h}</i>`);
  $("pBody").innerHTML =
    '<div id="plTimes"></div><div class="plNext" id="plNext"></div>' +
    `<div class="plTicks" aria-hidden="true"><span></span><div>${ticks.join("")}</div><span>first free</span></div>` +
    `<div id="plList" class="plList" aria-label="Days">${PL_LOADING}</div>` +
    '<div id="plInfo" class="plInfo" aria-live="polite"></div><p id="plErr" class="err" role="alert" hidden></p>';
  pl.api = timeFields($("plTimes"), {
    ids: { date: "plDate", s: "plStart", d: "plDur", e: "plEnd" },
    state: pl.st,
    estimate: () => pl.minutes,
    deadline: () => (it.due ? { date: it.due, time: it.time } : null),
    message: (v) => {
      plSync(v);
      return plMessage(v);
    },
    onChange: plTyped,
  });
  plInfo("");
  plFoot(pl.api.read());
}
/* hours drawn in the day bars: the working hours with an hour around them */
function plScale() {
  const h = hourVersions()
    .at(-1)
    .days.filter((d) => d.on);
  const from = Math.min(7, ...h.map((d) => Math.floor(d.from) - 1)),
    to = Math.max(21, ...h.map((d) => Math.ceil(d.to) + 1));
  return [Math.max(0, from), Math.min(24, to)];
}
const plShownTo = () => {
  const a = addMonths(today(), PL_STEPS[pl.step]);
  return pl.extra > a ? pl.extra : a;
};
const plDue = () => dlEnd(pl.task);

/* ----- appointments and where they are now ----- */
function plIndex() {
  if (pl.version === pl.feed.version) return;
  pl.version = pl.feed.version;
  pl.free.clear();
  pl.key = "";
  const now = new Date();
  const p = pl.planner;
  const list = p
    ? [...pl.feed.list.filter((x) => !p.hide.has(x[2].id)), ...p.blocks].sort((a, b) => a[0] - b[0])
    : pl.feed.list;
  pl.blocks = list.map((x) => ({
    id: x[2].id,
    ev: x[2],
    cat: x[3],
    s: +x[0],
    e: +x[1],
    flex: !pl.onSave && plFlexible(x, now),
    x,
  }));
  pl.orig = byDay(pl.blocks.map((b) => [b.x[0], b.x[1], b]));
  pl.byId = new Map(pl.blocks.map((b) => [b.id, b]));
}
const plPos = (id, noAuto) => (noAuto ? undefined : pl.auto.get(id)) ?? pl.man.get(id);
/* the appointments of that day as they are shown: moved ones at their new place */
function plDayBlocks(k, noAuto) {
  const out = (pl.orig.get(k) || []).map((x) => x[2]).filter((b) => plPos(b.id, noAuto) === undefined);
  for (const id of new Set([...pl.man.keys(), ...(noAuto ? [] : pl.auto.keys())])) {
    const b = pl.byId.get(id),
      at = plPos(id, noAuto);
    if (b && at !== undefined && ymd(new Date(at)) === k)
      out.push({ ...b, s: at, e: at + b.e - b.s, moved: at !== b.s });
  }
  return out.sort((a, b) => a.s - b.s);
}
const plBusy = (k) => plDayBlocks(k).map((b) => [new Date(b.s), new Date(b.e)]);
/* first free slot of len minutes on that day, else null. Days off only with weekend=true */
function plFree(d, len, weekend) {
  const k = ymd(d),
    key = k + " " + len + (weekend ? " w" : "");
  if (!pl.free.has(key)) {
    const now = new Date(),
      from = new Date(Math.max(+d, +now, +(pl.after || 0))),
      next = addDays(d, 1);
    const off = !dayWindow(d).work;
    const skip = from >= next || (off && (!weekend || len > WH.wmax));
    pl.free.set(key, skip ? null : findSlot(plBusy(k), from, next, len, { day: k }));
  }
  return pl.free.get(key);
}
/* up to four free times, one per day, on loaded and shown days; before the deadline if there are any */
function plSuggestions(len) {
  const end = new Date(Math.min(+plShownTo(), +pl.feed.to)),
    due = plDue();
  const search = (until, weekend) => {
    const out = [];
    for (let d = today(); d < end && out.length < 4; d = addDays(d, 1)) {
      const s = plFree(d, len, weekend);
      if (s && (!until || s[1] <= until)) out.push(s);
    }
    return out;
  };
  const inTime = due && due > new Date() ? [due, null] : [null];
  for (const until of inTime)
    for (const weekend of [false, true]) {
      const out = search(until, weekend);
      if (out.length) return out;
    }
  return [];
}
const plLen = () => pl.st.v.d || pl.minutes || 60;

/* ----- drawing ----- */
/* what the clock shows at ms on day d, in minutes; on a day with a clock change that is not the time since midnight */
const plMin = (d, ms) =>
  ms <= +d ? 0 : ms >= +addDays(d, 1) ? 1440 : new Date(ms).getHours() * 60 + new Date(ms).getMinutes();
const plPct = (d, ms) => {
  const [p0, p1] = plScale(),
    h = plMin(new Date(d), ms) / 60;
  return Math.max(0, Math.min(100, ((h - p0) / (p1 - p0)) * 100));
};
const plSpan = (d, a, b) => {
  const l = Math.min(99, plPct(d, a));
  return `left:${l}%;width:${Math.max(1, plPct(d, b) - l)}%`;
};
function plBlockHtml(d, b) {
  const name = b.ev.summary || "Appointment",
    kind = b.flex ? "flexible" : "fixed";
  const cls = "plB" + (b.flex ? " fx" : "") + (b.moved ? " mv" : "") + (pl.hover === b.id ? " hov" : "");
  return (
    `<i class="${cls}" tabindex="0" role="button" data-ev="${esc(b.id)}" style="${plSpan(+d, b.s, b.e)}" ` +
    `aria-label="${esc(name + ", " + hmMs(b.s) + " to " + hmMs(b.e) + ", " + kind)}">${esc(name)}</i>`
  );
}
function plSelHtml(d) {
  const s = pl.slot,
    next = +addDays(d, 1);
  if (!s || s[0] >= next || s[1] <= +d) return "";
  const t = hmMs(s[0]) + "–" + hmMs(s[1]);
  return (
    `<i class="plSel" tabindex="0" role="button" data-sel="1" style="${plSpan(+d, s[0], s[1])}" ` +
    `aria-label="New block, ${t}. Arrow keys move it.">${hmMs(s[0])}</i>`
  );
}
function plBarHtml(d) {
  const w = dayWindow(d),
    now = Date.now();
  const win = w.work ? `<i class="plW" style="${plSpan(+d, +w.a, +w.b)}"></i>` : "";
  const past = ymd(d) === ymd(new Date()) ? `<i class="plPast" style="${plSpan(+d, +d, now)}"></i>` : "";
  return (
    win +
    past +
    plDayBlocks(ymd(d))
      .map((b) => plBlockHtml(d, b))
      .join("") +
    plSelHtml(d)
  );
}
function plFreeHtml(d) {
  const s = plFree(d, plLen(), false);
  if (!s) return `<em>${dayWindow(d).work ? "full" : "day off"}</em>`;
  return (
    `<button type="button" data-plpick="${+s[0]}" aria-label="Place at ${plDmy(d)} ${hm(s[0])}">` +
    `${hm(s[0])}</button>`
  );
}
function plRowHtml(d) {
  const it = pl.task,
    k = ymd(d),
    head = d.getDay() === 1 || +d === +today() ? plWeekHead(d) : "";
  const due = it.due === k ? `<small>due ${esc(it.time || "")}</small>` : "";
  return (
    head +
    `<div class="plD${dayWindow(d).work ? "" : " off"}" data-day="${k}"><b>${plDmy(d)}${due}</b>` +
    `<div class="plBar">${plBarHtml(d)}</div><span class="plF">${plFreeHtml(d)}</span></div>`
  );
}
/* add the rows that are shown and loaded but not drawn yet. Drawn rows stay, so nothing scrolls. */
function plFill() {
  const list = $("plList"),
    to = plShownTo(),
    end = new Date(Math.min(+to, +pl.feed.to));
  if (+pl.drawn === +today()) list.innerHTML = "";
  list.querySelector(".plLoad")?.remove();
  let more = list.querySelector(".plFoot");
  if (!more) {
    list.insertAdjacentHTML("beforeend", '<div class="plFoot"></div>');
    more = list.lastChild;
  }
  let html = "";
  for (; pl.drawn < end; pl.drawn = addDays(pl.drawn, 1)) html += plRowHtml(pl.drawn);
  if (to > pl.feed.to) html += PL_LOADING;
  more.insertAdjacentHTML("beforebegin", html);
  const foot = plMoreHtml(pl.step, to);
  if (more._h !== foot) {
    more._h = foot;
    more.innerHTML = foot;
  }
}
function plSet(el, html) {
  if (el && el._h !== html) {
    el._h = html;
    el.innerHTML = html;
  }
}
function plRow(k) {
  return $("plList").querySelector(`[data-day="${k}"]`);
}
/* redraw the bars of these days; a focused block keeps the focus */
function plPaintDays(days) {
  const a = document.activeElement,
    inBar = !!a?.closest?.("#plList .plBar");
  const keep = inBar && (a.dataset.ev ? `[data-ev="${CSS.escape(a.dataset.ev)}"]` : "[data-sel]");
  for (const k of days) {
    const row = plRow(k);
    if (!row) continue;
    row.querySelector(".plBar").innerHTML = plBarHtml(parse(k));
  }
  if (keep && !a.isConnected) $("plList").querySelector(keep)?.focus({ preventScroll: true });
}
function plFreeCells() {
  for (const row of $("plList").querySelectorAll("[data-day]"))
    plSet(row.querySelector(".plF"), plFreeHtml(parse(row.dataset.day)));
}
/* the days that show a moved appointment or the new block */
function plMarks() {
  const out = new Set();
  for (const id of [...pl.man.keys(), ...pl.auto.keys()]) {
    const b = pl.byId.get(id);
    if (!b) continue;
    out.add(ymd(new Date(b.s)));
    out.add(ymd(new Date(plPos(id))));
  }
  if (pl.slot) for (let d = new Date(pl.slot[0]); +d < pl.slot[1]; d = addDays(d, 1)) out.add(ymd(d));
  if (pl.slot) out.add(ymd(new Date(pl.slot[1] - 1)));
  return out;
}
function plNextRow() {
  if (pl.version < 0) return;
  const at = pl.slot?.[0];
  const html = plSuggestions(plLen())
    .map(
      (s) =>
        `<button type="button" class="sug${+s[0] === at ? " on" : ""}" ` +
        `data-plpick="${+s[0]}">${plDmy(s[0])} ${hm(s[0])}${dayWindow(s[0]).work ? "" : " · day off"}</button>`,
    )
    .join("");
  plSet($("plNext"), "<span>Next free</span>" + (html || "<em>No free time in this range</em>"));
}

/* ----- the new block, and making room for it ----- */
/* flexible appointments under the new block move to their next free time before their own deadline */
function plMakeRoom() {
  pl.auto = new Map();
  pl.stuck = [];
  if (!pl.slot) return;
  const [s, e] = pl.slot,
    hit = new Map();
  for (let d = new Date(new Date(s).setHours(0, 0, 0, 0)); +d < e; d = addDays(d, 1))
    for (const b of plDayBlocks(ymd(d), true))
      if (b.flex && b.id !== pl.drag?.id && b.s < e && b.e > s) hit.set(b.id, b);
  if (!hit.size) return;
  const cands = [...hit.values()].map((b) => ({
    ...movInfo(b.ev, b.cat),
    ev: b.ev,
    cat: b.cat,
    s: new Date(b.s),
    e: new Date(b.e),
  }));
  const busy = pl.blocks.map((b) => {
    const at = pl.man.get(b.id) ?? b.s;
    return [new Date(at), new Date(at + b.e - b.s), b.ev];
  });
  planMoves(cands, busy, [[new Date(s), new Date(e)]], pl.feed.to);
  for (const c of cands)
    if (c.slot) pl.auto.set(c.ev.id, +c.slot[0]);
    else pl.stuck.push(c);
}
/* bring the list in step with the fields */
function plSync(val) {
  if (!pl || pl.version < 0) return;
  const key = [val.ready, val.startMs, val.endMs, plLen(), pl.drag?.id].join();
  if (key === pl.key) return;
  pl.key = key;
  pl.slot = val.ready ? [val.startMs, val.endMs] : null;
  const before = pl.marks;
  plMakeRoom();
  pl.marks = plMarks();
  pl.free.clear();
  plPaintDays(new Set([...before, ...pl.marks]));
  plFreeCells();
  plNextRow();
  plFoot(val);
}
/* after a change that did not go through the fields */
function plChanged() {
  pl.key = "";
  pl.api.refresh();
  const v = pl.api.read();
  plSync(v);
  plFoot(v);
}
function plTyped(val) {
  plSync(val);
  plFoot(val);
  if (val.date !== pl.lastDate) {
    pl.lastDate = val.date;
    plShow(val.date);
  }
}
/* put the new block there: date and start are set, the length stays */
function plPlace(ms) {
  const d = new Date(ms),
    st = pl.st;
  st.date = ymd(d);
  st.src.date = "user";
  st.v.s = d.getHours() * 60 + d.getMinutes();
  st.src.s = "user";
  st.raw = {};
  if (st.src.e === "user") {
    st.src.e = "";
    if (st.src.d === "calc") st.src.d = "user";
  }
  if (st.src.d !== "user" && !pl.minutes) {
    st.v.d = 60;
    st.src.d = "user";
  }
  pl.lastDate = st.date;
  plChanged();
}
function plFirstPick(o) {
  if (o.at) plPlace(+new Date(o.at));
  else if (o.day) {
    const d = parse(o.day),
      s = plFree(d, plLen(), true) || [d > today() ? dayWindow(d).a : new Date()];
    plPlace(Math.ceil(+s[0] / 9e5) * 9e5);
  } else if (pl.after) {
    const s = plSuggestions(plLen())[0];
    if (s) plPlace(+s[0]);
  }
  if (pl.st.date) plShow(pl.st.date);
}
/* bring a day into view; load up to it first if needed */
function plShow(k) {
  if (!k || pl.version < 0) return;
  const d = parse(k);
  if (d < today() || d >= addMonths(today(), 60)) return;
  if (d >= plShownTo()) {
    const i = PL_STEPS.findIndex((n) => addMonths(today(), n) > d);
    if (i >= 0) pl.step = i;
    else {
      pl.step = PL_STEPS.length - 1;
      pl.extra = addDays(d, 7);
    }
    pl.goto = k;
    return plExtend();
  }
  const row = plRow(k),
    list = $("plList");
  if (!row) {
    pl.goto = k;
    return;
  }
  pl.goto = "";
  if (row.offsetTop < list.scrollTop + 40 || row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
    list.scrollTop = row.offsetTop - list.clientHeight / 3;
}
function plExtend() {
  const me = pl;
  plFill();
  me.feed
    .load(plShownTo())
    .then(() => {
      if (pl === me) plLoaded();
    })
    .catch((e) => {
      if (pl !== me) return;
      console.error(e);
      plError(e?.code ? errText(e) : "Those days could not be loaded.");
      $("plList").querySelector(".plLoad")?.remove();
    });
}
/* new days have arrived */
function plLoaded() {
  plIndex();
  plFill();
  pl.api.refresh();
  plSync(pl.api.read());
  plNextRow();
  if (pl.goto) plShow(pl.goto);
}
function plError(text) {
  const p = $("plErr");
  if (p) {
    p.textContent = text;
    p.hidden = !text;
  }
}

/* ----- the line under the fields, the description line, the footer ----- */
const plName = (ev) => ev.summary || "Appointment";
const plDueDay = (c) =>
  c.deadline ? plDmy(c.tasks.length && c.tasks[0].time ? c.deadline : addDays(c.deadline, -1)) : "";
/* appointments that end up somewhere else: {block,at} */
function plMoved() {
  return [...new Set([...pl.man.keys(), ...pl.auto.keys()])]
    .map((id) => ({ block: pl.byId.get(id), at: plPos(id) }))
    .filter((m) => m.block && m.at !== m.block.s);
}
function plMoveText(m) {
  const info = movInfo(m.block.ev, m.block.cat),
    at = new Date(m.at),
    due = info.deadline;
  const near = due && due - at <= 4 * 864e5;
  return `“${plName(m.block.ev)}” moves to ${plDmy(at)} ${hm(at)}${near ? " (due " + plDueDay(info) + ")" : ""}`;
}
/* what stands in the way, or is too late */
function plProblem(val) {
  const due = plDue();
  if (val.startMs < Date.now()) return "This start is in the past.";
  if (due && val.endMs > due) return `Ends after the deadline, ${plDmy(due)} ${hm(due)}.`;
  const c = pl.stuck[0];
  if (c) return `“${plName(c.ev)}” stays: no free time before its deadline${c.deadline ? ", " + plDueDay(c) : ""}.`;
  const hit = plOverlaps(val.startMs, val.endMs);
  if (hit.length) return `Overlaps with the fixed appointment “${plName(hit[0].ev)}”.`;
  const late = plMoved().find((m) => {
    const d = movInfo(m.block.ev, m.block.cat).deadline;
    return d && m.at + m.block.e - m.block.s > d;
  });
  return late ? `“${plName(late.block.ev)}” would be after its deadline.` : "";
}
function plOverlaps(s, e) {
  const out = new Map();
  for (let d = new Date(new Date(s).setHours(0, 0, 0, 0)); +d < e; d = addDays(d, 1))
    for (const b of plDayBlocks(ymd(d))) if (!b.flex && b.s < e && b.e > s) out.set(b.id, b);
  return [...out.values()];
}
function plMessage(val) {
  if (pl.version < 0) return { text: "Loading your calendar …" };
  if (val.date && parse(val.date) >= pl.feed.to) return { text: "Loading that day …" };
  const bad = plProblem(val);
  if (bad) return { warn: true, text: bad };
  const moved = plMoved();
  if (moved.length) {
    const more = moved.length > 2 ? ` · and ${moved.length - 2} more` : "";
    return { text: moved.slice(0, 2).map(plMoveText).join(" · ") + more + "." };
  }
  const due = plDue();
  if (!due) return { text: "This time is free." };
  const n = Math.round((parse(pl.task.due) - new Date(val.startMs).setHours(0, 0, 0, 0)) / 864e5);
  return { text: n ? `Free, ${n} day${n === 1 ? "" : "s"} before the deadline.` : "Free, on the day of the deadline." };
}
/* first line of the task's note, or of the event's description */
function plNote(b) {
  const task = movInfo(b.ev, b.cat).tasks.find((t) => t.note);
  const raw =
    task?.note ||
    String(b.ev.description || "")
      .replace(APPMARK, "")
      .replace(/<br\s*\/?>|<\/p>/gi, "\n")
      .replace(/<[^>]*>/g, "");
  return (
    raw
      .split("\n")
      .map((x) => x.trim())
      .find(Boolean) || ""
  );
}
const PL_LEGEND =
  '<div><i class="plKey plB"></i>fixed<i class="plKey plB fx"></i>flexible, can move' +
  '<i class="plKey plB fx mv"></i>will move<i class="plKey plSel"></i>new block</div>' +
  "<div>Point at a block, or Tab to it, to see its description.</div>";
function plInfoHtml(id) {
  const x = id && pl.byId?.get(id);
  if (!x) return PL_LEGEND;
  const at = plPos(id) ?? x.s,
    s = new Date(at),
    e = new Date(at + x.e - x.s),
    info = movInfo(x.ev, x.cat);
  const kind = x.flex ? "flexible" + (info.deadline ? ", due " + plDueDay(info) : "") : "fixed";
  return (
    `<div><b>${esc(plName(x.ev))}</b> · ${plDmy(s)} ${hm(s)}–${hm(e)} · ${esc(kind)}</div>` +
    `<div>${esc(plNote(x) || "No description")}</div>`
  );
}
function plInfo(id) {
  pl.hover = id;
  for (const el of $("plList").querySelectorAll(".plB[data-ev]")) el.classList.toggle("hov", el.dataset.ev === id);
  plSet($("plInfo"), plInfoHtml(id));
}
function plOkLabel() {
  const n = plMoved().length;
  if (pl.onSave) return "Save";
  if (!pl.task.plan) return n ? "Add and move " + n : "Add to calendar";
  return n ? `Move block and ${n} more` : "Move block";
}
function plFoot(val) {
  const a = val.ready ? new Date(val.startMs) : null;
  const where = pl.onSave ? pl.where : `Google calendar “${pl.task.cat}”`;
  $("plSum").textContent = a ? `${plDate(a)}, ${hm(a)}–${hmMs(val.endMs)} · ${where}` : "No time chosen yet";
  $("pOk").disabled = !val.ready || pl.saving;
  $("pOk").textContent = pl.saving ? "Saving …" : plOkLabel();
}

/* ----- saving, and one Undo for all of it ----- */
async function plBook(it, a, b) {
  const warn = [],
    before = bare(it),
    old = it.plan ? { ...it.plan } : null;
  const plan = await placeBlock(it, a, b, undefined, warn);
  const data = bare(it);
  data.plan = plan;
  delete data.planGone;
  delete data.lastPlan;
  if (!(await put(it.id, data))) throw { message: await dropBlock(plan, it.plan), said: true };
  return { it, before, after: data, old, plan, warn };
}
async function plMoveEvent(m, at) {
  const a = new Date(at),
    b = new Date(at + m.block.e - m.block.s),
    cal = calFor(calIds, m.block.cat);
  await mcp.callTool(GC, "update_event", { eventId: m.block.id, calendarId: cal, startTime: iso(a), endTime: iso(b) });
  return linkTimes(m.block.id, a, b);
}
/* moves each one; returns those that moved and what has to be said about the others */
async function plMoveAll(moves) {
  const done = [],
    said = [];
  for (const m of moves) {
    const name = plName(m.block.ev);
    try {
      if (!(await plMoveEvent(m, m.at))) said.push(`The task of “${name}” could not be updated.`);
      done.push(m);
    } catch (e) {
      console.error(e);
      said.push(`Could not move “${name}”, it stays where it was.`);
    }
  }
  return { done, said };
}
async function plUnbook({ it, before, after, old, plan }) {
  if (old) {
    const np = await placeBlock({ ...it, plan }, parseDT(old.start), parseDT(old.end));
    return putBack(it.id, after, { ...before, plan: np });
  }
  if (!(await putBack(it.id, after, before))) return false;
  await mcp.callTool(GC, "delete_event", { eventId: plan.eventId, calendarId: plan.calId, notificationLevel: "NONE" });
  return true;
}
async function plUndo(booked, done) {
  const left = [];
  try {
    if (!(await plUnbook(booked))) left.push(booked.it.title);
  } catch (e) {
    console.error(e);
    left.push(booked.it.title);
  }
  for (const m of [...done].reverse()) {
    try {
      if (!(await plMoveEvent(m, m.block.s))) left.push(plName(m.block.ev));
    } catch (e) {
      console.error(e);
      left.push(plName(m.block.ev));
    }
  }
  await refreshCalendar();
  if (left.length) toast("Undo failed for “" + left.join("”, “") + "”. Please check Google Calendar.", null, 10000);
}
function plSavedText(booked, a, done, said, over) {
  const moved = done.map((m) => `“${plName(m.block.ev)}” to ${plDmy(new Date(m.at))} ${hmMs(m.at)}`);
  return (
    "Scheduled: " +
    booked.it.title +
    ", " +
    dshort(a) +
    " " +
    hm(a) +
    (moved.length ? " · moved " + moved.join(", ") : "") +
    (over ? " · overlaps “" + over + "”" : "") +
    warnTxt([...booked.warn, ...said])
  );
}
async function plSave() {
  const me = pl,
    val = me.api.read();
  const it = items.get(me.task.id) || me.task,
    a = new Date(val.startMs),
    b = new Date(val.endMs);
  const moves = plMoved(),
    over = plOverlaps(val.startMs, val.endMs)[0];
  me.saving = true;
  plError("");
  plFoot(val);
  try {
    if (me.onSave) {
      await me.onSave({ start: a, end: b, task: it });
      $("pdlg").close();
      return;
    }
    const booked = await plBook(it, a, b),
      { done, said } = await plMoveAll(moves);
    await refreshCalendar();
    $("pdlg").close();
    const text = plSavedText(booked, a, done, said, over && plName(over.ev));
    toast(text, () => plUndo(booked, done), said.length || booked.warn.length ? 12000 : 9000);
  } catch (e) {
    console.error(e);
    me.saving = false;
    if (pl !== me) return toast("Scheduling failed: " + (e?.message || e), null, 10000);
    plFoot(val);
    const check = e?.said || me.onSave ? "" : " Please check Google Calendar before trying again.";
    plError((e?.code ? errText(e) : e?.message || "Adding failed.") + check);
  }
}

/* ----- mouse and keyboard ----- */
function plAt(bar, clientX) {
  const r = bar.getBoundingClientRect(),
    [p0, p1] = plScale();
  return (p0 + ((clientX - r.left) / r.width) * (p1 - p0)) * 60;
}
const plSnap = (m) => Math.max(0, Math.min(1425, Math.round(m / 15) * 15));
const plTime = (k, min) => parse(k).setHours(0, min);
function plHandMove(id, at) {
  pl.man.set(id, Math.max(at, Math.ceil(Date.now() / 9e5) * 9e5));
  plChanged();
  plInfo(id);
}
function plClick(e) {
  if (!pl) return;
  const pick = e.target.closest("[data-plpick]");
  if (pick) {
    plPlace(+pick.dataset.plpick);
    return plShow(pl.st.date);
  }
  const more = e.target.closest("[data-plmore]");
  if (more) {
    pl.step = +more.dataset.plmore;
    return plExtend();
  }
  const bar = e.target.closest(".plBar");
  if (!bar || e.target.closest(".plSel") || !e.detail || Date.now() - pl.dragged < 80) return;
  plPlace(plTime(bar.parentElement.dataset.day, plSnap(plAt(bar, e.clientX))));
}
function plDown(e) {
  const bar = e.target.closest(".plBar"),
    h = e.target.closest(".plSel,.plB.fx");
  if (!pl || !bar || !h || e.button) return;
  const id = h.dataset.ev || "",
    b = id && plDayBlocks(bar.parentElement.dataset.day).find((x) => x.id === id);
  const startMin = id ? plMin(parse(bar.parentElement.dataset.day), b.s) : pl.st.v.s;
  const size = !id && h.getBoundingClientRect().right - e.clientX < 10;
  pl.drag = {
    id,
    bar: bar.getBoundingClientRect(),
    off: plAt(bar, e.clientX) - startMin,
    size,
    x0: e.clientX,
    y0: e.clientY,
    on: false,
    left: bar.getBoundingClientRect().left,
    width: bar.getBoundingClientRect().width,
    last: "",
  };
}
/* minutes of the day under the pointer */
function plDragMin(d, x) {
  const [p0, p1] = plScale();
  return (p0 + ((x - d.left) / d.width) * (p1 - p0)) * 60;
}
function plDragTo(d, e) {
  const list = $("plList"),
    R = list.getBoundingClientRect();
  if (e.clientY < R.top + 45) list.scrollTop -= 9;
  else if (e.clientY > R.bottom - 20) list.scrollTop += 9;
  const row = document.elementFromPoint(d.left + 4, e.clientY)?.closest("[data-day]");
  if (d.size) {
    const len = Math.max(15, Math.round((plDragMin(d, e.clientX) - pl.st.v.s) / 15) * 15),
      st = pl.st;
    st.v.d = len;
    st.src.d = "user";
    st.src.e = "";
    return plChanged();
  }
  if (!row) return;
  const at = plTime(row.dataset.day, plSnap(plDragMin(d, e.clientX) - d.off));
  if (d.last === at) return;
  d.last = at;
  if (d.id) plHandMove(d.id, at);
  else plPlace(at);
}
function plMove(e) {
  const d = pl?.drag;
  if (!d) {
    const id = e.target.closest?.("[data-ev]")?.dataset.ev || "";
    if (pl && id !== pl.hover) plInfo(id);
    return;
  }
  if (!d.on) {
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 4) return;
    d.on = true;
    $("pBody").setPointerCapture(e.pointerId);
  }
  plDragTo(d, e);
}
function plUp() {
  const d = pl?.drag;
  if (!d) return;
  pl.drag = null;
  if (d.on) {
    pl.dragged = Date.now();
    plChanged();
  }
}
/* arrow keys on the new block or a flexible one: 15 minutes (Shift: 5) sideways, a day up and down */
function plKey(e) {
  const el = e.target.closest?.(".plSel,.plB.fx");
  const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
  if (!pl || !el || !step) return;
  e.preventDefault();
  const id = el.dataset.ev || "",
    b = id && pl.byId.get(id),
    from = new Date(id ? (plPos(id) ?? b.s) : pl.slot[0]);
  const to = addDays(from, step[0]);
  to.setMinutes(to.getMinutes() + step[1] * (e.shiftKey ? 5 : 15));
  const at = Math.max(+to, Math.ceil(Date.now() / 9e5) * 9e5);
  if (id) plHandMove(id, at);
  else plPlace(at);
  const k = ymd(new Date(at));
  plShow(k);
  plRow(k)
    ?.querySelector(id ? `[data-ev="${CSS.escape(id)}"]` : "[data-sel]")
    ?.focus({ preventScroll: true });
}
$("pBody").addEventListener("click", plClick);
$("pBody").addEventListener("pointerdown", plDown);
$("pBody").addEventListener("pointermove", plMove);
$("pBody").addEventListener("pointerup", plUp);
$("pBody").addEventListener("pointercancel", plUp);
$("pBody").addEventListener("keydown", plKey);
$("pBody").addEventListener("focusin", (e) => {
  if (pl && e.target.dataset?.ev) plInfo(e.target.dataset.ev);
});
$("pBody").addEventListener("pointerleave", () => {
  if (pl && !pl.drag && pl.hover) plInfo("");
});
$("pCancel").addEventListener("click", () => $("pdlg").close());
$("pdlg").addEventListener("close", () => {
  if (!$("pdlg").open) pl = null;
}); // the event comes late: a new one may be open
$("pf").addEventListener("submit", (e) => {
  e.preventDefault();
  if (pl && !pl.saving && pl.api.read().ready) plSave();
});
