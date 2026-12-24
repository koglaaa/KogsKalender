/* hours archive on this PC (installed desktop app only): the same files as folders
   <root>/YYYY/YYYY-Qn/YYYY-MM Month/ with one CSV per week, month, quarter and year */
const TL_DISK_DEFAULT = "~/Documents/KogsKalender/Hours archive";
let tlDisk = { dk: null, state: "none", root: TL_DISK_DEFAULT, last: 0, err: "", stale: tlDiskStale() };
/* archive documents whose CSV could not be written (usually open in Excel); written again at the next save */
function tlDiskStale() {
  try {
    return new Set(JSON.parse(localStorage.getItem("todo-arch-stale") || "[]"));
  } catch {
    return new Set();
  }
}
function tlDiskKeepStale() {
  try {
    localStorage.setItem("todo-arch-stale", JSON.stringify([...tlDisk.stale]));
  } catch (x) {
    console.error(x);
  }
}
/* one file on its own, so that a locked one does not stop the others */
async function tlDiskPut(id, write) {
  try {
    const n = await write();
    tlDisk.stale.delete(id);
    return n;
  } catch (x) {
    tlDisk.stale.add(id);
    console.error(x);
    return 0;
  }
}
const tlDiskBad = () => {
  const n = tlDisk.stale.size;
  return !n
    ? ""
    : n +
        (n === 1
          ? " file could not be updated, it is probably open"
          : " files could not be updated, they are probably open");
};
function tlDiskRel(lv, key) {
  const at = (ms) => {
    const d = new Date(ms),
      y = d.getFullYear(),
      m = d.getMonth();
    return { y, q: Math.floor(m / 3) + 1, m };
  };
  const mdir = (y, m) => y + "-" + pad(m + 1) + " " + MONL[m],
    qdir = (y, q) => y + "-Q" + q;
  if (lv === "w") {
    const rg = tlChunkRange("w", key),
      a = at(rg.from + 3 * 864e5),
      f = new Date(rg.from),
      l = addDays(f, 6);
    return [
      a.y,
      qdir(a.y, a.q),
      mdir(a.y, a.m),
      key + " (" + f.getDate() + "." + (f.getMonth() + 1) + ".-" + l.getDate() + "." + (l.getMonth() + 1) + ".).csv",
    ];
  }
  if (lv === "m") {
    const [y, m] = key.split("-").map(Number);
    return [y, qdir(y, Math.floor((m - 1) / 3) + 1), mdir(y, m - 1), mdir(y, m - 1) + ".csv"];
  }
  if (lv === "q") {
    const y = +key.slice(0, 4);
    return [y, key, key + ".csv"];
  }
  return [key, key + ".csv"];
}
/* RULE for every archive on the PC: on start, and on the first load after an app update,
   check that the archive's required folders and files exist and create only what is missing.
   Existing files are rewritten only when their data changed or the archive's file format (fmt) changed.
   A new archive registers once with diskArchive({id, fmt, root(), dirs(), files()}):
   dirs() -> folder paths that must exist, files() -> [{path, data()}] that must exist. */
const DISK_ARCHIVES = [];
/* true once the database has answered (not from the cache): before that the list of files is not known */
let archReady = false;
function diskArchive(spec) {
  DISK_ARCHIVES.push(spec);
}
async function diskEnsure(spec) {
  const fs = tlDisk.dk.fs,
    key = "todo-arch-fmt-" + spec.id;
  let old = "";
  try {
    old = localStorage.getItem(key) || "";
  } catch {
    /* no stored format number: the files are checked and written again */
  }
  const newFmt = old !== String(spec.fmt);
  let d = 0,
    f = 0;
  for (const dir of spec.dirs())
    if (!(await fs.exists(dir))) {
      await fs.mkdir(dir, { recursive: true });
      d++;
    }
  if (!archReady) return { dirs: d, files: f };
  for (const x of spec.files()) {
    if (!newFmt && (await fs.exists(x.path))) continue;
    f += await tlDiskPut(x.id, async () => {
      await fs.mkdir(x.path.slice(0, x.path.lastIndexOf("/")), { recursive: true });
      await fs.writeFile(x.path, x.data(), "utf8");
      return 1;
    });
  }
  tlDiskKeepStale();
  try {
    localStorage.setItem(key, String(spec.fmt));
  } catch {
    /* not remembered: the next start checks and writes the files again */
  }
  return { dirs: d, files: f };
}
async function diskEnsureAll() {
  let d = 0,
    f = 0;
  for (const a of DISK_ARCHIVES) {
    try {
      const r = await diskEnsure(a);
      d += r.dirs;
      f += r.files;
    } catch (x) {
      tlDisk.err = String(x.message || x);
      console.error(x);
    }
  }
  return { dirs: d, files: f };
}
async function tlDiskFile(lv, key, doc, force) {
  const fs = tlDisk.dk.fs,
    rel = tlDiskRel(lv, key),
    dir = tlDisk.root + "/" + rel.slice(0, -1).join("/"),
    path = dir + "/" + rel[rel.length - 1];
  if (!force && (await fs.exists(path))) return 0;
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path, tlDiskCsv(doc), "utf8");
  return 1;
}
async function tlDiskWrite(files, all) {
  if (tlDisk.state !== "ready") return 0;
  let n = 0;
  try {
    const list = all
      ? [...tlArch.keys()]
          .filter((id) => /^_ar_[wmqy]_/.test(id))
          .map((id) => ({ id, lv: id.slice(4, 5), key: id.slice(6), changed: true }))
      : files || [];
    const want = new Map(list.map((f) => [f.id, f]));
    for (const id of tlDisk.stale) if (!want.has(id)) want.set(id, { id, lv: id.slice(4, 5), key: id.slice(6) });
    for (const f of want.values()) {
      const doc = tlArch.get(f.id),
        old = tlDisk.stale.has(f.id);
      if (!doc || (f.skipped && !old)) continue;
      n += await tlDiskPut(f.id, () => tlDiskFile(f.lv, f.key, doc, !!f.changed || !!all || old));
    }
    tlDiskKeepStale();
    tlDisk.last = Date.now();
    tlDisk.err = "";
  } catch (x) {
    tlDisk.err = String(x.message || x);
    console.error(x);
  }
  return n;
}
function tlDiskDocPath(lv, key) {
  const rel = tlDiskRel(lv, key);
  return tlDisk.root + "/" + rel.join("/");
}
function tlDiskCsv(doc) {
  const blocks = doc.blocks || tlBlocksIn(doc.from, doc.to);
  return tlCsvTasks(
    (doc.entries || []).filter((e) => !e.removed),
    (x) => ({ task: x.task, part: x.part }),
    blocks,
  );
}
diskArchive({
  id: "hours",
  fmt: 3,
  dirs: () => {
    const y = new Date().getFullYear();
    return [...Array(12).keys()].map((m) => {
      const rel = tlDiskRel("m", y + "-" + pad(m + 1));
      return tlDisk.root + "/" + rel.slice(0, -1).join("/");
    });
  },
  files: () =>
    [...tlArch.keys()]
      .filter((id) => /^_ar_[wmqy]_/.test(id))
      .map((id) => {
        const lv = id.slice(4, 5),
          key = id.slice(6),
          path = tlDiskDocPath(lv, key);
        return { id, path, data: () => tlDiskCsv(tlArch.get(id)) };
      }),
});
/* Where the files go. Chosen under "Change folder" (kept on this computer), else the folder a private copy
   used before (PRIVATE.diskRoot) if it is there, else the standard one. The app never removes files. */
function tlDiskChosen() {
  try {
    return localStorage.getItem("todo-arch-root") || "";
  } catch (x) {
    console.error(x);
    return "";
  }
}
const tlDiskBase = (root) => root.replace(/\/Hours archive$/, "");
async function tlDiskRoot() {
  const own = tlDiskChosen();
  if (own) return own;
  if (!PRIVATE.diskRoot) return TL_DISK_DEFAULT;
  let there = false;
  try {
    there = await tlDisk.dk.fs.exists(tlDiskBase(PRIVATE.diskRoot));
  } catch (x) {
    console.error(x);
  }
  return there ? PRIVATE.diskRoot : TL_DISK_DEFAULT;
}
/* save the chosen folder ("" = automatic) and write the files there; returns why not, or "" */
async function tlDiskSetRoot(text) {
  const root = text.trim().replace(/\\/g, "/").replace(/\/+$/, "");
  if (root && !/^([a-z]:|~)?\//i.test(root)) return "Enter a full folder path, for example ~/Documents/Hours.";
  try {
    if (root) localStorage.setItem("todo-arch-root", root);
    else localStorage.removeItem("todo-arch-root");
  } catch {
    return "The folder could not be remembered on this computer.";
  }
  try {
    tlDisk.state = "busy";
    await tlDiskSetup();
    if (archReady) await tlDiskWrite([], true);
  } catch (x) {
    tlDisk.state = "error";
    tlDisk.err = String(x.message || x);
    return "Couldn't write to that folder: " + tlDisk.err;
  }
  return tlDiskBad();
}
function tlDiskRootOpen() {
  $("rootIn").value = tlDiskChosen();
  dlgErr("rootdlg", "");
  $("rootdlg").showModal();
}
async function tlDiskRootSubmit(e) {
  e.preventDefault();
  dlgErr("rootdlg", "");
  const bad = await tlDiskSetRoot($("rootIn").value);
  renderTime();
  if (bad) return dlgErr("rootdlg", bad);
  $("rootdlg").close();
  toast("Hours archive folder saved");
}
$("rootForm").addEventListener("submit", tlDiskRootSubmit);
$("rootX").addEventListener("click", () => $("rootdlg").close());
async function tlDiskSetup() {
  const fs = tlDisk.dk.fs;
  tlDisk.root = await tlDiskRoot();
  /* a folder "Hours archive" inside a git repo: keep the hours out of it */
  const base = tlDiskBase(tlDisk.root);
  if (base !== tlDisk.root && (await fs.exists(base + "/.git"))) {
    const there = await fs.exists(base + "/.gitignore");
    let gi = there ? null : "";
    try {
      if (there) gi = await fs.readFile(base + "/.gitignore", "utf8");
    } catch (x) {
      console.error(x);
    }
    /* a file that cannot be read is never written over */
    if (gi == null)
      toast('Please add "Hours archive/" to .gitignore yourself; the file could not be read.', null, 10000);
    else if (!/^\/?Hours archive\/?$/m.test(gi))
      await fs.writeFile(
        base + "/.gitignore",
        (gi && !gi.endsWith("\n") ? gi + "\n" : gi) + "# private work-hour files, never commit\nHours archive/\n",
        "utf8",
      );
  }
  tlDisk.state = "ready";
  try {
    localStorage.setItem("todo-arch-disk", "1");
  } catch {
    /* not remembered: after an app update the archive banner shows again instead of asking on the first click */
  }
  const r = await diskEnsureAll();
  tlDisk.last = Date.now();
  return r.files;
}
async function tlDiskInit(dk) {
  if (!dk?.fs || !dk.permissions) {
    let i = "";
    try {
      i = await dk?.install?.state();
    } catch {
      /* no install state: no install hint is shown */
    }
    if (i === "available" || i === "installed") {
      tlDisk.state = "install";
      if (tab === "time") renderTime();
    }
    return;
  }
  tlDisk.dk = dk;
  let st = "unavailable";
  try {
    st = await dk.permissions.state("full-access");
  } catch {
    /* no permission state: handled like a device without file access */
  }
  if (st === "granted") {
    try {
      tlDisk.state = "busy";
      await tlDiskSetup();
    } catch (x) {
      tlDisk.state = "error";
      tlDisk.err = String(x.message || x);
    }
  } else if (
    st === "prompt" &&
    (() => {
      try {
        return localStorage.getItem("todo-arch-disk") === "1";
      } catch {
        return false;
      }
    })()
  ) {
    /* set up before: the desktop app asks again after every app update. No banner; the first click
     anywhere in the app renews the permission and syncs the folder */
    tlDisk.state = "reask";
    const once = () => {
      removeEventListener("pointerdown", once, true);
      if (tlDisk.state === "reask") tlDiskAsk(true);
    };
    addEventListener("pointerdown", once, true);
  } else tlDisk.state = st === "prompt" ? "ask" : st === "denied" ? "denied" : "off";
  if (typeof renderTime === "function" && tab === "time") renderTime();
}
async function tlDiskAsk(quiet) {
  const dk = tlDisk.dk;
  if (!dk) return;
  try {
    if (tlDisk.state === "denied") {
      await dk.permissions.manage();
    }
    const r = await dk.permissions.request(["full-access"]);
    if (r["full-access"] !== "granted") {
      tlDisk.state = r["full-access"] === "denied" ? "denied" : quiet ? "reask" : "ask";
      toast("No access to your files: the archive stays in the app only.");
      renderTime();
      return;
    }
    tlDisk.state = "busy";
    renderTime();
    const n = await tlDiskSetup();
    if (!quiet) toast("Hours archive created on this PC · " + n + " file" + (n === 1 ? "" : "s"));
  } catch (x) {
    tlDisk.state = "error";
    tlDisk.err = String(x.message || x);
    toast("Couldn't create the folders: " + tlDisk.err);
  }
  renderTime();
}
const tlDiskShow = (root) => root.replace(/^~\//, "").replace(/\//g, "\\");
function tlDiskBar() {
  const st = tlDisk.state;
  if (st === "none" || st === "off") return "";
  const move = '<button type="button" class="tb" data-tlgo="diskroot">Change folder</button>';
  if (st === "ready")
    return `<div class="tlDisk ok"><b>On this PC:</b> <code>${esc(tlDiskShow(tlDisk.root))}</code>${tlDiskBad() ? ` <span class="bad">· ${tlDiskBad()}</span>` : tlDisk.err ? ` <span class="bad">· last write failed: ${esc(tlDisk.err)}</span>` : ""}<button type="button" class="tb" data-tlgo="diskopen">Open folder</button>${move}</div>`;
  if (st === "reask")
    return tlView === "archive"
      ? `<div class="tlDisk ok">After an app update the folder on this PC syncs again once you allow file access.<button type="button" class="tb" data-tlgo="disk">Allow and sync</button></div>`
      : "";
  if (st === "install")
    return tlView === "archive"
      ? `<div class="tlDisk ok">The archive is kept in the app. To also have it as folders on your PC, open the installed desktop app (⚙ › Install app / Open app).</div>`
      : "";
  if (st === "busy") return `<div class="tlDisk">Creating the hours archive on this PC …</div>`;
  if (st === "error")
    return `<div class="tlDisk warn">Couldn't write the hours archive: ${esc(tlDisk.err)} <button type="button" class="tb" data-tlgo="disk">Try again</button>${move}</div>`;
  return `<div class="tlDisk warn"><span>The hours archive isn't on this PC yet. It goes to <code>${esc(tlDiskShow(tlDiskChosen() || PRIVATE.diskRoot || TL_DISK_DEFAULT))}</code> with folders per year, quarter and month.</span><button type="button" class="tb pri" data-tlgo="disk">${st === "denied" ? "Allow file access" : "Create archive folders"}</button></div>`;
}
