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
$("aiOut").addEventListener("change", (e) => {
  if (e.target.closest("[data-tf]")) return; /* the time rows report for themselves */
  const ps = e.target.closest("[data-ps]");
  if (ps) {
    const p = pending[+ps.dataset.i],
      s = p?.subs?.[+ps.dataset.k];
    if (!s || aiLocked(p)) return;
    const f = ps.dataset.ps;
    if (f === "t") {
      if (ps.value.trim()) s.t = ps.value.trim().slice(0, 200);
      return;
    }
    if (f === "m") {
      s.min = +ps.value || 60;
      p.effort = p.subs.reduce((m, x) => m + (x.min || 60), 0);
    }
    renderPending();
    return;
  }
  const tk = e.target.closest("[data-pkt]");
  if (tk) {
    const box = tk.closest("[data-pki]"),
      p = pending[+box.dataset.pki];
    if (!p || aiLocked(p)) return;
    const t = box.querySelector('[data-pkt="task"]').checked,
      v = box.querySelector('[data-pkt="event"]').checked;
    if (!t && !v) {
      tk.checked = true;
      return;
    }
    if (p.kind === "todo" && (p.subs || []).length && t) {
      if (v) {
        p.partBlocks = true;
        suggestParts(+box.dataset.pki, false);
      } else {
        p.partBlocks = false;
        p.subs.forEach((x) => (x.start = ""));
        renderPending();
      }
      return;
    }
    setPvMode(p, t && v ? "both" : v ? "event" : "task");
    p.clash = [];
    renderPending();
    checkClash(p);
    return;
  }
  const f = e.target.closest("[data-e]");
  if (!f) return;
  const p = pending[+f.dataset.i];
  if (!p || aiLocked(p)) return;
  const v = f.value,
    k = f.dataset.e;
  if (p.kind === "log" || p.kind === "timer") {
    p.err = "";
    p.warn = false;
    p.warned = false;
    if (k === "lRef") {
      p.ref = v;
      renderPending();
      return;
    }
    if (k === "lAct") {
      p.activity = v;
      return;
    }
    if (k === "lNote") {
      p.note = v.trim();
      return;
    }
    if (k === "since") {
      p.since = v.trim();
      return;
    }
    return;
  }
  if (k === "title") {
    if (v.trim()) p.title = v.trim().slice(0, 200);
    return;
  }
  if (k === "note") {
    p.note = v.trim();
    return;
  }
  if (k === "loc") {
    p.location = v.trim();
    return;
  }
  if (k === "repeat") {
    p.repeat = REP[v] ? v : "";
    return;
  }
  if (k === "pp") {
    p.planParts = f.checked;
    return;
  }
  if (k === "subs") {
    p.subs = v
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 30)
      .map((t) => ({ t, d: false, min: 0, start: "" }));
    renderPending();
    return;
  }
  if (k === "cat") {
    if (CATS.includes(v)) {
      p.cat = v;
      p.clash = [];
      renderPending();
      checkClash(p);
    }
    return;
  }
  if (k === "due") {
    p.due = okDate(v) ? v : "";
    if (!p.due) p.time = "";
  } else if (k === "time") {
    p.time = /^\d{2}:\d{2}$/.test(v) && p.due ? v : "";
  } else if (k === "effort") p.effort = +v || 0;
  else if (k === "date" && okDate(v)) {
    p.date = v;
    if (p.lastDate < v) p.lastDate = v;
  } else if (k === "lastDate" && okDate(v)) p.lastDate = v < p.date ? p.date : v;
  renderPending();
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
$("aiOut").addEventListener("input", (e) => {
  const f = e.target.closest("[data-rf]");
  if (f) {
    const p = pending[+f.dataset.rf];
    if (p) p.rf = f.value;
  }
});
/* title, note, place and part names are stored while typing, not only when the field is left */
$("aiOut").addEventListener("input", (e) => {
  const f = e.target.closest("[data-e],[data-ps]");
  if (!f || f.closest("[data-tf]")) return;
  const p = pending[+f.dataset.i];
  if (!p || aiLocked(p)) return;
  const v = f.value,
    k = f.dataset.e;
  if (f.dataset.ps === "t") {
    const s = p.subs?.[+f.dataset.k];
    if (s && v.trim()) s.t = v.trim().slice(0, 200);
  } else if (k === "title") {
    if (v.trim()) p.title = v.trim().slice(0, 200);
  } else if (k === "note" || k === "lNote") p.note = v.trim();
  else if (k === "loc") p.location = v.trim();
  else if (k === "since") p.since = v.trim();
});
$("aiOut").addEventListener("keydown", (e) => {
  const f = e.target.closest("[data-rf]");
  if (f && e.key === "Enter") {
    e.preventDefault();
    refine(+f.dataset.rf);
  }
});
$("aiOut").addEventListener("click", async (e) => {
  const pa = e.target.closest("[data-padd]");
  if (pa) {
    const p = pending[+pa.dataset.padd];
    if (p && !aiLocked(p)) {
      p.subs = p.subs || [];
      p.subs.push({ t: "Part " + (p.subs.length + 1), d: false, min: 60, start: "" });
      p.block = null;
      delete p.blockGuess;
      p.effort = p.subs.reduce((m, x) => m + (x.min || 60), 0);
      renderPending();
      setTimeout(() => {
        const ins = document.querySelectorAll(`#aiOut [data-i="${pa.dataset.padd}"][data-ps="t"]`);
        const l = ins[ins.length - 1];
        l && (l.focus(), l.select());
      }, 30);
    }
    return;
  }
  const pr = e.target.closest("[data-prm]");
  if (pr) {
    const [i, k] = pr.dataset.prm.split(":").map(Number),
      p = pending[i];
    if (p && !aiLocked(p)) {
      p.subs.splice(k, 1);
      p.effort = p.subs.reduce((m, x) => m + (x.min || 60), 0) || p.effort;
      renderPending();
    }
    return;
  }
  const pg = e.target.closest("[data-psug]");
  if (pg) {
    suggestParts(+pg.dataset.psug, true);
    return;
  }
  const rg = e.target.closest("[data-rfgo]");
  if (rg) {
    refine(+rg.dataset.rfgo);
    return;
  }
  const rm = e.target.closest("[data-rm]");
  if (rm) {
    pending.splice(+rm.dataset.rm, 1);
    renderPending();
    return;
  }
  if (e.target.id === "aiClear") {
    pending = [];
    renderPending();
    if ($("aidlg").open) $("aidlg").close();
    return;
  }
  if (e.target.id !== "aiSave") return;
  const guess = pending.filter((p) => !aiLocked(p) && p.blockGuess);
  if (guess.length && !e.target.dataset.sureg) {
    e.target.dataset.sureg = "1";
    e.target.textContent = "Add with this time";
    const m = document.createElement("span");
    m.className = "aimsg";
    m.textContent = "Please check the block time first (" + guess.map((p) => p.title).join(", ") + ").";
    e.target.parentNode.appendChild(m);
    return;
  }
  const miss = pending.filter((p) => !aiLocked(p) && p.kind === "todo" && (!p.due || !p.effort));
  if (miss.length && !e.target.dataset.sure) {
    e.target.dataset.sure = "1";
    e.target.textContent = "Add anyway";
    const m = document.createElement("span");
    m.className = "aimsg";
    m.textContent = miss.length + (miss.length > 1 ? " tasks are" : " task is") + " missing a deadline or duration.";
    e.target.parentNode.appendChild(m);
    return;
  }
  e.target.disabled = true;
  let evAdded = false;
  for (const p of pending) {
    if (aiLocked(p)) continue;
    if (p.kind === "log" || p.kind === "timer") {
      await aiSaveTime(p);
      renderPending();
      continue;
    }
    if (p.tfErr && (p.kind === "todo" ? p.block : !p.allDay)) {
      p.state = "err";
      p.err = p.tfErr + ".";
      renderPending();
      continue;
    }
    p.state = "busy";
    renderPending();
    try {
      if (p.kind === "todo") {
        if (p.block || (p.subs || []).some((s) => s.start)) evAdded = true;
        await aiSaveTodo(p);
      } else {
        const inp = { summary: p.title, calendarId: calFor(await getCalIds(), p.cat) };
        if (p.allDay) {
          inp.allDay = true;
          inp.startTime = p.date + "T00:00:00";
          inp.endTime = ymd(addDays(parse(p.lastDate), 1)) + "T00:00:00";
        } else {
          inp.startTime = p.start + ":00";
          inp.endTime = p.end + ":00";
        }
        if (p.location) inp.location = p.location;
        if (p.note) inp.description = p.note;
        await mcp.callTool(GC, "create_event", inp);
        evAdded = true;
      }
      p.state = "ok";
    } catch (err) {
      p.state = "err";
      p.err = aiError(p, err);
    }
    renderPending();
  }
  if (evAdded && mcp) {
    try {
      await mcp.invalidate(GC, "list_events");
    } catch (e) {}
  }
});

function aiError(p, err) {
  const why = err && err.code ? errText(err) : (err && err.message) || "Error while adding.";
  if (p.kind !== "todo") return err && err.code ? why + " Not added." : why;
  return p.savedId ? "Task saved. " + why : why + " Not added.";
}
/* the task document of a card */
function aiDoc(p) {
  const effort =
    p.effort ||
    (p.subs || []).reduce((m, s) => m + (s.min || 0), 0) ||
    (p.block ? Math.round((parseDT(p.block.end) - parseDT(p.block.start)) / 6e4) : 0);
  return {
    title: p.title,
    cat: p.cat,
    due: p.due,
    time: p.time,
    effort,
    repeat: p.repeat,
    subs: (p.subs || []).map((s) => ({ t: s.t, d: false })),
    flexible: false,
    note: p.note,
    done: false,
    created: Date.now(),
  };
}
/* task, then its parts or its block. The card remembers what worked (savedId, booked, blockPlan),
   so trying again does only what is missing. Throws with a message. */
async function aiSaveTodo(p) {
  if (!col) throw { message: "No connection to task storage." };
  const doc = aiDoc(p);
  p.okMsg = "";
  if (!p.savedId) {
    const ref = col.doc();
    await ref.set(doc);
    p.savedId = ref.id;
  } else {
    const { subs, done, created, effort, ...edits } = doc; // what was changed on the card since
    await col
      .doc(p.savedId)
      .update(Object.values(p.booked || {}).some((m) => m.id) ? edits : { ...edits, effort, subs });
  }
  await aiParts(p, doc);
  if (p.block)
    try {
      await aiBlock(p);
    } catch (e) {
      throw { message: "The calendar block failed: " + (e && e.code ? errText(e) : (e && e.message) || "error") };
    }
}
async function aiParts(p, doc) {
  const timed = (p.subs || [])
    .map((s, k) =>
      s.start
        ? {
            key: "sub:" + p.savedId + ":" + k,
            a: parseDT(s.start),
            b: new Date(+parseDT(s.start) + (s.min || 60) * 6e4),
          }
        : null,
    )
    .filter(Boolean);
  if (!timed.length) return;
  p.booked = p.booked || {};
  const missing = () => timed.filter((x) => !p.booked[x.key]?.done).length;
  if (!missing() && p.booked.linked) return;
  await bookParts(p.savedId, timed, { ...doc, id: p.savedId }, p.booked);
  const n = missing();
  if (n)
    throw { message: n + " of " + timed.length + (timed.length === 1 ? " part" : " parts") + " could not be booked." };
  if (!p.booked.linked) throw { message: "The parts were booked, but the task could not be updated." };
}
/* the block of an "Add with AI" task. p.blockPlan remembers the event once it exists, so that
   trying again only moves or links it and never creates a second one. */
async function aiBlock(p) {
  const { start, end } = p.block,
    sig = [p.cat, p.title, start, end].join("|"),
    warn = [];
  if (!p.blockPlan) {
    const cal = calFor(await getCalIds(), p.cat);
    const r = await mcp.callTool(GC, "create_event", {
        summary: p.title,
        calendarId: cal,
        startTime: start + ":00",
        endTime: end + ":00",
        description: APPMARK,
      }),
      nid = evIdOf(r);
    if (!nid) {
      p.okMsg = "Task added without its block: the event is in Google Calendar but could not be linked.";
      return;
    }
    p.blockPlan = { eventId: nid, calId: cal, start, end };
  } else if (p.blockSig !== sig)
    p.blockPlan = await placeBlock(
      { title: p.title, cat: p.cat, plan: p.blockPlan, id: p.savedId },
      parseDT(start),
      parseDT(end),
      p.title,
      warn,
    );
  p.blockSig = sig;
  if (!(await patch(p.savedId, { plan: p.blockPlan })))
    throw new Error("it is in Google Calendar, but could not be linked to the task.");
  if (warn.length) p.okMsg = "Added" + warnTxt(warn);
}
async function aiSaveTime(p) {
  if (!col) {
    p.state = "err";
    p.err = "No connection to storage.";
    return;
  }
  if (p.state === "err") {
    p.state = "";
    p.err = "";
  }
  if (p.kind === "timer") {
    const t = tlTimer;
    try {
      if (p.action === "start") {
        let since = null;
        if (p.since) {
          const a = tlParseHM(p.since);
          if (!a) {
            p.err = "Since: enter a time like 09:10.";
            return;
          }
          const d = new Date();
          d.setHours(a[0], a[1], 0, 0);
          since = +d;
          if (since > Date.now() + 6e4) {
            p.err = "Since is in the future.";
            return;
          }
        }
        const r = p.ref || "",
          ev = r.startsWith("e:");
        let bk = "";
        if (!ev && r) {
          try {
            bk = (tlPlanItems(today()).find((x) => x.kind === "task" && x.taskId === r && !x.done) || {}).key || "";
          } catch (e) {}
        }
        if (!(await tlStart(ev ? "" : r, ev ? r : bk, false, since || undefined)))
          throw new Error("the timer could not be started.");
        p.okMsg = "Timer started" + (since ? " at " + hm(new Date(since)) : "");
      } else {
        if (!t) {
          p.state = "err";
          p.err = "No timer is running.";
          return;
        }
        if (p.action === "pause") {
          if (t.pausedAt) {
            p.state = "err";
            p.err = "The timer is already paused.";
            return;
          }
          if (!(await tlPause())) throw new Error("the timer could not be paused.");
          p.okMsg = "Timer paused";
        } else if (p.action === "resume") {
          if (!t.pausedAt) {
            p.state = "err";
            p.err = "The timer is not paused.";
            return;
          }
          if (!(await tlResume())) throw new Error("the timer could not be resumed.");
          p.okMsg = "Timer resumed";
        } else {
          const mode = p.action === "finish" ? "end" : "later",
            r = await tlStop(true, mode);
          if (r === false) throw new Error("the timer could not be stopped.");
          p.okMsg =
            (tlLastOp?.msg && [tlLastOp.msg, ...tlLastOp.said].join(" · ")) ||
            (r ? "Stopped · logged " + tlFmt(tlMinutes(r.data)) : "Stopped · nothing logged");
        }
      }
      p.state = "ok";
    } catch (x) {
      p.state = "err";
      p.err = "Didn't work: " + (x.message || x);
    }
    return;
  }
  const odd = aiLogMismatch(p) || /^Please type/.test(p.tfErr || "");
  const cand = odd ? null : aiLogCand(p),
    err = odd ? p.tfErr + "." : cand ? tlValidate(cand, Date.now()) : "Enter two of start, duration and end.";
  if (err) {
    p.err = err;
    return;
  }
  const clash = tlConflicts([...tlMap.values()], cand, null);
  if (clash.length && !p.warned) {
    p.warned = true;
    p.warn = true;
    p.err =
      "Overlaps " +
      clash.length +
      " logged entr" +
      (clash.length === 1 ? "y" : "ies") +
      " (" +
      clash.map((c) => hm(new Date(c.startMs)) + "–" + hm(new Date(c.endMs))).join(", ") +
      "). Press Add again to keep both.";
    return;
  }
  const r = p.ref || "",
    ev = r.startsWith("e:") ? tlEvFind(r) : null,
    it = ev ? {} : items.get(r) || {},
    par = it.parent ? items.get(it.parent) : null;
  const title = ev
    ? ev.title || "Event"
    : it.title
      ? par
        ? par.title + " › " + it.title
        : it.title
      : p.title || "General work";
  const data = {
    startMs: cand.startMs,
    endMs: cand.endMs,
    taskId: ev || !it.id ? "" : r,
    title,
    course: par ? it.title || "" : "",
    activity: p.activity || tlActFor(ev ? ev.title : (par?.title || "") + " " + (it.title || p.title || "")),
    note: p.note || "",
    source: "ai",
    created: Date.now(),
    edited: Date.now(),
    eventKey: ev ? r : "",
    cat: ev ? ev.cat || "" : "",
  };
  p.state = "busy";
  renderPending();
  try {
    const nid = col.doc().id;
    await col.doc("_tl_" + nid).set(data);
    p.savedId = nid;
    p.state = "ok";
    p.okMsg = "Logged " + tlWhen(data);
  } catch (x) {
    p.state = "err";
    p.err = "Not saved: " + (x.message || x);
  }
}
