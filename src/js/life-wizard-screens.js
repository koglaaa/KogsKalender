/* ---- Life questionnaire: how each kind of question is drawn and answered ----
   LF_WZ_DRAW[type](q, st) → HTML below the question. Elements with data-key react to that key; data-fid keeps the
   focus over a redraw; data-first gets the focus when the screen opens.
   LF_WZ_CHECK[type](st) reads the fields of a screen before it is left; false = stay.
   LF_WZ_DEFAULT[id](st) → the answer when the screen was left as it was. */
let lfWzOpenTile = "";
const LF_WZ_KEYS = {
  num: "Keys: number of the answer, C for your own, ← back",
  choice: "Keys: number of the answer, ← back",
  areas: "Keys: 1–8 choose, Enter next, ← back",
  when: "Keys: 1–4 choose, ← back",
  notify: "Keys: 1–3 choose, Enter next, ← back",
};
const LF_WZ_DEFAULT = {
  look: () => ({}),
  cues: () => ({}),
  capacity: (st) => lfWzCap(st),
  modes: () => [],
  notify: (st) => lfWzNotify(st),
};
const lfWzErr = `<p class="lfErr" id="lfWzE" role="alert"></p>`;
function lfWzWrong(text) {
  if ($("lfWzE")) $("lfWzE").textContent = text;
  return !text;
}
/* one large answer */
const lfWzTile = ({ key, title, sub = "", on, act, data = {}, cls = "" }) =>
  `<button type="button" class="lfzO ${cls}" data-lf="${act}"${lfData(data)} data-key="${esc(String(key).toLowerCase())}" data-fid="o${esc(key)}" aria-pressed="${!!on}"><kbd>${esc(key)}</kbd><b>${esc(title)}</b><small>${esc(sub)}</small></button>`;

/* ---------- a number, or words ---------- */
const lfWzWord = (unit, n) => (n === 1 ? unit.replace(/s$/, "") : unit);
const lfWzNumText = (q, n) => (q.unit === "€" ? lfQty({ unit: "€" }, n) : lfNum(n));
/* small numbers are typed as they are; otherwise the key is the place in the list */
function lfWzOptions(q) {
  const direct = q.options.every((n) => Number.isInteger(n) && n > 0 && n < 10);
  return q.options.map((x, i) => {
    if (Array.isArray(x)) return { key: i + 1, v: x[0], title: x[1], sub: x[2] };
    return { key: direct ? x : i + 1, v: x, title: lfWzNumText(q, x), sub: q.small?.(x) || lfWzWord(q.unit, x) };
  });
}
function lfWzCustomTile(q, own) {
  if (lfWzOpenTile === q.id)
    return `<div class="lfzO in"><label for="lfWzOther">Your number${q.unit === "€" ? " in €" : ", " + esc(q.unit)}</label><span><input id="lfWzOther" data-fid="other" inputmode="decimal" autocomplete="off" value="${own == null ? "" : esc(lfNum(own))}"><button type="button" class="tb pri" data-lf="wzTyped">OK</button></span></div>`;
  return lfWzTile({
    ...{ key: "C", act: "wzCustom", on: own != null, cls: own == null ? "own" : "" },
    title: own == null ? "Custom" : lfWzNumText(q, own),
    sub: own == null ? "type a number" : q.small?.(own) || lfWzWord(q.unit, own),
  });
}
function lfWzDrawNum(q, st) {
  const v = lfWzAnswers(st)(q.id),
    list = lfWzOptions(q);
  const tiles = list.map((o) => lfWzTile({ ...o, on: o.v === v, act: "wzPick", data: { v: o.v } })).join("");
  const own = v != null && !list.some((o) => o.v === v) ? v : null;
  return `<div class="lfzG">${tiles}${lfWzCustomTile(q, own)}</div>${lfWzErr}${lfWzWas(q, st)}`;
}
function lfWzDrawChoice(q, st) {
  const v = lfWzAnswers(st)(q.id);
  const tiles = lfWzOptions(q).map((o) => lfWzTile({ ...o, on: o.v === v, act: "wzPick", data: { v: o.v } }));
  return `<div class="lfzG wide">${tiles.join("")}</div>${lfWzWas(q, st)}`;
}
/* in a second run: what the plan says now */
function lfWzWas(q, st) {
  const was = st.was[q.id];
  if (was == null || typeof was === "object") return "";
  const text =
    q.type === "choice"
      ? q.options.find((x) => x[0] === was)?.[1]
      : lfWzNumText(q, was) + (q.unit === "€" ? "" : " " + lfWzWord(q.unit, was));
  return `<p class="lfzNote">In your plan now: ${esc(text)}. “Skip” leaves it as it is, “Does not apply” ends the goal.</p>`;
}
LF_ACT.wzPick = (b, e) => {
  /* the second click of a double click would answer the next question */
  if (e.detail > 1) return;
  const q = lfWzQ(lfWz.at),
    v = b.dataset.v;
  lfWzAnswer(q.type === "choice" ? v : +v);
};
LF_ACT.wzCustom = () => {
  lfWzOpenTile = lfWz.at;
  lfWzDraw();
  $("lfWzOther").focus();
  $("lfWzOther").select();
};
LF_ACT.wzTyped = () => {
  const q = lfWzQ(lfWz.at),
    n = lfTyped($("lfWzOther").value),
    whole = q.unit !== "h" && q.unit !== "€";
  const wrong = !(n > 0)
    ? "Enter a number above 0."
    : whole && !Number.isInteger(n)
      ? "Enter a whole number."
      : q.max && n > q.max
        ? `At most ${lfWzNumText(q, q.max)}.`
        : "";
  if (lfWzWrong(wrong)) lfWzAnswer(n);
  else $("lfWzOther").focus();
};

/* ---------- look back ---------- */
const LF_WZ_LOOK = [
  ["good", "What went well?", "Something you want to keep"],
  ["leave", "What do you leave behind?", "A habit, a commitment, a worry"],
  ["word", "One word for the new year", "Such as steady, curious, less"],
];
function lfWzDrawLook(q, st) {
  const v = lfWzPlain(st.ans.look) || {};
  const row = ([k, label, hint], i) =>
    `<label>${label}<input id="lfWz_${k}" data-fid="${k}" data-lfc="wzLook"${i === 2 ? " data-next" : ""} maxlength="${i === 2 ? 40 : 300}" autocomplete="off" placeholder="${hint}" value="${esc(v[k] || "")}"${i ? "" : " data-first"}></label>`;
  return `<div class="lfzF">${LF_WZ_LOOK.map(row).join("")}</div>`;
}
function lfWzReadLook(st) {
  st.ans.look = Object.fromEntries(LF_WZ_LOOK.map(([k]) => [k, $("lfWz_" + k).value.trim()]));
  return true;
}
LF_ACT.wzLook = () => {
  lfWzReadLook(lfWz);
  lfWzKeep();
};

/* ---------- areas ---------- */
const LF_WZ_AREA_TEXT = {
  fitness: "Gym, sport",
  reading: "Reading days, books",
  food: "Balanced, home-cooked, cooking ahead",
  study: "Focused hours",
  career: "New skills",
  finance: "Savings, spending, net worth",
  travel: "Trips, days off",
  private: "Friends, hobby, free evenings",
};
function lfWzDrawAreas(q, st) {
  const on = lfWzAreas(st);
  const tile = (area, i) =>
    lfWzTile({
      ...{ key: i + 1, title: LF_AREA_NAMES[area], sub: LF_WZ_AREA_TEXT[area], on: on.includes(area) },
      ...{ act: "wzArea", data: { v: area }, cls: "tick" },
    });
  return `<div class="lfzG wide">${LF_AREAS.map(tile).join("")}</div>`;
}
LF_ACT.wzArea = (b) => {
  const on = lfWzAreas(lfWz),
    v = b.dataset.v;
  lfWz.ans.areas = LF_AREAS.filter((x) => (x === v ? !on.includes(x) : on.includes(x)));
  lfWzChanged();
};

/* ---------- a balance: today and the target ---------- */
function lfWzDrawPair(q, st) {
  const v = lfWzAnswers(st)(q.id) || {};
  const field = (id, label, n, more = "") =>
    `<label>${label}<input id="${id}" data-fid="${id}" inputmode="decimal" autocomplete="off" value="${n == null ? "" : esc(lfNum(n))}" ${more}></label>`;
  return `<div class="lfzF two">${field("lfWzA", "Balance today (€)", v.start, "data-first")}${field("lfWzB", `Target for the end of ${st.year} (€)`, v.target, "data-next")}</div>${lfWzErr}`;
}
function lfWzReadPair(st) {
  const start = lfTyped($("lfWzA").value),
    target = lfTyped($("lfWzB").value);
  const wrong = !Number.isFinite(start)
    ? "Enter the balance today. “Skip” leaves it open."
    : !(target > start)
      ? "The target must be above the balance today."
      : "";
  if (!lfWzWrong(wrong)) return false;
  st.ans[st.at] = { start, target };
  return true;
}

/* ---------- days and time of day ---------- */
const LF_WZ_TIMES = [
  ["Morning", "6:00 to 9:00", 6, 9],
  ["During the day", "9:00 to 17:00", 9, 17],
  ["Evening", "17:00 to 21:00", 17, 21],
  ["It varies", "no fixed time", null, null],
];
/* kept while the days are chosen and the time is not yet */
let lfWzDays = null;
function lfWzDrawWhen(q, st) {
  const v = lfWzPlain(st.ans.when),
    days = lfWzDays || v?.days || [];
  const day = (d) =>
    `<label><input type="checkbox" value="${d}" data-lfc="wzDay" data-fid="d${d}"${days.includes(d) ? " checked" : ""}><span>${LF_WEEKDAYS[d]}</span></label>`;
  const is = (t) => !!v && (v.from ?? null) === t[2] && (v.to ?? null) === t[3];
  const tiles = LF_WZ_TIMES.map((t, i) =>
    lfWzTile({ key: i + 1, title: t[0], sub: t[1], on: is(t), act: "wzTime", data: { v: i } }),
  ).join("");
  const own = v && v.from != null && !LF_WZ_TIMES.some(is);
  const custom =
    lfWzOpenTile === "when"
      ? `<div class="lfzO in"><label for="lfWzFrom">From and to</label><span><input type="time" id="lfWzFrom" aria-label="From" value="${v?.from == null ? "" : whText(v.from)}"><input type="time" id="lfWzTo" aria-label="To" value="${v?.to == null ? "" : whText(v.to)}"><button type="button" class="tb pri" data-lf="wzHours">OK</button></span></div>`
      : lfWzTile({
          ...{ key: "C", act: "wzWhenOwn", on: own, cls: own ? "" : "own" },
          title: own ? `${whText(v.from)}–${whText(v.to)}` : "Custom",
          sub: own ? "your hours" : "type the hours",
        });
  return `<div class="lfzRow"><span>Good days</span><span class="lfRd">${LF_WEEK_ORDER.map(day).join("")}</span><small>none chosen = any day</small></div><div class="lfzG wide">${tiles}${custom}</div>${lfWzErr}`;
}
function lfWzSetTime(from, to) {
  const days = lfWzDays || lfWzPlain(lfWz.ans.when)?.days || [];
  lfWzDays = null;
  lfWzAnswer({ days, from, to });
}
LF_ACT.wzDay = () => {
  lfWzDays = [...$("lfWzQ").querySelectorAll('[data-lfc="wzDay"]:checked')].map((x) => +x.value);
  const v = lfWzPlain(lfWz.ans.when);
  if (v) v.days = lfWzDays;
  lfWzKeep();
};
LF_ACT.wzTime = (b, e) => {
  const [, , from, to] = LF_WZ_TIMES[+b.dataset.v];
  if (!(e.detail > 1)) lfWzSetTime(from, to);
};
LF_ACT.wzWhenOwn = () => {
  lfWzOpenTile = "when";
  lfWzDraw();
  $("lfWzFrom").focus();
};
LF_ACT.wzHours = () => {
  const from = whNum($("lfWzFrom").value),
    to = whNum($("lfWzTo").value);
  if (lfWzWrong(from < to ? "" : "Enter two times, the second one later.")) lfWzSetTime(from, to);
};

/* ---------- if-then cues and the gentle start ---------- */
const LF_WZ_CUES = {
  gym: ["After my last class I go straight to the gym", "When I come home, I pack the bag for tomorrow"],
  sport: ["On Saturday after breakfast I put on my shoes", "After work I change before I sit down"],
  readDays: ["When I go to bed, I read before the light goes out", "After breakfast I read with my coffee"],
  cook: ["On Sunday after lunch I cook for three days", "After the shopping I start cooking"],
  study: ["After breakfast I start the first block", "When I arrive in the library, I put the phone away"],
  skill: ["After dinner on Tuesday I open the course", "On Saturday morning I do one lesson first"],
  social: ["On Sunday I ask someone for the week ahead", "After a meeting we fix the next date"],
  hobby: ["After dinner I take the first ten minutes for it", "On Sunday afternoon the time is reserved"],
  evenings: ["On Sunday I choose the free evenings", "At 18:00 I close the laptop"],
};
const LF_WZ_CUE_ANY = ["After breakfast I start with it", "When I come home, I do it first"];
function lfWzDrawCues(q, st) {
  const row = ({ key, goal }) => {
    const tips = (LF_WZ_CUES[goal.q] || LF_WZ_CUE_ANY).map(
      (t) =>
        `<button type="button" class="chip" data-lf="wzCue" data-k="${esc(key)}" aria-pressed="${goal.cue === t}">${esc(t)}</button>`,
    );
    return `<div class="lfzCue"><label for="lfWzC_${esc(key)}">${esc(goal.name)}</label><input id="lfWzC_${esc(key)}" data-fid="c${esc(key)}" data-lfc="wzCueText" data-k="${esc(key)}" maxlength="200" autocomplete="off" placeholder="After …, I …" value="${esc(goal.cue || "")}"><div>${tips.join("")}</div></div>`;
  };
  const yes = [
    ["1", "Yes, minimum for the first four weeks"],
    ["", "No, the full amount at once"],
  ];
  return `<div class="lfzRow"><span>Start gently</span>${lfRadios("wzRamp", yes, st.ans.ramp === false ? "" : "1", 'data-lfc="wzRamp"')}</div><div class="lfzCues">${lfWzRoutines(st).map(row).join("")}</div>`;
}
LF_ACT.wzRamp = (f) => {
  lfWz.ans.ramp = !!f.value;
  lfWzChanged();
};
LF_ACT.wzCue = (b) => {
  const { k } = b.dataset,
    text = b.textContent;
  lfWz.cues[k] = b.getAttribute("aria-pressed") === "true" ? "" : text;
  lfWzChanged();
};
LF_ACT.wzCueText = (f) => {
  lfWz.cues[f.dataset.k] = f.value.trim();
  lfWzChanged();
};

/* ---------- special periods ---------- */
/* proposals of the calendar module, when it is there: [{kind, from, to, note}] */
let lfWzFound = [];
const lfWzPeriods = (st) => lfWzPlain(st.ans.modes) || [];
const lfWzSamePeriod = (a, b) => a.kind === b.kind && a.from === b.from && a.to === b.to;
const lfWzSpan = (m) => `${lfDM(m.from)} – ${lfDM(m.to)}`;
function lfWzDrawModes(q, st) {
  const list = lfWzPeriods(st),
    more = lfWzFound.filter((m) => !list.some((x) => lfWzSamePeriod(x, m)));
  const row = (m, i, found) =>
    `<li><b>${esc(LF_MODE_NAMES[m.kind] || m.kind)}</b><span>${esc(lfWzSpan(m))}</span><small>${esc(m.note || (found ? "from your calendar" : ""))}</small><button type="button" class="${found ? "tb" : "lfX"}" data-lf="${found ? "wzModeTake" : "wzModeDrop"}" data-i="${i}" aria-label="${found ? "Add" : "Remove"} ${esc(lfWzSpan(m))}">${found ? "Add" : "×"}</button></li>`;
  const kinds = ["exam", "holiday", "recovery"].map((k) => [k, LF_MODE_NAMES[k]]);
  const found = more.length
    ? `<h4>Found in your calendar</h4><ul class="lfzPer">${more.map((m, i) => row(m, i, true)).join("")}</ul>`
    : "";
  const chosen = list.length
    ? list.map((m, i) => row(m, i)).join("")
    : `<li class="no">None yet. You can also add them later, when the dates are known.</li>`;
  return `<ul class="lfzPer">${chosen}</ul>${found}<h4>Add a period</h4><div class="lfzAdd">${lfRadios("wzKind", kinds, "exam")}<label>From<input type="date" id="lfWzMf"></label><label>To<input type="date" id="lfWzMt"></label><button type="button" class="tb" data-lf="wzModeAdd">Add</button></div>${lfWzErr}`;
}
function lfWzAddPeriod(m) {
  const list = [...lfWzPeriods(lfWz), { id: lfNewId(), note: "", ...m }];
  lfWz.ans.modes = list.sort((a, b) => (a.from < b.from ? -1 : 1));
  lfWzChanged();
}
LF_ACT.wzModeAdd = () => {
  const kind = $("lfWzQ").querySelector('[name="wzKind"]:checked').value,
    from = $("lfWzMf").value,
    to = $("lfWzMt").value;
  if (lfWzWrong(from && to && from <= to ? "" : "Enter both days, the second one not before the first."))
    lfWzAddPeriod({ kind, from, to });
};
LF_ACT.wzModeTake = (b) => {
  const open = lfWzFound.filter((m) => !lfWzPeriods(lfWz).some((x) => lfWzSamePeriod(x, m)));
  lfWzAddPeriod(open[+b.dataset.i]);
};
LF_ACT.wzModeDrop = (b) => {
  lfWz.ans.modes = lfWzPeriods(lfWz).filter((m, i) => i !== +b.dataset.i);
  lfWzChanged();
};

/* ---------- notifications and the planning day ---------- */
const LF_WZ_LEVELS = [
  ["minimal", "Minimal", "Only what cannot wait", 1],
  ["balanced", "Balanced", "What needs a decision today", 3],
  ["proactive", "Proactive", "Also ideas and free slots", 5],
];
const lfWzNotify = (st) => ({
  ...{ level: "balanced", max: 3, areas: {}, quietFrom: 21, quietTo: 8, morning: true, weekly: true, system: false },
  ...lfWzPlain(st.ans.notify),
  planDay: lfWzPlain(st.ans.notify)?.planDay ?? 0,
});
function lfWzDrawNotify(q, st) {
  const n = lfWzNotify(st),
    lfc = (k) => `data-lfc="wzNote" data-k="${k}"`;
  const tiles = LF_WZ_LEVELS.map(([v, title, sub], i) =>
    lfWzTile({ key: i + 1, title, sub, on: n.level === v, act: "wzLevel", data: { v } }),
  ).join("");
  const hours = Array.from({ length: 24 }, (x, h) => [h, whText(h)]);
  const pick = (k, v, label) =>
    `<select ${lfc(k)} data-fid="${k}" aria-label="${label}">${hours.map(([h, t]) => `<option value="${h}"${h === v ? " selected" : ""}>${t}</option>`).join("")}</select>`;
  const check = (k, on, text) =>
    `<label class="lfzCk"><input type="checkbox" ${lfc(k)} data-fid="${k}"${on ? " checked" : ""}>${esc(text)}</label>`;
  const areas = lfWzAreas(st).map((x) => check("area:" + x, n.areas[x] !== false, LF_AREA_NAMES[x]));
  const row = (label, html) => `<div class="lfzRow"><span>${label}</span><div>${html}</div></div>`;
  const days = [5, 6, 0, 1].map((d) => [d, WH_DAYS[d]]);
  return `<div class="lfzG three">${tiles}</div><div class="lfzRows">${row(
    "At most a day",
    lfRadios(
      "wzMax",
      [1, 3, 5].map((x) => [x, x]),
      n.max,
      lfc("max"),
    ),
  )}${row("Quiet hours", `<span class="lfzHr">${pick("quietFrom", n.quietFrom, "Quiet from")}<em>to</em>${pick("quietTo", n.quietTo, "Quiet until")}</span>`)}${row(
    "Summaries",
    check("morning", n.morning, "Every morning") + check("weekly", n.weekly, "Once a week"),
  )}${areas.length ? row("About", areas.join("")) : ""}${row("Plan the week on", lfRadios("wzPlanDay", days, n.planDay, lfc("planDay")))}</div>`;
}
function lfWzSetNote(fields) {
  lfWz.ans.notify = { ...lfWzNotify(lfWz), ...fields };
  lfWzChanged();
}
LF_ACT.wzLevel = (b) => {
  const [level, , , max] = LF_WZ_LEVELS.find((x) => x[0] === b.dataset.v);
  lfWzSetNote({ level, max });
};
LF_ACT.wzNote = (f) => {
  const { k } = f.dataset;
  if (k.startsWith("area:")) return lfWzSetNote({ areas: { ...lfWzNotify(lfWz).areas, [k.slice(5)]: f.checked } });
  lfWzSetNote({ [k]: f.type === "checkbox" ? f.checked : +f.value });
};

const LF_WZ_DRAW = {
  ...{ num: lfWzDrawNum, choice: lfWzDrawChoice, look: lfWzDrawLook, areas: lfWzDrawAreas, pair: lfWzDrawPair },
  ...{ when: lfWzDrawWhen, cues: lfWzDrawCues, modes: lfWzDrawModes, notify: lfWzDrawNotify },
  capacity: (q, st) => lfWzDrawCapacity(st),
  summary: (q, st) => lfWzDrawSummary(st),
};
const LF_WZ_CHECK = { look: lfWzReadLook, pair: lfWzReadPair };
