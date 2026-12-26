/* ---- Search and commands (Ctrl+F, or the button in the sidebar) ----
   One list for everything Morrow can open or start: pages, tasks (finished ones too), events of the days that are read,
   goals, recipes, settings and actions. An action that writes only opens its form. It is apart from the filter of the
   task table; "Show all" leads there.
   Without a query: what was used last, then the most common actions. Ranking: tasks-search.js.
     an entry: {id, t: name, kind, icon: HTML, meta: what tells it from others, k: its key, run}, and what finds it when
     the name does not:  more: other words, used only while no name fits well   texts: notes, parts, ingredients
     old: finished or past, below the others
   Amounts of money are hidden here before anything is compared, unless "Show amounts" is on. */
const CK_USED = "todo-palette";
const CK_MAX = 8;
let ckUsed = [],
  ckAll = [];
try {
  ckUsed = JSON.parse(localStorage.getItem(CK_USED) || "[]").filter((x) => typeof x === "string");
} catch {
  /* not readable: the list starts empty */
}
const ckLine = (name) => wsIcon(WS_ICONS[name]);
/* [id, icon, text, words that also find it, key, what it does] */
function ckActions() {
  const form = (kind) => () => {
    openForm();
    if (kind) setKind(kind);
  };
  return [
    ["new-task", "cal", "New task", "add create", "n", form()],
    ["new-event", "week", "New event", "add create appointment calendar", "", form("event")],
    ["add-time", "clock", "Add time you worked", "log hours worked", "", () => {
      setTab("time");
      document.querySelector('#time [data-tlgo="log"]')?.click();
    }],
    ["start-work", "clock", "Start the timer", "work timer", "w", () => !tlTimer && tlGoNow()],
    ["new-goal", "goal", "Add a goal", "new create", "", () => {
      wsGo("goals");
      lfGoalForm(null);
    }],
    ["ask", "ask", "Ask the Guide", "question assistant", "a", () => {
      setTab("assistant");
      $("waQ")?.focus();
    }],
    ["scan", "food", "Scan a product", "barcode food pantry", "", () => wtGo("#scan")],
    ["month", "cal", "Show the month", "calendar view", "3", () => {
      calMode = "month";
      setTab("kalender");
    }],
    ["now", "cal", "Go to today in the calendar", "date now", "t", () => {
      anchor = today();
      save();
      if (calIds) watchRange();
      setTab("plan");
    }],
  ].map(([id, icon, t, more, k, run]) => ({ id: "do/" + id, icon: ckLine(icon), t, more, k, kind: "Action", run }));
}
/* [id, text, words that also find it, the control that takes the focus or what opens it] */
function ckSettings() {
  const at = (part, field) => () => {
    wsSetAt = part;
    LF_ACT.wsSettings();
    $(field)?.focus();
  };
  return [
    ["settings", "Settings", "options preferences", () => LF_ACT.wsSettings()],
    ["links", "Connections", "google calendar sheet backup drive", () => LF_ACT.wsLinks()],
    ...(isPhone() ? [] : [
      ["size", "Text size", "font larger smaller zoom", at("look", "wsSize_" + uiSize)],
      ["dense", "Spacing", "density compact comfortable", at("look", "wsDense_" + uiDense)],
    ]),
    ["theme", "Theme", "appearance dark light colours", at("look", "wsTheme_" + theme)],
    ["cards", "Cards on Today", "order hide", at("today", "wsC_" + wsCardList()[0]?.id)],
    ["money", "Show amounts of money", "hide ledger", at("today", "wsMoney")],
    ["hours", "Working hours", "day limit block", () => $("hrsB").click()],
    ["data", "Goal data and example day", "export csv json delete demo preview", at("data", "wsSt_data")],
    ["notify", "Notifications", "remind reminder", () => LF_ACT.ntOpen()],
  ].map(([id, t, more, run]) => ({ id: "do/" + id, icon: ckLine("set"), t, more, kind: "Setting", run }));
}
function ckPages() {
  const places = WS_PLACES.filter((p) => wsOn() || !p.shared).map((p) => ({
    ...{ id: "go/" + p.id, icon: p.shared ? ckLine(p.icon) : wsTile(p.product), t: wsPlaceText(p), more: p.tip, kind: "Page" },
    run: () => wsGo(p.id),
  }));
  const parts = [
    ["tasks", "Tasks", "plan"],
    ["time", "Time", "plan"],
    ["projects", "Projects", "plan"],
    ["goals/list", "All goals", "goals"],
    ["goals/what-if", "What if", "goals", "forecast simulation"],
    ["goals/reviews", "Reviews", "goals"],
    ["table/meals", "Meal planning", "table"],
    ["table/recipes", "Recipes", "table"],
    ["table/pantry", "Pantry", "table"],
    ["table/shopping", "Shopping", "table"],
    ...Object.entries(WS_SUBS).flatMap(([p]) => wsReadySubs(p).slice(1).map(([id, label]) => [`${p}/${id}`, label, p])),
  ].map(([hash, t, product, more = ""]) => ({
    ...{ id: "go/" + hash, icon: wsTile(product), t, meta: PRODUCTS[product].name, more, kind: "Page" },
    run: () => wsOpen("#" + hash),
  }));
  return [...places, ...parts];
}
/* a part has no row of its own in the table: its task is opened there. A finished task opens its form */
function ckTaskGo(it) {
  if (it.done || isPhone()) return openForm(it.id);
  wsOpen("#tasks");
  return dkSelect((partOf(it) || it).id);
}
function ckTasks() {
  return [...items.values()].sort(cmp).map((it) => {
    const when = it.done ? (it.doneAt ? "Done " + dshort(new Date(it.doneAt)) : "Done") : it.due ? "Due " + dshort(parse(it.due)) : "",
      of = partOf(it);
    return {
      ...{ id: "task/" + it.id, icon: `<span class="dot d-${esc(it.cat)}"></span>`, t: it.title || "", kind: "Task", old: !!it.done },
      ...{ meta: [of ? "Part of " + of.title : "", when].filter(Boolean).join(", "), texts: [...tqParts(it), it.note || ""] },
      run: () => items.has(it.id) && ckTaskGo(it),
    };
  });
}
/* what the calendar has read for the page on screen; the block of a task is found as its task */
function ckEvents() {
  const blocks = new Set([...items.values()].map((it) => it.plan?.eventId).filter(Boolean)),
    now = Date.now();
  return allEvents(false)
    .filter((x) => x.ev.summary && !blocks.has(x.ev.id))
    .sort((a, b) => a.s - b.s)
    .map((x) => ({
      ...{ id: "event/" + x.cat + "/" + x.ev.id, icon: ckLine("clock"), t: x.ev.summary, kind: "Event", old: +x.end < now },
      ...{ meta: `${x.cat}, ${dshort(x.s)}${x.allDay ? "" : " " + hm(x.s)}`, texts: [x.ev.location || ""] },
      run: () => {
        if (findEv(x.cat, x.ev.id)) return openEvDetails(x.cat, x.ev.id);
        anchor = new Date(x.s);
        return setTab("plan");
      },
    }));
}
function ckRecords() {
  const goals = lfGoals().map((g) => ({
    ...{ id: "goal/" + g.id, icon: ckLine("goal"), t: g.name || "Goal", meta: LF_AREA_NAMES[g.area] || "", kind: "Goal" },
    run: () => lfGo("goals", g.id),
  }));
  const recipes = lmvDishList().map((r) => ({
    ...{ id: "recipe/" + r.id, icon: ckLine("food"), t: r.name || "Recipe", kind: "Recipe" },
    ...{ meta: lmvMinutes(r) === null ? "" : lmvMinutes(r) + " min", texts: (r.ing || []).map((i) => i.n) },
    run: () => lmvOpenRecipe(r.id),
  }));
  return [...ckTasks(), ...ckEvents(), ...goals, ...recipes];
}
/* everything that can be found, read once when the list opens */
function ckRead() {
  const plain = [...ckPages(), ...ckActions(), ...ckSettings()],
    own = ckRecords().map((x) => {
      const t = lfMask(x.t),
        texts = (x.texts || []).filter(Boolean).map(lfMask);
      return { ...x, t, texts, meta: lfMask(x.meta || ""), all: texts.length ? [t, ...texts].join(" ") : "" };
    });
  return [...plain, ...own];
}
/* the hits, best first: names, then other words of pages and actions, then notes, parts and ingredients */
function ckHits(q) {
  const score = (x) => {
    const name = sxRank(q, x.t);
    if (name) return name + 2;
    if (x.more && sxWords(q).every((w) => sxRank(w, x.t) > 2 || sxRank(w, x.more) > 2)) return 2;
    return x.all && sxRank(q, x.all) ? 1 : 0;
  };
  const hits = ckAll.map((x, i) => ({ x, i, r: score(x) })).filter((h) => h.r),
    named = hits.some((h) => h.r >= 5);
  return hits
    .filter((h) => h.r !== 2 || !named)
    .sort((a, b) => b.r - a.r || !!a.x.old - !!b.x.old || a.i - b.i)
    .map((h) => h.x);
}
/* why an entry is there when its name does not say it */
function ckWhy(x, q) {
  if (!q || sxRank(q, x.t)) return "";
  return x.more ? sxMarkHtml(q, x.more) : (x.kind === "Recipe" ? "with " : "") + sxSnippet(x.t, x.texts || [], q);
}
/* → {hits, as: what was searched for}. When nothing is found at all, the closest known words are tried */
function ckFind(q) {
  if (!q) {
    const byId = new Map(ckAll.map((x) => [x.id, x])),
      used = ckUsed.map((id) => byId.get(id)).filter(Boolean).slice(0, 4);
    const rest = [...ckActions(), ...ckPages()].filter((x) => !used.some((u) => u.id === x.id)).slice(0, CK_MAX - used.length);
    return { as: q, hits: [...used.map((x) => ({ ...x, part: "Used last" })), ...rest.map((x) => ({ ...x, part: used.length ? "Actions" : "" }))] };
  }
  const hits = ckHits(q);
  if (hits.length) return { as: q, hits };
  const near = sxCorrect(q, ckAll.map((x) => x.t)),
    more = near ? ckHits(near) : [];
  return more.length ? { as: near, hits: more } : { as: q, hits };
}
/* what can be done with the text itself; as: what was searched for, all: not every task has room in the list */
function ckWith(q, as, tasks, all) {
  const list = {
    ...{ id: "", icon: ckLine("find"), t: `Show all ${tasks} open tasks with “${as}”`, kind: "Page" },
    run: () => {
      wsOpen("#tasks");
      dkSearch(as);
    },
  };
  const own = [
    {
      ...{ id: "", icon: ckLine("cal"), t: `New task: ${q}`, kind: "Action" },
      run: () => {
        openForm();
        $("fTitle").value = q;
      },
    },
    {
      ...{ id: "", icon: ckLine("ask"), t: `Ask Guide: ${q}`, kind: "Action" },
      run: () => {
        setTab("assistant");
        wsAsk(q);
      },
    },
  ].filter((x, i) => !i || wsOn());
  return all ? [list, ...own] : own;
}
function ckNote(q, as, n) {
  const lost = calErr ? " Events are missing: the calendar could not be read." : "";
  if (!q) return "";
  if (!n) return `Nothing found for “${q}” in pages, tasks, goals, recipes, settings and the calendar days on screen.${lost}`;
  return (as === q ? "" : `Nothing matches “${q}”. Shown: “${as}”.`) + lost;
}
function ckBuild() {
  const q = $("ckq").value.trim(),
    { hits, as } = ckFind(q),
    tasks = (list) => list.filter((x) => x.kind === "Task" && !x.old).length,
    own = q ? ckWith(q, as, tasks(hits), hits.length > CK_MAX - 2 && tasks(hits) > 1) : [],
    shown = hits.slice(0, CK_MAX - own.length),
    note = ckNote(q, as, hits.length);
  ckItems = [...shown, ...own];
  ckSel = 0;
  const row = (c, i) => {
    const head = c.part && c.part !== ckItems[i - 1]?.part ? `<li aria-hidden="true" class="ckh">${c.part}</li>` : "",
      first = q && i === shown.length ? " ckown" : "",
      why = i < shown.length ? ckWhy(c, as) : "";
    return `${head}<li role="option" id="ck${i}" class="cko${first}" aria-selected="${!i}" data-cki="${i}"><span class="cki">${c.icon}</span><span class="ckt">${i < shown.length ? sxMarkHtml(as, c.t) : esc(c.t)}${why ? `<small>${why}</small>` : ""}</span><span class="ckk">${c.k ? `<kbd>${c.k}</kbd> ` : ""}${esc([c.meta, c.kind].filter(Boolean).join(" · "))}</span></li>`;
  };
  $("ckl").innerHTML = ckItems.map(row).join("");
  $("ckl").scrollTop = 0;
  $("ckE").textContent = note;
  $("ckE").hidden = !note;
  $("ckN").textContent = q && hits.length > shown.length ? `${shown.length} of ${hits.length} results` : "";
  $("ckS").textContent = q ? note || lfCount(hits.length, "results") : "";
  $("ckq").setAttribute("aria-activedescendant", "ck0");
}
/* the mark moves, the list stays as it is */
function ckMove(to) {
  $("ck" + ckSel)?.setAttribute("aria-selected", "false");
  ckSel = (to + ckItems.length) % ckItems.length;
  $("ck" + ckSel).setAttribute("aria-selected", "true");
  $("ck" + ckSel).scrollIntoView({ block: "nearest" });
  $("ckq").setAttribute("aria-activedescendant", "ck" + ckSel);
}
function ckOpen() {
  if ($("cmdk").open) return $("cmdk").close();
  /* a form that is open stays as it is, like with every other shortcut */
  if (document.querySelector("dialog[open]")) return;
  ckAll = ckRead();
  $("ckq").value = "";
  ckBuild();
  $("cmdk").showModal();
  $("ckq").focus();
}
function ckRun(i) {
  const c = ckItems[i];
  if (!c) return;
  $("cmdk").close();
  if (c.id) ckUsed = [c.id, ...ckUsed.filter((id) => id !== c.id)].slice(0, 12);
  try {
    localStorage.setItem(CK_USED, JSON.stringify(ckUsed));
  } catch {
    /* not remembered on this device */
  }
  c.run();
}
$("ckq").addEventListener("input", ckBuild);
$("ckq").addEventListener("keydown", (e) => {
  /* the keys of an input method belong to it */
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    ckMove(ckSel + (e.key === "ArrowDown" ? 1 : -1));
  } else if (e.key === "Enter") {
    e.preventDefault();
    if (!e.repeat) ckRun(ckSel);
  }
});
/* the focus stays in the field */
$("ckl").addEventListener("mousedown", (e) => e.preventDefault());
$("ckl").addEventListener("click", (e) => {
  const li = e.target.closest("[data-cki]");
  if (li) ckRun(+li.dataset.cki);
});
$("cmdk").addEventListener("click", (e) => {
  if (e.target === $("cmdk")) $("cmdk").close();
});
document.addEventListener(
  "keydown",
  (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "f") {
      e.preventDefault();
      ckOpen();
    }
  },
  true,
);
document.addEventListener("keydown", (e) => {
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
  const b = e.target.closest?.(".segc .chip,.fopts .fo,.qac .fo");
  if (!b) return;
  const g = b.parentElement,
    bs = [...g.querySelectorAll(":scope>button")];
  const i = bs.indexOf(b);
  if (i < 0) return;
  e.preventDefault();
  const n = bs[(i + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length];
  n.focus();
});
let ptr = null;
document.addEventListener(
  "touchstart",
  (e) => {
    if (
      !isPhone() ||
      scrollY > 0 ||
      e.touches.length !== 1 ||
      document.querySelector("dialog[open]") ||
      e.target.closest?.(".pev,li.item,input,textarea")
    )
      return;
    ptr = { y: e.touches[0].clientY, d: 0, el: null };
  },
  { passive: true },
);
document.addEventListener(
  "touchmove",
  (e) => {
    if (!ptr) return;
    ptr.d = e.touches[0].clientY - ptr.y;
    if (ptr.d <= 0) {
      ptr.el && (ptr.el.style.opacity = 0);
      return;
    }
    if (!ptr.el) {
      ptr.el = document.createElement("div");
      ptr.el.className = "ptr";
      ptr.el.innerHTML = "<i></i><span>Pull to refresh</span>";
      document.body.appendChild(ptr.el);
    }
    const k = Math.min(1, ptr.d / 90);
    ptr.el.style.opacity = k;
    ptr.el.style.transform = `translate(-50%,${Math.min(70, ptr.d * 0.5)}px)`;
    ptr.el.querySelector("i").style.transform = `rotate(${k * 270}deg)`;
    ptr.el.classList.toggle("go", k >= 1);
    ptr.el.querySelector("span").textContent = k >= 1 ? "Release to refresh" : "Pull to refresh";
  },
  { passive: true },
);
document.addEventListener(
  "touchend",
  async () => {
    if (!ptr) return;
    const p = ptr;
    ptr = null;
    if (!p.el) return;
    if (p.d >= 90 && mcp) {
      p.el.classList.add("spin");
      p.el.querySelector("span").textContent = "Refreshing …";
      await refreshCalendar();
      rangeKey = "";
      watchRange();
      setTimeout(() => {
        p.el.remove();
        toast("Calendar refreshed");
      }, 700);
    } else p.el.remove();
  },
  { passive: true },
);
let shd = null;
document.addEventListener(
  "touchstart",
  (e) => {
    if (!isPhone()) return;
    const d = e.target.closest?.("dialog[open]");
    if (!d || d.id === "cmdk") return;
    const r = d.getBoundingClientRect();
    if (d.scrollTop > 0 && e.touches[0].clientY - r.top > 44) return;
    shd = { d, y: e.touches[0].clientY, dy: 0 };
  },
  { passive: true },
);
document.addEventListener(
  "touchmove",
  (e) => {
    if (!shd) return;
    shd.dy = Math.max(0, e.touches[0].clientY - shd.y);
    if (shd.d.scrollTop > 0 && shd.dy < 4) return;
    shd.d.style.transform = `translateY(${shd.dy}px)`;
    shd.d.style.transition = "none";
  },
  { passive: true },
);
document.addEventListener(
  "touchend",
  () => {
    if (!shd) return;
    const { d, dy } = shd;
    shd = null;
    d.style.transition = "transform .2s cubic-bezier(.22,1,.36,1)";
    if (dy > 110) {
      d.style.transform = "translateY(100%)";
      setTimeout(() => {
        d.close();
        d.style.transform = "";
        d.style.transition = "";
      }, 180);
    } else {
      d.style.transform = "";
      setTimeout(() => (d.style.transition = ""), 220);
    }
  },
  { passive: true },
);
document.addEventListener("click", (e) => {
  const a = e.target.closest?.(".oside>.alert");
  if (a) a.classList.toggle("open");
});
