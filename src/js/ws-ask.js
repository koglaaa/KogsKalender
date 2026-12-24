/* ---- Workspace: the assistant, a conversation with Claude ----
   Claude reads through the tools of ws-ask-tools.js, only in the areas that are switched on, and can only propose.
   Proposals are shown and, after a click, written by ws-ask-apply.js. The checks are in ws-ask-core.js.

   _wa {at, msgs: [{id, role: "user"|"assistant", text, at, used: [{a: area, t: text}], actions: [action], err?}]}
     action = what waCheck gives + {id, status, clash, base?, eventId?, calId?, docId?, was?, moved?, tried?, err?}
     status   draft | saving | added | failed | changed (since the proposal) | back (taken back) | off (dismissed)
   waSave(fn) is the only way to change it: fn gets the copy stored now, so that another window's news stays.
   wsAsk(text) asks a question, wsOpenProposals() → number for the sidebar */
const WA_AREAS = [
  ["calendar", "Calendar", "Appointments and free time"],
  ["tasks", "Tasks", "Open tasks with deadlines and planned times"],
  ["goals", "Goals", "Goals, sessions and insights of Life"],
  ["hours", "Hours", "Logged work"],
  ["food", "Food", "Stock, shopping and recipes"],
  ["money", "Money", "Money goals with their amounts (needs Goals)"],
];
const WA_HISTORY = 12;
let waRun = null,
  waErr = "",
  waNone = false,
  waTyped = "",
  waJump = true,
  /* answered, but not stored yet: tried again with the next change */
  waLost = [];
let waQueue = Promise.resolve();

/* ---------- stored ---------- */
/* money is off until it is switched on, everything else the other way round */
function waScopes() {
  const kept = wsSet().scopes || {};
  return Object.fromEntries(WA_AREAS.map(([id]) => [id, id === "money" ? kept.money === true : kept[id] !== false]));
}
/* for reading only */
function waMsgs() {
  const msgs = wsDocs.get("_wa")?.msgs || [];
  return [...msgs, ...waLost.filter((m) => !msgs.some((x) => x.id === m.id))];
}
const waActions = () => waMsgs().flatMap((m) => m.actions || []);
const waFind = (id) => waActions().find((a) => a.id === id);
const waIsOpen = (a) => a.status === "draft" || a.status === "changed";
function wsOpenProposals() {
  const now = Date.now(),
    recent = waMsgs().filter((m) => m.at > now - 7 * LF_DAY_MS);
  return recent.flatMap((m) => m.actions || []).filter((a) => waIsOpen(a) && !(a.s < now)).length;
}
/* fn(chat) changes the stored conversation; false = nothing to do. → true when stored */
function waSave(fn) {
  const run = waQueue.then(async () => {
    if (!col) {
      toast("No connection to storage.");
      return false;
    }
    let chat;
    try {
      const snap = await col.doc("_wa").get();
      chat = (snap.exists && snap.data()) || {};
    } catch (e) {
      fail(e);
      return false;
    }
    const lost = waLost.filter((m) => !chat.msgs?.some((x) => x.id === m.id));
    chat = structuredClone({ msgs: [...(chat.msgs || []), ...lost] });
    if (fn(chat) === false) return false;
    const stored = await wsPut("_wa", waTrim({ ...chat, at: Date.now() }));
    if (stored) waLost = waLost.filter((m) => !lost.includes(m));
    return stored;
  });
  waQueue = run.catch((e) => console.error(e));
  return run;
}
/* fields(action) → what changes in it, or null */
const waSet = (ids, fields) =>
  waSave((chat) => {
    let n = 0;
    for (const m of chat.msgs)
      m.actions = m.actions?.map((a) => {
        const next = ids.includes(a.id) ? fields(a) : null;
        if (next) n++;
        return next ? { ...a, ...next } : a;
      });
    return n > 0;
  });

/* ---------- asking ---------- */
const WA_ERRORS = {
  none: "The Guide only works while this page is open in Claude. The buttons below work without it.",
  not_granted: "Claude was not allowed to answer here. Allow it when you are asked, or open the page in Claude.",
  rate_limited: "Too many questions at the moment. Please try again in a few minutes.",
};
const waErrText = (e) => WA_ERRORS[e?.code] || "Claude could not be reached. Please try again.";
async function wsAsk(text) {
  const q = String(text || "")
    .trim()
    .slice(0, 4000);
  if (!q) return;
  if (waRun) {
    waFill(q);
    toast("An answer is still being written. Your question is in the field.");
    return;
  }
  const ctl = new AbortController(),
    run = { id: lfNewId(), q, at: Date.now(), text: "", used: [], actions: [], drop: [], doing: "", ctl };
  run.scopes = waScopes();
  waRun = run;
  waErr = "";
  waJump = true;
  waDraw();
  try {
    const sample = (await window.claude?.use?.("sample")) ?? null;
    if (waRun !== run) return;
    waNone = !sample;
    if (!sample) throw { code: "none" };
    const onText = (x) => {
      if (waRun !== run) return;
      run.text = x.text;
      waLive();
    };
    const r = await sample(waPrompt(run), { onText, signal: ctl.signal, tools: waTools(run) });
    if (waRun !== run) return;
    run.text = r?.text || run.text;
    await waEnd(run, r?.truncated ? "The answer was too long and is cut off here." : "");
  } catch (e) {
    /* after Stop everything is stored already */
    if (waRun !== run) return;
    console.error(e);
    await waEnd(run, waErrText(e));
  }
}
/* an answer without any text or proposal is no answer: the question goes back into the field */
async function waEnd(run, err) {
  waRun = null;
  const text = run.text.trim().slice(0, 20000);
  if (!text && !run.actions.length) {
    waErr = err || "There was no answer. Please ask again.";
    waFill(run.q);
    waDraw();
    return;
  }
  const { id, used, actions } = run,
    answer = { ...{ id, role: "assistant", text, at: Date.now(), used, actions }, ...(err && { err }) };
  waLost.push({ id: "q" + id, role: "user", text: run.q, at: run.at }, answer);
  waDraw();
  await waSave((chat) => {
    for (const m of chat.msgs)
      for (const a of m.actions || []) if (m.id !== id && run.drop.includes(a.id) && waIsOpen(a)) a.status = "off";
  });
  waDraw();
}
LF_ACT.waStop = () => {
  const run = waRun;
  if (!run) return undefined;
  run.ctl.abort();
  return waEnd(run, "Stopped.");
};
LF_ACT.waStart = (b) => wsAsk(b.dataset.q);
LF_ACT.waScope = async (b) => {
  const now = waScopes();
  now[b.dataset.id] = !now[b.dataset.id];
  const saved = wsSave({ scopes: now });
  waDraw();
  if (!(await saved)) waDraw();
};
LF_ACT.waNew = async () => {
  if (waAct) return toast("Proposals are being added. Please wait a moment.");
  const n = waActions().filter(waIsOpen).length;
  const text = `${lfCount(n, "proposals")} not added yet will be removed. What was added stays in your calendar and lists.`;
  if (n && !(await lfAsk({ title: "Start a new conversation?", text, yes: "New conversation" }))) return undefined;
  if (waRun) waRun.ctl.abort();
  waRun = null;
  waLost = [];
  waErr = "";
  const cleared = waQueue.then(() => wsPut("_wa", null));
  waQueue = cleared;
  await cleared;
  waDraw();
  $("waQ")?.focus();
  return undefined;
};

/* ---------- the field ---------- */
/* never over something that was typed meanwhile */
function waFill(text) {
  const field = $("waQ");
  if (field ? field.value.trim() : waTyped.trim()) return;
  waTyped = text;
  if (field) field.value = text;
}
document.addEventListener("input", (e) => {
  if (e.target.id === "waQ") waTyped = e.target.value;
});
document.addEventListener("submit", (e) => {
  if (e.target.id !== "waF") return;
  e.preventDefault();
  const field = $("waQ"),
    text = field.value.trim();
  if (!text || waRun) return field.focus();
  field.value = waTyped = "";
  wsAsk(text);
});
document.addEventListener("keydown", (e) => {
  if (e.target.id !== "waQ" || e.key !== "Enter" || e.shiftKey || e.isComposing) return;
  e.preventDefault();
  if (!e.repeat) $("waF").requestSubmit();
});

/* ---------- the page ---------- */
const waDraw = () => {
  if (tab === "assistant") wsDraw();
  else wsShell();
};
const waGoBtn = (to, text) => `<button type="button" class="tb" data-lf="wsGo" data-to="${to}">${text}</button>`;
/* what works without Claude */
const waShortcuts = () =>
  `<div class="waSh">${waGoBtn("today", "Today")}${waGoBtn("week", "Your next week")}${waGoBtn("insights", "Insights")}${waGoBtn("calendar", "Calendar")}</div>`;
function waStarters() {
  const { goals, food } = waScopes(),
    sport = lfNiGoals().find((g) => g.area === "fitness" && lfBookable(g) && !g.archived);
  return [
    "What should I do today?",
    "How much free time do I have next week?",
    goals && sport ? "Plan two gym sessions this week" : "Which tasks have no time planned yet?",
    food && (wsDoc("_wn") || lmvRecipes().length)
      ? "What can I cook with what is at home?"
      : "Which deadlines are coming up?",
  ];
}
function waStartHtml() {
  const list = waStarters().map(
    (q) => `<button type="button" class="waQs" data-lf="waStart" data-q="${esc(q)}">${esc(q)}</button>`,
  );
  return `<div class="waSt"><h3>What do you want to know?</h3><p>It reads your calendar, tasks, goals and food, answers questions and proposes events, tasks and sessions. Nothing is added until you click.</p><div class="waQl">${list.join("")}</div><p class="waWk">For a complete plan, answer a few questions in ${waGoBtn("week", "Your next week")}</p></div>`;
}
function waMsgHtml(m) {
  if (m.role === "user") return `<div class="waU">${esc(m.text)}</div>`;
  const used = (m.used || []).map((u) => u.t).join(", "),
    n = (m.actions || []).filter(waIsOpen).length;
  return `<div class="waA">${waFormat(m.text)}${m.err ? `<p class="waEr">${esc(m.err)}</p>` : ""}${
    n ? `<p class="waPn">${lfCount(n, "proposals")} on the right, not added yet.</p>` : ""
  }<p class="waUs">${used ? "Used: " + esc(used) : "Answered without your data"}</p></div>`;
}
const waLiveHtml = () =>
  `${waFormat(waRun.text)}<p class="waUs" role="status">${esc(waRun.doing || (waRun.text ? "Writing …" : "Thinking …"))}</p>`;
/* one answer grows: only its element changes, and the view follows as long as its end is in sight */
function waLive() {
  const el = $("waLive"),
    log = $("waLog");
  if (!el || !waRun) return;
  const end = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
  el.innerHTML = waLiveHtml();
  if (end) log.scrollTop = log.scrollHeight;
}
function waLogHtml() {
  const list = waMsgs().map(waMsgHtml);
  if (waRun) {
    list.push(waMsgHtml({ role: "user", text: waRun.q }));
    list.push(`<div class="waA" id="waLive" aria-busy="true">${waLiveHtml()}</div>`);
  }
  const err = waErr ? `<div class="waNo" role="alert"><p>${esc(waErr)}</p>${waNone ? waShortcuts() : ""}</div>` : "";
  return (list.length ? list.join("") : waStartHtml()) + err;
}
function waChipsHtml() {
  const on = waScopes();
  const chip = ([id, label, tip]) =>
    `<button type="button" class="waCh" data-lf="waScope" data-id="${id}" aria-pressed="${on[id]}" title="${esc(tip)}"${waRun ? " disabled" : ""}>${label}</button>`;
  return `<span>May read</span>${WA_AREAS.map(chip).join("")}`;
}
const WA_FRAME = `<div class="wsHead"><h2>${brandLogo("guide")}<small>Reads what you allow, adds nothing by itself</small></h2><span class="lfHr" id="waHr"></span></div>
<div class="wsBody waB" data-fit><section class="pn waC" aria-label="Conversation"><div class="pnb waLog" id="waLog" data-keep="waLog" role="log"></div><form id="waF"><div class="waSc" id="waSc" role="group" aria-label="Areas the Guide may read"></div><div class="waIn"><textarea id="waQ" rows="2" maxlength="4000" aria-label="Your question" placeholder="Ask something, or say what should be planned …"></textarea><span id="waGo"></span></div><p class="waKy">Enter sends, Shift and Enter starts a new line</p></form></section><div class="waS" id="waSide"></div></div>`;
/* the field is never redrawn, so the cursor stays where it is */
function waRender(el) {
  if (!$("waF")) {
    el.lfLast = "";
    el.innerHTML = WA_FRAME;
    $("waQ").value = waTyped;
    waJump = true;
  }
  const busy = !!waRun;
  lfHtml(
    $("waHr"),
    waMsgs().length ? `${WS_NEW}<button type="button" class="tb" data-lf="waNew">New conversation</button>` : WS_NEW,
  );
  lfHtml($("waSc"), waChipsHtml());
  lfHtml(
    $("waGo"),
    busy
      ? `<button type="button" class="tb" data-lf="waStop">Stop</button>`
      : `<button type="submit" class="tb pri">Ask</button>`,
  );
  lfHtml($("waLog"), waLogHtml());
  lfHtml($("waSide"), waSideHtml());
  if (!waJump) return;
  waJump = false;
  if (!waRun && !waMsgs().length) return;
  /* after the frame has put the old scroll position back */
  queueMicrotask(() => {
    if ($("waLog")) $("waLog").scrollTop = $("waLog").scrollHeight;
  });
}
wsAddPage({ id: "assistant", label: PRODUCTS.guide.name, render: waRender });
