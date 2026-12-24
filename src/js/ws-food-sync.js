/* ---- Workspace: KogsNutrition by itself, over a private Google Sheet ----
   KogsNutrition saves to a sheet of the user (tab "nutrition"); this page only reads it, with the Google Sheets
   connector, and writes the same summary _wn as a backup file does. Off until a sheet is entered: its id is in
   _ws.foodSheet, never in the code. The copy carries the rev of the sheet; a rev that is stored already is not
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
  if (wfLink.state === "empty") return "Your Google Sheet is connected. KogsNutrition has not sent anything yet.";
  return wfLink.state === "ok" ? "Updates by itself over your Google Sheet." : wfLink.text;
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

/* ---------- on the KogsNutrition page ---------- */
function wfSheetHtml() {
  const on = !!wfLink.id,
    text = on
      ? wfSyncText()
      : "KogsNutrition can save to a Google Sheet of yours. This page then reads it every minute while it is open.";
  const field = on
    ? `<button type="button" class="tb" data-lf="wfUnlink">Disconnect</button>`
    : `<input id="wfSheet" autocomplete="off" placeholder="Link of the sheet" aria-label="Link of the Google Sheet"><button type="button" class="tb" data-lf="wfConnect">Connect</button>`;
  return `<details class="wfAlt" data-keep="wfAuto"><summary>Update by itself${on ? "" : ": off"}</summary><p class="lfQuiet" role="status">${esc(text)}</p><div class="wfSheet">${field}</div></details>`;
}
LF_ACT.wfConnect = async () => {
  const id = wfSheetId($("wfSheet").value);
  if (!id) return toast("This is not the link of a Google Sheet.");
  if (await wsSave({ foodSheet: id })) wsDraw();
  return undefined;
};
LF_ACT.wfUnlink = async () => {
  if (await wsSave({ foodSheet: "" })) toast("Disconnected. The last copy stays here.");
  wsDraw();
};
/* recipes are offered on a click only: the sheet changes often */
function wfNewRecipes() {
  if (!wfLink.recipes?.length) return 0;
  const diff = wfRecipeDiff(wfLink.recipes, new Map(lfDocs("_mr_").map((r) => [r.id, r])));
  return diff.fresh.length + diff.changed.length;
}
LF_ACT.wfRecipesOf = () => wfOffer(wfLink.recipes || []);
