/* ---- Today, the middle column: the next seven days, goals and deadlines ---- */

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
const HM_FULL = 600;
function hmAhead() {
  const goals = new Set(lfSessions().map((x) => x.id)),
    raw = [1, 2, 3, 4, 5, 6, 7].map((i) => ({ d: addDays(today(), i), ...hmDay(addDays(today(), i)) })),
    all = raw.flatMap((x) => x.list);
  return raw.map(({ d, spans, list }) => {
    /* what began the evening before belongs to that day */
    const own = list.filter((x) => ymd(x.s) === ymd(d)),
      sessions = own.filter((x) => goals.has(x.ev.id)),
      busy = own.filter((x) => x.ev.transparency !== "transparent"),
      clash = busy.filter((x) => busy.some((y) => y !== x && y.s < x.end && y.end > x.s)),
      due = [...items.values()].filter((it) => !it.done && !isPart(it) && it.due === ymd(d)),
      acts = hmGroup(own.filter((x) => !goals.has(x.ev.id)), all);
    return { ...{ d, spans, own, sessions, clash, due, acts }, work: hmMin(list.filter(hmWork), d, addDays(d, 1)), min: hmMin(own, d, addDays(d, 1)) };
  });
}
/* the longest activities, as many as two lines hold */
function hmFew(acts, room) {
  const out = [];
  for (const a of [...acts].sort((x, y) => y.min - x.min)) {
    if (out.length && room < a.text.length) continue;
    room -= a.text.length + 3;
    out.push(a);
  }
  return out;
}
function hmAheadRow(x, i, all) {
  /* the name of a trip stands at its first day, after that "Holiday" says enough */
  const was = new Set((i ? all[i - 1].spans : hmDay(today()).spans).map(hmName)),
    spans = x.spans.filter((s) => !x.acts.length || !was.has(hmName(s))),
    k = ymd(x.d),
    away = x.spans.length > 0 || lfModeOn(lfModes(), k) === "holiday",
    /* the longest ones say what the day is about; shown in the order of the day */
    main = hmFew(x.acts, (spans.length ? 28 : 50) - (x.sessions.length || x.due.length ? 10 : 0)).sort((a, b) => a.s - b.s),
    more = x.acts.length - main.length;
  const text = main.map((a) => esc(a.text)).join(' <span class="sep">·</span> ') + (more > 0 ? ` <span class="sep">+${more}</span>` : "");
  const span = spans.map((s) => `<b class="hmTrip">${esc(hmName(s))}</b>`).join(" ");
  const marks = [
    x.sessions.length && `<i class="mGoal" title="${esc(x.sessions.map(hmName).join(", "))}">${lfCount(x.sessions.length, "goals")}</i>`,
    x.due.length && `<i class="mDue" title="${esc(x.due.map((t) => t.title).join(", "))}">${x.due.length} due</i>`,
    x.clash.length && `<i class="mClash" title="${esc([...new Set(x.clash.map(hmName))].join(", "))}">overlap</i>`,
  ]
    .filter(Boolean)
    .join("");
  const load = away ? "Holiday" : x.work ? hmHours(x.work) : x.own.length ? "" : "free",
    share = Math.min(1, x.work / HM_FULL),
    label = `${dshort(x.d)}, ${x.own.length ? lfCount(x.own.length, "entries") : "nothing planned"}. Show the day`;
  return `<li><button type="button" class="hmDay${[0, 6].includes(x.d.getDay()) ? " we" : ""}" data-lf="hmDay" data-d="${k}" aria-label="${esc(label)}"><span class="dn"><b>${WD[x.d.getDay()]}</b> ${x.d.getDate()}</span><span class="tx">${span}${span && text ? " " : ""}${text || (span ? "" : `<span class="sep">${x.sessions.length ? esc(x.sessions.map(hmName).join(" · ")) : "Nothing planned"}</span>`)}${marks ? `<span class="mk">${marks}</span>` : ""}</span><span class="ld${share >= 0.9 ? " hi" : ""}"${away && x.work ? ` title="${hmHours(x.work)} of work"` : ""}>${load}<u><s style="width:${lfPct(share)}%"></s></u></span></button></li>`;
}
LF_ACT.hmDay = (b) => {
  const x = hmAhead().find((y) => ymd(y.d) === b.dataset.d);
  if (!x) return;
  const row = (e) => `<li><span class="tm">${hm(e.s)}–${hm(e.end)}</span><span class="dot d-${esc(e.cat)}"></span>${wsEvButton(e)}${x.clash.includes(e) ? "<em>overlaps</em>" : ""}</li>`,
    due = x.due.map((it) => `<li><span class="tm">due${it.time ? " " + esc(it.time) : ""}</span><span class="dot d-${esc(it.cat)}"></span><button type="button" class="nm" data-lf="wsTask" data-id="${esc(it.id)}">${esc(it.title)}</button></li>`);
  const rows = x.own.map(row).concat(due).join("");
  lfPop(
    b,
    `<h4>${x.d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</h4>${hmSpans(x.spans)}${rows ? `<ul class="hmL hmPopL">${rows}</ul>` : `<p class="lfAskT">Nothing planned.</p>`}<div class="lfPopA"><button type="button" class="tb" data-lf="hmPlan" data-d="${ymd(x.d)}">Open in Plan</button></div>`,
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
    return hmCard("hmAhead", { ...base, sub: work ? `${hmHours(work)} of work` : "", body: `<ul class="hmL hmDays">${all.map(hmAheadRow).join("")}</ul>`, hint: hmHint("ahead") });
  },
});

/* ---------- goals: a calendar week, never a mix of two ---------- */
/* 1 = the week after the one that is shown first */
let hmNext = 0;
LF_ACT.hmWeek = () => {
  hmNext = hmNext ? 0 : 1;
  wsDraw();
};
const hmDM = (d) => `${+d.slice(8)}.${+d.slice(5, 7)}.`;
function hmGoalRow(goal, week, sessions, i) {
  const g = lfNowGoal(goal),
    end = lfAdd(week, 6),
    t = lfWeekTarget(goal, week, lfModes()),
    entries = lfOwn(lfFill(goal, lfToday()), lfEntries(goal)).filter((e) => e.d >= week && e.d <= end),
    done = lfTotalV(entries),
    mine = sessions.filter((x) => x.g === goal.id && lfYmd(x.s) >= week && lfYmd(x.s) <= end),
    ahead = mine.filter((x) => x.state === "planned" && x.e > Date.now()),
    unit = g.unit === "h" ? " h" : "";
  const cells = lmvDays(week).map((d) => `<span class="c${d === lfToday() ? " td" : ""}">${lfBoardCell(goal, d, { entries, sessions: mine })}</span>`);
  const n = g.unit === "h" ? lfNum(lfSum(ahead.map((x) => (x.e - x.s) / 36e5))) : ahead.length;
  return `<div class="hmGr" data-h="${i < 3 ? 60 + i : 260 + i}"><button type="button" class="nm" data-lf="openGoal" data-id="${esc(goal.id)}" title="${esc(goal.name)}">${esc(goal.name)}</button>${cells.join("")}<span class="sm" title="${esc(`${lfNum(done)} of ${lfNum(t.target)}${unit} done, ${n}${unit} still planned in this week`)}"><b class="${done >= t.target ? "hit" : ""}">${lfNum(done)}/${lfNum(t.target)}${unit}</b></span></div>`;
}
wsAddCard({
  ...{ id: "goals", label: "Goals", order: 50 },
  render() {
    const goals = lfGoals(),
      act = { lf: "wsGo", to: "goals" };
    if (!goals.length)
      return hmCard("hmGoals", {
        ...{ title: "Goals", act },
        body: `<p class="hmQuiet">No goals for ${lfYear()} yet. A few questions turn what you want from the year into weekly steps.</p><button type="button" class="tb pri" data-lf="wizard">Start the questions</button>`,
      });
    const routines = goals.filter(lfRhythm),
      first = lfBoardWeek(routines),
      week = lfAdd(first, 7 * hmNext),
      end = lfAdd(week, 6),
      sessions = lfSessions();
    const list = routines.filter((g) => !(g.from > end) && !(g.to && g.to < week) && !lfWeekTarget(g, week, lfModes()).paused),
      paused = routines.filter((g) => !(g.from > end) && !(g.to && g.to < week)).length - list.length;
    const head = lmvDays(week).map((d) => `<span class="c${d === lfToday() ? " td" : ""}">${LF_WEEKDAYS[lfParse(d).getDay()][0]}<small>${lfParse(d).getDate()}</small></span>`);
    const here = week === lfWeekStart(lfToday()),
      name = here ? "this week" : `${hmDM(week)} to ${hmDM(end)}`;
    return hmCard("hmGoals", {
      ...{ title: "Goals", act, sub: name + (paused ? `, ${paused} paused` : ""), cls: "hmGoalC" },
      right: `<button type="button" class="hmGo" data-lf="hmWeek">${hmNext ? "‹ Back" : "Week after ›"}</button>`,
      body: list.length ? `<div class="hmGoals"><div class="hmGr hd"><span></span>${head.join("")}<span></span></div>${list.map((g, i) => hmGoalRow(g, week, sessions, i)).join("")}</div>` : `<p class="hmQuiet">No weekly goal runs in this week.</p>`,
      hint: hmHint("goals"),
    });
  },
});

/* ---------- deadlines ---------- */
/* open tasks and steps of goals that are due from tomorrow on, within three weeks; what has no time yet and is due within
   two weeks stands in today's tasks already */
function hmDue() {
  const tasks = [...items.values()]
    .filter((it) => !it.done && !isPart(it) && it.due && days(it.due) > 0 && days(it.due) <= 21)
    .map((it) => ({ d: it.due, t: it.title, at: hmPlaced(it).slice(0, 10) >= lfToday(), lf: "wsTask", id: it.id }))
    .filter((x) => x.at || days(x.d) > 14);
  const steps = lfGoals()
    .filter((g) => g.kind === "steps")
    .flatMap((g) => lfOpenSteps(g).filter((s) => s.due && days(s.due) <= 21).map((s) => ({ d: s.due, t: s.t || "Step", of: g.name, at: true, lf: "openGoal", id: g.id })));
  return [...tasks, ...steps].sort((a, b) => a.d.localeCompare(b.d));
}
wsAddCard({
  ...{ id: "due", label: "Upcoming deadlines", order: 60 },
  need: () => hmDue().length > 0,
  render() {
    const all = hmDue(),
      loose = all.filter((x) => !x.at).length;
    const row = (x, i) =>
      `<li data-h="${i < 1 ? 70 : 460 + i}"><span class="tm">${esc(lfDayText(x.d))}</span><button type="button" class="nm" data-lf="${x.lf}" data-id="${esc(x.id)}" title="${esc(x.of ? x.of + ": " + x.t : x.t)}">${esc(x.t)}</button><small class="${x.d < lfToday() ? "red" : ""}">${lfInDays(x.d)}</small>${x.at ? "" : `<em title="It has no time in your calendar yet">no time yet</em>`}</li>`;
    return hmCard("hmDue", { title: "Upcoming deadlines", act: { lf: "wsGo", to: "aufgaben" }, sub: loose ? `${loose} without a time` : "all planned", cls: "hmDue", body: `<ul class="hmL">${all.map(row).join("")}</ul>` });
  },
});
