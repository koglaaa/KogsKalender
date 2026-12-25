/* ---- Workspace: the pages inside Morrow Train, Ledger and Utility ----
   Which pages there are stands in WS_SUBS (ws-address.js); the first one, "", is the overview and opens first. The others
   are announced, not built: their page says only that.
     wsSubPage({acts, body}) → HTML of the whole page of the open product; body belongs to the overview
   To build a page: give its product a body for that id instead of wsSoonHtml(). */
const wsSub = { train: "", ledger: "", utility: "" };
const wsSubLabel = () => WS_SUBS[tab]?.find(([id]) => id === wsSub[tab])?.[1] || "";
function wsSubTabs() {
  const chips = WS_SUBS[tab].map(([id, label]) => `<button type="button" class="chip" data-lf="wsSub" data-page="${id || "overview"}" aria-pressed="${id === wsSub[tab]}">${label}</button>`).join("");
  return `<div class="dkgrp lfVs">${chips}</div>`;
}
LF_ACT.wsSub = (b) => wsSubGo(tab, b.dataset.page);
function wsSubGo(product, page) {
  wsSub[product] = WS_SUBS[product].some(([id]) => id === page) ? page : "";
  setTab(product);
}
const wsSoonHtml = () => `<section class="wsSoon"><h3>${wsSubLabel()}</h3><p>Coming soon</p></section>`;
function wsSubPage({ acts = "", body }) {
  const start = !wsSub[tab];
  return `${wsHeadHtml({ acts: start ? acts : "", tabs: wsSubTabs() })}
<div class="wsBody wsSubB" data-fit>${start ? body : wsSoonHtml()}<p class="wsPre">This is an experimental preview. The full version is still in development.</p></div>`;
}
