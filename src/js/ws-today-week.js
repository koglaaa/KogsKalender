/* ---- Today, the middle column: the next seven days, goals and what needs attention ---- */

/* ---------- the next seven days ---------- */
/* "Course A quiz 2 correct" and "Course A project 1 correct" are one entry: titles with the same last word are the same kind of work.
   Named after what they have in common at the start, else after their first words */
const HM_VERBS = { korrigieren: "corrections", correct: "corrections", grade: "grading", lernen: "study", study: "study" };
function hmGroup(list, all) {
  const last = (x) => hmName(x).split(/\s+/).at(-1).toLowerCase(),
    heads = all.map(hmName),
    groups = new Map();
  for (const x of list) {
    const words = hmName(x).split(/\s+/),
      key = words.length > 1 && all.filter((y) => last(y) === last(x)).length > 1 ? last(x) : hmName(x);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(x);
  }
  /* the longest beginning that another title has too */
  const head = (name) => {
    const words = name.split(/\s+/);
    let best = words.length;
    for (const other of heads) {
      if (other === name) continue;
      const o = other.split(/\s+/);
      let n = 0;
      while (n < words.length - 1 && words[n] === o[n] && !/^\d+$/.test(words[n])) n++;
      if (n) best = Math.min(best, n);
    }
    return words.slice(0, best === words.length ? 1 : best).join(" ");
  };
  return [...groups].map(([key, xs]) => {
    const names = [...new Set(xs.map(hmName))];
    const text = names.length === 1 && !HM_VERBS[key] ? names[0] : `${lfList(hmShort([...new Set(names.map(head))]))} ${HM_VERBS[key] || key}`;
    return { text, min: lfSum(xs.map((x) => (x.end - x.s) / 6e4)), s: Math.min(...xs.map((x) => +x.s)) };
  });
}
/* without what only says more about another one */
const hmShort = (l) => l.filter((x) => !l.some((y) => y !== x && x.startsWith(y + " ")));
const lfList = (l) => (l.length < 3 ? l.join(" & ") : l.slice(0, -1).join(", ") + " & " + l.at(-1));
/* a day counts as full when this share of its planning hours is taken */
const HM_FULL = 0.8;
function hmAhead() {
  const goals = new Set(lfSessions().map((x) => x.id)),
    raw = [1, 2, 3, 4, 5, 6, 7].map((i) => ({ d: addDays(today(), i), ...hmDay(addDays(today(), i)) })),
    all = raw.flatMap((x) => x.list);
  return raw.map(({ d, spans, list }) => {
    /* what began the evening before belongs to that day */
    const own = list.filter((x) => ymd(x.s) === ymd(d)),
      sessions = own.filter((x) => goals.has(x.ev.id)),
      busy = own.filter((x) => x.ev.transparency !== "transparent"),
      pairs = busy.flatMap((x, i) => busy.slice(i + 1).filter((y) => y.s < x.end && y.end > x.s).map((y) => [x, y])),
      /* a task that is done on its last day needs no flag there */
      due = [...items.values()].filter((it) => !it.done && !isPart(it) && it.due === ymd(d) && hmPlaced(it).slice(0, 10) !== it.due),
      acts = hmGroup(own.filter((x) => !goals.has(x.ev.id)), all),
      w = dayWindow(d),
      min = hmMin(busy, d, addDays(d, 1)),
      room = (w.b - w.a) / 6e4,
      away = spans.length > 0 || lfModeOn(lfModes(), ymd(d)) === "holiday";
    return { ...{ d, spans, own, sessions, pairs, clash: [...new Set(pairs.flat())], due, acts, min, room, away }, work: hmMin(list.filter(hmWork), d, addDays(d, 1)), full: !away && min >= room * HM_FULL };
  });
}
/* the longest activities, as many as one line holds; at least one */
function hmFew(acts, room) {
  const out = [];
  for (const a of [...acts].sort((x, y) => y.min - x.min)) {
    if (out.length && room < a.text.length) continue;
    room -= a.text.length + 3;
    out.push(a);
  }
  return out;
}
const hmMark = (icon, n, cls, title) => (n ? `<i class="${cls}" title="${esc(title)}" aria-label="${esc(title)}">${hmI(icon, 13)}${n > 1 ? n : ""}</i>` : "");
function hmAheadRow(x, i, all) {
  /* the name of a trip stands at its first day */
  const was = new Set((i ? all[i - 1].spans : hmDay(today()).spans).map(hmName)),
    trip = x.spans.filter((s) => !was.has(hmName(s))).map((s) => `<b class="hmTrip">${esc(hmName(s))}</b>`).join(" "),
    main = hmFew(x.acts, trip ? 24 : 42).sort((a, b) => a.s - b.s),
    more = x.acts.length - main.length;
  const names = main.map((a) => esc(a.text)).join(' <span class="sep">·</span> ') + (more > 0 ? ` <span class="sep">+${more}</span>` : ""),
    sessions = !x.acts.length && x.sessions.length ? esc([...new Set(x.sessions.map(hmName))].join(" · ")) : "";
  const marks =
    hmMark("warn", x.pairs.length, "mClash", x.pairs.map(([a, b]) => `${hmName(a)} and ${hmName(b)} overlap`).join("; ")) +
    hmMark("flag", x.due.length, "mDue", "Due: " + x.due.map((t) => t.title).join(", ")) +
    hmMark("goal", x.sessions.length, "mGoal", "For your goals: " + x.sessions.map(hmName).join(", "));
  const span = x.own.length ? `${hm(new Date(Math.min(...x.own.map((e) => +e.s))))}–${hm(new Date(Math.max(...x.own.map((e) => +e.end))))}` : "";
  /* one scale for the week, so that the days can be compared; the mark is the end of the planning hours */
  const scale = Math.max(...all.map((y) => Math.max(y.room, y.min))),
    other = Math.max(0, x.min - x.work),
    load = x.away ? "Holiday" : x.work >= 15 ? hmHours(x.work) : x.own.length ? "no work" : "free",
    label = `${dshort(x.d)}, ${x.own.length ? `${x.own.length} ${x.own.length > 1 ? "entries" : "entry"}` : "nothing planned"}${x.work ? `, ${hmHours(x.work)} of work` : ""}${x.full ? ", full" : ""}. Show the day`;
  const tip = `${hmT(x.work)} work, ${hmT(other)} private, ${hmT(Math.max(0, x.room - x.min))} of ${hmT(x.room)} left`;
  return `<li><button type="button" class="hmDay${[0, 6].includes(x.d.getDay()) ? " we" : ""}${x.full ? " full" : ""}${x.away ? " away" : ""}" data-lf="hmDay" data-d="${ymd(x.d)}" aria-label="${esc(label)}"><span class="hmDn">${WD[x.d.getDay()]}<b>${x.d.getDate()}</b></span><span class="hmTx"><span>${trip}${trip && names ? " " : ""}${names || sessions || (trip ? "" : '<span class="sep">Nothing planned</span>')}</span>${span || marks ? `<small>${span && `<span>${span}</span>`}${marks}</small>` : ""}</span><span class="ld" data-tip="${esc(tip)}"><span>${x.full ? "<em>full</em>" : ""}${load}</span><u style="--room:${lfPct(x.room / scale)}%"><s style="width:${lfPct(x.work / scale)}%"></s><s class="own" style="width:${lfPct(other / scale)}%"></s></u></span></button></li>`;
}
LF_ACT.hmDay = (b) => {
  const x = hmAhead().find((y) => ymd(y.d) === b.dataset.d);
  if (!x) return;
  const row = (e) => `<li class="c-${esc(e.cat)}"><time>${hm(e.s)}</time><span class="rail"><span class="tlD"></span></span>${wsEvButton(e)}${x.clash.includes(e) ? '<em>overlap</em>' : ""}<small>${hmT((e.end - e.s) / 6e4)}</small></li>`,
    due = x.due.map((it) => `<li><time>due</time><span class="rail">${hmI("flag", 14)}</span><button type="button" class="nm" data-lf="wsTask" data-id="${esc(it.id)}">${esc(it.title)}</button><small>${esc(it.time || "")}</small></li>`);
  const rows = x.own.map(row).concat(due).join("");
  lfPop(
    b,
    `<h4>${x.d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</h4>${hmSpans(x.spans)}${rows ? `<ol class="hmTl hmPopL">${rows}</ol>` : `<p class="lfAskT">Nothing planned.</p>`}<div class="lfPopA"><button type="button" class="tb" data-lf="hmPlan" data-d="${ymd(x.d)}">Open in Plan</button></div>`,
    "The day",
  );
};
LF_ACT.hmPlan = (b) => {
  lfPopClose();
  anchor = parse(b.dataset.d);
  setTab("plan");
};
wsAddCard({
  ...{ id: "ahead", label: "Next 7 days", order: 40 },
  render() {
    const base = { title: "Next 7 days", act: { lf: "wsGo", to: "week" }, cls: "hmAhead" };
    if (!lfCalReady()) return hmCard("hmAhead", { ...base, body: `<p class="hmQuiet">${calErr ? "Your calendar cannot be read at the moment." : "Reading your calendar …"}</p>` });
    const all = hmAhead(),
      work = lfSum(all.map((x) => x.work));
    return hmCard("hmAhead", { ...base, sub: work ? `${hmHours(work)} of work` : "", right: `<span class="hmKey" aria-hidden="true"><i></i>work<i class="own"></i>private</span>`, body: `<ul class="hmDays">${all.map(hmAheadRow).join("")}</ul>` });
  },
});

/* ---------- goals: a calendar week, never a mix of two ---------- */
/* 0 = the running week, -1 the one before */
let hmWeekAt = 0;
LF_ACT.hmWeek = (b) => {
  const n = +b.dataset.n;
  hmWeekAt = n ? Math.max(-8, Math.min(1, hmWeekAt + n)) : 0;
  wsDraw();
};
const hmDM = (d) => `${+d.slice(8)}.${+d.slice(5, 7)}.`;
/* {done, target, ahead, state}: "hit" reached, "ok" what is planned is enough, "risk" it is not, "miss" the week is over */
function hmGoalState(goal, week, sessions) {
  const g = lfNowGoal(goal),
    end = lfAdd(week, 6),
    { target } = lfWeekTarget(goal, week, lfModes()),
    entries = lfOwn(lfFill(goal, lfToday()), lfEntries(goal)).filter((e) => e.d >= week && e.d <= end),
    done = lfTotalV(entries),
    mine = sessions.filter((x) => x.g === goal.id && lfYmd(x.s) >= week && lfYmd(x.s) <= end),
    next = mine.filter((x) => x.state === "planned" && x.e > Date.now()),
    ahead = g.unit === "h" ? lfRound(lfSum(next.map((x) => (x.e - x.s) / 36e5))) : next.length;
  const state = done >= target ? "hit" : end < lfToday() ? "miss" : done + ahead >= target ? "ok" : "risk";
  return { goal, unit: g.unit === "h" ? "h" : "", target, entries, done, mine, ahead, state };
}
const HM_STATES = { hit: "reached", ok: "on track", risk: "at risk", miss: "not reached" };
function hmGoalRow(x, week, i) {
  const { goal, unit, target, entries, done, mine, ahead, state } = x;
  const cells = lmvDays(week).map((d) => `<span class="c${d === lfToday() ? " td" : ""}">${lfBoardCell(goal, d, { entries, sessions: mine })}</span>`),
    text = `${lfNum(done)} of ${lfNum(target)}${unit} done, ${lfNum(ahead)}${unit} still planned: ${HM_STATES[state]}`;
  const icon = { hit: hmI("check", 13), risk: hmI("warn", 13) }[state] || "";
  return `<div class="hmGr s-${state}" data-h="${state === "risk" ? 50 : 60 + i}"><button type="button" class="nm" data-lf="openGoal" data-id="${esc(goal.id)}" title="${esc(goal.name)}">${esc(goal.name)}</button>${cells.join("")}<button type="button" class="sm" data-lf="hmGoal" data-id="${esc(goal.id)}" title="${esc(text)}" aria-label="${esc(goal.name + ": " + text)}"><span>${icon}</span><b>${lfNum(done)}</b>/${lfNum(target)}${unit}</button></div>`;
}
/* what is missing, and the two ways to get there */
LF_ACT.hmGoal = (b) => {
  const goal = lfGoal(b.dataset.id),
    week = lfAdd(lfWeekStart(lfToday()), 7 * hmWeekAt),
    x = hmGoalState(goal, week, lfSessions()),
    miss = lfRound(x.target - x.done - x.ahead);
  const text = {
    hit: "Reached for this week.",
    ok: `${lfNum(x.done)}${x.unit} done and ${lfNum(x.ahead)}${x.unit} planned. That is enough.`,
    risk: `${lfNum(miss)}${x.unit || " more"} without a time${x.ahead ? `, ${lfNum(x.ahead)}${x.unit} planned` : ". Nothing is planned"}.`,
    miss: `The week is over with ${lfNum(x.done)} of ${lfNum(x.target)}${x.unit}.`,
  }[x.state];
  const here = hmWeekAt === 0 && lfManual(goal),
    id = esc(goal.id);
  lfPop(
    b,
    `<h4>${esc(goal.name)}</h4><p class="lfAskT">${text}</p><div class="lfPopA">${here ? `<button type="button" class="tb" data-once data-lf="dayMore" data-id="${id}" data-d="${lfToday()}">Log for today</button>` : ""}${x.state === "risk" ? `<button type="button" class="tb pri" data-lf="wtPlanWeek">Find a time</button>` : `<button type="button" class="tb" data-lf="openGoal" data-id="${id}">Open goal</button>`}</div>`,
    goal.name,
  );
};
wsAddCard({
  ...{ id: "goals", label: "Goals", order: 50 },
  render() {
    const goals = lfGoals(),
      base = { title: "Goals", product: "goals", act: { lf: "wsGo", to: "goals" }, cls: "pGoals hmGoalC" };
    if (!goals.length)
      return hmCard("hmGoals", {
        ...base,
        body: `<p class="hmQuiet">No goals for ${lfYear()} yet. A few questions turn what you want from the year into weekly steps.</p><button type="button" class="tb pri" data-lf="wizard">Start the questions</button>`,
      });
    const routines = goals.filter(lfRhythm),
      now = lfWeekStart(lfToday()),
      week = lfAdd(now, 7 * hmWeekAt),
      end = lfAdd(week, 6),
      sessions = lfSessions();
    const list = routines.filter((g) => !(g.from > end) && !(g.to && g.to < week) && !lfWeekTarget(g, week, lfModes()).paused).map((g) => hmGoalState(g, week, sessions));
    const good = list.filter((x) => x.state === "hit" || x.state === "ok").length,
      word = hmWeekAt < 0 ? "reached" : "on track",
      first = routines.map((g) => g.from).sort()[0];
    const head = lmvDays(week).map((d) => `<span class="c${d === lfToday() ? " td" : ""}">${LF_WEEKDAYS[lfParse(d).getDay()][0]}</span>`),
      name = { "-1": "Last week", 0: "This week", 1: "Next week" }[hmWeekAt] || `${hmDM(week)}–${hmDM(end)}`;
    const step = (n, sign, label, off) => `<button type="button" data-lf="hmWeek" data-n="${n}" aria-label="${label}"${off ? " disabled" : ""}>${sign}</button>`;
    return hmCard("hmGoals", {
      ...{ ...base, sub: list.length ? `${good} of ${list.length} ${word}` : "" },
      right: `<span class="hmWk">${step(-1, "‹", "Week before", hmWeekAt <= -8)}<button type="button" data-lf="hmWeek" data-n="0" title="${hmDM(week)} to ${hmDM(end)}">${name}</button>${step(1, "›", "Week after", hmWeekAt >= 1)}</span>`,
      body: list.length ? `<div class="hmGoals"><div class="hmGr hd"><span></span>${head.join("")}<span></span></div>${list.map((x, i) => hmGoalRow(x, week, i)).join("")}</div>` : `<p class="hmQuiet">${first > end ? `Your first weekly goal starts on ${lfDayText(first)}` : "No weekly goal runs in this week."}</p>`,
    });
  },
});

/* ---------- needs attention: what a decision would improve, the most pressing first ---------- */
const hmPlannedMin = (it) => lfSum(tlOpenBlocks([it.id, ...kidDocs(it).map((k) => k.id)]).map((x) => (x.e - x.s) / 6e4));
/* a deadline in the next three weeks for which not enough time is planned: {at, has, need, open}, null = another task */
function hmDeadline(it) {
  if (it.done || isPart(it) || !it.due || days(it.due) <= 2 || days(it.due) > 21) return null;
  const at = hmPlaced(it).slice(0, 10),
    has = hmPlannedMin(it),
    need = Math.max(0, (+it.effort || 0) - (tlProgOf(it)?.min || 0));
  return { at, has, need, open: !at || at < lfToday() || has + 5 < need };
}
/* kinds of insights that already have a place on this page; a weekly goal at risk stands in the matrix */
const HM_SAID = new Set(["shop", "capacity", "deadline", "confirm", "freed"]);
/* [{icon, cls, t, sub, act, go, h}]; what already stands under "Today" or in the matrix of the goals is left out */
function hmNeeds() {
  const out = [];
  if (lfCalReady()) {
    const days_ = hmAhead(),
      full = days_.filter((x) => x.full),
      day = (x) => x.d.toLocaleDateString("en-GB", { weekday: "long" });
    for (const x of days_)
      for (const [a, b] of x.pairs.slice(0, 2))
        out.push({ icon: "warn", cls: "bad", t: `${hmName(b)} overlaps ${hmName(a)}`, sub: `${day(x)}, ${hmT((Math.min(a.end, b.end) - Math.max(a.s, b.s)) / 6e4)}`, act: { lf: "hmDay", d: ymd(x.d) }, go: "Look" });
    if (full.length) out.push({ icon: "full", cls: "bad", t: `${hmAnd(full.map(day))} ${full.length > 1 ? "are" : "is"} full`, sub: `${hmAnd(full.map((x) => hmHours(x.work)))} of work`, act: { lf: "nwReplan" }, go: "Replan" });
  }
  const t0 = lfToday(),
    dues = new Map();
  for (const it of items.values()) {
    const x = hmDeadline(it);
    if (!x) continue;
    const { at, has, need } = x;
    if (x.open)
      out.push({ icon: "flag", cls: "bad", t: it.title, sub: `due ${lfDayText(it.due)}, ${has ? `${hmT(has)} of ${hmT(need)} planned` : `${need ? hmT(need) + ", " : ""}nothing planned`}`, act: { lf: "hmDo", do: "plan", id: it.id }, go: "Plan" });
    /* carried out on its last day: an appointment, no deadline */
    else if (at !== it.due) dues.set(it.due, [...(dues.get(it.due) || []), it]);
  }
  for (const g of lfGoals().filter((x) => x.kind === "steps"))
    for (const s of lfOpenSteps(g).filter((x) => x.due && days(x.due) <= 21))
      out.push({ icon: "flag", cls: s.due < t0 ? "bad" : "", t: s.t || "Step", sub: `${s.due < t0 ? "was due" : "due"} ${lfDayText(s.due)}, ${g.name}`, act: { lf: "openGoal", id: g.id }, go: "Open" });
  if (lfNiGoals().length)
    for (const i of lfNiNow().list.filter((x) => !HM_SAID.has(x.type) && !(x.type === "warning" && lfRhythm(lfGoal(x.goalId) || {}))).slice(0, 3)) {
      lfNiShown.add(i.key);
      out.push({ icon: "spark", cls: lfNiBad(i) ? "bad" : "", t: lfMask(i.title), sub: "", act: { lf: "hmHint", key: i.key }, go: "Look" });
    }
  for (const [d, list] of [...dues].sort())
    out.push({ icon: "flag", cls: "calm", t: list.length > 1 ? `${list.length} deadlines on ${lfDayText(d)}` : list[0].title, sub: list.length > 1 ? "all planned" : `due ${lfDayText(d)}, planned`, act: list.length > 1 ? { lf: "wsGo", to: "aufgaben" } : { lf: "wsTask", id: list[0].id }, go: "" });
  return out;
}
wsAddCard({
  ...{ id: "due", label: "Needs attention", order: 60 },
  render() {
    const all = hmNeeds(),
      bad = all.filter((x) => x.cls === "bad").length;
    const row = ({ icon, cls, t, sub, act: { lf, ...data }, go }, i) =>
      `<li data-h="${70 + i}"><button type="button" class="hmNd ${cls}" data-lf="${lf}"${lfData(data)}><span class="ic">${hmI(icon, 15)}</span><span class="t"><b title="${esc(t)}">${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span><span class="go">${go || "›"}</span></button></li>`;
    return hmCard("hmDue", {
      ...{ title: "Needs attention", sub: bad ? `${bad} to decide` : "", cls: "hmDue" },
      body: all.length ? `<ul class="hmNds">${all.map(row).join("")}</ul>` : `<p class="hmOk">${hmI("check", 16)}Everything is under control.</p>`,
    });
  },
});
