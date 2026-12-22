/* ---------- ending work (F3): Continue later, Finish, and moving what is left ----------
   Planner places live in "_dp_<date>" only; Google Calendar is never written for them.
   An "op" is one press of a button: {timer, expect, log, taskId, title, rest, msg}. log holds every stored step, so
   that one Undo takes all of it back; rest = {min, from:{key,day,extra}|null} is what can still be moved. */
const TL_DAY_END = 22,
  TL_LOOK_DAYS = [14, 63];
let tlLastOp = null;
const tlNewOp = (fields) => ({
  timer: null,
  expect: null,
  log: [],
  taskId: "",
  title: "",
  cat: "",
  rest: null,
  msg: "",
  said: [],
  ...fields,
});
/* collects changes of planner days, read fresh from storage */
function dpEdit() {
  const docs = new Map();
  return {
    async day(k) {
      if (!docs.has(k)) {
        const d = await col.doc("_dp_" + k).get(),
          prev = d.exists ? d.data() : null,
          next = structuredClone(prev || {});
        next.moves = next.moves || {};
        next.extras = next.extras || [];
        docs.set(k, { prev, next, was: JSON.stringify(next) });
      }
      return docs.get(k).next;
    },
    steps() {
      return [...docs]
        .filter(([, v]) => JSON.stringify(v.next) !== v.was)
        .map(([k, v]) => ({ id: "_dp_" + k, prev: v.prev, next: v.next }));
    },
  };
}
/* store all steps or none of them */
async function tlApply(steps, op) {
  const done = [];
  if (!(await runSteps(steps, done))) {
    if (await revertSteps(done)) op.said.push("Part of the planner change could not be taken back.");
    return false;
  }
  op.log.push(...done);
  for (const s of done) if (s.id.startsWith("_dp_")) tlDayPlans[s.id.slice(4)] = s.next || {};
  return true;
}
/* put the block {key,day,extra} where at={s,e} says, or take it out of the planner (at.gone) */
async function tlSetBlock(edit, blk, at) {
  const dp = await edit.day(blk.day);
  if (!blk.extra) {
    dp.moves[blk.key] = { s: at.s, e: at.e, ...(at.gone ? { gone: true } : {}) };
    return;
  }
  const i = dp.extras.findIndex((x) => x.key === blk.key);
  if (i < 0) return;
  if (at.gone) dp.extras.splice(i, 1);
  else dp.extras[i] = { ...dp.extras[i], s: at.s, e: at.e };
}
const tlDayOfKey = (key, fallback) => {
  const m = /\|(\d{4}-\d{2}-\d{2})T/.exec(key || "");
  if (m) return m[1];
  const hit = Object.entries(tlDayPlans).find(([, dp]) => (dp.extras || []).some((x) => x.key === key));
  return hit ? hit[0] : fallback;
};
/* the planned block a timer belongs to, on the day of the block (also after midnight), or null */
function tlBlockOf(t, endMs) {
  const day = tlDayOfKey(t.blockKey, ymd(new Date(t.startMs))),
    plan = tlPlanItems(parse(day));
  const b =
    plan.find((x) => x.key === t.blockKey) ||
    plan.find((x) => x.kind === "task" && x.taskId === t.taskId && x.s <= endMs && x.e >= t.startMs);
  return b ? { ...b, day, extra: !!b.extra } : null;
}
/* what the planner shows: blocks of open tasks at their places, and the calendar events they stand for */
function tlPlanBusy(skipKey) {
  const linked = new Set(),
    blocks = [];
  const add = (key, s, e, title, cat) => {
    if (key !== skipKey && e > s) blocks.push({ key, s, e, title, cat });
  };
  for (const it of items.values()) {
    const p = it.plan;
    if (it.done || !p?.start || !p?.end) continue;
    if (p.eventId) linked.add(p.eventId);
    const key = "t:" + it.id + "|" + p.start,
      mv = tlDayPlans[p.start.slice(0, 10)]?.moves?.[key];
    if (!mv?.gone) add(key, mv ? mv.s : +parseDT(p.start), mv ? mv.e : +parseDT(p.end), it.title, it.cat);
  }
  for (const dp of Object.values(tlDayPlans))
    for (const x of dp.extras || []) if (!items.get(x.taskId)?.done) add(x.key, x.s, x.e, x.title, x.cat);
  return { linked, blocks };
}
/* busy times until n days from today; multi-day appointments count. Throws when the calendar cannot be read */
async function tlBusyFor(n, skipKey) {
  const cal = await busyBetween(today(), addDays(today(), n), [], true),
    { linked, blocks } = tlPlanBusy(skipKey);
  return [...cal.filter((x) => !linked.has(x[2].id)).map((x) => ({ s: +x[0], e: +x[1] })), ...blocks];
}
/* today from now (after midnight: from the start of the day's hours), later working days; never past 22:00 */
function tlRestWindows(n) {
  const now = new Date(),
    out = [];
  for (let i = 0; i < n; i++) {
    const d = addDays(today(), i),
      w = dayWindow(d),
      end = +atH(d, TL_DAY_END);
    if (i === 0) out.push({ from: now.getHours() < 6 ? Math.max(+now, +w.a) : +now, to: end });
    else if (w.work) out.push({ from: +w.a, to: Math.min(+w.b, end) });
  }
  return out;
}
async function tlNextFree(len, skipKey) {
  for (const n of TL_LOOK_DAYS) {
    const slot = tlFreeSlot(await tlBusyFor(n, skipKey), tlRestWindows(n), len);
    if (slot) return slot;
  }
  return null;
}
/* a day the user asked for: its own hours, whatever kind of day it is */
async function tlTomorrow(len, skipKey) {
  const d = addDays(today(), 1),
    w = dayWindow(d),
    win = { from: +w.a, to: Math.min(+w.b, +atH(d, TL_DAY_END)) };
  return tlFreeSlot(await tlBusyFor(2, skipKey), [win], len);
}
const tlSlotDay = (ms) => {
  const d = new Date(ms),
    n = Math.round((new Date(ms).setHours(0, 0, 0, 0) - today()) / 864e5);
  return n === 0
    ? "today"
    : n === 1
      ? "tomorrow"
      : WD[d.getDay()] + " " + pad(d.getDate()) + "." + pad(d.getMonth() + 1) + ".";
};
const tlLate = (taskId, end) => {
  const it = items.get(taskId),
    due = it && dlEnd(it);
  return !!due && end > +due;
};
const tlWhere = (op, s) =>
  "rest " +
  tlFmt(op.rest.min) +
  " " +
  tlSlotDay(s.s) +
  " " +
  hm(new Date(s.s)) +
  (tlLate(op.taskId, s.e) ? " · after the deadline" : "");
/* move the rest of op to at={s,e}; at=null: decide later (no block, the task counts as "to plan") */
async function tlPlaceRest(op, at) {
  const edit = dpEdit(),
    from = op.rest.from,
    it = items.get(op.taskId);
  let to = null;
  if (from) await tlSetBlock(edit, from, { ...from, gone: true });
  if (at) {
    const day = ymd(new Date(at.s)),
      key = "x:" + op.taskId + "|" + Date.now();
    (await edit.day(day)).extras.push({ key, taskId: op.taskId, title: op.title, cat: op.cat, s: at.s, e: at.e });
    to = { key, day, extra: true, s: at.s, e: at.e };
  }
  const steps = edit.steps();
  if (it) {
    const next = bare(it);
    if (at) delete next.rest;
    else next.rest = { min: op.rest.min, plan: it.plan?.start || "" };
    if (JSON.stringify(next) !== JSON.stringify(bare(it))) steps.push({ id: op.taskId, prev: bare(it), next });
  }
  if (!(await tlApply(steps, op))) return false;
  op.rest.from = to;
  return true;
}
/* later task blocks move back when work that was running over the end of its block covered them; written once */
async function tlPushLater(op, blk, t, endMs, nid) {
  if (!blk || endMs <= blk.e || t.startMs >= blk.e) return;
  const plan = tlPlanItems(parse(blk.day)),
    worked = new Set([...tlMap.values()].filter((e) => e.id !== nid).map((e) => e.blockKey));
  const later = plan.filter(
    (x) =>
      x.kind === "task" && x.key !== blk.key && x.taskId !== op.taskId && !x.done && x.s >= blk.e && !worked.has(x.key),
  );
  const fixed = plan.filter((x) => x.kind !== "task" && !x.muted);
  const moved = tlPushBack(later, fixed, endMs, +atH(parse(blk.day), TL_DAY_END));
  if (!moved.length) return;
  const edit = dpEdit(),
    ok = moved.filter((m) => !m.stuck);
  for (const m of ok) await tlSetBlock(edit, { key: m.key, day: blk.day, extra: !!m.extra }, m);
  if (!(await tlApply(edit.steps(), op))) return op.said.push("Later blocks could not be moved.");
  if (ok.length) op.said.push(ok.length + " later block" + (ok.length === 1 ? "" : "s") + " moved back");
  for (const m of moved) if (m.stuck) op.said.push("“" + m.title + "” stays: no room before 22:00");
}
/* the block's time after now is free again. A block without logged time, or one that has not begun, leaves */
async function tlCutBlock(op, blk, endMs, worked) {
  if (!blk || endMs >= blk.e) return true;
  const edit = dpEdit();
  const at = !worked || endMs <= blk.s ? { s: blk.s, e: blk.e, gone: true } : { s: blk.s, e: endMs };
  await tlSetBlock(edit, blk, at);
  return tlApply(edit.steps(), op);
}
/* how long the rest is, and why there is none */
function tlRestOf(t, blk, res) {
  const it = items.get(t.taskId),
    others = [...tlMap.values()].filter((e) => e.id !== res?.nid);
  const mine = res ? tlMinutes(res.data) : 0,
    sum = (f) => tlSum(others.filter(f));
  const later = tlOpenBlocks([t.taskId]).filter((b) => b.key !== blk?.key && b.s > Date.now());
  if (!blk && later.length)
    return { min: 0, why: "next block " + tlSlotDay(later[0].s) + " " + hm(new Date(later[0].s)) + " stays" };
  const planned = blk ? Math.round((blk.e - blk.s) / 6e4) : 0;
  const blockLogged = blk ? sum((e) => e.blockKey === blk.key) + mine : 0;
  const estimate = (+it.effort || 0) - later.reduce((m, b) => m + Math.round((b.e - b.s) / 6e4), 0);
  const min = tlRestMin({ planned, blockLogged, estimate, taskLogged: sum((e) => e.taskId === t.taskId) + mine });
  return { min, blockLogged, why: "Rest not planned" };
}
const tlLogged = (res) => (res ? "Logged " + tlFmt(tlMinutes(res.data)) : "Nothing logged (under 1 minute)");
/* "Continue later": the task stays open, what is left goes into the next free slot */
async function tlLater(op, t, blk, res, endMs) {
  const it = items.get(t.taskId),
    rest = tlRestOf(t, blk, res),
    worked = rest.blockLogged ?? 1;
  Object.assign(op, { title: blk?.title || it.title, cat: blk?.cat || it.cat });
  if (!(await tlCutBlock(op, blk, endMs, worked))) {
    if (rest.min) op.rest = { min: rest.min, from: null };
    return tlLogged(res) + " · the planner could not be saved, nothing was moved";
  }
  await tlPushLater(op, blk, t, endMs, res?.nid);
  if (!rest.min) return tlLogged(res) + " · " + rest.why;
  op.rest = { min: rest.min, from: null };
  const fail = (why) => tlLogged(res) + " · rest " + tlFmt(rest.min) + " not planned: " + why;
  let slot;
  try {
    slot = await tlNextFree(rest.min, blk?.key);
  } catch (e) {
    console.error(e);
    return fail("the calendar could not be read");
  }
  if (!slot) return fail("no free time found");
  if (!(await tlPlaceRest(op, slot))) return fail("saving failed");
  return tlLogged(res) + " · " + tlWhere(op, slot);
}
/* take the task's planner blocks that start after now out of the planner; returns their times */
async function tlDropLater(op, taskId, released) {
  const edit = dpEdit(),
    now = Date.now(),
    out = [];
  for (const b of tlOpenBlocks([taskId]).filter((b) => b.s > now)) {
    if (b.cal && !b.moved) continue; // the calendar block itself: finishing releases it
    await tlSetBlock(edit, { key: b.key, day: b.day, extra: !b.cal }, { s: b.s, e: b.e, gone: true });
    if (!(b.cal && released)) out.push(b.s);
  }
  if (!(await tlApply(edit.steps(), op))) {
    op.said.push("Its later planner blocks could not be removed.");
    return [];
  }
  return out;
}
/* "Finish": done, later blocks of the task go, the message names them */
async function tlFinish(op, t, blk, res, endMs) {
  const id = t.taskId,
    it = items.get(id),
    name = t.title || it.title;
  const cal = it.plan?.start && parseDT(it.plan.start) > new Date() ? +parseDT(it.plan.start) : 0;
  tlNoOffer = true;
  let u = false;
  try {
    if (!it.done) u = await toggle(id, false, true);
  } finally {
    tlNoOffer = false;
  }
  if (!it.done && !u) {
    tlNotDone = true;
    return name + ": time logged, but not marked done";
  }
  if (u) {
    op.log.push({ run: u.undo });
    op.said.push(...new Set(u.warn));
  }
  const d = cal && (await col.doc(id).get()),
    released = !!d && d.exists && !d.data().plan;
  const removed = [...(await tlDropLater(op, id, released)), ...(released ? [cal] : [])].sort();
  await tlPushLater(op, blk, t, endMs, res?.nid);
  const gone = removed.map((s) => tlSlotDay(s) + " " + hm(new Date(s))).join(", ");
  return (
    "✓ " +
    name +
    " done · " +
    tlLogged(res).toLowerCase() +
    (gone ? " · removed later block" + (removed.length === 1 ? "" : "s") + ": " + gone : "")
  );
}
/* the message of an op with "Change" and "Undo"; shown again after each change */
function tlSay(op) {
  const text = [op.msg, ...op.said].join(" · ");
  const act = op.rest ? { label: "Change", fn: () => tlChangeOpen(op, true) } : null;
  toast(text, op.log.length ? () => tlUndo(op) : null, 12000, act);
}
/* one Undo for everything the op stored, newest first */
async function tlUndo(op) {
  const mine = [op.timer, op.expect].filter(Boolean);
  if (mine.length && tlTimer && !mine.some(tlIsTimer))
    return toast("Another timer is running, so nothing was undone. Stop it first, then undo by hand.", null, 10000);
  while (op.log.length) {
    const s = op.log[op.log.length - 1];
    let ok = false;
    try {
      ok = s.run ? await s.run() : await stepWrite({ id: s.id, prev: s.next, next: s.prev });
    } catch (e) {
      console.error(e);
    }
    if (!ok)
      return toast(
        "Undo could not be finished because saving failed. Press Undo to try again.",
        () => tlUndo(op),
        15000,
      );
    op.log.pop();
    if (s.id?.startsWith("_dp_")) tlDayPlans[s.id.slice(4)] = s.prev || {};
  }
  toast("Undone", null, 4000);
}
/* ----- "Change": tomorrow, another time, or later ----- */
let mv = null;
async function tlChangeOpen(op, fromToast) {
  const me = (mv = { op, fromToast, tom: null, kept: false });
  $("mvTitle").textContent = "Move “" + op.title + "”";
  $("mvSub").textContent = tlFmt(op.rest.min) + " to plan";
  $("mvErr").hidden = true;
  const note = $("mvTomTxt"),
    btn = $("mvdlg").querySelector('[data-mv="tom"]');
  note.textContent = "Looking at your calendar …";
  note.classList.remove("warn");
  btn.disabled = true;
  $("mvdlg").showModal();
  try {
    me.tom = await tlTomorrow(op.rest.min, op.rest.from?.key);
  } catch (e) {
    console.error(e);
    if (mv === me) note.textContent = "The calendar could not be read.";
    return;
  }
  if (mv !== me) return;
  if (!me.tom) {
    note.textContent = "No free time tomorrow";
    return;
  }
  const late = tlLate(op.taskId, me.tom.e);
  note.textContent = hm(new Date(me.tom.s)) + "–" + hm(new Date(me.tom.e)) + (late ? " · after the deadline" : "");
  note.classList.toggle("warn", late);
  btn.disabled = false;
}
/* store the new place, then say it, with the same Undo */
async function tlChangeTo(op, at) {
  op.said = [];
  if (!(await tlPlaceRest(op, at))) return false;
  op.msg = at ? tlWhere(op, at).replace(/^rest/, "Rest") : "Rest " + tlFmt(op.rest.min) + " left to plan";
  tlSay(op);
  return true;
}
async function tlPick(op, fromToast) {
  const it = items.get(op.taskId);
  if (!it) return;
  const { linked, blocks } = tlPlanBusy(op.rest.from?.key);
  let saved = false;
  $("pdlg").addEventListener(
    "close",
    () => {
      if (!saved && fromToast) tlSay(op);
    },
    { once: true },
  );
  await openPlanner({
    task: it,
    minutes: op.rest.min,
    after: new Date(),
    title: "Move the rest of “" + op.title + "”",
    planner: {
      hide: linked,
      blocks: blocks.map((b) => [new Date(b.s), new Date(b.e), { id: "dp:" + b.key, summary: b.title }, b.cat]),
    },
    onSave: async ({ start, end }) => {
      saved = true;
      if (!(await tlChangeTo(op, { s: +start, e: +end }))) {
        saved = false;
        throw new Error("Saving failed, nothing was moved.");
      }
    },
  });
}
$("mvdlg").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-mv]");
  if (!b || !mv) return;
  const { op, fromToast, tom } = mv,
    a = b.dataset.mv;
  if (a === "cancel") return $("mvdlg").close();
  mv.kept = true;
  if (a === "pick") {
    $("mvdlg").close();
    return tlPick(op, fromToast);
  }
  if (!(await tlChangeTo(op, a === "tom" ? tom : null))) {
    $("mvErr").textContent = "Saving failed, nothing was moved.";
    $("mvErr").hidden = false;
    return;
  }
  $("mvdlg").close();
});
$("mvdlg").addEventListener("close", () => {
  if (mv && !mv.kept && mv.fromToast) tlSay(mv.op);
  mv = null;
});
/* "Change" or "Move" on the card of a block in the Time tab */
function tlCanMove(b, worked) {
  return b.kind === "task" && !b.done && !worked && (b.extra || b.e <= Date.now()) && tlTimer?.blockKey !== b.key;
}
function tlMoveBlock(key) {
  const day = ymd(tlDayD || today()),
    b = tlPlanItems(parse(day)).find((x) => x.key === key);
  if (!b) return;
  const rest = { min: Math.round((b.e - b.s) / 6e4), from: { key, day, extra: !!b.extra, s: b.s, e: b.e } };
  tlChangeOpen(tlNewOp({ taskId: b.taskId, title: b.title, cat: b.cat, rest }), false);
}
/* minutes of a task's rest that have no block ("decide later"), while its calendar block is still the same */
const tlUnplaced = (it) => (!it.done && it.rest && it.rest.plan === (it.plan?.start || "") ? it.rest.min : 0);
