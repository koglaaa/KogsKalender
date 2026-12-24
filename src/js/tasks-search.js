/* ---- Searching text: how words are compared, ranked and marked (no DOM) ----
   Used by the task table and by the command palette.
     sxRank(query, text) → 0 no hit, 4 the whole text, 3 starts with the query, 2 contains it, 1 has all its words
     sxMarkHtml(query, text) → the text as HTML, what matched in <b class="sx">
   Words may stand in any order: "4 Projekt" finds "Projekt 4". Capitals do not count; "Muller" and "Mueller" find "Müller",
   "Strasse" finds "Straße". */
/*SX-CORE-START*/
const SX_LONG = { ä: "ae", ö: "oe", ü: "ue", ß: "ss" };
/* the text in lower case without marks; at: the place in the original for every letter. long: ä → ae, else ä → a */
function sxFold(text, long) {
  let out = "";
  const at = [];
  let i = 0;
  for (const ch of String(text || "").normalize("NFC")) {
    const low = ch.toLowerCase(),
      plain = (long || low === "ß") && SX_LONG[low] ? SX_LONG[low] : low.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    for (const c of plain) {
      out += c;
      at.push(i);
    }
    i += ch.length;
  }
  at.push(i);
  return { out, at };
}
const sxWords = (query) => sxFold(query, false).out.trim().split(/\s+/).filter(Boolean);
/* both ways to write an umlaut are tried */
const sxPairs = (query, text) =>
  [false, true].map((long) => [sxFold(query, long).out.trim().replace(/\s+/g, " "), sxFold(text, long)]);
function sxRank(query, text) {
  let best = 0;
  for (const [q, { out }] of sxPairs(query, text)) {
    if (!q) return 1;
    const rank =
      out.trim() === q ? 4 : out.startsWith(q) ? 3 : out.includes(q) ? 2 : q.split(" ").every((w) => out.includes(w)) ? 1 : 0;
    best = Math.max(best, rank);
  }
  return best;
}
/* [[from, to]] in the original text, in order and joined */
function sxRanges(query, text) {
  const hits = [];
  for (const [q, { out, at }] of sxPairs(query, text)) {
    if (!q) continue;
    const parts = out.includes(q) ? [q] : q.split(" ");
    for (const p of parts)
      for (let i = out.indexOf(p); i >= 0; i = out.indexOf(p, i + p.length)) {
        /* up to the start of the next letter of the original */
        let end = i + p.length;
        while (end < at.length - 1 && at[end] === at[end - 1]) end++;
        hits.push([at[i], at[end]]);
      }
  }
  hits.sort((a, b) => a[0] - b[0]);
  const joined = [];
  for (const [a, b] of hits) {
    const last = joined.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else joined.push([a, b]);
  }
  return joined;
}
/*SX-CORE-END*/
function sxMarkHtml(query, text) {
  const s = String(text || "").normalize("NFC");
  let out = "",
    from = 0;
  for (const [a, b] of sxRanges(query, s)) {
    out += esc(s.slice(from, a)) + `<b class="sx">${esc(s.slice(a, b))}</b>`;
    from = b;
  }
  return out + esc(s.slice(from));
}

/* ---------- tasks ---------- */
const tqParts = (it) => (it.subs || []).map((s) => s.t).filter(Boolean);
/* how well a task fits the search: its title counts most, then its parts and its note */
function tqRank(it, query) {
  if (!query.trim()) return 1;
  const title = sxRank(query, it.title);
  if (title) return title + 1;
  return sxRank(query, [it.title, ...tqParts(it), it.note].filter(Boolean).join(" ")) ? 1 : 0;
}
/* a piece of the part or the note that was found, when the title alone does not explain it */
function tqSnippet(it, query) {
  if (!query.trim() || sxRank(query, it.title)) return "";
  const words = sxWords(query),
    source = [...tqParts(it), it.note || ""].find((t) => words.some((w) => sxRank(w, t) > 0 && !sxRank(w, it.title)));
  if (!source) return "";
  const first = sxRanges(query, source)[0]?.[0] ?? 0,
    from = first > 30 ? source.lastIndexOf(" ", first - 16) + 1 : 0,
    cut = source.slice(from, from + 90).replace(/\s+/g, " ");
  return (from ? "… " : "") + sxMarkHtml(query, cut) + (from + 90 < source.length ? " …" : "");
}
