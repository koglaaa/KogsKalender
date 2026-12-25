/* ---- What comparable work took: one quiet line under Effort in the task form ----
   Comparable means finished, with logged time, and the same title without its numbers: "Grade ICA 2" and "Grade ICA 3",
   so everything made from one template as well. The line only informs; the effort changes with "Use" and never by itself. */
/*TE-CORE-START*/
const TE_MIN_CASES = 3;
/* the newest ones count: how long something takes changes with time */
const TE_MAX_CASES = 10;
/* a title without numbers, dates and signs, to compare with; "" when too little is left */
function teKey(title) {
  const words = String(title || "")
    .toLowerCase()
    .replace(/\(copy\)/g, " ")
    .replace(/\d+(?:st|nd|rd|th)?/g, " ")
    .match(/\p{L}+/gu);
  const key = (words || []).join(" ");
  return key.length < 3 ? "" : key;
}
const teMedian = (list) => {
  const l = [...list].sort((a, b) => a - b),
    m = l.length >> 1;
  return l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2;
};
/* to five minutes, as an estimate is given */
const teRound = (min) => Math.max(5, Math.round(min / 5) * 5);
/* cases: [{id, title, at, worked, planned}] of finished tasks, minutes; planned 0 = had no estimate.
   {min, planned, n, cases (newest first)} or null with fewer than three */
function teUsual(title, cases) {
  const key = teKey(title);
  if (!key) return null;
  const same = cases
    .filter((c) => c.worked > 0 && teKey(c.title) === key)
    .sort((a, b) => b.at - a.at)
    .slice(0, TE_MAX_CASES);
  if (same.length < TE_MIN_CASES) return null;
  const planned = same.map((c) => c.planned).filter((p) => p > 0);
  return {
    min: teRound(teMedian(same.map((c) => c.worked))),
    planned: planned.length ? teRound(teMedian(planned)) : 0,
    n: same.length,
    cases: same,
  };
}
/*TE-CORE-END*/
/* the finished tasks except this one. A task with parts took what it and its parts took together */
function teCases(exceptId) {
  const out = [];
  for (const it of items.values()) {
    if (!it.done || it.id === exceptId) continue;
    const kids = kidDocs(it),
      sum = (f) => kids.reduce((m, k) => m + f(k), f(it));
    out.push({
      id: it.id,
      title: it.title || "",
      at: it.doneAt || 0,
      worked: sum((x) => tlSum(tlTaskEntries(x.id))),
      planned: +it.effort || kids.reduce((m, k) => m + (+k.effort || 0), 0),
    });
  }
  return out;
}
let teList = [],
  teShown = null;
function teCaseHtml(c) {
  const when = c.at ? dshort(new Date(c.at)) : "";
  return `<li><span>${esc(c.title)}</span><small>${esc(when)}</small><b>${effTxt(c.worked)}</b><small>${c.planned ? effTxt(c.planned) + " planned" : "no estimate"}</small></li>`;
}
/* the line for the title as it is typed now */
function tePaint() {
  const u = teUsual($("fTitle").value, teList),
    taken = !!u && +$("fEff").value === u.min;
  teShown = u;
  $("fUsualT").textContent = u
    ? `Usually ${effTxt(u.min)} (median of ${u.n} finished${u.planned ? ", " + effTxt(u.planned) + " planned" : ""})`
    : "";
  $("fUsualUse").textContent = u ? "Use " + effTxt(u.min) : "";
  $("fUsualUse").hidden = !u || taken;
  $("fUsualWhy").hidden = !u;
  if (!u) teWhy(false);
  else if (!$("fUsualL").hidden) teWhy(true);
}
function teWhy(on) {
  $("fUsualWhy").setAttribute("aria-expanded", String(on));
  $("fUsualL").hidden = !on;
  $("fUsualL").innerHTML = on ? teShown.cases.map(teCaseHtml).join("") : "";
}
/* called when the form opens. The line keeps its place while typing as soon as any work of yours could fill it */
function teOpen(it) {
  teList = it?.done ? [] : teCases(it?.id);
  const count = new Map();
  for (const c of teList) if (c.worked > 0 && teKey(c.title)) count.set(teKey(c.title), (count.get(teKey(c.title)) || 0) + 1);
  $("fUsual").hidden = ![...count.values()].some((n) => n >= TE_MIN_CASES);
  teWhy(false);
  tePaint();
}
$("fTitle").addEventListener("input", tePaint);
$("fEff").addEventListener("change", tePaint);
$("fUsualWhy").addEventListener("click", () => teWhy($("fUsualL").hidden));
$("fUsualUse").addEventListener("click", () => {
  if (!teShown) return;
  fEffortOptions(teShown.min);
  $("fEff").dispatchEvent(new Event("change", { bubbles: true }));
  $("fEff").focus();
});
