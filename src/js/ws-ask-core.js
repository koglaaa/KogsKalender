/* ---- Workspace: checks for the assistant (no DOM, no storage) ----
   What Claude proposes is untrusted: only the fields named here get through, each with its limits.
     waCheck(raw, ctx) → {ok:true, action} | {ok:false, error}; error is written for Claude, so that it can correct itself
        ctx {now, week, tasks: [{id,name,cat,due,time,split,from}] | null, goals: [{id,name,cat,from,to}] | null}; null = area off
        action {type, name, cat, s, e (ms), place, note, due, time, effort, taskId, goalId, items, week}
        types: event, task (s and e: its time block), block (time block of an existing task), session (of a goal), buy
     waClash(actions, busy) → {id: [{name,s,e,by:"event"|"proposal",key}]}; busy as lwBusy gives it
     waSame(a, b)     the same proposal twice?           waTrim(chat)  at most 40 messages and WA_BYTES
     waSpan(input, maxDays) → [from, to] or an Error     waFree(busy, windows, minMinutes, now) → free time per day
     waFormat(text) → safe HTML: paragraphs, line breaks, "- " lists, **bold** */
/*WA-CORE-START*/
const WA_TYPES = ["event", "task", "block", "session", "buy"];
const WA_CATS = ["Uni", "Tutoring", "Privat"];
const WA_AHEAD = 120;
const WA_KEEP = 40;
const WA_BYTES = 180 * 1024;
const WA_GAP = 15 * 6e4;
const waText = (x, n = 200) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, n) : "");
const waIsDay = (x) => typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x) && lfYmd(lfParse(x)) === x;
const waNo = (error) => {
  throw new Error(error);
};

/* ---------- one proposed action ---------- */
/* "2027-01-12T17:30" in the time of this device, or with an offset → ms */
function waTime(x, field) {
  const m = /^(\d{4}-\d\d-\d\d)T([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?(Z|[+-]\d\d:\d\d)?$/.exec(
    typeof x === "string" ? x : "",
  );
  if (!m || !waIsDay(m[1])) return waNo(`${field} must be a real local time like 2027-01-12T17:30.`);
  const d = new Date(x);
  /* 02:30 does not exist on the night the clocks change */
  if (!m[5] && (lfYmd(d) !== m[1] || d.getHours() !== +m[2])) return waNo(`${field} does not exist on that day.`);
  return +d;
}
function waTimes(raw, ctx) {
  const s = waTime(raw.start, "start"),
    e = waTime(raw.end, "end"),
    min = (e - s) / 6e4;
  if (s < ctx.now) waNo("start is in the past. Propose a time from now on.");
  if (lfDiff(lfYmd(ctx.now), lfYmd(s)) > WA_AHEAD) waNo(`start is more than ${WA_AHEAD} days ahead.`);
  if (min < 5) waNo("end must be at least 5 minutes after start.");
  if (min > 720) waNo("It must not be longer than 12 hours.");
  return { s, e };
}
const waCat = (x) => (WA_CATS.includes(x) ? x : waNo(`cat must be one of ${WA_CATS.join(", ")}.`));
const waNamed = (x) => waText(x) || waNo("name is missing.");
/* the block of a task ends before its deadline; a deadline that is over cannot be kept any more */
function waBefore(task, s, e, now) {
  if (!task.due) return;
  const until = +new Date(task.due + "T" + (task.time || "23:59")) + (task.time ? 0 : 6e4);
  if (until > now && e > until)
    waNo(`The block must end before the deadline of the task (${task.due}${task.time ? " " + task.time : ""}).`);
}
function waDue(raw, now) {
  if (raw.due == null || raw.due === "") return { due: "", time: "" };
  const days = waIsDay(raw.due) ? lfDiff(lfYmd(now), raw.due) : -1;
  if (days < 0 || days > WA_AHEAD) waNo(`due must be a day like 2027-01-12, from today to ${WA_AHEAD} days ahead.`);
  if (raw.time != null && raw.time !== "" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(raw.time))
    waNo("time (of the deadline) must look like 14:00.");
  return { due: raw.due, time: raw.time || "" };
}
const WA_CHECKS = {
  event: (raw, ctx) => ({
    ...{ name: waNamed(raw.name), cat: waCat(raw.cat), ...waTimes(raw, ctx) },
    ...{ place: waText(raw.place), note: waText(raw.note) },
  }),
  task(raw, ctx) {
    const effort = raw.effort == null ? 0 : Math.round(+raw.effort);
    if (raw.effort != null && !(effort >= 5 && effort <= 6000)) waNo("effort is in minutes, from 5 to 6000.");
    const out = {
      name: waNamed(raw.name),
      cat: waCat(raw.cat),
      ...waDue(raw, ctx.now),
      effort,
      note: waText(raw.note),
    };
    if (raw.start == null && raw.end == null) return out;
    const { s, e } = waTimes(raw, ctx);
    waBefore(out, s, e, ctx.now);
    return { ...out, s, e };
  },
  block(raw, ctx) {
    if (!ctx.tasks) waNo("Tasks are switched off, so no task can be planned.");
    const task = ctx.tasks.find((t) => t.id === raw.taskId);
    if (!task) waNo("taskId is not an open task. Use an id from tasks_list.");
    if (task.split) waNo("This task is split into parts. Plan the parts by their own ids.");
    const { s, e } = waTimes(raw, ctx);
    waBefore(task, s, e, ctx.now);
    return { taskId: task.id, name: task.name, cat: task.cat, s, e, from: task.from || "" };
  },
  session(raw, ctx) {
    if (!ctx.goals) waNo("Goals are switched off, so no session can be planned.");
    const goal = ctx.goals.find((g) => g.id === raw.goalId);
    if (!goal) waNo("goalId is not a routine that can be planned. Use an id from goals_get with canPlan true.");
    const { s, e } = waTimes(raw, ctx),
      d = lfYmd(s);
    if ((goal.from && d < goal.from) || (goal.to && d > goal.to)) waNo("The goal does not run on that day.");
    return { goalId: goal.id, name: goal.name, cat: goal.cat, s, e };
  },
  buy(raw, ctx) {
    const list = Array.isArray(raw.items) ? raw.items : [],
      items = [];
    if (list.length > 40) waNo("At most 40 items in one action.");
    for (const x of list) {
      const n = waText(x?.n, 80),
        q = x?.q == null ? null : +x.q;
      if (!n) waNo("Every item needs a name n.");
      if (q !== null && !(q > 0 && q <= 1e5)) waNo("q must be a positive number, or be left out.");
      items.push({ n, q, u: q === null ? "" : waText(x.u, 20) });
    }
    return items.length ? { name: "Shopping", items, week: ctx.week } : waNo("items is empty.");
  },
};
function waCheck(raw, ctx) {
  if (!raw || typeof raw !== "object" || !WA_TYPES.includes(raw.type))
    return { ok: false, error: `type must be one of ${WA_TYPES.join(", ")}.` };
  try {
    return { ok: true, action: { type: raw.type, ...WA_CHECKS[raw.type](raw, ctx) } };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

/* ---------- several actions ---------- */
/* touching is not overlapping; the block that a task has already is the one that moves */
function waClash(actions, busy) {
  const timed = actions.filter((a) => a.s && a.e),
    meets = (a, b) => a.s < b.e && b.s < a.e,
    out = {};
  for (const a of timed) {
    const events = (busy || [])
      .filter((x) => x.blocks !== false && meets(a, x) && (!x.id || (x.id !== a.eventId && x.id !== a.from)))
      .map((x) => ({
        name: x.name || "(no title)",
        s: x.s,
        e: x.e,
        by: "event",
        key: `${x.id || x.name}@${x.s}-${x.e}`,
      }));
    const others = timed
      .filter((b) => b !== a && b.id !== a.id && meets(a, b))
      .map((b) => ({ name: b.name, s: b.s, e: b.e, by: "proposal", key: b.id }));
    if (events.length || others.length) out[a.id] = [...events, ...others];
  }
  return out;
}
const waItemKey = (a) =>
  (a.items || [])
    .map((x) => x.n.toLowerCase() + "|" + (x.q ?? ""))
    .sort()
    .join(";");
function waSame(a, b) {
  if (a.type !== b.type || (a.s || 0) !== (b.s || 0) || (a.e || 0) !== (b.e || 0)) return false;
  if (a.type === "block") return a.taskId === b.taskId;
  if (a.type === "session") return a.goalId === b.goalId;
  if (a.type === "buy") return a.week === b.week && waItemKey(a) === waItemKey(b);
  return a.name.toLowerCase() === b.name.toLowerCase() && (a.due || "") === (b.due || "");
}
const waSize = (x) => new TextEncoder().encode(JSON.stringify(x)).length;
/* the oldest messages go first; an answer never stays without its question */
function waTrim(chat) {
  let msgs = (chat.msgs || []).slice(-WA_KEEP);
  while (msgs.length && (msgs[0].role !== "user" || waSize(msgs) > WA_BYTES)) msgs = msgs.slice(1);
  return { ...chat, msgs };
}

/* ---------- days and free time ---------- */
function waSpan(input, maxDays) {
  const { from, to } = input || {};
  if (!waIsDay(from) || !waIsDay(to)) waNo("from and to must be days like 2027-01-12.");
  if (to < from) waNo("to is before from.");
  if (lfDiff(from, to) >= maxDays) waNo(`At most ${maxDays} days in one call.`);
  return [from, to];
}
/* windows [{d, a, b}] in ms. An event keeps 15 min before and after itself free. */
function waFree(busy, windows, minMinutes, now) {
  const hard = busy.filter((x) => x.blocks !== false).sort((x, y) => x.s - y.s);
  return windows.map((w) => {
    const free = [];
    let from = Math.max(w.a, Math.ceil(now / WA_GAP) * WA_GAP);
    const add = (to) => {
      if (to - from >= Math.max(5, minMinutes) * 6e4) free.push({ s: from, e: to });
    };
    for (const x of hard) {
      if (x.e + WA_GAP <= from || x.s - WA_GAP >= w.b) continue;
      add(x.s - WA_GAP);
      from = Math.max(from, x.e + WA_GAP);
    }
    add(w.b);
    return { ...w, free };
  });
}

/* ---------- the answer as HTML ---------- */
const waEsc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function waFormat(text) {
  const inline = (s) => waEsc(s).replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>"),
    out = [];
  let lines = [],
    items = [];
  const flush = () => {
    if (lines.length) out.push(`<p>${lines.join("<br>")}</p>`);
    if (items.length) out.push(`<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`);
    lines = [];
    items = [];
  };
  for (const line of String(text || "").split(/\r?\n/)) {
    const item = /^\s*[-*•]\s+(.*)$/.exec(line);
    if (!line.trim()) flush();
    else if (item) {
      if (lines.length) flush();
      items.push(inline(item[1]));
    } else {
      if (items.length) flush();
      lines.push(inline(line.replace(/^#+\s+/, "")));
    }
  }
  flush();
  return out.join("");
}
/*WA-CORE-END*/
