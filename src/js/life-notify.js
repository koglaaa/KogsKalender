/* ---- Life notifications: settings, a quiet toast in the app and system notifications in the installed app ----
   One at a time, never over a dialog or while typing. Which ones are due is decided by lfPush in the core. Before anything
   is shown, the window claims it in the stored state, so that two open windows do not say the same thing twice.
   The page can only do this while it is open: nothing arrives while the app is closed. */
const LF_NT_LEAST = { minimal: 70, balanced: 50, proactive: 30 };
const LF_NT_BREAK = 20 * 6e4;
const LF_NT_LEVELS = {
  minimal: ["Minimal", "Only what cannot wait."],
  balanced: ["Balanced", "Also open sessions, deadlines and weeks that still need planning."],
  proactive: ["Proactive", "Also suggestions, milestones and good news."],
};
/* the settings with everything filled in */
function lfNtOf(plan) {
  const n = plan?.notify || {};
  return {
    ...{ max: 3, quietFrom: 21, quietTo: 8, morning: true, weekly: true, system: false },
    ...n,
    level: LF_NT_LEAST[n.level] ? n.level : "balanced",
    areas: n.areas || {},
  };
}

/* ---------- the installed app ---------- */
/* state: "browser" | "install" (the app can be installed or opened) | "prompt" | "granted" | "denied" | "unavailable" */
const lfNtSys = { dk: null, state: "browser" };
async function lfNtState() {
  const dk = lfNtSys.dk;
  if (!dk?.notification) return;
  try {
    lfNtSys.state = await dk.permissions.state("notifications");
  } catch (e) {
    console.error(e);
    lfNtSys.state = "unavailable";
  }
}
async function lfNotifyInit(dk) {
  lfNtSys.dk = dk;
  if (dk?.notification && dk.permissions) await lfNtState();
  else {
    const state = await dk?.install?.state().catch(() => "");
    if (state === "available" || state === "installed") lfNtSys.state = "install";
  }
  if (!typingIn()) lfDraw();
}
LF_ACT.ntOn = async () => {
  /* the only place that asks for the permission: a click */
  try {
    const all = await lfNtSys.dk.permissions.request(["notifications"]);
    lfNtSys.state = all.notifications;
  } catch (e) {
    console.error(e);
    await lfNtState();
  }
  if (lfNtSys.state === "granted" && (await lfNtSave({ system: true }))) await lfNtSystem("Notifications are on.");
  lfNtAgain();
};
LF_ACT.ntOff = () => lfNtSave({ system: false });
LF_ACT.ntManage = async () => {
  try {
    await lfNtSys.dk.permissions.manage();
  } catch (e) {
    console.error(e);
    toast("The permissions could not be opened.");
  }
  await lfNtState();
  if (lfNtSys.state === "granted") await lfNtSave({ system: true });
  lfNtAgain();
};
async function lfNtSystem(text) {
  try {
    await lfNtSys.dk.notification.show({ body: text.slice(0, 300) });
    return true;
  } catch (e) {
    console.error(e);
    await lfNtState();
    lfNtAgain();
    return false;
  }
}

/* ---------- saving the settings ---------- */
/* draws even when the text is the same: a click that could not be stored must not look stored */
function lfNtAgain() {
  const el = document.querySelector("#life .lfBody");
  if (el) el.lfLast = "";
  lfDraw();
  lfNtRedraw();
}
/* change: fields, or a function of the settings as they are stored when it is its turn */
async function lfNtSave(change) {
  const id = "_life_" + lfNiYear();
  const r = await lfCommit(() => {
    const old = lf.raw.get(id),
      now = lfNtOf(old);
    const notify = { ...now, ...(typeof change === "function" ? change(now) : change) };
    return { changes: { [id]: old ? { notify } : { year: lfNiYear(), created: Date.now(), notify } } };
  });
  lfNtAgain();
  return !!r;
}
LF_ACT.ntLevel = (f) => lfNtSave({ level: f.value });
LF_ACT.ntMax = (b) => lfNtSave((n) => ({ max: lfClamp(1, 9, lfN(n.max, 3) + +b.dataset.by) }));
LF_ACT.ntHour = (f) => lfNtSave({ [f.name]: +f.value });
LF_ACT.ntCheck = (f) => lfNtSave({ [f.name]: f.checked });
LF_ACT.ntArea = (b) => lfNtSave((n) => ({ areas: { ...n.areas, [b.dataset.v]: n.areas[b.dataset.v] === false } }));

/* ---------- panel ---------- */
function lfNtSystemRow(n) {
  const btn = (lf_, text) => `<button type="button" class="tb" data-once data-lf="${lf_}">${text}</button>`;
  const { state } = lfNtSys;
  if (state === "granted" && n.system) return ["On this computer while the app is open.", btn("ntOff", "Turn off")];
  if (state === "granted" || state === "prompt")
    return ["Off. Messages of the system while the app is open.", btn("ntOn", "Turn on")];
  if (state === "denied")
    return ["Not allowed for this app. You can change that in its permissions.", btn("ntManage", "Permissions")];
  if (state === "unavailable") return ["Not available right now. The permission could not be read.", ""];
  const how = state === "install" ? " Install or open it with “Install app” at the top." : "";
  return ["System notifications need the installed app." + how, ""];
}
function lfNtHours(name, value, label) {
  const at = Math.floor(lfMinOfDay(value, 0) / 60) % 24;
  const opts = Array.from(
    { length: 24 },
    (_, h) => `<option value="${h}"${h === at ? " selected" : ""}>${lfPad(h)}:00</option>`,
  );
  return `<select class="lfSel" name="${name}" id="nt_${name}" data-lfc="ntHour" aria-label="${label}">${opts.join("")}</select>`;
}
function lfNtPanel() {
  const n = lfNtOf(lfNiPlan()),
    areas = LF_AREAS.filter((a) => lfNiGoals().some((g) => g.area === a)),
    [text, button] = lfNtSystemRow(n);
  const levels = Object.entries(LF_NT_LEVELS).map(([id, [name]]) => [id, name]);
  const step = (by, sign, word) =>
    `<button type="button" data-lf="ntMax" data-by="${by}" aria-label="${word}">${sign}</button>`;
  const area = (a) =>
    `<button type="button" class="ivAr" data-lf="ntArea" data-v="${a}" aria-pressed="${n.areas[a] !== false}">${LF_AREA_NAMES[a]}</button>`;
  const check = (name, label) =>
    `<label class="ivCk"><input type="checkbox" name="${name}" id="nt_${name}" data-lfc="ntCheck"${n[name] ? " checked" : ""}>${label}</label>`;
  const row = (label, html, cls = "") => `<div class="ivSr ${cls}"><span>${label}</span><div>${html}</div></div>`;
  return (
      row(
        "How much",
        `${lfRadios("ntLevel", levels, n.level, 'data-lfc="ntLevel"')}<small>${LF_NT_LEVELS[n.level][1]}</small>`,
      ) +
      row(
        "A day",
        `<span class="lfNi ivMx">${step(-1, "−", "Fewer")}<b>${n.max}</b>${step(1, "+", "More")}</span><em>at most</em>`,
      ) +
      row(
        "Quiet",
        `${lfNtHours("quietFrom", n.quietFrom, "Quiet from")}<em>to</em>${lfNtHours("quietTo", n.quietTo, "Quiet until")}`,
      ) +
      row("About", areas.map(area).join("")) +
      row("Briefing", check("morning", "Every morning") + check("weekly", "On Mondays, the week")) +
      row("System", `<p>${text}</p>${button}`, "ivSy")
  );
}
/* their own dialog, opened from Settings and from Insights */
LF_ACT.ntOpen = () => {
  $("wsSetDlg")?.close();
  lfDlg("ivSet", { title: "Notifications", sub: "They come only while the app is open.", body: lfNtPanel(), cls: "small" });
};
function lfNtRedraw() {
  const d = $("ivSet");
  if (!d?.open) return;
  const key = focusKey(document.activeElement);
  d.querySelector(".lfDb").innerHTML = lfNtPanel();
  if (key) d.querySelector(key)?.focus();
}
LF_SLOTS.insightActs = () => `<button type="button" class="tb" data-lf="ntOpen">Notifications …</button>`;

/* ---------- what is due ---------- */
/* one line for the morning. No amounts and nothing about money: it can be read over the shoulder */
function lfNtMorning(ctx, weekly) {
  const today = lfYmd(ctx.now),
    last = weekly ? lfAdd(lfWeekStart(today), 6) : today;
  const plan = ctx.sessions
    .filter((b) => b.state === "planned" && b.s > ctx.now && lfYmd(b.s) <= last)
    .map((b) => ({ b, goal: ctx.goals.find((g) => g.id === b.g) }))
    .filter((x) => x.goal && x.goal.area !== "finance");
  const due = [...items.values()].filter((t) => !t.done && t.due && t.due <= last).length,
    first =
      plan[0] && `${weekly ? lfDayText(lfYmd(plan[0].b.s)) + " " : ""}${lfTime(plan[0].b.s)} ${plan[0].goal.name}`;
  const parts = weekly
    ? [plan.length ? `${lfCount(plan.length, "sessions")} planned, first ${first}` : "no session planned yet"]
    : [plan.length ? plan.map((x) => `${lfTime(x.b.s)} ${x.goal.name}`).join(", ") : "no session planned"];
  if (due) parts.push(lfCount(due, "tasks") + " due");
  return (weekly ? "This week: " : "Today: ") + parts.join(". ") + ".";
}
/* the briefings that belong to this morning, between the end of the quiet hours and noon */
function lfNtBriefs(ctx, n) {
  const now = new Date(ctx.now),
    today = lfYmd(ctx.now),
    monday = lfDow(today) === 0;
  if (now.getHours() >= 12 || !ctx.goals.some((g) => ctx.stats.get(g.id).state !== "waiting")) return [];
  if (monday && n.weekly)
    return [{ key: "briefing:" + lfWeekKey(today), area: "plan", score: 100, body: lfNtMorning(ctx, true) }];
  return n.morning ? [{ key: "briefing:" + today, area: "plan", score: 100, body: lfNtMorning(ctx, false) }] : [];
}
/* what may be read by others: amounts and names of money goals stay out */
const lfNtText = (i) => lfMask(i.body || i.private || `${i.title}. ${i.text}`).replace(/\s+/g, " ").slice(0, 300);
function lfNtDue() {
  const { ctx, list } = lfNiNow(),
    notify = lfNtOf(ctx.plan);
  if (!ctx.goals.length) return [];
  const fresh = list.filter((i) => !lfNiShown.has(i.key));
  return lfPush([...lfNtBriefs(ctx, notify), ...fresh], { notify }, ctx.state, Date.now());
}

/* the claimed one as it is now, or null when it is over or switched off */
function lfNtStill({ key, day }) {
  const { ctx, list } = lfNiNow(),
    notify = lfNtOf(ctx.plan),
    now = [...lfNtBriefs(ctx, notify), ...list].filter((i) => i.key === key);
  /* the claim itself has used up one of the day, so the day's list is left out here */
  const [still] = day === lfToday() ? lfPush(now, { notify }, {}, Date.now()) : [];
  return still ? { ...still, day } : null;
}

/* ---------- one window says it ---------- */
/* true when this window may show it: written with an own mark, and still there after other windows had their chance */
async function lfNtClaim(key, max) {
  const day = lfToday(),
    mark = lfNewId(),
    doc = col.doc("_ls");
  const read = async () => {
    const snap = await doc.get(),
      shown = snap.exists ? snap.data().shown : null;
    return shown?.day === day ? shown : { day, keys: [] };
  };
  const shown = await read();
  if (shown.keys.includes(key) || shown.keys.length >= max) return false;
  const next = { day, keys: [...shown.keys, key], by: { ...shown.by, [key]: mark } };
  if (!(await lfCommit(() => ({ changes: { _ls: { shown: next } } }), { quiet: true }))) return false;
  await new Promise((go) => setTimeout(go, 1500));
  return (await read()).by?.[key] === mark;
}

/* ---------- showing ---------- */
let lfNtLast = 0,
  lfNtHeld = null,
  lfNtBusy = false;
const lfNtAway = () => document.hidden || !document.hasFocus();
/* a toast would be in the way, or would replace one with an "Undo" */
function lfNtInTheWay() {
  const a = document.activeElement;
  if (document.querySelector("dialog[open],#lfPop") || $("toast").classList.contains("on")) return true;
  return !!a?.matches?.(TYPING) || !!a?.isContentEditable || pointerDown || !!gridDragging();
}
/* "system" | "toast" | "" (not now) */
function lfNtWay() {
  const n = lfNtOf(lfNiNow().ctx.plan);
  if (lfNtAway()) return n.system && lfNtSys.state === "granted" ? "system" : "";
  /* in Life itself the inbox and the dashboard already say it */
  return tab === "life" || lfNtInTheWay() ? "" : "toast";
}
async function lfNtShow(i, way) {
  if (way === "system") return lfNtSystem(lfNtText(i));
  const open = () => (i.body && i.key.includes("-W") && lfHasView("week") ? lfGo("week") : lfGo("insights"));
  toast(lfNtText(i), null, 9000, { label: "Open", fn: open });
  return true;
}
async function lfNtTick() {
  if (lfNtBusy || !loaded || !col || isPhone() || Date.now() - lfNtLast < LF_NT_BREAK) return;
  const way = lfNtWay();
  if (!way) return;
  /* claimed before, but something came in between: only if it still holds, today and outside the quiet hours */
  if (lfNtHeld) lfNtHeld = lfNtStill(lfNtHeld);
  const next = lfNtHeld || lfNtDue()[0];
  if (!next) return;
  lfNtBusy = true;
  try {
    if (!lfNtHeld && !(await lfNtClaim(next.key, lfNtOf(lfNiNow().ctx.plan).max))) return;
    const now = lfNtWay();
    lfNtHeld = now ? null : { day: lfToday(), ...next };
    if (!now) return;
    lfNtLast = Date.now();
    await lfNtShow(next, now);
  } catch (e) {
    console.error(e);
  } finally {
    lfNtBusy = false;
  }
}
/* not in the first seconds, when the page is still being read */
setTimeout(() => {
  lfNtTick();
  setInterval(lfNtTick, 6e4);
}, 8000);
