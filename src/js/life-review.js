/* ---- Life review: look back at a week, month or quarter in a few clicks, and adjust the routines ----
     lfGo("review", {key})   opens a review ("2027-W13", "2027-03", "2027-Q1") or the year page ("2027")
   A review is saved together with its changes in one write, so one Undo takes back both. Changes are valid from next
   Monday (months and quarters: also from the next month on) and never touch past weeks.
   Stored: {at, answers: {load, energy, keep: {goalId: "less"|"more"}, note}, stats: {worked, planned, hit, of,
   changes: [{id, name, from, to, at}]}} */
const LF_RV_DRAFT = "todo-life-review";
const LF_RV_KINDS = { week: "w:", month: "m:", quarter: "q:", year: "y:" };

/* ---------- periods ---------- */
const lfRvKind = (key) => (/W/.test(key) ? "week" : /Q/.test(key) ? "quarter" : /-/.test(key) ? "month" : "year");
/* the key of the period of this kind that holds the day */
function lfRvKeyOf(kind, d) {
  if (kind === "week") return lfWeekKey(d);
  if (kind === "month") return d.slice(0, 7);
  if (kind === "quarter") return d.slice(0, 4) + "-Q" + Math.ceil(+d.slice(5, 7) / 3);
  return d.slice(0, 4);
}
/* {key, kind, from, to, name, span, before: key of the period before} */
function lfRvPeriod(key) {
  const kind = lfRvKind(key),
    r = tlSelRange(LF_RV_KINDS[kind] + key),
    from = lfYmd(r.from),
    to = lfAdd(lfYmd(r.to), -1),
    y = key.slice(0, 4);
  const name = {
    week: "Week " + +key.slice(6),
    month: MONL[+from.slice(5, 7) - 1] + " " + y,
    quarter: `Quarter ${key.slice(6)}, ${y}`,
    year: y,
  }[kind];
  return { key, kind, from, to, name, span: `${lfDM(from)} to ${lfDM(to)}`, before: lfRvKeyOf(kind, lfAdd(from, -1)) };
}
/* the last finished week, month and quarter without a review. Older ones are never asked for again */
function lfRvOpen() {
  const now = new Date(),
    today = lfToday(),
    started = lfNiPlan().started;
  /* Sunday evening belongs to the week that is ending */
  const week = lfDow(today) === 6 && now.getHours() >= 17 ? today : lfAdd(lfWeekStart(today), -1);
  const month = lfAdd(today.slice(0, 8) + "01", -1),
    quarter = lfAdd(lfRvPeriod(lfRvKeyOf("quarter", today)).from, -1);
  if (!lfNiGoals().length) return [];
  return [lfRvKeyOf("week", week), lfRvKeyOf("month", month), lfRvKeyOf("quarter", quarter)].filter(
    (key) => !lfReview(key) && lfRvPeriod(key).to >= started,
  );
}

/* ---------- figures of a period ---------- */
/* planned minutes for work and study as the time archive kept them; null when it knows nothing */
function lfRvPlanned(from, to) {
  const a = +lfParse(from),
    b = +lfParse(lfAdd(to, 1)),
    spans = [];
  for (const [id, x] of tlArch) {
    if (!id.startsWith("_ar_w_")) continue;
    for (const e of x.events || []) if (!e.muted && e.cat !== "Privat") spans.push([e.start, e.end]);
    for (const k of x.blocks || []) if (k.cat !== "Privat") spans.push([k.planStart, k.planEnd]);
  }
  return Math.round(lfUnion(spans, a, b)) || null;
}
/* logged minutes for work and study, to compare with the planned ones: private time is in neither */
const lfRvWorked = (from, to) =>
  tlSum(
    [...tlMap.values()].filter(
      (e) => lfYmd(e.startMs) >= from && lfYmd(e.startMs) <= to && (items.get(e.taskId)?.cat || e.cat) !== "Privat",
    ),
  );
/* a routine: the weeks whose Thursday lies in the period, so that no week counts for two months */
function lfRvRhythm(goal, list, p) {
  const today = lfToday(),
    weeks = [];
  for (const w of lfWeeks(p.from, p.to)) {
    const mid = lfAdd(w, 3),
      end = lfAdd(w, 6);
    if (mid < p.from || mid > p.to || end > today) continue;
    const { target } = lfWeekTarget(goal, w, lfModes());
    if (target) weeks.push({ target, done: lfTotalV(list.filter((e) => e.d >= w && e.d <= end)) });
  }
  const done = lfRound(lfSum(weeks.map((w) => w.done))),
    target = lfSum(weeks.map((w) => w.target));
  return {
    weeks,
    done,
    target,
    hit: weeks.filter((w) => w.done >= w.target).length,
    share: target ? done / target : null,
  };
}
function lfRvLimit(goal, list, p) {
  if ((p.kind === "week") !== (goal.period === "week") || p.kind === "year") return null;
  const months = [];
  for (let x = lfPeriod(goal, p.from); x.start <= p.to; x = lfPeriod(goal, lfAdd(x.end, 1)))
    months.push(lfTotalV(list.filter((e) => e.d >= x.start && e.d <= x.end)));
  const target = lfN(lfAsOf(goal, p.to).target);
  return {
    done: lfRound(lfMean(months)),
    target,
    over: months.filter((v) => v > target + 1e-9).length,
    n: months.length,
  };
}
/* one line per goal: {goal, kind, known, ...} */
function lfRvRow(goal, p) {
  const full = lfFill(goal, lfToday()),
    entries = lfEntries(goal),
    list = lfOwn(full, entries),
    base = { goal, kind: lfRhythm(goal) ? "rhythm" : goal.kind, known: entries.length > 0 };
  if (base.kind === "rhythm") return { ...base, ...lfRvRhythm(full, list, p) };
  if (base.kind === "limit") {
    const x = lfRvLimit(full, list, p);
    return x && { ...base, ...x };
  }
  if (base.kind === "steps") {
    const days = (goal.steps || []).filter((s) => s.done && s.doneAt).map((s) => lfYmd(s.doneAt));
    const late = lfOpenSteps(goal).filter((s) => s.due && s.due <= p.to).length;
    return {
      ...base,
      done: days.filter((d) => d >= p.from && d <= p.to).length,
      all: (goal.steps || []).length,
      late,
      known: true,
    };
  }
  const own = list.filter((e) => e.d >= p.from && e.d <= p.to);
  return {
    ...base,
    done: lfRound(lfTotalV(own)),
    value: lfRound(lfN(full.start) + lfTotalV(list.filter((e) => e.d <= p.to))),
  };
}
function lfRvFigures(key) {
  const p = lfRvPeriod(key),
    years = [...new Set([+p.from.slice(0, 4), +p.to.slice(0, 4)])];
  const goals = [...new Map(years.flatMap((year) => lfGoals({ year })).map((g) => [g.id, g])).values()].filter(
    (g) => !(g.from > p.to) && !(g.to && g.to < p.from),
  );
  const rows = goals.map((g) => lfRvRow(g, p)).filter(Boolean),
    routines = rows.filter((r) => r.kind === "rhythm" && r.target && r.known);
  const sessions = lfSessions().filter((s) => lfYmd(s.s) >= p.from && lfYmd(s.s) <= p.to);
  return {
    ...{ p, rows, worked: lfRvWorked(p.from, p.to), planned: lfRvPlanned(p.from, p.to) },
    hit: lfSum(routines.map((r) => r.hit)),
    of: lfSum(routines.map((r) => r.weeks.length)),
    sessions: {
      all: sessions.length,
      done: sessions.filter((s) => s.state === "done").length,
      missed: sessions.filter((s) => s.state === "missed").length,
    },
  };
}

/* ---------- changing a routine ---------- */
/* one level up or down, or one unit where no level is left. {changes, to} or null when it cannot go lower */
function lfRvStep(goal, way, day) {
  const g = lfAsOf(goal, day),
    level = g.level || "std",
    now = lfAmount(g, level),
    dir = way === "more" ? 1 : -1;
  const near = LF_LEVELS.filter((l) => g[l] > 0 && (g[l] - now) * dir > 0).sort((a, b) => (g[a] - g[b]) * dir)[0];
  if (near) return { changes: { level: near }, now, to: g[near] };
  const to = now + dir,
    changes = { [level]: to };
  if (to <= 0) return null;
  /* min ≤ std ≤ stretch stays true: smaller levels are pulled down with it, larger ones pushed up */
  const at = LF_LEVELS.indexOf(level);
  LF_LEVELS.forEach((l, i) => {
    if (g[l] > 0 && i !== at && (i < at ? g[l] > to : g[l] < to)) changes[l] = to;
  });
  return { changes, now, to };
}
const lfRvMonth = () => {
  const x = lfParse(lfToday());
  return lfYmd(new Date(x.getFullYear(), x.getMonth() + 1, 1));
};
/* the day from which the changes of this review are valid */
const lfRvFrom = () => (lfRv.answers.from === "month" ? lfRvMonth() : lfNextMonday());
/* [{goal, next, now, to}] for the answers "less" and "more" */
function lfRvChanges(at) {
  return Object.entries(lfRv.answers.keep).flatMap(([id, way]) => {
    const goal = lfGoal(id),
      step = goal && lfRvStep(goal, way, at);
    return step ? [{ goal, now: step.now, to: step.to, next: lfChange(goal, step.changes, at) }] : [];
  });
}

/* ---------- the running review ---------- */
/* {key, step, answers, at: when the stored review it starts from was saved}; kept on this device until it is saved */
let lfRv = null,
  /* other reviews that were begun: key → the same */
  lfRvAside = {};
try {
  lfRv = JSON.parse(localStorage.getItem(LF_RV_DRAFT) || "null");
  lfRvAside = JSON.parse(localStorage.getItem(LF_RV_DRAFT + "-more") || "{}");
} catch (e) {
  console.error(e);
}
function lfRvKeep() {
  try {
    if (lfRv) localStorage.setItem(LF_RV_DRAFT, JSON.stringify(lfRv));
    else localStorage.removeItem(LF_RV_DRAFT);
    localStorage.setItem(LF_RV_DRAFT + "-more", JSON.stringify(lfRvAside));
  } catch (e) {
    console.error(e);
  }
}
function lfRvStart(key) {
  if (lfRv?.key === key) return;
  if (lfRv?.step || Object.keys(lfRv?.answers.keep || {}).length) lfRvAside[lfRv.key] = lfRv;
  const { at = 0, answers = {} } = lfReview(key) || {},
    begun = lfRvAside[key];
  delete lfRvAside[key];
  if (begun && (begun.at || 0) === at) lfRv = begun;
  else lfRv = { key, step: 0, at, answers: { load: "", energy: "", note: "", ...answers, keep: {} } };
  lfRvKeep();
}
/* saved in another window since it was begun: its changes are made, saving again would make them twice */
const lfRvOld = () => !!lfRv && (lfReview(lfRv.key)?.at || 0) !== (lfRv.at || 0);
function lfRvSteps(f) {
  if (f.p.kind !== "week") return ["trend", "note", "check"];
  return ["load", "energy", ...(f.rows.some((r) => r.kind === "rhythm") ? ["routines"] : []), "note", "check"];
}
const LF_RV_ASK = {
  load: [
    "Was there too little, about right or too much to do?",
    [
      ["low", "Too little", "There was room for more"],
      ["right", "About right", "It fitted into the week"],
      ["high", "Too much", "Something had to give"],
    ],
  ],
  energy: [
    "How much energy did you have?",
    [
      ["low", "Low", "Everything took an effort"],
      ["normal", "Normal", "As usual"],
      ["high", "High", "Things went easily"],
    ],
  ],
};
/* less, keep, more for one routine, with what it would mean */
function lfRvPick(goal, at) {
  const way = lfRv.answers.keep[goal.id] || "keep",
    step = way !== "keep" && lfRvStep(goal, way, at),
    g = lfAsOf(goal, at),
    now = lfAmount(g, g.level || "std");
  const btn = (v, text) => {
    const off = v !== "keep" && !lfRvStep(goal, v, at);
    return `<button type="button" class="chip" data-lf="rvKeep" data-id="${esc(goal.id)}" data-v="${v}" aria-pressed="${way === v}"${off ? ' disabled title="Archive the goal to stop it"' : ""}>${text}</button>`;
  };
  return `<span class="rvTo${step ? " rvNew" : ""}">${step ? `${lfNum(now)} → ${esc(lfQty(g, step.to))} a week` : `stays at ${esc(lfQty(g, now))}`}</span><span class="dkgrp" role="group" aria-label="${esc(goal.name)}">${btn("less", "Less")}${btn("keep", "Keep")}${btn("more", "More")}</span>`;
}
const lfRvBars = (r) => {
  const bar = (w) =>
    `<span class="${w.done >= w.target ? "hit" : ""}" data-tip="${esc(lfOutOf(r.goal, w.done, w.target))}"><i style="height:${lfPct(w.done / w.target)}%"></i></span>`;
  return `<span class="lfWks">${r.weeks.slice(-14).map(bar).join("")}</span>`;
};
/* "2 of 3 sessions" and a line in plain words, nothing in red */
function lfRvWords(r) {
  const g = r.goal;
  if (!r.known) return ["No entries", "so nothing is known"];
  if (r.kind === "rhythm") {
    if (!r.target) return ["Paused", "no target in this time"];
    const gap = r.target - r.done;
    return [lfOutOf(g, r.done, r.target), gap <= 0 ? "reached" : lfQty(g, lfRound(gap)) + " less than planned"];
  }
  if (r.kind === "steps") {
    const all = r.done ? lfCount(r.done, "steps") + " done" : "No step done";
    return [all, r.late ? lfCount(r.late, "steps") + " still open" : "nothing overdue"];
  }
  if (r.kind === "limit") {
    if (r.n > 1)
      return [`${lfQty(g, r.done)} a month`, `limit ${lfQty(g, r.target)}, kept in ${r.n - r.over} of ${r.n}`];
    return [lfOutOf(g, r.done, r.target), r.over ? "over the limit" : "within the limit"];
  }
  if (!r.done) return ["Nothing new", "now " + lfOutOf(g, r.value, lfN(g.target))];
  return [(r.done < 0 ? "" : "+") + lfMask(lfQty(g, r.done)), "now " + lfOutOf(g, r.value, lfN(g.target))];
}
function lfRvRoutines(f, at) {
  const rows = f.rows.filter((r) => r.kind === "rhythm");
  const row = (r) => {
    const s = lfStatsOf(r.goal.id),
      [main, sub] = lfRvWords(r),
      n = s.recent.length;
    const more =
      n > 1 && r.known
        ? `${lfNum(lfSum(s.recent.map((w) => w.done)))} of ${lfNum(lfSum(s.recent.map((w) => w.target)))} in the last ${n} weeks`
        : sub;
    return `<li><div><b>${esc(r.goal.name)}</b><small>${esc(lfRule({ ...r.goal, catchUp: null }, s))}</small></div><div><b>${esc(main)}</b><small>${esc(more)}</small></div>${lfRvPick(r.goal, at)}</li>`;
  };
  return `<h3>Keep the routines as they are?</h3><p class="rvS">From ${lfDayText(at)} on. The weeks before keep their targets.</p><ul class="rvU">${rows.map(row).join("")}</ul>`;
}

/* ---------- month and quarter: against the period before ---------- */
/* the resolution as it was made first, in one figure */
function lfRvOriginal(goal) {
  const first = { ...goal, ...(goal.hist?.[0] || {}) },
    now = lfNowGoal(goal);
  const amount = (g) =>
    lfRhythm(g) ? lfAmount(g, g.level || "std") : g.kind === "steps" ? (g.steps || []).length : lfN(g.target);
  const per = lfRhythm(goal)
    ? " a week"
    : goal.kind === "limit"
      ? ` a ${goal.period === "week" ? "week" : "month"}`
      : "";
  return {
    a: amount(first),
    b: amount(now),
    text: (n) => lfQty(goal.kind === "steps" ? { unit: "steps" } : goal, n) + per,
  };
}
/* [text of the period before, difference, is it better] */
function lfRvTrend(r, old) {
  if (!r.known || !old?.known) return ["–", "", 0];
  if (r.kind === "rhythm") {
    if (r.share == null || old.share == null)
      return [old.share == null ? "–" : Math.round(old.share * 100) + "%", "", 0];
    const d = Math.round((r.share - old.share) * 100);
    return [
      Math.round(old.share * 100) + "%",
      d ? `${d > 0 ? "+" : "−"}${Math.abs(d)} points` : "the same",
      Math.sign(d),
    ];
  }
  if (r.kind === "steps") return [lfCount(old.done, "steps"), "", 0];
  const d = lfRound(r.done - old.done),
    good = r.kind === "limit" ? -Math.sign(d) : Math.sign(d);
  return [lfQty(r.goal, old.done), d ? (d > 0 ? "+" : "−") + lfMask(lfQty(r.goal, Math.abs(d))) : "the same", good];
}
function lfRvTrendTable(f, { pick, at }) {
  const old = lfRvFigures(f.p.before),
    word = f.p.kind === "month" ? "Month before" : "Quarter before";
  const row = (r) => {
    const [main, sub] = lfRvWords(r),
      [was, diff, good] = lfRvTrend(
        r,
        old.rows.find((x) => x.goal.id === r.goal.id),
      ),
      o = lfRvOriginal(r.goal),
      share = r.kind === "rhythm" && r.share != null && r.known ? Math.round(r.share * 100) + "%" : "";
    const act = !pick
      ? ""
      : r.kind === "rhythm"
        ? lfRvPick(r.goal, at)
        : `<button type="button" class="tb" data-lf="editGoal" data-id="${esc(r.goal.id)}">Change</button>`;
    return `<tr><td><b>${esc(r.goal.name)}</b><small>${o.a === o.b ? esc(o.text(o.b)) : `first ${esc(o.text(o.a))}, now ${esc(o.text(o.b))}`}</small></td><td>${r.kind === "rhythm" ? lfRvBars(r) : ""}</td><td><b>${esc(main)}</b><small>${esc([share, sub].filter(Boolean).join(", "))}</small></td><td><b>${esc(was)}</b><small class="${good < 0 ? "rvDn" : good > 0 ? "rvUp" : ""}">${esc(diff)}</small></td>${pick ? `<td class="rvAct">${act}</td>` : ""}</tr>`;
  };
  return `<table class="rvT${pick ? " rvPick" : ""}"><thead><tr><th>Goal</th><th>By week</th><th>${esc(f.p.name)}</th><th>${word}</th>${pick ? '<th><span class="trSr">From now on</span></th>' : ""}</tr></thead><tbody>${f.rows.map(row).join("")}</tbody></table>`;
}
function lfRvTrendStep(f, at) {
  const month = lfRv.answers.from === "month";
  const from = `<label class="rvFr">Changes start on <select class="lfSel" id="rvFrom" data-lfc="rvFrom"><option value="monday">${lfDayText(lfNextMonday())}</option><option value="month"${month ? " selected" : ""}>${lfDayText(lfRvMonth())}</option></select></label>`;
  return `<div class="rvHd"><h3>Keep or change?</h3>${from}</div>${lfRvKpis(f)}${lfRvTrendTable(f, { pick: true, at })}`;
}

/* ---------- figures on the page ---------- */
function lfRvKpis(f) {
  const old = f.p.kind === "week" ? null : lfRvFigures(f.p.before),
    { sessions: s } = f,
    routine = f.of ? `${f.hit} of ${f.of}` : "–";
  const steps = lfSum(f.rows.filter((r) => r.kind === "steps").map((r) => r.done));
  return `<div class="kpis lfKp" style="--n:4">${[
    lfKpi(
      "Worked",
      f.worked ? tlFmt(f.worked) + " h" : "–",
      f.worked
        ? f.planned
          ? `of ${tlFmt(f.planned)} h planned`
          : old?.worked
            ? `${tlFmt(old.worked)} h before`
            : "planned hours not known"
        : "no work or study logged",
    ),
    lfKpi(
      "Planned sessions",
      s.all ? `${s.done} of ${s.all}` : "–",
      s.all
        ? s.missed
          ? `${s.missed} did not happen`
          : s.done === s.all
            ? "all happened"
            : "the rest is not confirmed"
        : "none in the calendar",
    ),
    lfKpi(
      f.p.kind === "week" ? "Routines reached" : "Weeks on target",
      routine,
      old?.of ? `${old.hit} of ${old.of} before` : f.of ? "with entries" : "nothing to compare",
    ),
    lfKpi("Steps done", String(steps), steps ? "of your projects" : "none in this time"),
  ].join("")}</div>`;
}
function lfRvGoalTable(f) {
  const row = (r) => {
    const [main, sub] = lfRvWords(r),
      ok =
        r.known && (r.kind === "rhythm" ? r.target && r.done >= r.target : r.kind === "limit" ? !r.over : r.done > 0);
    return `<tr><td><b>${esc(r.goal.name)}</b></td><td>${esc(main)}</td><td><span class="lfSt ${ok ? "sOk" : "sMute"}">${esc(sub)}</span></td></tr>`;
  };
  return `<table class="rvT rvG"><tbody>${f.rows.map(row).join("")}</tbody></table>`;
}
/* the next dates, so that the look back ends with a look ahead */
function lfRvAhead() {
  const until = lfAdd(lfToday(), 10);
  const steps = lfNiGoals()
    .flatMap((g) => lfOpenSteps(g).map((s) => ({ s, g })))
    .filter((x) => x.s.due && x.s.due <= until)
    .sort((a, b) => a.s.due.localeCompare(b.s.due))
    .slice(0, 4);
  if (!steps.length) return "";
  return `<div class="rvB"><h4 aria-level="3">Coming up</h4><ul class="rvL">${steps.map(({ s, g }) => `<li><span>${esc(s.t || "Step")} <small>${esc(g.name)}</small></span><small>${lfDayText(s.due)}, ${lfInDays(s.due)}</small></li>`).join("")}</ul></div>`;
}
const lfRvChangeList = (list) =>
  `<div class="rvB"><h4 aria-level="3">Changes</h4>${
    list.length
      ? `<ul class="rvL">${list.map((c) => `<li><span>${esc(c.name)}</span><small>${esc(c.from)} → ${esc(c.to)} from ${lfDayText(c.at)}</small></li>`).join("")}</ul>`
      : `<p class="lfQuiet">Everything stays as it is.</p>`
  }</div>`;
const lfRvChangeRows = (at) =>
  lfRvChanges(at).map((c) => ({
    ...{ id: c.goal.id, name: c.goal.name || "Goal", at },
    ...{ from: lfNum(c.now), to: lfQty(c.goal, c.to) + " a week" },
  }));
function lfRvAnswers(a) {
  const word = (q) => LF_RV_ASK[q][1].find(([v]) => v === a[q])?.[1];
  const list = [
    ["To do", word("load")],
    ["Energy", word("energy")],
    ["Good", a.good],
    ["Hard", a.hard],
    ["Next", a.next],
    ["Note", a.note],
  ].filter(([, v]) => v);
  return list.length
    ? `<div class="rvB"><h4 aria-level="3">Your answers</h4><dl class="lfAb">${list.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl></div>`
    : "";
}
function lfRvSummary(f, answers, changes) {
  const table = f.p.kind === "week" ? lfRvGoalTable(f) : lfRvTrendTable(f, {});
  return `${lfRvKpis(f)}${table}<div class="rvBs">${lfRvAnswers(answers)}${lfRvChangeList(changes)}${f.p.to >= lfAdd(lfToday(), -7) ? lfRvAhead() : ""}</div>`;
}

/* ---------- the clicker ---------- */
function lfRvAsk(q, f) {
  const [text, options] = LF_RV_ASK[q],
    chosen = lfRv.answers[q];
  const worked = f.worked ? `${tlFmt(f.worked)} h worked${f.planned ? ` of ${tlFmt(f.planned)} h planned` : ""}` : "",
    kept = f.of ? `${f.hit} of ${f.of} routines reached` : "";
  const hint = q === "load" ? [worked, kept].filter(Boolean).join(", ") : "";
  return `<h3>${text}</h3><p class="rvS">${hint ? esc(hint) + "." : "The whole of it, not single days."}</p><div class="rvO">${options
    .map(
      ([v, t, sub], i) =>
        `<button type="button" data-lf="rvAnswer" data-q="${q}" data-v="${v}" aria-pressed="${chosen === v}"><kbd>${i + 1}</kbd><b>${t}</b><small>${sub}</small></button>`,
    )
    .join("")}</div>`;
}
function lfRvStepHtml(name, f) {
  const at = lfRvFrom();
  if (name === "routines") return lfRvRoutines(f, at);
  if (name === "trend") return lfRvTrendStep(f, at);
  if (name === "note")
    return `<h3>Anything to remember?</h3><p class="rvS">One sentence is plenty. You can leave it empty.</p><textarea id="rvNote" rows="4" maxlength="600" data-lfc="rvNote" aria-label="Note">${esc(lfRv.answers.note)}</textarea>`;
  if (name === "check") return lfRvSummary(f, lfRv.answers, lfRvChangeRows(at));
  return lfRvAsk(name, f);
}
function lfRvFlow(key) {
  const f = lfRvFigures(key),
    steps = lfRvSteps(f),
    i = Math.min(lfRv.step, steps.length - 1),
    last = i === steps.length - 1,
    wide = ["trend", "check", "routines"].includes(steps[i]);
  const dots = steps.map((_, n) => `<i class="${n <= i ? "on" : ""}"></i>`).join("");
  const next = last
    ? `<button type="button" class="tb pri" data-once data-lf="rvSave">Save review</button>`
    : `<button type="button" class="tb pri" data-lf="rvNext">${LF_RV_ASK[steps[i]] && !lfRv.answers[steps[i]] ? "Skip" : "Next"}</button>`;
  return lfPanel("rvP", {
    title: f.p.name,
    sub: f.p.span,
    actions: `<span class="rvDots" role="img" aria-label="Step ${i + 1} of ${steps.length}">${dots}</span>`,
    body: `<div class="rvQ${wide ? " rvWide" : ""}">${lfRvStepHtml(steps[i], f)}</div>`,
    foot: `<button type="button" class="tb" data-lf="rvBack"${i ? "" : " disabled"}>Back</button><span>${last ? "Nothing is changed before you save." : ""}</span><span class="lfSp"></span>${next}`,
  });
}
/* answers are typed or clicked; the note is taken over before the step changes */
function lfRvTake() {
  if ($("rvNote")) lfRv.answers.note = $("rvNote").value.trim();
}
function lfRvGo(by) {
  lfRvTake();
  const n = lfRvSteps(lfRvFigures(lfRv.key)).length;
  lfRv.step = lfClamp(0, n - 1, Math.min(lfRv.step, n - 1) + by);
  lfRvKeep();
  lfDraw();
}
LF_ACT.rvNext = () => lfRvGo(1);
LF_ACT.rvBack = () => lfRvGo(-1);
LF_ACT.rvAnswer = (b) => {
  lfRv.answers[b.dataset.q] = b.dataset.v;
  lfRvGo(1);
};
LF_ACT.rvKeep = (b) => {
  if (b.dataset.v === "keep") delete lfRv.answers.keep[b.dataset.id];
  else lfRv.answers.keep[b.dataset.id] = b.dataset.v;
  lfRvKeep();
  lfDraw();
};
LF_ACT.rvNote = () => {
  lfRvTake();
  lfRvKeep();
};
LF_ACT.rvFrom = (f) => {
  lfRv.answers.from = f.value;
  lfRvKeep();
  lfDraw();
};
/* 1 to 3 answer the question on the screen */
document.addEventListener(
  "keydown",
  (e) => {
    if (tab !== "life" || !/^[1-3]$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
    const list = document.querySelectorAll('#life [data-lf="rvAnswer"]');
    if (!list.length || typingIn() || document.querySelector("dialog[open]")) return;
    e.preventDefault();
    e.stopPropagation();
    list[+e.key - 1].click();
  },
  true,
);
LF_ACT.rvSave = async () => {
  if (lfRvOld()) return lfDraw();
  lfRvTake();
  const { key, answers } = lfRv,
    f = lfRvFigures(key),
    at = lfRvFrom(),
    changes = lfRvChanges(at),
    /* answered a second time: what was changed the first time stays on record */
    before = lfReview(key)?.stats?.changes || [],
    stats = { worked: f.worked, planned: f.planned, hit: f.hit, of: f.of, changes: [...before, ...lfRvChangeRows(at)] };
  const done = await lfCommit(() => {
    if (lfRvOld()) return null;
    const out = { ["_lv_" + key]: lfDocChange("_lv_" + key, { at: Date.now(), answers, stats }) };
    for (const { goal, next } of changes) {
      const { id, ...data } = next;
      out["_lg_" + goal.id] = lfDocChange("_lg_" + goal.id, data);
    }
    return { changes: out };
  });
  if (!done) return;
  lfRv = null;
  lfRvKeep();
  lfArgs.set("review", { key });
  const n = changes.length;
  lfDid(done, `${f.p.name} saved${n ? `, ${lfCount(n, "changes")} from ${lfDayText(at)}` : ""}`);
};

/* ---------- a finished review ---------- */
function lfRvDone(key) {
  const f = lfRvFigures(key),
    r = lfReview(key);
  const plan = lfHasView("week") ? `<button type="button" class="tb pri" data-lf="rvPlan">Plan next week</button>` : "";
  return lfPanel("rvP", {
    title: f.p.name,
    sub: `${f.p.span}, reviewed ${lfDayText(lfYmd(r.at || f.p.to))}`,
    body: `<div class="rvQ rvWide">${lfRvSummary(f, r.answers || {}, r.stats?.changes || [])}</div>`,
    foot: `<button type="button" class="tb" data-lf="rvAgain" data-key="${esc(key)}">Answer again</button><span class="lfSp"></span>${plan}`,
  });
}
LF_ACT.rvPlan = () => lfGo("week");
LF_ACT.rvAgain = (b) => {
  if (lfRv?.key === b.dataset.key) lfRv = null;
  delete lfRvAside[b.dataset.key];
  lfRvStart(b.dataset.key);
  lfDraw();
};

/* ---------- list ---------- */
function lfRvItem(key, at, note) {
  const p = lfRvPeriod(key);
  return `<button type="button" class="lfLi${key === at ? " on" : ""}" data-lf="rvOpen" data-key="${esc(key)}" aria-current="${key === at}"><b>${esc(p.name)}</b><small class="rvN">${esc(note)}</small><small>${esc(p.span)}</small></button>`;
}
function lfRvList(at) {
  const year = lfYear(),
    open = lfRvOpen(),
    done = [...lfReviewKeys()].filter((k) => k.startsWith(year + "-"));
  const group = (title, keys, note) =>
    keys.length ? `<h5 aria-level="3">${title}</h5>${keys.map((k) => lfRvItem(k, at, note(k))).join("")}` : "";
  const of = (kind) =>
    done
      .filter((k) => lfRvKind(k) === kind)
      .sort()
      .reverse();
  const when = (k) => lfDM(lfYmd(lfReview(k).at || lfRvPeriod(k).to));
  const running = lfToday() <= year + "-12-31",
    yearItem = `<button type="button" class="lfLi${at === String(year) ? " on" : ""}" data-lf="rvOpen" data-key="${year}" aria-current="${at === String(year)}"><b>${running ? year + " so far" : "Your " + year}</b><small>The whole year on one page</small></button>`;
  const none = done.length ? "" : `<p class="lfQuiet rvNo">Finished reviews are kept here. Skipping one is fine.</p>`;
  return lfPanel("rvLst", {
    title: "Look back",
    body: `<div class="lfList"><h5 aria-level="3">Year</h5>${yearItem}${group("Ready when you are", open, (k) =>
      (lfRv?.key === k && lfRv.step) || lfRvAside[k] ? "started" : "about 2 min",
    )}${group("Weeks", of("week"), when)}${group("Months", of("month"), when)}${group("Quarters", of("quarter"), when)}${none}</div>`,
    ...{ flush: true, cls: "lfGrow" },
  });
}
LF_ACT.rvOpen = (b) => lfGo("review", { key: b.dataset.key });

/* the routines of the last finished weeks side by side: what "too little or too much" is judged by */
function lfRvWeeks() {
  const started = lfNiPlan().started,
    monday = lfWeekStart(lfToday());
  const weeks = [4, 3, 2, 1]
    .map((n) => lfRvFigures(lfWeekKey(lfAdd(monday, -7 * n))))
    .filter((f) => f.p.to >= started);
  const rows = new Map();
  weeks.forEach((f, i) => {
    for (const r of f.rows) {
      if (r.kind !== "rhythm" || !r.known || !r.target) continue;
      if (!rows.has(r.goal.id)) rows.set(r.goal.id, { goal: r.goal, cells: [] });
      rows.get(r.goal.id).cells[i] = r;
    }
  });
  if (!rows.size) return "";
  const cell = (r) => {
    if (!r) return `<td title="No target that week">–</td>`;
    const met = r.done >= r.target;
    return `<td${met ? ' class="met"' : ""} title="${lfNum(r.done)} of ${lfNum(r.target)}${met ? ", reached" : ""}">${met ? "✓ " : ""}${lfNum(r.done)}/${lfNum(r.target)}</td>`;
  };
  const body = `<table class="rvWk"><thead><tr><th>Routine</th>${weeks.map((f) => `<th title="${esc(f.p.span)}">W${+f.p.key.slice(6)}</th>`).join("")}</tr></thead><tbody>${[
    ...rows.values(),
  ]
    .map(
      ({ goal, cells }) =>
        `<tr><th scope="row" title="${esc(goal.name)}">${esc(goal.name)}</th>${weeks.map((f, i) => cell(cells[i])).join("")}</tr>`,
    )
    .join("")}</tbody></table>`;
  return lfPanel("rvWks", { title: "Week by week", sub: "done of target", body, flush: true, scroll: true });
}

/* ---------- the view ---------- */
function lfRvSelected() {
  const arg = lfArg("review")?.key;
  if (arg && (lfRvKind(arg) !== "year" || +arg === lfYear())) return arg;
  if (arg) return String(lfYear());
  return lfRv?.key || lfRvOpen()[0] || String(lfYear());
}
function lfRvHtml() {
  if (lfRvOld()) {
    lfRv = null;
    lfRvKeep();
  }
  const key = lfRvSelected();
  let main;
  if (lfRvKind(key) === "year") main = lfRvYearPanel(+key);
  else if (lfReview(key) && lfRv?.key !== key) main = lfRvDone(key);
  else {
    lfRvStart(key);
    main = lfRvFlow(key);
  }
  return `<div class="lfGv"><div class="lfCol">${lfRvList(key)}${lfRvWeeks()}</div><div class="lfCol det">${main}</div></div>`;
}
lfAddView({ id: "review", label: "Reviews", order: 70, render: (el) => lfHtml(el, lfRvHtml()) });
