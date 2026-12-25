/* ---- Life, next week: something came up ----
   Takes blocks the app has put into the calendar out of a stretch of time and looks for new times. Nothing else moves:
   appointments of the user stay where they are. A moved block is a draft with mv = {eventId, calId, s, e}: it is written
   by moving the event, and taking it back moves it to its old time. Entry points: LF_ACT.nwReplan (Today, Calendar, here).
   nw.pick = {id:"replan", scope, off:[eventId], keep} */
const NW_SCOPES = [
  ["today", "Rest of today"],
  ["tomorrow", "Tomorrow"],
  ["week", "Rest of the week"],
];
LF_ACT.nwReplan = () => {
  nwOpenWeek(nwThisWeek());
  Object.assign(nw, { step: "replan", pick: null, jump: true });
  lfGo("week");
  lfDraw();
};
/* [from, to] in ms, inside this week */
function nwScope(scope, now) {
  const today = lfYmd(now),
    end = lwAt(nwEnd(), 1440);
  if (scope === "today") return [now, lwAt(today, 1440)];
  if (scope === "tomorrow") return [lwAt(lfAdd(today, 1), 0), lwAt(lfAdd(today, 1), 1440)];
  return [now, end];
}
/* blocks made by the app that have not begun, with the task or session they belong to */
function nwMovable(ctx, [from, to]) {
  const tasks = new Map([...items.values()].filter((t) => t.plan?.eventId).map((t) => [t.plan.eventId, t])),
    sessions = new Map(lfSessions().map((x) => [x.id, x]));
  return ctx.all
    .filter((x) => x.own && x.kind === "event" && x.id && x.s >= ctx.now && x.s >= from && x.s < to && x.s < lwAt(nwEnd(), 1440))
    .filter((x) => !tasks.get(x.id)?.done)
    .map((x) => {
      const t = tasks.get(x.id),
        s = sessions.get(x.id),
        goal = s && lfGoal(s.g);
      return {
        ...x,
        taskId: t?.id,
        goalId: goal?.id,
        due: (t && dkDueOf(t)) || "",
        prefs: goal && nwPrefs(goal),
        of: t ? "task" : goal ? "goal" : "block",
        calId: calIds?.[x.cat] || "",
      };
    });
}
/* such a block as a move of the draft */
const nwMvFields = (x) => ({
  kind: x.goalId ? "session" : x.taskId ? "task" : "event",
  cat: x.cat,
  ...(x.taskId && { taskId: x.taskId }),
  ...(x.goalId && { goalId: x.goalId }),
  mv: { eventId: x.id, calId: x.calId, s: x.s, e: x.e },
});
function nwReplanPick(ctx) {
  if (nw.pick?.id !== "replan") {
    const has = (k) => nwMovable(ctx, nwScope(k, ctx.now)).length;
    nw.pick = {
      id: "replan",
      list: [],
      scope: has("today") ? "today" : has("tomorrow") && lfAdd(lfToday(), 1) <= nwEnd() ? "tomorrow" : "week",
      off: [],
      keep: true,
    };
  }
  return nw.pick;
}
function nwReplanHtml(ctx) {
  const p = nwReplanPick(ctx),
    list = nwMovable(ctx, nwScope(p.scope, ctx.now)),
    n = list.filter((x) => !p.off.includes(x.id)).length;
  const scopes = NW_SCOPES.filter(([k]) => k !== "tomorrow" || lfAdd(lfToday(), 1) <= nwEnd());
  const radios = `<span class="lfRd" role="radiogroup" aria-label="Which time">${scopes.map(([v, t]) => `<label><input type="radio" name="nwSc" value="${v}" data-lfc="nwScope"${p.scope === v ? " checked" : ""}><span>${t}</span></label>`).join("")}</span>`;
  const row = (x) =>
    `<li><label class="nwCk"><input type="checkbox" data-lfc="nwMoveIt" data-id="${esc(x.id)}"${p.off.includes(x.id) ? "" : " checked"}><span><b>${esc(x.name)}</b><small>${esc(nwSpanOf(x))} · ${x.of}${x.due ? ` due ${lfDayText(x.due)}` : ""}</small></span></label></li>`;
  const body = list.length
    ? `<ul class="nwTs">${list.map(row).join("")}</ul>`
    : `<p class="nwMore">There are no blocks from the app in this time, so nothing has to move.</p>`;
  const keep = `<label class="nwCk"><input type="checkbox" data-lfc="nwKeepTime"${p.keep ? " checked" : ""}>Keep that time free afterwards</label>`;
  const text = ctx.cal.ok ? "Only blocks added by this app can move. Your own appointments stay." : ctx.cal.text;
  const back = nwBtn("nwOn2", "Change nothing", "");
  return nwCard(
    "Which time no longer works?",
    text,
    `<div class="nwSc">${radios}</div>${body}${keep}<div class="nwAs">${n && ctx.cal.ok ? nwBtn("nwMoveGo", `Find new times for ${n === 1 ? "this block" : `these ${n}`}`, "you check them before anything changes", {}, "pri") : p.keep && ctx.cal.ok ? nwBtn("nwMoveGo", "Only keep that time free", "", {}, "pri") : ""}${back}</div>`,
  );
}
LF_ACT.nwOn2 = () => nwGoTo("start");
LF_ACT.nwScope = (f) => {
  Object.assign(nw.pick, { scope: f.value, off: [] });
  lfDraw();
};
LF_ACT.nwMoveIt = (f) => {
  nw.pick.off = f.checked ? nw.pick.off.filter((x) => x !== f.dataset.id) : [...nw.pick.off, f.dataset.id];
  lfDraw();
};
LF_ACT.nwKeepTime = (f) => {
  nw.pick.keep = f.checked;
  lfDraw();
};
/* the stretch as protected time, day by day */
function nwScopeKept([from, to]) {
  const hm5 = (ms) => nwClock(ms);
  return nwDays()
    .filter((d) => lwCut(lwAt(d, 0), lwAt(d, 1440), from, to) > 0)
    .map((d) => (from > lwAt(d, 0) ? { d, from: hm5(from) } : { d }));
}
LF_ACT.nwMoveGo = () => {
  const p = nw.pick,
    ctx = nwCtx(),
    span = nwScope(p.scope, ctx.now),
    list = nwMovable(ctx, span).filter((x) => !p.off.includes(x.id)),
    ids = new Set(list.map((x) => x.id));
  const kept = nwScopeKept(span),
    whole = p.scope === "week";
  /* the rest of the week: every block leaves its own day, the days themselves stay usable */
  const base = nw.ops.filter((o) => !(o.mv && nwOpen(o)) && !ids.has(o.eventId)),
    room = { ...ctx, busy: ctx.busy.filter((x) => !ids.has(x.id)), keepfree: whole ? ctx.keepfree : [...ctx.keepfree, ...kept] };
  const items = list
    .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || a.s - b.s)
    .map((x) => ({
      ...{
        key: "move:" + x.id,
        q: "replan",
        name: x.name,
        minutes: (x.e - x.s) / LW_MIN,
        due: x.due,
        prefs: x.prefs,
        days: whole ? [lfYmd(x.s)] : [],
      },
      ...(whole && { windows: ctx.windows.filter((w) => w.d !== lfYmd(x.s)) }),
      op: nwMvFields(x),
    }));
  const { ops, un } = nwPlace(room, base, items);
  nwDo(() => {
    nw.ops = [...base, ...ops];
    if (p.keep && !whole)
      nw.answers.keepfree = [...(nw.answers.keepfree || []).filter((k) => !kept.some((x) => x.d === k.d && x.from === k.from)), ...kept];
    nwNotPlaced("replan", un);
    Object.assign(nw, { step: ops.length || un.length ? "review" : "start", pick: null, jump: true });
  });
  if (!list.length) toast("That time is kept free. Nothing else changes.");
};
