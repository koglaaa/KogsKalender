/* ---- Searching text: how words are compared, ranked and marked (no DOM) ----
   Used by the task table, the finished tasks, the recipes, the time archive and the command palette.
     sxRank(query, text) → 0 no hit, 5 the whole text, 4 starts with the query, 3 a word starts with it, 2 contains it,
                           1 has all its words
     sxMarkHtml(query, text) → the text as HTML, what matched in <b class="sx">
     sxCorrect(query, texts) → the query with its unknown words replaced by the closest word of the texts, or "".
                               Only for a query that finds nothing: "calender" → "calendar"
   Words may stand in any order: "4 Projekt" finds "Projekt 4". Capitals do not count; "Muller" and "Mueller" find "Müller",
   "Strasse" finds "Straße". */
/*SX-CORE-START*/
const SX_LONG = { ä: "ae", ö: "oe", ü: "ue", ß: "ss" };
/* the text in lower case without marks; at: the place in the original for every letter, null = the same place.
   long: ä → ae, else ä → a */
function sxFold(text, long) {
  const s = String(text || "");
  if (/^[\x00-\x7f]*$/.test(s)) return { out: s.toLowerCase(), at: null };
  let out = "";
  const at = [];
  let i = 0;
  for (const ch of s.normalize("NFC")) {
    const low = ch.toLowerCase(),
      plain =
        ch < "\x80" ? low : (long || low === "ß") && SX_LONG[low] ? SX_LONG[low] : low.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    out += plain;
    /* an emoji takes two places in both */
    for (let n = 0; n < plain.length; n++) at.push(i);
    i += ch.length;
  }
  at.push(i);
  return { out, at };
}
/* the same texts are compared at every key: both ways to write an umlaut are kept for each */
const sxKept = new Map();
function sxFolds(text) {
  let both = sxKept.get(text);
  if (both) return both;
  const short = sxFold(text, false),
    long = short.at ? sxFold(text, true) : short;
  both = long.out === short.out ? [short] : [short, long];
  if (sxKept.size > 20000) sxKept.clear();
  sxKept.set(text, both);
  return both;
}
const sxWords = (query) => sxFold(query, false).out.trim().split(/\s+/).filter(Boolean);
/* the query and the text, written alike */
function sxPairs(query, text) {
  const qs = sxFolds(query),
    ts = sxFolds(text);
  return (qs.length > ts.length ? qs : ts).map((_, i) => [(qs[i] || qs[0]).out.trim().replace(/\s+/g, " "), ts[i] || ts[0]]);
}
/* where q stands from place i on. Never from the second letter of an ä written as ae: "es" is not in "Grüße" */
function sxFind({ out, at }, q, i = 0) {
  let n = out.indexOf(q, i);
  while (n > 0 && at && at[n] === at[n - 1]) n = out.indexOf(q, n + 1);
  return n;
}
const sxStarts = (out, n) => n === 0 || !/[\p{L}\p{N}]/u.test(out[n - 1]);
function sxPhraseRank(q, fold) {
  let n = sxFind(fold, q);
  if (n < 0) return 0;
  if (n === 0) return fold.out.trim() === q ? 5 : 4;
  for (; n >= 0; n = sxFind(fold, q, n + 1)) if (sxStarts(fold.out, n)) return 3;
  return 2;
}
function sxRank(query, text) {
  const pairs = sxPairs(query, text);
  if (!pairs[0][0]) return 1;
  const best = Math.max(...pairs.map(([q, fold]) => sxPhraseRank(q, fold)));
  if (best) return best;
  /* every word in one of the two ways */
  const words = pairs.map(([q]) => q.split(" "));
  return words[0].length > 1 && words[0].every((_, i) => pairs.some(([, fold], k) => sxFind(fold, words[k][i]) >= 0)) ? 1 : 0;
}
/* every place of q; for one of several words only where a word starts with it, if there is such a place */
function sxPlaces(fold, q, starts) {
  const all = [];
  for (let n = sxFind(fold, q); n >= 0; n = sxFind(fold, q, n + q.length)) all.push(n);
  const first = starts ? all.filter((n) => sxStarts(fold.out, n)) : [];
  return first.length ? first : all;
}
/* [[from, to]] in the original text, in order and joined */
function sxRanges(query, text) {
  const pairs = sxPairs(query, text).filter(([q]) => q),
    phrase = pairs.filter(([q, fold]) => sxFind(fold, q) >= 0),
    hits = [];
  for (const [q, fold] of phrase.length ? phrase : pairs) {
    const { at } = fold;
    for (const p of phrase.length ? [q] : q.split(" "))
      for (const n of sxPlaces(fold, p, !phrase.length)) {
        /* up to the start of the next letter of the original */
        let end = n + p.length;
        if (at) while (end < at.length - 1 && at[end] === at[end - 1]) end++;
        hits.push(at ? [at[n], at[end]] : [n, end]);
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
/* how many letters differ between a and the start of b, two swapped ones count once → [number, length of that start] */
function sxDistance(a, b) {
  let before = [],
    row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    before = row;
    row = next;
  }
  const best = Math.min(...row);
  return row[b.length] === best ? [best, b.length] : [best, row.lastIndexOf(best)];
}
/* the closest known word with the same first letter: one wrong letter, from 8 letters on two */
function sxClosest(word, known) {
  const most = word.length < 8 ? 1 : 2;
  let best = null;
  for (const [plain, own, at] of known) {
    if (plain[0] !== word[0] || plain.length < word.length - most) continue;
    const [n, to] = sxDistance(word, plain);
    if (n > most || (best && (n > best.n || (n === best.n && plain.length >= best.plain.length)))) continue;
    best = { n, to, plain, own, at };
  }
  if (!best) return "";
  return best.own.slice(0, best.at ? best.at[best.to] : best.to);
}
function sxCorrect(query, texts) {
  const words = String(query).normalize("NFC").trim().split(/\s+/);
  if (!words.some((w) => w.length > 3)) return "";
  const known = new Map();
  for (const t of texts) for (const w of String(t || "").normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) || []) known.set(w, w);
  /* each in both ways to write an umlaut */
  const list = [...known.keys()].flatMap((w) => sxFolds(w).map(({ out, at }) => [out, w, at]));
  let changed = false;
  const fixed = words.map((w) => {
    if (w.length < 4 || /\d/.test(w) || list.some(([, own]) => sxRank(w, own))) return w;
    const near = sxClosest(sxFold(w, false).out, list);
    changed = changed || !!near;
    return near || w;
  });
  return changed ? fixed.join(" ") : "";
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
const tqAll = (it) => [it.title, ...tqParts(it), it.note].filter(Boolean).join(" ");
/* how well a task fits the search: its title counts most, then its parts and its note */
function tqRank(it, query) {
  if (!query.trim()) return 1;
  const title = sxRank(query, it.title);
  if (title) return title + 1;
  return sxRank(query, tqAll(it)) ? 1 : 0;
}
/* what the table searches for: the text of the field, or the closest known words when it finds nothing at all */
let tqAs = "";
/* the tasks of the list that fit the search field */
function tqSearch(list) {
  tqAs = st.q;
  const hits = list.filter((it) => tqRank(it, st.q));
  if (hits.length || !st.q.trim()) return hits;
  const near = sxCorrect(st.q, [...items.values()].map(tqAll)),
    more = near ? list.filter((it) => tqRank(it, near)) : [];
  if (more.length) tqAs = near;
  return more;
}
/* the search was read as another word: said above the results */
const tqNearText = () => (tqAs === st.q ? "" : `Nothing matches “${st.q.trim()}”. Shown: “${tqAs}”`);
/* a piece of the first text that explains the hit, when the title alone does not */
function sxSnippet(title, texts, query) {
  if (!query.trim() || sxRank(query, title)) return "";
  const words = sxWords(query),
    source = texts.find((t) => t && words.some((w) => sxRank(w, t) > 0 && !sxRank(w, title)));
  if (!source) return "";
  const first = sxRanges(query, source)[0]?.[0] ?? 0,
    from = first > 30 ? source.lastIndexOf(" ", first - 16) + 1 : 0,
    cut = source.slice(from, from + 90).replace(/\s+/g, " ");
  return (from ? "… " : "") + sxMarkHtml(query, cut) + (from + 90 < source.length ? " …" : "");
}
const tqSnippet = (it, query) => sxSnippet(it.title, [...tqParts(it), it.note || ""], query);
