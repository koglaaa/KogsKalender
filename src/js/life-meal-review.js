/* ---- Plan my meals: "Finish & review", three steps before anything is saved ----

     eat    when each meal is cooked and eaten, for how many, and what is still open
     prep   what is cooked ahead, when, how many portions, and for which meals
     do     what Morrow does with it: the plan, the shopping list, each kind of calendar entry on its own
   Everything here changes the same draft as the week. "Apply weekly plan" (LF_ACT.mgSave) is the only thing that saves. */
const MR_STEPS = [
  ["eat", "Cooking & eating"],
  ["prep", "Meal preparation"],
  ["do", "Shopping & calendar"],
];
const mrAt = (d = mg.d) => Math.max(0, MR_STEPS.findIndex(([id]) => id === d.rev));
function mrPanel() {
  const { d } = mg,
    at = mrAt(d),
    steps = `<ol class="maP mrS">${MR_STEPS.map(([id, label], i) => `<li class="${i < at ? "done" : ""}${i === at ? "now" : ""}"${i === at ? ' aria-current="step"' : ""}><button type="button" data-lf="mrGo" data-v="${id}">${i + 1}. ${esc(label)}</button></li>`).join("")}</ol>`;
  const warn = mg.warn?.length ? `<ul class="mgWarn" role="alert">${mg.warn.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
  return lfPanel("mrP", {
    title: "Review your week",
    sub: "Nothing is saved yet",
    body: `${steps}<div class="mrB" data-keep="mrB${d.rev}">${warn}${[mrEat, mrPrep, mrDo][at](d)}</div>`,
    cls: "lfGrow mrP",
    flush: true,
  });
}
function mrBarHtml(d) {
  const at = mrAt(d),
    busy = !!mg.run,
    off = busy ? " disabled" : "";
  const go =
    at < 2
      ? `<button type="button" class="tb pri" data-lf="mrGo" data-v="${MR_STEPS[at + 1][0]}">Continue: ${esc(MR_STEPS[at + 1][1])}</button>`
      : `<button type="button" class="tb pri" data-lf="mgSave"${busy || !mrAny(d) ? " disabled" : ""}>${busy ? esc(mg.run) : mg.warn ? "Apply anyway" : "Apply weekly plan"}</button>`;
  return `<button type="button" class="tb" data-lf="mgBack"${off}>Back to planning</button>${go}`;
}
const mrAny = (d) => Object.keys(d.plan).length + d.extras.length > 0;
LF_ACT.mrGo = (b) => {
  if (mg.run) return;
  mgDo((d) => (d.rev = b.dataset.v), { quiet: true });
};
const mrRecipe = (m) => mgRecipes().find((r) => r.id === m?.recipe);

/* ---------- what is in the way ---------- */
/* a fixed entry of the calendar at that time */
function mrClash(s, e, known = mrFixed()) {
  const hit = known.find((x) => x.s < e && x.e > s);
  return hit ? `${mpClean(hit.name)}, ${lwHm(hit.s)}–${lwHm(hit.e)}` : "";
}
const mrFixed = () => mgEvents().events.filter((x) => x.kind === "event" && !x.free && x.e - x.s < 864e5);

/* ---------- 1. cooking and eating ---------- */
const mrMain = (d) =>
  Object.keys(d.plan)
    .filter((k) => !mpLight(k))
    .sort(mpByDay);
/* minutes from the start of cooking to the table; warming up for what is ready */
function mrMin(m) {
  if (m.min > 0) return m.min;
  if (m.start && m.serve) return Math.round((m.serve - m.start) / LW_MIN);
  return mpTimes(mrRecipe(m) || {}, mgPrefs(), m.kind === "fresh" ? "fresh" : "left").total;
}
const mrServe = (k, m) => m.serve || lwAt(mpDayOf(k), mpOccOf(k) === "lunch" ? 750 : mgPrefs().from * 60 + 30);
function mrRow(d, k, known) {
  const m = d.plan[k],
    e = esc(k),
    serve = mrServe(k, m),
    min = mrMin(m),
    start = serve - min * LW_MIN,
    packed = mgWhere(k, d) === "packed",
    clash = packed ? "" : mrClash(m.kind === "fresh" ? start : serve, serve + 15 * LW_MIN, known),
    say = m.bad ? m.no || "does not fit the time at home" : m.tier === 2 ? `later than ${lwHm(lwAt(mpDayOf(k), mgPrefs().to * 60))}` : clash ? "at the same time as " + clash : "";
  const time = (f, v, label) => `<input type="time" class="lmvIn mrTi" step="300" data-lfc="mrTime" data-slot="${e}" data-f="${f}" value="${lwHm(v)}" aria-label="${label}, ${esc(lmvSlotName(k))}">`;
  const when = m.kind === "fresh"
      ? `<span class="mrT">${time("start", start, "Start cooking")}<span class="mrMn"><input type="number" class="lmvIn" min="5" max="400" step="5" data-lfc="mrTime" data-slot="${e}" data-f="min" value="${min}" aria-label="Minutes of cooking, ${esc(lmvSlotName(k))}"> min</span><em title="Ready and on the table">eat ${lwHm(serve)}</em></span>`
      : `<span class="mrT left"><span>${esc(mgCap(mgMealText(k, m)))}</span><span class="mrE">eat ${time("serve", serve, "Time to eat")}</span></span>`;
  return `<li${say ? ' class="warn"' : ""}><span class="mrN"><b>${esc(lmvMealTitle(m.name, m))}</b><small>${esc(mpOccOf(k) === "dinner" ? "Dinner" : "Lunch")}${mgPpl(d, k) > 1 ? ` · ${mgPpl(d, k)} people` : ""}${packed ? " · take along" : ""}</small>${say ? `<small class="lmvWarn">${esc(mgCap(say))}</small>` : ""}</span>${when}<button type="button" class="tb mrMore" data-lf="mgMeal1" data-slot="${e}" aria-label="More for ${esc(lmvSlotName(k))}" title="People, recipe, another day, training">⋯</button></li>`;
}
function mrEat(d) {
  const known = mrFixed(),
    keys = mrMain(d),
    days = [...new Set(keys.map(mpDayOf))],
    light = MS_MEALS.filter((m) => mpLight("0000-00-00." + m))
      .map((m) => [m, Object.keys(d.plan).filter((k) => mpOccOf(k) === m).sort()])
      .filter(([, list]) => list.length);
  const open = d.open.length
    ? `<section class="mrO"><h3>${lfCount(d.open.length, "meals")} without a recipe</h3><ul>${d.open
        .map((x) => `<li><span><b>${esc(lmvSlotName(x.key))}</b>${x.why ? `<small>${esc(mgCap(x.why))}</small>` : ""}</span><button type="button" class="tb" data-lf="mgPick" data-slot="${esc(x.key)}">Choose</button><button type="button" class="tb" data-lf="mrSkip" data-slot="${esc(x.key)}">Leave out</button></li>`)
        .join("")}</ul></section>`
    : "";
  const rows = days.map((x) => {
    const day = mgDay(x),
      home = day?.home ? `Home ${day.est ? "about " : ""}${lwHm(day.home)}` : "",
      train = day?.train ? `${day.train.name} ${lwHm(day.train.s)}` : "";
    return `<section class="mrD"><h3>${esc(lfDayText(x))}<small>${esc([home, train].filter(Boolean).join(" · "))}</small></h3><ul>${keys.filter((k) => mpDayOf(k) === x).map((k) => mrRow(d, k, known)).join("")}</ul></section>`;
  });
  const dinners = keys.filter((k) => mpOccOf(k) === "dinner"),
    all =
      dinners.length > 1
        ? `<div class="mrAll"><span>Eat every dinner at</span><input type="time" class="lmvIn mrTi" step="300" id="mrAllT" value="${lwHm(mrServe(dinners[0], d.plan[dinners[0]]))}" aria-label="Time for every dinner"><button type="button" class="tb" data-lf="mrAll">Use for all dinners</button></div>`
        : "";
  return (
    open +
    (rows.join("") || '<p class="mwNone">No lunch or dinner in this plan.</p>') +
    all +
    (light.length ? `<section class="mrD"><h3>Without cooking times</h3><ul>${light.map(([m, list]) => `<li><span class="mrN"><b>${LMV_MEAL_NAMES[m]}</b><small>${esc(mgDaysOf(list))}</small></span><span class="mrL">${esc([...new Set(list.map((k) => d.plan[k].name))].join(", "))}</span></li>`).join("")}</ul></section>` : "") +
    mgTrainHtml(d)
  );
}
/* a time by hand stays; what is in the way of it is said beside it */
function mrSetTime(d, k, { start, min, serve }) {
  const m = d.plan[k],
    p = mgPrefs(),
    len = min || mrMin(m),
    end = serve ?? (start != null ? start + len * LW_MIN : mrServe(k, m) - mrMin(m) * LW_MIN + len * LW_MIN);
  delete m.bad;
  delete m.no;
  Object.assign(m, { min: len, serve: end, start: end - len * LW_MIN, own: true, tier: end > lwAt(mpDayOf(k), p.to * 60) && mpOccOf(k) === "dinner" ? 2 : 0 });
  const ses = m.ses && d.sessions.find((s) => s.id === m.ses);
  if (ses && end < ses.e) Object.assign(m, { bad: true, no: `is cooked on ${mgSpan(ses.s, ses.e)}, after this meal` });
}
const mrClock = (k, text) => {
  const [h, m] = text.split(":").map(Number);
  return lwAt(mpDayOf(k), h * 60 + m);
};
LF_ACT.mrTime = (f) => {
  const { slot, f: what } = f.dataset;
  if (!f.value || (what === "min" && !(+f.value >= 5))) return void lfDraw();
  mgDo((d) => mrSetTime(d, slot, { [what]: what === "min" ? Math.min(400, +f.value) : mrClock(slot, f.value) }));
};
LF_ACT.mrAll = () => {
  const { value } = $("mrAllT");
  if (!value) return;
  mgDo((d) => {
    for (const k of mrMain(d).filter((x) => mpOccOf(x) === "dinner")) mrSetTime(d, k, { serve: mrClock(k, value) });
  });
};
LF_ACT.mrSkip = (b) =>
  mgDo((d) => {
    maWhereSet(d, [b.dataset.slot], "skip");
    mgTidy(d);
  });
/* dinner around the training of that day */
const mrTrainBtns = (k) => {
  const t = mrOn() && mpOccOf(k) === "dinner" && mgDay(mpDayOf(k))?.train;
  return t ? `<div class="lmvKinds"><button type="button" class="tb" data-lf="mrTrain" data-slot="${esc(k)}" data-v="before">Eat before training</button><button type="button" class="tb" data-lf="mrTrain" data-slot="${esc(k)}" data-v="after">Eat after training</button></div>` : "";
};
LF_ACT.mrTrain = (b) => {
  const { slot, v } = b.dataset,
    p = mgPrefs(),
    t = mgDay(mpDayOf(slot))?.train;
  lfPopClose();
  if (!t) return;
  mgDo((d) => {
    const m = d.plan[slot],
      from = t.e + (p.shower + p.gymWay) * LW_MIN;
    /* 90 minutes between dinner and training, as in Your next week */
    mrSetTime(d, slot, { serve: v === "before" ? t.s - (90 + p.gymWay) * LW_MIN : from + mrMin(m) * LW_MIN });
  });
};

/* ---------- 2. preparation ---------- */
const mrKeysOf = (d, batch) =>
  Object.keys(d.plan)
    .filter((k) => d.plan[k].batch === batch)
    .sort(mpByDay);
const mrMeals = (keys) => mgList(keys.map((k) => `${mgWd(mpDayOf(k))} ${mpOccOf(k)}`));
const mrStep = (lf, id, n, low) =>
  `<span class="lmvStep"><button type="button" class="tb" data-lf="${lf}" data-id="${esc(id)}" data-by="-1" aria-label="Fewer portions"${n <= low ? " disabled" : ""}>−</button><em>${n}</em><button type="button" class="tb" data-lf="${lf}" data-id="${esc(id)}" data-by="1" aria-label="More portions">+</button></span>`;
/* where a dish is cooked: on its day, in one of the sessions, or in a new one */
const mrWhere = (d, batch, now) =>
  `<select class="lfSel" data-lfc="mrCook" data-batch="${esc(batch)}" aria-label="When it is cooked">${lfOptions([["fresh", "Fresh on the day"], ...d.sessions.map((s) => [s.id, `Ahead: ${lfDayText(s.d)}, ${lwHm(s.s)}`]), ["new", "Ahead: new session …"]], now)}</select>`;
function mrPrep(d) {
  const p = mgPrefs(),
    known = mrFixed(),
    ctx = { recipes: mgRecipes(p) };
  const sessions = d.sessions.map((s, i) => {
    const rows = s.dishes.map((x) => {
      const keys = mrKeysOf(d, x.batch),
        used = lfSum(keys.map((k) => mgPpl(d, k))),
        r = mrRecipe(x),
        keeps = r ? mpKeeps(r, p).days : null,
        free = x.portions - used;
      const facts = [keys.length ? "For " + mrMeals(keys) : "For no meal", free > 0 ? `${lfCount(free, "portions")} free` : "", keeps === null ? "storage time not given" : `keeps ${lfCount(keeps, "days")}`];
      return `<li><span class="mrN"><b>${esc(x.name)}</b><small>${esc(facts.filter(Boolean).join(" · "))}</small></span>${mrStep("mrPort", x.batch, x.portions, Math.max(1, used))}${mrWhere(d, x.batch, s.id)}<button type="button" class="lfX" data-lf="mrOut" data-id="${esc(x.batch)}" aria-label="Remove ${esc(x.name)}" title="Remove this dish and its meals from the plan">×</button></li>`;
    });
    const clash = mrClash(s.s, s.e, known);
    return `<section class="mrD ses"><h3>${d.sessions.length > 1 ? `Session ${i + 1}: ` : ""}${esc(mgSpan(s.s, s.e))}<span class="mrA"><button type="button" class="tb" data-lf="mgSesTime" data-id="${esc(s.id)}">Edit session</button><button type="button" class="tb" data-lf="mrSesOut" data-id="${esc(s.id)}" title="Its dishes are cooked fresh on their days">Remove session</button></span></h3>${clash ? `<p class="lmvWarn">At the same time as ${esc(clash)}</p>` : ""}<ul>${rows.join("")}</ul><details class="mgBy" data-keep="mrSeq${esc(s.id)}"><summary>Step by step</summary>${mgSeqHtml(s, ctx) || "<p>The recipes have no steps.</p>"}</details></section>`;
  });
  const fresh = [...new Set(mrMain(d).filter((k) => d.plan[k].kind === "fresh").map((k) => d.plan[k].batch))].map((batch) => {
    const keys = mrKeysOf(d, batch),
      used = lfSum(keys.map((k) => mgPpl(d, k))),
      made = mgMade(d, batch),
      cook = keys.find((k) => d.plan[k].kind === "fresh");
    return `<li><span class="mrN"><b>${esc(d.plan[cook].name)}</b><small>Cooked ${esc(lfDayText(mpDayOf(cook)))}${keys.length > 1 ? `, also for ${esc(mrMeals(keys.filter((k) => k !== cook)))}` : ""}${made > used ? ` · ${lfCount(made - used, "portions")} free` : ""}</small></span>${mrStep("mrMore", batch, made, used)}${mrWhere(d, batch, "fresh")}<button type="button" class="lfX" data-lf="mrOut" data-id="${esc(batch)}" aria-label="Remove ${esc(d.plan[cook].name)}" title="Remove this dish and its meals from the plan">×</button></li>`;
  });
  const extra = d.extras.map((x) => `<li><span class="mrN"><b>${esc(x.name)}</b><small>For no meal yet</small></span>${mrStep("mrXn", x.id, x.portions, 1)}<select class="lfSel" data-lfc="mrXd" data-id="${esc(x.id)}" aria-label="Cooking day of ${esc(x.name)}">${lfOptions([["", "No day"], ...lmvDays(mg.mon).filter((y) => y >= lfToday()).map((y) => [y, lfDayText(y)])], x.d || "")}</select><button type="button" class="lfX" data-lf="mrXout" data-id="${esc(x.id)}" aria-label="Remove ${esc(x.name)}" title="Remove">×</button></li>`);
  const ready = Object.keys(d.plan)
    .filter((k) => d.plan[k].kind === "stock")
    .sort(mpByDay)
    .map((k) => `<li><span class="mrN"><b>${esc(d.plan[k].name)}</b><small>Reserved for ${esc(lmvSlotName(k))}${d.plan[k].frozen ? " · take it out of the freezer the day before" : ""}</small></span><button type="button" class="tb" data-lf="mgOut" data-slot="${esc(k)}">Give it back</button></li>`);
  const part = (title, list) => (list.length ? `<section class="mrD"><h3>${title}</h3><ul>${list.join("")}</ul></section>` : "");
  const add = mrCanPrep(d).length ? `<div class="mrAdd"><span>${d.sessions.length ? "Another session for some of the meals?" : "Nothing is prepared ahead."}</span><button type="button" class="tb" data-lf="mgSesTime" data-id="">Add session</button><button type="button" class="tb" data-lf="mgCompare">Compare ways to cook</button></div>` : "";
  return sessions.join("") + add + part("Cooked fresh", fresh) + part("Ready at home", ready) + part("Without a meal", extra);
}
/* meals that a session could take over */
const mrCanPrep = (d) => mrMain(d).filter((k) => ["fresh", "prep"].includes(d.plan[k].kind) && !mrRecipe(d.plan[k])?.food);
LF_ACT.mrPort = (b) =>
  mgDo((d) => {
    for (const s of d.sessions) for (const x of s.dishes) if (x.batch === b.dataset.id) x.min = Math.max(1, x.portions + +b.dataset.by);
    mgTidy(d);
  });
LF_ACT.mrMore = (b) => mgDo((d) => (d.more = { ...d.more, [b.dataset.id]: Math.max(1, mgMade(d, b.dataset.id) + +b.dataset.by) }));
LF_ACT.mrXn = (b) => mgDo((d) => (d.extras = d.extras.map((x) => (x.id === b.dataset.id ? { ...x, portions: Math.max(1, x.portions + +b.dataset.by) } : x))));
LF_ACT.mrXd = (f) => mgDo((d) => (d.extras = d.extras.map((x) => (x.id === f.dataset.id ? { ...x, d: f.value } : x))));
LF_ACT.mrXout = (b) => mgDo((d) => (d.extras = d.extras.filter((x) => x.id !== b.dataset.id)));
/* a dish that is removed is gone: from its session, its meals and the list. The meals are open again */
LF_ACT.mrOut = (b) =>
  mgDo((d) => {
    const { id } = b.dataset;
    for (const k of mrKeysOf(d, id)) {
      mgNotAgain(d, d.plan[k]);
      delete d.plan[k];
    }
    for (const s of d.sessions) s.dishes = s.dishes.filter((x) => x.batch !== id);
    mgTidy(d);
  });
/* each of these meals is cooked on its own day */
function mrFresh(d, keys) {
  for (const k of keys) {
    const { ses, frozen, own, start, serve, min, ...m } = d.plan[k];
    d.plan[k] = { ...m, kind: "fresh", batch: "p" + lfNewId() };
    mgRefit(d, k);
  }
}
LF_ACT.mrSesOut = (b) =>
  mgDo((d) => {
    const s = d.sessions.find((x) => x.id === b.dataset.id);
    if (!s) return;
    mrFresh(d, Object.keys(d.plan).filter((k) => d.plan[k].ses === s.id));
    d.sessions = d.sessions.filter((x) => x !== s);
    mgTidy(d);
  });
/* meals into a session: the same recipe is one dish there */
function mrInto(d, ses, keys) {
  for (const k of keys) {
    const m = d.plan[k];
    let dish = ses.dishes.find((x) => x.recipe === m.recipe);
    if (!dish) ses.dishes.push((dish = { batch: "p" + lfNewId(), recipe: m.recipe, name: m.name, portions: 0 }));
    const { own, start, serve, min, ...rest } = m;
    d.plan[k] = { ...rest, kind: "prep", batch: dish.batch, ses: ses.id };
    delete d.plan[k].from;
  }
  mgTidy(d);
  for (const k of keys) mgRefit(d, k);
  mgTidy(d);
}
let mrPick = [];
LF_ACT.mrCook = (f) => {
  const { batch } = f.dataset,
    keys = mrKeysOf(mg.d, batch);
  if (f.value === "new") {
    /* a dish without a meal has nothing to choose from */
    if (!keys.length) return void (lfDraw(), toast("Give it a meal first."));
    lfDraw();
    return mrSesDlg("", keys);
  }
  mgDo((d) => {
    if (f.value === "fresh") {
      mrFresh(d, keys);
      for (const s of d.sessions) s.dishes = s.dishes.filter((x) => x.batch !== batch);
      return mgTidy(d);
    }
    const more = d.sessions.flatMap((s) => s.dishes).find((x) => x.batch === batch)?.min;
    for (const s of d.sessions) s.dishes = s.dishes.filter((x) => x.batch !== batch);
    const ses = d.sessions.find((s) => s.id === f.value);
    mrInto(d, ses, keys);
    if (more) ses.dishes.find((x) => x.batch === d.plan[keys[0]]?.batch).min = more;
    mgTidy(d);
  });
};
/* one dialog for both, and it says which: a new session, or the time of one that is there */
let mgTf = null,
  mgSesFor = "";
function mrSesDlg(id, picked = null) {
  const { d } = mg,
    ses = d.sessions.find((x) => x.id === id);
  mgSesFor = id;
  const can = mrCanPrep(d);
  mrPick = ses ? Object.keys(d.plan).filter((k) => d.plan[k].ses === id) : picked || [];
  const min = ses ? Math.round((ses.e - ses.s) / LW_MIN) : 90,
    first = [...(mrPick.length ? mrPick : can)].sort(mpByDay)[0],
    /* a free place before the first of them */
    free = first && mgWins(d, min, [first]).find((w) => !d.sessions.some((x) => x.s < w.s + min * LW_MIN && x.e > w.s)),
    s = ses?.s ?? free?.s ?? lwAt(lfAdd(mg.mon, -1) > lfToday() ? lfAdd(mg.mon, -1) : lfAdd(lfToday(), 1), 960);
  lfDlg("mgSesDlg", {
    title: ses ? "Edit this cooking session" : "Add a cooking session",
    sub: ses ? "" : "A new one. The other sessions stay as they are.",
    cls: "small",
    body: `<div id="mgTf"></div><h4>Which meals are cooked then?</h4><div class="maK">${can.map((k) => `<label class="mgBox"><input type="checkbox" data-lfc="mrSesK" data-slot="${esc(k)}"${mrPick.includes(k) ? " checked" : ""}><span><b>${esc(maName(k))}</b><small>${esc(d.plan[k].name)}</small></span></label>`).join("")}</div>`,
    foot: `<p class="lfErr" id="mgTfE" role="alert"></p><button type="button" class="tb" data-lf="close">Cancel</button><button type="button" class="tb pri" data-lf="mgSesOk">${ses ? "Save changes" : "Add session"}</button>`,
  });
  const at = new Date(s);
  mgTf = timeFields($("mgTf"), { guess: false });
  mgTf.set({ date: lfYmd(s), s: at.getHours() * 60 + at.getMinutes(), d: min }, { calc: "e" });
  mgTf.focus("s");
}
LF_ACT.mgSesTime = (b) => mrSesDlg(b.dataset.id || "");
LF_ACT.mrSesK = (f) => {
  const { slot } = f.dataset;
  mrPick = f.checked ? [...mrPick, slot] : mrPick.filter((k) => k !== slot);
};
LF_ACT.mgSesOk = () => {
  const v = mgTf.read(),
    say = (t) => ($("mgTfE").textContent = t);
  if (!v.ready) return say((v.error || "Enter a day, a start and a length") + ".");
  if (v.startMs < Date.now()) return say("This time is over.");
  if (!mrPick.length) return say("Choose at least one meal.");
  const other = mg.d.sessions.find((x) => x.id !== mgSesFor && x.s < v.endMs && x.e > v.startMs);
  if (other) return say(`There is a session already: ${mgSpan(other.s, other.e)}.`);
  $("mgSesDlg").close();
  const id = mgSesFor,
    keys = [...mrPick].sort(mpByDay);
  mgDo((d) => {
    let ses = d.sessions.find((x) => x.id === id);
    if (!ses) d.sessions.push((ses = { id: "s" + lfNewId(), dishes: [], slots: [] }));
    const min = Math.round((v.endMs - v.startMs) / LW_MIN);
    Object.assign(ses, { d: lfYmd(v.startMs), s: v.startMs, e: v.endMs, min, own: true });
    mrFresh(d, Object.keys(d.plan).filter((k) => d.plan[k].ses === ses.id && !keys.includes(k)));
    mrInto(d, ses, keys);
    d.sessions.sort((a, b) => a.s - b.s);
    if (d.sessions.length === 1) d.ses = { d: ses.d, s: ses.s, min };
  });
};

/* ---------- 3. what Morrow does ---------- */
const MR_CAL = [
  ["cal", "Cooking sessions", "Meal preparation as blocks"],
  ["cook", "Cooking on the day", "From the start of cooking to the meal"],
  ["eat", "Meal times", "Every lunch and dinner"],
  ["trip", "Shopping", "One trip before you cook"],
  ["rem", "Reminders", "The evening before: thawing, getting ready"],
];
function mrDo(d) {
  const box = mgBoxes(d),
    jobs = mgJobs(d),
    known = mrFixed(),
    week = lmvWeek("_mw_" + mg.key),
    plan = Object.values(d.plan),
    { items } = mgShopNeed(d),
    /* what is ticked here stays in sight, so that a tick can be taken back */
    had = lmvShopData(mgWeekAfter(d)).flatMap((g) => g.items).filter((x) => d.have[x.key]),
    list = [...items, ...had],
    put = jobs.filter((x) => box[x.box]),
    clash = new Map(jobs.map((x) => [x.id, x.box === "rem" ? "" : mrClash(x.s, x.e, known)])),
    warn = mgWarnings(d),
    bad = put.filter((x) => clash.get(x.id));
  const facts = [
    [plan.length, "meals"],
    [new Set(plan.map((m) => m.recipe || m.name)).size + d.extras.length, "dishes"],
    [d.sessions.length, "sessions"],
    [plan.filter((m) => m.kind === "stock").length, "ready meals"],
    [items.length, "to buy"],
    [put.length, "in the calendar"],
  ];
  const nOne = (n, t) => (n === 1 ? { meals: "meal", dishes: "dish", sessions: "session", "ready meals": "ready meal" }[t] || t : t);
  const check = (id, label, small, on, off = false, more = "") =>
    `<div class="mrX"><label class="mgBox"><input type="checkbox" data-lfc="mgBox" data-box="${id}"${on ? " checked" : ""}${off ? " disabled" : ""}><span><b>${esc(label)}</b><small>${esc(small)}</small></span></label>${more}</div>`;
  const buy = list.length
    ? `<details class="mgBy" data-keep="mrBuy"><summary>Look through the ingredients</summary><ul class="mrI">${list.map((x) => `<li${d.have[x.key] ? ' class="had"' : ""}><span>${esc(x.n)}</span><b>${esc((x.buy.length ? x.buy : x.need).map(mwQty).join(" + "))}</b><button type="button" class="tb lmvMini" data-lf="mrHave" data-key="${esc(x.key)}" aria-pressed="${!!d.have[x.key]}">${d.have[x.key] ? "✓ At home" : "Have it"}</button></li>`).join("")}</ul></details>`
    : "";
  const cal = MR_CAL.map(([id, label, small]) => {
    const own = jobs.filter((x) => x.box === id);
    if (!own.length) return "";
    const hits = own.filter((x) => clash.get(x.id)).length;
    const rows = `<details class="mgBy" data-keep="mr${id}"><summary>${own.length === 1 ? esc(mgSpan(own[0].s, own[0].e)) : `Show the ${own.length} entries`}${hits ? ` · <i class="lmvWarn">${hits} at the same time as something else</i>` : ""}</summary><ul class="mrJ">${own.map((x) => `<li><b>${esc(mgSpan(x.s, x.e))}</b><span>${esc(x.name)}${clash.get(x.id) ? `<small class="lmvWarn">${esc(clash.get(x.id))}</small>` : ""}</span></li>`).join("")}</ul>${id === "trip" ? `<button type="button" class="tb" data-lf="mrTrip">Change the time</button>` : ""}</details>`;
    return check(id, label, small, box[id], false, rows);
  }).join("");
  const cfl = [...warn, ...bad.map((x) => `${x.name}, ${mgSpan(x.s, x.e)}: at the same time as ${clash.get(x.id)}.`), ...(d.open.length ? [`${lfCount(d.open.length, "meals")} without a recipe. ${d.open.length === 1 ? "It stays" : "They stay"} empty.`] : [])];
  return `<ul class="mrF" aria-label="Summary">${facts.map(([n, t]) => `<li><b>${n}</b>${nOne(n, t)}</li>`).join("")}</ul>${cfl.length ? `<ul class="mgWarn">${cfl.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : '<p class="mrOk">No conflicts.</p>'}<section class="mrD"><h3>What should Morrow do?</h3>${check("plan", "Save the meal plan", `${lfCount(plan.length, "meals")} in your week`, true, true)}${
    list.length || week.list ? check("shop", week.list ? "Update the shopping list" : "Add ingredients to the shopping list", mgShopLine(d) || "Nothing to buy. Your own items stay.", box.shop, false, buy) : ""
  }</section>${cal ? `<section class="mrD"><h3>Add to your calendar</h3>${cal}</section>` : ""}`;
}
LF_ACT.mrHave = (b) =>
  mgDo((d) => {
    const { key } = b.dataset,
      { [key]: was, ...rest } = d.have;
    d.have = was ? rest : { ...d.have, [key]: true };
  });
let mrTf = null;
LF_ACT.mrTrip = () => {
  const now = mg.d.tripSet || mgTripAt(mg.d);
  if (!now) return;
  lfDlg("mrTripDlg", {
    title: "When do you want to shop?",
    cls: "small",
    body: '<div id="mrTf"></div>',
    foot: `<p class="lfErr" id="mrTfE" role="alert"></p><button type="button" class="tb" data-lf="close">Cancel</button><button type="button" class="tb pri" data-lf="mrTripOk">Use this time</button>`,
  });
  const at = new Date(now.s);
  mrTf = timeFields($("mrTf"), { guess: false });
  mrTf.set({ date: lfYmd(now.s), s: at.getHours() * 60 + at.getMinutes(), d: Math.round((now.e - now.s) / LW_MIN) }, { calc: "e" });
  mrTf.focus("s");
};
LF_ACT.mrTripOk = () => {
  const v = mrTf.read(),
    say = (t) => ($("mrTfE").textContent = t);
  if (!v.ready) return say((v.error || "Enter a day, a start and a length") + ".");
  if (v.startMs < Date.now()) return say("This time is over.");
  $("mrTripDlg").close();
  mgDo((d) => (d.tripSet = { s: v.startMs, e: v.endMs }));
};
