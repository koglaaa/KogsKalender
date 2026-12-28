/* ---- Life: the stored documents, what the pages read from them, and every write ----

   API FOR THE PAGE MODULES. Ids are strings, days "yyyy-mm-dd", times ms.
   Reading (sync; everything returned is a copy, except the cached stats: do not change those)
     lfYear() → shown year (number)        lfSetYear(y)  remember it on this device; null = choose again
     lfPlan(y = lfYear()) → plan | null    lfModes() → the life modes of all plans
     lfGoals({archived = false, year = lfYear()} = {}) → goals overlapping the year, by area, prio, name
                                           (archived: true includes the archived ones)
     lfGoal(id) → stored goal with id | null. For the values valid on a day: lfAsOf(goal, day)
     lfEntries(goal | id) → [{g,d,v,id,src,at,note?,s?,e?,ext?}] oldest first; src "manual"|"block"|"import"
                                           (check-ins, editable) or "time"|"task"|"meals" (read only).
                                           Raw values: for balance goals v is the balance.
     lfStatsOf(id) → lfStats of the goal | null. state "nodata" = show "No entries yet", not pct.
     lfSessions() → [{id (= Google event id), g,s,e,cal,cat,state:"planned"|"done"|"missed",c?}] by s
     lfDoc(id) → data | null               lfDocs(prefix) → [{id, ...data}]  (for _lw_, _mr_, _mw_, _mp)
     lfReview(key) → data | null           lfReviewKeys() → Set (ctx.reviews of lfInsights)
     lfInsightData() → {hide,acted,off,shown} (ctx.state of lfInsights)
     lfInboxOpen() → [{docId, ...inbox doc}] imports for which no goal was found

   Writing (all async). false = not stored, the user has been told, nothing changed. Truthy = stored.
   R = {ok:true, undo: async () => true|false}; undo puts back only the fields that write changed.
     lfSavePlan(y, fields) → R             fields replace the same fields of the plan
     lfSaveGoal(goal) → id | false         the whole goal (missing fields are removed); new without id.
                                           To change std/level/target/... use lfSaveGoal(lfChange(goal, changes, day)).
     lfArchiveGoal(id, on) → R
     lfDeleteGoal(id) → undo function | false       the goal, its check-ins and sessions
     lfCheckIn(goalId, {d = today, v = 1, note, s, e, src = "manual"}) → entry id | false
     lfRemoveEntry(goalId, entryId) → R             check-ins only
     lfEditEntry(goalId, entryId, {d,v,note,s,e}) → R
     lfStepToggle(goalId, stepId) → R
     lfSessionSet(eventId, fields | null) → R       fields {g,s,e,cal,cat,state}; a new one needs g and s
     lfConfirmSession(eventId, happened) → R        true = done, false = missed, null = back to planned
     lfSaveReview(key, data) → R
     lfInsightState(fn) → R                fn(state) changes the copy or returns a new {hide,acted,off,shown}
     lfSaveDoc(id, fields | null) → R      _lw_, _mr_, _mw_, _mp, _mp_: top-level fields; null deletes the document
   Writes run one after the other. lfImport() is called by the app itself after each snapshot.
   Never store a field "title": older versions would show the document as a task. */

const LF_ID = /^_(life_|lg_|lc_|lv_|lx_|lw_|mr_|mw_|ls|mp|lh_)/;
const LF_YEAR_KEY = "todo-life-year";

function lfEmpty() {
  return {
    raw: new Map(),
    plans: new Map(),
    goals: new Map(),
    months: new Map(),
    reviews: new Map(),
    hidden: {},
    inbox: new Map(),
    cache: new Map(),
  };
}
let lf = lfEmpty();

/* ---------- reading the documents ---------- */
/* one document into the state; data null removes it */
function lfKeep(state, id, data) {
  const put = (map, key, value) => (data ? map.set(key, value) : map.delete(key));
  put(state.raw, id, data);
  if (id.startsWith("_life_")) put(state.plans, +id.slice(6), data);
  else if (id.startsWith("_lg_")) put(state.goals, id.slice(4), { ...data, id: id.slice(4) });
  else if (id.startsWith("_lc_")) put(state.months, id, data);
  else if (id.startsWith("_lv_")) put(state.reviews, id.slice(4), data);
  else if (id.startsWith("_lx_")) put(state.inbox, id, data);
  else if (id === "_ls") state.hidden = data || {};
}
/* true when the document belongs to Life: it is then never a task or a time entry */
function lfRead(state, id, x) {
  if (!LF_ID.test(id)) return false;
  lfKeep(state, id, x || {});
  return true;
}

const lfCopy = (x) => (x ? structuredClone(x) : null);
const lfToday = () => lfYmd(Date.now());
/* plain data only: the database takes no undefined and no NaN */
const lfClean = (x) => JSON.parse(JSON.stringify(x));
/* usable as a field name, and different for different texts */
function lfSafe(text) {
  let h = 0;
  for (const ch of String(text)) h = (Math.imul(h, 31) + ch.codePointAt(0)) | 0;
  return String(text).replace(/[^A-Za-z0-9-]/g, "_") + "_" + (h >>> 0).toString(36);
}
const lfNewId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function lfYear() {
  try {
    const kept = +localStorage.getItem(LF_YEAR_KEY);
    if (kept) return kept;
  } catch (e) {
    console.error(e);
  }
  const now = new Date(),
    year = now.getFullYear();
  if (lf.plans.has(year)) return year;
  const later = [...lf.plans.keys()].filter((y) => y > year).sort((a, b) => a - b);
  return later[0] || (now.getMonth() === 11 ? year + 1 : year);
}
function lfSetYear(y) {
  try {
    if (y) localStorage.setItem(LF_YEAR_KEY, String(y));
    else localStorage.removeItem(LF_YEAR_KEY);
  } catch (e) {
    console.error(e);
  }
}
const lfPlan = (y = lfYear()) => lfCopy(lf.plans.get(+y));
const lfModes = () => [...lf.plans.values()].flatMap((p) => p.modes || []);
const lfGoal = (id) => lfCopy(lf.goals.get(id));
function lfGoals({ archived = false, year = lfYear() } = {}) {
  const area = (g) => (LF_AREAS.indexOf(g.area) + 1 || 99) * 10 + lfN(g.prio, 2);
  return [...lf.goals.values()]
    .filter((g) => (archived || !g.archived) && !(g.from > year + "-12-31") && !(g.to && g.to < year + "-01-01"))
    .sort((a, b) => area(a) - area(b) || String(a.name || "").localeCompare(String(b.name || "")))
    .map(lfCopy);
}
const lfDoc = (id) => lfCopy(lf.raw.get(id));
const lfDocs = (prefix) =>
  [...lf.raw]
    .filter(([id]) => id.startsWith(prefix))
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([id, data]) => ({ ...structuredClone(data), id }));
const lfReview = (key) => lfCopy(lf.reviews.get(key));
const lfReviewKeys = () => new Set(lf.reviews.keys());
const lfInsightData = () => structuredClone(lf.hidden);

/* every stored field "c_…" (check-ins) or "b_…" (sessions) with its month document. Kept with the figures, because
   every goal asks for all of them; read only */
function lfFields(prefix) {
  const key = "fields:" + prefix,
    hit = lf.cache.get(key);
  if (hit) return hit;
  const out = [];
  lf.cache.set(key, out);
  for (const [doc, data] of lf.months)
    for (const [field, value] of Object.entries(data))
      if (field.startsWith(prefix) && value) out.push({ doc, field, id: field.slice(prefix.length), value });
  return out;
}
const lfFind = (prefix, id) => lfFields(prefix).find((x) => x.id === id);

/* ---------- entries from all sources ---------- */
/* logged time of the goal's category (and title or course), in hours on the day it started */
function lfTimeEntries(goal) {
  const { cat, match } = goal.source,
    needle = String(match || "").toLowerCase();
  const fits = (e) => {
    const task = items.get(e.taskId);
    if (cat && (task?.cat || e.cat) !== cat) return false;
    return !needle || [e.title, e.course, task?.title].join("\n").toLowerCase().includes(needle);
  };
  return [...tlMap.values()].filter(fits).map((e) => ({
    g: goal.id,
    d: lfYmd(e.startMs),
    v: lfRound(tlMinutes(e) / 60),
    id: e.id,
    src: "time",
    at: e.startMs,
    s: e.startMs,
    e: e.endMs,
  }));
}
function lfTaskEntries(goal) {
  const { cat, match } = goal.source,
    needle = String(match || "").toLowerCase();
  return [...items.values()]
    .filter((t) => t.done && t.doneAt && (!cat || t.cat === cat) && t.title.toLowerCase().includes(needle))
    .map((t) => ({ g: goal.id, d: lfYmd(t.doneAt), v: 1, id: t.id, src: "task", at: t.doneAt }));
}
function lfMealEntries(goal) {
  if (typeof lmCounts !== "function") return [];
  const match = goal.source.match || "home";
  const weeks = typeof lmvWeeks === "function" ? lmvWeeks() : lfDocs("_mw_");
  return lmCounts(weeks)
    .filter((x) => x.match === match)
    .map((x) => ({ g: goal.id, d: x.d, v: x.v, id: x.match + ":" + x.ref, src: "meals" }));
}
function lfEntries(goal) {
  const g = typeof goal === "string" ? lf.goals.get(goal) : goal;
  if (!g) return [];
  const own = lfFields("c_")
    .filter((x) => x.value.g === g.id)
    .map((x) => ({ ...x.value, id: x.id }));
  const more = { time: lfTimeEntries, tasks: lfTaskEntries, meals: lfMealEntries }[g.source?.type];
  return own.concat(more ? more(g) : []).sort((a, b) => a.d.localeCompare(b.d) || lfN(a.at) - lfN(b.at));
}
/* kept until the next snapshot or write, and for one minute at most */
function lfStatsOf(id) {
  const goal = lf.goals.get(id);
  if (!goal) return null;
  const minute = Math.floor(Date.now() / 6e4),
    mealSig =
      goal.source?.type === "meals" && typeof lmCounts === "function"
        ? JSON.stringify(lmCounts(typeof lmvWeeks === "function" ? lmvWeeks() : lfDocs("_mw_")))
        : null,
    hit = lf.cache.get(id);
  if (hit && hit.minute === minute && (mealSig === null || hit.mealSig === mealSig)) return hit.stats;
  const stats = lfStats(goal, lfEntries(goal), Date.now(), lfModes());
  lf.cache.set(id, { minute, mealSig, stats });
  return stats;
}
/* planned sessions; where the Google event is loaded its times count (it may have been moved there) */
function lfSessions() {
  const events = new Map(
    allEvents(false)
      .filter((x) => !x.allDay)
      .map((x) => [x.ev.id, x]),
  );
  return lfFields("b_")
    .map(({ id, value }) => {
      const ev = events.get(id);
      return { ...value, ...(ev ? { s: +ev.s, e: +ev.end } : {}), id };
    })
    .sort((a, b) => a.s - b.s);
}

/* ---------- writing ---------- */
let lfQueue = Promise.resolve();
/* one write at a time: each one starts from what the one before has stored */
function lfLock(fn) {
  const run = lfQueue.then(fn);
  lfQueue = run.catch((e) => console.error(e));
  return run;
}
/* the stored document; asks the database when it is not known here, so that a month made elsewhere is kept */
async function lfCurrent(id) {
  if (lf.raw.has(id)) return lf.raw.get(id);
  const snap = await col.doc(id).get();
  return snap.exists ? snap.data() : null;
}
/* changes {docId: fields | null} → the stored steps, or null when not all could be stored (then none are) */
async function lfStore(changes) {
  const steps = [],
    log = [];
  try {
    for (const [id, fields] of Object.entries(changes)) {
      const prev = await lfCurrent(id);
      if (fields || prev) steps.push({ id, prev, next: fields ? { ...prev, ...fields } : null });
    }
  } catch (e) {
    console.error(e);
    return null;
  }
  if (!(await runSteps(steps, log))) {
    await revertSteps(log);
    return null;
  }
  /* shown at once; the snapshot confirms it */
  for (const { id, prev } of steps)
    lfKeep(lf, id, changes[id] ? { ...(lf.raw.get(id) || prev), ...changes[id] } : null);
  lf.cache.clear();
  return steps;
}
/* the changes that take stored steps back. Month documents are shared, so they are never deleted. */
function lfInverse(changes, steps) {
  const back = {};
  for (const { id, prev, next } of steps) {
    if (!next) back[id] = prev;
    else if (!prev && !/^_l[ch]_/.test(id)) back[id] = null;
    else back[id] = Object.fromEntries(Object.keys(changes[id]).map((k) => [k, prev?.[k] ?? null]));
  }
  return back;
}
/* build() returns {changes, ...extra} from the current state, or null when there is nothing it can do */
function lfCommit(build, { quiet = false } = {}) {
  return lfLock(async () => {
    if (!col) {
      if (!quiet) toast("No connection to storage.");
      return false;
    }
    const plan = build();
    if (!plan) return false;
    const changes = lfClean(plan.changes),
      steps = await lfStore(changes);
    if (!steps) {
      if (!quiet) fail(new Error("Goals: not stored"));
      return false;
    }
    const back = lfInverse(changes, steps);
    return { ...plan, ok: true, undo: () => lfCommit(() => ({ changes: back })).then(Boolean) };
  });
}
const lfResult = (r) => (r ? { ok: true, undo: r.undo } : false);
/* one field of one document */
function lfSet(changes, doc, field, value) {
  changes[doc] = { ...changes[doc], [field]: value };
}

/* fields of a whole document: all of a new one, else what differs; missing fields are removed */
function lfDocChange(id, data) {
  const old = lf.raw.get(id),
    next = lfClean(data);
  return old ? changedFields(old, next) : next;
}
const lfSavePlan = (y, fields) =>
  lfCommit(() => {
    const id = "_life_" + y,
      old = lf.raw.get(id);
    const data = { ...old, ...fields, year: +y };
    if (!old) data.created = data.created || Date.now();
    delete data.title;
    return { changes: { [id]: lfDocChange(id, data) } };
  }).then(lfResult);
function lfSaveGoal(goal) {
  const id = goal.id || lfNewId();
  return lfCommit(() => {
    const doc = "_lg_" + id,
      data = { ...goal };
    delete data.id;
    delete data.title;
    if (!lf.raw.has(doc)) {
      const year = lfYear();
      data.created = data.created || Date.now();
      data.from = data.from || (lfToday().startsWith(year + "-") ? lfToday() : year + "-01-01");
      data.to = data.to || year + "-12-31";
    }
    return { changes: { [doc]: lfDocChange(doc, data) } };
  }).then((r) => (r ? id : false));
}
/* changes fields of a stored goal; fn(goal) returns them, or null */
const lfGoalFields = (id, fn) =>
  lfCommit(() => {
    const goal = lf.goals.get(id),
      fields = goal && fn(goal);
    return fields ? { changes: { ["_lg_" + id]: fields } } : null;
  }).then(lfResult);
const lfArchiveGoal = (id, on) => lfGoalFields(id, () => ({ archived: on ? true : null }));
const lfStepToggle = (goalId, stepId) =>
  lfGoalFields(goalId, (goal) => {
    if (!(goal.steps || []).some((s) => s.id === stepId)) return null;
    const flip = (s) => ({ ...s, done: !s.done, doneAt: s.done ? null : Date.now() });
    return { steps: goal.steps.map((s) => (s.id === stepId ? flip(s) : s)) };
  });
const lfDeleteGoal = (id) =>
  lfCommit(() => {
    if (!lf.goals.has(id)) return null;
    const changes = { ["_lg_" + id]: null };
    for (const x of [...lfFields("c_"), ...lfFields("b_")]) if (x.value.g === id) lfSet(changes, x.doc, x.field, null);
    return { changes };
  }).then((r) => (r ? r.undo : false));

function lfCheckIn(goalId, { d = lfToday(), v = 1, note, s, e, src = "manual" } = {}) {
  const id = lfNewId();
  return lfCommit(() => {
    if (!lf.goals.has(goalId) || !/^\d{4}-\d\d-\d\d$/.test(d) || !Number.isFinite(+v)) return null;
    const entry = { g: goalId, d, v: +v, note: note || undefined, at: Date.now(), src, s, e };
    return { changes: { ["_lc_" + d.slice(0, 7)]: { ["c_" + id]: entry } } };
  }).then((r) => (r ? id : false));
}
/* the check-in of this goal, or null */
function lfOwnEntry(goalId, entryId) {
  const x = lfFind("c_", entryId);
  return x && x.value.g === goalId ? x : null;
}
/* stores a check-in in the month of its day, moving it there if needed */
function lfPlace(changes, old, entry) {
  const doc = "_lc_" + entry.d.slice(0, 7);
  if (old.doc !== doc) lfSet(changes, old.doc, old.field, null);
  lfSet(changes, doc, old.field, entry);
}
const lfRemoveEntry = (goalId, entryId) =>
  lfCommit(() => {
    const x = lfOwnEntry(goalId, entryId);
    return x ? { changes: { [x.doc]: { [x.field]: null } } } : null;
  }).then(lfResult);
const lfEditEntry = (goalId, entryId, { d, v, note, s, e } = {}) =>
  lfCommit(() => {
    const x = lfOwnEntry(goalId, entryId),
      changes = {};
    if (!x || (d !== undefined && !/^\d{4}-\d\d-\d\d$/.test(d)) || (v !== undefined && !Number.isFinite(+v)))
      return null;
    const set = Object.entries({ d, v: v === undefined ? v : +v, note, s, e }).filter(([, val]) => val !== undefined);
    lfPlace(changes, x, { ...x.value, ...Object.fromEntries(set) });
    return { changes };
  }).then(lfResult);

/* ---------- planned sessions ---------- */
const lfSessionSet = (eventId, fields) =>
  lfCommit(() => {
    const x = lfFind("b_", eventId);
    if (!fields) return x ? { changes: { [x.doc]: { [x.field]: null } } } : null;
    const next = { state: "planned", ...x?.value, ...fields };
    delete next.id;
    next.s = +next.s;
    next.e = +next.e || next.s;
    if (!next.g || !Number.isFinite(next.s)) return null;
    const doc = x ? x.doc : "_lc_" + lfYmd(next.s).slice(0, 7);
    return { changes: { [doc]: { ["b_" + eventId]: next } } };
  }).then(lfResult);
/* entry without times, or overlapping s..e */
const lfMeets = (entry, s, e) => !(entry.s && entry.e) || (entry.s < e && s < entry.e);
/* the check-in a confirmed session stands for; logged time, tasks and meals count by themselves, so none then */
function lfSessionEntry(changes, goal, session) {
  if (session.c && lfFind("c_", session.c)) return session.c;
  const hours = goal.unit === "h";
  if (["time", "tasks", "meals"].includes(goal.source?.type) || !(lfRhythm(goal) || hours)) return null;
  const d = lfYmd(session.s),
    linked = new Set(lfFields("b_").map((x) => x.value.c));
  const imported = lfFields("c_").find(
    ({ id, value: c }) =>
      c.g === goal.id && c.d === d && c.src === "import" && !linked.has(id) && lfMeets(c, session.s, session.e),
  );
  if (imported) return imported.id;
  const id = "s_" + lfSafe(session.id);
  const v = hours ? lfRound((session.e - session.s) / 36e5) : 1;
  if (!lfFind("c_", id))
    lfSet(changes, "_lc_" + d.slice(0, 7), "c_" + id, {
      ...{ g: goal.id, d, v, at: Date.now(), src: "block" },
      ...{ s: session.s, e: session.e },
    });
  return id;
}
/* takes back the check-in a confirmation made; an import attached to it stays as an import */
function lfDropSessionEntry(changes, session) {
  const x = session.c === "s_" + lfSafe(session.id) && lfFind("c_", session.c);
  if (x) lfSet(changes, x.doc, x.field, x.value.ext ? { ...x.value, src: "import" } : null);
}
const lfConfirmSession = (eventId, happened) =>
  lfCommit(() => {
    const x = lfFind("b_", eventId),
      session = lfSessions().find((b) => b.id === eventId),
      goal = session && lf.goals.get(session.g);
    if (!goal) return null;
    const changes = {},
      state = happened == null ? "planned" : happened ? "done" : "missed";
    let c = null;
    if (state === "done") c = lfSessionEntry(changes, goal, session);
    else lfDropSessionEntry(changes, session);
    lfSet(changes, x.doc, x.field, { ...x.value, s: session.s, e: session.e, state, c });
    return { changes };
  }).then(lfResult);

/* ---------- reviews, insight state, other documents ---------- */
const lfSaveReview = (key, data) =>
  lfCommit(() => {
    const id = "_lv_" + key,
      next = { at: Date.now(), ...data };
    delete next.title;
    return { changes: { [id]: lfDocChange(id, next) } };
  }).then(lfResult);
const lfInsightState = (fn) =>
  lfCommit(() => {
    const state = lfInsightData(),
      next = fn(state) || state;
    return { changes: { _ls: lfDocChange("_ls", next) } };
  }).then(lfResult);
const lfSaveDoc = (id, fields) =>
  lfCommit(() => {
    if (!/^_(lw_|mr_|mw_|lh_|mp$|mp_)/.test(id)) return null;
    if (!fields) return { changes: { [id]: null } };
    const next = { ...fields };
    delete next.id;
    delete next.title;
    return { changes: { [id]: next } };
  }).then(lfResult);

/* ---------- imports of other apps ---------- */
/* doc + rev → when writing it failed: not tried again for a minute, so that a failure cannot loop */
const lfImportFailed = new Map();
const lfRev = (x) => x.rev ?? 0;
const lfMs = (x) => (typeof x === "number" ? x : Date.parse(x) || 0);
/* the named goal, else the only active routine of the area on that day */
function lfImportGoal(x, day) {
  if (x.goal) return lf.goals.get(x.goal) || null;
  const own = [...lf.goals.values()].filter((g) => {
    const full = lfFill(g, day);
    return !g.archived && lfRhythm(g) && g.area === x.area && lfInGoal(full, day);
  });
  return own.length === 1 ? own[0] : null;
}
/* an import that was withdrawn or moved away: remove its own entry, else only the mark on a typed one */
function lfDetach(changes, hit) {
  lfSet(changes, hit.doc, hit.field, hit.value.src === "import" ? null : { ...hit.value, ext: null });
}
/* puts one import into the goal's check-ins: update its entry, mark a typed one, or add */
function lfImportEntry(changes, x, ext, goal, hit) {
  const s = lfMs(x.start),
    e = lfMs(x.end) || s + lfN(x.minutes, 0) * 6e4,
    d = lfYmd(s);
  const hours = lfRound(lfN(x.minutes, (e - s) / 6e4) / 60);
  const entry = { g: goal.id, d, v: lfN(x.value, goal.unit === "h" ? hours : 1), src: "import", ext, s, e };
  if (x.name) entry.note = String(x.name);
  const same = hit && hit.value.g === goal.id && hit.value.d === d;
  if (hit && hit.value.src === "import") return lfPlace(changes, hit, { at: hit.value.at, ...entry });
  if (same) return;
  if (hit) lfDetach(changes, hit);
  const typed = lfFields("c_").find(
    ({ value: c }) => c.g === goal.id && c.d === d && !c.ext && c.src !== "import" && lfMeets(c, s, e),
  );
  if (typed) lfSet(changes, typed.doc, typed.field, { ...typed.value, ext });
  /* the id follows from ext: two windows importing at once write the same field */
  else lfSet(changes, "_lc_" + d.slice(0, 7), "c_x_" + lfSafe(ext), { ...entry, at: s });
}
/* the changes for one inbox document, or null to leave it as it is */
function lfImportPlan(docId) {
  const x = lf.inbox.get(docId);
  if (!x || x.seen === lfRev(x) || x.type !== "session" || !x.source || !x.id) return null;
  const ext = x.source + ":" + x.id,
    hit = lfFields("c_").find((c) => c.value.ext === ext),
    changes = {};
  if (x.deleted) {
    if (hit) lfDetach(changes, hit);
  } else {
    const goal = lfMs(x.start) && lfImportGoal(x, lfYmd(lfMs(x.start)));
    if (!goal) return null;
    lfImportEntry(changes, x, ext, goal, hit);
  }
  changes[docId] = { seen: lfRev(x) };
  return { changes };
}
async function lfImport() {
  for (const [docId, x] of [...lf.inbox]) {
    const key = docId + "@" + lfRev(x);
    if (x.seen === lfRev(x) || Date.now() - lfN(lfImportFailed.get(key), -Infinity) < 6e4) continue;
    let tried = false;
    const stored = await lfCommit(
      () => {
        const plan = lfImportPlan(docId);
        tried = !!plan;
        return plan;
      },
      { quiet: true },
    );
    if (tried && !stored) lfImportFailed.set(key, Date.now());
  }
}
function lfInboxOpen() {
  return [...lf.inbox]
    .filter(([, x]) => x.seen !== lfRev(x) && !x.deleted && x.type === "session")
    .filter(([, x]) => !(lfMs(x.start) && lfImportGoal(x, lfYmd(lfMs(x.start)))))
    .map(([docId, x]) => ({ ...structuredClone(x), docId }));
}
