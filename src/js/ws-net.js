/* ---- Workspace: the network of Morrow Table ----
   The frame of Morrow Table has no network and this page may not reach other websites either. The installed app may start curl,
   and curl talks to the three places the person has set up: their Firebase database, its sign-in, and the script of their own
   Google Sheet (photos). Nothing else is let through (WN_URL).
     net       {url, method, type, body} → {status, text}
     netOpen   {id, url}: a line that stays open; what arrives is told as {say: "net", line: id, text}, its end as {…, end: true, code}
     netClose  {id}
     netAllow  asks for the permission to start programs; only after a click
   Tokens and data go to curl through its standard input, never as arguments, which other programs could read. */
const WN_URL =
  /^https:\/\/([a-z0-9-]+(\.[a-z0-9-]+)*\.(firebaseio\.com|firebasedatabase\.app)\/|(identitytoolkit|securetoken)\.googleapis\.com\/v1\/|script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$)[^\s"\\]*$/;
const WN_METHODS = ["POST", "PATCH", "GET"];
const WN_CODES = { 6: "offline", 7: "offline", 28: "offline", 35: "offline", 52: "offline", 56: "offline" };
const wnLines = new Map();
/* a value of curl's own configuration; everything beyond ASCII is written as JSON writes it, so no byte can be torn apart */
const wnQuote = (text) =>
  '"' +
  String(text)
    .replace(/[\u0080-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"))
    .replace(/[\\"]/g, "\\$&")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t") +
  '"';
async function wnReady() {
  if (!wuDesk) throw wtFail("app");
  /* never a question out of nowhere: the person is asked when they click, see netAllow */
  const state = await wuDesk.permissions?.state("full-access").catch(() => "unavailable");
  if (state === "prompt") throw wtFail("allow");
  if (state === "denied") throw wtFail("denied");
}
function wnCurl(lines, onText, onEnd) {
  const run = wuDesk.childProcess.spawn("curl.exe", ["-q", "-K", "-"]);
  let over = false;
  const end = (code, say = "") => {
    if (over) return;
    over = true;
    onEnd(code, say);
  };
  run.stdout.on("data", onText);
  run.on("error", (e) => (/^EPERM/.test(e.message) ? end("denied") : end("offline", String(e.message).slice(0, 80))));
  run.on("close", (code) => end(code ? WN_CODES[code] || "offline" : null, code ? "curl " + code : ""));
  run.stdin
    /* Windows asks whether a certificate was withdrawn; where nobody answers that, go on, as browsers do */
    .write([...lines, "ssl-revoke-best-effort"].join("\n") + "\n")
    .then(() => run.stdin.end())
    .catch((e) => end("offline", String(e?.message || "").slice(0, 80)));
  return run;
}
async function wnSend({ url, method = "GET", type, body }) {
  if (!WN_URL.test(url) || !WN_METHODS.includes(method)) throw wtFail("bad");
  await wnReady();
  const lines = [`url = ${wnQuote(url)}`, "silent", 'proto = "=https"', 'proto-redir = "=https"', "location", "max-time = 60", 'write-out = "\\n%{http_code}"'];
  /* curl turns a POST that is sent on into a GET by itself, as the script of the sheet needs it; a named method would stay */
  if (method === "PATCH") lines.push('request = "PATCH"');
  if (type) lines.push(`header = ${wnQuote("Content-Type: " + type)}`);
  if (body != null) lines.push('header = "Expect:"', `data-raw = ${wnQuote(body)}`);
  let out = "";
  return new Promise((yes, no) =>
    wnCurl(
      lines,
      (s) => (out += s),
      (code, say) => {
        const cut = out.lastIndexOf("\n");
        if (code || cut < 0) no(wtFail(code || "offline", say));
        else yes({ status: +out.slice(cut + 1), text: out.slice(0, cut) });
      },
    ),
  );
}
async function wnOpen({ id, url }) {
  if (!WN_URL.test(url) || url.startsWith("https://script.")) throw wtFail("bad");
  await wnReady();
  const say = (m) => wnLines.get(id) === line && wtSay({ say: "net", line: id, ...m }),
    line = { run: null };
  wnLines.set(id, line);
  line.run = wnCurl(
    [`url = ${wnQuote(url)}`, "silent", "no-buffer", "fail", 'proto = "=https"', 'proto-redir = "=https"', "location", "connect-timeout = 15", 'header = "Accept: text/event-stream"'],
    (text) => say({ text }),
    (code) => {
      say({ end: true, code: code || "offline" });
      if (wnLines.get(id) === line) wnLines.delete(id);
    },
  );
}
function wnClose({ id }) {
  const line = wnLines.get(id);
  wnLines.delete(id);
  line?.run.kill().catch(() => {});
}
const wnCloseAll = () => [...wnLines.keys()].forEach((id) => wnClose({ id }));
async function wnAllow() {
  if (!wuDesk) throw wtFail("app");
  const r = await wuDesk.permissions?.request(["full-access"]);
  if (r?.["full-access"] === "denied") await wuDesk.permissions.manage();
  return true;
}
Object.assign(WT_OPS, { net: wnSend, netOpen: wnOpen, netClose: wnClose, netAllow: wnAllow });
