/* ---- templates for recurring work (stored in todos/_templates) */
/* own templates ("Save as template"); until some are saved, those of private.js */
const tplList = () => (Array.isArray(dkTpl) ? dkTpl : PRIVATE.templates);
function dkTplHtml() {
  const L = tplList();
  const val = (i, k, std) => esc(dkTplVals?.i === i ? dkTplVals[k] : std);
  return `<section class="dktpl"><h2><span>Recurring work</span><small>One click creates the task with its parts.</small></h2><div class="dktl">${L.length ? "" : `<p class="dkok">No templates yet. Open a task and choose "Save as template for recurring work".</p>`}${L.map(
    (
      t,
      i,
    ) => `<div class="dkti2${dkTplOpen === i ? " open" : ""}"><button type="button" class="dktb" data-tpl="${i}"><b>${esc(t.name)}</b><small>${esc(t.cat)} · ${t.subs.length ? t.subs.length + " parts · " : ""}${esc(effTxt(t.subs.reduce((m, x) => m + x[1], 0) || t.effort || 60))}</small></button><button type="button" class="x" data-tpldel="${i}" aria-label="Remove template ${esc(t.name)}" title="Remove template">×</button>
  ${dkTplOpen === i ? `<form class="dktf" data-tplform="${i}"><label>Title <input name="t" value="${val(i, "t", t.title.replace("#", ""))}" required></label><label>Deadline <input type="date" name="d" value="${val(i, "d", ymd(addDays(today(), t.days || 7)))}"></label><button type="submit" class="aib">Create</button></form>` : ""}</div>`,
  ).join("")}</div></section>`;
}
async function tplSave(L) {
  const was = dkTpl;
  dkTpl = L;
  let ok = true;
  if (col) {
    try {
      await col.doc("_templates").set({ list: L });
    } catch (e) {
      dkTpl = was;
      ok = false;
      fail(e);
    }
  }
  renderDesk();
  return ok;
}
async function tplCreate(i, title, due) {
  const t = tplList()[i];
  if (!t || !col) return;
  const id = col.doc().id,
    subs = t.subs.map(([n]) => ({ t: n, d: false }));
  const effort = t.subs.reduce((m, x) => m + x[1], 0) || t.effort || 60;
  if (
    !(await put(id, {
      title: title.trim() || t.title.replace("#", ""),
      cat: t.cat,
      due: due || "",
      time: "",
      effort,
      flexible: true,
      note: "",
      done: false,
      created: Date.now(),
      repeat: "",
      subs,
    }))
  )
    return;
  dkTplOpen = null;
  dkTplVals = null;
  dkSel = id;
  toast("Task created · click Schedule parts to book its blocks");
  render();
}
