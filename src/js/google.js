// ---------- Google Calendar ----------
const GC = "Google Calendar";
let mcp = null,
  calIds = null,
  calErr = "",
  calBusy = false,
  evs = {},
  tevs = {},
  tWatch = [],
  tKey = "",
  watches = [],
  anchor = today(),
  calStarted = false,
  rangeKey = "",
  /* when all calendars were last read without an error, 0 = not yet */
  calReadAt = 0;
/* calendar → its error. One calendar that answers says nothing about the others */
const calFails = new Map();
if (location.protocol === "file:")
  window.__dbg = {
    setEvs: (v) => {
      evs = v;
    },
    render: () => renderTime(),
  }; /* local test hook only */
const iso = (d) => ymd(d) + "T" + hm(d) + ":00";
const mondayOf = (d) => addDays(d, -((d.getDay() + 6) % 7));
/* on Sat/Sun the current week view rolls: today + the next 6 days, so Monday is in sight */
const weekStart = (d) => {
  const t = today(),
    wd = t.getDay();
  return (wd === 6 || wd === 0) && ymd(mondayOf(d)) === ymd(mondayOf(t)) ? t : mondayOf(d);
};
const inView = (t) => {
  const [a, b] = rangeNow();
  return t >= a && t < b;
};
function rangeNow() {
  if (tab === "life") return lfRange();
  if (wsIsPage()) return [mondayOf(today()), addDays(mondayOf(today()), 14)];
  if (tab === "time") {
    const d = new Date(tlDayD || today());
    d.setHours(0, 0, 0, 0);
    return [d, addDays(d, 1)];
  }
  if (calMode === "month" && tab !== "plan") {
    const f = new Date(anchor.getFullYear(), anchor.getMonth(), 1),
      s = mondayOf(f);
    return [s, addDays(s, 42)];
  }
  if (isPhone() && gridView()) {
    const a = new Date(anchor);
    a.setHours(0, 0, 0, 0);
    return [a, addDays(a, 3)];
  }
  const m = weekStart(anchor);
  return [m, addDays(m, 7)];
}
function errText(e) {
  const c = e && e.code;
  if (c === "needs_reauth") return "Google Calendar needs to be reconnected: claude.ai → Settings → Connectors.";
  if (c === "server_not_connected" || c === "selection_required")
    return "Google Calendar is not connected. Connect it in claude.ai → Settings → Connectors.";
  if (c === "approval_required" || c === "not_in_manifest" || c === "consent_required")
    return "Access to your Google Calendar has not been allowed yet.";
  if (c === "blocked_by_policy") return "This calendar access is not available here.";
  if (c === "server_unavailable" || c === "upstream_error") return "Google Calendar is not reachable right now.";
  if (c === "not_granted" || c === "capability_disabled" || c === "held_export")
    return "Calendar is not available in this view. Open the page in Claude.";
  return "Calendar error: " + ((e && e.message) || "unknown");
}
async function getCalIds() {
  if (calIds) return calIds;
  mcp = mcp || (await dmMcp(window.claude?.use?.("mcp") ?? null));
  if (!mcp) throw { code: "not_granted" };
  const r = await mcp.callTool(GC, "list_calendars", {}, { cache: { staleTime: 300000, gcTime: 600000 } });
  const ids = {};
  for (const c of r.payload?.calendars || []) {
    const n = (c.summaryOverride || c.summary || "").trim();
    const k = CATS.find((x) => x.toLowerCase() === n.toLowerCase());
    if (k && typeof c.id === "string") ids[k] = c.id;
  }
  /* fallback calendar IDs per category; a private copy adds its own in private.js */
  const KNOWN = { Privat: "primary", ...PRIVATE.calendars };
  for (const k of CATS) if (!ids[k] && KNOWN[k]) ids[k] = KNOWN[k];
  calIds = ids;
  return ids; /* a calendar that was not found is not in the list */
}
/* where a block of this category goes. Only Privat may fall back to the main calendar (see KNOWN). */
function calFor(ids, cat) {
  if (!ids[cat]) throw { message: "Calendar “" + cat + "” not found in Google. No block was created.", said: true };
  return ids[cat];
}
/* every list_events read goes through here: follows nextPageToken. first = a page already received. */
async function readEvents(args, first, opts) {
  const read = async (a) => (await mcp.callTool(GC, "list_events", a, opts))?.payload;
  let page = first || (await read(args));
  const out = [...(page?.events || [])];
  for (let n = 0; page?.nextPageToken; n++) {
    if (n >= 40) throw { message: "Too many events to read." };
    page = await read({ ...args, pageToken: page.nextPageToken });
    out.push(...(page?.events || []));
  }
  return dmEvents(args, out);
}
async function startCal() {
  if (calStarted && !calErr) {
    watchRange();
    return;
  }
  calStarted = true;
  calErr = "";
  calBusy = true;
  render();
  try {
    await getCalIds();
    rangeKey = "";
    watchRange();
  } catch (e) {
    calErr = errText(e);
    calBusy = false;
    render();
  }
}
const WATCH_OPTS = { cache: { staleTime: 60000, gcTime: 600000 }, refetchInterval: 300000 };
/* a watched list_events read with all its pages; only the newest answer counts */
function watchEvents(args, onList, onError) {
  let seq = 0;
  const stop = mcp.watchTool(
    GC,
    "list_events",
    args,
    (ev) => {
      const mine = ++seq;
      if (ev.type !== "data") return onError(ev.error);
      readEvents(args, ev.result?.payload).then(
        (list) => {
          if (mine === seq) onList(list);
        },
        (x) => {
          if (mine === seq) onError(x);
        },
      );
    },
    WATCH_OPTS,
  );
  return () => {
    seq++;
    stop();
  };
}
const rangeArgs = (cat, from, to) => ({
  calendarId: calIds[cat],
  startTime: iso(from),
  endTime: iso(to),
  orderBy: "startTime",
  pageSize: 250,
});
function watchToday() {
  const t = today(),
    tk = ymd(t);
  if (tKey === tk) return;
  tKey = tk;
  tWatch.forEach((u) => u());
  tWatch = [];
  tevs = {};
  for (const cat of Object.keys(calIds))
    tWatch.push(
      watchEvents(
        rangeArgs(cat, t, addDays(t, 1)),
        (list) => {
          tevs[cat] = list;
          refresh();
        },
        (e) => console.error(e),
      ),
    );
}
function watchRange() {
  if (!calIds || !mcp) return;
  watchToday();
  const [s, e] = rangeNow(),
    key = iso(s) + iso(e);
  if (key === rangeKey) return;
  rangeKey = key;
  watches.forEach((u) => u());
  watches = [];
  evs = {};
  calFails.clear();
  calErr = "";
  calBusy = true;
  const done = () => {
    calErr = [...calFails.values()][0] || "";
    if (!calErr && lfCalReady()) calReadAt = Date.now();
    calBusy = Object.keys(calIds).some((k) => !evs[k]) && !calErr;
    refresh();
  };
  for (const cat of Object.keys(calIds)) {
    watches.push(
      watchEvents(
        rangeArgs(cat, s, e),
        (list) => {
          evs[cat] = list;
          calFails.delete(cat);
          setTimeout(reconcile, 0);
          done();
        },
        (error) => {
          if (
            [
              "needs_reauth",
              "server_not_connected",
              "blocked_by_policy",
              "approval_required",
              "not_in_manifest",
              "consent_required",
            ].includes(error?.code)
          )
            evs[cat] = [];
          calFails.set(cat, errText(error));
          done();
        },
      ),
    );
  }
}
/* read block changes made in Google back into the tasks */
const recDone = new Set(),
  recLast = new Map();
let verified = false;
/* the plan of each task and the calendar list it was last compared with. A block moved on another device can arrive
   before the calendar does: a list read before the move says nothing about it and must not move the block back */
const recSeen = new Map();
function listOlder(it, list) {
  const key = it.plan.eventId + it.plan.start + it.plan.end,
    seen = recSeen.get(it.id);
  if (seen && seen.key !== key && seen.list === list) return true;
  recSeen.set(it.id, { key, list });
  return false;
}
function applyLive(it, ev) {
  const p = it.plan;
  if (!p || it.plan.eventId !== ev.id) return;
  if (ev.status === "cancelled") {
    return markGone(it);
  }
  if (!ev.start?.dateTime || !ev.end?.dateTime) return;
  const ns = pKey(new Date(ev.start.dateTime)),
    ne = pKey(new Date(ev.end.dateTime));
  if (ns === p.start && ne === p.end) {
    recLast.delete(it.id);
    return;
  }
  /* only the last time written is remembered, so that a block moved back and forth is followed each time */
  if (recLast.get(it.id) !== ns + ne) {
    recLast.set(it.id, ns + ne);
    patch(it.id, { plan: { ...p, start: ns, end: ne } }).then((ok) => {
      if (!ok) recLast.delete(it.id);
    });
  }
}
function markGone(it) {
  const note = it.id + it.plan.eventId + "gone";
  if (recDone.has(note)) return;
  recDone.add(note);
  const d = bare(it);
  d.lastPlan = d.plan;
  delete d.plan;
  d.planGone = true;
  put(it.id, d).then((ok) => {
    if (!ok) recDone.delete(note);
  });
}
const chkNote = (it, p) => it.id + "chk" + p.eventId + p.start;
async function checkOne(it) {
  const p = it.plan;
  /* unclear answer (empty, or a failed call): forget the note, so the next refresh asks again */
  const again = () => recDone.delete(chkNote(it, p));
  /* the app may have moved the block while Google was answering: then the answer is about an old event */
  const current = () => {
    const c = items.get(it.id);
    return c?.plan?.eventId === p.eventId && c.plan.calId === p.calId ? c : null;
  };
  try {
    const r = await mcp.callTool(
      GC,
      "get_event",
      { eventId: p.eventId, calendarId: p.calId },
      { cache: { staleTime: 60000, gcTime: 300000 } },
    );
    const ev = r?.payload?.event || r?.payload,
      now = current();
    if (!now) return;
    if (ev && (ev.id || ev.status === "cancelled")) applyLive(now, { id: p.eventId, ...ev });
    else again();
  } catch (e) {
    const now = current();
    if (!now || !goneErr(e)) return again();
    markGone(now);
  }
}
function reconcile() {
  if (!loaded || !calIds || !mcp || calErr) return;
  /* by calendar and id: an invitation can have the same id in two calendars */
  const [s, e] = rangeNow(),
    byId = new Map();
  for (const [cat, l] of Object.entries(evs))
    for (const ev of l || []) if (ev?.id) byId.set(calIds[cat] + "|" + ev.id, { ev, list: l });
  const ready = Object.keys(calIds).every((k) => evs[k]);
  const toCheck = [];
  for (const it of items.values()) {
    const p = it.plan;
    if (it.done || !p?.eventId || !p.calId) continue;
    const live = byId.get(p.calId + "|" + p.eventId);
    if (live) {
      if (!listOlder(it, live.list)) applyLive(it, live.ev);
      continue;
    }
    const ps = parseDT(p.start);
    if (ready && ps >= s && ps < e) toCheck.push(it);
    else if (!verified && parseDT(p.end) >= addDays(today(), -1)) toCheck.push(it);
  }
  verified = true;
  (async () => {
    for (const it of toCheck) {
      if (!it.plan) continue;
      const note = chkNote(it, it.plan);
      if (recDone.has(note)) continue;
      recDone.add(note);
      await checkOne(it);
    }
  })();
}
/* every calendar has been read for the shown days and none reports an error */
const lfCalReady = () => !!calIds && !calErr && Object.keys(calIds).length > 0 && Object.keys(calIds).every((k) => evs[k]);
const evStart = (ev) =>
  ev.start?.dateTime ? new Date(ev.start.dateTime) : ev.start?.date ? parse(ev.start.date) : null;
const evEnd = (ev) => (ev.end?.dateTime ? new Date(ev.end.dateTime) : ev.end?.date ? parse(ev.end.date) : null);
/* deadline markers ("DEADLINE: X") disappear once the matching task is done  */
const dlNorm = (t) =>
  String(t || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function dlDone(ev, s) {
  const m = /^\s*(?:deadline|frist|abgabe)\s*[:\-–]\s*(.+)$/i.exec(ev.summary || "");
  if (!m) return false;
  const n = dlNorm(m[1]);
  if (n.length < 3) return false;
  const d = ymd(s);
  const hit = [...items.values()].filter((it) => {
    const t = dlNorm(it.title);
    if (!t || !(t.includes(n) || n.includes(t))) return false;
    if (!it.due) return true;
    return Math.abs((parse(it.due) - parse(d)) / 864e5) <= 3;
  });
  return hit.length > 0 && hit.every((it) => it.done);
}
function allEvents(filter = true) {
  const all = [];
  const seen = new Set(),
    src = Object.keys(tevs).length ? [...Object.entries(evs), ...Object.entries(tevs)] : Object.entries(evs);
  for (const [cat, list] of src) {
    if (filter && st.cat !== "all" && st.cat !== cat) continue;
    for (const ev of list) {
      if (ev?.id) {
        if (seen.has(cat + ev.id)) continue;
        seen.add(cat + ev.id);
      }
      if (!ev || ev.status === "cancelled") continue;
      const s = evStart(ev);
      if (s) all.push({ cat, ev, s, end: evEnd(ev) || s, allDay: !ev.start?.dateTime, dld: dlDone(ev, s) });
    }
  }
  return all;
}
function dayEvents(all, d) {
  const k = ymd(d),
    nd = addDays(d, 1);
  return all
    .filter((x) => (x.allDay ? x.s < nd && x.end > d : ymd(x.s) === k || (x.s < d && x.end > d)))
    .sort((a, b) => b.allDay - a.allDay || a.s - b.s);
}
function dayLoad(all, d) {
  const nd = addDays(d, 1),
    iv = [];
  for (const x of dayEvents(all, d))
    if (!x.allDay && !x.dld && x.ev.transparency !== "transparent" && !isBlk(x.ev))
      iv.push([Math.max(+x.s, +d), Math.min(+x.end, +nd)]);
  iv.sort((a, b) => a[0] - b[0]);
  let m = 0,
    cs = 0,
    ce = 0;
  for (const [a, b] of iv) {
    if (a >= ce) {
      m += ce - cs;
      cs = a;
      ce = b;
    } else if (b > ce) ce = b;
  }
  m += ce - cs;
  return m / 6e4;
}
function evHtml(x) {
  const ev = x.ev;
  const tm = x.allDay ? "all day" : hm(x.s) + "–" + hm(x.end);
  const body = `<div class="t">${esc(ev.summary || "(no title)")}</div><div class="meta"><span class="cat"><span class="dot d-${esc(x.cat)}"></span>${esc(x.cat)}</span>${ev.location ? `<span>${esc(ev.location)}</span>` : ""}</div>`;
  const tasks = [...items.values()].filter(
    (it) => it.plan?.eventId && it.plan.eventId === ev.id && liveSubs(it).length,
  );
  const sd = tasks.reduce((n, it) => n + liveSubs(it).filter(subDone).length, 0),
    sa = tasks.reduce((n, it) => n + liveSubs(it).length, 0);
  const prog = sa
    ? `<div class="prog"><i><b style="width:${Math.round((sd / sa) * 100)}%"></b></i>${sd} of ${sa}</div>`
    : "";
  const eb = ev.id
    ? `<button type="button" class="pedit" data-editev="${esc(ev.id)}" data-editcat="${esc(x.cat)}" aria-label="Edit ${esc(ev.summary || "event")}" title="Edit">✎</button>`
    : "";
  return `<li class="ev c-${esc(x.cat)}">${eb}<span class="tm">${esc(tm)}</span><div class="evb" role="button" tabindex="0" data-e1="${esc(ev.id || "")}" data-c1="${esc(x.cat)}">${body}</div>${prog}</li>`;
}
/* the app sends times without a zone (B21): say so where the calendar's state is shown */
function tzNote() {
  const [s, e] = rangeNow(),
    now = Date.now();
  if (!tlZoneDiffers(now, now, "Europe/Vienna") && !tlZoneDiffers(+s, +e, "Europe/Vienna")) return "";
  return (
    '<p class="calnote tznote">This device is not on Vienna time. Times are shown in its own time zone ' +
    "and can be off in Google Calendar.</p>"
  );
}
