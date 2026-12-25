/* The parts of a task are folded to their count; the tasks opened by hand are remembered on this device */
let OPENED = new Set();
try {
  OPENED = new Set(JSON.parse(localStorage.getItem("todo-parts-open") || "[]"));
} catch {
  /* nothing stored (storage blocked or not readable): all stay folded */
}
const isFolded = (it) => !OPENED.has(it.id);
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest?.("[data-fold]");
    if (!b) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const id = b.dataset.fold,
      on = OPENED.has(id);
    on ? OPENED.delete(id) : OPENED.add(id);
    try {
      localStorage.setItem("todo-parts-open", JSON.stringify([...OPENED]));
    } catch {
      /* not remembered on this device: nothing else is lost */
    }
    document.querySelectorAll(`li.item[data-id="${CSS.escape(id)}"]`).forEach((li) => {
      li.classList.toggle("folded", on);
      li.querySelectorAll("[data-fold]").forEach((f) => {
        f.setAttribute("aria-expanded", String(!on));
        f.title = on ? "Show parts" : "Hide parts";
      });
    });
  },
  true,
);
/* one definition of "estimate" for header, lists and desk: own effort, else sum of open parts' effort; 0 = unknown */
function estOf(it) {
  const kids = kidDocs(it);
  if (kids.length) {
    const o = kids.filter((k) => !k.done);
    if (!o.length) return +it.effort || 0;
    let m = 0;
    for (const k of o) {
      if (!+k.effort) return 0;
      m += +k.effort;
    }
    return m;
  }
  return +it.effort || 0;
}
function estSum(l) {
  let m = 0,
    u = 0;
  for (const it of l) {
    const e = estOf(it);
    e ? (m += e) : u++;
  }
  return { m, u };
}
function estLbl(l) {
  const { m, u } = estSum(l);
  return (m ? effTxt(m) + " estimated" : "") + (u ? (m ? " · " : "") + u + " without estimate" : "");
}
function renderTop() {
  const open = [...items.values()].filter((i) => !i.done && !isPart(i));
  const over = open.filter((i) => i.due && days(i.due) < 0).length;
  const wk = open.filter((i) => i.due && days(i.due) <= 7),
    E = estSum(wk);
  document.title = (over ? "(" + over + ") " : "") + wsTitle();
  const M = [
    [
      open.length,
      open.length === 1 ? "open task" : "open tasks",
      "All open tasks, every category (parts count with their task)",
    ],
    [
      wk.length,
      isPhone() ? "due this week" : "due within 7 days",
      "Open tasks with a deadline in the next 7 days, overdue included",
    ],
  ];
  if (E.m) M.push([effTxt(E.m), "estimated", "Sum of the estimates of the tasks due within 7 days"]);
  if (E.u) M.push([E.u, "without estimate", "Tasks due within 7 days that have no estimate yet"]);
  if (over) M.push([over, "overdue", "Open tasks past their deadline"]);
  const go = !isPhone();
  const sum = M.map(
    ([v, l, t]) =>
      `<${go ? 'button type="button" data-sumgo' : "span"} class="sm${l === "overdue" ? " red" : ""}" title="${esc(t)}${go ? " · open Tasks" : ""}"><b>${esc(v)}</b> ${esc(l)}</${go ? "button" : "span"}>`,
  ).join('<i class="smd">·</i>');
  lfHtml($("sum"), sum);
  const cats = [["all", "All"], ...CATS.map((c) => [c, c])]
    .map(
      ([k, l]) =>
        `<button class="chip" type="button" data-cat="${k}" aria-pressed="${st.cat === k}">${k !== "all" ? `<span class="dot d-${k}"></span>` : ""}${l}</button>`,
    )
    .join("");
  segDraw($("cats"), cats);
  const views =
    VIEWS.map(
      ([k, l]) => `<button class="chip" type="button" data-view="${k}" aria-pressed="${st.view === k}">${l}</button>`,
    ).join("") +
    (isPhone()
      ? `<span class="segsep"></span><button class="chip" type="button" data-compact="1" aria-pressed="${listCompact()}" title="One line per task">Compact</button>`
      : "");
  segDraw($("views"), views);
  renderFilter();
}
/* parts: a task can be split into parts (own tasks with parent=id, linked from the parent's subtasks) */
var partPick = new Map(),
  pickHint = false;
function rowsHtml(list) {
  return list
    .filter((it) => !isPart(it))
    .map((it) => rowHtml(it))
    .join("");
}
const kidDocs = (it) =>
  (Array.isArray(it?.subs) ? it.subs : [])
    .filter((s) => s.child)
    .map((s) => items.get(s.child))
    .filter(Boolean);
function isPart(it) {
  if (!it || !it.parent) return false;
  const p = items.get(it.parent);
  return !!(p && Array.isArray(p.subs) && p.subs.some((s) => s.child === it.id));
}
const partOf = (it) => (isPart(it) ? items.get(it.parent) : null);
const partName = (it) => {
  const p = partOf(it);
  return p ? p.subs.find((s) => s.child === it.id)?.t || it.title : it.title;
};
const openPartPlans = (it) =>
  kidDocs(it)
    .filter((k) => !k.done && k.plan?.start)
    .sort((a, b) => (a.plan.start < b.plan.start ? -1 : 1));
const subDone = (s) => (s.child ? !!items.get(s.child)?.done : !!s.d);
/* subs without the lines whose part task no longer exists (old data); viewing never rewrites them */
const liveSubs = (it) => (Array.isArray(it?.subs) ? it.subs : []).filter((s) => !s.child || items.has(s.child));
const allSplit = (it) => {
  const l = liveSubs(it);
  return l.length > 0 && l.every((s) => s.child || s.d);
};
/* new buttons, and the mark behind the pressed one. Nothing is touched while text and width are the same */
function segDraw(c, html) {
  if (lfHtml(c, html) || c.clientWidth !== c._w) slideInd(c);
}
function slideInd(c) {
  c._w = c.clientWidth;
  const on = c.querySelector(".chip[aria-pressed=true]:not([data-compact])");
  if (!on) {
    c._p = null;
    return;
  }
  c.classList.add("glide");
  c.querySelectorAll(":scope>.ind").forEach((x) => x.remove());
  const ind = document.createElement("i");
  ind.className = "ind";
  c.prepend(ind);
  const W = c._w,
    t = { l: on.offsetLeft, r: W - on.offsetLeft - on.offsetWidth, t: on.offsetTop, h: on.offsetHeight },
    p = c._p,
    now = performance.now();
  c._p = t;
  Object.assign(ind.style, { left: t.l + "px", right: t.r + "px", top: t.t + "px", height: t.h + "px" });
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let mv = c._mv;
  if (p && p.t === t.t && (p.l !== t.l || p.r !== t.r)) {
    const right = t.l > p.l,
      lead = { dur: 300, delay: 0, ease: "cubic-bezier(.22,1,.36,1)" },
      trail = { dur: 420, delay: 70, ease: "cubic-bezier(.34,1.32,.64,1)" };
    mv = c._mv = { t0: now, from: p, to: t, L: right ? trail : lead, R: right ? lead : trail };
  } else if (!(mv && now - mv.t0 < 520 && mv.to.l === t.l && mv.to.r === t.r)) return;
  const el = now - mv.t0;
  const a1 = ind.animate([{ left: mv.from.l + "px" }, { left: t.l + "px" }], {
    duration: mv.L.dur,
    delay: mv.L.delay,
    easing: mv.L.ease,
    fill: "backwards",
  });
  const a2 = ind.animate([{ right: mv.from.r + "px" }, { right: t.r + "px" }], {
    duration: mv.R.dur,
    delay: mv.R.delay,
    easing: mv.R.ease,
    fill: "backwards",
  });
  a1.currentTime = el;
  a2.currentTime = el;
}
const listCompact = () => st.compact ?? isPhone();
const VWS = [
  ["list", "Lines"],
  ["inbox", "Inbox"],
  ["detail", "Cards"],
];
const VWDEF = { today: "detail", soon: "inbox", later: "list" };
const vw = (k) => (st.vw && VWS.some((v) => v[0] === st.vw[k]) ? st.vw[k] : VWDEF[k]);
const vwCls = (k) => ({ list: "cmp one", inbox: "cmp", detail: "" })[vw(k)];
let needRender = false;
const toggling = new Set();
let laterOpen = false;
try {
  laterOpen = localStorage.getItem("todo-later") === "1";
} catch {
  /* no stored state of "Later" (storage blocked or not readable): the default stays */
}
document.addEventListener("click", (e) => {
  if (e.target.closest?.("[data-alltasks]")) {
    if (st.view === "done") st.view = "open";
    setTab("aufgaben");
    return;
  }
  const h = e.target.closest?.(".laterw>h2");
  if (!h) return;
  laterOpen = !laterOpen;
  try {
    localStorage.setItem("todo-later", laterOpen ? "1" : "0");
  } catch {
    /* not remembered on this device: nothing else is lost */
  }
  const w = h.parentElement;
  w.classList.toggle("shut", !laterOpen);
  h.querySelector("[data-later]")?.setAttribute("aria-expanded", String(laterOpen));
});
document.addEventListener("keydown", (e) => {
  if (!e.target.matches?.("[data-later]") || !["Enter", " "].includes(e.key)) return;
  e.preventDefault();
  if (!e.repeat) e.target.click();
});
function fitOv() {
  const w = document.querySelector("#plan .pwrap.ov");
  if (!w) return;
  const g = w.querySelector(":scope>.pgrid"),
    o = w.querySelector(":scope>.oside");
  if (!matchMedia("(min-width:1001px)").matches || !g || !o) {
    [g, o].forEach((e) => e && e.style.removeProperty("max-height"));
    return;
  }
  const r = g.getBoundingClientRect(),
    k = g.offsetHeight && r.height ? g.offsetHeight / r.height : 1;
  const fit = (e) => {
    const t = e.getBoundingClientRect().top + scrollY;
    e.style.maxHeight = Math.max(360, (fitBottom() + scrollY - t) * k) + "px";
  };
  fit(g);
  fit(o);
  w.style.setProperty("--ovtop", "12px");
}
addEventListener("resize", () => fitOv());
let vwOpen = false;
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest?.("[data-vwk]");
    if (b) {
      e.stopPropagation();
      st.vw = { ...VWDEF, ...(st.vw || {}), [b.dataset.vwk]: b.dataset.vwv };
      vwOpen = true;
      save();
      render();
      return;
    }
    const m = document.querySelector("#plan .vwm");
    if (m && m.open && !e.target.closest?.(".vwm")) {
      m.open = false;
      vwOpen = false;
    }
  },
  true,
);
document.addEventListener(
  "toggle",
  (e) => {
    if (e.target.classList?.contains("vwm")) vwOpen = e.target.open;
  },
  true,
);
document.addEventListener(
  "click",
  (e) => {
    if (e.target.closest?.(".nfold")) e.stopPropagation();
  },
  true,
);
