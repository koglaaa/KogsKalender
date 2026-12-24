/* ---- Workspace: what is new in the Google Sheet of Morrow Table ----
   Morrow Table on the iPhone saves to a sheet of the user (tab "nutrition"). This part looks at it with the Google Sheets
   connector, keeps the summary _wn for Today and tells the app in its frame (ws-table.js), which reads and writes the
   rest. Off until a sheet is entered: its id is in _ws.foodSheet, never in the code. The summary carries the rev of the sheet; a rev that is stored already is not
   written again, so several open windows do not disturb each other; only a summary of an older kind (WF_V) is renewed.
     wfWatch()      called with every redraw; starts, changes or stops the reading
     wfLive()       true while the sheet is read without an error
     wfSyncText()   how it stands, in words */
const WF_GS = "Google Sheets";
const WF_RANGE = "nutrition!A1:A400";
/* the runtime pauses this while the page is hidden and catches up on return */
const WF_WATCH = { cache: { staleTime: 30000, gcTime: 600000 }, refetchInterval: 60000 };
/* state: off | busy | ok | empty (nothing was sent yet) | error; recipes: of the last answer */
let wfLink = { id: "", state: "off", text: "", recipes: null, stop: null };
const wfLive = () => wfLink.state === "ok";
const wfSheetId = (text) => {
  const s = String(text || "").trim(),
    id = /\/spreadsheets\/d\/([\w-]{20,100})/.exec(s)?.[1] || s;
  return /^[\w-]{20,100}$/.test(id) ? id : "";
};
const WF_ERRORS = {
  needs_reauth: "Google Sheets needs to be reconnected: claude.ai → Settings → Connectors.",
  server_not_connected: "Google Sheets is not connected. Connect it in claude.ai → Settings → Connectors.",
  selection_required: "Google Sheets is not connected. Connect it in claude.ai → Settings → Connectors.",
  approval_required: "Reading Google Sheets has not been allowed yet.",
  consent_required: "Reading Google Sheets has not been allowed yet.",
  not_in_manifest: "This copy of the app may not read Google Sheets yet. See SETUP.md.",
  not_granted: "Google Sheets is not available in this view. Open the page in Claude.",
};
/* the tab appears with the first sync, until then Google calls the range invalid */
const wfNoTab = (e) => /unable to parse range/i.test(e?.message || "");
function wfSyncText() {
  if (wfLink.state === "busy") return "Reading your Google Sheet …";
  if (wfLink.state === "empty") return "Your Google Sheet is connected. Nothing is in it yet.";
  return wfLink.state === "ok" ? "Kept the same on your devices over your Google Sheet." : wfLink.text;
}
function wfLinkState(link, state, text = "") {
  if (wfLink !== link || (link.state === state && link.text === text)) return;
  Object.assign(link, { state, text });
  if (!typingIn()) wsDraw();
}
async function wfTake(link, values) {
  const got = wfDecode(values);
  if (!got) return wfLinkState(link, "empty");
  if (!got.ok) return wfLinkState(link, "error", got.error);
  if (link.rev !== got.rev) {
    const read = wfParse(got.text);
    if (!read.ok) return wfLinkState(link, "error", read.error);
    const old = wsDoc("_wn"),
      same = old?.rev === got.rev && old.v >= WF_V;
    if (!same && !(await wsPut("_wn", { ...read.summary, rev: got.rev, readAt: Date.now() })))
      return wfLinkState(link, "error", "The new copy could not be stored.");
    if (wfLink !== link) return undefined;
    Object.assign(link, { rev: got.rev, recipes: read.recipes });
    wtSay({ say: "sheet" });
    if (link.state === "ok" && !typingIn()) wsDraw();
  }
  return wfLinkState(link, "ok");
}
async function wfWatch() {
  const id = loaded && wsOn() ? wfSheetId(wsDocs.get("_ws")?.foodSheet) : "";
  if (id === wfLink.id) return;
  wfLink.stop?.();
  const link = { id, state: id ? "busy" : "off", text: "", recipes: null, stop: null };
  wfLink = link;
  if (!id) return;
  const failed = (e) => {
    if (wfNoTab(e)) return wfLinkState(link, "empty");
    console.error(e);
    return wfLinkState(link, "error", WF_ERRORS[e?.code] || "The Google Sheet could not be read. It is tried again.");
  };
  try {
    const m = (await window.claude?.use?.("mcp")) ?? null;
    if (wfLink !== link) return;
    if (!m) throw { code: "not_granted" };
    /* one answer after the other */
    let last = Promise.resolve();
    link.stop = m.watchTool(
      WF_GS,
      "get_values",
      { spreadsheetId: id, range: WF_RANGE },
      (ev) => {
        last = last
          .then(() => {
            if (wfLink !== link) return undefined;
            return ev.type === "data" ? wfTake(link, ev.result?.payload?.values) : failed(ev.error);
          })
          .catch(failed);
      },
      WF_WATCH,
    );
  } catch (e) {
    failed(e);
  }
}

/* ---------- the dialog on the Morrow Table page ---------- */
function wfSheetDlg() {
  const on = !!wfLink.id;
  lfDlg("wfSheetD", {
    title: "Google Sheet of Morrow Table",
    cls: "small",
    body: on
      ? `<p role="status">${esc(wfSyncText())}</p><p class="lfQuiet">It keeps Morrow Table the same here and on your iPhone. Without it, everything stays on this device.</p>`
      : `<p>Paste the link of the sheet that your iPhone uses. Morrow Table is then the same on all your devices.</p><div class="wfSheet"><input id="wfSheet" autocomplete="off" placeholder="https://docs.google.com/spreadsheets/…" aria-label="Link of the Google Sheet"></div>`,
    foot: on
      ? `<button type="button" class="tb" data-lf="wfUnlink">Disconnect this sheet</button><span class="lfSp"></span><button type="button" class="tb pri" data-lf="close">Close</button>`
      : `<span class="lfSp"></span><button type="button" class="tb" data-lf="close">Cancel</button><button type="button" class="tb pri" data-lf="wfConnect">Connect this sheet</button>`,
  });
}
LF_ACT.wfSheetDlg = () => wfSheetDlg();
LF_ACT.wfConnect = async () => {
  const id = wfSheetId($("wfSheet").value);
  if (!id) return toast("This is not the link of a Google Sheet.");
  if (await wsSave({ foodSheet: id })) {
    $("wfSheetD").close();
    wsDraw();
  }
  return undefined;
};
LF_ACT.wfUnlink = async () => {
  $("wfSheetD").close();
  if (await wsSave({ foodSheet: "" })) toast("Disconnected. Morrow Table keeps what it has on this device.");
  wsDraw();
};
/* the recipes of Morrow Table, always as they are there now, with the documents they have here (ids as in _mr_) */
function wfLiveRecipes(stored) {
  const diff = wfRecipeDiff(wfLink.recipes || [], new Map(stored.map((r) => [r.id, r])));
  return [...diff.fresh, ...diff.changed];
}
const wfIsLive = (id) => (wfLink.recipes || []).some((r) => r.id === id);
