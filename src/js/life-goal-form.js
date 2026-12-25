/* ---- Life: the dialog to create or change a goal of any kind ----
   lfGoalForm(id | null, preset) opens it; preset fills a new goal (for example {area, kind, name}). */
let lfForm = null;
const LF_KINDS = {
  rhythm: ["Every week", "A number of times or hours a week, such as sport or reading days."],
  total: ["A total", "An amount to reach by a date, such as books or savings."],
  steps: ["Steps", "A project or trip with steps and dates."],
  limit: ["A limit", "A ceiling for a week or a month, such as spending."],
};
const LF_AREA_CAT = { study: "Uni", career: "Uni" };
const LF_WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/* ---------- fields ---------- */
const lfIn = (id, label, value, extra = "") =>
  `<label>${label}<input id="${id}" autocomplete="off" value="${esc(value ?? "")}" ${extra}></label>`;
/* a number with − and + */
/* name: what it is called when no label is shown */
function lfStepper(id, label, value, { by = 1, unit = "", hint = "", name = "" } = {}) {
  const btn = (n, t, word) =>
    `<button type="button" data-lf="bump" data-for="${id}" data-by="${n}" tabindex="-1" aria-label="${word}">${t}</button>`;
  return `<label class="lfNf">${label}<span class="lfNi">${btn(-by, "−", "Less")}<input id="${id}" inputmode="decimal" autocomplete="off" value="${esc(value ?? "")}"${hint ? ` placeholder="${hint}"` : ""}${name ? ` aria-label="${esc(name)}"` : ""}>${unit ? `<em>${esc(unit)}</em>` : ""}${btn(by, "+", "More")}</span></label>`;
}
LF_ACT.bump = (b) => {
  const f = $(b.dataset.for),
    now = lfTyped(f.value);
  f.value = String(Math.max(0, lfRound((Number.isFinite(now) ? now : 0) + +b.dataset.by)));
};
const lfRadios = (name, options, value, extra = "") =>
  `<span class="lfRd" role="radiogroup">${options
    .map(
      ([v, t]) =>
        `<label><input type="radio" name="${name}" value="${esc(v)}"${String(v) === String(value) ? " checked" : ""} ${extra}><span>${esc(t)}</span></label>`,
    )
    .join("")}</span>`;
const lfOptions = (options, value) =>
  options.map(([v, t]) => `<option value="${esc(v)}"${v === value ? " selected" : ""}>${esc(t)}</option>`).join("");
const lfRow = (label, html, cls = "") =>
  `<div class="lfFr ${cls}"><span class="lfFl">${label}</span><div>${html}</div></div>`;
const lfPicked = (name) => $("lfGoalDlg").querySelector(`input[name="${name}"]:checked`)?.value;

/* ---------- the part that depends on the kind ---------- */
const lfFormUnit = (g) =>
  g.source?.type === "time" ? "h" : g.unit || (g.area === "finance" ? "€" : g.kind === "total" ? "" : "sessions");
function lfKindRhythm(g) {
  const by = lfFormUnit(g) === "h" ? 0.5 : 1;
  const tile = (l, hint) =>
    `<div class="lfLv"><label class="r"><input type="radio" name="level" value="${l}"${(g.level || "std") === l ? " checked" : ""}><span>${LF_LEVEL_NAMES[l]}</span></label>${lfStepper("lfF_" + l, "", g[l], { by, hint: "–", name: LF_LEVEL_NAMES[l] + " a week" })}<small>${hint}</small></div>`;
  return lfRow(
    "How much a week",
    `<div class="lfLvs">${tile("min", "for hard weeks")}${tile("std", "the usual week")}${tile("stretch", "when it goes well")}</div>`,
  );
}
function lfKindTotal(g) {
  return (
    lfRow(
      "From – to",
      `<div class="lfTwo">${lfIn("lfF_start", g.balance ? "Balance at the start" : "Already there", g.start ?? 0, 'inputmode="decimal"')}${lfIn("lfF_target", "Target", g.target, 'inputmode="decimal"')}</div>`,
    ) +
    lfRow(
      "You enter",
      lfRadios(
        "balance",
        [
          ["", "What was added"],
          ["1", "The new balance"],
        ],
        g.balance ? "1" : "",
      ),
    )
  );
}
function lfKindLimit(g) {
  return lfRow(
    "At most",
    `<div class="lfTwo">${lfStepper("lfF_target", "", g.target, { by: g.area === "finance" ? 10 : 1 })}${lfRadios(
      "period",
      [
        ["week", "a week"],
        ["month", "a month"],
      ],
      g.period || "month",
    )}</div>`,
  );
}
function lfStepEdit(x = {}) {
  return `<div class="lfSe" data-step="${esc(x.id || "")}"><input class="t" aria-label="Step" autocomplete="off" maxlength="200" placeholder="Step" value="${esc(x.t || "")}"><input type="date" class="d" aria-label="Due" value="${esc(x.due || "")}"><button type="button" class="lfX" data-lf="dropStep" aria-label="Remove this step">×</button></div>`;
}
function lfKindSteps(g) {
  const list = g.steps?.length ? g.steps : [{}, {}, {}];
  return lfRow(
    "Steps",
    `<div id="lfSes">${list.map(lfStepEdit).join("")}</div><button type="button" class="tb" data-lf="addStep">+ Add step</button>`,
    "top",
  );
}
LF_ACT.dropStep = (b) => {
  const next = b.closest(".lfSe").nextElementSibling;
  b.closest(".lfSe").remove();
  (next || $("lfSes").lastElementChild)?.querySelector(".t").focus();
};
LF_ACT.addStep = () => {
  $("lfSes").insertAdjacentHTML("beforeend", lfStepEdit());
  $("lfSes").lastElementChild.querySelector(".t").focus();
  $("lfSes").lastElementChild.scrollIntoView({ block: "nearest" });
};
document.addEventListener("keydown", (e) => {
  const row = e.key === "Enter" && e.target.closest?.("#lfGoalDlg .lfSe");
  if (!row) return;
  e.preventDefault();
  if (row.nextElementSibling) row.nextElementSibling.querySelector(".t").focus();
  else LF_ACT.addStep();
});

/* ---------- what counts ---------- */
function lfCountRow(g) {
  if (g.kind === "steps") return "";
  const src = g.source || {},
    type = src.type || "manual";
  const types = [
    ["manual", "I log it myself"],
    ["time", "Logged work time"],
    ["tasks", "Finished tasks"],
    ["meals", "Meals eaten"],
  ].filter(([t]) => g.kind !== "limit" || t === "manual" || t === type);
  const cats = [["", "All calendars"], ...CATS.map((c) => [c, c])],
    meals = [
      ["home", "cooked at home"],
      ["balanced", "balanced"],
      ["prep", "prepared ahead"],
    ];
  const more = {
    time: `<select id="lfF_scat" aria-label="Calendar">${lfOptions(cats, src.cat || "")}</select>${lfIn("lfF_match", "", src.match, 'placeholder="only with this word" aria-label="Only with this word in the title or course"')}`,
    tasks: `<select id="lfF_scat" aria-label="Category">${lfOptions(cats, src.cat || "")}</select>${lfIn("lfF_match", "", src.match, 'placeholder="only with this word" aria-label="Only with this word in the title"')}`,
    meals: `<select id="lfF_match" aria-label="Which meals">${lfOptions(meals, src.match || "home")}</select><span></span>`,
  }[type];
  const unit =
    type === "time"
      ? ""
      : `<input id="lfF_unit" list="lfUnits" autocomplete="off" maxlength="20" aria-label="Unit" placeholder="unit, such as books" value="${esc(lfFormUnit(g))}"><datalist id="lfUnits"><option>sessions</option><option>days</option><option>h</option><option>books</option><option>pages</option><option>€</option></datalist>`;
  return (
    lfRow(
      "Counts",
      `<div class="lfCnt"><select id="lfF_src" data-lfc="formAgain" aria-label="What counts">${lfOptions(types, type)}</select>${more || unit}</div>`,
    ) + (more && unit ? lfRow("Unit", `<div class="lfCnt">${unit}</div>`) : "")
  );
}

/* ---------- less often needed ---------- */
const lfQuickField = (g) =>
  g.kind === "total" || g.kind === "limit"
    ? lfIn(
        "lfF_step",
        "The quick button adds",
        g.step,
        `inputmode="decimal" placeholder="${g.kind === "limit" ? "asks every time" : "1"}"`,
      )
    : "";
function lfMoreHtml(g) {
  const p = g.prefs || {},
    weekly = lfRhythm(g),
    hour = (v) => (v == null ? "" : whText(v));
  const days = LF_WEEK_ORDER.map(
    (d) =>
      `<label><input type="checkbox" name="pday" value="${d}"${p.days?.includes(d) ? " checked" : ""}><span>${LF_WEEKDAYS[d]}</span></label>`,
  ).join("");
  const length =
    lfFormUnit(g) === "h" ? "" : lfStepper("lfF_minutes", "Minutes each time", g.minutes, { by: 15, hint: "60" });
  const per =
    g.kind === "total" ? lfStepper("lfF_minutesPer", "Minutes for one", g.minutesPer, { by: 15, hint: "none" }) : "";
  const quick = lfQuickField(g);
  return (
    lfRow(
      "Priority",
      lfRadios(
        "prio",
        [
          [1, "High"],
          [2, "Normal"],
          [3, "Low"],
        ],
        g.prio || 2,
      ),
    ) +
    (weekly ? lfRow("Good days", `<span class="lfRd">${days}</span>`) : "") +
    (weekly
      ? lfRow(
          "Good hours",
          `<div class="lfTwo"><label><input type="time" id="lfF_pfrom" aria-label="From" value="${hour(p.from)}"></label><label><input type="time" id="lfF_pto" aria-label="To" value="${hour(p.to)}"></label></div>`,
        )
      : "") +
    (weekly
      ? lfRow(
          "When and where",
          `<input id="lfF_cue" autocomplete="off" maxlength="200" placeholder="After Tuesday's lecture I go straight to the gym" value="${esc(g.cue || "")}">`,
        )
      : "") +
    (weekly && length ? lfRow("Length", `<div class="lfTwo">${length}<span></span></div>`) : "") +
    (quick || per ? lfRow("Amounts", `<div class="lfTwo">${quick}${per || "<span></span>"}</div>`) : "") +
    lfRow(
      "Calendar",
      lfRadios(
        "cat",
        CATS.map((c) => [c, c]),
        g.cat || LF_AREA_CAT[g.area] || "Privat",
      ),
    ) +
    (weekly
      ? `<label class="lfChk"><input type="checkbox" id="lfF_ramp"${g.ramp ? " checked" : ""}>Start with the minimum for the first four weeks</label><label class="lfChk"><input type="checkbox" id="lfF_distinct"${g.distinct ? " checked" : ""}>Count each day only once</label>`
      : "")
  );
}
function lfKindHtml(g) {
  const make = { total: lfKindTotal, steps: lfKindSteps, limit: lfKindLimit }[g.kind] || lfKindRhythm;
  return `<p class="lfHint">${LF_KINDS[g.kind][1]}</p>${make(g)}${lfCountRow(g)}${lfRow(
    "Period",
    `<div class="lfTwo"><label><input type="date" id="lfF_from" aria-label="From" value="${esc(g.from || "")}"></label><label><input type="date" id="lfF_to" aria-label="Until" value="${esc(g.to || "")}"></label></div>`,
  )}<details class="lfMore"${lfForm.more ? " open" : ""}><summary>More settings</summary>${lfMoreHtml(g)}</details>`;
}

/* ---------- reading ---------- */
const lfField = (id) => $("lfF_" + id);
const lfNumOf = (id) => {
  const f = lfField(id);
  return !f || !f.value.trim() ? null : lfTyped(f.value);
};
const lfTextOf = (id) => lfField(id)?.value.trim() || null;
function lfReadSteps(old) {
  return [...$("lfSes").querySelectorAll(".lfSe")]
    .map((row) => {
      const was = (old || []).find((x) => x.id === row.dataset.step);
      return {
        ...(was || { id: lfNewId(), done: false }),
        t: row.querySelector(".t").value.trim(),
        due: row.querySelector('input[type="date"]').value || null,
      };
    })
    .filter((x) => x.t);
}
function lfReadPrefs() {
  const days = [...$("lfGoalDlg").querySelectorAll('input[name="pday"]:checked')].map((x) => +x.value),
    from = whNum(lfField("pfrom").value),
    to = whNum(lfField("pto").value);
  if (!days.length && !Number.isFinite(from) && !Number.isFinite(to)) return null;
  return { days, from: Number.isFinite(from) ? from : null, to: Number.isFinite(to) ? to : null };
}
function lfReadSource() {
  const type = lfField("src")?.value || "manual";
  if (type === "manual") return { type };
  const out = { type, match: lfTextOf("match") || undefined };
  if (type !== "meals") out.cat = lfTextOf("scat") || undefined;
  return out;
}
/* what the dialog holds, in the form of a goal; kind: whose fields are drawn */
function lfReadForm(kind = lfPicked("kind")) {
  const g = { name: $("lfF_name").value.trim(), area: lfPicked("area"), kind, source: lfReadSource() };
  g.from = lfField("from").value || null;
  g.to = lfField("to").value || null;
  g.prio = +lfPicked("prio");
  g.cat = lfPicked("cat");
  if (kind === "steps") return { ...g, unit: "steps", steps: lfReadSteps(lfForm.goal.steps) };
  g.unit =
    g.source.type === "time"
      ? "h"
      : /^(hours?|hrs?)$/i.test(lfTextOf("unit") || "")
        ? "h"
        : lfTextOf("unit") || (g.area === "finance" ? "€" : "times");
  if (kind === "limit") return { ...g, target: lfNumOf("target"), period: lfPicked("period"), step: lfNumOf("step") };
  if (kind === "total")
    return {
      ...g,
      start: lfNumOf("start") ?? 0,
      target: lfNumOf("target"),
      balance: !!lfPicked("balance") || null,
      step: lfNumOf("step"),
      minutesPer: lfNumOf("minutesPer"),
    };
  return {
    ...g,
    ...{ min: lfNumOf("min"), std: lfNumOf("std"), stretch: lfNumOf("stretch"), level: lfPicked("level") },
    ...{
      minutes: lfNumOf("minutes"),
      ramp: lfField("ramp").checked || null,
      distinct: lfField("distinct").checked || g.unit === "days" || null,
    },
    ...{ cue: lfTextOf("cue"), prefs: lfReadPrefs() },
  };
}
/* [field id, message] of the first problem, or null */
function lfGoalProblem(g) {
  if (!g.name) return ["name", "Give the goal a name."];
  const bad = ["min", "std", "stretch", "start", "target", "step", "minutes", "minutesPer"].find((k) =>
    Number.isNaN(g[k]),
  );
  if (bad) return [bad, "Enter a number here."];
  if (!g.from || !g.to) return [g.from ? "to" : "from", "Enter both dates of the period."];
  if (g.from > g.to) return ["to", "The end is before the start."];
  if (g.kind === "steps") return g.steps.length ? null : ["name", "Add at least one step."];
  if (g.kind === "limit") return g.target > 0 ? null : ["target", "Enter the limit."];
  if (g.kind === "total")
    return g.target > g.start ? null : ["target", "The target must be more than what is already there."];
  if (!(g.std > 0)) return ["std", "Enter the standard amount."];
  if (g.min > g.std || (g.stretch && g.stretch < g.std))
    return [g.min > g.std ? "min" : "stretch", "Minimum, standard and stretch must rise."];
  return g[g.level] > 0 ? null : [g.level, "Enter the amount of the chosen level."];
}

/* ---------- open, change, save ---------- */
function lfGoalForm(id, preset = {}) {
  const old = id ? lfGoal(id) : null,
    year = lfYear(),
    today = lfToday();
  const goal = old || {
    ...{ kind: "rhythm", area: "fitness", level: "std", prio: 2, min: 2, std: 3, stretch: 4 },
    from: today.startsWith(year + "-") ? today : year + "-01-01",
    to: year + "-12-31",
    ...preset,
  };
  const g = { ...goal, kind: lfRhythm(goal) ? "rhythm" : goal.kind },
    logged = old && lfEntries(old).length > 0,
    started = old && old.from <= today;
  lfForm = { id, old, goal: g, more: false, started };
  const kinds = Object.entries(LF_KINDS).map(([k, [t]]) => [k, t]);
  const from = started
    ? `<span class="lfAt">New amounts count ${lfRadios(
        "at",
        [
          ["today", "from today"],
          ["monday", "from " + lfDayText(lfNextMonday())],
        ],
        "today",
      )}</span>`
    : "";
  const d = lfDlg("lfGoalDlg", {
    title: old ? "Edit goal" : "New goal",
    body: `${lfRow("Name", `<input id="lfF_name" aria-label="Name" autocomplete="off" maxlength="80" placeholder="Go to the gym" value="${esc(g.name || "")}">`)}${lfRow("Area", lfRadios("area", Object.entries(LF_AREA_NAMES), g.area, 'data-lfc="formArea"'))}${lfRow("Kind", lfRadios("kind", kinds, g.kind, logged ? 'disabled title="There are entries, so the kind stays"' : 'data-lfc="formAgain"'))}<div id="lfFk">${lfKindHtml(g)}</div>`,
    foot: `${from}<p class="lfErr" id="lfGe" role="alert"></p><button type="button" class="tb" data-lf="close">Cancel</button><button type="button" class="tb pri" data-once data-lf="saveGoal">${old ? "Save changes" : "Add goal"}</button>`,
  });
  d.querySelector("#lfF_name").focus();
}
/* another kind or source: keep what was typed, draw the fields that belong to it */
LF_ACT.formAgain = () => {
  const was = lfForm.goal.kind,
    read = Object.entries(lfReadForm(was)).filter(([, v]) => !(v == null || Number.isNaN(v))),
    typed = { ...Object.fromEntries(read), kind: lfPicked("kind") };
  if (typed.kind !== was || !lfField("unit")) delete typed.unit;
  lfForm.more = !!$("lfFk").querySelector("details").open;
  const at = document.activeElement?.id;
  lfForm.goal = { ...lfForm.goal, unit: null, ...typed };
  $("lfFk").innerHTML = lfKindHtml(lfForm.goal);
  $("lfGe").textContent = "";
  if (at && $(at)) $(at).focus();
};
/* the area decides the usual unit and calendar as long as nothing else was entered */
LF_ACT.formArea = () => {
  const area = lfPicked("area"),
    unit = lfField("unit");
  if (unit && ["", "€", "sessions"].includes(unit.value) && lfPicked("kind") !== "rhythm")
    unit.value = area === "finance" ? "€" : "";
  if (lfForm.old) return;
  const cat = $("lfGoalDlg").querySelector(`input[name="cat"][value="${LF_AREA_CAT[area] || "Privat"}"]`);
  if (cat) cat.checked = true;
};
LF_ACT.saveGoal = async () => {
  const g = lfReadForm(),
    problem = lfGoalProblem(g);
  $("lfGe").textContent = problem ? problem[1] : "";
  if (problem) return lfField(problem[0])?.focus();
  const { started } = lfForm,
    monday = lfPicked("at") === "monday",
    /* the goal as it is stored now: what changed elsewhere while the dialog was open stays */
    old = lfForm.old && (lfGoal(lfForm.id) || lfForm.old),
    text = (v) => JSON.stringify(v ?? null),
    set = old && Object.fromEntries(Object.entries(g).filter(([k, v]) => text(v) !== text(lfForm.old[k])));
  const next = !old ? g : started ? lfChange(old, set, monday ? lfNextMonday() : lfToday()) : { ...old, ...set };
  const id = await lfSaveGoal(old ? next : Object.fromEntries(Object.entries(g).filter(([, v]) => v != null)));
  if (!id) return;
  $("lfGoalDlg").close();
  if (!old) lfArgs.set("goals", id);
  lfDid(
    { undo: () => (old ? lfSaveGoal(old) : lfDeleteGoal(id)) },
    old ? `${g.name}: changes saved` : `${g.name} added`,
  );
};
