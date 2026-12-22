/* ---- "Add with AI": saving the cards ---- */
/* ask once before saving: a second click on the same button goes on */
function aiAsk(btn, flag, label, message) {
  btn.dataset[flag] = "1";
  btn.textContent = label;
  const m = document.createElement("span");
  m.className = "aimsg";
  m.textContent = message;
  btn.parentNode.appendChild(m);
}
/* true when the click only brought up a question: a guessed block time, or a missing deadline or duration */
function aiAsked(btn) {
  const guess = pending.filter((p) => !aiLocked(p) && p.blockGuess);
  if (guess.length && !btn.dataset.sureg) {
    const names = guess.map((p) => p.title).join(", ");
    aiAsk(btn, "sureg", "Add with this time", "Please check the block time first (" + names + ").");
    return true;
  }
  const miss = pending.filter((p) => !aiLocked(p) && p.kind === "todo" && (!p.due || !p.effort));
  if (miss.length && !btn.dataset.sure) {
    const who = miss.length + (miss.length > 1 ? " tasks are" : " task is");
    aiAsk(btn, "sure", "Add anyway", who + " missing a deadline or duration.");
    return true;
  }
  return false;
}
async function aiCreateEvent(p) {
  const inp = { summary: p.title, calendarId: calFor(await getCalIds(), p.cat) };
  if (p.allDay) {
    inp.allDay = true;
    inp.startTime = p.date + "T00:00:00";
    inp.endTime = ymd(addDays(parse(p.lastDate), 1)) + "T00:00:00";
  } else {
    inp.startTime = p.start + ":00";
    inp.endTime = p.end + ":00";
  }
  if (p.location) inp.location = p.location;
  if (p.note) inp.description = p.note;
  await mcp.callTool(GC, "create_event", inp);
}
/* one task or event card; run.events: the calendar has to be read again */
async function aiSaveCard(p, run) {
  if (p.tfErr && (p.kind === "todo" ? p.block : !p.allDay)) {
    p.state = "err";
    p.err = p.tfErr + ".";
    renderPending();
    return;
  }
  p.state = "busy";
  renderPending();
  try {
    if (p.kind === "todo") {
      if (p.block || (p.subs || []).some((s) => s.start)) run.events = true;
      await aiSaveTodo(p);
    } else {
      await aiCreateEvent(p);
      run.events = true;
    }
    p.state = "ok";
  } catch (err) {
    p.state = "err";
    p.err = aiError(p, err);
  }
  renderPending();
}
/* the "Add" button: every card that is not saved yet, one after the other */
async function aiSaveAll(btn) {
  if (aiAsked(btn)) return;
  btn.disabled = true;
  const run = { events: false };
  for (const p of pending) {
    if (aiLocked(p)) continue;
    if (p.kind === "log" || p.kind === "timer") {
      await aiSaveTime(p);
      renderPending();
    } else await aiSaveCard(p, run);
  }
  if (run.events && mcp) {
    try {
      await mcp.invalidate(GC, "list_events");
    } catch {
      /* the next refresh of the calendar shows the events */
    }
  }
}
function aiError(p, err) {
  const why = err && err.code ? errText(err) : (err && err.message) || "Error while adding.";
  if (p.kind !== "todo") return err && err.code ? why + " Not added." : why;
  return p.savedId ? "Task saved. " + why : why + " Not added.";
}
/* the task document of a card */
function aiDoc(p) {
  const effort =
    p.effort ||
    (p.subs || []).reduce((m, s) => m + (s.min || 0), 0) ||
    (p.block ? Math.round((parseDT(p.block.end) - parseDT(p.block.start)) / 6e4) : 0);
  return {
    title: p.title,
    cat: p.cat,
    due: p.due,
    time: p.time,
    effort,
    repeat: p.repeat,
    subs: (p.subs || []).map((s) => ({ t: s.t, d: false })),
    flexible: false,
    note: p.note,
    done: false,
    created: Date.now(),
  };
}
/* task, then its parts or its block. The card remembers what worked (savedId, booked, blockPlan),
   so trying again does only what is missing. Throws with a message. */
async function aiSaveTodo(p) {
  if (!col) throw { message: "No connection to task storage." };
  const doc = aiDoc(p);
  p.okMsg = "";
  if (!p.savedId) {
    const ref = col.doc();
    await ref.set(doc);
    p.savedId = ref.id;
  } else {
    const { subs, done, created, effort, ...edits } = doc; // what was changed on the card since
    await col
      .doc(p.savedId)
      .update(Object.values(p.booked || {}).some((m) => m.id) ? edits : { ...edits, effort, subs });
  }
  await aiParts(p, doc);
  if (p.block)
    try {
      await aiBlock(p);
    } catch (e) {
      throw { message: "The calendar block failed: " + (e && e.code ? errText(e) : (e && e.message) || "error") };
    }
}
async function aiParts(p, doc) {
  const timed = (p.subs || [])
    .map((s, k) =>
      s.start
        ? {
            key: "sub:" + p.savedId + ":" + k,
            a: parseDT(s.start),
            b: new Date(+parseDT(s.start) + (s.min || 60) * 6e4),
          }
        : null,
    )
    .filter(Boolean);
  if (!timed.length) return;
  p.booked = p.booked || {};
  const missing = () => timed.filter((x) => !p.booked[x.key]?.done).length;
  if (!missing() && p.booked.linked) return;
  await bookParts(p.savedId, timed, { ...doc, id: p.savedId }, p.booked);
  const n = missing();
  if (n)
    throw { message: n + " of " + timed.length + (timed.length === 1 ? " part" : " parts") + " could not be booked." };
  if (!p.booked.linked) throw { message: "The parts were booked, but the task could not be updated." };
}
/* the block of an "Add with AI" task. p.blockPlan remembers the event once it exists, so that
   trying again only moves or links it and never creates a second one. */
async function aiBlock(p) {
  const { start, end } = p.block,
    sig = [p.cat, p.title, start, end].join("|"),
    warn = [];
  if (!p.blockPlan) {
    const cal = calFor(await getCalIds(), p.cat);
    const r = await mcp.callTool(GC, "create_event", {
        summary: p.title,
        calendarId: cal,
        startTime: start + ":00",
        endTime: end + ":00",
        description: APPMARK,
      }),
      nid = evIdOf(r);
    if (!nid) {
      p.okMsg = "Task added without its block: the event is in Google Calendar but could not be linked.";
      return;
    }
    p.blockPlan = { eventId: nid, calId: cal, start, end };
  } else if (p.blockSig !== sig)
    p.blockPlan = await placeBlock(
      { title: p.title, cat: p.cat, plan: p.blockPlan, id: p.savedId },
      parseDT(start),
      parseDT(end),
      p.title,
      warn,
    );
  p.blockSig = sig;
  if (!(await patch(p.savedId, { plan: p.blockPlan })))
    throw new Error("it is in Google Calendar, but could not be linked to the task.");
  if (warn.length) p.okMsg = "Added" + warnTxt(warn);
}
/* ----- log and timer cards: one function per action ----- */
/* the card cannot do this: show why. Always false */
function aiRefuse(p, why) {
  p.state = "err";
  p.err = why;
  return false;
}
/* "Since" of a start card as a time today; { error } when it cannot be used */
function aiSince(text) {
  if (!text) return { since: null };
  const a = tlParseHM(text);
  if (!a) return { error: "Since: enter a time like 09:10." };
  const d = new Date();
  d.setHours(a[0], a[1], 0, 0);
  return +d > Date.now() + 6e4 ? { error: "Since is in the future." } : { since: +d };
}
/* the key of today's open block of a task */
function aiTodayBlock(taskId) {
  try {
    return (tlPlanItems(today()).find((x) => x.kind === "task" && x.taskId === taskId && !x.done) || {}).key || "";
  } catch {
    return "";
  }
}
/* each: true when done, false when the card says why not; they throw when the storage failed */
async function aiTimerStart(p) {
  const { since, error } = aiSince(p.since);
  if (error) {
    p.err = error;
    return false;
  }
  const r = p.ref || "",
    ev = r.startsWith("e:");
  const block = !ev && r ? aiTodayBlock(r) : "";
  if (!(await tlStart(ev ? "" : r, ev ? r : block, false, since || undefined)))
    throw new Error("the timer could not be started.");
  p.okMsg = "Timer started" + (since ? " at " + hm(new Date(since)) : "");
  return true;
}
async function aiTimerPause(p, t) {
  if (t.pausedAt) return aiRefuse(p, "The timer is already paused.");
  if (!(await tlPause())) throw new Error("the timer could not be paused.");
  p.okMsg = "Timer paused";
  return true;
}
async function aiTimerResume(p, t) {
  if (!t.pausedAt) return aiRefuse(p, "The timer is not paused.");
  if (!(await tlResume())) throw new Error("the timer could not be resumed.");
  p.okMsg = "Timer resumed";
  return true;
}
async function aiTimerStop(p) {
  const r = await tlStop(true, p.action === "finish" ? "end" : "later");
  if (r === false) throw new Error("the timer could not be stopped.");
  p.okMsg =
    (tlLastOp?.msg && [tlLastOp.msg, ...tlLastOp.said].join(" · ")) ||
    (r ? "Stopped · logged " + tlFmt(tlMinutes(r.data)) : "Stopped · nothing logged");
  return true;
}
const aiTimerActions = { pause: aiTimerPause, resume: aiTimerResume, stop: aiTimerStop, finish: aiTimerStop };
async function aiSaveTimer(p) {
  const t = tlTimer;
  try {
    if (p.action !== "start" && !t) return aiRefuse(p, "No timer is running.");
    const run = p.action === "start" ? aiTimerStart : aiTimerActions[p.action];
    if (await run(p, t)) p.state = "ok";
  } catch (x) {
    aiRefuse(p, "Didn't work: " + (x.message || x));
  }
}
/* the times of a log card, or why they cannot be saved */
function aiLogCheck(p) {
  const odd = aiLogMismatch(p) || /^Please type/.test(p.tfErr || "");
  const cand = odd ? null : aiLogCand(p);
  if (odd) return { error: p.tfErr + "." };
  return { cand, error: cand ? tlValidate(cand, Date.now()) : "Enter two of start, duration and end." };
}
/* ask once before logging over other entries */
function aiOverlapAsked(p, cand) {
  const clash = tlConflicts([...tlMap.values()], cand, null);
  if (!clash.length || p.warned) return false;
  p.warned = true;
  p.warn = true;
  const when = clash.map((c) => hm(new Date(c.startMs)) + "–" + hm(new Date(c.endMs))).join(", ");
  p.err = `Overlaps ${clash.length} logged entr${clash.length === 1 ? "y" : "ies"} (${when}). Press Add again to keep both.`;
  return true;
}
/* task, part and title of the entry of a log card for an event, a task or neither */
function aiLogTarget(p) {
  const r = p.ref || "",
    ev = r.startsWith("e:") ? tlEvFind(r) : null;
  if (ev)
    return { taskId: "", title: ev.title || "Event", course: "", about: ev.title, eventKey: r, cat: ev.cat || "" };
  const it = items.get(r) || {},
    par = it.parent ? items.get(it.parent) : null;
  return {
    taskId: it.id ? r : "",
    title: it.title ? (par ? par.title + " › " + it.title : it.title) : p.title || "General work",
    course: par ? it.title || "" : "",
    about: (par?.title || "") + " " + (it.title || p.title || ""),
    eventKey: "",
    cat: "",
  };
}
function aiLogData(p, cand) {
  const to = aiLogTarget(p);
  return {
    startMs: cand.startMs,
    endMs: cand.endMs,
    taskId: to.taskId,
    title: to.title,
    course: to.course,
    activity: p.activity || tlActFor(to.about),
    note: p.note || "",
    source: "ai",
    created: Date.now(),
    edited: Date.now(),
    eventKey: to.eventKey,
    cat: to.cat,
  };
}
async function aiSaveLog(p) {
  const { cand, error } = aiLogCheck(p);
  if (error) {
    p.err = error;
    return;
  }
  if (aiOverlapAsked(p, cand)) return;
  const data = aiLogData(p, cand);
  p.state = "busy";
  renderPending();
  try {
    const nid = col.doc().id;
    await col.doc("_tl_" + nid).set(data);
    p.savedId = nid;
    p.state = "ok";
    p.okMsg = "Logged " + tlWhen(data);
  } catch (x) {
    aiRefuse(p, "Not saved: " + (x.message || x));
  }
}
async function aiSaveTime(p) {
  if (!col) return void aiRefuse(p, "No connection to storage.");
  if (p.state === "err") {
    p.state = "";
    p.err = "";
  }
  if (p.kind === "timer") await aiSaveTimer(p);
  else await aiSaveLog(p);
}
