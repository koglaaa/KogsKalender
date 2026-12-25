/* ---- The views of goals, planning, meals and insights: frame, registry and the helpers they share (web only) ----
   "Life" was their common name until 3.5. It lives on only in names of files, functions and stored data.

   A VIEW
     lfAddView({id, label, order, show, render, range})
       show()      false hides the view (default: always there)
       render(el)  draws into el; called on every refresh, so it must be repeatable. Use lfHtml(el, html): it does
                   nothing when the HTML is the same. Scroll positions of [data-keep] elements, open
                   <details data-keep>, the focus and unsaved values of fields with an id survive a redraw.
                   el has the height of the window's rest and does not scroll: let a panel inside scroll.
       range()     optional [from, to] (Dates): the calendar days the view needs. Default: this week and the next.
     order: Overview 10, Your next week 20, Goals 30, Meal planning 40, What if 50, Insights 60, Reviews 70
     Where a view stands and in whose colours: ws-places.js. Goals keeps four of them, the others belong elsewhere.
     lfGo(view, arg)  opens a view, also from another tab. lfArg(view) → the last arg given to it.
     lfDraw()         redraws after something changed (a stored write does it by itself through the snapshot)

   A CLICK
     <button data-lf="name" data-id="…"> calls LF_ACT.name(button, event); works in #life, in every Life dialog and in
     the popover. A field with data-lfc="name" calls it on change. An async action on a [data-once] button keeps the
     button disabled until it is done. Rows with tabindex="0" and data-lf also react to Enter.
     A [data-tip="text"] shows the text while the pointer is on it (plain text, never HTML).

   A PANEL      lfPanel(id, {title, mark, sub, actions, body, foot, cls, flush}) → HTML; title and sub are escaped, the
                rest is HTML (mark: a tag right after the title). cls "lfGrow": takes the height that is left
   A DIALOG     lfDlg(id, {title, sub, body, foot, cls}) → the open <dialog class="lfDlg">; data-lf="close" closes it
                lfAsk({title, text, yes, danger}) → Promise of true or false
   A POPOVER    lfPop(button, html, label) next to a button; lfPopClose()
   AN INSIGHT   lfCard({title, text, area, bad, action:{lf, label, data}, hide}) → HTML of one card of the dashboard strip

   THE SLOTS (set by the module that owns them)
     LF_SLOTS.insights = () => HTML of up to 3 lfCard(…), or "" when there is nothing to decide
     LF_SLOTS.insightCount = () => number shown beside the strip's title
     LF_SLOTS.wizard   = () => opens the questionnaire          LF_SLOTS.head = () => HTML of more buttons in the head row
     LF_ACT.mode       = (button) => opens the choice of the life mode (without it the mode is only shown)
     lfSetBadge(fn)      fn() → the number on the tab, 0 = none */
const LF_VIEWS = [];
const LF_ACT = {};
const LF_SLOTS = {};
const LF_VIEW_KEY = "todo-life-view";
const LF_AREA_NAMES = {
  fitness: "Fitness",
  reading: "Reading",
  food: "Food",
  study: "Study",
  career: "Career",
  finance: "Finance",
  travel: "Travel",
  private: "Private",
};
const LF_MODE_NAMES = { normal: "Normal week", exam: "Exam period", holiday: "Holiday", recovery: "Recovery" };
let lfViewId = "dash",
  lfDrawn = "",
  lfBadgeFn = () => 0;
const lfArgs = new Map();
try {
  /* an address wins over what was open last */
  lfViewId = wsReadHash(location.hash)?.view || localStorage.getItem(LF_VIEW_KEY) || "dash";
} catch (e) {
  console.error(e);
}

/* ---------- registry ---------- */
function lfAddView(view) {
  LF_VIEWS.push({ order: 99, show: () => true, ...view });
  LF_VIEWS.sort((a, b) => a.order - b.order);
}
const lfHasView = (id) => LF_VIEWS.some((v) => v.id === id && v.show());
const lfCurrentView = () => LF_VIEWS.find((v) => v.id === lfViewId && v.show()) || LF_VIEWS[0];
const lfArg = (view) => lfArgs.get(view);
function lfGo(view, arg) {
  /* insights are a panel of Today */
  if (view === "insights" && wsOn()) return lfNiOpen();
  lfViewId = view;
  if (arg !== undefined) lfArgs.set(view, arg);
  wsPhoneOpen(arg !== undefined);
  try {
    localStorage.setItem(LF_VIEW_KEY, view);
  } catch (e) {
    console.error(e);
  }
  lfPopClose();
  if (tab !== "life") return setTab("life");
  watchRange();
  lfDraw();
  wsAddress();
  wsEnter();
}
function lfDraw() {
  if (tab === "life") renderLife();
  wsDraw();
}
/* the calendar days to read for the Life tab */
function lfRange() {
  const own = lfCurrentView()?.range?.();
  return own || [mondayOf(today()), addDays(mondayOf(today()), 14)];
}
const lfSetBadge = (fn) => {
  lfBadgeFn = fn;
};
function lfBadge() {
  try {
    return loaded ? lfBadgeFn() || 0 : 0;
  } catch (e) {
    console.error(e);
    return 0;
  }
}
const lfBadgeHtml = (n, what = "to decide") => (n ? `<span class="lfBdg" title="${n} ${what}">${n > 9 ? "9+" : n}</span>` : "");
/* the number on the tab; the tab row is only rebuilt when it changed */
function lfPaintBadge() {
  const b = document.querySelector('#tabs [data-tab="life"]');
  if (b && (b.querySelector(".lfBdg")?.outerHTML || "") !== lfBadgeHtml(lfBadge())) renderTabs();
}

/* ---------- small text helpers ---------- */
/* "9.1.", with the year when it is not the shown one */
function lfDM(d) {
  const x = lfParse(d);
  return x.getDate() + "." + (x.getMonth() + 1) + "." + (x.getFullYear() === lfYear() ? "" : x.getFullYear());
}
/* the label of an area: words, no colour, because the coloured dots already stand for the calendars */
/* money goals belong to Morrow Ledger, training to Train and meals to Table: the tag has the product's colour */
const LF_AREA_PRODUCT = { finance: "pLedger", fitness: "pTrain", food: "pTable" };
const lfAreaTag = (area) =>
  `<span class="lfAr ${LF_AREA_PRODUCT[area] || ""}">${esc(LF_AREA_NAMES[area] || "Other")}</span>`;
function lfInDays(d) {
  const n = lfDiff(lfToday(), d);
  return n === 0 ? "today" : n === 1 ? "tomorrow" : n > 0 ? "in " + n + " days" : lfCount(-n, "days") + " ago";
}

/* ---------- building blocks ---------- */
const lfHtml = (el, html) => {
  if (el.lfLast === html && el.firstChild) return false;
  el.lfLast = html;
  el.innerHTML = html;
  return true;
};
/* Panels that sum up several things keep amounts of money to themselves until "Show amounts" is on. The one goal that was
   opened, What if and Morrow Ledger show or hide their own. "+€50" on a button is no amount of yours; a gain that
   is one is masked where its "+" is added.
   Names and notes can hold amounts too, also written "50 €" or "50 EUR". */
const LF_SUMS = new Set(["lfGoalsP", "lfListP", "lfInsP", "lfWeekP", "ivBox", "ivPat", "rvP", "rvLst", "wsGoals"]);
const lfMask = (text) => (wsSet().money ? text : String(text).replace(/(?<!\+)-?€\s?\d+(?:[.,]\d+)*|(?<![+\d.,])-?\d+(?:[.,]\d+)*\s?(?:€|EUR\b)/g, "••••"));
function lfPanel(id, { title, mark = "", sub = "", actions = "", body = "", foot = "", cls = "", flush = false, scroll = false }) {
  /* scroll: nothing inside takes the focus, so the keyboard needs the list itself to scroll it */
  const keys = scroll ? ` tabindex="0" role="region" aria-label="${esc(title)}"` : "";
  const html = `<section class="pn lfP ${cls}" id="${id}"><div class="pnh"><span class="lfPt" role="heading" aria-level="2">${esc(title)}</span>${mark}${
    sub ? `<small>${esc(sub)}</small>` : ""
  }${actions ? `<span class="pnr">${actions}</span>` : ""}</div><div class="pnb${flush ? " flush" : ""}" data-keep="${id}"${keys}>${body}</div>${
    foot ? `<div class="lfFt">${foot}</div>` : ""
  }</section>`;
  if (!LF_SUMS.has(id)) return html;
  /* what is being written stays as it was typed: it is read back from the field */
  return html.split(/(<textarea[^]*?<\/textarea>)/).map((part, i) => (i % 2 ? part : lfMask(part))).join("");
}
const lfData = (data) =>
  Object.entries(data || {})
    .map(([k, v]) => ` data-${k}="${esc(v)}"`)
    .join("");
/* one card of the strip. hide: data of its "×" button → LF_ACT.hideInsight */
function lfCard({ title, text, area, bad, action, more = "", hide }) {
  const go = action
    ? `<button type="button" class="tb" data-once data-lf="${esc(action.lf)}"${lfData(action.data)}>${esc(action.label)}</button>`
    : "";
  const x = hide
    ? `<button type="button" class="lfX" data-lf="hideInsight"${lfData(hide)} aria-label="Hide: ${esc(title)}" title="Hide">×</button>`
    : "";
  return `<article class="lfIns${bad ? " bad" : ""}"><h4 aria-level="3" title="${esc(title)}">${esc(title)}</h4>${x}<p>${esc(text)}</p><div class="lfInsA">${go}${more}${
    area ? lfAreaTag(area) : ""
  }</div></article>`;
}

/* ---------- head row ---------- */
function lfYearLine(year) {
  const now = lfToday(),
    first = year + "-01-01",
    all = lfDiff(first, year + 1 + "-01-01");
  if (now < first) return "Starts " + lfInDays(first);
  if (now > year + "-12-31") return "Finished";
  const week = +lfWeekKey(now).slice(-2),
    quarter = Math.floor((+now.slice(5, 7) - 1) / 3) + 1;
  return `Week ${week} · Quarter ${quarter} · ${Math.round((lfDiff(first, now) / all) * 100)}% of the year`;
}
function lfYearPick(year) {
  const own = new Date().getFullYear(),
    /* the next one too, so that it can be planned before it starts */
    years = [...new Set([...lf.plans.keys(), own, own + 1, year])].sort((a, b) => a - b);
  const opts = years.map((y) => `<option value="${y}"${y === year ? " selected" : ""}>${y}</option>`).join("");
  return `<select class="lfYr" id="lfYr" data-lfc="year" aria-label="Year">${opts}</select>`;
}
function lfHeadHtml() {
  const year = lfYear(),
    at = lfCurrentView().id,
    mode = lfModeOn(lfModes(), lfToday());
  const views = wsGoalViews()
    .map(
      (v) =>
        `<button type="button" class="chip" data-lf="view" data-view="${esc(v.id)}" aria-pressed="${v.id === at}">${esc(v.label)}</button>`,
    )
    .join("");
  const name = LF_MODE_NAMES[mode] || mode;
  const pill = LF_ACT.mode
    ? `<button type="button" class="tb lfMode" data-lf="mode" title="Choose exam, holiday or recovery weeks">${esc(name)} ▾</button>`
    : mode === "normal"
      ? ""
      : `<span class="lfMode">${esc(name)}</span>`;
  const check = lfGoals().some((g) => g.kind !== "steps" && !(g.from > lfToday()))
    ? `<button type="button" class="tb pri" data-lf="checkin">+ Check in</button>`
    : "";
  const line = `<h2 class="lfH">${lfYearPick(year)}<small>${esc(lfYearLine(year))}</small></h2>`,
    chips = isPhone() ? wsPhoneChips(views) : `<div class="dkgrp lfVs">${views}</div>`,
    acts = `${pill}${LF_SLOTS.head?.() || ""}${check}`;
  /* on a phone the bar above already names the page; the row holds only what belongs to it */
  if (isPhone() && at === "meals") return `<div class="lfHead">${wtTabsHtml("meals")}</div>`;
  if (isPhone() && at === "week") return `<div class="lfHead"><span class="lfHr">${nwHeadRow().pill}</span></div>`;
  if (isPhone() || !wsOn()) return `<div class="lfHead">${chips}${line}<span class="lfHr">${acts}</span></div>`;
  /* two views stand elsewhere in the map of places */
  if (at === "week") {
    const { pill, tabs } = nwHeadRow();
    return wsHeadHtml({ title: "Your next week", note: "", acts: pill, tabs });
  }
  if (at === "meals") return wtHeadHtml("meals");
  return wsHeadHtml({ acts, tabs: chips + line });
}
LF_ACT.view = (b) => lfGo(b.dataset.view);
LF_ACT.year = (field) => {
  lfSetYear(+field.value);
  lfDraw();
};

/* ---------- drawing ---------- */
const lfInputs = (el) => [...el.querySelectorAll("input[id],textarea[id],select[id]")];
function lfKeepState(el) {
  return {
    focus: el.contains(document.activeElement) ? focusKey(document.activeElement) : "",
    scroll: [...el.querySelectorAll("[data-keep]")].map((x) => [x.dataset.keep, x.scrollTop]),
    open: [...el.querySelectorAll("details[data-keep]")].map((x) => [x.dataset.keep, x.open]),
    typed: lfInputs(el)
      .filter((f) => /text|search|number|textarea/.test(f.type) && f.value !== f.defaultValue)
      .map((f) => [f.id, f.value]),
  };
}
function lfRestoreState(el, kept) {
  const find = (key) => el.querySelector(`[data-keep="${CSS.escape(key)}"]`);
  for (const [key, open] of kept.open) if (find(key)) find(key).open = open;
  for (const [id, value] of kept.typed) if ($(id) && el.contains($(id))) $(id).value = value;
  for (const [key, top] of kept.scroll) if (top && find(key)) find(key).scrollTop = top;
  if (kept.focus && !el.contains(document.activeElement)) el.querySelector(kept.focus)?.focus({ preventScroll: true });
}
function renderLife() {
  const el = $("life");
  if (!loaded) {
    el.innerHTML = '<p class="empty">Loading …</p>';
    return;
  }
  if (!el.querySelector(".lfBody")) el.innerHTML = '<div class="lfTop"></div><div class="lfBody" data-fit></div>';
  const body = el.querySelector(".lfBody"),
    view = lfCurrentView(),
    kept = lfKeepState(el);
  if (lfDrawn !== view.id) {
    kept.scroll = [];
    body.lfLast = "";
    body.dataset.view = view.id;
  }
  lfDrawn = view.id;
  lfTipHide();
  lfHtml(el.querySelector(".lfTop"), lfHeadHtml());
  setH1(!isPhone());
  view.render(body);
  wsPhoneChipAt(el);
  if (!isPhone()) wsTabLine(el.querySelector(".wsTabs .lfVs"), wsProduct());
  lfRestoreState(el, kept);
  fitPanes(el);
}

/* ---------- one listener for all clicks ---------- */
const LF_ROOTS = "#life,#ws,#wsNav,dialog.lfDlg,#lfPop";
/* A click by keyboard keeps its place: when the row it was on is gone, the focus goes to what stands there now */
const LF_STOPS = 'button:not(:disabled):not([hidden]),a[href],input:not(:disabled),[tabindex="0"]';
function lfKeepPlace(el) {
  const at = el.closest(".pn[id]") || el.closest("#ws, #life");
  if (!at) return () => {};
  const { id } = at,
    nth = [...at.querySelectorAll(LF_STOPS)].indexOf(el);
  return () => {
    const here = document.activeElement;
    const box = $(id) || $("ws"),
      dlg = document.querySelector("dialog[open]");
    if ((here && here !== document.body && here !== dlg) || (dlg && !dlg.contains(box))) return;
    const all = box ? [...box.querySelectorAll(LF_STOPS)].filter((x) => x.offsetWidth) : [];
    all[Math.min(Math.max(nth, 0), all.length - 1)]?.focus({ preventScroll: true });
  };
}
async function lfRun(name, el, event) {
  const fn = LF_ACT[name];
  if (!fn) return;
  const place = event.type === "click" && !event.detail ? lfKeepPlace(el) : null;
  const out = fn(el, event);
  if (place) Promise.resolve(out).catch(() => {}).then(() => setTimeout(place, 60));
  if (!(out instanceof Promise)) return;
  const once = el.matches("[data-once]");
  if (once) el.disabled = true;
  try {
    await out;
  } catch (e) {
    fail(e);
  } finally {
    if (once) el.disabled = false;
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-lf]");
  if (b && b.closest(LF_ROOTS) && !b.disabled) lfRun(b.dataset.lf, b, e);
});
document.addEventListener("change", (e) => {
  const f = e.target.closest?.("[data-lfc]");
  if (f && f.closest(LF_ROOTS)) lfRun(f.dataset.lfc, f, e);
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.repeat || !e.target.matches?.("[data-lf][tabindex]") || !e.target.closest(LF_ROOTS))
    return;
  e.preventDefault();
  e.target.click();
});

/* ---------- dialogs ---------- */
/* Escape closes a dialog at once, unless something was typed that only its button saves: then it asks for a second press */
const lfTypedIn = new WeakMap();
document.addEventListener("input", (e) => {
  const d = e.target.closest?.("dialog");
  if (e.isTrusted && d?.querySelector(".pri, .add") && e.target.matches("textarea, input:not([type=checkbox]):not([type=search])"))
    lfTypedIn.set(d, e.target);
});
document.addEventListener(
  "cancel",
  (e) => {
    /* a form that was saved and drawn anew has other fields */
    if (!lfTypedIn.get(e.target)?.isConnected) return;
    e.preventDefault();
    lfTypedIn.delete(e.target);
    dlgErr(e.target.id, "Not saved yet. Press Escape again to close without saving.");
  },
  true,
);
document.addEventListener("close", (e) => lfTypedIn.delete(e.target), true);

function lfDlg(id, { title, sub = "", body = "", foot = "", cls = "" }) {
  let d = $(id);
  if (!d) {
    d = document.createElement("dialog");
    d.id = id;
    d.addEventListener("close", () => {
      lfPopClose();
      if (d.contains($("toast"))) document.body.append($("toast"));
    });
    document.body.append(d);
  }
  if (d.contains($("toast"))) document.body.append($("toast"));
  d.className = "lfDlg " + cls;
  d.setAttribute("aria-labelledby", id + "H");
  d.innerHTML = `<div class="lfDh"><div><h3 id="${id}H">${esc(title)}</h3>${sub ? `<p>${esc(sub)}</p>` : ""}</div><button type="button" class="lfX" data-lf="close" aria-label="Close">×</button></div><div class="lfDb">${body}</div>${
    foot ? `<div class="lfDf">${foot}</div>` : ""
  }`;
  lfTipHide();
  if (!d.open) d.showModal();
  return d;
}
LF_ACT.close = (b) => (b.closest("#lfPop") ? lfPopClose() : b.closest("dialog").close());
function lfAsk({ title, text, yes = "OK", danger = false }) {
  const d = lfDlg("lfAskDlg", {
    title,
    cls: "small",
    body: `<p class="lfAskT">${esc(text)}</p>`,
    foot: `<span class="lfSp"></span><button type="button" class="tb" data-lf="close">Cancel</button><button type="button" class="tb ${danger ? "dng" : "pri"}" data-lf="askYes">${esc(yes)}</button>`,
  });
  /* the browser reports a close a moment later: a question asked again at once must not take the answer of the last one */
  d.lfEnd?.(false);
  d.lfYes = false;
  return new Promise((done) => {
    const closed = () => d.open || d.lfEnd(d.lfYes);
    d.lfEnd = (yes) => {
      d.removeEventListener("close", closed);
      d.lfEnd = null;
      done(yes);
    };
    d.addEventListener("close", closed);
  });
}
LF_ACT.askYes = (b) => {
  const d = b.closest("dialog");
  d.lfYes = true;
  d.close();
};

/* ---------- popover ---------- */
let lfPopFor = null;
/* under the button, or above it near the lower edge; flush right where there is no room. k: the page is shown scaled */
function lfPopPlace(pop, r) {
  const own = pop.getBoundingClientRect(),
    k = own.width ? pop.offsetWidth / own.width : 1;
  const left = r.left + own.width > innerWidth - 40 ? r.right - own.width : r.left,
    top = r.bottom + own.height + 12 < innerHeight ? r.bottom + 5 : r.top - own.height - 5;
  pop.style.left = Math.max(8, left) * k + "px";
  pop.style.top = Math.max(8, top) * k + "px";
}
function lfPop(anchor, html, label = "") {
  const again = lfPopFor === anchor;
  lfPopClose();
  if (again) return null;
  const pop = document.createElement("div");
  pop.id = "lfPop";
  pop.setAttribute("role", "dialog");
  if (label) pop.setAttribute("aria-label", label);
  pop.innerHTML = html;
  (anchor.closest("dialog") || document.body).append(pop);
  lfPopFor = anchor;
  lfPopPlace(pop, anchor.getBoundingClientRect());
  lfTipHide();
  pop.querySelector("[autofocus],input,button")?.focus();
  return pop;
}
function lfPopClose() {
  const pop = $("lfPop"),
    inside = pop?.contains(document.activeElement),
    anchor = lfPopFor;
  lfPopFor = null;
  pop?.remove();
  if (inside && anchor?.isConnected) anchor.focus({ preventScroll: true });
}
document.addEventListener("pointerdown", (e) => {
  if (lfPopFor && !e.target.closest?.("#lfPop") && !lfPopFor.contains(e.target)) lfPopClose();
});
document.addEventListener(
  "keydown",
  (e) => {
    if (!lfPopFor) return;
    if (e.key === "Escape") {
      e.stopPropagation();
      e.preventDefault();
      lfPopClose();
    } else if (e.key === "Enter" && e.target.matches?.("#lfPop input")) {
      e.preventDefault();
      /* the date field takes its text on "change" */
      e.target.dispatchEvent(new Event("change", { bubbles: true }));
      $("lfPop")?.querySelector("[data-enter]")?.click();
    }
  },
  true,
);

/* ---------- tooltip ---------- */
function lfTipAt(text, x, y) {
  let t = $("lfTip");
  if (!t) {
    t = document.createElement("div");
    t.id = "lfTip";
    t.setAttribute("aria-hidden", "true");
    document.body.append(t);
  }
  if (t.textContent !== text) t.textContent = text;
  t.hidden = false;
  const own = t.getBoundingClientRect(),
    k = own.width ? t.offsetWidth / own.width : 1;
  t.style.left = Math.max(6, Math.min(x + 12, innerWidth - own.width - 6)) * k + "px";
  t.style.top = (y + own.height + 20 < innerHeight ? y + 16 : y - own.height - 8) * k + "px";
}
function lfTipHide() {
  if ($("lfTip")) $("lfTip").hidden = true;
}
document.addEventListener("pointermove", (e) => {
  if (e.target.closest?.(".lfCh")) return;
  const el = e.target.closest?.("[data-tip]");
  if (el && el.closest(LF_ROOTS)) lfTipAt(el.dataset.tip, e.clientX, e.clientY);
  else lfTipHide();
});
