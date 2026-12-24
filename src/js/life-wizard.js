/* ---- Life questionnaire: one question per screen, from the areas to a plan that fits the week ----
   LF_ACT.wizard opens it (lfWzOpen). Files: this one = draft, moving on, keyboard, frame;
   life-wizard-questions.js = the questions as data and the goals they stand for;
   life-wizard-screens.js = how each kind of question is drawn and answered;
   life-wizard-plan.js = the growing side column, the weekly balance, the summary and saving.

   THE DRAFT lfWz (kept on this device per year, so a reload or closing loses nothing)
     ans    question id → value, {skip:true} or {na:true}         was    the answers the existing plan stood for
     edits  goal key → {amount, minutes, level, prio, from, name}  cues   goal key → text
     drop   ids of existing goals to archive                       own    goals added on the summary
     base   the answers at the beginning: what differs from them was changed here (lfWzRebase)
     at     the question shown                                     back   true: return to the summary after this one
   Nothing is stored in the plan, and nothing in the calendar, before lfWzSave. */
const LF_WZ_KEY = "todo-life-draft-";
let lfWz = null,
  /* goals already shown in the side column: only new ones are highlighted */
  lfWzSeen = new Set(),
  lfWzPressed = false;

/* ---------- the draft ---------- */
function lfWzKeep() {
  try {
    localStorage.setItem(LF_WZ_KEY + lfWz.year, JSON.stringify(lfWz));
  } catch (e) {
    console.error(e);
  }
}
function lfWzForget(year) {
  try {
    localStorage.removeItem(LF_WZ_KEY + year);
  } catch (e) {
    console.error(e);
  }
}
function lfWzKept(year) {
  try {
    const st = JSON.parse(localStorage.getItem(LF_WZ_KEY + year) || "null");
    return st?.v === 1 && lfWzQ(st.at) ? st : null;
  } catch (e) {
    console.error(e);
    return null;
  }
}
/* answers taken from the plan and the goals that exist already */
function lfWzRead(st) {
  const { byQ, rest } = lfWzOlds(st.year),
    plan = lfPlan(st.year);
  for (const q of LF_QUESTIONS) {
    const v = q.read?.((id) => byQ.get(id));
    if (v != null) st.was[q.id] = v;
  }
  const areas = new Set([...(plan?.areas || []), ...[...byQ.values(), ...rest].map((g) => g.area)]);
  Object.assign(st.ans, structuredClone(st.was));
  if (areas.size) st.ans.areas = LF_AREAS.filter((x) => areas.has(x));
  if (!plan) return;
  if (plan.look) st.ans.look = { ...plan.look };
  if (plan.capacity) st.ans.capacity = { ...plan.capacity, from: "plan" };
  if (plan.modes) st.ans.modes = structuredClone(plan.modes);
  if (plan.notify) st.ans.notify = { ...plan.notify, planDay: plan.planDay };
  if (plan.prefs) st.ans.when = { ...plan.prefs };
}
function lfWzFresh(year) {
  const st = { v: 1, year, at: "look", ans: {}, was: {}, edits: {}, cues: {}, drop: [], own: [], back: false };
  lfWzRead(st);
  st.base = structuredClone(st.ans);
  /* a plan that exists is changed from its summary */
  if (lfPlan(year)) st.at = "summary";
  return st;
}

/* a kept draft on the plan of today: answers not touched in the draft follow the plan, and areas and periods added
   since are kept. Otherwise saving an old draft would undo what was changed elsewhere in the meantime. */
function lfWzRebase(st) {
  if (!st.base) return st;
  const now = lfWzFresh(st.year),
    ans = { ...st.ans },
    text = (v) => JSON.stringify(v ?? null),
    key = (x) => x.id || x;
  for (const id of new Set([...Object.keys(ans), ...Object.keys(now.ans)])) {
    const was = st.base[id],
      is = now.ans[id];
    if (text(ans[id]) === text(was)) ans[id] = is;
    else if (Array.isArray(ans[id]) && Array.isArray(is)) {
      const known = new Set([...(Array.isArray(was) ? was : []), ...ans[id]].map(key));
      ans[id] = [...ans[id], ...is.filter((x) => !known.has(key(x)))];
    }
    if (ans[id] === undefined) delete ans[id];
  }
  return { ...st, ans, was: now.was, base: now.base };
}

/* ---------- opening ---------- */
function lfWzOpen(at) {
  const year = lfYear(),
    kept = lfWzKept(year);
  lfWz = kept ? lfWzRebase(kept) : lfWzFresh(year);
  lfWzDays = null;
  if (at) Object.assign(lfWz, { at, back: true });
  lfWzSeen = new Set();
  const old = !!lfPlan(year);
  lfDlg("lfWzDlg", {
    title: old ? `Change your ${year}` : `Plan ${year}`,
    cls: "lfz",
    body: `<div class="lfzTop"><span id="lfWzAt" aria-live="polite"></span><span class="lfzPr"><i id="lfWzBar"></i></span><button type="button" class="tb" data-lf="wzOver">Start over</button></div><div class="lfzMain"><section class="lfzQ" id="lfWzQ" tabindex="-1" aria-labelledby="lfWzT"></section><aside class="lfzSide" id="lfWzSide" aria-label="Your ${year} so far"></aside></div>`,
    foot: `<div class="lfzFoot" id="lfWzFoot"></div>`,
  });
  lfWzDraw();
  lfWzCalendar();
}
LF_SLOTS.wizard = () => lfWzOpen();
LF_ACT.wzOver = async () => {
  const yes = await lfAsk({
    title: "Start over?",
    text: "The answers of this questionnaire are cleared. A plan you have already saved stays as it is.",
    yes: "Start over",
  });
  if (!yes || !lfWz) return;
  lfWzForget(lfWz.year);
  lfWz = lfWzFresh(lfWz.year);
  /* a plan that exists would only show its summary again */
  lfWz.at = "look";
  lfWzDays = null;
  lfWzSeen = new Set();
  lfWzDraw();
  lfWzCalendar();
};

/* ---------- moving on ---------- */
const lfWzIndex = (path) =>
  Math.max(
    0,
    path.findIndex((q) => q.id === lfWz.at),
  );
/* the question after this one. Coming from the summary: only questions of this area, or of a new one, that are
   still open; then back to it */
function lfWzNextId() {
  const path = lfWzPath(lfWz),
    i = lfWzIndex(path);
  if (!lfWz.back) return path[Math.min(i + 1, path.length - 1)].id;
  const isOpen = (q) => lfWz.ans[q.id] === undefined,
    isNew = (area) => path.filter((q) => q.area === area).every(isOpen);
  const open = path.slice(i + 1).find((q) => q.area && isOpen(q) && (q.area === path[i].area || isNew(q.area)));
  return open ? open.id : "summary";
}
function lfWzTo(id) {
  lfWz.at = id;
  lfWzOpenTile = "";
  if (id === "summary") lfWz.back = false;
  lfWzKeep();
  lfWzDraw();
}
function lfWzNext() {
  const at = lfWz.at,
    check = LF_WZ_CHECK[lfWzQ(at).type];
  if (check && !check(lfWz)) return;
  /* seen and left as it was: an answer too */
  if (lfWz.ans[at] === undefined && LF_WZ_DEFAULT[at]) lfWz.ans[at] = LF_WZ_DEFAULT[at](lfWz);
  if (at !== "summary") lfWzTo(lfWzNextId());
}
function lfWzBack() {
  const path = lfWzPath(lfWz),
    i = lfWzIndex(path);
  if (i) lfWzTo(path[i - 1].id);
}
/* Next is possible: there is an answer, or the screen has sensible values already */
const lfWzReady = () => {
  const v = lfWz.ans[lfWz.at];
  if (LF_WZ_CHECK[lfWzQ(lfWz.at).type]) return true;
  if (lfWz.at === "areas") return lfWzAreas(lfWz).length > 0;
  return v !== undefined || !!LF_WZ_DEFAULT[lfWz.at];
};
/* an answer by click: stored, then the next question */
function lfWzAnswer(v) {
  const id = lfWz.at;
  lfWz.ans[id] = v;
  /* the answer replaces what was typed for the same goal on the summary */
  if (lfWz.edits[id]) delete lfWz.edits[id].amount;
  lfWzTo(lfWzNextId());
}
LF_ACT.wzNext = () => lfWzNext();
LF_ACT.wzBack = () => lfWzBack();
LF_ACT.wzSkip = () => lfWzAnswer({ skip: true });
LF_ACT.wzNa = () => lfWzAnswer({ na: true });
LF_ACT.wzGo = (b) => {
  lfWz.back = true;
  lfWzTo(b.dataset.q);
};
LF_ACT.wzHome = () => lfWzTo("summary");
LF_ACT.wzAll = () => lfWzTo("look");

/* ---------- drawing ---------- */
const LF_WZ_PARTS = { look: "Look back", areas: "Areas", summary: "Summary" };
const lfWzPart = (q) => LF_WZ_PARTS[q.id] || (q.area ? LF_AREA_NAMES[q.area] : "Your week");
function lfWzProgress(path, i) {
  const left = lfSum(path.slice(i).map((q) => q.secs || 5)),
    time = left < 50 ? "less than a minute left" : `about ${Math.round(left / 60) || 1} min left`;
  const last = lfWz.at === "summary";
  lfHtml($("lfWzAt"), `<b>${esc(lfWzPart(path[i]))}</b>${last ? "nothing is saved yet" : time}`);
  $("lfWzBar").style.width = lfPct(path.length > 1 ? i / (path.length - 1) : 0) + "%";
}
function lfWzFootHtml(q, i) {
  const btn = (act, text, more = "") => `<button type="button" class="tb ${more}" data-lf="${act}">${text}</button>`;
  const back = `<button type="button" class="tb" data-lf="wzBack"${i ? "" : " disabled"}>← Back</button>`;
  if (q.id === "summary")
    return `${back}<p class="lfErr" id="lfWzErr" role="alert"></p>${btn("wzAll", "Go through the questions")}<button type="button" class="tb pri" data-once data-lf="wzSave">${lfPlan(lfWz.year) ? "Save changes" : "Start " + lfWz.year}</button>`;
  const keys = `<span class="lfzKeys">${esc(LF_WZ_KEYS[q.type || "num"] || "Enter next, ← back")}</span>`;
  const na = q.area ? btn("wzNa", "Does not apply") : "",
    skip = q.id === "capacity" ? "" : btn("wzSkip", "Skip"),
    home = lfWz.back ? btn("wzHome", "To the summary") : "";
  return `${back}${keys}${home}${na}${skip}<button type="button" class="tb pri" data-lf="wzNext"${lfWzReady() ? "" : " disabled"}>Next</button>`;
}
/* redraws all parts; the focus and the scroll position stay where they were on the same screen */
function lfWzDraw() {
  if (!lfWz || !$("lfWzDlg")?.open) return;
  const path = lfWzPath(lfWz);
  if (!path.some((q) => q.id === lfWz.at)) lfWz.at = "areas";
  const i = lfWzIndex(path),
    q = path[i],
    box = $("lfWzQ"),
    same = box.dataset.q === q.id;
  const fid = same && box.contains(document.activeElement) ? document.activeElement.dataset.fid : "",
    top = same ? box.scrollTop : 0;
  box.dataset.q = q.id;
  /* the answer that now lies under a resting pointer must not look chosen */
  if (!same) box.classList.add("still");
  lfWzProgress(path, i);
  const head = `<h2 id="lfWzT">${esc(q.text)}</h2><p class="lfzHint">${esc(q.hint || "")}</p>`;
  lfHtml(box, head + (LF_WZ_DRAW[q.type || "num"] || LF_WZ_DRAW.num)(q, lfWz));
  lfHtml($("lfWzFoot"), lfWzFootHtml(q, i));
  lfWzSideDraw();
  box.scrollTop = top;
  if (fid) box.querySelector(`[data-fid="${CSS.escape(fid)}"]`)?.focus({ preventScroll: true });
  else if (!same) (box.querySelector("[data-first]") || box).focus({ preventScroll: true });
}
/* a change on the shown screen. While the pointer is down the redraw waits: it would swallow the click. */
function lfWzChanged() {
  lfWzKeep();
  if (!lfWzPressed) return lfWzDraw();
  addEventListener("pointerup", () => setTimeout(lfWzDraw), { once: true });
}
/* news from the calendar: drawn without losing what is being typed */
function lfWzArrived() {
  const box = $("lfWzQ");
  if (!lfWz || !box) return;
  if (lfWzPressed) return void addEventListener("pointerup", () => setTimeout(lfWzArrived), { once: true });
  const typed = lfInputs(box).filter((f) => f.value !== f.defaultValue);
  lfWzDraw();
  for (const f of typed) if (!f.isConnected && $(f.id)) $(f.id).value = f.value;
}
addEventListener("pointermove", () => $("lfWzQ")?.classList.remove("still"));
addEventListener("pointerdown", () => (lfWzPressed = true), true);
for (const ev of ["pointerup", "pointercancel"]) addEventListener(ev, () => (lfWzPressed = false), true);

/* ---------- keyboard ---------- */
const lfWzOpts = () => [...$("lfWzQ").querySelectorAll("[data-key]")];
/* up and down walk through the answers */
function lfWzMove(by) {
  const all = lfWzOpts(),
    i = all.indexOf(document.activeElement);
  if (all.length) all[i < 0 ? (by > 0 ? 0 : all.length - 1) : (i + by + all.length) % all.length].focus();
}
function lfWzKeyDown(e) {
  const typing = e.target.matches("input,textarea,select"),
    button = e.target.matches("button");
  if (typing) {
    if (e.key !== "Enter" || e.target.matches("select")) return false;
    if (e.target.id === "lfWzOther") LF_ACT.wzTyped();
    else if (e.target.dataset.next != null) lfWzNext();
    else if (e.target.dataset.lfc) e.target.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  if (e.key === "ArrowLeft") lfWzBack();
  else if (e.key === "ArrowRight") {
    if (lfWzReady()) lfWzNext();
  } else if (e.key === "ArrowUp" || e.key === "ArrowDown") lfWzMove(e.key === "ArrowDown" ? 1 : -1);
  else if (e.key === "Enter" && !button) {
    if (lfWzReady()) lfWzNext();
  } else {
    const hit = lfWzOpts().find((b) => b.dataset.key === e.key.toLowerCase());
    if (!hit) return false;
    hit.click();
  }
  return true;
}
document.addEventListener("keydown", (e) => {
  if (!e.target.closest?.("#lfWzDlg") || lfPopFor || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (lfWzKeyDown(e)) e.preventDefault();
});
