/* ---- Life: the year on one page ("2027 so far", later "Your 2027"), made to be printed on A4 ----
   Uses only what is stored, and lists what is missing. Money goals show a share; amounts only after "Show amounts". */
let lfYpAmounts = false;
const LF_YP_LINES = [
  ["Uni", "var(--uni)"],
  ["Tutoring", "var(--tut)"],
  ["Private", "var(--pri)"],
  ["Goals", "var(--mute)"],
];

/* ---------- figures ---------- */
const lfYpMoney = (goal) => goal.area === "finance" || goal.unit === "€";
/* minutes per month and line: logged time by calendar, and the usual length of the sessions of routines */
function lfYpMonths(year, goals) {
  const months = MON.map((name) => ({ name, Uni: 0, Tutoring: 0, Private: 0, Goals: 0 }));
  const put = (d, line, min) => {
    if (d.startsWith(year + "-")) months[+d.slice(5, 7) - 1][line] += min;
  };
  for (const e of tlMap.values()) {
    const cat = items.get(e.taskId)?.cat || e.cat;
    put(lfYmd(e.startMs), cat === "Uni" || cat === "Tutoring" ? cat : "Private", tlMinutes(e));
  }
  for (const g of goals.filter((x) => lfRhythm(x) && x.source?.type !== "time"))
    for (const e of lfOwn(lfFill(g, lfToday()), lfEntries(g)))
      put(e.d, "Goals", g.unit === "h" ? e.v * 60 : e.v * lfN(lfAsOf(g, e.d).minutes));
  return months.map((m) => ({ ...m, sum: m.Uni + m.Tutoring + m.Private + m.Goals }));
}
/* the days on which a goal passed a mark */
function lfYpMarks(goal) {
  const out = [],
    full = lfFill(goal, lfToday()),
    start = goal.kind === "total" ? lfN(goal.start) : 0,
    span = lfN(goal.target) - start;
  /* marks of a money routine would be amounts, and those stay hidden */
  if (goal.kind !== "total" && (!lfRhythm(goal) || lfYpMoney(goal))) return out;
  if (goal.kind === "total" && !(span > 0)) return out;
  const marks = goal.kind === "total" ? [25, 50, 75, 100] : [25, 50, 100, 150, 200];
  let v = 0,
    i = 0;
  for (const e of lfOwn(full, lfEntries(goal))) {
    v += lfN(e.v);
    const at = goal.kind === "total" ? (v / span) * 100 : v;
    while (i < marks.length && at >= marks[i] - 1e-9) {
      const text =
        goal.kind === "total" ? (marks[i] === 100 ? "target reached" : marks[i] + "% reached") : lfQty(goal, marks[i]);
      out.push({ d: e.d, name: goal.name, text });
      i++;
    }
  }
  return out;
}
function lfYpMilestones(year, goals) {
  const steps = goals.flatMap((g) =>
    (g.steps || [])
      .filter((s) => s.done && s.doneAt)
      .map((s) => ({ d: lfYmd(s.doneAt), name: g.name, text: s.t || "Step" })),
  );
  return [...steps, ...goals.flatMap(lfYpMarks)]
    .filter((m) => m.d.startsWith(year + "-"))
    .sort((a, b) => b.d.localeCompare(a.d));
}
/* what the page cannot know, in plain sentences */
function lfYpMissing(year, goals, months) {
  const today = lfToday(),
    out = [];
  const silent = goals.filter((g) => ["nodata"].includes(lfStatsOf(g.id).state)).map((g) => g.name);
  if (silent.length) out.push(`No entries for ${silent.join(", ")}, so nothing is counted there.`);
  const past = months.filter((m, i) => `${year}-${lfPad(i + 1)}` < today.slice(0, 7)),
    empty = past.filter((m) => !(m.Uni + m.Tutoring + m.Private)).map((m) => m.name);
  if (empty.length) out.push(`No logged time in ${empty.join(", ")}.`);
  if (months.some((m) => m.Goals)) out.push("Hours of goals are sessions times their planned length.");
  return out;
}
function lfYpData(year) {
  const goals = lfGoals({ archived: true, year }),
    stats = new Map(goals.map((g) => [g.id, lfStatsOf(g.id)])),
    months = lfYpMonths(year, goals);
  const w = lfWrapped({ now: Date.now(), plan: { year }, goals: goals.map((g) => ({ ...g, ...lfRvFirst(g) })), stats });
  const byGoal = new Map(goals.map((g) => [g.id, lfOwn(lfFill(g, lfToday()), lfEntries(g))]));
  const steady = w.goals
    .filter((g) => g.kind === "rhythm" && g.hitWeeks.of >= 4 && g.hitWeeks.hit)
    .sort(
      (a, b) => b.hitWeeks.hit / b.hitWeeks.of - a.hitWeeks.hit / a.hitWeeks.of || b.hitWeeks.of - a.hitWeeks.of,
    )[0];
  const top = months.reduce((a, m, i) => (m.sum > (months[a]?.sum || 0) ? i : a), -1);
  return {
    ...{ year, goals, stats, months, w, steady },
    busiest: top < 0 ? null : { name: MONL[top], min: months[top].sum },
    days: lfHeat(byGoal, goals, year).size,
    worked: lfSum(months.map((m) => m.Uni + m.Tutoring + m.Private)),
    books: goals.filter((g) => g.kind === "total" && /book|buch|bücher/i.test(g.unit || "")),
    marks: lfYpMilestones(year, goals),
    missing: lfYpMissing(year, goals, months),
  };
}
/* the core compares the standard amount; a changed level changes the amount too */
function lfRvFirst(goal) {
  const o = lfRvOriginal(goal);
  return goal.kind === "rhythm" ? { std: o.b, hist: [{ at: goal.from, std: o.a }] } : {};
}

/* ---------- parts ---------- */
function lfYpKpis(x) {
  const books = lfSum(x.books.map((g) => x.stats.get(g.id).value)),
    of = lfSum(x.books.map((g) => x.stats.get(g.id).target)),
    count = lfSum(x.w.goals.filter((g) => g.kind === "rhythm" && g.unit === "sessions").map((g) => g.value)),
    weeks = lfSum(x.w.goals.filter((g) => g.kind === "rhythm").map((g) => g.hitWeeks.of)),
    begun = x.months.filter((m) => m.sum).length;
  const list = [
    lfKpi(
      "Hours worked",
      x.worked ? lfNum(Math.round(x.worked / 60)) : "–",
      x.worked ? `about ${lfNum(Math.round(x.worked / 60 / Math.max(1, begun)))} a month` : "no work or study logged",
    ),
    lfKpi("Sessions", count ? lfNum(count) : "–", "of your routines"),
    x.books.length ? lfKpi("Books", lfNum(books), "of " + lfNum(of)) : "",
    lfKpi("Milestones", String(x.marks.length), x.w.steps ? lfCount(x.w.steps, "project steps") : "marks passed"),
    lfKpi("Weeks on target", weeks ? `${x.w.weeksHit} of ${weeks}` : "–", "all routines together"),
    lfKpi("Active days", String(x.days), "with at least one entry"),
  ].filter(Boolean);
  return `<div class="kpis lfKp ypK" style="--n:${list.length}">${list.join("")}</div>`;
}
/* hours per month, stacked by what they went to */
function lfYpChart(x) {
  const used = LF_YP_LINES.filter(([k]) => x.months.some((m) => m[k])),
    max = Math.max(60, ...x.months.map((m) => m.sum)),
    now = lfToday().slice(0, 7);
  if (!used.length)
    return `<p class="lfQuiet">Hours appear here as soon as time is logged or a routine has an entry.</p>`;
  const h = (min) => lfNum(Math.round(min / 60));
  const col = (m, i) => {
    const later = `${x.year}-${lfPad(i + 1)}` > now,
      tip = `${MONL[i]}: ${
        later
          ? "still to come"
          : m.sum
            ? used
                .filter(([k]) => m[k])
                .map(([k]) => `${k} ${h(m[k])} h`)
                .join(", ")
            : "nothing logged"
      }`;
    const parts = used
      .filter(([k]) => m[k])
      .map(([k, c]) => `<i style="height:${lfPct(m[k] / max)}%;background:${c}"></i>`);
    return `<div class="${later ? "ypLater" : ""}" data-tip="${esc(tip)}"><span>${m.sum ? `<em>${h(m.sum)}</em>` : ""}${parts.reverse().join("")}</span><small>${m.name}</small></div>`;
  };
  const key = used.map(([k, c]) => `<span><i style="background:${c}"></i>${k}</span>`).join("");
  return `<div class="ypC" role="img" aria-label="Hours by month">${x.months.map(col).join("")}</div><div class="ypKey">${key}</div>`;
}
function lfYpTiles(x) {
  const tile = (name, main, sub) => `<div><span>${name}</span><b>${esc(main)}</b><small>${esc(sub)}</small></div>`;
  const s = x.steady,
    n = x.w.changed;
  return `<div class="ypTi">${tile("Most consistent", s ? s.name : "–", s ? `${s.hitWeeks.hit} of ${s.hitWeeks.of} weeks on target` : "after four weeks of a routine")}${tile("Busiest month", x.busiest?.name || "–", x.busiest ? lfNum(Math.round(x.busiest.min / 60)) + " hours" : "no hours yet")}${tile("Adjusted on the way", n ? lfCount(n, "goals") : "None", n ? "after a look at what works" : "the resolutions still stand")}</div>`;
}
/* an amount of money, or a stand-in while amounts are hidden */
function lfYpAmount(goal, text) {
  return lfYpMoney(goal) && !lfYpAmounts ? "hidden" : text;
}
function lfYpOutcome(goal, s) {
  if (s.state === "nodata") return ["No entries", null];
  if (s.state === "waiting") return ["Starts " + lfDM(goal.from), null];
  if (goal.kind === "limit")
    return [
      s.kept.of
        ? `kept in ${s.kept.hit} of ${s.kept.of} ${goal.period === "week" ? "weeks" : "months"}`
        : "first period running",
      s.kept.of ? s.kept.hit / s.kept.of : null,
    ];
  if (lfRhythm(goal)) {
    const share = s.expected ? s.value / s.expected : null;
    if (lfYpMoney(goal) && !lfYpAmounts) return [share == null ? "hidden" : lfPct(share) + "% of the plan", share];
    return [`${lfNum(s.value)} of ${lfNum(s.expected)} planned`, share];
  }
  if (goal.kind === "steps") return [lfOutOf({ unit: "steps" }, s.value, s.target), s.pct / 100];
  return [lfYpMoney(goal) && !lfYpAmounts ? `${s.pct}% of the way` : lfOutOf(goal, s.value, s.target), s.pct / 100];
}
function lfYpTable(x) {
  const over = lfToday() > x.year + "-12-31";
  const row = (goal) => {
    const s = x.stats.get(goal.id),
      o = lfRvOriginal(goal),
      [text, share] = lfYpOutcome(goal, s);
    const state = goal.archived ? `<span class="lfSt sMute">Stopped</span>` : lfStateHtml(goal, s);
    const shown = lfYpMoney(goal) && !lfYpAmounts ? state.replace(/€[\d.,]+/g, "") : state;
    return `<tr><td><b>${esc(goal.name)}</b></td><td>${esc(lfYpAmount(goal, o.text(o.a)))}</td><td class="${o.a === o.b ? "ypSame" : ""}">${o.a === o.b ? "unchanged" : esc(lfYpAmount(goal, o.text(o.b)))}</td><td>${esc(text)}</td><td>${share == null ? "" : lfTrack({ share })}</td><td>${shown}</td></tr>`;
  };
  return `<table class="rvT ypT"><thead><tr><th>Resolution</th><th>At the start</th><th>${over ? "At the end" : "Now"}</th><th colspan="2">${over ? "Outcome" : "So far"}</th><th>${over ? "" : `<span title="Routines: the last four weeks">Lately</span>`}</th></tr></thead><tbody>${x.goals.map(row).join("")}</tbody></table>`;
}
function lfYpMarksHtml(x) {
  const list = x.marks.slice(0, 10);
  if (!list.length) return `<p class="lfQuiet">The first finished step or a quarter of a goal shows up here.</p>`;
  return `<ul class="rvL">${list.map((m) => `<li><time>${lfDM(m.d)}</time><span>${esc(m.text)} <small>${esc(m.name)}</small></span></li>`).join("")}</ul>`;
}

/* ---------- the page ---------- */
function lfRvYearPanel(year) {
  const goals = lfGoals({ archived: true, year }),
    begun = goals.filter((g) => lfStatsOf(g.id).state !== "waiting"),
    over = lfToday() > year + "-12-31";
  if (!begun.length)
    return `<section class="pn lfWel"><div><h3>${year} on one page</h3><p>${
      goals.length
        ? `Your goals start ${lfInDays(goals.map((g) => g.from || year + "-01-01").sort()[0])}. From then on`
        : "Once you have goals,"
    } this page collects your hours, sessions, books and milestones, and shows what became of each resolution.</p><div class="lfWelA"><button type="button" class="tb" data-lf="view" data-view="${goals.length ? "goals" : "dash"}">${goals.length ? "Look through goals" : "Start planning"}</button></div></div></section>`;
  const x = lfYpData(year),
    word = lfPlan(year)?.look?.word;
  const money = x.goals.some(lfYpMoney)
    ? `<button type="button" class="tb noprint" data-lf="ypMoney" aria-pressed="${lfYpAmounts}">${lfYpAmounts ? "Hide amounts" : "Show amounts"}</button>`
    : "";
  const more = x.marks.length > 10 ? `<small>latest 10 of ${x.marks.length}</small>` : "";
  return lfPanel("ypP", {
    title: over ? "Your " + year : year + " so far",
    sub: `1.1. to ${over ? "31.12." : lfDM(lfToday())}${word ? `, word of the year: ${word}` : ""}`,
    actions: money + `<button type="button" class="tb noprint" data-lf="ypPrint">Print</button>`,
    body: `${lfYpKpis(x)}<div class="ypTop"><section><h4>Where the time went <small>hours by month</small></h4>${lfYpChart(x)}</section>${lfYpTiles(x)}</div><section><h4>Resolutions and outcome</h4>${lfYpTable(x)}</section><div class="ypEnd"><section><h4>Milestones ${more}</h4>${lfYpMarksHtml(x)}</section><section><h4>Not in these figures</h4>${x.missing.length ? `<ul class="ypMi">${x.missing.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>` : `<p class="lfQuiet">Nothing is missing.</p>`}</section></div>`,
    cls: "lfGrow ypPg",
  });
}
LF_ACT.ypMoney = () => {
  lfYpAmounts = !lfYpAmounts;
  lfDraw();
};
LF_ACT.ypPrint = () => {
  document.body.classList.add("printYear");
  try {
    window.print();
  } catch (e) {
    console.error(e);
    toast("Printing is not available here");
  }
  setTimeout(() => document.body.classList.remove("printYear"), 500);
};
