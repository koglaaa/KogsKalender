/* ---- Workspace: the pages inside Morrow Train, Ledger and Utility ----
   Which pages there are stands in WS_SUBS (ws-address.js); the first one, "", is the overview and opens first. Pages in
   WS_SOON are not built yet and are not shown. A product with only an overview has no row of tabs.
     wsSubPage({acts, body}) → HTML of the whole page of the open product; body belongs to the page that is open
   To build a page: take its id out of WS_SOON and give its product a body for that id. */
const wsSub = { train: "", ledger: "", utility: "" };
const wsSubLabel = () => WS_SUBS[tab]?.find(([id]) => id === wsSub[tab])?.[1] || "";
function wsSubTabs() {
  const pages = wsReadySubs(tab);
  if (pages.length < 2) return "";
  const chips = pages.map(([id, label]) => `<button type="button" class="chip" data-lf="wsSub" data-page="${id || "overview"}" aria-pressed="${id === wsSub[tab]}">${label}</button>`).join("");
  return `<div class="dkgrp lfVs">${chips}</div>`;
}
LF_ACT.wsSub = (b) => wsSubGo(tab, b.dataset.page);
function wsSubGo(product, page) {
  wsSub[product] = wsReadySubs(product).some(([id]) => id === page) ? page : "";
  setTab(product);
}
function wsSubPage({ acts = "", body }) {
  return `${wsHeadHtml({ acts, tabs: wsSubTabs() })}
<div class="wsBody wsSubB" data-fit>${body}</div>`;
}
