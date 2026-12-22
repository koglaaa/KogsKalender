let tlSaveUndo = null;
/* merged sessions first, only then delete the originals: a failure in between loses no time */
async function tlSaveClean(r, t0) {
  for (const [id, e] of r.upd) {
    const { id: _, ...d } = e;
    d.edited = t0;
    await col.doc("_tl_" + id).set(d);
  }
  for (const id of r.del) await col.doc("_tl_" + id).delete();
}
/* deleted entries come back first, only then are the merged ones shortened again */
async function tlSaveRevert(r, before) {
  tlSaving++;
  try {
    for (const id of new Set([...r.del, ...r.upd.keys()])) {
      const o = before.get(id);
      if (!o) continue;
      const { id: _, ...d } = o;
      await col.doc("_tl_" + id).set(d);
    }
    await tlArchWrite([...before.values()], ["w", "m", "q", "y"]);
    toast("Clean-up undone · files saved again");
  } catch (x) {
    toast("Undo failed: " + (x.message || x) + " No time is lost. Press Save logs again.");
  } finally {
    tlSaving--;
  }
}
async function tlSaveLogs() {
  if (!col || !loaded) return toast("No connection to storage.");
  const before = new Map([...tlMap.values()].map((e) => [e.id, e])),
    r = tlClean([...tlMap.values()]),
    t0 = Date.now();
  tlSaving++;
  try {
    await tlSaveClean(r, t0);
    const purge = new Set(r.merged.map((m) => m[1]).concat(r.short.map((e) => e.id)));
    const files = await tlArchWrite(r.keep, ["w", "m", "q", "y"], purge);
    let ny = 0;
    if (tlDisk.state === "ready") ny = (await diskEnsureAll()).dirs;
    const nd = await tlDiskWrite(files);
    if (ny) toast(ny + " missing month folder" + (ny === 1 ? "" : "s") + " created");
    if (tlDisk.state === "ready")
      toast(
        tlDiskBad() ||
          (nd ? "Also saved on this PC · " + nd + " file" + (nd === 1 ? "" : "s") : "Files on this PC are up to date"),
      );
    tlSaveUndo = r.del.size || r.upd.size ? () => tlSaveRevert(r, before) : null;
    tlSaveShow(r, files, before);
  } catch (x) {
    toast("Saving the logs failed: " + (x.message || x) + " No time is lost. Press Save logs again.");
  } finally {
    tlSaving--;
  }
}
function tlSaveShow(r, files, before) {
  const d = $("savedlg"),
    lab = (f) => tlSelLabel(f.lv + ":" + f.key),
    ent = (e) =>
      esc(
        dshort(new Date(e.startMs)) +
          " " +
          hm(new Date(e.startMs)) +
          "–" +
          hm(new Date(e.endMs)) +
          " · " +
          (tlInfo(e).task || e.title || "") +
          (tlInfo(e).part ? " › " + tlInfo(e).part : ""),
      );
  const cleaned = r.short.length + r.merged.length + r.pz;
  const order = { w: 0, m: 1, q: 2, y: 3 },
    fl = [...files].sort((a, b) => order[a.lv] - order[b.lv] || b.key.localeCompare(a.key));
  $("svBody").innerHTML = `<section><h4>1 · Check</h4>${
    r.warn.length
      ? `<ul class="svL">${r.warn
          .map((w) => {
            const e = before.get(w.id) || {};
            return `<li class="warn"><button type="button" class="linkb" data-svedit="${esc(w.id)}">${ent(e)}</button> · ${esc(w.why)}</li>`;
          })
          .join("")}</ul>`
      : `<p class="ok">Everything looks fine.</p>`
  }</section>
 <section><h4>2 · Clean-up</h4>${cleaned ? `<ul class="svL">${r.short.length ? `<li>${r.short.length} session${r.short.length === 1 ? "" : "s"} under 1 minute removed</li>` : ""}${r.pz ? `<li>${r.pz} pause${r.pz === 1 ? "" : "s"} under 60 seconds counted as work</li>` : ""}${r.merged.length ? `<li>${r.merged.length} stop-and-start${r.merged.length === 1 ? "" : "s"} within 60 seconds merged into one session</li>` : ""}</ul>` : `<p class="ok">Nothing to clean up.</p>`}</section>
 <section><h4>3 · Saved files</h4><table class="tlEnt"><tbody>${fl.map((f) => `<tr><td>${esc(TL_LV[f.lv][0].toUpperCase() + TL_LV[f.lv].slice(1))}</td><td>${esc(lab(f))}</td><td class="num">${f.sessions} session${f.sessions === 1 ? "" : "s"}</td><td class="num"><b>${tlFmt(f.net)}</b></td><td class="muted">${f.skipped ? "too large, not saved" : f.changed ? "updated" : "unchanged"}</td></tr>`).join("")}</tbody></table></section>`;
  $("svUndo").hidden = !tlSaveUndo;
  d.showModal();
}
const QN = ["Q1 · Jan–Mar", "Q2 · Apr–Jun", "Q3 · Jul–Sep", "Q4 · Oct–Dec"],
  MONL = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
function tlSelRange(sel) {
  const [k, v] = sel.split(":");
  if (k === "w") return tlChunkRange("w", v);
  if (k === "m") return tlChunkRange("m", v);
  if (k === "q") {
    const [y, q] = v.split("-Q").map(Number);
    return { from: new Date(y, (q - 1) * 3, 1).getTime(), to: new Date(y, q * 3, 1).getTime() };
  }
  const y = +v;
  return { from: new Date(y, 0, 1).getTime(), to: new Date(y + 1, 0, 1).getTime() };
}
function tlSelLabel(sel) {
  const [k, v] = sel.split(":"),
    rg = tlSelRange(sel),
    a = new Date(rg.from),
    b = addDays(new Date(rg.to), -1);
  if (k === "w")
    return (
      "Week " +
      +v.split("-W")[1] +
      " · " +
      a.getDate() +
      "." +
      (a.getMonth() + 1) +
      ".–" +
      b.getDate() +
      "." +
      (b.getMonth() + 1) +
      "." +
      b.getFullYear()
    );
  if (k === "m") return MONL[a.getMonth()] + " " + a.getFullYear();
  if (k === "q")
    return (
      QN[+v.split("-Q")[1] - 1].split(" · ")[0] +
      " " +
      a.getFullYear() +
      " · " +
      QN[+v.split("-Q")[1] - 1].split(" · ")[1]
    );
  return "Year " + v;
}
function tlArchAll() {
  const out = [];
  for (const [id, x] of tlArch) if (id.startsWith("_ar_w_")) for (const e of x.entries || []) out.push(e);
  return out;
}

