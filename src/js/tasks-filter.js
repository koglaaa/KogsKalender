const BK = [
  ["over", "Overdue"],
  ["today", "Today"],
  ["week", "Next 7 days"],
  ["later", "Later"],
  ["none", "No deadline"],
  ["done", "Done"],
];
const FDEF = { sched: "any", due: "any", kind: "any" };
const FG = [
  [
    "sched",
    "Scheduled",
    [
      ["any", "Any"],
      ["yes", "Scheduled"],
      ["no", "Not scheduled"],
    ],
  ],
  ["cat", "Type", null],
  [
    "due",
    "Due date",
    [
      ["any", "Any"],
      ["over", "Overdue"],
      ["today", "Today"],
      ["week", "Next 7 days"],
      ["later", "Later"],
      ["none", "No deadline"],
    ],
  ],
  [
    "kind",
    "Kind",
    [
      ["any", "Any"],
      ["fixed", "Fixed deadline"],
      ["flex", "Flexible"],
      ["rep", "Repeating"],
    ],
  ],
];
const fv = (k) => (st.f && st.f[k]) || FDEF[k];
const fActive = () => ["sched", "due", "kind"].filter((k) => fv(k) !== "any").length + (st.cat !== "all" ? 1 : 0);
function fOK(it) {
  const s = fv("sched");
  if (s === "yes" && !it.plan) return false;
  if (s === "no" && it.plan) return false;
  const d = fv("due");
  if (d !== "any") {
    const b = it.due ? bucket({ ...it, done: false }) : "none";
    if (d === "week" ? !["today", "week"].includes(b) : b !== d) return false;
  }
  const k = fv("kind");
  if (k === "flex" && !it.flexible) return false;
  if (k === "fixed" && (it.flexible || !it.due)) return false;
  if (k === "rep" && !it.repeat) return false;
  return true;
}
function renderFilter() {
  const n = fActive();
  $("fCnt").hidden = !n;
  $("fCnt").textContent = n;
  $("fBtn").classList.toggle("on", !!n);
  const open = [...items.values()].filter(
    (it) => !it.done && (st.cat === "all" || it.cat === st.cat) && fOK(it),
  ).length;
  $("fPanel").innerHTML =
    FG.map(([k, l, opts]) => {
      const o = opts || [["all", "All"], ...CATS.map((c) => [c, c])];
      const cur = k === "cat" ? st.cat : fv(k);
      return `<fieldset class="fg"><legend>${l}</legend><div class="fopts">${o.map(([v, t]) => `<button type="button" class="fo${cur === v ? " on" : ""}" aria-pressed="${cur === v}" data-fk="${k}" data-fv="${v}">${k === "cat" && v !== "all" ? `<span class="dot d-${v}"></span>` : ""}${t}</button>`).join("")}</div></fieldset>`;
    }).join("") +
    `<div class="ffoot"><span>${open} open ${open === 1 ? "task" : "tasks"} match</span><button type="button" class="linkb" data-fclear ${n ? "" : "disabled"}>Clear all</button></div>`;
}
document.addEventListener("click", (e) => {
  const o = e.target.closest?.("[data-fk]");
  if (o) {
    e.preventDefault();
    const k = o.dataset.fk,
      v = o.dataset.fv;
    if (k === "cat") st.cat = v;
    else st.f = { ...FDEF, ...(st.f || {}), [k]: v };
    save();
    render();
    return;
  }
  if (e.target.closest?.("[data-fclear]")) {
    st.f = { ...FDEF };
    st.cat = "all";
    save();
    render();
    return;
  }
  const m = $("fMenu");
  if (m.open && !e.target.closest?.("#fMenu")) m.open = false;
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("fMenu").open) {
    $("fMenu").open = false;
    $("fBtn").focus();
  }
});
function visible() {
  const q = st.q.trim().toLowerCase();
  return [...items.values()].filter((it) => {
    if (st.cat !== "all" && it.cat !== st.cat) return false;
    if (!it.done && !fOK(it)) return false;
    if (
      q &&
      !((it.title || "") + " " + (it.note || "") + " " + (it.subs || []).map((s) => s.t).join(" "))
        .toLowerCase()
        .includes(q)
    )
      return false;
    const b = bucket(it);
    if (isPhone() && st.q.trim()) return true;
    if (st.view === "open") return b !== "done";
    if (st.view === "done") return b === "done";
    if (st.view === "week") return ["over", "today", "week"].includes(b);
    return true;
  });
}
function cmp(a, b) {
  if (a.done && b.done) return (b.doneAt || 0) - (a.doneAt || 0);
  const ka = (a.due || "9999") + (a.time || "99"),
    kb = (b.due || "9999") + (b.time || "99");
  return ka < kb ? -1 : ka > kb ? 1 : (a.created || 0) - (b.created || 0);
}

/* one order everywhere: next block first, then deadline (same as the widget) */
function workKey(it) {
  const ks = [it, ...(typeof kidDocs === "function" ? kidDocs(it) : [])]
    .filter((x) => !x.done && x.plan?.start)
    .map((x) => x.plan.start)
    .sort();
  return ks[0] || (it.due || "9999-12-31") + "T" + (it.time || "23:59");
}
function cmpWork(a, b) {
  if (a.done || b.done) return cmp(a, b);
  const ka = workKey(a),
    kb = workKey(b);
  return ka < kb ? -1 : ka > kb ? 1 : cmp(a, b);
}
