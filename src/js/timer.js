/* ---- S3: running timer (doc "_timer"), chip, forgotten-timer flag ---- */
const tlHms = (m) => {
  m = Math.max(0, Math.floor(m / 1e3));
  const h = Math.floor(m / 3600),
    mi = Math.floor((m % 3600) / 60),
    se = m % 60;
  return h + ":" + pad(mi) + ":" + pad(se);
};
function tlNetMs(t, at) {
  let ms = (t.pausedAt || at) - t.startMs;
  for (const p of tlPz(t)) ms -= Math.max(0, Math.min(p.to, t.pausedAt || at) - Math.max(p.from, t.startMs));
  return Math.max(0, ms);
}
/* true while the pencil shows the task list of a timer that has a task */
let tlPicking = false;
const tlPickHtml = () =>
  tlTaskOpts(tlTimer?.eventKey || tlTimer?.taskId || "").replace(
    "No task (general work)",
    tlTimer?.taskId || tlTimer?.eventKey ? "General work, no task" : "General work · pick a task …",
  );
/* the name with its pencil, or the list to pick from */
function tlPaintName() {
  const pick = tlPicking || (!tlTimer.taskId && !tlTimer.eventKey),
    sa = $("tlChipA");
  $("tlChipT").hidden = $("tlChipR").hidden = pick;
  sa.hidden = !pick;
  if (pick && !sa.options.length) sa.innerHTML = tlPickHtml();
}
function tlPaintChip() {
  const c = $("tlChip");
  if (!c) return;
  const go = $("tlGo");
  if (go) go.hidden = !!tlTimer || !col;
  if (!tlTimer) {
    if (!c.hidden) {
      c.hidden = true;
      fitAgain();
      tlPopClose();
      tlMenuClose();
    }
    tlPicking = false;
    $("tlChipA").innerHTML = "";
    document.body.classList.toggle("tlOn", !!go && !go.hidden && !isPhone());
    return;
  }
  tlPaintName();
  const now = Date.now(),
    ms = tlNetMs(tlTimer, now),
    long = !tlTimer.pausedAt && (now - tlTimer.startMs) / 6e4 >= TL_LONG_RUN;
  const came = c.hidden;
  c.hidden = false;
  document.body.classList.add("tlOn");
  if (came) requestAnimationFrame(fitAgain);
  c.classList.toggle("long", long);
  c.classList.toggle("paused", !!tlTimer.pausedAt);
  const ti = tlTimer.title || "General work";
  if ($("tlChipT").textContent !== ti) $("tlChipT").textContent = ti;
  $("tlChipE").textContent = tlHms(ms);
  $("tlChipE").title = tlTimer.pausedAt
    ? "Paused"
    : long
      ? "Running for more than 3 hours. Still working?"
      : "Net working time";
  $("tlChipSince").textContent = "since " + tlSinceText(tlTimer.startMs) + " ✎";
  const pb = $("tlChipP"),
    pl = tlTimer.pausedAt ? "▶ Resume" : "❚❚ Pause";
  if (pb.textContent !== pl) {
    pb.textContent = pl;
    pb.setAttribute("aria-label", tlTimer.pausedAt ? "Resume timer" : "Pause timer");
  }
  tlPaintStop();
}
/* a task has "Continue later" and "Finish"; a timer without a task, or for an event, only "Stop" */
function tlPaintStop() {
  const task = items.has(tlTimer.taskId),
    s = $("tlChipS"),
    text = task ? "→ Continue later" : "■ Stop";
  const nx = task ? tlNextBlock() : null;
  $("tlChipF").hidden = !task;
  /* the menu only holds "Finish and start next"; the button before it takes its place when there is no next block */
  $("tlChipM").hidden = !nx;
  $("tlChip").classList.toggle("noMenu", !nx);
  if (!nx) tlMenuClose();
  if (nx) $("tmNext").textContent = "Then start “" + nx.title + "” (" + hmMs(nx.s) + ")";
  if (s.textContent === text) return;
  const tip = task ? "Continue later: log the time, leave the task open and plan the rest" : "Stop and log the time";
  s.textContent = text;
  s.title = tip;
  s.setAttribute("aria-label", tip);
  s.classList.toggle("solo", !task);
}
setInterval(() => {
  if (tlTimer && !document.hidden) tlPaintChip();
}, 1000);
/* start-time editor: for when Start was pressed late */
function tlParseHM(v) {
  const m = tfTime(v, false);
  return m == null ? null : [Math.floor(m / 60), m % 60];
}
function tlPopCalc() {
  const t = tlTimer,
    info = $("tpInfo");
  if (!t) return null;
  const hmv = tlParseHM($("tpIn").value);
  info.classList.remove("warn");
  if (!hmv) {
    info.textContent = "Type a time like 13:05";
    info.classList.add("warn");
    return null;
  }
  const now = Date.now(),
    d = new Date(now);
  d.setHours(hmv[0], hmv[1], 0, 0);
  let ms = d.getTime();
  if (ms > now + 6e4) {
    if (ms - now > 12 * 36e5) ms = d.setDate(d.getDate() - 1);
    else {
      info.textContent = "That's later than now (" + hmMs(now) + ").";
      info.classList.add("warn");
      return null;
    }
  }
  if (now - ms > 16 * 36e5) {
    info.textContent = "More than 16 hours ago. Use Log time for that.";
    info.classList.add("warn");
    return null;
  }
  if (t.pausedAt && ms > t.pausedAt) {
    info.textContent = "The timer was paused at " + hmMs(t.pausedAt) + ". Pick an earlier time.";
    info.classList.add("warn");
    return null;
  }
  const net = tlNetMs({ ...t, startMs: ms, pauses: (t.pauses || []).filter((p) => p.to > ms) }, now);
  const prev = [...tlMap.values()].filter((e) => e.endMs > ms && e.startMs < now).sort((a, b) => b.endMs - a.endMs)[0];
  info.textContent =
    "Running " +
    tlFmt(Math.round(net / 6e4)) +
    (ms < t.startMs
      ? " (+" + tlFmt(Math.round((t.startMs - ms) / 6e4)) + ")"
      : ms > t.startMs
        ? " (−" + tlFmt(Math.round((ms - t.startMs) / 6e4)) + ")"
        : "") +
    (prev ? " · overlaps “" + (prev.title || "entry") + "” until " + hmMs(prev.endMs) : "");
  if (prev) info.classList.add("warn");
  return ms;
}
function tlPlannedStart(t) {
  if (!t?.blockKey && !t?.taskId) return null;
  try {
    const d = new Date(t.startMs);
    d.setHours(0, 0, 0, 0);
    const b = tlPlanItems(d).find((x) => x.key === t.blockKey) || null;
    return b && b.s < t.startMs && t.startMs - b.s <= 4 * 36e5 ? b.s : null;
  } catch {
    return null;
  }
}
function tlPopOpen() {
  const t = tlTimer;
  if (!t) return;
  tlMenuClose();
  const ps = tlPlannedStart(t),
    qs = [];
  if (ps) qs.push(`<button type="button" class="tpQ" data-tq="${ps}">Planned ${hmMs(ps)}</button>`);
  for (const m of [5, 15, 30])
    qs.push(`<button type="button" class="tpQ" data-tq="${t.startMs - m * 6e4}">−${m}′</button>`);
  const last = [...tlMap.values()]
    .filter((e) => e.endMs <= t.startMs && t.startMs - e.endMs < 6 * 36e5)
    .sort((a, b) => b.endMs - a.endMs)[0];
  if (last)
    qs.push(
      `<button type="button" class="tpQ" data-tq="${last.endMs}" title="Right after “${esc(last.title || "")}”">After last ${hmMs(last.endMs)}</button>`,
    );
  $("tpQs").innerHTML = qs.join("");
  $("tpIn").value = hmMs(t.startMs);
  $("tlPop").hidden = false;
  $("tlChipSince").setAttribute("aria-expanded", "true");
  tlPopCalc();
  $("tpIn").focus();
  $("tpIn").select();
}
function tlPopClose() {
  if ($("tlPop").hidden) return;
  $("tlPop").hidden = true;
  $("tlChipSince").setAttribute("aria-expanded", "false");
}
/* is the running timer still the one an Undo or action was offered for? */
const tlIsTimer = (t) =>
  !!tlTimer &&
  (t.entryId ? tlTimer.entryId === t.entryId : tlTimer.taskId === t.taskId && tlTimer.blockKey === t.blockKey);
async function tlRestart(t, fields) {
  if (!tlIsTimer(t)) return toast("That timer is no longer running. Nothing was changed.");
  try {
    await col.doc("_timer").update(fields);
  } catch (x) {
    toast("Not saved: " + (x.message || x));
  }
}
async function tlPopSave() {
  const ms = tlPopCalc();
  if (ms == null || !tlTimer || !col) return;
  const t = tlTimer,
    old = { startMs: t.startMs, pauses: t.pauses || [] };
  if (Math.abs(ms - t.startMs) < 3e4) {
    tlPopClose();
    return;
  }
  try {
    await col.doc("_timer").update({
      startMs: ms,
      pauses: (t.pauses || []).filter((p) => p.to > ms).map((p) => ({ from: Math.max(p.from, ms), to: p.to })),
    });
    tlPopClose();
    toast("Start changed to " + hmMs(ms), () => tlRestart(t, old), 8000);
  } catch (x) {
    $("tpInfo").textContent = "Not saved: " + (x.message || x);
    $("tpInfo").classList.add("warn");
  }
}
function tlMenuOpen() {
  tlPopClose();
  $("tlMenu").hidden = false;
  $("tlChipM").setAttribute("aria-expanded", "true");
  $("tlMenu").querySelector("button:not([hidden])").focus();
}
function tlMenuClose() {
  if ($("tlMenu").hidden) return;
  $("tlMenu").hidden = true;
  $("tlChipM").setAttribute("aria-expanded", "false");
}
setInterval(() => {
  if (
    tab === "time" &&
    !document.hidden &&
    !tlDragSt &&
    !$("logdlg").open &&
    !document.querySelector("#time :focus")
  )
    renderTime();
}, 30000);
function tlNextBlock() {
  const t = tlTimer;
  if (!t) return null;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const now = Date.now();
  try {
    return (
      tlPlanItems(d)
        .filter((x) => x.kind === "task" && !x.done && x.taskId !== t.taskId && x.key !== t.blockKey && x.e > now)
        .sort((a, b) => a.s - b.s)[0] || null
    );
  } catch {
    return null;
  }
}
async function tlFinishNext() {
  const t = tlTimer;
  if (!t) return;
  const nx = tlNextBlock();
  if (!nx) return tlStop(true, "end");
  await tlStop(true, "end", true);
  const op = tlLastOp;
  if (tlTimer || !op) return;
  const started = await tlStart(nx.taskId, nx.key, true);
  if (started) {
    op.expect = started;
    op.log.push({ id: "_timer", prev: null, next: started });
  }
  op.said.push(started ? "now: " + nx.title : "the next timer could not be started");
  tlSay(op);
}
/* a calendar event as a time-tracking target: plan key "e:<event id>" */
const tlEvKnown = new Map();
function tlEvFind(key) {
  if (!key || !key.startsWith("e:")) return null;
  if (tlEvKnown.has(key)) return tlEvKnown.get(key);
  for (let i = -1; i <= 1; i++) {
    const d = addDays(today(), i);
    try {
      const x = tlPlanItems(d).find((y) => y.key === key);
      if (x) {
        tlEvKnown.set(key, x);
        return x;
      }
    } catch {
      /* that day cannot be read: try the next one */
    }
  }
  return null;
}
/* what a timer is for: an event, a task, or neither */
function tlTimerFor(ev, taskId, it, blockKey) {
  const par = it.parent ? items.get(it.parent) : null;
  return ev
    ? {
        taskId: "",
        eventKey: ev.key,
        cat: ev.cat || "",
        blockKey: ev.key,
        title: ev.title || "Event",
        course: "",
        activity: tlActFor(ev.title),
      }
    : {
        taskId,
        blockKey: blockKey || "",
        title: it.title || "",
        course: "",
        activity: tlActFor((par?.title || "") + " " + (it.title || "")),
      };
}
/* what the running timer stores */
function tlTimerDoc(ev, taskId, it, blockKey, since) {
  const what = tlTimerFor(ev, taskId, it, blockKey);
  return { ...what, startMs: since || Date.now(), pauses: [], pausedAt: null, entryId: col.doc().id };
}
/* the block's planned start, when it was 5 minutes to 4 hours ago */
function tlMissedStart(blockKey) {
  if (!blockKey) return null;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const b = tlPlanItems(d).find((x) => x.key === blockKey);
  return b && Date.now() - b.s >= TL_LATE_MIN * 6e4 && Date.now() - b.s <= 4 * 36e5 ? b.s : null;
}
/* "Timer started", offering the planned start when that was a while ago */
function tlStartToast(doc, title, plannedStart) {
  if (plannedStart) {
    const at = hmMs(plannedStart);
    toast("Timer started · planned start was " + at, null, 10000, {
      label: "Started at " + at,
      fn: () => tlRestart(doc, { startMs: plannedStart }),
    });
  } else toast("Timer started: " + title + " · forgot to press Start? Click the time in the timer bar", null, 6000);
}
async function tlStart(taskId, blockKey, quiet, since) {
  if (!col) return toast("No connection to storage.");
  const kept = tlTimer && (await tlStop(true));
  if (tlTimer && kept === "kept") return toast("The timer keeps running. The new one was not started.");
  if (tlTimer) return toast("The running timer could not be saved, so the new one was not started.");
  const ev = !taskId && blockKey ? tlEvFind(blockKey) : null;
  const it = items.get(taskId) || {};
  try {
    const doc = tlTimerDoc(ev, taskId, it, blockKey, since);
    await col.doc("_timer").set(doc);
    const plannedStart = tlMissedStart(blockKey);
    if (ev) it.title = ev.title;
    if (!quiet && !since) tlStartToast(doc, it.title || "", plannedStart);
    return doc;
  } catch (x) {
    toast("Could not start the timer: " + (x.message || x));
    return null;
  }
}
async function tlPause() {
  const t = tlTimer;
  if (!t || t.pausedAt || !col) return false;
  try {
    await col.doc("_timer").update({ pausedAt: Date.now() });
    return true;
  } catch (x) {
    toast("Could not pause: " + (x.message || x));
    return false;
  }
}
async function tlResume() {
  const t = tlTimer;
  if (!t || !t.pausedAt || !col) return false;
  const now = Date.now(),
    short = now - t.pausedAt < TL_MIN_MS;
  try {
    await col.doc("_timer").update({
      pauses: short ? t.pauses || [] : [...(t.pauses || []), { from: t.pausedAt, to: now }],
      pausedAt: null,
    });
    return true;
  } catch (x) {
    toast("Could not resume: " + (x.message || x));
    return false;
  }
}
let tlStopping = false;
/* store the session and end the timer. The logged session ({nid,data}) or null when nothing was logged */
async function tlLogTimer(op, t, endMs, blockKey, silent) {
  const data = {
    startMs: t.startMs,
    endMs,
    pauses: (t.pauses || []).filter((p) => p.to - p.from >= TL_MIN_MS),
    taskId: t.taskId,
    title: t.title || "General work",
    course: t.course || "",
    activity: t.activity || TL_ACTS[0],
    note: "",
    source: "timer",
    blockKey,
    created: Date.now(),
    edited: Date.now(),
  };
  if (t.eventKey) {
    data.eventKey = t.eventKey;
    data.cat = t.cat || "";
  }
  let res = null;
  if (tlKeep(data)) {
    const nid = t.entryId || "t" + t.startMs; // fallback: timer started before entryId existed
    const old = await col.doc("_tl_" + nid).get();
    await col.doc("_tl_" + nid).set(data);
    res = { nid, data };
    op.log.push({ id: "_tl_" + nid, prev: old.exists ? old.data() : null, next: data });
  } else if (!silent) toast("Under 1 minute of work · nothing logged", null, 5000);
  await col.doc("_timer").delete();
  tlTimer = null;
  tlPaintChip();
  op.log.push({ id: "_timer", prev: t, next: null });
  return res;
}
function tlEndMsg(mode, op, t, blk, res, endMs) {
  if (mode === "end") return tlFinish(op, t, blk, res, endMs);
  if (mode === "later") return tlLater(op, t, blk, res, endMs);
  return res ? "Stopped · logged " + tlWhen(res.data) : "";
}
/* stop the timer. mode: "later" (task stays open, the rest is planned), "end" (task done), else only log.
   A forgotten timer is ended at the time its owner names.
   Returns the logged session ({nid,data}), null when nothing was logged, false when stopping failed, "kept" when the
   owner let it run.
   hold: the caller shows the message itself (tlLastOp). */
async function tlStop(silent, mode, hold) {
  let t = tlTimer;
  if (!t || !col) return null;
  if (tlStopping || $("fgdlg").open) return false;
  tlLastOp = null;
  let asked = null;
  if (tlForgot(t, Date.now())) {
    asked = await tlForgotAsk(t);
    /* stopped or changed on another device meanwhile */
    if (asked && !(tlIsTimer(t) && tlTimer.startMs === t.startMs)) toast("The timer was changed meanwhile. Nothing was logged.");
    else if (asked) t = tlTimer;
    if (!asked || t !== tlTimer) return "kept";
  }
  const now = Date.now(),
    endMs = asked || (t.pausedAt && now - t.pausedAt >= TL_MIN_MS ? t.pausedAt : now);
  const op = tlNewOp({ timer: { ...t }, taskId: t.taskId || "" });
  let res = null,
    blk = null;
  tlStopping = true;
  try {
    if (!(await col.doc("_timer").get()).exists) {
      tlTimer = null;
      tlPaintChip();
      return null;
    }
    const task = items.has(t.taskId);
    if (task) blk = tlBlockOf(t, endMs);
    res = await tlLogTimer(op, t, endMs, t.blockKey || blk?.key || "", silent);
    if (!task) mode = undefined;
    op.msg = await tlEndMsg(mode, op, t, blk, res, endMs);
    tlLastOp = op;
    if (!hold && op.msg && (mode || !silent)) tlSay(op);
  } catch (x) {
    console.error(x);
    if (tlTimer) {
      toast("Could not stop the timer: " + (x.message || x));
      res = false;
    } else {
      tlLastOp = op;
      op.msg = tlLogged(res) + " · the rest could not be handled: saving failed";
      tlSay(op);
    }
  } finally {
    tlStopping = false;
  }
  return res;
}
