/* ---- Workspace: the sidebar and the frame of its pages ---- */
const wsIcon = (d) =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const WS_ICONS = {
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
  ask: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12.5h5"/>',
  week: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4M10 13l3 2-3 2"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4M8.5 14.5l2.2 2.2 4.3-4.4"/>',
  food: '<path d="M7 3v7a2.5 2.5 0 0 0 5 0V3M9.500 3v18M17 3c-2 1.500-2.500 4-2.500 6.500S15.500 13 17 13zM17 3v18"/>',
  gym: '<path d="M3 12h18M6 7v10M18 7v10M3.500 9.500v5M20.500 9.500v5M9 9v6M15 9v6"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M12.500 10.500 15 13l-2.500 2.500"/>',
  find: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
  link: '<path d="M9.500 14.500l5-5M8 11l-2.500 2.500a3.900 3.900 0 0 0 5.500 5.500L13.500 16.500M10.500 7.500 13 5a3.900 3.900 0 0 1 5.500 5.500L16 13"/>',
  set: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  goal: '<path d="M5 21V4M5 4.500h12.500l-3 4 3 4H5"/>',
  coin: '<circle cx="12" cy="12" r="8.500"/><path d="M15.500 9a4.200 4.200 0 1 0 0 6M7.500 11h5M7.500 13.200h5"/>',
  bin: '<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10 11v5.500M14 11v5.500"/>',
  out: '<path d="M13 4.500H5.500v15H13M10 12h10.500M17 8.500l3.500 3.500-3.500 3.500"/>',
  more: '<path d="M5 7h14M5 12h14M5 17h14"/>',
  fold: '<path d="M14 7l-5 5 5 5"/>',
};
const wsNarrow = () => matchMedia("(max-width:1100px)").matches;
const wsIsFolded = () => wsFolded || wsNarrow();

/* ---------- the sidebar ---------- */
function wsBrandHtml(folded) {
  return `<button type="button" class="wsLogo" data-lf="wsGo" data-to="today" title="Today">${brandLogo("morrow", { mark: folded })}</button>`;
}
/* a product shows its own mark, white on a tile in its colour, and its short name: "Plan", not "Morrow Plan", because the
   logo above already says Morrow. The other places have a line icon */
const wsTile = (id) => `<i class="wsTile" data-p="${id}" aria-hidden="true">${brandLogo(id, { mark: true })}</i>`;
function wsItem({ to, product, icon, text, on, badge = "", tip: more = "" }) {
  const body = `${product ? wsTile(product) : wsIcon(WS_ICONS[icon])}<span>${esc(text)}</span>${badge}`,
    tip = `title="${esc(more ? text + ": " + more : text)}"`;
  return `<li><button type="button" class="wsNi" ${tip} data-lf="wsGo" data-to="${esc(to)}"${on ? ' aria-current="page"' : ""}>${body}</button></li>`;
}
/* a button at the foot; bad = a dot that says something there does not work */
const wsFoot = (act, icon, text, bad) =>
  `<li><button type="button" class="wsNi" data-lf="${act}" title="${text}${bad ? ": one has a problem" : ""}">${wsIcon(WS_ICONS[icon])}<span>${text}</span>${bad ? '<i class="wsBad" role="img" aria-label="one has a problem"></i>' : ""}</button></li>`;
function wsNavHtml() {
  if (isPhone()) return wsBarHtml();
  const folded = wsIsFolded(),
    here = wsPlace();
  const items = (shared) =>
    WS_PLACES.filter((p) => !!p.shared === shared).map((p) =>
      wsItem({
        ...{ to: p.id, product: p.shared ? "" : p.product, icon: p.icon, text: p.shared ? wsPlaceText(p) : wsPlaceText(p).replace(/^Morrow /, "") },
        ...{ tip: p.tip, on: p === here, badge: p.badge ? lfBadgeHtml(p.badge(), p.badgeText) : "" },
      }),
    );
  return `<div class="wsTop">${wsBrandHtml(folded)}${
    wsNarrow()
      ? ""
      : `<button type="button" class="wsFold" data-lf="wsFold" aria-expanded="${!folded}" aria-label="${folded ? "Open the sidebar" : "Fold the sidebar"}" title="${folded ? "Open the sidebar" : "Fold the sidebar"}">${wsIcon(WS_ICONS.fold)}</button>`
  }</div><ul>${items(true).join("")}</ul><h2><span>Products</span></h2><ul>${items(false).join("")}</ul><ul class="wsEnd">${pvOn ? wsFoot("pvOff", "out", "Exit example data") : ""}${dm ? wsFoot("dmRemove", "bin", "Remove demo data") : ""}${wsFoot("ckOpen", "find", "Search")}${wsFoot("wsLinks", "link", "Connections", wsConnections().some(([, cls]) => cls === "bad"))}${wsFoot("wsSettings", "set", "Settings")}</ul>`;
}
LF_ACT.wsFold = () => {
  wsFolded = wsLocal(WS_FOLD_KEY, !wsFolded);
  wsShell();
  /* the calendar and the panes measure their width */
  dispatchEvent(new Event("resize"));
};
/* called with every redraw: the sidebar, and which of the frames is visible */
function wsShell() {
  const on = wsOn(),
    root = document.documentElement;
  root.dataset.product = wsProduct();
  root.classList.toggle("wsOn", on);
  root.classList.toggle("wsSlim", on && wsIsFolded() && !isPhone());
  root.classList.toggle("wsPage", on && (wsIsPage() || (tab === "life" && !isPhone())));
  $("wsNav").hidden = !on;
  wfWatch();
  wbWatch();
  $("ws").hidden = !on || !wsIsPage();
  wtPlace(on);
  if (!on) return;
  const key = $("wsNav").contains(document.activeElement) ? focusKey(document.activeElement) : "",
    to = document.activeElement?.dataset?.to;
  if (lfHtml($("wsNav"), wsNavHtml()) && key)
    $("wsNav").querySelector(to ? `[data-to="${CSS.escape(to)}"]` : key)?.focus({ preventScroll: true });
}

/* ---------- a page ---------- */
function renderWs() {
  const el = $("ws");
  if (!loaded) {
    lfHtml(el, '<p class="empty">Loading …</p>');
    return;
  }
  const kept = lfKeepState(el),
    page = WS_PAGES.find((p) => p.id === tab);
  if (el.dataset.page !== tab) {
    kept.scroll = [];
    el.lfLast = "";
    el.innerHTML = "";
    el.dataset.page = tab;
  }
  lfTipHide();
  page.render(el);
  if (!isPhone()) wsTabLine(el.querySelector(".wsTabs .lfVs"), wsProduct());
  lfRestoreState(el, kept);
  fitPanes(el);
  page.after?.(el);
}
const wsDraw = () => {
  if (wsIsPage() && wsOn()) renderWs();
  wsShell();
};
/* data that arrives by itself never moves the page under a pointer or while something is typed: refresh() sees to it */

/* ---------- connections and settings ---------- */
function wsConnections() {
  const food = wsDoc("_wn");
  return [
    [
      "Google Calendar",
      calErr ? "bad" : lfCalReady() ? "ok" : "",
      calErr || (lfCalReady() ? "Your calendars are read here. Nothing is written without a click." : "It is being read for the first time."),
      "",
      calErr ? "Unavailable" : lfCalReady() ? "Connected" : "Not read yet",
    ],
    [
      PRODUCTS.table.name,
      wfLink.state === "error" ? "bad" : wfLive() || (food && !wfLink.id) ? "ok" : "",
      wfLink.id
        ? wfSyncText() + (food ? ` Last change taken over ${wsAgo(food.at)}. It is only read here; Morrow Table sends its own changes.` : "")
        : food
        ? `Last change ${wsAgo(food.at)}. Connect the Google Sheet your iPhone uses, and both have the same.`
        : "Connect the Google Sheet your iPhone uses, and both have the same.",
      `<button type="button" class="tb" data-lf="wsFromSet" data-to="food">Open Morrow Table</button>`,
      wfLink.id ? { error: "Unavailable", ok: "Connected", empty: "Connected, nothing in it" }[wfLink.state] || "Reading" : "On this device only",
    ],
    wbRow(),
  ];
}
function wsLinksHtml() {
  const conns = wsConnections()
    .map(
      ([name, cls, text, more = "", state = ""]) =>
        `<li><i class="${cls}"></i><span><b>${esc(name)}</b> <span class="wsState ${cls}">${esc(state)}</span><small>${esc(text)}</small></span>${more}</li>`,
    )
    .join("");
  return `<ul class="wsCon">${conns}</ul><p class="lfQuiet">${PRODUCTS.goals.name}, ${PRODUCTS.train.name} and ${PRODUCTS.ledger.name} keep their data in Morrow itself and need no connection.</p>`;
}
function wsSettingsHtml() {
  const set = wsSet(),
    cards = wsCardList();
  const rows = cards
    .map(
      (c) =>
        `<li><label class="chk"><input type="checkbox" id="wsC_${c.id}" data-lfc="wsCard" data-id="${c.id}"${set.cards[c.id] === false ? "" : " checked"}>${esc(c.label)}</label></li>`,
    )
    .join("");
  const pick = (act, list, now) =>
    list
      .map(([v, l]) => `<button type="button" class="tb" id="${act}_${v}" data-lf="${act}" data-v="${v}" aria-pressed="${v === now}">${l}</button>`)
      .join("");
  const size = `<h4>Text size</h4><div class="wsPick" role="group" aria-label="Text size">${pick("wsSize", UI_SIZES, uiSize)}</div><p class="lfQuiet">On this computer.</p>`,
    dense = `<h4>Spacing</h4><div class="wsPick" role="group" aria-label="Spacing">${pick("wsDense", UI_DENSE, uiDense)}</div><p class="lfQuiet">How close rows and panels stand. The text keeps its size.</p>`;
  /* a phone has its own setting for the text size, no sidebar, and no room for the tour */
  const phone = isPhone(),
    look = `${phone ? "" : size + dense}<h4>Appearance</h4><div class="wsPick" role="group" aria-label="Appearance">${pick("wsTheme", Object.entries(TH), theme)}</div>${
      phone ? "" : `<h4>Sidebar</h4><label class="chk"><input type="checkbox" id="wsOffC" data-lfc="wsOffSet"${wsOff ? "" : " checked"}>Show the sidebar on this computer</label><p class="lfQuiet">Without it, the menu ⚙ at the top right brings it back.</p>`
    }`,
    today_ = `<h4>Cards on Today</h4><ul class="wsCs">${rows}</ul><h4>Privacy</h4><label class="chk"><input type="checkbox" id="wsMoney" data-lfc="wsMoney"${set.money ? " checked" : ""}>Show amounts of money on Today and in Morrow Ledger</label>`,
    plan = `<h4>Working hours</h4><p class="lfQuiet">The days and hours Morrow plans work in.</p><div class="wsPick"><button type="button" class="tb" data-lf="wsHours">Working hours …</button></div><h4>Notifications</h4><p class="lfQuiet">How often Morrow speaks up, and when it stays quiet.</p><div class="wsPick"><button type="button" class="tb" data-lf="ntOpen">Notifications …</button></div>`,
    data = `<h4>Goals</h4>${lfGoalDataHtml()}${phone ? "" : `<h4>Example data</h4><label class="chk"><input type="checkbox" id="wsPv" data-lfc="wsPv"${pvOn ? " checked" : ""}>Show an example day with made-up data</label><p class="lfQuiet">Fills every page with a busy day. Your own data is neither read nor changed. Morrow loads again.</p>`}${phone && dm ? `<h4>Demo data</h4><div class="wsPick"><button type="button" class="tb" data-lf="dmRemove">Remove demo data</button></div>` : ""}`,
    about = `<h4>Morrow ${APP_VERSION}</h4>${phone ? "" : `<div class="wsPick"><button type="button" class="tb" data-lf="wsTour">What’s new</button></div>`}`;
  const parts = { look: ["Appearance", look], today: ["Today", today_], plan: ["Planning", plan], data: ["Data", data], about: ["About", about] };
  if (phone) return Object.values(parts).map((x) => x[1]).join("");
  const nav = Object.entries(parts).map(([id, [name]]) => `<button type="button" id="wsSt_${id}" data-lf="wsSetPart" data-v="${id}" aria-pressed="${id === wsSetAt}">${name}</button>`);
  return `<div class="wsSt"><nav aria-label="Parts of the settings">${nav.join("")}</nav><div class="wsStB">${parts[wsSetAt][1]}</div></div>`;
}
/* the open part of the settings */
let wsSetAt = "look";
LF_ACT.wsSetPart = (b) => {
  wsSetAt = b.dataset.v;
  wsSettingsDraw();
  $("wsSetDlg").querySelector(".wsStB").scrollTop = 0;
};
function wsSettingsDraw() {
  const box = $("wsSetDlg")?.querySelector(".lfDb");
  if (!$("wsSetDlg")?.open) return;
  const key = focusKey(document.activeElement),
    top = box.scrollTop;
  const inner = box.querySelector(".wsStB")?.scrollTop || 0;
  box.innerHTML = wsSettingsHtml();
  box.scrollTop = top;
  if (inner) box.querySelector(".wsStB").scrollTop = inner;
  if (key) box.querySelector(key)?.focus();
}
LF_ACT.wsSettings = () => lfDlg("wsSetDlg", { title: "Settings", body: wsSettingsHtml(), cls: "wsSetD" });
LF_ACT.wsLinks = () => lfDlg("wsLinkDlg", { title: "Connections", body: wsLinksHtml(), cls: "wsSetD" });
LF_ACT.wsSize = (b) => {
  setUiSize(b.dataset.v);
  wsSettingsDraw();
};
LF_ACT.wsDense = (b) => {
  setUiDense(b.dataset.v);
  wsSettingsDraw();
};
LF_ACT.wsTheme = (b) => {
  theme = b.dataset.v;
  applyTheme();
  save();
  wsSettingsDraw();
};
LF_ACT.wsHours = () => {
  $("wsSetDlg").close();
  $("hrsB").click();
};
LF_ACT.wsTour = () => {
  $("wsSetDlg").close();
  document.querySelector('[data-set="tour"]').click();
};
LF_ACT.wsFromSet = (b) => {
  $("wsLinkDlg").close();
  wsGo(b.dataset.to);
};
const wsChange = async (fields) => {
  const saved = wsSave(fields);
  wsSettingsDraw();
  wsDraw();
  if (!(await saved)) wsSettingsDraw();
};
LF_ACT.wsPv = (f) => pvSet(f.checked);
LF_ACT.wsCard = (f) => wsChange({ cards: { ...wsSet().cards, [f.dataset.id]: f.checked } });
LF_ACT.wsMoney = (f) => wsChange({ money: f.checked });
function wsSwitch(on) {
  wsOff = wsLocal(WS_OFF_KEY, !on);
  if (!on && wsIsPage()) setTab("plan");
  else render();
  dispatchEvent(new Event("resize"));
}
LF_ACT.wsOffSet = (f) => {
  if (!f.checked) $("wsSetDlg").close();
  wsSwitch(f.checked);
};
$("wsShow").addEventListener("click", () => {
  $("setM").open = false;
  wsSwitch(wsOff);
});
LF_ACT.ckOpen = () => ckOpen();
