/* ---- Life, next week: lasting preferences and habits ----
   Kept in _lw_prefs (nwPref, nwPrefSave). They count for every week; an answer in a week's draft beats them for that week.
   A habit is offered after it was seen often enough, with the number of times, and only used once it was confirmed. */
const NW_AUTOS = [
  ["auto", "Planned for me"],
  ["ask", "Ask me"],
  ["manual", "I choose the time"],
  ["flex", "Optional"],
  ["ignore", "Not planned"],
];
const NW_DOW = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
const nwHabitKey = (h) => [h.goal, h.dow, h.part].join("|");
const nwHabitText = (h) => `${NW_DOW[h.dow]}, ${LR_PART_NAMES[h.part]}`;
/* the most frequent time that was neither confirmed nor refused */
function nwHabit(ctx) {
  const pref = nwPref(),
    known = (h) => pref.no.includes(nwHabitKey(h)) || (pref.times[h.goal] || []).some((t) => t.dow === h.dow && t.part === h.part);
  const seen = lfSessions().filter((x) => x.state !== "missed" && x.s < ctx.now);
  return lrLearn(seen, { min: pref.learn, now: ctx.now }).find((h) => {
    const g = ctx.goals.find((x) => x.id === h.goal);
    if (!g || known(h)) return false;
    const d = nwDays().find((x) => lfParse(x).getDay() === h.dow),
      [from, to] = LW_PART_HOURS[h.part];
    /* no news when the goal's own times say the same */
    return !lwInPrefs(nwPrefs(lfAsOf(lfGoal(h.goal), nw.week)), lwAt(d, lfMinOfDay(from)), lwAt(d, lfMinOfDay(to)), d);
  });
}
function nwLearnHtml(ctx) {
  const h = nwHabit(ctx);
  if (!h) return "";
  const data = lfData({ g: h.goal, dow: h.dow, part: h.part });
  return `<div class="nwRe"><span>“${esc(lfGoal(h.goal).name)}” was on ${esc(nwHabitText(h).replace(",", " in the"))} ${h.n} times lately. Make it your usual time?</span><button type="button" class="tb" data-once data-lf="nwHabit"${data} data-v="yes">Yes</button><button type="button" class="tb" data-once data-lf="nwHabit"${data} data-v="no">No</button></div>`;
}
LF_ACT.nwHabit = async (b) => {
  const h = { goal: b.dataset.g, dow: +b.dataset.dow, part: b.dataset.part },
    { times, no } = nwPref();
  await nwPrefSave(
    b.dataset.v === "yes"
      ? { times: { ...times, [h.goal]: [...(times[h.goal] || []), { dow: h.dow, part: h.part }] } }
      : { no: [...no, nwHabitKey(h)] },
  );
};

/* ---------- the dialog ---------- */
function nwPrefsBody() {
  const p = nwPref(),
    goals = nwGoals();
  const acts = [
    ...["Uni", "Tutoring", "Privat"].map((c) => ["cat:" + c, `${NW_CAT_NAMES[c]} tasks`]),
    ...goals.map((g) => [g.act, g.name]),
    ...(typeof lfWeekMeals === "function"
      ? [
          ["cook", "Cooking"],
          ["shop", "Groceries"],
        ]
      : []),
  ];
  const act = ([id, name]) =>
    `<li><b>${esc(name)}</b><select data-lfc="nwPrefAct" data-act="${esc(id)}" aria-label="${esc(name)}">${lfOptions(NW_AUTOS, p.auto[id] || "auto")}</select></li>`;
  const sel = (k, label, small, opts) =>
    `<div class="nwOpt"><span>${label}<small>${small}</small></span><select data-lfc="nwPrefSet" data-k="${k}" aria-label="${label}">${lfOptions(
      opts.map(([v, l]) => [String(v), l]),
      String(p[k]),
    )}</select></div>`;
  const habits = Object.entries(p.times).flatMap(([g, list]) => list.map((t) => ({ goal: g, ...t })));
  const x = (lfName, data, label) => `<button type="button" class="tb" data-once data-lf="${lfName}"${lfData(data)}>${label}</button>`;
  const learned = habits.length
    ? `<ul class="nwPl">${habits.map((h) => `<li><b>${esc(lfGoal(h.goal)?.name || "A goal that is gone")}</b><small>${esc(nwHabitText(h))}</small>${x("nwHabitDrop", { k: nwHabitKey(h) }, "Forget")}</li>`).join("")}</ul>`
    : `<p class="lfAskT">None yet. After ${p.learn} sessions at the same time you are asked whether to keep it as your usual time.</p>`;
  const own = p.profiles.length
    ? `<h4>Your saved answers for trips</h4><ul class="nwPl">${p.profiles.map((q) => `<li><b>${esc(q.name)}</b><small>${esc(NW_IS[q.is][0])}</small>${x("nwProfileDrop", { id: q.id }, "Delete")}</li>`).join("")}</ul>`
    : "";
  return `<h4>How each activity is planned</h4><ul class="nwPl">${acts.map(act).join("")}</ul><h4>The week</h4>${sel("first", "Start of the day", "nothing is planned before", [5, 6, 7, 8, 9, 10, 11].map((h) => [h, `${h}:00`]))}${sel("level", "How busy", "how much of your free time may be planned", [["relaxed", "Relaxed, up to 40 %"], ["balanced", "Balanced, up to 65 %"], ["productive", "Busy, up to 80 %"], ...(LR_LEVELS[p.level] ? [] : [[p.level, `Up to ${p.level} %`]])])}${sel(
    "spread",
    "When to do tasks",
    "before their deadline",
    NW_SPREADS.map((x) => [x[0], x[1]]),
  )}${sel(
    "block",
    "Longest work block",
    "longer tasks are split into parts",
    [60, 90, 120, 180, 240].map((m) => [m, effTxt(m)]),
  )}${sel(
    "learn",
    "Suggest a usual time after",
    "sessions at the same time",
    [3, 4, 6, 8].map((n) => [n, n + " times"]),
  )}<h4>Your usual times</h4>${learned}${own}`;
}
LF_ACT.nwPrefs = () =>
  lfDlg("nwPrefDlg", {
    title: "Planning preferences",
    sub: "These count for every week. Answers you give while planning count for that week only.",
    body: nwPrefsBody(),
    foot: `<button type="button" class="tb dng" data-lf="nwPrefReset">Reset all preferences</button><span class="lfSp"></span><button type="button" class="tb pri" data-lf="close">Done</button>`,
  });
const nwPrefsAgain = () => {
  if (!$("nwPrefDlg")?.open) return;
  const at = $("nwPrefDlg").querySelector(".lfDb"),
    top = at.scrollTop,
    key = document.activeElement?.getAttribute("aria-label");
  at.innerHTML = nwPrefsBody();
  at.scrollTop = top;
  if (key) at.querySelector(`[aria-label="${CSS.escape(key)}"]`)?.focus();
};
LF_ACT.nwPrefAct = async (f) => {
  const { [f.dataset.act]: _, ...auto } = nwPref().auto;
  await nwPrefSave({ auto: f.value === "auto" ? auto : { ...auto, [f.dataset.act]: f.value } });
};
LF_ACT.nwPrefSet = async (f) => {
  await nwPrefSave({ [f.dataset.k]: /^\d+$/.test(f.value) ? +f.value : f.value });
};
LF_ACT.nwHabitDrop = async (b) => {
  const times = Object.fromEntries(
    Object.entries(nwPref().times)
      .map(([g, list]) => [g, list.filter((t) => nwHabitKey({ goal: g, ...t }) !== b.dataset.k)])
      .filter(([, l]) => l.length),
  );
  await nwPrefSave({ times });
  nwPrefsAgain();
};
LF_ACT.nwProfileDrop = async (b) => {
  await nwPrefSave({ profiles: nwPref().profiles.filter((p) => p.id !== b.dataset.id) });
  nwPrefsAgain();
};
LF_ACT.nwPrefReset = async () => {
  if (
    !(await lfAsk({
      title: "Reset all planning preferences?",
      text: "All choices on this page, your usual times and saved answers for trips are removed. Your plan and goals stay.",
      yes: "Reset",
      danger: true,
    }))
  )
    return;
  await lfSaveDoc(NW_PREFS_ID, null);
  nwPrefsAgain();
  lfDraw();
};
