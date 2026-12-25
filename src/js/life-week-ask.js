/* ---- Life, next week: the questions of "Plan with me" ----
   nwQuestions(ctx) → [{id, label, stage}]: what was answered, and what is still open. Nothing that is known is asked.
   A question draws its card with NW_CARDS[kind](ctx, id) and is answered through nwAnswer(). While it is shown,
   nwPreview(ctx) → [{s,e,name}] is drawn into the calendar, so that a proposal is seen before it is taken.
   nw.pick = {id, list:[{s,e,name,note,on}]}: what is chosen on the open card and not taken yet.
   The order: the calendar, what is special, tasks, how full the week gets, meals and goals, review. */
const NW_STAGE_NAMES = ["Calendar", "Your days", "Tasks", "How busy", "Goals", "Check"];
const NW_FAMILY = /famil|christmas|weihnacht|dinner|lunch|essen|parents|eltern/i;

/* ---------- what there is to ask ---------- */
const nwOwnOps = (id) => nw.ops.filter((o) => o.q === id);
const nwDrafts = (id) => nwOwnOps(id).filter(nwOpen);
/* a trip whose dates have changed has to be explained again */
function nwAnswered(id) {
  if (id.startsWith("trip:") && !nw.trips.find((t) => nwTripId(t) === id.slice(0, id.lastIndexOf(":")))?.is) return null;
  return nw.answers.q[id];
}
function nwQuestions(ctx) {
  const out = [{ id: "cal", label: "Calendar", stage: 0 }];
  const add = (id, label, stage, open) => (nwAnswered(id) || open || nw.step === id) && out.push({ id, label, stage });
  const special = nw.mode === "special",
    kind = nwSpecial(ctx).kind;
  add("week", "Kind of week", 1, !nw.mode && nwLifeMode() === "normal" && ["christmas", "exam"].includes(kind));
  for (const t of nw.trips) for (const [id, label, open] of nwTripSteps(ctx, t)) add(id, label, 1, open);
  if (special) add("family", "Family", 1, nwFamilyTimes(ctx).length > 0);
  add(
    "prep",
    "To prepare",
    1,
    nwOccasions(ctx).some((x) => !x.has),
  );
  const quiet = nw.ops.some((o) => o.kind === "rest") || ctx.keepfree.length;
  /* two days off are rest enough, unless somebody wants more */
  const off = nw.trips.some((t) => ["away", "free"].includes(t.is)) && nwTripDays().length > 1;
  add("rest", "Kept free", 1, !quiet && !off && nwRestTimes(ctx).length > 0);
  add("tasks", "Tasks", 2, nwTaskList().length > 0);
  add("level", "How busy", 3, true);
  add("meals", "Meals", 4, !!nwMeals());
  add("goals", "Goals", 4, nwTableGoals(ctx).length > 0);
  for (const g of ctx.goals) add("goal:" + g.id, g.name, 4, g.auto === "ask" && g.open > 0);
  return out;
}
/* the page to show; when nothing is left it is the review */
const NW_PAGES = ["start", "auto", "self", "replan", "review", "done"];
function nwStep(ctx) {
  const list = nwQuestions(ctx);
  if (NW_PAGES.includes(nw.step) || list.some((q) => q.id === nw.step)) return nw.step;
  return nwNext(ctx);
}
/* the next page of the way that was chosen. Only days away stop the automatic plan: a wrong guess there spoils it */
function nwNext(ctx = nwCtx()) {
  const open = nwQuestions(ctx).filter((q) => !nwAnswered(q.id));
  if (nw.way === "self") return "self";
  if (nw.way === "auto") return open.find((q) => q.id.startsWith("trip:"))?.id || "auto";
  return open[0]?.id || "review";
}
/* stores the answer in one line and goes on */
function nwAnswer(id, text) {
  nw.answers.q = { ...nw.answers.q, [id]: { t: text } };
  Object.assign(nw, { resume: "", pick: null, jump: true, step: "" });
  nw.step = nwNext();
  if (nw.step === "auto") nw.answers.drafted = false;
}
function nwGoTo(id) {
  Object.assign(nw, { resume: "", step: id, pick: null, jump: true });
  nwTouch();
  lfDraw();
}
LF_ACT.nwStep = (b) => nwGoTo(b.dataset.q);
/* from the review: the first question that is still open, else the last one */
LF_ACT.nwQs = () => {
  const list = nwQuestions(nwCtx());
  if (nw.way !== "guided") return nwGoTo(nw.way || "start");
  nwGoTo((list.find((q) => !nwAnswered(q.id)) || list.at(-1)).id);
};
/* a question answered again starts without its earlier drafts; what was placed by hand stays */
const nwDrop = (id) => {
  nw.ops = nw.ops.filter((o) => o.q !== id || nwFixedOp(o));
};
function nwNotPlaced(id, list) {
  const un = { ...nw.answers.un };
  delete un[id];
  if (list?.length) un[id] = list;
  nw.answers.un = un;
}

/* ---------- building blocks of a card ---------- */
/* one answer: a full-width button with its consequence */
const nwBtn = (lf, label, small = "", data = {}, cls = "") =>
  `<button type="button" class="nwA ${cls}" data-lf="${lf}"${lfData(data)}><b>${esc(label)}</b>${small ? `<small>${esc(small)}</small>` : ""}</button>`;
const nwCard = (title, text, body) =>
  `<section class="nwC" tabindex="-1" aria-labelledby="nwCt"><h3 id="nwCt">${esc(title)}</h3>${text ? `<p>${esc(text.replace(/\.\.(?=\s|$)/g, "."))}</p>` : ""}${body}</section>`;
const nwAll = (n) => (n === 1 ? "Add it to the plan" : n === 2 ? "Add both to the plan" : `Add all ${n} to the plan`);
/* the times of nw.pick as switches */
function nwChips() {
  const chip = (x, i) =>
    `<button type="button" class="nwCh" data-lf="nwPick" data-i="${i}" aria-pressed="${!!x.on}"><b>${esc(x.label || nwSpanOf(x))}</b>${x.note ? `<small>${esc(x.note)}</small>` : ""}</button>`;
  return `<div class="nwChs">${nw.pick.list.map(chip).join("")}</div>`;
}
LF_ACT.nwPick = (b) => {
  const x = nw.pick?.list[+b.dataset.i];
  if (!x) return;
  x.on = !x.on;
  lfDraw();
};
LF_ACT.nwNoPick = () => {
  nw.pick = null;
  lfDraw();
};

/* ---------- the calendar ---------- */
const nwSpecial = (ctx) => lwSpecial(nw.week, { modes: lfModes(), events: ctx.busy });
/* what the calendar and the tasks say about the week: [label, text] */
function nwFacts(ctx) {
  if (!ctx.cal.ok) return [["Calendar", ctx.cal.text + (ctx.cal.off ? " You can still plan without it." : "")]];
  const timed = ctx.busy.filter((x) => x.kind === "event"),
    { days, busyMin } = ctx.load;
  const top = [...days].sort((a, b) => b.busyMin - a.busyMin)[0];
  const facts = [
    ["Appointments", timed.length ? `${lfCount(timed.length, "events")}, ${hTxt(busyMin)}, most on ${lfDayText(top.d)}` : "no events yet"],
    ["Free", `${hTxt(ctx.cap.open)} until 22:00 each day${ctx.cap.away ? ", days away not counted" : ""}`],
  ];
  const planned = ctx.goals.flatMap((g) => g.sessions.map((x) => ({ ...x, name: g.name }))).sort((a, b) => a.s - b.s);
  if (planned.length) facts.push(["Planned", planned.map((x) => `${x.name} ${nwWhen(x)}`).join(", ")]);
  const due = [...items.values()]
    .filter((t) => !t.done && !isPart(t) && t.due && t.due <= nwEnd() && (t.due >= nw.week || t.due < lfToday()))
    .sort((a, b) => a.due.localeCompare(b.due));
  const dueText = (t) => `${t.title} (${t.due < lfToday() ? "overdue" : lfDayText(t.due).slice(0, 3)})`;
  if (due.length) facts.push(["Due", due.slice(0, 3).map(dueText).join(", ") + (due.length > 3 ? ` and ${due.length - 3} more` : "")]);
  const odd = nwDays()
    .map((d) => [d, lwHolidays(d.slice(0, 4)).get(d)])
    .filter((x) => x[1])
    .map(([d, name]) => `${name} ${lfDayText(d)}`);
  const long = [...new Set(ctx.busy.filter((x) => x.kind !== "event").map((x) => lfModeName(x.name)))].slice(0, 3);
  if (odd.length || long.length) facts.push(["Unusual", [...new Set([...odd, ...long])].join(", ")]);
  return facts;
}
const nwFactsHtml = (facts) => `<dl class="lfAb nwFa">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>`;
function nwCalCard(ctx) {
  const more = `<p class="nwMore">Missing something? <button type="button" class="nwLk" data-lf="nwAddEvent">Add an appointment</button> · <button type="button" class="nwLk" data-lf="nwAddTrip">Add a trip or days off</button></p>`;
  const text = ctx.cal.ok
    ? "Everything else is planned around it."
    : ctx.cal.off
      ? "Without it I can't see when you are busy. You can still plan."
      : ctx.cal.text;
  const go = nwBtn("nwCalOk", ctx.cal.ok ? "Yes, nothing is missing" : "Continue without my calendar", "", {}, "pri");
  return nwCard(
    ctx.cal.ok ? "Is your calendar complete?" : "Your calendar is not there yet",
    text,
    `${nwFactsHtml(nwFacts(ctx))}<div class="nwAs">${ctx.cal.ok || ctx.cal.off ? go : ""}</div>${more}`,
  );
}
LF_ACT.nwCalOk = () => {
  const n = nwBusy().filter((x) => x.kind === "event").length;
  nwDo(() => nwAnswer("cal", nwCal().ok ? lfCount(n, "events") : "without the calendar"));
};
/* a missing appointment is a draft like everything else, written with the rest */
LF_ACT.nwAddEvent = (b) => {
  const d = b.dataset.d || nwDays().find((x) => x >= lfToday()) || nw.week;
  const cats = CATS.map((c) => `<option${c === "Privat" ? " selected" : ""}>${esc(c)}</option>`).join("");
  const pop = lfPop(
    b,
    `<div class="nwPo"><h4>Add an appointment</h4><input id="nwAn" maxlength="120" autocomplete="off" placeholder="What is it?" aria-label="Name" autofocus><div id="nwTf"></div><label class="nwCk">Calendar <select id="nwAc">${cats}</select></label><p class="lfErr" id="nwPe" role="alert"></p><div class="lfPopA"><span class="lfSp"></span><button type="button" class="tb pri" data-enter data-lf="nwAddSave">Add to the plan</button></div></div>`,
    "Add an appointment",
  );
  if (!pop) return;
  nwPopAt = timeFields($("nwTf"), { ids: { date: "nwPd", s: "nwPs", d: "nwPl", e: "nwPx" } });
  nwPopAt.set({ date: d, ...(b.dataset.min && { s: +b.dataset.min }) });
  lfPopPlace(pop, b.getBoundingClientRect());
  $("nwAn").focus();
};
LF_ACT.nwAddSave = () => {
  const name = $("nwAn").value.trim(),
    val = nwPopAt.read(),
    cat = $("nwAc").value;
  const r = !name
    ? { bad: "Give it a name." }
    : !val.ready
      ? { bad: val.error || "Enter a start and a length." }
      : nwTyped({ id: "new", name, cat, kind: "event" }, val);
  if (r.bad) return ($("nwPe").textContent = r.bad);
  lfPopClose();
  nwDo(() => nw.ops.push(nwNewOp({ kind: "event", name, cat, q: "cal", s: val.startMs, e: val.endMs, src: "user", locked: true })));
};

/* ---------- what kind of week ---------- */
/* the likely type first, with where it comes from */
function nwTypeChoice(ctx) {
  const own = nwLifeMode(),
    special = nwSpecial(ctx);
  if (nw.mode) return { type: nw.mode, why: "chosen" };
  if (own !== "normal") return { type: own, why: "from your special periods" };
  const type = { christmas: "special", exam: "exam" }[special.kind];
  return type ? { type, why: "suggested", name: special.name } : { type: "normal", why: "" };
}
function nwTypesHtml(ctx) {
  const pick = nwTypeChoice(ctx),
    types = Object.keys(NW_TYPES).filter((k) => k !== "special" || pick.type === k || nwSpecial(ctx).kind === "christmas");
  types.sort((a, b) => (b === pick.type) - (a === pick.type));
  return types
    .map((k) => {
      const [name, does] = NW_TYPES[k];
      return nwBtn("nwType", name, does + (k === pick.type && pick.why ? ` · ${pick.why}` : ""), { type: k }, k === pick.type ? "pri" : "");
    })
    .join("");
}
function nwWeekCard(ctx) {
  const pick = nwTypeChoice(ctx),
    keep = ["exam", "holiday", "recovery"].includes(nw.mode) && nwLifeMode() !== nw.mode;
  const foot = keep
    ? `<p class="nwMore">This counts for one week only. <button type="button" class="nwLk" data-lf="nwKeepMode">Save it in your calendar of special periods</button></p>`
    : "";
  const text = pick.name ? `${pick.name}. Choose how much you want to do.` : "This decides how often your goals are planned.";
  return nwCard(
    pick.why === "suggested" ? "Is this a special week?" : "What kind of week is it?",
    text,
    `<div class="nwAs">${nwTypesHtml(ctx)}</div>${foot}`,
  );
}
LF_ACT.nwType = (b) => {
  const inPop = !!b.closest("#lfPop"),
    { type } = b.dataset;
  lfPopClose();
  nwDo(() => {
    const at = nw.step;
    nw.mode = type === nwLifeMode() ? null : type;
    nwAnswer("week", NW_TYPES[type][0]);
    /* from the button in the head: the page stays where it was */
    if (inPop) nw.step = at;
    nwRedraft();
  });
};
LF_ACT.nwKeepMode = () => lfModeForm({ kind: nw.mode, from: nw.week, to: nwEnd() });

/* ---------- Christmas, and what has to be prepared ---------- */
/* a noon and an evening on the three days, as far as they are free and still to come */
function nwFamilyTimes(ctx) {
  const days = nwDays().filter((d) => /-12-2[456]$/.test(d));
  const spans = days.flatMap((d) => [
    [d, 12, 15, "midday"],
    [d, 18, 22, "evening"],
  ]);
  return spans
    .map(([d, from, to, part]) => ({
      ...{ s: lwAt(d, from * 60), e: lwAt(d, to * 60), name: "Family time", label: `${lfDayText(d)} ${part}` },
    }))
    .filter((x) => x.s > ctx.now && !ctx.busy.some((b) => b.blocks && lwCut(x.s, x.e, b.s, b.e)));
}
function nwFamilyCard(ctx) {
  const known = ctx.busy.filter((x) => x.kind === "event" && NW_FAMILY.test(x.name));
  if (nw.pick?.id !== "family" || (ctx.cal.ok && !nw.pick.cal)) {
    const has = nwDrafts("family").map((o) => o.s);
    nw.pick = { id: "family", cal: ctx.cal.ok, list: nwFamilyTimes(ctx).map((x) => ({ ...x, on: has.includes(x.s) })) };
  }
  const n = nw.pick.list.filter((x) => x.on).length;
  const text = known.length
    ? `Already in the calendar: ${known.map((x) => `${x.name} ${nwWhen(x)}`).join(", ")}.`
    : "Nothing that looks like family time is in the calendar yet.";
  const done = n
    ? nwBtn("nwTake", `Add ${n === 1 ? "this" : "these " + n}`, "you can still change the times", { q: "family" }, "pri")
    : nwBtn("nwNone", "No, nothing is missing", "", { q: "family" }, "pri");
  return nwCard("Is any family time missing?", text, nwChips() + `<div class="nwAs">${done}</div>`);
}
function nwPrepCard(ctx) {
  const list = nwOccasions(ctx);
  if (nw.pick?.id !== "prep")
    nw.pick = { id: "prep", list: list.map((x) => ({ ...x, on: nwAnswered("prep") ? nw.answers.prep.includes(x.id) : false })) };
  const n = nw.pick.list.filter((x) => x.on).length;
  const chip = (x, i) =>
    `<button type="button" class="nwCh" data-lf="nwPick" data-i="${i}" aria-pressed="${!!x.on}"><b>${esc(x.label)}</b><small>${esc(x.has ? `already there: ${x.has}` : `${effTxt(x.minutes)}${x.before ? `, before ${lfDayText(x.before)}` : ""}`)}</small></button>`;
  const go = n
    ? nwBtn("nwPrepTake", `Find time for ${n === 1 ? "this" : `these ${n}`}`, "before the day it is needed", {}, "pri")
    : nwBtn("nwNone", "Nothing to prepare", "", { q: "prep" }, "pri");
  return nwCard(
    "Do you need time to prepare something?",
    "Choose what you still have to do.",
    `<div class="nwChs">${nw.pick.list.map(chip).join("")}</div><div class="nwAs">${go}</div>`,
  );
}
const nwPrepPicked = () => nw.pick.list.filter((x) => x.on).map((x) => x.id);
function nwPrepPlan(ctx) {
  const base = nw.ops.filter((o) => o.q !== "prep" || nwFixedOp(o)),
    old = nw.answers.prep;
  nw.answers.prep = nwPrepPicked();
  const r = nwPlace(ctx, base, nwPrepItems(ctx, base));
  nw.answers.prep = old;
  return r;
}
LF_ACT.nwPrepTake = () => {
  const ids = nwPrepPicked(),
    r = nwPrepPlan(nwCtx());
  nwDo(() => {
    nwDrop("prep");
    nw.answers.prep = ids;
    nw.ops.push(...r.ops);
    nwNotPlaced("prep", r.un);
    nwAnswer("prep", r.ops.length ? nwTimes(r.ops) : "no room yet");
  });
};

/* ---------- protected time ---------- */
/* free evenings and whole free days of the week that are still to come */
function nwRestTimes(ctx, base = nw.ops) {
  const away = nw.trips.flatMap(lrSpans).map(([s, e]) => ({ s, e }));
  const taken = [...ctx.busy.filter((x) => x.blocks), ...base.filter((o) => o.q !== "rest"), ...away];
  const free = (s, e) => s > ctx.now && !taken.some((x) => lwCut(s, e, x.s, x.e));
  return nwDays().flatMap((d) => {
    const we = [0, 6].includes(lfParse(d).getDay()),
      day = [lwAt(d, 540), lwAt(d, 1320)],
      evening = [lwAt(d, 1080), lwAt(d, 1320)];
    if (we && free(...day)) return [{ s: day[0], e: day[1], name: "Free day", label: `${lfDayText(d)} all day` }];
    return free(...evening) ? [{ s: evening[0], e: evening[1], name: "Free evening", label: `${lfDayText(d)} evening` }] : [];
  });
}
/* a free day at the weekend and the evening after the fullest day */
function nwRestIdea(ctx, list) {
  const load = (x) => ctx.load.days.find((y) => y.d === lfYmd(x.s)),
    weight = (x) => load(x).busyMin + load(x).opMin;
  const day = list.filter((x) => x.name === "Free day").at(-1),
    evening = list.filter((x) => x.name !== "Free day").sort((a, b) => weight(b) - weight(a));
  return [day, ...evening.slice(0, nwType() === "normal" || nwType() === "exam" ? 1 : 2)].filter(Boolean);
}
function nwRestCard(ctx) {
  /* chosen again once the calendar is known: before that every evening looks free */
  if (nw.pick?.id !== "rest" || (ctx.cal.ok && !nw.pick.cal)) {
    const list = nwRestTimes(ctx),
      has = nwDrafts("rest").map((o) => o.s),
      idea = nwAnswered("rest") ? [] : nwRestIdea(ctx, list);
    nw.pick = {
      id: "rest",
      cal: ctx.cal.ok,
      list: list.map((x) => ({ ...x, on: has.includes(x.s) || idea.includes(x) })),
    };
  }
  const n = nw.pick.list.filter((x) => x.on).length;
  const cal = `<label class="nwCk"><input type="checkbox" data-lfc="nwRestCal"${nw.answers.restCal ? " checked" : ""}>Also add it to my Google calendar</label>`;
  const take = n ? nwBtn("nwTake", `Keep ${n === 1 ? "this time" : `these ${n} times`} free`, "", { q: "rest" }, "pri") : "";
  const text = "Nothing is planned there. It is not added to your calendar unless you tick the box.";
  const none = nwBtn("nwNone", "Continue without free time", "", { q: "rest" }, n ? "" : "pri");
  return nwCard("Which time do you want to keep free?", text, `${nwChips()}${cal}<div class="nwAs">${take}${none}</div>`);
}
LF_ACT.nwRestCal = (f) =>
  nwDo(() => {
    nw.answers.restCal = f.checked;
  });

/* ---------- tasks ---------- */
const NW_PICKS = [
  ["plan", "This week", "gets a time this week"],
  ["next", "Next week", "asked again next week"],
  ["leave", "Not now", "stays in your task list"],
];
const NW_ESTS = [15, 30, 60, 120, 180];
function nwTasksPlan(ctx) {
  const base = nw.ops.filter((o) => o.q !== "tasks" || nwFixedOp(o));
  if (nwSpread() === "manual") return { ops: [], un: [] };
  const list = nwTaskList().filter((t) => t.pick === "plan");
  return nwPlace(
    ctx,
    base,
    list.flatMap((t) => nwTaskItems(t, base)),
  );
}
function nwTaskRow(t) {
  const picks = ["self", "flex"].includes(t.pick) ? [[t.pick, t.pick === "self" ? "I choose" : "Optional"], ...NW_PICKS] : NW_PICKS;
  const radio = ([v, label]) =>
    `<label><input type="radio" name="nwT_${esc(t.id)}" value="${v}" data-lfc="nwTask" data-id="${esc(t.id)}"${v === t.pick ? " checked" : ""}><span>${label}</span></label>`;
  const facts = [
    t.late ? "overdue since " + lfDayText(t.due) : t.due ? "due " + lfDayText(t.due) : "no deadline",
    t.parts.length > 1 ? `in ${t.parts.length} parts` : "",
    t.of || "",
    t.moved ? "moved from last week" : "",
  ];
  const len = `<button type="button" class="nwLen${t.how === "assumed" ? " q" : ""}" data-lf="nwLen" data-id="${esc(t.id)}" aria-label="${esc(`Length of ${t.name}: ${effTxt(t.min)}${t.how ? ", " + t.how : ""}. Change`)}" title="${esc(t.how ? t.how[0].toUpperCase() + t.how.slice(1) : "Estimate")}">${effTxt(t.min)}${t.how === "assumed" ? "?" : ""}</button>`;
  return `<li class="nwT2"><span><b title="${esc(t.name)}">${esc(t.name)}</b><small${t.late ? ' class="red"' : ""}>${esc(facts.filter(Boolean).join(" · "))}</small></span>${len}<span class="lfRd" role="radiogroup" aria-label="${esc(t.name)}">${picks.map(radio).join("")}</span></li>`;
}
/* the answer of this week; "plan" for a task that is planned anyway does not need one */
LF_ACT.nwTask = (f) =>
  nwDo(() => {
    nw.answers.tasks = { ...nw.answers.tasks, [f.dataset.id]: f.value };
  });
LF_ACT.nwLen = (b) => {
  const t = nwTaskById(b.dataset.id);
  if (!t) return;
  const chip = (m) =>
    `<button type="button" class="tb${t.min === m ? " on" : ""}" data-lf="nwEst" data-id="${esc(t.id)}" data-m="${m}">${effTxt(m)}</button>`;
  const split =
    t.min > nwPref().block + 30 && !t.step
      ? `<label class="nwCk"><input type="checkbox" data-lfc="nwSplit" data-id="${esc(t.id)}"${t.parts.length > 1 ? " checked" : ""}>Split into parts of up to ${effTxt(nwPref().block)}</label>`
      : "";
  const more = `<button type="button" class="tb" data-lf="nwTaskSelf" data-id="${esc(t.id)}">I'll choose the time</button>${t.step ? "" : `<button type="button" class="tb" data-lf="nwTaskDone" data-id="${esc(t.id)}">Already done</button>`}`;
  lfPop(
    b,
    `<div class="nwPo"><h4>How long will it take?</h4><p class="lfAskT">${esc(t.name)}${t.how ? ` · ${esc(t.how)}` : ""}</p><div class="nwEs">${NW_ESTS.map(chip).join("")}<label>or <input id="nwEm" inputmode="decimal" size="4" aria-label="Hours" placeholder="4.5"> h</label><button type="button" class="tb" data-enter data-lf="nwEst" data-id="${esc(t.id)}">Set</button></div>${split}<div class="lfPopA">${more}</div></div>`,
    "Length of " + t.name,
  );
};
LF_ACT.nwEst = (b) => {
  const m = +b.dataset.m || Math.round((lfTyped($("nwEm").value) * 60) / 15) * 15;
  if (!(m >= 15 && m <= 6000)) return $("nwEm").focus();
  lfPopClose();
  nwDo(() => {
    nw.answers.est = { ...nw.answers.est, [b.dataset.id]: m };
  });
};
LF_ACT.nwSplit = (f) => {
  lfPopClose();
  nwDo(() => {
    const { [f.dataset.id]: _, ...rest } = nw.answers.split || {};
    nw.answers.split = f.checked ? rest : { ...rest, [f.dataset.id]: false };
  });
};
LF_ACT.nwTaskSelf = (b) => {
  lfPopClose();
  nwDo(() => {
    nw.answers.tasks = { ...nw.answers.tasks, [b.dataset.id]: "self" };
  });
};
LF_ACT.nwTaskDone = async (b) => {
  const t = items.get(b.dataset.id);
  lfPopClose();
  if (t) await finishTask(t.id, t);
  lfDraw();
};
LF_ACT.nwAllTasks = (b) =>
  nwDo(() => {
    const ids = nwTaskList()
      .filter((t) => t.group === "now")
      .map((t) => [t.id, b.dataset.v]);
    nw.answers.tasks = { ...nw.answers.tasks, ...Object.fromEntries(ids) };
  });
LF_ACT.nwSpread = (f) =>
  nwDo(() => {
    nw.answers.spread = f.value;
  });
const nwSpreadHtml = () => {
  const [, , does] = NW_SPREADS.find((x) => x[0] === nwSpread()) || NW_SPREADS[0];
  return `<div class="nwOpt"><span>When to do them<small>${esc(does)}</small></span><select data-lfc="nwSpread" id="nwSpr" aria-label="When to do the tasks">${lfOptions(
    NW_SPREADS.map((x) => [x[0], x[1]]),
    nwSpread(),
  )}</select></div>`;
};
function nwTasksCard(ctx) {
  const list = nwTaskList(),
    now = list.filter((t) => t.group === "now"),
    later = list.filter((t) => t.group === "later"),
    { ops, un } = nwTasksPlan(ctx),
    chosen = list.filter((t) => t.pick === "plan"),
    sum = lfSum(chosen.map((t) => t.min)),
    room = ctx.cap.open + ctx.cap.planned;
  const small = un.length
    ? `${lfSum(un.map((u) => u.n))} don't fit: ${un[0].why}`
    : ops.length
      ? `${hTxt(sum)} of your ${hTxt(room)} free time`
      : "";
  const label = !chosen.length
    ? "Continue without tasks"
    : nwSpread() === "manual"
      ? "Continue, I'll choose the times"
      : `Find times for ${chosen.length === 1 ? "this task" : `these ${chosen.length} tasks`}`;
  const bulk =
    now.length > 2
      ? `<p class="nwBk">Set all to: <button type="button" class="nwLk" data-lf="nwAllTasks" data-v="plan">This week</button> · <button type="button" class="nwLk" data-lf="nwAllTasks" data-v="next">Next week</button> · <button type="button" class="nwLk" data-lf="nwAllTasks" data-v="leave">Not now</button></p>`
      : "";
  const wait = later.length
    ? `<details class="nwDt" data-keep="nwLater"><summary>${lfCount(later.length, "tasks")} can wait</summary><ul class="nwTs">${later.map(nwTaskRow).join("")}</ul></details>`
    : "";
  const body = `${bulk}${now.length ? `<ul class="nwTs">${now.map(nwTaskRow).join("")}</ul>` : ""}${wait}${chosen.length > 1 || nw.answers.spread ? nwSpreadHtml() : ""}<div class="nwAs">${nwBtn("nwTasks", label, small, {}, "pri")}</div>`;
  return nwCard("Which tasks do you want to do this week?", "Click a duration to change it.", body);
}
LF_ACT.nwTasks = () => {
  const list = nwTaskList(),
    { ops, un } = nwTasksPlan(nwCtx());
  nwDo(() => {
    nwDrop("tasks");
    nw.ops.push(...ops);
    nw.answers.tasks = { ...nw.answers.tasks, ...Object.fromEntries(list.filter((t) => t.group === "now").map((t) => [t.id, t.pick])) };
    nwNotPlaced("tasks", un);
    const count = (v) => list.filter((t) => t.group === "now" && t.pick === v).length;
    const parts = [
      [new Set(ops.map((o) => o.taskId || o.step)).size, "planned"],
      [count("self"), "you choose the time"],
      [count("next"), "next week"],
      [count("leave"), "not now"],
    ].filter((x) => x[0]);
    nwAnswer("tasks", parts.map((x) => x.join(" ")).join(", ") || "none planned");
  });
};

/* ---------- how full the week gets ---------- */
const NW_LEVEL_TEXT = { relaxed: "Relaxed", balanced: "Balanced", productive: "Busy" };
const nwLevelText = () => NW_LEVEL_TEXT[nwLevel()] || `Up to ${nwPct()} %`;
/* where the time of the week goes; every hour counts once */
function nwCapHtml(ctx) {
  const c = ctx.cap;
  const parts = [
    ["fixed", "Appointments", c.fixed],
    ["planned", "Planned", c.planned],
    ["kept", "Kept free", c.kept],
    ["away", "Days away", c.away],
    ["open", "Free", c.open],
  ].filter((x) => x[2] > 0);
  const bar = parts.map(([k, , n]) => `<i class="c-${k}" style="flex:${n}"></i>`).join("");
  return `<div class="nwCap"><div aria-hidden="true">${bar}</div><p>${parts.map(([k, label, n]) => `<span><i class="c-${k}"></i>${label} ${hTxt(n)}</span>`).join("")}</p></div>`;
}
function nwDaysTable(ctx) {
  const opts = Object.entries(LR_DAY_KINDS).map(([k, v]) => [k, v.label]);
  const row = (d) => {
    const x = ctx.cap.days.find((y) => y.d === d),
      away = nw.trips.some((t) => t.is && lrOnDay(t, d));
    return `<li><b>${lfDayText(d)}</b><small>${esc([x.fixed ? hTxt(x.fixed) + " appointments" : "", hTxt(x.open) + " free", away ? "special day" : ""].filter(Boolean).join(" · "))}</small><select data-lfc="nwDay" data-d="${d}" id="nwDk${d}" aria-label="${lfDayText(d)}: how busy">${lfOptions(opts, nwDayKind(ctx, d))}</select></li>`;
  };
  return `<ul class="nwDk">${nwDays()
    .filter((d) => d >= lfToday())
    .map(row)
    .join("")}</ul>`;
}
LF_ACT.nwDay = (f) =>
  nwDo(() => {
    nw.answers.days = { ...nw.answers.days, [f.dataset.d]: f.value };
    nwRedraft();
  });
function nwLevelCard(ctx) {
  const at = nwLevel();
  const opt = (k) => {
    const limit = nwWith({ level: k }, nwLimit);
    const say = { relaxed: "lots of free time", balanced: "work, goals and free time", productive: "little free time" }[k];
    return nwBtn("nwLevel", NW_LEVEL_TEXT[k], `${say} · up to ${hTxt(limit)}`, { v: k }, k === at ? "pri" : "");
  };
  const own = Object.hasOwn(LR_LEVELS, at) ? "" : at;
  const custom = `<div class="nwOpt"><span>Or your own limit<small>share of your free time</small></span><span class="nwPc"><input id="nwPcI" inputmode="numeric" size="3" value="${esc(own)}" placeholder="65" aria-label="Limit in percent"> % <button type="button" class="tb" data-lf="nwLevel" data-v="own">Use</button></span></div>`;
  const days = `<details class="nwDt" data-keep="nwPerDay"><summary>Set each day</summary>${nwDaysTable(ctx)}</details>`;
  return nwCard(
    "How busy may this week be?",
    "It is a maximum. Only deadlines and your minimum goals may go over it.",
    `${nwCapHtml(ctx)}<div class="nwAs">${Object.keys(LR_LEVELS).map(opt).join("")}</div>${custom}${days}`,
  );
}
LF_ACT.nwLevel = (b) => {
  const v = b.dataset.v === "own" ? Math.round(+$("nwPcI").value) : b.dataset.v;
  if (b.dataset.v === "own" && !(v >= 10 && v <= 100)) return $("nwPcI").focus();
  nwDo(() => {
    nw.answers.level = v;
    nwAnswer("level", `${nwLevelText()}, up to ${hTxt(nwLimit(nwCtx()))}`);
  });
};

/* ---------- meals ---------- */
function nwMealPlan(ctx) {
  const base = nw.ops.filter((o) => o.q !== "meals" || nwFixedOp(o));
  return nwPlace(ctx, base, nwMealItems(ctx, base));
}
function nwMealsCard(ctx) {
  const m = nwMeals(),
    { ops, un } = nwMealPlan(ctx);
  const what = [
    m.cook.length ? lfCount(m.cook.length, "meals") + " to cook" : "",
    m.shop ? "one trip for " + lfCount(m.shop.n || 0, "items") : "",
  ].filter(Boolean);
  const notes = ops
    .filter((o) => o.kind === "shop" && lwShopNote(o.s) === "check hours")
    .map((o) => `Shops may close early on ${lfDayText(lfYmd(o.s))}, please check.`);
  if (un.length) notes.push(`No room for ${nwList(un.map((u) => u.name))}.`);
  if (m.open) notes.push(`${lfCount(m.open, "meals")} not chosen yet.`);
  const rows = ops.map((o) => `<li><span><b>${esc(o.name)}</b><small>${esc(nwSpanOf(o))}</small></span></li>`).join("");
  const take = ops.length ? nwBtn("nwMeals", nwAll(ops.length), "you can still drag them to other times", {}, "pri") : "";
  const more =
    m.open && lfHasView("meals")
      ? `<button type="button" class="nwA" data-lf="view" data-view="meals"><b>Choose the meals first</b></button>`
      : "";
  const body = `<ul class="nwTs">${rows}</ul><div class="nwAs">${take}${more}${nwBtn("nwNone", "Skip this week", "", { q: "meals" }, take ? "" : "pri")}</div>`;
  return nwCard("When do you shop and cook?", [nwList(what) + ".", ...notes].join(" "), body);
}
LF_ACT.nwMeals = () => {
  const { ops, un } = nwMealPlan(nwCtx());
  nwDo(() => {
    nwDrop("meals");
    nw.ops.push(...ops);
    nwNotPlaced("meals", un);
    nwAnswer("meals", nwTimes(ops));
  });
};

/* ---------- goals ---------- */
/* everything the week asks for, done or not; ignored ones are not mentioned */
const nwTableGoals = (ctx) => ctx.goals.filter((g) => g.auto !== "ignore" && g.auto !== "ask" && (g.usual > 0 || g.target > 0));
const nwGoalOp = (o) => !!o.goalId && !o.step && !nwFixedOp(o);
function nwGoalsPlan(ctx) {
  const base = nw.ops.filter((o) => !nwGoalOp(o) || !nwTableGoals(ctx).some((g) => g.id === o.goalId));
  return nwPlace(
    ctx,
    base,
    nwGoalItems(
      ctx,
      base,
      nwTableGoals(ctx).filter((g) => g.auto === "auto"),
    ),
  );
}
const NW_WHENS = [
  ["", "Any time"],
  ["m", "Mornings"],
  ["a", "Afternoons"],
  ["e", "Evenings"],
  ["manual", "I choose"],
  ["flex", "Optional"],
];
/* why the week asks for another number than usual */
function nwGoalWhy(g) {
  if (g.done || g.have) return `${lfNum(Math.min(g.have, 99))} done or planned`;
  if (g.target === g.usual) return g.onTrip ? "some of it optional" : "";
  if (nw.answers.want[g.id] != null) return "your choice";
  if (g.daysLeft === 0) return g.onTrip ? "optional while away" : "not this week";
  if (g.daysLeft < 7 && g.rec === g.target) return lfCount(g.daysLeft, "free days");
  return g.target < g.usual ? "less this week" : "more this week";
}
function nwGoalRow(ctx, plan, g) {
  const got = plan.ops.filter((o) => o.goalId === g.id).length,
    un = plan.un.find((u) => u.key === "goal:" + g.id),
    lv = [
      ["minimum", g.min],
      ["standard", g.std],
      ["stretch", g.stretch],
    ]
      .filter((x) => x[1] > 0)
      .map((x) => x.join(" "));
  const btn = (by, t, word) =>
    `<button type="button" data-lf="nwWant" data-g="${esc(g.id)}" data-by="${by}" aria-label="${word}: ${esc(g.name)}"${by < 0 && g.target <= 0 ? " disabled" : ""}>${t}</button>`;
  const facts = [`usually ${lfNum(g.usual)}`, nwGoalWhy(g) || effTxt(g.minutes)].filter(Boolean).join(" · ");
  return `<li><span><button type="button" class="nwNm" data-lf="nwStep" data-q="goal:${esc(g.id)}" title="Choose the times yourself">${esc(g.name)}</button><small title="${esc(lv.join(", "))}">${esc(facts)}</small></span><span class="nwSt2">${btn(-1, "−", "Less")}<b>${lfNum(g.target)}</b>${btn(1, "+", "More")}</span><select data-lfc="nwWhen" data-g="${esc(g.id)}" id="nwW_${esc(g.id)}" aria-label="When: ${esc(g.name)}">${lfOptions(NW_WHENS, g.auto === "auto" ? nw.answers.part[g.id] || "" : g.auto)}</select>${un ? `<small class="red">Only ${got} of ${got + un.n} fit: ${esc(un.why)}</small>` : ""}</li>`;
}
LF_ACT.nwWant = (b) =>
  nwDo(() => {
    const g = nwCtx().goals.find((x) => x.id === b.dataset.g);
    nw.answers.want = { ...nw.answers.want, [g.id]: lfClamp(0, 14, g.target + +b.dataset.by) };
  }, "want" + b.dataset.g);
LF_ACT.nwWhen = (f) =>
  nwDo(() => {
    const { g } = f.dataset,
      { [g]: _, ...part } = nw.answers.part,
      { ["goal:" + g]: __, ...auto } = nw.answers.auto,
      by = ["manual", "flex"].includes(f.value) ? f.value : "auto";
    nw.answers.part = f.value && by === "auto" ? { ...part, [g]: f.value } : part;
    nw.answers.auto = by === (nwPref().auto["goal:" + g] || "auto") ? auto : { ...auto, ["goal:" + g]: by };
  });
function nwGoalsCard(ctx) {
  const plan = nwGoalsPlan(ctx),
    list = nwTableGoals(ctx),
    self = list.filter((g) => g.auto === "manual" && g.open).length;
  const min = nwMinutes(plan.ops);
  const label = plan.ops.length ? `Add ${plan.ops.length === 1 ? "this session" : `these ${plan.ops.length} sessions`}` : "Continue";
  const small = [min ? hTxt(min) : "", self ? `you choose the time for ${self}` : ""].filter(Boolean).join(", ");
  const text = nw.trips.some((t) => t.is === "away")
    ? "Your yearly targets stay as they are. This week only counts the days you are home."
    : "Choose how often and when. Click a name to pick exact times.";
  return nwCard(
    "How often do you want to work on your goals?",
    text,
    `<ul class="nwTs nwGs">${list.map((g) => nwGoalRow(ctx, plan, g)).join("")}</ul>${nwLearnHtml(ctx)}<div class="nwAs">${nwBtn("nwGoals", label, small, {}, "pri")}${nwBtn("nwNone", "No goals this week", "", { q: "goals" })}</div>`,
  );
}
LF_ACT.nwGoals = () => {
  const ctx = nwCtx(),
    ids = nwTableGoals(ctx).map((g) => g.id),
    { ops, un } = nwGoalsPlan(ctx);
  nwDo(() => {
    nw.ops = nw.ops.filter((o) => !nwGoalOp(o) || !ids.includes(o.goalId)).concat(ops);
    nwNotPlaced("goals", un);
    nwAnswer("goals", ops.length ? `${lfCount(ops.length, "sessions")}, ${hTxt(nwMinutes(ops))}` : "nothing new");
  });
};

/* ---------- one goal: days and times to choose from ---------- */
const NW_PARTS = [
  ["Morning", 6, 11],
  ["Midday", 11, 14],
  ["Afternoon", 14, 17],
  ["Evening", 17, 22],
];
/* an event that sounds like this routine but is not counted for it */
function nwLookalikes(ctx, it) {
  const known = new Set([...lfSessions().map((x) => x.id), ...nw.ops.map((o) => o.eventId).filter(Boolean)]);
  return ctx.busy.filter((x) => x.kind === "event" && x.id && !known.has(x.id) && lwGoalFor(x.name.toLowerCase(), ctx.goals) === it.goalId);
}
function nwItemOf(ctx, id) {
  const g = ctx.goals.find((x) => "goal:" + x.id === id);
  return g ? { ...g, q: id, goalId: g.id, windows: nwGoalWindows(ctx, g) } : null;
}
const nwItemDrafts = (it) => nw.ops.filter((o) => o.goalId === it.goalId && !o.step && nwOpen(o));
/* what is chosen, at first the drafts or the proposal */
function nwGoalPick(ctx, it) {
  if (nw.pick?.id === it.q) return nw.pick.list;
  const own = nwItemDrafts(it),
    ops = own.length ? own : nwPlace(ctx, nw.ops, nwGoalItems(ctx, nw.ops, [{ ...it }])).ops;
  nw.pick = { id: it.q, cal: ctx.cal.ok, list: ops.map((o) => ({ s: o.s, e: o.e, on: true })) };
  return nw.pick.list;
}
/* the best time of one part of a day, or why there is none */
function nwCell(ctx, it, d, [, from, to], list) {
  const [a, b] = [lwAt(d, from * 60), lwAt(d, to * 60)],
    on = list.find((x) => x.s >= a && x.s < b);
  if (on) return { ...on, on: true };
  if (d < lfToday() || b < ctx.now) return { why: "over" };
  if (!it.runs.includes(d)) return { why: "skipped" };
  const own = nwItemDrafts(it),
    ops = nw.ops.filter((o) => !own.includes(o)).concat(list.map((x) => ({ ...x, kind: "session" })));
  const w = ctx.windows.find((x) => x.d === d),
    win = { d, from: Math.max(from, w.from), to: Math.min(22, to + it.minutes / 60 - 0.25) };
  const q = { ...lwItemQuery(nwAsked(ctx, ops), { ...it, kind: "session" }, ops, ctx.now), distinct: false, windows: [win] };
  const [slot] = lwSlots(q);
  if (slot) return { s: slot.s, e: slot.e, good: slot.inPrefs };
  const rule = q.blocks.find((x) => lwCut(x.s, x.e, a, b) > 0);
  return { why: rule ? (rule.pol === "ask" ? "not decided" : rule.pol === "flex" ? "optional" : "skipped") : "busy" };
}
function nwMatrix(ctx, it, list) {
  const cell = (d, part) => {
    const c = nwCell(ctx, it, d, part, list);
    if (c.why) return `<td><span title="${esc(c.why)}">${c.why === "busy" ? "–" : esc(c.why)}</span></td>`;
    const say = `${lfDayText(d)} ${nwClock(c.s)}${c.good ? ", in your preferred time" : ""}`;
    return `<td><button type="button" class="${c.good ? "good" : ""}" data-lf="nwCell" data-s="${c.s}" data-e="${c.e}" aria-pressed="${!!c.on}" aria-label="${esc(say)}" title="${esc(say)}">${nwClock(c.s)}</button></td>`;
  };
  const days = nwDays();
  return `<table class="nwMx"><thead><tr><th></th>${NW_PARTS.map((p) => `<th scope="col">${p[0]}</th>`).join("")}</tr></thead><tbody>${days.map((d) => `<tr><th scope="row">${lfDayText(d)}</th>${NW_PARTS.map((p) => cell(d, p)).join("")}</tr>`).join("")}</tbody></table>`;
}
LF_ACT.nwCell = (b) => {
  const s = +b.dataset.s,
    has = nw.pick.list.some((x) => x.s === s);
  nw.pick.list = has
    ? nw.pick.list.filter((x) => x.s !== s)
    : [...nw.pick.list, { s, e: +b.dataset.e, on: true }].sort((x, y) => x.s - y.s);
  lfDraw();
};
function nwItemCard(ctx, id) {
  const it = nwItemOf(ctx, id);
  if (!it)
    return nwCard("This goal no longer exists", "", `<div class="nwAs">${nwBtn("nwNone", "Continue", "", { q: id }, "pri")}</div>`);
  const list = nwGoalPick(ctx, it),
    n = list.length;
  const have = it.have ? `${lfNum(Math.min(it.have, it.target))} of ${it.target} done or planned, ` : "";
  const text = `${it.open ? `${have}${it.open} still to plan` : "This week has enough sessions"}, ${effTxt(it.minutes)} each. Underlined times are your usual times.`;
  const btns = [n ? nwBtn("nwTake", `Use ${n === 1 ? "this time" : `these ${n} times`}`, nwTimes(list), { q: id }, "pri") : ""];
  for (const x of nwLookalikes(ctx, it).slice(0, 2))
    btns.push(nwBtn("nwCount", `Count “${x.name}” as one`, `${nwSpanOf(x)}, already in your calendar`, { q: id, ev: x.id }));
  btns.push(nwBtn("nwNone", "None this week", "", { q: id }, n ? "" : "pri"));
  return nwCard(it.name, text, `${nwMatrix(ctx, it, list)}<div class="nwAs">${btns.join("")}</div>`);
}
/* the chosen times replace the drafts of the question */
LF_ACT.nwTake = (b) => {
  const id = b.dataset.q,
    ctx = nwCtx(),
    it = nwItemOf(ctx, id),
    chosen = nw.pick.list.filter((x) => x.on);
  const made = { family: { kind: "event" }, rest: { kind: "rest" } }[id] || {
    kind: "session",
    name: it.name,
    cat: it.cat || "Privat",
    goalId: it.goalId,
  };
  nwDo(() => {
    const old = it ? nwItemDrafts(it) : nwDrafts(id);
    nw.ops = nw.ops.filter((o) => !old.includes(o));
    for (const { s, e, name } of chosen) {
      const same = old.find((o) => o.s === s && o.e === e);
      nw.ops.push(same || nwNewOp({ ...made, ...(name && { name }), q: id, s, e, src: "user", ...(it && { locked: true }) }));
    }
    if (it && chosen.length > it.open) nw.answers.want = { ...nw.answers.want, [it.id]: Math.ceil(it.have) + chosen.length };
    nwNotPlaced(id);
    const back = it && it.auto !== "ask";
    nwAnswer(id, id === "rest" ? nwList(chosen.map((x) => x.label)) : nwTimes(chosen));
    if (back && nw.way === "guided" && !nwAnswered("goals")) nw.step = "goals";
  });
};
const NW_NONE = { family: "nothing to add", rest: "nothing", prep: "nothing to prepare" };
LF_ACT.nwNone = (b) =>
  nwDo(() => {
    const id = b.dataset.q,
      ids = id === "goals" ? nwTableGoals(nwCtx()).map((g) => g.id) : id.startsWith("goal:") ? [id.slice(5)] : [];
    nwDrop(id);
    if (id === "prep") nw.answers.prep = [];
    nw.ops = nw.ops.filter((o) => !nwGoalOp(o) || !ids.includes(o.goalId));
    if (ids.length) nw.answers.want = { ...nw.answers.want, ...Object.fromEntries(ids.map((g) => [g, 0])) };
    nwNotPlaced(id);
    nwAnswer(id, NW_NONE[id] || "skipped this week");
  });
/* an event that was there already becomes a session of the routine; the event itself is not touched */
LF_ACT.nwCount = async (b) => {
  const x = nwBusy().find((e) => e.id === b.dataset.ev),
    g = b.dataset.q.slice(5);
  if (!x) return;
  const r = await lfSessionSet(x.id, { g, s: x.s, e: x.e, cal: calIds?.[x.cat] || "", cat: x.cat });
  lfDid(r, `“${x.name}” counts for ${lfGoal(g)?.name || "the routine"}`);
};

/* ---------- the panel ---------- */
const NW_CARDS = {
  ...{ cal: nwCalCard, week: nwWeekCard, trip: (ctx, id) => nwTripCard(ctx, id), family: nwFamilyCard, prep: nwPrepCard, rest: nwRestCard },
  ...{ tasks: nwTasksCard, level: nwLevelCard, meals: nwMealsCard, goals: nwGoalsCard, goal: nwItemCard },
  ...{
    start: (ctx) => nwStartHtml(ctx),
    auto: (ctx) => nwAutoHtml(ctx),
    self: (ctx) => nwSelfHtml(ctx),
    replan: (ctx) => nwReplanHtml(ctx),
  },
  ...{ review: (ctx) => nwReviewHtml(ctx), done: (ctx) => nwDoneHtml(ctx) },
};
function nwCardHtml(ctx, step) {
  /* answered questions whose reason went away in the meantime */
  const gone =
    (step === "tasks" && !nwTaskList().length) || (step === "meals" && !nwMeals()) || (step.startsWith("trip:") && !nwTripOf(step));
  if (gone) return nwCard("This is already settled", "", `<div class="nwAs">${nwBtn("nwOn", "Continue", "", {}, "pri")}</div>`);
  return NW_CARDS[step.split(":")[0]](ctx, step);
}
LF_ACT.nwOn = () => nwGoTo(nwNext());
/* the answered questions, one line each, folded into one */
function nwRows(ctx, step) {
  const rows = nwQuestions(ctx).filter((q) => nwAnswered(q.id) && q.id !== step);
  if (!rows.length) return "";
  const one = (q) => {
    const drafts = nwDrafts(q.id),
      live = ["meals", "prep"].includes(q.id) && drafts.length;
    return `<button type="button" class="nwR" data-lf="nwStep" data-q="${esc(q.id)}" title="Change this answer"><span>${esc(q.label)}</span><b>${esc(live ? nwTimes(drafts) : nwAnswered(q.id).t)}</b></button>`;
  };
  return `<details class="nwRs" data-keep="nwRs"><summary>${lfCount(rows.length, "answers")} so far</summary>${rows.map(one).join("")}</details>`;
}
/* what the shown question would add */
function nwPreview(ctx, step) {
  const has = new Set(nw.ops.map((o) => o.s + "-" + o.e)),
    /* an answer that is opened again: what is in the draft already is not shown twice */
    fresh = (plan) => plan.ops.filter((o) => !has.has(o.s + "-" + o.e));
  if (step === "tasks") return fresh(nwTasksPlan(ctx));
  if (step === "meals" && nwMeals()) return fresh(nwMealPlan(ctx));
  if (step === "goals") return fresh(nwGoalsPlan(ctx));
  if (step === "prep" && nw.pick?.id === "prep") return fresh(nwPrepPlan(ctx));
  if (nw.pick?.id !== step) return [];
  return nw.pick.list
    .filter((x) => x.on && x.s && !has.has(x.s + "-" + x.e))
    .map((x) => ({ ...x, name: x.name || nwItemOf(ctx, step)?.name || "" }));
}
