// re-evaluate "heute/überfällig" when the date rolls over
/* a new day: read today's events again and move on whatever showed the old today */
let lastDay = ymd(new Date());
function dayCheck() {
  const now = ymd(new Date());
  if (now === lastDay) return;
  const was = lastDay;
  lastDay = now;
  if (tlDayD && ymd(tlDayD) === was) tlDayD = today();
  if (ymd(anchor) === was) anchor = today();
  watchRange();
  refresh();
}
setInterval(dayCheck, 60000);
/* laptops sleep through midnight */
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) dayCheck();
});

// ---------- Design (Auto/Hell/Dunkel) ----------
let theme = "auto";
try {
  const s = JSON.parse(localStorage.getItem("todo-ui") || "null");
  if (["light", "dark"].includes(s?.theme)) theme = s.theme;
} catch {
  /* no stored design (storage blocked or not readable): the default stays */
}
const TH = { auto: "Auto", light: "Light", dark: "Dark" };
/* the size of everything on a computer: 0.8 was fixed before Morrow and left the text very small */
const UI_SIZES = [
  ["compact", "Compact"],
  ["standard", "Standard"],
  ["large", "Large"],
];
let uiSize = "standard";
function setUiSize(v, quietly) {
  uiSize = UI_SIZES.some(([id]) => id === v) ? v : "standard";
  document.documentElement.dataset.size = uiSize;
  if (quietly) return;
  try {
    localStorage.setItem("todo-size", uiSize);
  } catch (e) {
    console.warn("not remembered on this device", e);
  }
  render();
  dispatchEvent(new Event("resize"));
}
try {
  setUiSize(localStorage.getItem("todo-size"), true);
} catch {
  setUiSize("", true);
}
/* how close rows and panels stand (density.css); it leaves the text size alone */
const UI_DENSE = [
  ["compact", "Compact"],
  ["standard", "Standard"],
  ["comfortable", "Comfortable"],
];
let uiDense = "standard";
function setUiDense(v, quietly) {
  uiDense = UI_DENSE.some(([id]) => id === v) ? v : "standard";
  document.documentElement.dataset.density = uiDense;
  if (quietly) return;
  try {
    localStorage.setItem("todo-density", uiDense);
  } catch (e) {
    console.warn("not remembered on this device", e);
  }
  render();
  dispatchEvent(new Event("resize"));
}
try {
  setUiDense(localStorage.getItem("todo-density"), true);
} catch {
  setUiDense("", true);
}
/* ---- Settings: working hours ---- */
const WH_WEEK = [1, 2, 3, 4, 5, 6, 0],
  WH_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const whText = (h) => pad(Math.floor(h)) + ":" + pad(Math.round((h % 1) * 60));
const whNum = (v) => {
  const [a, b] = String(v || "")
    .split(":")
    .map(Number);
  return v ? a + (b || 0) / 60 : NaN;
};
const whEl = (name) => $("whForm").elements[name];
function whRow(i) {
  const n = WH_DAYS[i];
  return `<div class="whr"><label><input type="checkbox" name="on${i}">${n}</label>
  <input type="time" step="900" name="f${i}" aria-label="${n} from"><span>to</span>
  <input type="time" step="900" name="t${i}" aria-label="${n} to"></div>`;
}
function whSync() {
  for (const i of WH_WEEK) {
    const off = !whEl("on" + i).checked;
    whEl("f" + i).disabled = whEl("t" + i).disabled = off;
  }
}
function whSelect(name, v) {
  const sel = whEl(name);
  if (![...sel.options].some((o) => +o.value === v))
    sel.insertAdjacentHTML("beforeend", `<option value="${v}">${effTxt(v)}</option>`);
  sel.value = String(v);
}
function whFill(w, days) {
  $("whDays").innerHTML = WH_WEEK.map(whRow).join("");
  days.forEach((d, i) => {
    whEl("on" + i).checked = d.on;
    whEl("f" + i).value = whText(d.from);
    whEl("t" + i).value = whText(d.to);
  });
  whEl("w0").value = whText(w.w0);
  whEl("w1").value = whText(w.w1);
  whSelect("wmax", w.wmax);
  whSelect("daycap", w.daycap);
  whSync();
  dlgErr("whdlg", "");
}
/* the dialog's values, or a message when a row in use does not end after it starts */
function whRead(before) {
  const days = before.map((d, i) => {
    const x = { on: whEl("on" + i).checked, from: whNum(whEl("f" + i).value), to: whNum(whEl("t" + i).value) };
    return x.on || hourOk(x) ? x : { ...d, on: false };
  });
  const bad = WH_WEEK.find((i) => days[i].on && !hourOk(days[i]));
  if (bad != null) return { error: WH_DAYS[bad] + ": the start must be before the end." };
  const w0 = whNum(whEl("w0").value),
    w1 = whNum(whEl("w1").value);
  if (!hourOk({ from: w0, to: w1 })) return { error: "Weekend planning: the start must be before the end." };
  return { days, w0, w1, wmax: +whEl("wmax").value, daycap: +whEl("daycap").value };
}
/* save to the database without dropping fields this version does not know */
async function whStore(hours) {
  const ref = col.doc("_settings"),
    snap = await ref.get(),
    old = snap.exists ? snap.data() : {};
  await ref.set({ ...old, hours: { ...old.hours, ...hours } });
}
async function whSubmit(e) {
  e.preventDefault();
  dlgErr("whdlg", "");
  const versions = hourVersions(),
    now = versions[versions.length - 1].days;
  if (!$("whDays").children.length) whFill(WH, now);
  const v = whRead(now);
  if (v.error) return dlgErr("whdlg", v.error);
  const next = {
    ...WH,
    w0: v.w0,
    w1: v.w1,
    wmax: v.wmax,
    daycap: v.daycap,
    days: tlNewHours(versions, v.days, ymd(today())),
  };
  if (col) {
    try {
      await whStore(next);
    } catch (err) {
      fail(err);
      return dlgErr("whdlg", "Not saved: " + (err.message || err));
    }
  }
  setWH(next);
  $("whdlg").close();
  render();
  toast("Working hours saved");
}
function whCopyMonday() {
  for (const i of WH_WEEK)
    if (whEl("on" + i).checked) {
      whEl("f" + i).value = whEl("f1").value;
      whEl("t" + i).value = whEl("t1").value;
    }
}
$("hrsB").addEventListener("click", () => {
  const v = hourVersions();
  whFill(WH, v[v.length - 1].days);
  $("whdlg").showModal();
});
$("whX").addEventListener("click", () => $("whdlg").close());
$("whReset").addEventListener("click", () => whFill(WH0, tlDaysFrom(WH0.d0, WH0.d1)));
$("whDays").addEventListener("change", whSync);
$("whCopy").addEventListener("click", whCopyMonday);
$("whForm").addEventListener("submit", whSubmit);
function applyTheme() {
  if (theme === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  $("theme").textContent = "Theme: " + TH[theme];
  const m = document.querySelector('[data-set="theme"]');
  if (m) m.textContent = "Theme: " + TH[theme];
}
$("setM").addEventListener("toggle", () => {
  if (!$("setM").open) return;
  const i = document.querySelector('[data-set="inst"]');
  i.hidden = $("instApp").hidden;
  i.textContent = $("instApp").textContent;
  document.querySelector('[data-set="theme"]').textContent = $("theme").textContent;
});
$("setM").addEventListener("click", (e) => {
  const b = e.target.closest("[data-set]");
  if (!b) return;
  const k = b.dataset.set;
  if (k === "theme") {
    $("theme").click();
    b.textContent = $("theme").textContent;
    return;
  }
  $("setM").open = false;
  if (k === "hours") $("hrsB").click();
  else if (k === "inst") $("instApp").click();
});
document.addEventListener("click", (e) => {
  const m = $("setM");
  if (m.open && !m.contains(e.target)) m.open = false;
});
document.addEventListener("keydown", (e) => {
  const m = $("setM");
  if (e.key === "Escape" && m.open) {
    m.open = false;
    m.querySelector("summary").focus();
  }
});
$("theme").addEventListener("click", () => {
  theme = theme === "auto" ? "light" : theme === "light" ? "dark" : "auto";
  applyTheme();
  save();
});
applyTheme();
