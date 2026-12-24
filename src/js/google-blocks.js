const evIdOf = (r) => r?.payload?.id || r?.payload?.event?.id || "";
/* ---------- one way to create an event, never twice ----
   An answer can get lost after Google has made the event. So every try is noted before it is sent; when it fails without
   a clear no, Google is asked whether the event is there, right away and again before the next try, also after a reload.
   Two calls for the same event at the same time are one call. → the answer of create_event */
const CREATE_NO = new Set([
  ...["needs_reauth", "server_not_connected", "selection_required", "approval_required", "consent_required"],
  ...["not_in_manifest", "blocked_by_policy", "not_granted", "capability_disabled", "held_export", "unknown_tool"],
]);
const CREATE_KEY = "todo-creating";
const creating = new Map();
/* {key: {at, known: ids of equal events that were there before}}; a day is enough */
let createTries = {};
try {
  createTries = JSON.parse(localStorage.getItem(CREATE_KEY) || "{}") || {};
} catch {
  /* not readable: then only this window remembers its tries */
}
function createNote(key, value) {
  if (value) createTries[key] = value;
  else delete createTries[key];
  for (const [k, x] of Object.entries(createTries)) if (!(x?.at > Date.now() - 864e5)) delete createTries[k];
  try {
    localStorage.setItem(CREATE_KEY, JSON.stringify(createTries));
  } catch (e) {
    console.warn("the try is only remembered in this window", e);
  }
}
function createKeyOf(inp) {
  let h = 0;
  for (const c of [inp.calendarId, inp.summary, inp.startTime, inp.endTime].join("|"))
    h = (Math.imul(h, 31) + c.codePointAt(0)) | 0;
  return (h >>> 0).toString(36) + "-" + inp.startTime;
}
const sameEvent = (ev, inp) =>
  !!ev?.id &&
  ev.status !== "cancelled" &&
  (ev.summary || "") === inp.summary &&
  +evStart(ev) === +parseDT(inp.startTime) &&
  +evEnd(ev) === +parseDT(inp.endTime);
/* the id of the event an earlier try made, "" when there is none; throws when the calendar cannot be read */
async function createdBefore(inp, tried) {
  const list = await readEvents({
    ...{ calendarId: inp.calendarId, startTime: inp.startTime, endTime: inp.endTime },
    ...{ orderBy: "startTime", pageSize: 250 },
  });
  const linked = new Set([...items.values()].map((it) => it.plan?.eventId));
  const hit = list.find(
    (ev) =>
      sameEvent(ev, inp) &&
      !tried.known.includes(ev.id) &&
      !linked.has(ev.id) &&
      (!ev.created || Date.parse(ev.created) > tried.at - 6e4),
  );
  return hit?.id || "";
}
async function createOnce(key, inp) {
  const done = (r) => {
    createNote(key, null);
    return r;
  };
  const before = createTries[key];
  if (before) {
    let id;
    try {
      id = await createdBefore(inp, before);
    } catch (e) {
      console.error(e);
      throw {
        message: "An earlier try may be in Google Calendar already, and it cannot be read right now. Nothing was added.",
        said: true,
      };
    }
    if (id) return done({ payload: { id } });
  }
  const loadedNow = Object.values(evs).flat();
  const note = before || { at: Date.now(), known: loadedNow.filter((ev) => sameEvent(ev, inp)).map((ev) => ev.id) };
  createNote(key, note);
  try {
    return done(await mcp.callTool(GC, "create_event", inp));
  } catch (e) {
    if (CREATE_NO.has(e?.code)) {
      done();
      throw e;
    }
    const id = await createdBefore(inp, note).catch((x) => console.error(x));
    if (id) return done({ payload: { id } });
    throw e;
  }
}
function createEvent(inp) {
  const key = createKeyOf(inp);
  if (!creating.has(key))
    creating.set(
      key,
      createOnce(key, inp).finally(() => creating.delete(key)),
    );
  return creating.get(key);
}
const goneErr = (e) => /not.?found|404|410|deleted|gone/i.test(String((e && (e.message || e.code)) || ""));
/* read the calendar again after a change; when that fails, the next refresh shows the change */
async function refreshCalendar() {
  try {
    await mcp.invalidate(GC, "list_events");
  } catch (x) {
    console.error(x);
  }
}
/* delete the event a block moved away from, with one retry; false when it is still there */
async function deleteOld(eventId, calendarId) {
  for (let n = 0; n < 2; n++) {
    try {
      await mcp.callTool(GC, "delete_event", { eventId, calendarId, notificationLevel: "NONE" });
      return true;
    } catch (x) {
      if (goneErr(x)) return true;
      console.error(x);
    }
  }
  return false;
}
/* one place that creates or moves a task's block; keeps tasks sharing the block in step and never leaves a second copy behind.
   warn collects what went wrong besides the block itself, for the caller's message. */
async function placeBlock(it, a, b, title, warn = []) {
  const ids = await getCalIds(),
    cal = calFor(ids, it.cat),
    old = it.plan && it.plan.eventId ? it.plan : null;
  let eventId = old?.eventId || "";
  if (eventId && old.calId === cal) {
    await mcp.callTool(GC, "update_event", {
      eventId,
      calendarId: cal,
      startTime: iso(a),
      endTime: iso(b),
      ...(title ? { summary: title } : {}),
    });
  } else {
    const r = await createEvent({
      summary: title || it.title,
      calendarId: cal,
      startTime: iso(a),
      endTime: iso(b),
      description: APPMARK,
    });
    const nid = evIdOf(r);
    if (!nid)
      throw {
        message:
          "The block was created in Google Calendar, but the app could not link it. Please check Google Calendar before trying again.",
      };
    if (eventId && old.calId && !(await deleteOld(eventId, old.calId)))
      warn.push("The old event is still in Google Calendar (" + planTxt(old) + "). Please delete it there.");
    eventId = nid;
  }
  const plan = { eventId, calId: cal, start: pKey(a), end: pKey(b) };
  if (old)
    for (const o of items.values())
      if (o.id !== it.id && o.plan?.eventId === old.eventId)
        if (!(await patch(o.id, { plan: { ...plan } }))) warn.push("A task sharing this block could not be updated.");
  await refreshCalendar();
  return plan;
}
/* Finishing or deleting a task: remove its future block if the app created it (description "Scheduled from ToDo") and no other open task shares it. Past blocks and blocks made by hand stay. */
async function releaseBlock(it, gone) {
  const p = it.plan;
  if (!p?.eventId || !p.calId) return null;
  if (parseDT(p.start) <= new Date()) return null;
  if ([...items.values()].some((o) => o.id !== it.id && !gone?.has(o.id) && !o.done && o.plan?.eventId === p.eventId))
    return null;
  try {
    await getCalIds();
    const r = await mcp.callTool(GC, "get_event", { eventId: p.eventId, calendarId: p.calId });
    const ev = r?.payload?.event || r?.payload;
    if (!ev || !ev.id || ev.status === "cancelled" || !String(ev.description || "").includes(APPMARK)) return null;
    await mcp.callTool(GC, "delete_event", { eventId: p.eventId, calendarId: p.calId, notificationLevel: "NONE" });
    await refreshCalendar();
    return {
      plan: p,
      summary: ev.summary || it.title,
      restore: async () => {
        const r2 = await createEvent({
          summary: ev.summary || it.title,
          calendarId: p.calId,
          startTime: iso(parseDT(p.start)),
          endTime: iso(parseDT(p.end)),
          description: APPMARK,
        });
        const nid = evIdOf(r2);
        await refreshCalendar();
        return nid ? { ...p, eventId: nid } : null;
      },
    };
  } catch {
    return null;
  }
}
/* overlap text for a time range, against busy events already loaded */
function overlapTxt(a, b, skipId) {
  if (typeof allEvents !== "function") return "";
  const hits = [];
  for (const x of allEvents(false)) {
    if (x.allDay || x.dld || x.ev.id === skipId || x.ev.transparency === "transparent" || isBlk(x.ev)) continue;
    const s0 = Math.max(+a, +x.s),
      e0 = Math.min(+b, +x.end);
    if (e0 > s0) hits.push({ x, s0, e0 });
  }
  if (!hits.length) return "";
  const h = hits[0],
    m = Math.round((h.e0 - h.s0) / 6e4);
  return (
    "Overlaps with " +
    (h.x.ev.summary || "an event") +
    " · " +
    effTxt(m) +
    " (" +
    hmMs(h.s0) +
    "–" +
    hmMs(h.e0) +
    ")" +
    (hits.length > 1 ? " and " + (hits.length - 1) + " more" : "")
  );
}
