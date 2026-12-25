/* ---- time log (S1): entries live in todos as docs "_tl_<id>" ---- */
let logTask = null,
  logEdit = null,
  logWarned = false;
/* the entries by task, sorted once per snapshot: rows, cards and forms ask for every task on the page */
let tlByTaskOf = null,
  tlByTask = new Map();
function tlTaskEntries(taskId) {
  if (tlByTaskOf !== tlMap) {
    tlByTaskOf = tlMap;
    tlByTask = new Map();
    for (const e of [...tlMap.values()].sort((a, b) => b.startMs - a.startMs)) {
      if (!tlByTask.has(e.taskId)) tlByTask.set(e.taskId, []);
      tlByTask.get(e.taskId).push(e);
    }
  }
  return tlByTask.get(taskId) || [];
}
const tlFor = (taskId) => [...tlTaskEntries(taskId)];
const tlWhen = (e) => {
  const d = new Date(e.startMs),
    f = new Date(e.endMs);
  return dshort(d) + " " + hm(d) + "–" + hm(f) + " · " + tlFmt(tlMinutes(e));
};
function tlPaint() {
  const list = $("lList"),
    rows = logTask ? tlFor(logTask) : [];
  list.innerHTML = rows.length
    ? '<p class="muted">Logged on this task: ' +
      tlFmt(tlSum(rows)) +
      " in " +
      rows.length +
      (rows.length === 1 ? " entry" : " entries") +
      "</p>" +
      rows
        .slice(0, 12)
        .map(
          (e) =>
            '<button type="button" class="lrow" data-ledit="' +
            esc(e.id) +
            '">' +
            esc(tlWhen(e)) +
            (e.course ? " · " + esc(e.course) : "") +
            (e.activity ? " · " + esc(e.activity) : "") +
            "</button>",
        )
        .join("")
    : "";
}
/* task picker: open tasks with their parts, plus tasks finished in the last 21 days */
function tlTaskOpts(sel, day) {
  const evs = [],
    seen = new Set(),
    base = day ? new Date(day) : today();
  base.setHours(0, 0, 0, 0);
  for (const off of [0, -1]) {
    const d = addDays(base, off);
    let pl = [];
    try {
      pl = tlPlanItems(d);
    } catch {
      /* the list is shown without that day's events */
    }
    for (const x of pl)
      if (x.kind === "event" && !x.muted && !seen.has(x.key)) {
        seen.add(x.key);
        tlEvKnown.set(x.key, x);
        evs.push(x);
      }
  }
  const selEv = sel && sel.startsWith("e:") ? tlEvKnown.get(sel) || null : null;
  if (selEv && !seen.has(sel)) evs.unshift(selEv);
  const evOpt = (x) =>
    `<option value="${esc(x.key)}"${x.key === sel ? " selected" : ""}>${esc(dshort(new Date(x.s)) + " " + hmMs(x.s) + "–" + hmMs(x.e) + " · " + (x.title || "Event"))}</option>`;
  const evGroup = evs.length
    ? `<optgroup label="Calendar events">${evs
        .sort((a, b) => b.s - a.s)
        .map(evOpt)
        .join("")}</optgroup>`
    : sel && sel.startsWith("e:")
      ? `<optgroup label="Calendar event"><option value="${esc(sel)}" selected>Calendar event</option></optgroup>`
      : "";
  return tlTaskOpts0(sel) + evGroup;
}
function tlTaskOpts0(sel) {
  const all = [...items.values()],
    cut = Date.now() - 21 * 864e5,
    top = all.filter((it) => !isPart(it));
  const opt = (it, pre) =>
    `<option value="${esc(it.id)}"${it.id === sel ? " selected" : ""}>${pre}${esc(it.title || "(untitled)")}${it.done ? " ✓" : ""}</option>`;
  const tree = (list) =>
    list
      .map(
        (it) =>
          opt(it, "") +
          kidDocs(it)
            .map((k) => opt(k, "\u00a0\u00a0\u00a0› "))
            .join(""),
      )
      .join("");
  const open = top.filter((it) => !it.done).sort(cmpWork),
    done = top.filter((it) => it.done && (it.doneAt || 0) >= cut).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  const known = new Set([...open, ...done].flatMap((it) => [it.id, ...kidDocs(it).map((k) => k.id)]));
  const extra =
    sel && !known.has(sel) && items.get(sel) ? `<optgroup label="Selected">${opt(items.get(sel), "")}</optgroup>` : "";
  return `<option value=""${sel ? "" : " selected"}>No task (general work)</option>${extra}<optgroup label="Open">${tree(open)}</optgroup>${done.length ? `<optgroup label="Done, last 3 weeks">${tree(done)}</optgroup>` : ""}`;
}
function tlCourseSugg(taskId) {
  const it = items.get(taskId),
    par = it && it.parent ? items.get(it.parent) : null,
    out = new Set();
  for (const x of [it, par]) for (const sb of x?.subs || []) if (sb?.t && !sb.child) out.add(sb.t);
  for (const x of [it, par]) for (const k of x ? kidDocs(x) : []) out.add(k.title);
  for (const e of tlMap.values())
    if (e.course && (!taskId || e.taskId === taskId || (par && items.get(e.taskId)?.parent === par.id)))
      out.add(e.course);
  $("lCourseL").innerHTML = [...out]
    .slice(0, 30)
    .map((c) => `<option value="${esc(c)}">`)
    .join("");
}

/* the Log dialog's time row: logged work lies in the past, so a missing day is today or yesterday */
let logTimes = null;
function logFields() {
  const day = (n) => ({ label: n ? "Yesterday" : "Today", fn: (api) => api.put("date", ymd(addDays(today(), n))) });
  return (logTimes = timeFields($("lTimes"), {
    ids: { date: "lDate", s: "lStart", d: "lDur", e: "lEnd" },
    past: true,
    estimate: () => (logEdit ? 0 : +items.get($("lTaskSel").value)?.effort || 0),
    extra: [day(0), day(-1)],
    message: logMessage,
    onChange: () => tlPzPaint(),
  }));
}
/* under the fields: what Save would object to */
function logMessage(v) {
  if (v.endMs > Date.now()) return { warn: true, text: "This ends in the future." };
  const hit = tlConflicts([...tlMap.values()], { startMs: v.startMs, endMs: v.endMs }, logEdit);
  if (!hit.length) return null;
  const c = hit[0];
  return {
    warn: true,
    text:
      "Overlaps " +
      (hit.length === 1 ? "an entry" : hit.length + " entries") +
      " (" +
      hmMs(c.startMs) +
      "–" +
      hmMs(c.endMs) +
      (hit.length > 1 ? ", …" : "") +
      ").",
  };
}
/* an edited entry of an event that is not loaded any more: remember enough of the event to offer it */
function logKnowEvent(e) {
  if (!e.eventKey || tlEvKnown.has(e.eventKey)) return;
  tlEvKnown.set(e.eventKey, {
    key: e.eventKey,
    kind: "event",
    title: e.title,
    cat: e.cat || "",
    s: e.startMs,
    e: e.endMs,
  });
}
const logEmpty = () => ({ date: "", start: "", mins: 0, course: "", act: TL_ACTS[0], note: "" });
/* the fields of an entry that is edited */
function logFromEntry(e) {
  const sd = new Date(e.startMs);
  return {
    date: ymd(sd),
    start: hm(sd),
    course: e.course || "",
    act: e.activity || "",
    note: e.note || "",
    mins: Math.round((e.endMs - e.startMs) / 6e4),
  };
}
/* the fields of a new entry: what the caller hands over */
function logFromPreset(pre) {
  const v = logEmpty();
  if (!pre) return v;
  if (pre.minutes) v.mins = pre.minutes;
  if (pre.start) {
    v.date = pre.start.slice(0, 10);
    v.start = pre.start.slice(11, 16);
  }
  if (pre.course) v.course = pre.course;
  if (pre.activity) v.act = pre.activity;
  return v;
}
/* activity and course of a new entry follow the last session of the task, else its title */
function logSuggest(v, pre) {
  const last = logTask ? tlFor(logTask)[0] : null,
    it = items.get(logTask),
    parent = it?.parent ? items.get(it.parent) : null;
  v.act = tlActFor((parent?.title || "") + " " + (it?.title || ""));
  if (last?.activity && last.activity !== TL_ACTS[0]) v.act = last.activity;
  if (!v.course && last?.course && !pre?.start) v.course = last.course;
}
function logFill(e, v) {
  $("lCourse").value = v.course;
  $("lNote").value = v.note;
  logFields().set({ date: v.date, s: v.start ? tfTime(v.start) : null, d: v.mins });
  $("lAct").innerHTML = TL_ACTS.map((a) => "<option" + (a === v.act ? " selected" : "") + ">" + a + "</option>").join(
    "",
  );
  $("lDel").style.display = e ? "" : "none";
  $("lMore").style.display = e ? "none" : "";
  $("lWarn").hidden = true;
}
/* the day whose tasks and events the menu lists first */
const logMenuDay = (e, pre) => (e ? new Date(e.startMs) : pre?.start ? parseDT(pre.start) : null);
function openLog(taskId, entryId, pre) {
  const e = entryId ? tlMap.get(entryId) : null;
  if (e) {
    taskId = e.taskId || e.eventKey || "";
    logKnowEvent(e);
  }
  logTask = taskId || "";
  logEdit = entryId || null;
  logWarned = false;
  $("lh").textContent = e ? "Edit logged time" : "Log time";
  $("lTaskSel").innerHTML = tlTaskOpts(logTask, logMenuDay(e, pre));
  const v = e ? logFromEntry(e) : logFromPreset(pre);
  if (!e && !pre?.activity) logSuggest(v, pre);
  logFill(e, v);
  tlCourseSugg(logTask);
  tlPaint();
  tlPzPaint();
  if (!$("logdlg").open) $("logdlg").showModal();
  (logTask ? $("lStart") : $("lTaskSel")).focus();
}
/* "Pauses 0:15 · net 1:45" under the times; keeps its space while another listed entry has pauses */
function tlPzPaint() {
  const el = $("lPz"),
    prev = logEdit ? tlMap.get(logEdit) : null,
    has = (e) => !!e && tlPauseMin(e) > 0;
  el.hidden = !(has(prev) || (logTask ? tlFor(logTask).slice(0, 12).some(has) : false));
  el.style.visibility = has(prev) ? "" : "hidden";
  if (!has(prev)) {
    el.textContent = "\u00a0";
    return;
  }
  const cand = tlFormCand(),
    t = cand ? tlEditTimes(prev, cand) : prev;
  el.textContent = "Pauses " + tlFmt(tlPauseMin(t)) + " · net " + tlFmt(tlMinutes(t));
}
for (const ev of ["input", "change"])
  document.addEventListener(ev, (e) => {
    if (e.target.closest?.("#lf")) tlPzPaint();
  });
function tlFormCand() {
  const v = logTimes?.read();
  if (!v || v.startMs == null || !v.dur) return null;
  return tlBuild(v.date, tfHM(v.start), v.dur); /* end is derived from start + duration */
}
$("lTaskSel").addEventListener("change", () => {
  logTask = $("lTaskSel").value;
  logWarned = false;
  logTimes?.refresh();
  tlCourseSugg(logTask);
  tlPaint();
  const last = logTask ? tlFor(logTask)[0] : null;
  if (last?.activity) $("lAct").value = last.activity;
});

$("lCancel").addEventListener("click", () => $("logdlg").close());
$("lList").addEventListener("click", (e) => {
  const b = e.target.closest("[data-ledit]");
  if (b) openLog(logTask, b.dataset.ledit);
});
$("lDel").addEventListener("click", async () => {
  const id = logEdit;
  if (!id || !col) return;
  const prev = tlMap.get(id);
  try {
    await col.doc("_tl_" + id).delete();
    $("logdlg").close();
    toast(
      "Deleted " + (prev ? tlWhen(prev) : "entry"),
      async () => {
        if (prev) {
          const { id: _, ...rest } = prev;
          await col.doc("_tl_" + id).set(rest);
        }
      },
      8000,
    );
  } catch (err) {
    toast("Could not delete: " + (err.message || err));
  }
});
let lNext = false;
$("lMore").addEventListener("click", () => {
  lNext = true;
  $("lf").requestSubmit();
});
const logWarn = (text) => {
  $("lWarn").textContent = text;
  $("lWarn").hidden = false;
};
/* the times of the form, or null after saying what is wrong */
function logCandidate() {
  const t = logTimes.read(),
    odd = t.clash || /^Please type/.test(t.error);
  const cand = odd ? null : tlFormCand();
  const err = odd
    ? t.error + "."
    : cand
      ? tlValidate(cand, Date.now())
      : "Enter a date and two of start, duration and end";
  if (err) {
    logWarn(err);
    return null;
  }
  return cand;
}
/* warn once before saving over other entries */
function logOverlapAsked(cand) {
  const clash = tlConflicts([...tlMap.values()], cand, logEdit);
  if (!clash.length || logWarned) return false;
  logWarned = true;
  const when = clash.map((c) => hmMs(c.startMs) + "–" + hmMs(c.endMs)).join(", ");
  logWarn(
    `Overlaps ${clash.length} other entr${clash.length === 1 ? "y" : "ies"} (${when}). Press Save again to keep both.`,
  );
  return true;
}
/* title of the entry for a task or part; general work takes the course or the note */
function logTitle(it, parent, course) {
  if (it.title) return parent ? parent.title + " › " + it.title : it.title;
  return course || $("lNote").value.trim() || "General work";
}
/* the entry as the form has it */
function logFormData(cand) {
  logTask = $("lTaskSel").value;
  const ev = logTask.startsWith("e:") ? tlEvFind(logTask) || tlEvKnown.get(logTask) : null,
    it = ev ? {} : items.get(logTask) || {},
    par = it.parent ? items.get(it.parent) : null;
  const course = $("lCourse").value.trim() || (par ? it.title || "" : "");
  return {
    startMs: cand.startMs,
    endMs: cand.endMs,
    taskId: ev ? "" : logTask,
    title: ev ? ev.title || "Event" : logTitle(it, par, course),
    course,
    activity: $("lAct").value,
    note: $("lNote").value.trim(),
    source: "manual",
    edited: Date.now(),
    eventKey: ev ? logTask : "",
    cat: ev ? ev.cat || "" : "",
  };
}
async function logSaveEdit(data, cand) {
  const eid = logEdit,
    prev = tlMap.get(eid);
  const { id: _, ...old } = prev;
  Object.assign(data, tlEditTimes(prev, cand), { source: prev.source || "manual" });
  /* given to another task or event: the old block no longer applies */
  if ((prev.taskId || "") !== data.taskId || (prev.eventKey || "") !== data.eventKey) data.blockKey = data.eventKey;
  await col.doc("_tl_" + eid).update(data);
  $("logdlg").close();
  toast(
    "Saved " + tlWhen({ ...data }),
    async () => {
      await col.doc("_tl_" + eid).set(old);
    },
    8000,
  );
}
/* "Save + add next": the next session starts where this one ended */
function logPrepareNext(endMs) {
  const f = new Date(endMs);
  logTimes.set({ date: ymd(f), s: f.getHours() * 60 + f.getMinutes() });
  $("lCourse").value = "";
  $("lNote").value = "";
  logWarned = false;
  $("lWarn").hidden = true;
  setTimeout(tlPaint, 150);
  $("lCourse").focus();
}
async function logSaveNew(data, cand, next) {
  data.created = Date.now();
  const nid = col.doc().id;
  await col.doc("_tl_" + nid).set(data);
  toast(
    "Logged " + tlWhen(data),
    async () => {
      await col.doc("_tl_" + nid).delete();
    },
    8000,
  );
  if (next) logPrepareNext(cand.endMs);
  else $("logdlg").close();
}
let logBusy = false;
$("lf").addEventListener("submit", async (e) => {
  e.preventDefault();
  /* a second click or Enter while the first is being stored would log the time twice */
  if (logBusy) return;
  const next = lNext;
  lNext = false;
  const cand = logCandidate();
  if (!cand || logOverlapAsked(cand)) return;
  const data = logFormData(cand);
  logBusy = true;
  try {
    if (logEdit) await logSaveEdit(data, cand);
    else await logSaveNew(data, cand, next);
  } catch (x) {
    logWarn("Not saved: " + (x.message || x));
  } finally {
    logBusy = false;
  }
});
$("tLog").addEventListener("click", () => {
  const f = logActFn;
  logActFn = null;
  $("toast").classList.remove("on");
  Promise.resolve(f?.()).catch(fail);
});
$("fLog").addEventListener("click", () => {
  const id = editId;
  $("dlg").close();
  openLog(id, null, {});
});
