/* ---- Water: how much was drunk today, the same on Today and in Morrow Table ----
   Stored with the goals (life-store.js): one document a month, `_lh_yyyy-mm`, with a field for each glass:
     w_<id>: {d: day, at: ms, ml}     null when it was taken back
   The target stands in the settings of the workspace: _ws.water (ml).
     hwDay(d) → {ml, list}     hwAdd(ml)     hwDrop(id)     hwTarget()
   A day is a local date, so a new one begins at midnight by itself and the ones before stay as they are.
   Morrow Table has no storage for it: it is told with every plan (wtMore) and asks with the op "water". */
const HW_TARGET = 2500;
const HW_MAX = 5000;
const hwTarget = () => {
  const ml = +wsSet().water;
  return ml >= 250 && ml <= 10000 ? ml : HW_TARGET;
};
const hwDoc = (d) => "_lh_" + d.slice(0, 7);
function hwDay(d = lfToday()) {
  const list = Object.entries(lfDoc(hwDoc(d)) || {})
    .filter(([k, x]) => k.startsWith("w_") && x?.d === d && x.ml > 0)
    .map(([k, x]) => ({ id: k.slice(2), at: x.at, ml: x.ml }))
    .sort((a, b) => a.at - b.at);
  return { ml: lfSum(list.map((x) => x.ml)), list };
}
const hwL = (ml) => (ml / 1000).toFixed(2);
async function hwAdd(ml) {
  const n = Math.round(+ml);
  if (!(n > 0 && n <= HW_MAX)) {
    toast(`Enter an amount from 1 to ${HW_MAX} ml.`);
    return false;
  }
  const d = lfToday();
  const r = await lfSaveDoc(hwDoc(d), { ["w_" + lfNewId()]: { d, at: Date.now(), ml: n } });
  return lfDid(r, `${n} ml of water added`);
}
async function hwDrop(id) {
  const x = hwDay().list.find((y) => y.id === id);
  if (!x) return false;
  return lfDid(await lfSaveDoc(hwDoc(lfToday()), { ["w_" + id]: null }), `${x.ml} ml taken off again`);
}
async function hwSetTarget(ml) {
  const n = Math.round(+ml);
  if (!(n >= 250 && n <= 10000)) {
    toast("Enter a target from 250 to 10,000 ml.");
    return false;
  }
  const done = await wsSave({ water: n });
  if (done) lfDraw();
  return done;
}

/* ---------- on Today ---------- */
function hwCardHtml() {
  const { ml } = hwDay(),
    goal = hwTarget(),
    full = ml >= goal;
  return `<section class="pn hm hmWater${full ? " full" : ""}" id="hmWater" aria-label="Water"><button type="button" class="hmT" data-lf="hwOpen" title="Amounts, corrections and your target"><b>Water</b><span aria-hidden="true">›</span></button><span class="hwN"><b>${hwL(ml)}</b> / ${hwL(goal)} L</span><span class="hwB" role="progressbar" aria-label="Water today" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${Math.min(ml, goal)}"><i style="width:${lfPct(ml / goal)}%"></i></span><button type="button" class="tb" data-once data-lf="hwAdd" data-ml="250" aria-label="Add 250 millilitres">+250 ml</button></section>`;
}
function hwPopHtml() {
  const { ml, list } = hwDay();
  const rows = list
    .map((x) => `<li><span>${lfTime(x.at)}</span><b>${x.ml} ml</b><button type="button" class="lfX" data-once data-lf="hwDrop" data-id="${esc(x.id)}" aria-label="Remove ${x.ml} ml of ${lfTime(x.at)}" title="Remove">×</button></li>`)
    .reverse()
    .join("");
  return `<h4>Water today, ${hwL(ml)} of ${hwL(hwTarget())} L</h4><div class="hwAct"><button type="button" class="tb" data-once data-lf="hwAdd" data-ml="250">+250 ml</button><button type="button" class="tb" data-once data-lf="hwAdd" data-ml="500">+500 ml</button></div><div class="hwAct"><label>Other amount<input type="number" id="hwOwn" min="1" max="${HW_MAX}" step="50" inputmode="numeric" placeholder="ml"></label><button type="button" class="tb" data-enter data-once data-lf="hwOwn">Add</button></div>${rows ? `<ul class="hwLs">${rows}</ul>` : `<p class="lfAskT">Nothing yet today.</p>`}<div class="hwAct"><label>Target a day<input type="number" id="hwGoal" min="250" max="10000" step="250" inputmode="numeric" value="${hwTarget()}"></label><button type="button" class="tb" data-once data-lf="hwGoal">Save</button></div>`;
}
LF_ACT.hwOpen = (b) => lfPop(b, hwPopHtml(), "Water");
/* the popover shows what was just changed in it */
function hwPopDraw() {
  const pop = $("lfPop");
  if (pop?.querySelector("#hwGoal")) pop.innerHTML = hwPopHtml();
}
const hwThen = async (work) => {
  if (await work) hwPopDraw();
};
LF_ACT.hwAdd = (b) => hwThen(hwAdd(b.dataset.ml));
LF_ACT.hwOwn = () => hwThen(hwAdd($("hwOwn").value));
LF_ACT.hwDrop = (b) => hwThen(hwDrop(b.dataset.id));
LF_ACT.hwGoal = async () => {
  if (await hwSetTarget($("hwGoal").value)) lfPopClose();
};

/* ---------- in Morrow Table ---------- */
const hwState = () => ({ target: hwTarget(), ...hwDay() });
const hwFromTable = (x = {}) => (x.drop ? hwDrop(String(x.drop)) : x.target ? hwSetTarget(x.target) : hwAdd(x.ml));
