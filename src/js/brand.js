/* ---- Morrow: the names and pictures of all products, the one place that knows them ----
   Technical names stay as they are, because stored data, links and other apps depend on them: the collection `todos`,
   the keys "todo-…", the note "Scheduled from ToDo" in events, the tab "nutrition" and app:"KogsNutrition" in backups.

   PICTURES come from PRIVATE.logos: { "morrow-plan-lockup": { src: "data:image/…" or an address, w, h }, … }
     names    morrow-<file>-<lockup | mark>, on dark ground morrow-<file>-reverse-<lockup | mark>; file: see below
     w, h     size of the file in pixels, so that nothing moves while it loads
   Without its file a picture is a neutral placeholder: the name as plain text in the space the picture will take.
   The placeholder is never styled to look like the logo.
     brandLogo(id, {mark}) → HTML; the name is said once, so give a link around it no second name */
const PRODUCTS = {
  morrow: { name: "Morrow", file: "master" },
  plan: { name: "Morrow Plan", file: "plan" },
  table: { name: "Morrow Table", file: "table" },
  train: { name: "Morrow Train", file: "train" },
  ledger: { name: "Morrow Ledger", file: "ledger" },
  guide: { name: "Morrow Guide", file: "guide" },
  utility: { name: "Morrow Utility", file: "utility" },
};
function brandFile(name, cls, alt) {
  const x = PRIVATE.logos?.[name];
  if (!x?.src) return "";
  return `<img class="${cls}" src="${esc(x.src)}" width="${+x.w || 1}" height="${+x.h || 1}" alt="${esc(alt)}" decoding="async">`;
}
function brandLogo(id, { mark = false } = {}) {
  const { name, file } = PRODUCTS[id] || PRODUCTS.morrow,
    kind = mark ? "mark" : "lockup",
    light = brandFile(`morrow-${file}-${kind}`, "bLight", name),
    dark = brandFile(`morrow-${file}-reverse-${kind}`, "bDark", name);
  if (light) return `<span class="brand ${kind}${dark ? " both" : ""}">${light}${dark}</span>`;
  return `<span class="brand ${kind} ph"${mark ? ` role="img" aria-label="${esc(name)}"` : ""}>${mark ? "" : esc(name)}</span>`;
}
