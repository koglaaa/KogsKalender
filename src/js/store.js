function toast(msg, undo, ms, act) {
  $("tMsg").textContent = msg;
  undoFn = undo || null;
  $("tUndo").style.display = undo ? "" : "none";
  logActFn = act ? act.fn : null;
  $("tLog").style.display = act ? "" : "none";
  $("tLog").textContent = act ? act.label : "";
  /* over an open list the message belongs to it, else its "Undo" could not be reached */
  const list = document.querySelector("#ivDlg[open], #hmDlg[open]");
  if ($("toast").parentNode !== (list || document.body)) (list || document.body).append($("toast"));
  $("toast").classList.add("on");
  clearTimeout(toastT);
  toastT = setTimeout(() => $("toast").classList.remove("on"), ms || (undo ? 8000 : 6000));
}
/* a failed Undo says so and can be tried again */
async function undoRun(f) {
  try {
    await f?.();
  } catch (e) {
    console.error(e);
    toast("Undo failed. Please try again.", f, 10000);
  }
}
function fail(e) {
  console.error(e);
  toast("Saving failed. Please try again.");
}
/* bare(it) remembers the state it was taken from. Between reading a task and storing it Google may have been asked, and
   another device may have changed the task: put() then stores only what was changed here. */
const FROM = Symbol("from");
/* true when stored or nothing to change; false (after saying so) when it could not be stored */
async function put(id, data) {
  if (!col) {
    toast("No connection to storage.");
    return false;
  }
  try {
    const now = items.get(id),
      prev = now && data[FROM]?.id === id ? data[FROM] : now,
      clean = { ...data };
    delete clean.id;
    delete clean[FROM];
    /* the stored day of month belongs to the deadline and repeat it was taken from */
    if (
      prev?.repeatDom &&
      clean.repeatDom === prev.repeatDom &&
      (clean.due !== prev.due || clean.repeat !== prev.repeat)
    )
      delete clean.repeatDom;
    if (!prev) {
      await col.doc(id).set(clean);
      return true;
    }
    const ch = changedFields(prev, clean);
    if (!Object.keys(ch).length) return true;
    /* only the changed fields: a parallel edit of other fields survives */
    await col.doc(id).update(ch);
    return true;
  } catch (e) {
    fail(e);
    return false;
  }
}
const bare = (it) => {
  const d = { ...it, [FROM]: it };
  delete d.id;
  return d;
};
/* back to the fields of before; whatever else has changed in the task since then stays */
const putBack = (id, after, before) => patch(id, changedFields(after, before));
/* only the fields of next that differ from prev; a removed field is written as null */
function changedFields(prev, next) {
  const ch = {},
    same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  for (const k of Object.keys(next)) if (!same(next[k], prev[k])) ch[k] = next[k];
  for (const k of Object.keys(prev)) if (k !== "id" && !(k in next) && prev[k] != null) ch[k] = null;
  return ch;
}
/* writes of one multi-step change, so that all of it can be taken back. A step is {id,prev,next}; prev null
   creates the document, next null deletes it. */
async function stepWrite({ id, prev, next }) {
  try {
    if (!next) await col.doc(id).delete();
    else if (!prev) {
      const doc = { ...next };
      delete doc[FROM];
      await col.doc(id).set(doc);
    }
    else {
      const ch = changedFields(prev, next);
      if (Object.keys(ch).length) await col.doc(id).update(ch);
    }
    return true;
  } catch (e) {
    console.error(e);
    return false;
  }
}
/* true when every step is stored; stops at the first failure. log collects the stored steps */
async function runSteps(steps, log) {
  for (const s of steps) {
    if (!(await stepWrite(s))) return false;
    log.push(s);
  }
  return true;
}
/* take stored steps back, newest first; plans maps an old event id to the plan of its restored block.
   Returns how many steps could not be taken back. */
async function revertSteps(log, plans = new Map()) {
  let left = 0;
  for (const s of [...log].reverse()) {
    const np = plans.get(s.prev?.plan?.eventId),
      prev = np ? { ...s.prev, plan: np } : s.prev;
    if (!(await stepWrite({ id: s.id, prev: s.next, next: prev }))) left++;
    else log.splice(log.indexOf(s), 1);
  }
  return left;
}
async function patch(id, fields) {
  if (!col) return false;
  try {
    await col.doc(id).update(fields);
    return true;
  } catch (e) {
    fail(e);
    return false;
  }
}
const APPMARK = "Scheduled from ToDo";
/* working hours (Settings): per day, used for "Outside hours", the slot finder, the part planner and the shaded
   window in the grid. d0/d1 are the weekday hours of settings saved before days existed. */
const WH0 = { d0: 8, d1: 20, w0: 10, w1: 18, wmax: 180, daycap: 180 };
let WH = { ...WH0 };
const hourOk = (d) => !!d && d.from >= 0 && d.to <= 24 && d.from < d.to;
const versionOk = (v) =>
  !!v && typeof v.from === "string" && Array.isArray(v.days) && v.days.length === 7 && v.days.every(hourOk);
/* unknown fields are kept, so that they are still there when the settings are saved */
function setWH(x) {
  const n = { ...x };
  for (const k of Object.keys(WH0)) {
    const v = +x?.[k];
    n[k] = Number.isFinite(v) ? v : WH0[k];
  }
  if (n.d1 <= n.d0) n.d1 = n.d0 + 1;
  if (n.w1 <= n.w0) n.w1 = n.w0 + 1;
  const days = Array.isArray(x?.days) ? x.days.filter(versionOk).sort((a, b) => a.from.localeCompare(b.from)) : [];
  if (days.length) n.days = days;
  else delete n.days;
  WH = n;
  try {
    localStorage.setItem("todo-hours", JSON.stringify(n));
  } catch (e) {
    console.error(e);
  }
}
try {
  setWH(JSON.parse(localStorage.getItem("todo-hours") || "{}"));
} catch (e) {
  console.error(e);
}
const hourVersions = () => WH.days || [{ from: "", days: tlDaysFrom(WH.d0, WH.d1) }];
const tlOutside = (list) => tlOutsideMin(list, hourVersions());
/* the window to plan in on that date: the working hours, or "Weekend planning" on a day off */
function dayWindow(d) {
  const h = tlHoursOn(hourVersions(), d),
    from = h.on ? h.from : WH.w0,
    to = h.on ? h.to : WH.w1;
  return { work: h.on, from, to, a: atH(d, from), b: atH(d, to) };
}
function atH(d, h) {
  const x = new Date(d);
  x.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0);
  return x;
}
function isBlk(ev) {
  const d = String(ev?.description || "");
  if (/ToDo: (no multi-day|no blocker)/i.test(d)) return false;
  if (/ToDo: (multi-day|blocker)/i.test(d)) return true;
  return !!ev?.start?.dateTime && /\(Tag \d+\s*\/\s*\d+\)/i.test(ev?.summary || "");
}
const pKey = (d) => ymd(d) + "T" + hm(d);
async function linkTimes(eid, a, b) {
  if (!eid) return true;
  const ns = pKey(a),
    ne = pKey(b);
  let ok = true;
  for (const it of items.values())
    if (it.plan?.eventId === eid && (it.plan.start !== ns || it.plan.end !== ne))
      ok = (await patch(it.id, { plan: { ...it.plan, start: ns, end: ne } })) && ok;
  return ok;
}
/* toast() is hidden behind an open dialog: show the reason inside it as well ("" removes it) */
function dlgErr(id, msg) {
  const f = $(id).querySelector("form") || $(id);
  let p = f.querySelector(".dlgErr");
  if (!p) {
    if (!msg) return;
    p = document.createElement("p");
    p.className = "warn dlgErr";
    p.setAttribute("role", "alert");
    f.appendChild(p);
  }
  p.textContent = msg;
  p.hidden = !msg;
}
const warnTxt = (w) => (w.length ? " · " + w.join(" ") : "");
/* remove documents again after a failed multi-step change; returns how many are left */
async function delDocs(ids) {
  let left = 0;
  for (const id of ids)
    try {
      await col.doc(id).delete();
    } catch (x) {
      left++;
      console.error(x);
    }
  return left;
}
/* a block whose link to the task could not be saved: remove a newly created one, else say that it exists */
async function dropBlock(plan, old) {
  if (old?.eventId === plan.eventId)
    return "Saving failed: the block was moved in Google Calendar, but the task could not be updated.";
  const unlinked = "Saving failed: the block is in Google Calendar but not linked to the task.";
  if (old?.eventId) return unlinked;
  try {
    await mcp.callTool(GC, "delete_event", {
      eventId: plan.eventId,
      calendarId: plan.calId,
      notificationLevel: "NONE",
    });
    await refreshCalendar();
    return "Saving failed. The new calendar block was removed again.";
  } catch {
    return unlinked;
  }
}
