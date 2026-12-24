/* ---- Workspace on a phone: the bar at the bottom and the sheet "More" ----
   Same pages, same data as on the computer. The bar has the four places of every day; everything else is one tap further
   under More. The bar is drawn into #wsNav by wsShell(). */
const WS_BAR = [
  ["today", "today", "Today"],
  ["kalender", "week", "Calendar"],
  ["plan", "cal", "Tasks"],
  ["goals", "goal", "Goals"],
];
/* the entry of the bar the page belongs to; "" = it is under More */
function wsBarAt() {
  if (tab !== "life") return WS_BAR.some(([to]) => to === tab) ? tab : "";
  return ["dash", "goals", "sim", "review"].includes(lfCurrentView()?.id) ? "goals" : "";
}
function wsBarHtml() {
  const at = wsBarAt(),
    waiting = wsOpenProposals() + lfBadge();
  const item = (act, icon, text, on, more = "") =>
    `<li><button type="button" class="wsBi" ${act}${on ? ' aria-current="page"' : ""}>${wsIcon(WS_ICONS[icon])}<span>${text}</span>${more}</button></li>`;
  return `<ul class="wsBar">${WS_BAR.map(([to, icon, text]) => item(`data-lf="wsTabTo" data-to="${to}"`, icon, text, at === to)).join("")}${item(
    'data-lf="wsMore" aria-haspopup="dialog"',
    "more",
    "More",
    !at,
    lfBadgeHtml(waiting),
  )}</ul>`;
}
/* what stands at the top of the page; the four places are named as in the bar */
const wsPhoneTitle = () => {
  if (tab === "plan") return "Tasks";
  if (tab === "life") return { dash: "Goals", goals: "Goals", week: "Next week" }[lfCurrentView()?.id] || lfCurrentView()?.label || "Goals";
  return WS_TITLES[tab] || "";
};
/* goals = the dashboard of Life; a second tap on the open place leads back to its top */
LF_ACT.wsTabTo = (b) => {
  const to = b.dataset.to;
  if (wsBarAt() === to && (to !== "goals" || lfCurrentView()?.id === "dash"))
    return scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  if (to === "goals") lfGo("dash");
  else setTab(to);
  return scrollTo(0, 0);
};

/* ---------- More ---------- */
function wsMoreHtml() {
  const row = ([to, icon, text, note, badge = ""]) =>
    `<li><button type="button" class="wsMi" data-lf="wsMoreGo" data-to="${to}">${wsIcon(WS_ICONS[icon])}<span><b>${esc(text)}</b><small>${esc(note)}</small></span>${badge}</button></li>`;
  const own = [
    ["assistant", "ask", "Guide", "Ask about your week, goals or food", lfBadgeHtml(wsOpenProposals())],
    ...(lfHasView("week") ? [["week", "week", "Your next week", "Plan it in a few steps"]] : []),
    ["insights", "bell", "Insights", "What needs a decision", lfBadgeHtml(lfBadge())],
    ["time", "clock", "Time", "Timer, today’s log and hours"],
    ["food", "food", PRODUCTS.table.name, "Stock, portions and shopping"],
    ...(lfHasView("meals") ? [["meals", "food", "Meals", "What you cook this week"]] : []),
    ...(lfGoals().some((g) => g.area === "finance") ? [["ledger", "coin", PRODUCTS.ledger.name, "Your money goals"]] : []),
    ...(lfGoals().some((g) => g.area === "fitness") ? [["train", "gym", PRODUCTS.train.name, "Your training goals; there is no app for workouts yet"]] : []),
  ];
  const end = [
    ["links", "link", "Connections", "What is linked and how old it is"],
    ["settings", "set", "Settings", "Appearance, cards on Today, working hours"],
  ];
  return `<ul class="wsMl">${own.map(row).join("")}</ul><ul class="wsMl">${end.map(row).join("")}</ul><p class="lfQuiet">${esc(PRODUCTS.utility.name)} runs only on a Windows computer.</p>`;
}
LF_ACT.wsMore = () => lfDlg("wsMoreDlg", { title: "More", body: wsMoreHtml(), cls: "wsMoreD" });
LF_ACT.wsMoreGo = (b) => {
  const to = b.dataset.to;
  $("wsMoreDlg").close();
  if (to === "links") return LF_ACT.wsLinks();
  if (to === "settings") return LF_ACT.wsSettings();
  if (to === "ledger" || to === "train") lfGo("goals");
  else wsGo(to);
  return scrollTo(0, 0);
};

/* ---------- one thing at a time: goals and reviews ---------- */
/* On the computer the list and the chosen goal stand side by side. A phone shows the list, and after a tap only the goal
   with a way back. lfGo(view, arg) opens the one, lfGo(view) the list. */
function wsPhoneOpen(open) {
  document.documentElement.classList.toggle("lfOpen", open);
  if (isPhone()) scrollTo(0, 0);
}
const wsPhoneInside = () =>
  document.documentElement.classList.contains("lfOpen") && ["goals", "review"].includes(lfCurrentView().id) && !!lfGoals({ archived: true }).length;
function wsPhoneChips(chips) {
  if (!wsPhoneInside()) return `<div class="dkgrp lfVs">${chips}</div>`;
  const id = lfCurrentView().id;
  /* nothing else in this row belongs to one goal */
  return `<button type="button" class="tb wsUp" data-lf="view" data-view="${id}">‹ ${id === "goals" ? "All goals" : "All reviews"}</button>`;
}
/* the chosen view is never hidden at the end of the row */
function wsPhoneChipAt(el) {
  const row = isPhone() && el.querySelector(".lfVs"),
    on = row && row.querySelector('[aria-pressed="true"]');
  if (on && row.wsAt !== on.dataset.view) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  if (on) row.wsAt = on.dataset.view;
}
