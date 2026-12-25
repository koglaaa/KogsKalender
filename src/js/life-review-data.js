/* ---- Goal data (shown in Settings > Data): export as CSV or JSON, and deleting all of it ---- */

/* text cells are safe for a spreadsheet (tlCell); numbers get a decimal comma, like the other CSV files here */
const lfRvCell = (v) => (typeof v === "number" ? (Number.isFinite(v) ? String(v).replace(".", ",") : "") : tlCell(v));
const lfRvCsv = (rows) => "\uFEFF" + rows.map((r) => r.map(lfRvCell).join(";")).join("\r\n") + "\r\n";
const lfRvGoalsAll = () =>
  [...lf.goals.values()].sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
function lfRvGoalsCsv() {
  const head =
    "Goal;Area;Kind;Unit;From;To;Level;Minimum;Standard;Stretch;Target;Original amount;Current amount;Value;Expected by now;Percent;State;Priority;Archived";
  const row = (goal) => {
    const g = lfNowGoal(goal),
      s = lfStatsOf(goal.id),
      o = lfRvOriginal(goal),
      none = s.state === "nodata";
    return [
      ...[goal.name || "", LF_AREA_NAMES[g.area] || "Other", lfRhythm(g) ? "every week" : g.kind],
      ...[g.kind === "steps" ? "steps" : g.unit || (g.area === "finance" ? "€" : "sessions"), g.from || "", g.to || ""],
      ...[lfRhythm(g) ? LF_LEVEL_NAMES[g.level || "std"] : "", g.min ?? "", g.std ?? "", g.stretch ?? ""],
      ...[s.target, o.a, o.b, none ? "" : s.value, lfRound(s.expected), none ? "" : s.pct],
      ...[lfStateOf(goal, s)[1], g.prio || 2, goal.archived ? "yes" : "no"],
    ];
  };
  return lfRvCsv([head.split(";"), ...lfRvGoalsAll().map(row)]);
}
function lfRvEntriesCsv() {
  const src = {
    manual: "by hand",
    block: "planned session",
    import: "import",
    time: "logged time",
    task: "task",
    meals: "meal plan",
  };
  const rows = lfRvGoalsAll().flatMap((goal) =>
    lfEntries(goal).map((e) => [
      ...[e.d, goal.name || "", LF_AREA_NAMES[goal.area] || "Other", lfN(e.v)],
      ...[goal.unit || (goal.area === "finance" ? "€" : "sessions"), src[e.src] || "", e.s ? hmMs(e.s) : ""],
      ...[e.e ? hmMs(e.e) : "", e.note || ""],
    ]),
  );
  rows.sort((a, b) => a[0].localeCompare(b[0]));
  return lfRvCsv([["Day", "Goal", "Area", "Amount", "Unit", "Source", "From", "To", "Note"], ...rows]);
}
/* everything as it is stored, by document */
const lfRvJson = () => {
  const documents = Object.fromEntries([...lf.raw].sort(([a], [b]) => (a < b ? -1 : 1)));
  return JSON.stringify({ app: "KogsKalender", part: "Life", exported: new Date().toISOString(), documents }, null, 2);
};
const LF_RV_FILES = {
  goals: ["morrow-goals", "csv", lfRvGoalsCsv],
  entries: ["morrow-goal-entries", "csv", lfRvEntriesCsv],
  all: ["morrow-goals-data", "json", lfRvJson],
};
LF_ACT.rvExport = async (b) => {
  const [name, ext, make] = LF_RV_FILES[b.dataset.v],
    dl = await appUse("downloads");
  if (!dl) return toast("Export is not available in this view");
  try {
    await dl.save({ filename: `${name}-${lfToday()}.${ext}`, data: make() });
    toast("File saved");
  } catch (x) {
    console.error(x);
    toast(x?.code === "declined" ? "Export cancelled" : "Export is not available in this view");
  }
};

/* ---------- delete everything ---------- */
const LF_RV_WORD = "delete";
LF_ACT.rvDelete = () => {
  const n = [...lf.goals.keys()].length;
  lfDlg("rvDelDlg", {
    title: "Delete all goal data?",
    cls: "small",
    body: `<p class="lfAskT">This deletes from Morrow, on all your devices:</p><ul class="rvAll"><li>${lfCount(n, "goals")} with all entries, sessions and yearly plans, also the money goals of Morrow Ledger</li><li>all reviews, drafts of Your next week and dismissed insights</li><li>the meal plan with its cooking days and the recipes kept for it</li></ul><p class="lfAskT">These stay: tasks, projects, the time log, everything in Google Calendar, and the recipes, pantry and shopping list of Morrow Table.</p><label class="rvDel">Type “${LF_RV_WORD}” to confirm<input id="rvWord" autocomplete="off" spellcheck="false"></label><p class="lfErr" id="rvErr" role="alert"></p>`,
    foot: `<span class="lfSp"></span><button type="button" class="tb" data-lf="close">Cancel</button><button type="button" class="tb dng" data-once data-lf="rvDeleteYes">Delete goals, reviews and meal plan</button>`,
  });
  $("rvWord").focus();
};
/* what this device keeps of Life: begun reviews and questionnaires, the chosen year, … */
function lfRvForget() {
  try {
    for (const key of Object.keys(localStorage)) if (/^todo-(life|meals)-/.test(key)) localStorage.removeItem(key);
  } catch (e) {
    console.error(e);
  }
}
LF_ACT.rvDeleteYes = async () => {
  if ($("rvWord").value.trim().toLowerCase() !== LF_RV_WORD) {
    $("rvErr").textContent = `Type the word ${LF_RV_WORD} first.`;
    return $("rvWord").focus();
  }
  if (nw?.run) return ($("rvErr").textContent = "Your week is being written right now. Please wait a moment.");
  /* an unsaved week draft would store itself again afterwards */
  clearTimeout(nwSaveT);
  const done = await lfCommit(() => {
    /* only documents that lfRead has recognised as Life */
    const ids = [...lf.raw.keys()].filter((id) => LF_ID.test(id));
    return { changes: Object.fromEntries(ids.map((id) => [id, null])) };
  });
  if (!done) return void (nw?.dirty && nwTouch());
  $("rvDelDlg").close();
  nw = null;
  lfRv = null;
  lfRvAside = {};
  lfRvForget();
  lfArgs.delete("review");
  /* the controls may still be on screen in Settings */
  for (const box of document.querySelectorAll(".rvData")) box.outerHTML = lfGoalDataHtml();
  lfDid(done, "Goals, reviews and meal plan deleted");
};
/* the export and delete controls; Settings > Data shows them */
function lfGoalDataHtml() {
  const money = lfRvGoalsAll().some((g) => g.area === "finance")
      ? `<p class="lfQuiet">These files contain the figures of your money goals, also while they are hidden on Today.</p>`
      : "",
    btn = (v, text) => `<button type="button" class="tb" data-once data-lf="rvExport" data-v="${v}">${text}</button>`;
  return `<div class="rvData">${
    lf.raw.size
      ? `<div class="rvEx"><span>Export CSV</span>${btn("goals", "Goals")}${btn("entries", "Entries")}<span>All as JSON</span>${btn("all", "Export everything")}</div>${money}<p class="rvRm"><button type="button" class="lfTx" data-lf="rvDelete">Delete all goal data …</button></p>`
      : `<p class="lfQuiet">Nothing stored yet.</p>`
  }</div>`;
}
