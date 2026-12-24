/* ---- Workspace: the page of Morrow Utility ----
   One line for each tool; so far that is the Markdown converter, a Windows program of its own. The button starts it. Only
   the installed app may start programs (desktop.childProcess), so elsewhere the page says so.
   PRIVATE.converter = folder of the converter, with "/". */
const WU_START = "Launch-MarkItDown.vbs";
let wuDesk = null,
  wuState = "";
/* main.js calls this once the desktop functions are there; dk.childProcess exists only in the installed app */
function wuInit(dk) {
  wuDesk = dk?.childProcess ? dk : null;
  if (tab === "utility") wsDraw();
}
function wuSay(text) {
  wuState = text;
  if (tab === "utility") wsDraw();
}
const wuPath = () => (PRIVATE.converter ? PRIVATE.converter.replace(/\/+$/, "") + "/" + WU_START : "");
async function wuOpen() {
  const file = wuPath();
  try {
    if (!(await wuDesk.fs.exists(file))) return wuSay(`The converter was not found. It should be here: ${file}`);
    wuSay("The converter is opening …");
    const run = wuDesk.childProcess.spawn("wscript.exe", [file.replace(/\//g, "\\")]);
    run.on("error", (e) => {
      console.error(e);
      wuSay(/^EPERM/.test(e.message) ? "Windows access was not allowed, so the converter could not be opened. Click again and choose Allow." : `The converter could not be opened. ${e.message}`);
    });
    run.on("exit", (code) => wuSay(code ? "The converter could not be opened." : "The converter is open in its own window."));
  } catch (e) {
    console.error(e);
    wuSay(/^EPERM/.test(e.message) ? "Access to this computer was not allowed, so the converter could not be opened." : `The converter could not be opened. ${e.message}`);
  }
}
LF_ACT.wuOpen = () => wuOpen();
function wuTool() {
  const why = !wuDesk
    ? isPhone()
      ? "It is a Windows program, so it opens on the laptop, not on a phone."
      : "It opens from the installed Morrow app on the laptop. A page in the browser may not start programs."
    : wuPath()
      ? ""
      : "Its folder is not set up in this copy of Morrow.";
  return lfPanel("wuConv", {
    title: "Markdown converter",
    body: `<p class="wlIntro">Turns PDF, Word, PowerPoint, Excel, web pages, e-mails and text files into Markdown. You choose the files and where the result is saved.</p>
<p class="wlAct"><button type="button" class="tb pri" data-lf="wuOpen"${why ? " disabled" : ""}>Open the converter</button></p><p class="lfQuiet" role="status">${esc(why || wuState || "It opens in a window of its own.")}</p>`,
    cls: "pUtility",
  });
}
wsAddPage({
  id: "utility",
  label: PRODUCTS.utility.name,
  render(el) {
    lfHtml(
      el,
      `<div class="wsHead"><h2>${brandLogo("utility")}</h2></div>
<div class="wsBody" data-fit><div class="wsCols n${isPhone() ? 1 : 2}" data-keep="wuCols"><div class="wsCol">${wuTool()}</div></div></div>`,
    );
  },
});
