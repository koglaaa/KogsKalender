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
/* a day with work counts as full when this share of its planning hours is taken */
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
      jobs = own.filter((x) => !goals.has(x.ev.id)),
      /* work first, then the longest */
      acts = [jobs.filter(hmWork), jobs.filter((x) => !hmWork(x))].flatMap((l) => hmGroup(l, all).sort((x, y) => y.min - x.min)),
      work = hmMin(list.filter(hmWork), d, addDays(d, 1)),
      w = dayWindow(d),
      min = hmMin(busy, d, addDays(d, 1)),
      room = (w.b - w.a) / 6e4,
      away = spans.length > 0 || lfModeOn(lfModes(), ymd(d)) === "holiday";
    return { ...{ d, spans, own, sessions, pairs, acts, min, room, away }, work, full: !away && work >= 60 && min >= room * HM_FULL };
  });
}
/* the days people call by a name, and what makes a day of a trip one of travel */
const HM_FEAST = /new year[’']s eve|christmas eve|silvester|heiligabend/i;
const HM_TRAVEL = /\b(travel|drive|train to|flight|fly|anreise|abreise|fahrt|zug|flug)\b/i;
/* ONE line for the whole day: a trip or feast by its name, else the main activity and a second one if both are short.
   The rest stands in the calendar, one click away */
function hmDayText(x) {
  const names = x.own.map(hmName),
    [span] = x.spans,
    [first, second] = x.acts.map((a) => a.text);
  if (span) {
    const trip = hmName(span),
      feast = names.map((n) => HM_FEAST.exec(n)?.[0]).find(Boolean),
      stay = hmPart(span)[2] > 1 || span.end - span.s > 36 * 36e5;
    if (x.work >= 15) return `${trip} · ${first}`;
    if (feast) return feast;
    if (!stay) return first && trip.length + first.length <= 22 ? `${trip} · ${first}` : trip;
    return trip.length > 18 ? trip : `${trip} · ${names.some((n) => HM_TRAVEL.test(n)) ? "Travel" : "Holiday"}`;
  }
  if (!first) return names[0] || (x.away ? "Holiday" : "");
  return second && first.length + second.length <= 22 ? `${first} · ${second}` : first;
}
function hmAheadRow(x, i, all) {
  /* one scale for the week, so that the days can be compared */
  const scale = Math.max(480, ...all.map((y) => y.work)),
    text = hmDayText(x),
    work = x.work >= 15 ? hmHours(x.work) : "",
    all_ = [...x.spans, ...x.own].map((e) => (hmIsSpan(e) ? "" : hm(e.s) + " ") + hmName(e)).join("\n");
  return `<li><button type="button" class="hmDay${x.full ? " full" : ""}" data-lf="hmPlan" data-d="${ymd(x.d)}" title="${esc(all_)}" aria-label="${esc(`${dshort(x.d)}: ${text || "nothing planned"}, ${work ? work + " of work" : "no work"}${x.full ? ", a full day" : ""}. Open in the calendar`)}"><span class="hmDn">${WD[x.d.getDay()]}<b>${x.d.getDate()}</b></span><span class="hmTx${text ? "" : " none"}">${esc(text || "Nothing planned")}</span><span class="ld">${work || "—"}</span><u><s style="width:${lfPct(x.work / scale)}%"></s></u></button></li>`;
}
/* the calendar with this day */
LF_ACT.hmPlan = (b) => {
  anchor = parse(b.dataset.d);
  setTab("plan");
};
wsAddCard({
  ...{ id: "ahead", label: "Next 7 days", order: 40 },
  render() {
    const base = { title: "Next 7 days", act: { lf: "wsGo", to: "calendar" }, cls: "hmAhead" };
    if (!lfCalReady()) return hmCard("hmAhead", { ...base, body: `<p class="hmQuiet">${calErr ? "Your calendar cannot be read at the moment." : "Reading your calendar …"}</p>` });
    const all = hmAhead(),
      work = lfSum(all.map((x) => x.work));
    return hmCard("hmAhead", { ...base, sub: work ? `${hmHours(work)} of work` : "", body: `<ul class="hmDays">${all.map(hmAheadRow).join("")}</ul>` });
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
      ...{ ...base, sub: list.length ? `${good}/${list.length} ${word}` : "" },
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
/* a name as short as a heading needs it: "Seminar Paper – First draft" → "Seminar Paper" */
const hmBrevity = (name) => (name.length > 24 && name.split(/\s+[–-]\s+|:\s+/)[0]) || name;
const hmMinT = (min) => (min < 60 ? `${Math.round(min)} min` : hmT(min));
/* what two titles begin with ("New Year's Eve party" and "… preparations"), else the shorter one */
function hmPairName(a, b) {
  const [x, y] = [a, b].map((n) => n.split(/\s+/));
  let n = 0;
  while (n < x.length && x[n] === y[n]) n++;
  return n > 1 ? x.slice(0, n).join(" ") : hmBrevity(a.length <= b.length ? a : b);
}
function hmNeeds() {
  const out = [];
  if (lfCalReady()) {
    const days_ = hmAhead(),
      full = days_.filter((x) => x.full),
      day = (x) => x.d.toLocaleDateString("en-GB", { weekday: "long" });
    for (const x of days_)
      for (const [a, b] of x.pairs.slice(0, 2))
        out.push({ icon: "warn", cls: "bad", t: `${hmPairName(hmName(a), hmName(b))} conflict`, more: `${hmName(b)} overlaps ${hmName(a)}`, sub: `${hmMinT((Math.min(a.end, b.end) - Math.max(a.s, b.s)) / 6e4)} overlap on ${day(x)}`, act: { lf: "hmPlan", d: ymd(x.d) }, go: "Review" });
    if (full.length) out.push({ icon: "full", cls: "bad", t: "Heavy workload", sub: `${hmHours(lfSum(full.map((x) => x.work)))} ${full.length > 2 ? `across ${full.length} days` : full.length > 1 ? `across ${hmAnd(full.map(day))}` : `on ${day(full[0])}`}`, act: { lf: "nwReplan" }, go: "Replan" });
  }
  const thaw = lfHasView("meals") ? hmThaw() : [];
  if (thaw.length) out.push({ icon: "bowl", cls: "", t: "Thaw for tomorrow", sub: hmAnd(thaw), act: { lf: "wsGo", to: "meals" }, go: "Open" });
  const t0 = lfToday(),
    dues = new Map();
  for (const it of items.values()) {
    const x = hmDeadline(it);
    if (!x) continue;
    const { at, has, need } = x;
    if (x.open)
      out.push({ icon: "flag", cls: "bad", t: hmBrevity(it.title), more: `${it.title}, due ${lfDayText(it.due)}`, sub: need > has ? `${hmMinT(need - has)} still unplanned` : `Due ${lfDayText(it.due)}, nothing planned`, act: { lf: "hmDo", do: "plan", id: it.id }, go: "Plan" });
    /* carried out on its last day: an appointment, no deadline */
    else if (at !== it.due) dues.set(it.due, [...(dues.get(it.due) || []), it]);
  }
  for (const g of lfGoals().filter((x) => x.kind === "steps"))
    for (const s of lfOpenSteps(g).filter((x) => x.due && days(x.due) <= 21))
      out.push({ icon: "flag", cls: s.due < t0 ? "bad" : "", t: s.t || "Step", sub: `${s.due < t0 ? "Was due" : "Due"} ${lfDayText(s.due)}, ${g.name}`, act: { lf: "openGoal", id: g.id }, go: "Open" });
  if (lfNiGoals().length)
    for (const i of lfNiNow().list.filter((x) => !HM_SAID.has(x.type) && !(x.type === "warning" && lfRhythm(lfGoal(x.goalId) || {}))).slice(0, 3)) {
      lfNiShown.add(i.key);
      out.push({ icon: "spark", cls: lfNiBad(i) ? "bad" : "", t: lfMask(i.title), sub: i.text && i.text.length <= 44 ? lfMask(i.text) : "A suggestion", act: { lf: "hmHint", key: i.key }, go: "Look" });
    }
  for (const [d, list] of [...dues].sort())
    out.push({ icon: "flag", cls: "calm", t: list.length > 1 ? `${list.length} deadlines on ${lfDayText(d)}` : list[0].title, sub: list.length > 1 ? "All planned" : `Due ${lfDayText(d)}, planned`, act: list.length > 1 ? { lf: "wsGo", to: "aufgaben" } : { lf: "wsTask", id: list[0].id }, go: "Open" });
  return out;
}
wsAddCard({
  ...{ id: "due", label: "Needs attention", order: 60 },
  render() {
    const all = hmNeeds();
    const row = ({ icon, cls, t, sub, more = t, act: { lf, ...data }, go }, i) =>
      `<li data-h="${70 + i}"><button type="button" class="hmNd ${cls}" data-lf="${lf}"${lfData(data)}><span class="ic">${hmI(icon, 15)}</span><span class="t"><b title="${esc(more)}">${esc(t)}</b><small title="${esc(sub)}">${esc(sub)}</small></span><span class="go">${go}</span></button></li>`;
    return hmCard("hmDue", {
      ...{ title: "Needs attention", sub: all.length ? lfCount(all.length, "items") : "", cls: "hmDue" },
      body: all.length ? `<ul class="hmNds">${all.map(row).join("")}</ul>` : `<p class="hmOk">${hmI("check", 16)}Everything is under control.</p>`,
    });
  },
});
