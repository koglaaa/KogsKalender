/* ---- Workspace: a daily copy in the user's own Google Drive ----
   Off until it is switched on under Connections. Once a day, while the page is open, everything the app has stored is
   written to one new file; with a Google Sheet of Morrow Table a second file holds that app's data, in the form its
   own "Backup > Import" reads. Files are only added, never changed or deleted.
     _ws.backup   {on, folder, foodFolder (ids of Drive folders, may be missing), at: ms of the last copy}
     wbWatch()    called with every redraw; makes the copy of the day when it is due
     wbRow()      the row under Connections, like the others in wsConnections() */
const WB_GD = "Google Drive";
const WB_RETRY = 60 * 6e4;
/* tried: ms of the last attempt in this window */
let wbState = { busy: false, tried: 0, error: "" };
const wbSet = () => wsDoc("_ws")?.backup || {};
const wbDue = (now = Date.now()) => !(wbSet().at && lfYmd(wbSet().at) >= lfYmd(now));
const WB_ERRORS = {
  needs_reauth: "Google Drive needs to be reconnected: claude.ai → Settings → Connectors.",
  server_not_connected: "Google Drive is not connected. Connect it in claude.ai → Settings → Connectors.",
  selection_required: "Google Drive is not connected. Connect it in claude.ai → Settings → Connectors.",
  approval_required: "Saving to Google Drive has not been allowed yet.",
  consent_required: "Saving to Google Drive has not been allowed yet.",
  not_in_manifest: "This copy of the app may not use Google Drive yet. See SETUP.md.",
  not_granted: "Google Drive is not available in this view. Open the page in Claude.",
};
async function wbDocuments() {
  const snap = await col.get();
  /* a copy from the cache may be old or empty */
  if (snap.metadata?.fromCache || !snap.docs.length) throw { code: "not_read" };
  return Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
}
/* the file as Morrow Table sent it, or "" */
async function wbFoodText(m) {
  const id = wfSheetId(wsDoc("_ws")?.foodSheet);
  if (!id) return "";
  const got = wfDecode((await m.callTool(WF_GS, "get_values", { spreadsheetId: id, range: WF_RANGE }))?.payload?.values);
  if (got && !got.ok) throw { code: "food" };
  return got ? got.text : "";
}
const wbFile = (m, title, textContent, parentId) =>
  m.callTool(WB_GD, "create_file", {
    ...{ title, textContent, contentMimeType: "application/json", disableConversionToGoogleType: true },
    ...(parentId && { parentId }),
  });
async function wbRun() {
  if (wbState.busy || !col || !loaded) return false;
  wbState = { busy: true, tried: Date.now(), error: "" };
  wbDraw();
  try {
    const m = (await window.claude?.use?.("mcp")) ?? null;
    if (!m) throw { code: "not_granted" };
    const day = lfToday(),
      documents = await wbDocuments();
    const all = { app: "KogsKalender", part: "All", exported: new Date().toISOString(), documents };
    await wbFile(m, `morrow-plan-${day}.json`, JSON.stringify(all), wbSet().folder);
    /* the main copy is safe from here on; a problem with the second one is said, not hidden */
    await wsSave({ backup: { ...wbSet(), at: Date.now() } });
    const food = await wbFoodText(m).catch((e) => {
      console.error(e);
      return null;
    });
    if (food) await wbFile(m, `morrow-table-${day}.json`, food, wbSet().foodFolder || wbSet().folder);
    wbState.error = food === null ? "Morrow Plan is saved, but Morrow Table could not be read." : "";
  } catch (e) {
    console.error(e);
    wbState.error = WB_ERRORS[e?.code] || "The copy could not be saved. It is tried again in an hour.";
  }
  wbState.busy = false;
  wbDraw();
  return !wbState.error;
}
function wbWatch() {
  if (!wbSet().on || !loaded || document.hidden || wbState.busy || !wbDue()) return;
  if (Date.now() - wbState.tried > WB_RETRY) wbRun();
}
function wbRow() {
  const { on, at } = wbSet(),
    last = at ? `Last copy ${wsAgo(at)}.` : "No copy yet.";
  const text = wbState.busy
    ? "Saving a copy …"
    : on
    ? `${wbState.error || "A copy of all your data is saved every day this page is open."} ${last}`
    : "Once switched on, a file with all your data is added to your Drive every day.";
  const btn = (act, label) =>
    `<button type="button" class="tb" id="${act}B" data-lf="${act}"${wbState.busy ? " disabled" : ""}>${label}</button>`;
  return [
    "Backup in Google Drive",
    on ? (wbState.error ? "bad" : at ? "ok" : "") : "",
    text,
    on ? btn("wbNow", "Save a copy now") + btn("wbOff", "Switch off") : btn("wbOn", "Switch on"),
    on ? (wbState.error ? "Unavailable" : at ? "Connected" : "On, no copy yet") : "Off",
  ];
}
function wbDraw() {
  if ($("wsLinkDlg")?.open) {
    const box = $("wsLinkDlg").querySelector(".lfDb"),
      key = box.contains(document.activeElement) ? focusKey(document.activeElement) : "";
    box.innerHTML = wsLinksHtml();
    if (key) box.querySelector(key)?.focus();
  }
  if (!typingIn()) wsShell();
}
LF_ACT.wbNow = () => wbRun();
LF_ACT.wbOn = async () => {
  if (await wsSave({ backup: { ...wbSet(), on: true } })) await wbRun();
};
LF_ACT.wbOff = async () => {
  if (await wsSave({ backup: { ...wbSet(), on: false } })) toast("Off. The files stay in your Drive.");
  wbState.error = "";
  wbDraw();
};
