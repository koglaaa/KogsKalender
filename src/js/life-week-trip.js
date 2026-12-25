/* ---- Life, next week: days that are different ----
   A trip (see life-week-rules.js) comes from the calendar or is added by hand. The calendar only says when it is; what it
   means is asked once, in at most three steps: what is it · can you train there · what should happen to the rest.
     nwTripSteps(ctx, t) → [[question id, label, open]]     nwTripOf(question id) → the trip
   Its answers count for this trip only. A profile (nwProfiles) is a set of such answers with a name. */
const nwTripId = (t) => "trip:" + t.key;
const nwTripKey = (id) => id.slice(5, id.lastIndexOf(":"));
const nwTripOf = (id) => nw.trips.find((t) => t.key === nwTripKey(id));
const NW_POLS = [
  ["yes", "Plan", "gets a time in the calendar"],
  ["flex", "Optional", "only if you like, no time is set"],
  ["ask", "Ask", "nothing is planned until you decide"],
  ["no", "Skip", "not on these days"],
];
const NW_IS = {
  away: ["I am away", "you choose what still happens there"],
  home: ["I'm home, but busy for part of the time", "the remaining time can be planned"],
  free: ["Keep these days completely free", "nothing is planned on them"],
  usual: ["Plan as usual", "it changes nothing"],
  later: ["Decide later", "nothing is planned there until then"],
};
/* the answers people give most often; "area:…" and "cat:*" stand for all goals of an area and all tasks */
const NW_PROFILES = [
  { id: "p-holiday", name: "Holiday away", is: "away", pol: { "cat:*": "no", cook: "no", shop: "no", "area:reading": "flex", "*": "no" } },
  {
    id: "p-family",
    name: "Visiting family",
    is: "away",
    pol: { "cat:*": "no", cook: "no", shop: "no", "area:reading": "flex", "area:study": "flex", "*": "flex" },
  },
  {
    id: "p-business",
    name: "Business trip",
    is: "away",
    pol: { "cat:Tutoring": "yes", "cat:Uni": "yes", "cat:Privat": "no", cook: "no", shop: "no", "area:study": "flex", "*": "flex" },
  },
  {
    id: "p-home",
    name: "Holiday at home",
    is: "home",
    pol: { "cat:Tutoring": "no", "cat:Uni": "no", "area:study": "no", "area:career": "no", "*": "yes" },
  },
  {
    id: "p-exam",
    name: "Exam preparation",
    is: "home",
    pol: { "cat:Tutoring": "ask", "area:study": "yes", "cat:Uni": "yes", "*": "flex" },
  },
];
const nwProfiles = () => [...nwPref().profiles, ...NW_PROFILES];

/* ---------- what it changes ---------- */
/* the activities this week is about: goals with a target, categories with tasks, cooking and shopping */
function nwActivities(ctx) {
  const tasks = nwTaskList(),
    cats = [...new Set(tasks.map((t) => t.act))].sort(),
    meals = nwMeals();
  return [
    ...ctx.goals.filter((g) => g.auto !== "ignore" && g.usual > 0).map((g) => ({ act: g.act, name: g.name, area: g.area })),
    ...cats.map((act) => ({
      act,
      name: `${NW_CAT_NAMES[act.slice(4)] || act.slice(4)} tasks`,
      n: tasks.filter((t) => t.act === act).length,
    })),
    ...(meals?.cook.length ? [{ act: "cook", name: "Cooking" }] : []),
    ...(meals?.shop ? [{ act: "shop", name: "Groceries" }] : []),
  ];
}
const NW_CAT_NAMES = { Uni: "University", Tutoring: "Tutoring", Privat: "Personal" };
const nwAllActs = () => ["cat:Uni", "cat:Tutoring", "cat:Privat", "cook", "shop", ...nwGoals().map((g) => g.act)];
/* the policy a profile gives an activity */
const nwProfilePol = (p, a) =>
  p?.[a.act] || (a.area && p?.["area:" + a.area]) || (a.act.startsWith("cat:") && p?.["cat:*"]) || p?.["*"] || "";
function nwTripPreset(t, a) {
  if (t.pol?.[a.act]) return t.pol[a.act];
  const own = nwProfilePol(t.prof, a);
  if (own) return own;
  if (t.is === "home") return "yes";
  if (a.area === "reading") return "flex";
  return "no";
}
/* who works out is asked about it only when something would be trained */
const nwTrains = (ctx) => ctx.goals.filter((g) => g.area === "fitness" && g.usual > 0 && !["ignore", "manual"].includes(g.auto));
function nwTripSteps(ctx, t) {
  const id = nwTripId(t),
    name = t.name;
  const out = [[id + ":what", name, !t.is]];
  if (t.is === "away" && nwTrains(ctx).length && t.days?.length !== 1) out.push([id + ":train", "Training there", !t.gym]);
  if (t.is === "away" || t.is === "home") out.push([id + ":acts", "What you do there", !t.set]);
  return out;
}
/* a trip is stored with everything known about it, so that a later change of its dates is noticed */
function nwTripSet(t, fields) {
  const { again, ...rest } = t;
  nw.answers.trips = { ...nw.answers.trips, [t.key]: { ...rest, ...fields } };
}
function nwTripForget(t) {
  nw.answers.q = Object.fromEntries(Object.entries(nw.answers.q).filter(([k]) => !k.startsWith(nwTripId(t) + ":") || k.endsWith(":what")));
}
/* "Wed 30.12.–Sat 2.1." */
const nwTripSpan = (t) => (t.from === t.to ? lfDayText(t.from) : `${lfDayText(t.from)}–${lfDayText(t.to)}`);

/* ---------- the cards ---------- */
function nwTripCard(ctx, id) {
  const t = nwTripOf(id);
  if (id.endsWith(":train")) return nwTrainCard(ctx, id, t);
  if (id.endsWith(":acts")) return nwActsCard(ctx, id, t);
  const text = t.again
    ? `${nwTripSpan(t)}. The dates have changed, so please answer again.`
    : `${nwTripSpan(t)}, from your calendar. The calendar entry is not changed.`;
  const profile = (p) =>
    `<button type="button" class="tb" data-lf="nwProfile" data-q="${esc(id)}" data-p="${esc(p.id)}">${esc(p.name)}</button>`;
  const own = `<p class="nwMore">Or choose a ready-made answer:</p><div class="nwPf">${nwProfiles().map(profile).join("")}</div>`;
  const drop = t.manual
    ? `<p class="nwMore"><button type="button" class="nwLk" data-lf="nwTripDrop" data-q="${esc(id)}">Remove these days</button></p>`
    : "";
  const list = Object.entries(NW_IS).map(([k, [label, does]]) =>
    nwBtn("nwTripIs", label, does, { q: id, v: k }, (t.is || "away") === k ? "pri" : ""),
  );
  return nwCard(
    `How does “${t.name}” change your week?`,
    t.manual ? nwTripSpan(t) + ", added by you." : text,
    `<div class="nwAs">${list.join("")}</div>${own}${drop}`,
  );
}
LF_ACT.nwTripIs = (b) => {
  const t = nwTripOf(b.dataset.q),
    { v } = b.dataset;
  nwDo(() => {
    nwTripForget(t);
    nwTripSet(t, { is: v, set: false, gym: "", prof: null, pol: {}, win: null });
    nwAnswer(b.dataset.q, NW_IS[v][0].toLowerCase().replace(/^i am /, ""));
    nwRedraft();
  });
};
LF_ACT.nwProfile = (b) => {
  const t = nwTripOf(b.dataset.q),
    p = nwProfiles().find((x) => x.id === b.dataset.p);
  nwDo(() => {
    nwTripForget(t);
    nwTripSet(t, { is: p.is, set: false, gym: p.pol["area:fitness"] ? "profile" : "", prof: p.pol, pol: {}, win: null });
    nwAnswer(b.dataset.q, p.name);
  });
};
LF_ACT.nwTripDrop = (b) => {
  const t = nwTripOf(b.dataset.q);
  nwDo(() => {
    nwTripSet(t, { gone: true, is: "usual" });
    nw.trips = nw.trips.filter((x) => x !== t);
    nw.step = nwNext();
    nwRedraft();
  });
};

const NW_GYM = [
  ["yes", "Yes, on any day", "sessions can be planned there"],
  ["some", "On some days", "you pick them"],
  ["alt", "Another workout instead", "only if you like, no time is set"],
  ["ask", "Not sure yet", "nothing is planned there until you know"],
  ["no", "No, train before and after", "fewer sessions this week"],
];
function nwTrainCard(ctx, id, t) {
  const names = nwList(nwTrains(ctx).map((g) => g.name));
  if (nw.pick?.id !== id)
    nw.pick = {
      id,
      list: nwDays()
        .filter((d) => lrOnDay(t, d))
        .map((d) => ({
          d,
          label: lfDayText(d),
          on: t.win
            ? Object.values(t.win)
                .flat()
                .some((w) => w.d === d)
            : false,
        })),
    };
  if (nw.pick.some) {
    const n = nw.pick.list.filter((x) => x.on).length;
    return nwCard(
      "On which days can you train?",
      names,
      `${nwChips()}<div class="nwAs">${n ? nwBtn("nwGym", `These ${lfCount(n, "days")}`, "", { q: id, v: "days" }, "pri") : ""}${nwBtn("nwGymBack", "Back")}</div>`,
    );
  }
  const list = NW_GYM.map(([v, label, does]) => nwBtn("nwGym", label, does, { q: id, v }, v === (t.gym || "no") ? "pri" : ""));
  return nwCard(`Can you train during “${t.name}”?`, names + ".", `<div class="nwAs">${list.join("")}</div>`);
}
LF_ACT.nwGymBack = () => {
  nw.pick.some = false;
  lfDraw();
};
LF_ACT.nwGym = (b) => {
  const { v, q } = b.dataset;
  if (v === "some") {
    nw.pick.some = true;
    return lfDraw();
  }
  const t = nwTripOf(q),
    acts = nwTrains(nwCtx()).map((g) => g.act),
    days = nw.pick.list.filter((x) => x.on).map((x) => x.d),
    pol = { yes: "yes", days: "yes", alt: "flex", ask: "ask", no: "no" }[v];
  nwDo(() => {
    const win = v === "days" ? Object.fromEntries(acts.map((a) => [a, days.map((d) => ({ d, from: 0, to: 24 }))])) : null;
    nwTripSet(t, { gym: v, pol: { ...t.pol, ...Object.fromEntries(acts.map((a) => [a, pol])) }, win });
    const say = {
      yes: "any day",
      alt: "another workout",
      ask: "not sure yet",
      no: "before and after",
      days: nwList(days.map((d) => lfDayText(d))),
    };
    nwAnswer(q, say[v]);
    nwRedraft();
  });
};

const nwHourOpts = (from, to, word) => [
  [word === "leave" ? 0 : 24, word === "leave" ? "whole day" : "whole day"],
  ...Array.from({ length: to - from + 1 }, (_, i) => [from + i, `${from + i}:00`]),
];
const NW_WAYS = [0, 30, 60, 90, 120, 180, 240, 360].map((m) => [m, m ? effTxt(m) : "none"]);
function nwActsPick(ctx, id, t) {
  if (nw.pick?.id === id) return nw.pick;
  const hour = (ms, d) => Math.round((ms - lwAt(d, 0)) / 36e5);
  nw.pick = {
    ...{ id, list: [], pol: Object.fromEntries(nwActivities(ctx).map((a) => [a.act, nwTripPreset(t, a)])) },
    ...{ s: hour(t.s, t.from), e: hour(t.e, t.to), travel: t.travel || 0, prep: t.prep || 0 },
  };
  return nw.pick;
}
function nwActsCard(ctx, id, t) {
  const p = nwActsPick(ctx, id, t),
    acts = nwActivities(ctx);
  const row = (a) =>
    `<li><span><b>${esc(a.name)}</b></span><span class="lfRd" role="radiogroup" aria-label="${esc(a.name)}">${NW_POLS.map(([v, label, does]) => `<label title="${does}"><input type="radio" name="nwP_${esc(a.act)}" value="${v}" data-lfc="nwPol" data-act="${esc(a.act)}"${p.pol[a.act] === v ? " checked" : ""}><span>${label}</span></label>`).join("")}</span></li>`;
  const sel = (k, label, opts) =>
    `<label>${label}<select data-lfc="nwTripWhen" data-k="${k}" id="nwTw_${k}">${lfOptions(
      opts.map(([v, l]) => [String(v), l]),
      String(p[k]),
    )}</select></label>`;
  const when =
    t.is === "away"
      ? `<div class="nwTw">${sel("s", `Leave ${lfDayText(t.from)}`, nwHourOpts(6, 22, "leave"))}${sel("e", `Back ${lfDayText(t.to)}`, nwHourOpts(8, 23, "back"))}${sel("travel", "Travel time, each way", NW_WAYS)}${sel("prep", "Time to pack", NW_WAYS.slice(0, 5))}</div>`
      : "";
  const keep = `<p class="nwMore"><button type="button" class="nwLk" data-lf="nwProfileKeep" data-q="${esc(id)}">Save these answers for other trips</button></p>`;
  const body = `${when}${acts.length ? `<ul class="nwTs nwPo4">${acts.map(row).join("")}</ul>` : ""}<div class="nwAs">${nwBtn("nwActs", "Use these answers", "for these days only", { q: id }, "pri")}</div>${keep}`;
  return nwCard(`What do you want to do ${t.is === "away" ? "while you are away" : "on these days"}?`, `“${t.name}”, ${nwTripSpan(t)}. Optional means: only if you like, no time is set.`, body);
}
LF_ACT.nwPol = (f) => {
  nw.pick.pol = { ...nw.pick.pol, [f.dataset.act]: f.value };
  lfDraw();
};
LF_ACT.nwTripWhen = (f) => {
  nw.pick[f.dataset.k] = +f.value;
  lfDraw();
};
LF_ACT.nwActs = (b) => {
  const t = nwTripOf(b.dataset.q),
    p = nw.pick,
    away = t.is === "away";
  nwDo(() => {
    const when = away ? { s: lwAt(t.from, p.s * 60), e: lwAt(t.to, p.e * 60), travel: p.travel, prep: p.prep } : {};
    nwTripSet(t, { ...when, pol: { ...p.pol, "*": "ask" }, set: true });
    const n = (v) => Object.values(p.pol).filter((x) => x === v).length;
    nwAnswer(
      b.dataset.q,
      [
        [n("yes"), "planned"],
        [n("flex"), "optional"],
        [n("ask"), "to decide"],
        [n("no"), "skipped"],
      ]
        .filter((x) => x[0])
        .map((x) => x.join(" "))
        .join(", ") || "nothing",
    );
    nwRedraft();
  });
};
LF_ACT.nwProfileKeep = (b) => {
  lfPop(
    b,
    `<div class="nwPo"><h4>Name for these answers</h4><input id="nwPn" maxlength="40" autocomplete="off" autofocus aria-label="Name for these answers"><div class="lfPopA"><span class="lfSp"></span><button type="button" class="tb pri" data-enter data-once data-lf="nwProfileSave" data-q="${esc(b.dataset.q)}">Save</button></div></div>`,
    "Name for these answers",
  );
};
LF_ACT.nwProfileSave = async (b) => {
  const name = $("nwPn").value.trim();
  if (!name) return $("nwPn").focus();
  const p = { id: "own" + lfNewId(), name, is: nwTripOf(b.dataset.q).is, pol: { ...nw.pick.pol } };
  if (await nwPrefSave({ profiles: [...nwPref().profiles, p] })) {
    lfPopClose();
    toast(`“${name}” saved. You can choose it for other trips.`);
  }
};

/* ---------- days away that are not in the calendar ---------- */
LF_ACT.nwAddTrip = (b) => {
  const days = nwDays()
    .filter((d) => d >= lfToday())
    .map((d) => [d, lfDayText(d)]);
  const sel = (id, label, v) => `<label>${label}<select id="${id}">${lfOptions(days, v)}</select></label>`;
  lfPop(
    b,
    `<div class="nwPo"><h4>Which days are different?</h4><input id="nwAn" maxlength="80" autocomplete="off" value="Away" aria-label="Name"><div class="nwTw">${sel("nwT1", "From", days[0]?.[0])}${sel("nwT2", "Until", days.at(-1)?.[0])}</div><p class="lfErr" id="nwPe" role="alert"></p><div class="lfPopA"><span class="lfSp"></span><button type="button" class="tb pri" data-enter data-lf="nwTripAdd">Continue</button></div></div>`,
    "Add a trip or days off",
  );
};
LF_ACT.nwTripAdd = () => {
  const [from, to] = [$("nwT1").value, $("nwT2").value],
    name = $("nwAn").value.trim() || "Away";
  if (to < from) return ($("nwPe").textContent = "The last day is before the first one.");
  const key = "own_" + from + "_" + Date.now().toString(36),
    t = {
      key,
      ids: [],
      manual: true,
      name,
      from,
      to,
      days: lrDaysOf(from, to),
      is: "",
      pol: {},
      s: lwAt(from, 0),
      e: lwAt(to, 1440),
      sig: from + "~" + to,
    };
  lfPopClose();
  nwDo(() => {
    nw.answers.trips = { ...nw.answers.trips, [key]: t };
    if (!nw.way) nw.way = "guided";
    nw.step = nwTripId(t) + ":what";
    nw.jump = true;
  });
};
