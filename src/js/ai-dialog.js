function aiOpen(text) {
  $("aiYou").textContent = text ? "“" + text + "”" : "";
  if (!$("aidlg").open) $("aidlg").showModal();
}
$("aiX").addEventListener("click", () => {
  $("aidlg").close();
});
$("aidlg").addEventListener("close", () => {
  if (!pending.some((p) => p.state === "busy")) {
    pending = [];
    $("aiOut").innerHTML = "";
  }
});
$("ai2").addEventListener("submit", (e) => {
  e.preventDefault();
  const t = $("aiq2").value.trim();
  if (!t) return;
  $("aiq").value = t;
  $("aiq2").value = "";
  $("ai").requestSubmit();
});
$("ai").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("aiq").value.trim();
  if (!text) return $("aiq").focus();
  aiOpen(text);
  if (!pending.some((p) => !aiLocked(p)))
    $("aiOut").innerHTML = `<p class="aiload">Reading your entry and checking your calendar …</p>`;
  else $("aiOut").insertAdjacentHTML("afterbegin", `<p class="aiload">Reading …</p>`);
  const btn = $("aiBtn");
  btn.disabled = true;
  btn.textContent = "Thinking …";
  try {
    const sample = await (window.claude?.use?.("sample") ?? null);
    if (!sample) throw { code: "not_granted" };
    const prompt = aiRules(await ctxEvents()) + `Eingabe: """${text.slice(0, 2000)}"""`;
    const out = await sample.json(prompt);
    const list = resolveRefs(
      mergeTaskBlocks((Array.isArray(out?.items) ? out.items : []).map(clean).filter(Boolean)),
    ).slice(0, 20);
    if (list.filter((x) => x.kind === "todo").length === 1)
      fixFromText(
        list.find((x) => x.kind === "todo"),
        text,
      );
    if (!list.length) renderPending("I didn't find an event, a task or worked time in that.");
    else {
      pending = pending.filter((p) => p.state !== "ok").concat(list);
      renderPending("Please check and add.");
      $("aiq").value = "";
      list.forEach(checkClash);
      list.forEach((p) => {
        if (p.kind === "todo" && p.partBlocks && (p.subs || []).some((s) => !s.start))
          suggestParts(pending.indexOf(p), false);
      });
    }
  } catch (err) {
    renderPending(
      err && err.code === "not_granted"
        ? "AI is not available in this view. Open the page in Claude."
        : err && err.code === "rate_limited"
          ? "Too many requests right now. Please try again shortly."
          : "That didn't work. Please try again.",
    );
  } finally {
    btn.disabled = false;
    btn.textContent = "Add with AI";
  }
});
async function refine(i) {
  const p = pending[i];
  if (!p || aiLocked(p) || p.rfBusy) return;
  const q = (p.rf || "").trim();
  if (!q) return;
  p.rfBusy = true;
  p.rfErr = "";
  renderPending();
  try {
    const sample = await (window.claude?.use?.("sample") ?? null);
    if (!sample) throw { code: "not_granted" };
    const cur = { ...p };
    [
      "state",
      "clash",
      "rf",
      "rfBusy",
      "rfErr",
      "err",
      "blockGuess",
      "_busy",
      "psBusy",
      "_pp",
      "_busyL",
      "tf",
      "tfSig",
      "tfErr",
      "cxT",
      "noGuess",
    ].forEach((k) => delete cur[k]);
    const out = await sample.json(
      aiRules(await ctxEvents()) +
        `Bestehender Eintrag (JSON): ${JSON.stringify(cur)}
${aiWho("Der")} ergänzt/korrigiert dazu: """${q.slice(0, 1000)}"""
Gib den korrigierten Eintrag zurück (alle Felder, Unverändertes beibehalten). Falls die Ergänzung klar mehrere Einträge verlangt, mehrere. Ein Termin kann zur Aufgabe werden und umgekehrt, wenn ${aiWho("der")} das sagt.`,
    );
    const list = resolveRefs((Array.isArray(out?.items) ? out.items : []).map(clean).filter(Boolean)).slice(0, 10);
    if (!list.length) {
      p.rfBusy = false;
      p.rfErr = "Couldn't apply that. Try rephrasing.";
      renderPending();
      return;
    }
    const first = list.find((x) => x.kind === p.kind);
    if (first)
      for (const k of ["savedId", "blockPlan", "blockSig", "booked", "state", "err"])
        if (p[k] !== undefined) first[k] = p[k];
    pending.splice(i, 1, ...list);
    renderPending("Updated. Please check and add.");
    list.forEach(checkClash);
    list.forEach((p) => {
      if (p.kind === "todo" && p.partBlocks && (p.subs || []).some((s) => !s.start))
        suggestParts(pending.indexOf(p), false);
    });
  } catch (err) {
    p.rfBusy = false;
    p.rfErr =
      err && err.code === "not_granted" ? "AI is not available in this view." : "That didn't work. Please try again.";
    renderPending();
  }
}
