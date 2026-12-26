/* ---- Life, next week: the opening page, "Plan for me", and the head with the three ways ----
   nwRedraft()   after an answer that changes what is possible: in "Plan for me" the plan is made again, elsewhere only
                 blocks that are not possible any more are taken out and placed anew. Locked blocks never move. */
const NW_WAYS3 = [
  ["auto", "Plan for me", "You get a finished plan and change what you don't like."],
  ["guided", "Plan with me", "Five to eight short questions, each with a suggestion."],
  ["self", "I'll plan myself", "Drag your tasks and goals into the week."],
];

/* ---------- the head ---------- */
/* one name for the week everywhere: "Mixed week · Away Wed–Sat" */
function nwLabel() {
  const days = nwDays(),
    type = NW_TYPES[nwType()][0],
    short = (d) => lfDayText(d).slice(0, 3);
  const parts = [
    ["away", "Away"],
    ["home", "Part-time"],
    ["free", "Free"],
  ].flatMap(([is, word]) => {
    const on = days.filter((d) => nw.trips.some((t) => t.is === is && lrOnDay(t, d)));
    if (!on.length) return [];
    const run = lfDiff(on[0], on.at(-1)) === on.length - 1 && on.length > 1;
    return [{ word, n: on.length, text: `${word} ${run ? `${short(on[0])}–${short(on.at(-1))}` : on.map(short).join(", ")}` }];
  });
  if (!parts.length) return type;
  const whole = parts.find((p) => p.n === 7);
  if (whole) return `${whole.word === "Away" ? "Away all week" : whole.word + " all week"}`;
  return `${nwType() === "normal" ? "" : type + " · "}${parts.map((p) => p.text).join(", ")}`;
}
function nwHeadRow() {
  nwGet();
  nw.trips = nwTripList(nwBusyAll(), nwCal().ok);
  const pill = `<button type="button" class="tb nwPill" data-lf="nwKind" title="Change the kind of week">${esc(nwLabel())} ▾</button>`,
    prefs = `<button type="button" class="tb" data-lf="nwPrefs">Preferences</button>`;
  const chip = ([v, label]) =>
    `<button type="button" class="chip" data-lf="nwWay" data-way="${v}" aria-pressed="${nw.way === v && !["start", "replan"].includes(nw.step)}">${label}</button>`;
  return { pill: isPhone() ? pill : pill + prefs, tabs: nw.step === "start" ? "" : `<div class="dkgrp lfVs">${NW_WAYS3.map(chip).join("")}</div>` };
}
LF_ACT.nwKind = (b) => {
  const ctx = nwCtx(),
    trips = ctx.trips
      .map((t) =>
        nwBtn("nwKindTrip", t.name, `${nwTripSpan(t)} · ${t.is ? NW_IS[t.is][0].toLowerCase() : "not answered yet"}`, {
          q: nwTripId(t) + ":what",
        }),
      )
      .join("");
  lfPop(
    b,
    `<div class="nwPo"><h4>What kind of week is ${esc(nwSpanText(nw.week))}?</h4><div class="nwAs">${nwTypesHtml(ctx)}</div>${trips ? `<h4>Special days</h4><div class="nwAs">${trips}</div>` : ""}<div class="lfPopA"><button type="button" class="tb" data-lf="nwKindModes">Plan longer exam or holiday periods …</button></div></div>`,
    "Kind of week",
  );
};
LF_ACT.nwKindTrip = (b) => {
  const { q } = b.dataset;
  lfPopClose();
  if (!nw.way) nw.way = "guided";
  nwGoTo(q);
};
LF_ACT.nwKindModes = (b) => {
  lfPopClose();
  return LF_ACT.mode(b);
};
/* another way to look at the same draft */
function nwSetWay(way) {
  if (nw.run) return;
  if (way === "self") nwLookNow = "hours";
  Object.assign(nw, { way, resume: "", pick: null, sel: "", jump: true, msg: "" });
  const ctx = nwCtx();
  nw.step = nwNext(ctx);
  nwTouch();
  lfDraw();
}
LF_ACT.nwWay = (b) => nwSetWay(b.dataset.way);

/* ---------- the opening page ---------- */
function nwResumeHtml() {
  const n = nw.ops.filter((o) => nwOpen(o) && o.kind !== "rest").length,
    q = Object.keys(nw.answers.q).length;
  if (!n && !q && !nw.resume) return "";
  const what = n ? `with ${lfCount(n, "new blocks")}` : "with your answers",
    to = nw.resume || nwNext();
  return `<div class="nwRe"><span>You already started planning this week, ${what}.</span><button type="button" class="tb pri" data-lf="nwStep" data-q="${esc(to)}">${to === "review" ? "Check it" : "Continue"}</button></div>`;
}
function nwStartHtml(ctx) {
  const used = nw.way || "guided";
  const card = ([v, label, does]) => {
    const tag = v === used ? `<em>${nw.way ? "used last" : "recommended"}</em>` : "";
    return `<button type="button" class="nwWy${v === used ? " pri" : ""}" data-lf="nwWay" data-way="${v}"><b>${label}${tag}</b><small>${does}</small></button>`;
  };
  const written = nw.ops.some((o) => o.status === "saved"),
    now = nw.week === nwThisWeek() || written;
  const change = now
    ? `<p class="nwMore">Something came up? <button type="button" class="nwLk" data-lf="nwReplan">Find new times for planned blocks</button></p>`
    : "";
  return `${nwResumeHtml()}${nwCard("How do you want to plan this week?", "You can switch at any time.", `<div class="nwWs">${NW_WAYS3.map(card).join("")}</div>${change}`)}${nwFactsHtml(nwFacts(ctx))}`;
}

/* ---------- "Plan for me" ---------- */
function nwDraftNow(ctx) {
  const { ops, un } = nwDraftAll(ctx);
  nw.ops = ops;
  nw.answers.un = un;
  nw.answers.drafted = true;
}
/* called inside nwDo */
function nwRedraft() {
  if (nw.way === "auto" && nw.answers.drafted) return void (nw.answers.drafted = false);
  nwRepair();
}
/* only what is not possible any more is placed again */
const nwEarly = (o) => !nwFixedOp(o) && o.src !== "user" && o.kind !== "rest" && nwMinOn(lfYmd(o.s), o.s) < nwPref().first * 60;
/* proposals that were made while the day began earlier; once for each beginning */
function nwNotEarly(ctx) {
  const { first } = nwPref();
  if (nw.first === first || nw.run || !ctx.cal.ok) return ctx;
  nw.first = first;
  if (!nw.ops.some(nwEarly)) return ctx;
  nwRepair();
  nw.ops = nwSorted(nw.ops);
  nwTouch();
  return nwCtx();
}
function nwRepair() {
  const ctx = nwCtx(),
    bad = nw.ops.filter((o) => !nwFixedOp(o) && (nwEarly(o) || nwHits(ctx, o).some((c) => c.type !== "past")));
  if (!bad.length) return;
  nw.ops = nw.ops.filter((o) => !bad.includes(o));
  const goals = ctx.goals.filter((g) => bad.some((o) => o.goalId === g.id && !o.step)),
    tasks = nwTaskList().filter((t) => bad.some((o) => o.taskId === t.id || (o.step && o.step === t.step)));
  const items = [
    ...tasks.flatMap((t) => nwTaskItems(t, nw.ops)),
    ...nwMealItems(ctx, nw.ops).filter((x) => bad.some((o) => o.kind === x.op.kind)),
    ...nwGoalItems(ctx, nw.ops, goals),
  ];
  const { ops, un } = nwPlace(ctx, nw.ops, items);
  nw.ops = [...nw.ops, ...ops];
  if (un.length) nwNotPlaced("again", un);
}
/* the plan is made as soon as the calendar is there; without it only on request */
function nwAutoRun(force) {
  const ctx = nwCtx();
  if (nw.step !== "auto" || nw.answers.drafted || nw.run || (!ctx.cal.ok && !force)) return;
  nwDo(() => nwDraftNow(ctx));
}
LF_ACT.nwAnyway = () => nwAutoRun(true);
LF_ACT.nwRegen = () => {
  const old = nw.ops;
  nwDo(() => nwDraftNow(nwCtx()));
  nw.msg = lrSame(old, nw.ops) ? "This is already the best plan for these answers." : "Planned again. Blocks you moved yourself stayed.";
  lfDraw();
};
/* what the plan could not decide or place: [text, buttons] */
function nwNeeds(ctx) {
  const out = [];
  const btn = (lf, text, data) => `<button type="button" class="tb" data-lf="${lf}"${lfData(data)}>${text}</button>`;
  for (const t of nw.trips.filter((x) => !x.is || x.is === "later" || (["away", "home"].includes(x.is) && !x.set)))
    out.push([
      `${t.name}|not answered yet, so nothing is planned there`,
      btn("nwStep", "Answer", { q: nwTripId(t) + (t.set === false && t.is !== "later" ? ":acts" : ":what") }),
    ]);
  for (const u of Object.values(nw.answers.un).flat()) {
    const [kind, id] = [u.key?.split(":")[0], u.key?.slice(u.key.indexOf(":") + 1)];
    const more = kind === "task" ? btn("nwLater", "Do it next week", { id }) : kind === "goal" ? btn("nwLess", "Do fewer", { g: id, n: u.n }) : "";
    out.push([
      `${u.name}${u.n > 1 ? ` ×${u.n}` : ""}|doesn't fit: ${u.why}`,
      more + (kind ? btn("nwPlaceIt", "Choose a time", { key: u.key }) : ""),
    ]);
  }
  for (const o of nw.ops.filter((x) => nwOpen(x) && nwHits(ctx, x).length))
    out.push([`${o.name} ${nwWhen(o)}|${nwHits(ctx, o).map(nwHitText).join(", ")}`, btn("nwElse", "Find another time", { op: o.id })]);
  for (const g of ctx.goals.filter((x) => x.auto === "ask" && x.open > 0 && !nwAnswered("goal:" + x.id)))
    out.push([`${g.name}|you choose when`, btn("nwStep", "Answer", { q: "goal:" + g.id })]);
  const guess = nwTaskList().filter(
    (t) =>
      t.pick === "plan" && t.how === "assumed" && nw.ops.some((o) => nwOpen(o) && (o.taskId === t.id || (o.step && o.step === t.step))),
  );
  if (guess.length)
    out.push([
      `${guess.length === 1 ? `“${guess[0].name}” has` : `${guess.length} tasks have`} no duration|planned with 1 h`,
      btn("nwStep", "Set duration", { q: "tasks" }),
    ]);
  return out;
}
const NW_NEEDS = 5;
function nwNeedsHtml(list) {
  if (!list.length) return "";
  const part = (x, i) => (i ? `<small>${esc(x)}</small>` : `<b>${esc(x)}</b>`),
    row = ([text, more]) => `<li><span>${text.split("|").map(part).join("")}</span>${more}</li>`,
    ul = (l) => `<ul class="nwNe">${l.map(row).join("")}</ul>`;
  /* a long list hides the plan below it */
  const cut = list.length > NW_NEEDS + 1 ? NW_NEEDS : list.length,
    rest = list.slice(cut);
  return `<h4>Please decide (${list.length})</h4>${ul(list.slice(0, cut))}${rest.length ? `<details class="nwDt" data-keep="nwNeeds"><summary>${rest.length} more</summary>${ul(rest)}</details>` : ""}`;
}
LF_ACT.nwLater = (b) =>
  nwDo(() => {
    const { id } = b.dataset;
    nw.answers.tasks = { ...nw.answers.tasks, [id]: "next" };
    nw.ops = nw.ops.filter((o) => (o.taskId !== id && o.step !== id.replace(/^step:/, "")) || nwFixedOp(o));
    nwForget("task:" + id);
  });
LF_ACT.nwLess = (b) =>
  nwDo(() => {
    const g = nwCtx().goals.find((x) => x.id === b.dataset.g);
    nw.answers.want = { ...nw.answers.want, [g.id]: Math.max(0, g.target - +b.dataset.n) };
    nwForget("goal:" + g.id);
  });
/* a reason that does not count any more */
function nwForget(key) {
  nw.answers.un = Object.fromEntries(
    Object.entries(nw.answers.un)
      .map(([k, l]) => [k, l.filter((u) => u.key !== key)])
      .filter(([, l]) => l.length),
  );
}
LF_ACT.nwPlaceIt = (b) => {
  const { key } = b.dataset;
  nwSetWay("self");
  nw.sel = key;
  lfDraw();
};
function nwSummary(ctx) {
  const ops = nw.ops.filter((o) => nwOpen(o) && o.kind !== "rest"),
    tasks = ops.filter((o) => o.taskId || o.step),
    goals = ops.filter((o) => o.goalId && !o.step),
    rest = nw.ops.filter((o) => o.kind === "rest"),
    flex = nwFlexible(ctx);
  const plain = (o) => o.name.replace(/ \(\d+\/\d+\)$/, "");
  const names = (l) =>
    [...new Set(l.map(plain))].map((n) => {
      const k = l.filter((o) => plain(o) === n).length;
      return n + (k > 1 ? " ×" + k : "");
    });
  return [
    ["Tasks", tasks.length ? `${names(tasks).join(", ")} · ${hTxt(nwMinutes(tasks)).replace(" ", "\u00a0")}` : "none"],
    ["Goals", goals.length ? `${names(goals).join(", ")} · ${hTxt(nwMinutes(goals)).replace(" ", "\u00a0")}` : "none"],
    ...(ops.some((o) => ["cook", "shop", "event"].includes(o.kind))
      ? [["Also", names(ops.filter((o) => ["cook", "shop", "event"].includes(o.kind))).join(", ")]]
      : []),
    ...(rest.length ? [["Kept free", rest.map((o) => `${lfDayText(lfYmd(o.s))} ${nwClock(o.s)}–${nwClock(o.e)}`).join(", ")]] : []),
    ...(flex.length ? [["Optional", flex.map((x) => x.name + (x.n > 1 ? " ×" + x.n : "")).join(", ")]] : []),
  ];
}
function nwAltsHtml() {
  if (!nw.alts) return "";
  if (nw.alts.length < 2) return `<p class="nwMore">There is no other useful plan for this week.</p>`;
  const now = nw.alts.find((a) => lrSame(a.ops, nw.ops))?.id;
  const one = (a) => {
    const n = lfSum(
      Object.values(a.un)
        .flat()
        .map((u) => u.n),
    );
    const facts = [
      `${hTxt(a.m.work)} work`,
      `${hTxt(a.m.goals)} goals and meals`,
      `${lfCount(a.m.evenings, "evenings")} free`,
      n ? `${n} don't fit` : "",
    ].filter(Boolean);
    return `<button type="button" class="nwWy${a.id === now ? " pri" : ""}" data-lf="nwAlt" data-id="${a.id}"${a.id === now ? ' aria-current="true"' : ""}><b>${a.label}${a.id === now ? "<em>this plan</em>" : ""}</b><small>${esc(a.does)}</small><small>${esc(facts.join(" · "))}</small></button>`;
  };
  return `<h4>Choose a plan</h4><div class="nwWs">${nw.alts.map(one).join("")}</div>`;
}
LF_ACT.nwCompare = () => {
  nw.alts = nw.alts ? null : nwAlts();
  lfDraw();
};
LF_ACT.nwAlt = (b) => {
  const { alts } = nw,
    a = alts.find((x) => x.id === b.dataset.id);
  nwDo(() => {
    Object.assign(nw.answers, a.answers, { un: a.un, drafted: true });
    nw.ops = a.ops;
  });
  nw.alts = alts;
  lfDraw();
};
function nwAutoHtml(ctx) {
  if (!nw.answers.drafted) {
    if (ctx.cal.ok) {
      queueMicrotask(() => nwAutoRun());
      return nwCard("Planning your week …", "", "");
    }
    const why = ctx.cal.off ? "I can't read your calendar, so I don't know when you are busy." : ctx.cal.text;
    return nwCard(
      "Waiting for your calendar",
      why,
      `<div class="nwAs">${nwBtn("nwAnyway", "Plan without my calendar", "times may already be taken", {}, "pri")}</div>`,
    );
  }
  const needs = nwNeeds(ctx),
    n = nw.ops.filter((o) => nwOpen(o) && o.kind !== "rest").length;
  const msg = nw.msg ? `<p class="nwOk" role="status">${esc(nw.msg)}</p>` : "";
  const acts = `<div class="nwAc"><button type="button" class="tb" data-lf="nwRegen">Plan again</button><button type="button" class="tb" data-lf="nwCompare" aria-expanded="${!!nw.alts}">See other plans</button><button type="button" class="tb" data-lf="nwAdjust">Change answers</button></div>`;
  const limit = nwLimit(ctx),
    more = ctx.cap.planned > limit + 15;
  const text = n
    ? `${nwLevelText()}, up to ${hTxt(limit)}${more ? `; deadlines and minimum goals need ${hTxt(ctx.cap.planned)}` : ""}. Drag a block to another time, or type a change below.`
    : "Your calendar already holds everything for this week.";
  return nwCard(
    n ? "Here is your week" : "Nothing new to plan",
    text,
    `${msg}${acts}${nwAltsHtml()}${nwNeedsHtml(needs)}${nwFactsHtml(nwSummary(ctx))}`,
  );
}
LF_ACT.nwAdjust = (b) => {
  const item = (q, label, small) => nwBtn("nwAdj", label, small, { q });
  const ctx = nwCtx();
  lfPop(
    b,
    `<div class="nwPo"><h4>What do you want to change?</h4><div class="nwAs">${item("tasks", "Tasks", "which ones, how long")}${item("level", "How busy", nwLevelText())}${item("goals", "Goals", "how often, when")}${nwOccasions(ctx).length ? item("prep", "Things to prepare", "packing, gifts") : ""}${item("rest", "Time to keep free", "")}${nwBtn("nwWay", "Choose the times myself", "drag and click", { way: "self" })}</div></div>`,
    "Adjust the plan",
  );
};
LF_ACT.nwAdj = (b) => {
  const { q } = b.dataset;
  lfPopClose();
  nwGoTo(q);
};
