/* ---- Plan my meals: the Prep tab (cooking sessions step by step, portions, what is always at home) and drafts in the week ----
     mgSessions(ctx)   the sessions of the shown week, of the draft and of the saved plan, in one shape
     mgCell(key, ctx)  the draft of one meal as a cell of the week, "" when there is none
     mgSesBar(ctx)     sessions as cards: a click shows which meals they are for */
function mgSessions(ctx) {
  const names = new Map(ctx.recipes.map((r) => [r.id, r.name])),
    saved = Object.entries(ctx.week.sessions).map(([id, s]) => {
      const dishes = s.dishes
        .filter((b) => ctx.batches.has(b))
        .map((b) => ({
          batch: b,
          recipe: ctx.batches.get(b).recipe,
          name: names.get(ctx.batches.get(b).recipe) || ctx.batches.get(b).name,
          portions: ctx.batches.get(b).made,
          done: ctx.batches.get(b).done,
        }));
      return {
        ...{ id, d: lfYmd(s.s), s: s.s, e: s.e, dishes, saved: true, inCal: !!s.eventId },
        slots: dishes.flatMap((x) => ctx.batches.get(x.batch).slots).sort(),
      };
    });
  const drafts = mgOn() ? mg.d.sessions : [];
  return [...saved.filter((s) => s.dishes.length), ...drafts].sort((a, b) => a.s - b.s);
}
/* the slots a session, a batch or a meal belongs together with */
const mgLit = (ctx) => (mg.lit ? new Set(mgSessions(ctx).find((s) => s.id === mg.lit)?.slots || []) : null);
LF_ACT.mgLight = (b) => {
  mg.lit = mg.lit === b.dataset.id ? "" : b.dataset.id;
  lfDraw();
};
function mgSesBar(ctx, only = () => true) {
  return mgSessions(ctx)
    .filter(only)
    .map((s) => {
      const drag = s.saved ? "" : ` draggable="true" data-lmvdrag="s:${esc(s.id)}"`;
      return `<div class="mgBar${s.saved ? "" : " draft"}${mg.lit === s.id ? " lit" : ""}"${drag}><button type="button" data-lf="mgLight" data-id="${esc(s.id)}" aria-pressed="${mg.lit === s.id}" title="Show its meals in the week"><b>${esc(mgSpan(s.s, s.e))}</b><span>Cook ahead: ${esc(s.dishes.map((x) => x.name).join(", "))}</span><small>${lfCount(mgPortionsOf(s), "portions")} for ${esc(mgDaysOf(s.slots))}</small></button>${s.saved ? "" : `<button type="button" class="tb lmvMini" data-lf="mgSesTime" data-id="${esc(s.id)}">Change the time</button>`}</div>`;
    })
    .join("");
}

/* ---------- a draft in the week ---------- */
function mgCell(key, ctx) {
  const m = mgOn() && mg.d.plan[key];
  if (!m) return "";
  const label = `${lmvSlotName(key)}: ${m.name}, draft${m.lock ? ", locked" : ""}`,
    lit = ctx.lit?.has(key) ? " lit" : "",
    { text, warn } = mgCellSay(key, m, ctx.recipes.find((r) => r.id === m.recipe)),
    small = text ? `<i class="${warn ? "lmvWarn" : ""}">${esc(text)}</i>` : "";
  return `<div class="lmvCell draft k-${m.kind === "fresh" ? "cook" : "left"}${key.slice(0, 10) === ctx.today ? " now" : ""}${lit}" tabindex="0" role="button" draggable="true" data-lmvdrag="m:${esc(key)}" data-lf="mgMeal1" data-slot="${esc(key)}" data-lmvdrop="${esc(key)}" aria-label="${esc(label)}"><b>${esc(m.name)}</b><small>${small}${m.lock ? '<i class="mgLock" title="Locked: it stays when recipes are suggested again">locked</i>' : ""}</small></div>`;
}
/* what can be done with a planned meal, without dragging too */
LF_ACT.mgMeal1 = (cell) => {
  const key = cell.dataset.slot,
    m = mg.d.plan[key];
  if (!m) return;
  const { d } = mg,
    k = esc(key),
    text = [lmvSlotName(key), mgMealText(key, m)].filter(Boolean).join(" · "),
    why = m.why?.length ? `Chosen for: ${m.why.join(", ")}.` : "",
    r = mgRecipes().find((x) => x.id === m.recipe),
    cats = r ? (r.food ? ["snack", "breakfast"] : mpCats(r)) : ["cooked"],
    all = lmvDays(mg.mon)
      .filter((x) => x >= lfToday())
      .flatMap((x) => MS_MEALS.map((y) => `${x}.${y}`))
      .filter((x) => x !== key && !mgDropNo(x) && (cats.includes(mgCatOf(x)) || mpOccOf(x) === mpOccOf(key)))
      /* selected meals of the same kind first */
      .sort((a, b) => (mpOccOf(b) === mpOccOf(key)) - (mpOccOf(a) === mpOccOf(key)) || msHas(d, b) - msHas(d, a) || mpByDay(a, b)),
    pick = (lf, label, first, name) =>
      all.length
        ? `<label class="mgPl"><span>${label}</span><select class="lfSel" data-lfc="${lf}" data-slot="${k}">${lfOptions([["", first], ...all.map((x) => [x, lmvSlotName(x) + (d.plan[x] ? `: ${name} ${d.plan[x].name}` : "")])], "")}</select></label>`
        : "";
  const n = mgPpl(d, key),
    por =
      m.kind === "stock" || mpLight(key)
        ? ""
        : `<div class="mgPl"><span>People at the table</span><span class="lmvStep"><button type="button" class="tb" data-lf="mgPplBy" data-slot="${k}" data-by="-1" aria-label="Fewer people"${n <= 1 ? " disabled" : ""}>−</button><em>${n}</em><button type="button" class="tb" data-lf="mgPplBy" data-slot="${k}" data-by="1" aria-label="More people">+</button></span></div>`;
  const courses = (m.courses || [])
    .map((course, i) => {
      const portions = Math.max(1, lmNumber(course.portions) || 1);
      return `<li><span>${esc(course.name)}</span><span class="lmvStep"><button type="button" class="tb" data-lf="mgCourseBy" data-slot="${k}" data-index="${i}" data-by="-1" aria-label="Fewer portions of ${esc(course.name)}"${portions <= 1 ? " disabled" : ""}>−</button><em>${lfCount(portions, "portion")}</em><button type="button" class="tb" data-lf="mgCourseBy" data-slot="${k}" data-index="${i}" data-by="1" aria-label="More portions of ${esc(course.name)}">+</button></span><button type="button" class="lfX" data-lf="mgCourseOut" data-slot="${k}" data-index="${i}" aria-label="Remove ${esc(course.name)} from ${esc(lmvSlotName(key))}">×</button></li>`;
    })
    .join("");
  lfPop(
    cell,
    `<h4>${esc(lmvMealTitle(m.name, m))}</h4><p class="lmvHint">${esc(text)}${why ? "<br>" + esc(why) : ""}</p>${courses ? `<ul class="lmvCourses">${courses}</ul>` : ""}<div class="lmvKinds"><button type="button" class="tb" data-lf="mgPick" data-slot="${k}">Choose another recipe</button><button type="button" class="tb" data-lf="mgCoursePick" data-slot="${k}">Add a course</button><button type="button" class="tb" data-lf="mgOther" data-slot="${k}">Suggest another</button>${r && !r.food ? `<button type="button" class="tb" data-lf="lmvOpen" data-id="${esc(r.id)}">View recipe</button>` : ""}<button type="button" class="tb${m.lock ? " on" : ""}" data-lf="mgLockIt" data-slot="${k}" aria-pressed="${!!m.lock}" title="A locked meal stays when recipes are suggested again">${m.lock ? "Unlock" : "Lock"}</button></div>${pick("mgMoveTo", "Move to", "choose a meal", "swap with")}${m.kind === "stock" ? "" : pick("mgCopyOn", "Again on", "choose a meal", "instead of")}${por}${mrTrainBtns(key)}<div class="lfPopA"><button type="button" class="tb dng" data-lf="mgOut" data-slot="${k}">Remove</button></div>`,
    lmvSlotName(key),
  );
};
LF_ACT.mgCourseOut = (b) =>
  mgDo((d) => {
    const meal = d.plan[b.dataset.slot];
    if (!meal?.courses?.[+b.dataset.index]) return;
    meal.courses = meal.courses.filter((_, i) => i !== +b.dataset.index);
    if (!meal.courses.length) delete meal.courses;
    mgTidy(d);
  });
LF_ACT.mgCourseBy = (b) =>
  mgDo((d) => {
    const course = d.plan[b.dataset.slot]?.courses?.[+b.dataset.index];
    if (!course) return;
    course.portions = Math.max(1, (lmNumber(course.portions) ?? mgPpl(d, b.dataset.slot)) + +b.dataset.by);
    mgTidy(d);
  });
/* the popover shows the new number, the plan changes with it */
LF_ACT.mgPplBy = (b) => {
  const { slot } = b.dataset;
  mgDo((d) => {
    d.ppl = { ...d.ppl, [slot]: Math.max(1, mgPpl(d, slot) + +b.dataset.by) };
    mgTidy(d);
  });
  const cell = document.querySelector(`#life ${mrOn() ? ".mrMore" : ".draft"}[data-slot="${CSS.escape(slot)}"]`);
  if (cell) LF_ACT.mgMeal1(cell);
};
function mgCopy(from, to) {
  const no = mgDropNo(to);
  if (no) return toast(no);
  return mgDo((d) => mgCopyTo(d, from, to));
}
LF_ACT.mgCopyOn = (f) => {
  lfPopClose();
  if (f.value) mgCopy(f.dataset.slot, f.value);
};
LF_ACT.mgLockIt = (b) => {
  lfPopClose();
  mgDo((d) => {
    const m = d.plan[b.dataset.slot];
    if (m.lock) delete m.lock;
    else m.lock = true;
  });
};
/* it leaves the plan and is not suggested again this week for this meal */
const mgNotAgain = (d, m) => m?.recipe && (d.out = [...new Set([...(d.out || []), m.recipe])]);
LF_ACT.mgOut = (b) => {
  lfPopClose();
  mgDo((d) => {
    mgNotAgain(d, d.plan[b.dataset.slot]);
    delete d.plan[b.dataset.slot];
    mgTidy(d);
  });
};
/* the next best recipe for this one meal; every other day stays */
LF_ACT.mgOther = (b) => {
  const key = b.dataset.slot;
  lfPopClose();
  const list = mgFits(key),
    now = mg.d.plan[key]?.recipe,
    used = new Set(
      Object.entries(mg.d.plan)
        .filter(([k]) => k !== key)
        .map(([, m]) => m.recipe),
    ),
    other = list.filter((x) => !x.no && !x.r.food && x.r.id !== now),
    good = other.some((x) => !used.has(x.r.id)) ? other.filter((x) => !used.has(x.r.id)) : other,
    next = good.find((x) => !(mg.d.out || []).includes(x.r.id)) || good[0];
  if (!next) return toast("No other recipe fits this meal.");
  mgDo((d) => {
    mgNotAgain(d, d.plan[key]);
    mgPut(d, key, next.r);
    /* a suggestion is not a choice: it may be changed again */
    delete d.plan[key].lock;
  });
};
function mgMove(from, to) {
  const no = mgDropNo(to) || mgMoveNo(mg.d, from, to);
  if (no) return toast(no);
  return mgDo((d) => mgSwap(d, from, to));
}
LF_ACT.mgMoveTo = (f) => {
  lfPopClose();
  if (f.value) mgMove(f.dataset.slot, f.value);
};
/* a session dropped on a day: its usual place there, else the first gap that is long enough */
function mgSesDrop(id, day) {
  const s = mg.d.sessions.find((x) => x.id === id);
  if (!s || s.d === day) return;
  const known = mgDay(day),
    start = new Date(s.s),
    at = lwAt(day, start.getHours() * 60 + start.getMinutes()),
    len = s.e - s.s;
  const room =
      known?.free.filter((f) => Math.min(f.e, lwAt(day, 1320)) - Math.max(f.s, lwAt(day, 480), Date.now()) >= len) ||
      [],
    same = room.find((f) => f.s <= at && f.e >= at + len);
  if (!room.length) return toast(`There is no free time of ${effTxt(len / LW_MIN)} on ${lfDayText(day)}.`);
  const to = same ? at : Math.max(room.at(-1).s, lwAt(day, 480), Date.now());
  mgSesTo(id, Math.ceil(to / LW_STEP) * LW_STEP, Math.ceil(to / LW_STEP) * LW_STEP + len);
}

/* ---------- recipes for one meal ---------- */
/* every recipe with its time that day, best first; what does not fit comes last with the reason */
function mgFits(key) {
  const p = mgPrefs(),
    day = mgDay(mpDayOf(key)),
    occ = mpOccOf(key),
    { ok, out } = mpPool(mgRecipes(p), p, occ),
    used = Object.entries(mg.d.plan)
      .filter(([k]) => k !== key)
      .map(([, m]) => ok.find((r) => r.id === m.recipe))
      .filter(Boolean),
    input = mgInput();
  const ranked = mpRank(ok, {
    prefs: p,
    used,
    recent: input.recent,
    stock: input.pantry ? lmStock(input.pantry, Date.now()) : null,
    affinity: input.affinity,
  });
  const rows = ranked.map((x) => {
    const fit = mpLight(key) || mgWhere(key) === "packed" ? { tier: 0 } : day && mpFit(day, mpTimes(x.r, p), p, occ);
    return {
      ...x,
      fit,
      no: fit
        ? ""
        : day?.kitchen === "reheat"
          ? "needs a kitchen, only warming up is possible"
          : "does not fit the time at home",
    };
  });
  return [
    ...rows.sort((a, b) => (a.fit ? a.fit.tier : 9) - (b.fit ? b.fit.tier : 9)),
    ...out.map((x) => ({ r: x.recipe, why: [], no: x.why })),
  ];
}
/* the meals view asks for a slot in "I'll plan myself" and whenever a draft is open */
LF_ACT.mgForSlot = (b) => {
  const key = mg.slot,
    course = !!mg.course,
    r = mgRecipes().find((x) => x.id === b.dataset.id);
  if (!r) return undefined;
  mg.slot = "";
  mg.course = false;
  mg.tab = mgOn() ? "guide" : "recipes";
  if (mgOn())
    return mgDo((d) => {
      if (!course && d.plan[key] && d.plan[key].recipe !== r.id) mgNotAgain(d, d.plan[key]);
      mgPut(d, key, r, { course });
    });
  if (course)
    return lmvDo(
      () =>
        lmvChange(lmvWeekId(key.slice(0, 10)), (week) => {
          const slot = week.slots[key];
          if (!slot || (slot.courses || []).some((x) => x.recipe === r.id) || lmvBatches().get(slot.batch)?.recipe === r.id) return null;
          const portions = Math.max(1, lmNumber(slot.n) || lmNumber(mgPrefs().people) || r.serves || 2);
          week.slots[key] = { ...slot, courses: [...(slot.courses || []), { recipe: r.id, name: r.name, portions }] };
          return ["slots"];
        }),
      `${r.name} added to ${lmvSlotName(key)}`,
    );
  return lmvCook(r.id, r.serves || 2, key);
};
LF_ACT.mgSlotOff = () => {
  mg.slot = "";
  lfDraw();
};

/* ---------- the Prep tab ---------- */
/* opens the recipe in Morrow Table, step by step */
function mgCookLink(recipeId, label = "Start cooking") {
  const tid = lmvTid(recipeId);
  return tid
    ? `<button type="button" class="tb lmvMini" data-lf="mgCookNow" data-id="${esc(tid)}">${label}</button>`
    : "";
}
LF_ACT.mgCookNow = (b) => {
  lfPopClose();
  wtGo(`#cook/${encodeURIComponent(b.dataset.id)}/go`);
};
function mgSeqHtml(s, ctx) {
  const byId = new Map(ctx.recipes.map((r) => [r.id, r])),
    q = mpSequence(
      s.dishes.filter((x) => byId.has(x.recipe)).map((x) => ({ r: byId.get(x.recipe), portions: x.portions })),
      mgPrefs(),
    );
  if (!q.steps.length) return "";
  const at = (min) => lwHm(s.s + min * LW_MIN),
    over = s.s + q.total * LW_MIN > s.e;
  return `<ol class="mgSeq">${q.steps.map((x) => `<li${x.hands ? "" : ' class="wait"'}><time>${at(x.s)}</time><span>${esc(x.text)}</span></li>`).join("")}<li><time>${at(q.total)}</time><span>Done</span></li></ol>${
    over ? `<p class="mgNote warn">This takes until about ${at(q.total)}, longer than planned.</p>` : ""
  }${q.est ? '<p class="lfQuiet">Some recipes have no time or steps, so these times are a guess.</p>' : ""}`;
}
function mgCookPanel(ctx) {
  const list = mgSessions(ctx),
    left = mgPortionRows(ctx);
  if (!list.length && !left) return "";
  const ses = list
    .map(
      (s) =>
        `<section class="mgPs"><h4>${esc(mgSpan(s.s, s.e))}<small>${s.saved ? (s.inCal ? "in your calendar" : "saved, not in your calendar") : "draft"}</small></h4><ul class="mgLines">${s.dishes.map((x) => `<li><span><b>${esc(x.name)}</b><small>${lfCount(x.portions, "portions")}${x.done ? ", cooked" : ""}</small></span>${s.saved && !x.done ? mgCookLink(x.recipe) : ""}</li>`).join("")}</ul>${mgSeqHtml(s, ctx)}</section>`,
    )
    .join("");
  return lfPanel("mgPrepP", {
    title: ses ? "Cooking ahead" : "Portions",
    body: ses + left,
    cls: "mgPrep",
    flush: true,
  });
}
/* portions without a meal, and meals of past days that nobody ate */
function mgPortionRows(ctx) {
  const today = lfToday(),
    byId = new Map(ctx.recipes.map((r) => [r.id, r]));
  const missed = [];
  for (const w of lmvWeeks())
    for (const [k, s] of Object.entries(w.slots || {})) {
      const b = s && ctx.batches.get(s.batch);
      if (
        !b ||
        s.ok ||
        mpDayOf(k) >= today ||
        lfDiff(mpDayOf(k), today) > 7 ||
        (s.kind === "cook" && !b.done) ||
        mpLight(k)
      )
        continue;
      missed.push({ k, b });
    }
  const rows = missed.map(({ k, b }) => {
    const to = mgRescue(b, k, byId);
    return `<li class="mgMiss"><span><b>${esc(b.name)}</b><small>${esc(lmvSlotName(k))} was not marked as eaten</small></span><div class="lmvKinds"><button type="button" class="tb lmvMini" data-once data-lf="mgAte" data-slot="${esc(k)}">I ate it</button>${to ? `<button type="button" class="tb lmvMini" data-once data-lf="mgUseOn" data-slot="${esc(k)}" data-to="${esc(to)}">Eat it on ${esc(lfDayText(mpDayOf(to)))}</button>` : ""}<button type="button" class="tb lmvMini" data-once data-lf="mgFroze" data-slot="${esc(k)}">I froze it</button><button type="button" class="tb lmvMini" data-once data-lf="mgGone" data-slot="${esc(k)}">It is gone</button></div></li>`;
  });
  const free = [...ctx.batches.values()]
    .filter((b) => b.left && b.d && (b.frozen || lfDiff(b.d, today) <= 5) && lfDiff(today, b.d) <= 10)
    .map((b) => {
      const to = mgRescue(b, "", byId);
      return `<li class="mgMiss"><span><b>${esc(b.name)}</b><small>${lfCount(b.left, "portions")} without a meal${b.frozen ? ", frozen" : ` · ${esc(lmvWhen(b, today))}`}</small></span>${to ? `<button type="button" class="tb lmvMini" data-once data-lf="lmvTake" data-slot="${esc(to)}" data-batch="${esc(b.id)}">Eat it on ${esc(lfDayText(mpDayOf(to)))}</button>` : ""}</li>`;
    });
  const all = [...rows, ...free];
  return all.length
    ? `<section class="mgPs"><h4>Without a meal</h4><ul class="mgLines">${all.join("")}</ul></section>`
    : "";
}
/* the next open dinner a portion still keeps for. Without a known storage time: the next day after cooking at most */
function mgRescue(b, from, byId) {
  const p = mgPrefs(),
    r = byId.get(b.recipe),
    today = lfToday(),
    own = Object.assign({}, r, p.recipes[b.recipe]);
  const last = b.frozen ? lfAdd(today, 14) : lfAdd(b.d, mpKeeps({ ...own, freeze: false }, p).days ?? 1);
  for (let d = b.d > today ? b.d : today; d <= last && lfDiff(today, d) <= 14; d = lfAdd(d, 1)) {
    const key = d + ".dinner";
    if (key !== from && !lmvWeek(lmvWeekId(d)).slots[key]) return key;
  }
  return "";
}
const mgSlotDo = (key, change, text) =>
  lmvDo(() => {
    const id = lmvWeekId(mpDayOf(key)),
      batch = lmvWeek(id).slots[key]?.batch,
      home = lmvBatches().get(batch)?.doc,
      out = {};
    for (const x of new Set([id, home].filter(Boolean)))
      Object.assign(
        out,
        lmvChange(x, (w) => {
          change(w, x === id, batch);
          return ["slots", "batches"];
        }),
      );
    return out;
  }, text);
LF_ACT.mgAte = (b) =>
  mgSlotDo(
    b.dataset.slot,
    (w, here) => here && (w.slots[b.dataset.slot] = { ...w.slots[b.dataset.slot], ok: true }),
    "Marked as eaten",
  );
LF_ACT.mgGone = (b) =>
  mgSlotDo(
    b.dataset.slot,
    (w, here, batch) => {
      if (here) delete w.slots[b.dataset.slot];
      if (w.batches[batch])
        w.batches[batch] = {
          ...w.batches[batch],
          portions: Math.max(0, (lmNumber(w.batches[batch].portions) || 0) - 1),
        };
    },
    "One portion less",
  );
/* a frozen portion becomes a batch of its own: the others stay in the fridge */
LF_ACT.mgFroze = (b) => {
  const id = lfNewId();
  return mgSlotDo(
    b.dataset.slot,
    (w, here, batch) => {
      if (here) delete w.slots[b.dataset.slot];
      const x = w.batches[batch];
      if (!x) return;
      w.batches[batch] = { ...x, portions: Math.max(0, (lmNumber(x.portions) || 0) - 1) };
      w.batches[id] = { recipe: x.recipe, name: x.name, portions: 1, d: x.d, done: true, frozen: true };
    },
    "Marked as frozen",
  );
};
LF_ACT.mgUseOn = (b) => {
  const { slot, to } = b.dataset;
  return lmvDo(
    () => {
      const from = lmvWeekId(mpDayOf(slot)),
        goal = lmvWeekId(mpDayOf(to)),
        batch = lmvWeek(from).slots[slot]?.batch;
      if (!batch || lmvWeek(goal).slots[to]) return null;
      const out = {};
      for (const id of new Set([from, goal]))
        Object.assign(
          out,
          lmvChange(id, (w) => {
            if (id === from) delete w.slots[slot];
            if (id === goal) w.slots[to] = { kind: "left", batch };
            return ["slots"];
          }),
        );
      return out;
    },
    `${lmvSlotName(to)} uses it`,
  );
};
/* what the usual breakfast needs is always at home: here is what is missing, beside what the week needs */
function mgStaples(ctx) {
  const r = ctx.recipes.find((x) => x.id === mgPrefs().breakfast);
  if (!r || !wtFood()) return [];
  const stock = lmStock(lmvPantry(), Date.now()),
    listed = lmvListed(),
    week = new Set(lmvShopData(ctx.week).flatMap((g) => g.items.filter(lmvMissing).map((i) => i.key)));
  return (r.ing || []).filter((i) => {
    const key = lmKey(i.n),
      have = stock.get(key) || [],
      need = lmUnit(i.q, i.u);
    if (week.has(key) || listed.has(key)) return false;
    if (!have.length) return true;
    const same = have.filter((x) => x.q !== null && x.u === need.u);
    return need.q !== null && same.length > 0 && same.length === have.length && lfSum(same.map((x) => x.q)) < need.q;
  });
}
const mgStaplesHtml = (ctx) => {
  const list = mgStaples(ctx);
  return list.length
    ? `<div class="mgHint"><span><b>Always at home</b>, but missing now: ${esc(mgList(list.map((i) => i.n)))}.</span><button type="button" class="tb" data-lf="mgStaple">Add to Shopping</button></div>`
    : "";
};
LF_ACT.mgStaple = () => {
  const list = mgStaples(lmvCtx());
  lmvTell(list.map((i) => i.n));
};
/* while a draft is open, the list shows what it would need; nothing of it is sent before the plan is saved */
const mgDraftShop = (ctx) =>
  mgOn() && Object.keys(mg.d.plan).length ? { ...ctx, week: mgWeekAfter(mg.d), preview: true } : null;
const mgPrepPanels = (ctx) => mgCookPanel(ctx) + lmvShopPanel(mgDraftShop(ctx) || ctx);

/* Morrow Table says that something was cooked: the planned dish of that recipe is marked, with the portions that were made */
function mgCookedThere({ recipeId, portions }) {
  const ids = new Set(
      (wfLink.recipes || [])
        .filter((r) => r.tid === recipeId)
        .flatMap((r) => [r.id.slice(4), r.id.slice(4).replace(/^kn-/, "")]),
    ),
    today = lfToday();
  const hit = [...lmvBatches().values()]
    .filter((b) => ids.has(b.recipe) && !b.done && b.d && Math.abs(lfDiff(b.d, today)) <= 1)
    .sort((a, b) => Math.abs(lfDiff(a.d, today)) - Math.abs(lfDiff(b.d, today)))[0];
  if (!hit) return;
  lmvDo(
    () =>
      lmvChange(hit.doc, (w) => {
        w.batches[hit.id] = { ...w.batches[hit.id], done: true, d: today, ...(portions > 0 && { portions }) };
        return ["batches"];
      }),
    `${hit.name}: cooked${portions > 0 && portions !== hit.made ? `, ${lfCount(portions, "portions")} instead of ${hit.made}` : ""}`,
  );
}
