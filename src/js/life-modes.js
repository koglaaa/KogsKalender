/* ---- Life modes: exam period, holiday, recovery ----
   A mode lives in the plan of a year: plan.modes [{id, kind, from, to, note}]. LF_ACT.mode opens the dialog; the
   button in the head row is drawn by life-tab.js as soon as LF_ACT.mode exists.

   For other modules
     lfModeProposals() → Promise of [{kind, from, to, name}]: stretches of several days in the calendar of the next
        three months (all-day entries and "(Tag 1/4)" titles) that no life mode covers yet. Rejects when the calendar
        cannot be read. The kind is a guess from the title, so let the user confirm it. name is calendar text.
     lfModeForm({id?, kind, from, to, note} = {})   opens the dialog with these values in the form
     lfModeSave({id?, kind, from, to, note}) → R of the store | false      lfModeDrop(id) → R | false
     lfModeText(kind) → what the mode does, in one line */
const LF_MODE_TEXT = {
  exam: "Study goes up to its stretch target, other routines drop to their minimum.",
  holiday: "Routines pause and are not missed, savings go on.",
  recovery: "Every routine drops to its minimum.",
};
const LF_MODE_EXAM = /exam|prüfung|pruefung|klausur|finals/i;
const LF_MODE_DAYS = 92;
const lfModeText = (kind) => LF_MODE_TEXT[kind] || "";
/* proposals: null = not asked yet, else {list} or {error} */
let lfModeIdeas = null;

/* ---------- storing ---------- */
const lfModeYears = () => [...lf.plans.keys()].sort((a, b) => a - b);
/* the plan that holds a mode with this first day: its own year, else the shown one. No plan is made for a year that
   has none, because the app would then take that year for planned. */
function lfModeYear(from) {
  const years = lfModeYears(),
    own = +from.slice(0, 4);
  if (years.includes(own)) return own;
  return years.includes(lfYear()) || !years.length ? lfYear() : years.at(-1);
}
const lfModeHome = (id) => lfModeYears().find((y) => (lfPlan(y).modes || []).some((m) => m.id === id));
async function lfModeSave({ id, kind, from, to, note = "" }) {
  const mode = { id: id || "m" + lfNewId(), kind, from, to, note },
    home = id && lfModeHome(id),
    year = home || lfModeYear(from);
  const rest = (lfPlan(year)?.modes || []).filter((m) => m.id !== id);
  const modes = [...rest, mode].sort((a, b) => a.from.localeCompare(b.from));
  return lfSavePlan(year, { modes });
}
async function lfModeDrop(id) {
  const year = lfModeHome(id);
  return year ? lfSavePlan(year, { modes: lfPlan(year).modes.filter((m) => m.id !== id) }) : false;
}

/* ---------- proposals from the calendar ---------- */
const lfModeName = (title) =>
  String(title || "")
    .replace(/\s*\(Tag \d+\s*\/\s*\d+\)\s*/i, " ")
    .trim();
function lfModeGuess(name) {
  return LF_MODE_EXAM.test(name) ? "exam" : "holiday";
}
/* first and last day of an entry; the end of an all-day one is the day after */
function lfModeSpan(ev) {
  const s = evStart(ev),
    e = evEnd(ev) || s;
  const from = lfYmd(s),
    last = lfYmd(new Date(Math.max(+s, +e - 1)));
  return {
    from,
    to: last,
    name: lfModeName(ev.summary),
    tag: /\(Tag \d/i.test(ev.summary || ""),
    all: !ev.start?.dateTime,
  };
}
/* days of the same title that follow each other become one stretch */
function lfModeStretches(events) {
  const out = [];
  const list = events.map(lfModeSpan).filter((x) => x.name && (x.tag || (x.all && x.to > x.from)));
  for (const x of list.sort((a, b) => a.from.localeCompare(b.from))) {
    const run = out.find((y) => y.name === x.name && x.from <= lfAdd(y.to, 1));
    if (run) run.to = x.to > run.to ? x.to : run.to;
    else out.push({ kind: lfModeGuess(x.name), from: x.from, to: x.to, name: x.name });
  }
  return out;
}
async function lfModeProposals() {
  const ids = await getCalIds(),
    from = today(),
    to = addDays(from, LF_MODE_DAYS);
  const read = (calendarId) =>
    readEvents({ calendarId, startTime: iso(from), endTime: iso(to), orderBy: "startTime", pageSize: 250 });
  const events = (await Promise.all(Object.values(ids).map(read)))
    .flat()
    .filter((ev) => ev && ev.status !== "cancelled" && evStart(ev));
  const covered = (x) => lfModes().some((m) => m.from <= x.from && m.to >= x.to);
  return lfModeStretches(events).filter((x) => x.to > x.from && !covered(x));
}
async function lfModeLoad() {
  try {
    lfModeIdeas = { list: await lfModeProposals() };
  } catch (e) {
    console.error(e);
    lfModeIdeas = { error: errText(e) };
  }
  const el = $("lfModeI");
  if (el) el.innerHTML = lfModeIdeasHtml();
}

/* ---------- the dialog ---------- */
const lfModeRange = (m) => `${lfDM(m.from)}–${lfDM(m.to)}`;
const lfModeKinds = () => Object.keys(LF_MODE_TEXT).map((k) => [k, LF_MODE_NAMES[k]]);
function lfModeRow(m) {
  const now = lfToday(),
    when = m.to < now ? "over" : m.from <= now ? "now" : lfInDays(m.from);
  const btn = (lfName, text) =>
    `<button type="button" class="lfTx" data-lf="${lfName}" data-id="${esc(m.id)}" data-once>${text}</button>`;
  return `<li><span><b>${esc(LF_MODE_NAMES[m.kind] || m.kind)}</b><small>${esc([lfModeRange(m), when, m.note].filter(Boolean).join(" · "))}</small></span><span>${btn("lfModeEdit", "Edit")}${btn("lfModeRemove", "Remove")}</span></li>`;
}
function lfModeListHtml() {
  const list = lfModes().sort((a, b) => a.from.localeCompare(b.from));
  if (!list.length) return '<p class="lfQuiet">None yet. Without a mode every week counts as a normal one.</p>';
  return `<ul class="lfPl">${list.map(lfModeRow).join("")}</ul>`;
}
function lfModeIdeasHtml() {
  if (!lfModeIdeas) return '<p class="lfQuiet">Looking through the next three months …</p>';
  if (lfModeIdeas.error) return `<p class="lfQuiet">${esc(lfModeIdeas.error)}</p>`;
  const list = lfModeIdeas.list.filter((x) => !lfModes().some((m) => m.from <= x.from && m.to >= x.to)).slice(0, 5);
  if (!list.length) return '<p class="lfQuiet">Nothing that lasts several days in the next three months.</p>';
  const row = (x) =>
    `<li><span><b>${esc(x.name)}</b><small>${esc(lfModeRange(x))}</small></span><button type="button" class="tb" data-lf="lfModeUse"${lfData({ kind: x.kind, from: x.from, to: x.to, note: x.name })}>Use as ${esc(LF_MODE_NAMES[x.kind].toLowerCase())}</button></li>`;
  return `<ul class="lfPl">${list.map(row).join("")}</ul>`;
}
function lfModeFormHtml(m) {
  return `<div class="lfModeF" data-id="${esc(m.id || "")}"><h4>${m.id ? "Change this period" : "New period"}</h4>${lfRow("Mode", lfRadios("lfModeK", lfModeKinds(), m.kind, 'data-lfc="lfModeKind"'))}<p class="lfHint" id="lfModeT">${esc(lfModeText(m.kind))}</p>${lfRow(
    "From, to",
    `<div class="lfTwo"><input type="date" id="lfModeA" aria-label="From" value="${esc(m.from)}"><input type="date" id="lfModeB" aria-label="To" value="${esc(m.to)}"></div>`,
  )}${lfRow("Note", `<input id="lfModeN" aria-label="Note" autocomplete="off" maxlength="120" placeholder="optional" value="${esc(m.note || "")}">`)}</div>`;
}
function lfModeForm(values = {}) {
  const from = values.from || lfToday();
  const m = { kind: "exam", note: "", ...values, from, to: values.to || lfAdd(from, 6) };
  const dlg = lfDlg("lfModeDlg", {
    title: "Special periods",
    sub: "They change the weekly targets of these days. Your yearly targets stay as they are.",
    body: `${lfModeFormHtml(m)}<h4>Your periods</h4><div id="lfModeL">${lfModeListHtml()}</div><h4>From your calendar</h4><div id="lfModeI">${lfModeIdeasHtml()}</div>`,
    foot: `<p class="lfErr" id="lfModeE" role="alert"></p>${m.id ? '<button type="button" class="tb" data-lf="lfModeNew">New period instead</button>' : ""}<button type="button" class="tb" data-lf="close">Close</button><button type="button" class="tb pri" data-once data-lf="lfModeStore">${m.id ? "Save changes" : "Add period"}</button>`,
  });
  return dlg;
}
/* the list and the form after something was stored */
function lfModeAgain(values) {
  lfDraw();
  if ($("lfModeDlg")?.open) lfModeForm(values);
}
LF_ACT.mode = () => {
  lfModeIdeas = null;
  lfModeForm();
  lfModeLoad();
};
LF_ACT.lfModeKind = (f) => {
  $("lfModeT").textContent = lfModeText(f.value);
};
LF_ACT.lfModeNew = () => lfModeForm();
LF_ACT.lfModeEdit = (b) => {
  const m = lfModes().find((x) => x.id === b.dataset.id);
  if (m) lfModeForm(m);
};
LF_ACT.lfModeUse = (b) => {
  const { kind, from, to, note } = b.dataset;
  lfModeForm({ kind, from, to, note }).querySelector(".lfDb").scrollTop = 0;
};
const lfModeSaid = (r, text) => lfDid(r && { undo: async () => (await r.undo()) && (lfModeAgain(), true) }, text);
LF_ACT.lfModeRemove = async (b) => {
  const m = lfModes().find((x) => x.id === b.dataset.id),
    r = m && (await lfModeDrop(m.id));
  if (!r) return;
  lfModeAgain();
  lfModeSaid(r, `${LF_MODE_NAMES[m.kind]} ${lfModeRange(m)} removed`);
};
LF_ACT.lfModeStore = async () => {
  const id = document.querySelector(".lfModeF").dataset.id,
    kind = document.querySelector('input[name="lfModeK"]:checked').value,
    [from, to] = [$("lfModeA").value, $("lfModeB").value];
  const problem =
    !from || !to ? "Enter the first and the last day." : to < from ? "The last day is before the first." : "";
  $("lfModeE").textContent = problem;
  if (problem) return;
  const r = await lfModeSave({ id, kind, from, to, note: $("lfModeN").value.trim() });
  if (!r) return ($("lfModeE").textContent = "It could not be stored. Please try again.");
  lfModeAgain();
  lfModeSaid(r, `${LF_MODE_NAMES[kind]} ${lfModeRange({ from, to })} saved`);
};
