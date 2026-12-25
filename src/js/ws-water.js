/* ---- Water: how much was drunk today, the same on Today and in Morrow Table ----
   Stored with the goals (life-store.js): one document a month, `_lh_yyyy-mm`, with a field for each glass:
     w_<id>: {d: day, at: ms, ml}     null when it was taken back
   The target stands in the settings of the workspace: _ws.water (ml).
     hwDay(d) → {ml, list}     hwAdd(ml)     hwDrop(id)     hwTarget()
   A day is a local date, so a new one begins at midnight by itself and the ones before stay as they are.
   Morrow Table has no storage for it: it is told with every plan (wtMore) and asks with the op "water". */
const HW_TARGET = 2000;
const HW_MAX = 5000;
const hwTarget = () => {
  const ml = +wsSet().water;
  return ml >= 250 && ml <= 10000 ? ml : HW_TARGET;
};
const hwDoc = (d) => "_lh_" + d.slice(0, 7);
/* what was clicked on Today and is not stored yet: field → glass, or null when it was taken back */
const hwOwn = new Map();
function hwDay(d = lfToday()) {
  const list = Object.entries({ ...lfDoc(hwDoc(d)), ...Object.fromEntries(hwOwn) })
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

/* ---------- on Today: the foot of the card of Morrow Table ----------
   Two glasses, a small one and a large one, and a way back. Amounts of one's own and the target are set in Morrow Table */
const HW_GLASS = { 250: ["Small glass", "M7.500 9h9l-1 11.500h-7z", "M8.150 14h7.700l-.550 6h-6.600z", 28], 500: ["Large glass", "M6 2.500h12l-1.500 18.500h-9z", "M6.700 9.500h10.600l-.950 11h-8.700z", 34] };
const hwGlass = (ml) => {
  const [name, glass, water, size] = HW_GLASS[ml];
  return `<button type="button" class="hwG" data-lf="hwAdd" data-ml="${ml}" title="${name}, ${ml} ml" aria-label="Add a ${name.toLowerCase()}, ${ml} millilitres"><svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path class="w" d="${water}"/><path class="g" d="${glass}"/></svg></button>`;
};
/* the markup never changes, so the card is not drawn again for a glass: hwPaint() sets the figures in it */
const hwFootHtml = () =>
  `<div class="hwF" id="hmWater" role="group" aria-label="Water"><div class="hwL"><span class="hwN"><b></b><span></span></span><span class="hwOkT" title="Target reached">${hmI("check", 14)}<span class="vh">Target reached</span></span></div><span class="hwB" role="progressbar" aria-label="Water today" aria-valuemin="0"><i></i></span><span class="hwBs"><button type="button" class="hwU" data-lf="hwUndo" aria-label="Take the last glass back">${hmI("back", 15)}</button>${hwGlass(250)}${hwGlass(500)}</span></div>`;
function hwPaint() {
  const box = $("hmWater");
  if (!box) return;
  const { ml, list } = hwDay(),
    goal = hwTarget(),
    last = list.at(-1),
    part = (sel) => box.querySelector(sel),
    undo = part(".hwU");
  /* the first figures of a page stand there at once; later ones move */
  if (!box.dataset.on) requestAnimationFrame(() => (box.dataset.on = "1"));
  box.classList.toggle("full", ml >= goal);
  part(".hwN b").textContent = hwL(ml);
  part(".hwN span").textContent = ` / ${hwL(goal)} L`;
  part(".hwB i").style.width = lfPct(ml / goal) + "%";
  part(".hwB").setAttribute("aria-valuemax", goal);
  part(".hwB").setAttribute("aria-valuenow", Math.min(ml, goal));
  /* it keeps the focus of the keyboard, therefore not "disabled" */
  undo.setAttribute("aria-disabled", !last);
  undo.title = last ? `Take the last ${last.ml} ml back` : "Nothing to take back";
}
/* shown at once, stored one after the other; no message, because the figure and the way back stand next to it */
let hwQueue = Promise.resolve();
function hwClick(field, x) {
  const doc = hwDoc(lfToday());
  hwOwn.set(field, x);
  hwPaint();
  hwQueue = hwQueue.then(async () => {
    /* false: the store has said why. The figure goes back to what is stored */
    await lfSaveDoc(doc, { [field]: x }).catch(fail);
    if (hwOwn.get(field) === x) hwOwn.delete(field);
    hwPaint();
  });
}
LF_ACT.hwAdd = (b) => {
  const ml = +b.dataset.ml;
  hwClick("w_" + lfNewId(), { d: lfToday(), at: Date.now(), ml });
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const water = b.querySelector(".w");
  for (const a of water.getAnimations()) a.cancel();
  water.animate([{ transform: "scaleY(1)" }, { transform: "scaleY(0)", offset: 0.45 }, { transform: "scaleY(1)" }], { duration: 620, easing: "ease-in-out" });
};
LF_ACT.hwUndo = () => {
  const last = hwDay().list.at(-1);
  if (last) hwClick("w_" + last.id, null);
};

/* ---------- in Morrow Table ---------- */
const hwState = () => ({ target: hwTarget(), ...hwDay() });
const hwFromTable = (x = {}) => (x.drop ? hwDrop(String(x.drop)) : x.target ? hwSetTarget(x.target) : hwAdd(x.ml));
