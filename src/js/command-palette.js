/* ---- Search and commands (Ctrl+K, or the button in the sidebar) ----
   One list for everything Morrow can open or start: pages, tasks, goals, recipes and actions. An action that writes only
   opens its form. It is apart from the filter of the task table and from the Guide.
   Without a query: what was used last, then the most common actions. Ranking: tasks-search.js. */
const CK_USED = "todo-palette";
const CK_MAX = 8;
let ckUsed = [];
try {
  ckUsed = JSON.parse(localStorage.getItem(CK_USED) || "[]").filter((x) => typeof x === "string");
} catch {
  /* not readable: the list starts empty */
}
/* [id, text, words that also find it, key, what it does] */
function ckActions() {
  const form = (kind) => () => {
    openForm();
    if (kind) setKind(kind);
  };
  return [
    ["new-task", "New task", "add create", "n", form()],
    ["new-event", "New event", "add create appointment calendar", "", form("event")],
    ["add-time", "Add time you worked", "log hours worked", "", () => {
      setTab("time");
      document.querySelector('#time [data-tlgo="log"]')?.click();
    }],
    ["start-work", "Start the timer", "work timer", "w", () => !tlTimer && tlGoNow()],
    ["new-goal", "Add a goal", "new create", "", () => {
      wsGo("goals");
      lfGoalForm(null);
    }],
    ["ask", "Ask the Guide", "question assistant", "a", () => {
      setTab("assistant");
      $("waQ")?.focus();
    }],
    ["scan", "Scan a product", "barcode food pantry", "", () => wtGo("#scan")],
    ["month", "Show the month", "calendar view", "3", () => {
      calMode = "month";
      setTab("kalender");
    }],
    ["now", "Go to today in the calendar", "date now", "t", () => {
      anchor = today();
      save();
      if (calIds) watchRange();
      setTab("plan");
    }],
    ["settings", "Settings", "text size spacing appearance dark light cards", "", () => LF_ACT.wsSettings()],
    ["links", "Connections", "google calendar sheet backup drive", "", () => LF_ACT.wsLinks()],
  ].map(([id, t, more, k, run]) => ({ id: "do/" + id, t, more, k, kind: "Action", run }));
}
function ckPages() {
  const places = WS_PLACES.filter((p) => wsOn() || !p.shared).map((p) => [p.id, wsPlaceText(p), p.tip, () => wsGo(p.id)]);
  const parts = [
    ["tasks", "Tasks", PRODUCTS.plan.name],
    ["time", "Time", PRODUCTS.plan.name],
    ["projects", "Projects", PRODUCTS.plan.name],
    ["goals/list", "All goals", PRODUCTS.goals.name],
    ["goals/what-if", "What if", PRODUCTS.goals.name + ", forecast"],
    ["goals/reviews", "Reviews", PRODUCTS.goals.name],
    ["table/meals", "Meal planning", PRODUCTS.table.name],
    ["table/recipes", "Recipes", PRODUCTS.table.name],
    ["table/pantry", "Pantry", PRODUCTS.table.name],
    ["table/shopping", "Shopping", PRODUCTS.table.name],
  ].map(([hash, text, of]) => [hash, text, of, () => wsOpen("#" + hash)]);
  return [...places, ...parts].map(([id, t, more, run]) => ({ id: "go/" + id, t, more, k: "", kind: "Page", run }));
}
function ckRecords() {
  const tasks = [...items.values()]
    .filter((it) => !it.done)
    .sort(cmp)
    .map((it) => ({
      ...{ id: "task/" + it.id, t: it.title || "", more: "", kind: "Task", cat: it.cat, rank: (q) => tqRank(it, q) },
      k: it.due ? dshort(parse(it.due)) : "",
      run: () => {
        wsOpen("#tasks");
        dkSelect(it.id);
      },
    }));
  const goals = lfGoals().map((g) => ({
    ...{ id: "goal/" + g.id, t: g.name || "Goal", more: "", k: "", kind: "Goal", run: () => lfGo("goals", g.id) },
  }));
  const recipes = (wfLink.recipes || []).map((r) => ({
    ...{ id: "recipe/" + r.id, t: r.name || "Recipe", more: "", k: "", kind: "Recipe" },
    run: () => wtGo("#cook/" + String(r.id).replace(/^(_mr_)?kn-/, "")),
  }));
  return [...tasks, ...goals, ...recipes];
}
/* the hits, best first; a name counts more than the words that also find something */
function ckFind(q) {
  const all = [...ckPages(), ...ckActions(), ...ckRecords()];
  if (!q) {
    const byId = new Map(all.map((x) => [x.id, x])),
      used = ckUsed.map((id) => byId.get(id)).filter(Boolean).slice(0, 4);
    const rest = [...ckActions(), ...ckPages()].filter((x) => !used.some((u) => u.id === x.id)).slice(0, CK_MAX - used.length);
    return [...used.map((x) => ({ ...x, part: "Used last" })), ...rest.map((x) => ({ ...x, part: used.length ? "Actions" : "" }))];
  }
  const rank = (x) => {
    const name = x.rank ? x.rank(q) : sxRank(q, x.t) && sxRank(q, x.t) + 1;
    return name || (x.more && sxRank(q, x.t + " " + x.more) ? 1 : 0);
  };
  return all
    .map((x, i) => ({ x, i, r: rank(x) }))
    .filter((h) => h.r)
    .sort((a, b) => b.r - a.r || a.i - b.i)
    .map((h) => h.x);
}
function ckBuild() {
  const q = $("ckq").value.trim(),
    found = ckFind(q);
  ckItems = found.slice(0, CK_MAX);
  ckSel = Math.min(ckSel, Math.max(0, ckItems.length - 1));
  const row = (c, i) => {
    const head = c.part && c.part !== ckItems[i - 1]?.part ? `<li role="presentation" class="ckh">${c.part}</li>` : "";
    const place = c.kind === "Page" && c.id.includes("/") && c.more && !q ? "" : c.kind;
    return `${head}<li role="option" id="ck${i}" aria-selected="${i === ckSel}" data-cki="${i}">${c.cat ? `<span class="dot d-${esc(c.cat)}"></span>` : '<span class="cki"></span>'}<span class="ckt">${sxMarkHtml(q, c.t)}</span><span class="ckk">${esc([place, c.k].filter(Boolean).join("  "))}</span></li>`;
  };
  const more = found.length > CK_MAX ? `<li role="presentation" class="cke">${found.length - CK_MAX} more. Type another word to narrow it down.</li>` : "";
  $("ckl").innerHTML = ckItems.length
    ? ckItems.map(row).join("") + more
    : `<li role="presentation" class="cke">Nothing found for “${esc(q)}”. Try a task, a goal or a page such as Time.</li>`;
  $("ckS").textContent = q ? `${found.length} found` : "";
  if (ckItems.length) $("ckq").setAttribute("aria-activedescendant", "ck" + ckSel);
  else $("ckq").removeAttribute("aria-activedescendant");
}
function ckOpen() {
  if ($("cmdk").open) return $("cmdk").close();
  $("ckq").value = "";
  ckSel = 0;
  ckBuild();
  $("cmdk").showModal();
  $("ckq").focus();
}
function ckRun(i) {
  const c = ckItems[i];
  if (!c) return;
  $("cmdk").close();
  ckUsed = [c.id, ...ckUsed.filter((id) => id !== c.id)].slice(0, 12);
  try {
    localStorage.setItem(CK_USED, JSON.stringify(ckUsed));
  } catch {
    /* not remembered on this device */
  }
  c.run();
}
$("ckq").addEventListener("input", () => {
  ckSel = 0;
  ckBuild();
});
$("ckq").addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    ckSel = (ckSel + (e.key === "ArrowDown" ? 1 : -1) + ckItems.length) % Math.max(1, ckItems.length);
    ckBuild();
    document.getElementById("ck" + ckSel)?.scrollIntoView({ block: "nearest" });
  } else if (e.key === "Enter" && !e.isComposing) {
    e.preventDefault();
    ckRun(ckSel);
  }
});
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
    if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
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
