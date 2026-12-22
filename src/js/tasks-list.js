/* fold a task's parts away (remembered per task on this device) */
let FOLD = new Set();
try {
  FOLD = new Set(JSON.parse(localStorage.getItem("todo-fold") || "[]"));
} catch (e) {}
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest?.("[data-fold]");
    if (!b) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const id = b.dataset.fold,
      on = !FOLD.has(id);
    on ? FOLD.add(id) : FOLD.delete(id);
    try {
      localStorage.setItem("todo-fold", JSON.stringify([...FOLD]));
    } catch (x) {}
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
  document.title = (over ? "(" + over + ") " : "") + APP_NAME;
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
  $("sum").innerHTML = M.map(
    ([v, l, t], i) =>
      `<${go ? 'button type="button" data-sumgo' : "span"} class="sm${l === "overdue" ? " red" : ""}" title="${esc(t)}${go ? " · open Tasks" : ""}"><b>${esc(v)}</b> ${esc(l)}</${go ? "button" : "span"}>`,
  ).join('<i class="smd">·</i>');
  $("cats").innerHTML = [["all", "All"], ...CATS.map((c) => [c, c])]
    .map(
      ([k, l]) =>
        `<button class="chip" type="button" data-cat="${k}" aria-pressed="${st.cat === k}">${k !== "all" ? `<span class="dot d-${k}"></span>` : ""}${l}</button>`,
    )
    .join("");
  slideInd($("cats"));
  $("views").innerHTML =
    VIEWS.map(
      ([k, l]) => `<button class="chip" type="button" data-view="${k}" aria-pressed="${st.view === k}">${l}</button>`,
    ).join("") +
    `<span class="segsep"></span><button class="chip" type="button" data-compact="1" aria-pressed="${listCompact()}" title="One line per task">Compact</button>`;
  slideInd($("views"));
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
function rowHtml(it, kids) {
  if (!Array.isArray(kids)) kids = null;
  const n = it.due && !it.done ? days(it.due) : 99;
  const dc = n < 0 ? "late" : n <= 1 ? "soon" : "";
  const meta = [`<span class="cat"><span class="dot d-${esc(it.cat)}"></span>${esc(it.cat)}</span>`];
  const dRel = (d) => {
    const k = ymd(d),
      m = days(k);
    return m === 0
      ? "today"
      : m === 1
        ? "tomorrow"
        : m === -1
          ? "yesterday"
          : WD[d.getDay()] +
            " " +
            d.getDate() +
            "." +
            (d.getMonth() + 1) +
            "." +
            (d.getFullYear() !== today().getFullYear() ? String(d.getFullYear()).slice(2) : "");
  };
  if (it.due) {
    const dd0 = parse(it.due);
    meta.push(
      `<span class="du ${dc}">${it.done ? "Due " + esc(dRel(dd0)) : n < 0 ? "Overdue · " + esc(dRel(dd0)) : "Due " + esc(dRel(dd0))}${it.time ? " " + esc(it.time) : ""}</span>`,
    );
    const dd = parse(it.due);
    meta.push(
      `<span class="duc ${dc}"><span class="dpre">Due </span>${n < 0 ? -n + " d late" : n === 0 ? "today" : n === 1 ? "tomorrow" : WD[dd.getDay()] + " " + dd.getDate() + "." + (dd.getMonth() + 1) + "."}</span>`,
    );
  }
  if (it.plan && it.plan.start) {
    {
      const a = parseDT(it.plan.start),
        b = parseDT(it.plan.end);
      meta.push(
        `<span class="planned">◷ ${it.due && ymd(a) === it.due ? "" : esc(dRel(a)) + " "}${hm(a)}–${hm(b)}</span>`,
      );
    }
    const pd = parseDT(it.plan.start);
    meta.push(`<span class="plc">Scheduled ${WD[pd.getDay()]} ${pd.getDate()}.${pd.getMonth() + 1}. ${hm(pd)}</span>`);
  }
  if (it.effort) meta.push(`<span class="ef">${esc(effTxt(+it.effort))}</span>`);
  const prg = progHtml(it);
  if (prg) meta.push(prg);
  if (tlUnplaced(it)) meta.push(`<span class="tag warn">${tlFmt(tlUnplaced(it))} to plan</span>`);
  if (it.repeat && REP[it.repeat]) meta.push(`<span class="tag">${REP[it.repeat]}</span>`);
  if (it.flexible) meta.push(`<span class="tag">flexible</span>`);
  if (!it.done && it.due && it.plan?.end) {
    const dl = it.time ? parseDT(it.due + "T" + it.time) : addDays(parse(it.due), 1),
      over = Math.round((parseDT(it.plan.end) - dl) / 6e4);
    if (over > 0)
      meta.push(
        `<button type="button" class="tag late tagb" data-plan="${esc(it.id)}" title="Move the block before the deadline">ends ${esc(over >= 1440 ? Math.round(over / 1440) + " d" : effTxt(over))} after deadline · Move</button>`,
      );
  }
  if (!it.done && !it.plan && it.planGone)
    meta.push(
      `<span class="tag warn" title="The linked block was deleted in Google Calendar">block removed in Google</span>`,
    );
  if (
    !it.done &&
    !it.plan &&
    !allSplit(it) &&
    it.due &&
    days(it.due) >= 0 &&
    days(it.due) <= 3 &&
    (!+it.effort || +it.effort >= 30)
  )
    meta.push(
      `<span class="tag warn">not scheduled · due in ${days(it.due) === 0 ? "0 days" : days(it.due) === 1 ? "1 day" : days(it.due) + " days"}</span>`,
    );
  const subs = liveSubs(it);
  const sd = subs.filter(subDone).length;
  if (subs.length)
    meta.push(
      `<button type="button" class="pcnt" data-fold="${esc(it.id)}" title="${FOLD.has(it.id) ? "Show parts" : "Hide parts"}">${sd}/${subs.length} ${subs.some((s) => s.child) ? "parts" : "done"}<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`,
    );
  const par = partOf(it);
  if (par) meta.push(`<span class="tag part" title="Part of ${esc(par.title)}">↳ ${esc(par.title)}</span>`);
  if (!it.done && !it.plan && subs.some((s) => s.child)) {
    const nx = openPartPlans(it)[0];
    if (nx) {
      const a = parseDT(nx.plan.start),
        b = parseDT(nx.plan.end);
      meta.push(`<span class="planned">◷ Next: ${esc(partName(nx))} · ${esc(dRel(a))} ${hm(a)}–${hm(b)}</span>`);
    }
    const left = kidDocs(it)
      .filter((k) => !k.done)
      .reduce((m, k) => m + (+k.effort || 0), 0);
    if (left && !+it.effort) meta.push(`<span class="ef">${esc(effTxt(left))} left</span>`);
  }
  const partLi = (s, i) => {
    const c = s.child ? items.get(s.child) : null;
    if (s.child && !c) return "";
    const dn = c ? !!c.done : !!s.d,
      key = c ? c.id : "sub:" + it.id + ":" + i;
    let when = "",
      late = false;
    if (c && !dn) {
      if (c.plan?.start) {
        const a = parseDT(c.plan.start),
          b = parseDT(c.plan.end);
        when = dRel(a) + " " + hm(a) + "–" + hm(b);
        late = !!(c.due && b > dlEnd(c));
      } else when = (c.effort ? effTxt(+c.effort) + " · " : "") + "not scheduled";
    }
    const act =
      c && !dn && !it.done
        ? `<button type="button" class="pact" data-plan="${esc(c.id)}">${c.plan ? "Reschedule" : "Schedule"}</button>`
        : "";
    const pg = c && !dn ? progHtml(c) : "";
    return `<li class="part${dn ? " done" : ""}${c ? " own" : ""}${!dn && partPick.get(it.id)?.has(key) ? " picked" : ""}"${c ? ` data-part="${esc(c.id)}"` : ""}${dn ? "" : ` data-pkey="${esc(key)}"`}><button class="pck" type="button" role="checkbox" aria-checked="${dn}" data-ck="${esc(key)}" title="${dn ? "Tap to undo" : "Hold to tick off"}" aria-label="${dn ? "Tap to undo" : "Hold to tick off"}: ${esc(s.t)}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle class="pr" cx="12" cy="12" r="10"/><path class="pm" d="M7 12.5l3.2 3.2L17 9"/></svg></button><span class="pmain"><span class="pt">${esc(s.t)}</span>${when ? `<span class="pw${late ? " late" : ""}">${esc(when)}${late ? " · after deadline" : ""}</span>` : ""}${pg}</span>${act}</li>`;
  };
  const subHtml = subs.length
    ? `<div class="prog"><button type="button" class="pfold" data-fold="${esc(it.id)}" aria-expanded="${!FOLD.has(it.id)}" title="${FOLD.has(it.id) ? "Show parts" : "Hide parts"}" aria-label="${FOLD.has(it.id) ? "Show parts" : "Hide parts"}"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button><i><b style="width:${Math.round((sd / subs.length) * 100)}%"></b></i>${sd} of ${subs.length} ${subs.some((s) => s.child) ? "parts" : "done"}</div><ol class="parts">${(
        it.subs || []
      )
        .map((s, i) => [s, i])
        .filter(([s]) => subs.includes(s))
        .sort((a, b) => subDone(b[0]) - subDone(a[0]) || a[1] - b[1])
        .map(([s, i]) => partLi(s, i))
        .join(
          "",
        )}</ol>${!it.done && subs.some((s) => !subDone(s)) && !it.plan ? `<div class="pbar"><button type="button" class="pact" data-sparts="${esc(it.id)}">Schedule parts …</button><span class="phint">or drag parts onto the calendar · Ctrl-click picks several</span></div>` : ""}`
    : "";
  return `<li class="item${it.done ? " done" : ""}${subs.length ? " hasparts" : ""}${subs.length && FOLD.has(it.id) ? " folded" : ""}" data-id="${esc(it.id)}">
<button class="ck" type="button" role="checkbox" aria-checked="${!!it.done}" aria-label="${it.done ? "Tap to mark not done" : "Hold or press Enter to finish"}: ${esc(it.title)}" title="Hold briefly, or press Enter" data-ck="${esc(it.id)}"><span><b>${it.done ? "✓ Done" : "Done"}</b></span></button>
<div><div class="body" data-open="${esc(it.id)}"><div class="t">${esc(it.title)}</div><div class="meta">${meta.join("")}</div>${it.note ? `<details class="nfold"><summary>Note</summary><div class="note">${esc(it.note)}</div></details>` : ""}</div>${subHtml}</div>
<div class="acts2"><button class="edit" type="button" data-open="${esc(it.id)}" aria-label="Edit: ${esc(it.title)}">Edit</button>${it.done || (!it.plan && allSplit(it)) ? "" : `<button class="plan" type="button" data-plan="${esc(it.id)}">${it.plan ? "Reschedule" : "Schedule"}</button>`}</div></li>`;
}
function slideInd(c) {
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
  const W = c.clientWidth,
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
} catch (e) {}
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
  } catch (x) {}
  const w = h.parentElement;
  w.classList.toggle("shut", !laterOpen);
  h.setAttribute("aria-expanded", String(laterOpen));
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
    e.style.maxHeight = Math.max(360, (innerHeight - t) * k - 14) + "px";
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
