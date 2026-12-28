// Joins src/ into the single index.html. No packages needed.
//   node build.js           writes index.html
//   node build.js --check   exits 1 when index.html differs from what src/ gives
//   node build.js --private <file.js> --out <file.html>
//                           builds with <file.js> in place of src/js/private.js, into <file.html>
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const SRC = path.join(__dirname, "src");
const INDEX = path.join(__dirname, "index.html");

/* The parts are joined in exactly this order. The CSS cascade and the JavaScript both depend on it. */
const PARTS = {
  styles: {
    folder: "styles",
    files: [
      "base.css",
      "base-refinements.css",
      "calendar.css",
      "tasks.css",
      "calendar-grid.css",
      "tasks-rows.css",
      "mobile.css",
      "menus-desktop.css",
      "dialogs.css",
      "time.css",
      "life.css",
      "life-week.css",
      "life-wizard.css",
      "life-meals.css",
      "life-meal-guide.css",
      "life-meal-week.css",
      "life-meal-plan.css",
      "life-insights.css",
      "ws.css",
      "ws-food.css",
      "ws-ask.css",
      "ws-home.css",
      "cards.css",
      "brand.css",
      "head.css",
      "controls.css",
      "tour.css",
      "print.css",
      "density.css",
      "phone.css",
    ],
  },
  app: {
    folder: "js",
    files: [
      "preview.js",
      "private.js",
      "brand.js",
      "app-state.js",
      "core-time.js",
      "life-core.js",
      "life-week-core.js",
      "life-week-rules.js",
      "life-meal-core.js",
      "life-meal-foods.js",
      "life-meal-plan.js",
      "helpers.js",
      "form-checks.js",
      "tasks-search.js",
      "tasks-filter.js",
      "tasks-list.js",
      "tasks-row.js",
      "render.js",
      "tasks-desk.js",
      "tasks-templates.js",
      "tasks-desk-detail.js",
      "store.js",
      "life-store.js",
      "google-blocks.js",
      "tasks-actions.js",
      "time-fields.js",
      "tasks-form-block.js",
      "timer-log.js",
      "timer.js",
      "planner-day.js",
      "timer-finish.js",
      "timer-forgot.js",
      "timer-controls.js",
      "archive.js",
      "archive-disk.js",
      "archive-save.js",
      "time-day.js",
      "time-archive.js",
      "time-tab.js",
      "time-actions.js",
      "tasks-form.js",
      "tasks-estimate.js",
      "tasks-delete.js",
      "ws-address.js",
      "list-gestures.js",
      "google.js",
      "calendar-views.js",
      "calendar.js",
      "calendar-grid.js",
      "calendar-overview.js",
      "calendar-drag.js",
      "command-palette.js",
      "calendar-add.js",
      "calendar-event.js",
      "plan-bar.js",
      "planner-slots.js",
      "planner-parts.js",
      "planner.js",
      "ai.js",
      "ai-cards.js",
      "calendar-clashes.js",
      "ai-dialog.js",
      "ai-actions.js",
      "ai-save.js",
      "settings.js",
      "life-tab.js",
      "demo.js",
      "preview-data.js",
      "preview-food.js",
      "life-chart.js",
      "dishes.js",
      "life-dash.js",
      "life-goal.js",
      "life-goal-form.js",
      "life-week.js",
      "life-week-plan.js",
      "life-week-ask.js",
      "life-week-trip.js",
      "life-week-prefs.js",
      "life-week-auto.js",
      "life-week-self.js",
      "life-week-replan.js",
      "life-week-say.js",
      "life-week-grid.js",
      "life-week-drag.js",
      "life-week-days.js",
      "life-week-apply.js",
      "life-wizard.js",
      "life-wizard-questions.js",
      "life-wizard-screens.js",
      "life-wizard-plan.js",
      "life-sim.js",
      "life-meals.js",
      "life-meals-slots.js",
      "life-meals-shop.js",
      "life-meals-recipes.js",
      "life-meal-draft.js",
      "life-meal-scope.js",
      "life-meal-guide.js",
      "life-meal-ask.js",
      "life-meal-prep.js",
      "life-meal-week.js",
      "life-meal-apply.js",
      "life-meal-review.js",
      "life-insights.js",
      "life-notify.js",
      "life-review.js",
      "life-review-year.js",
      "life-review-data.js",
      "life-modes.js",
      "ws-core.js",
      "ws-places.js",
      "ws-sub.js",
      "ws-shell.js",
      "ws-phone.js",
      "ws-water.js",
      "ws-today.js",
      "ws-today-week.js",
      "ws-today-side.js",
      "ws-food-core.js",
      "ws-food.js",
      "ws-train.js",
      "ws-ledger.js",
      "ws-utility.js",
      "ws-food-sync.js",
      "ws-table-photo.js",
      "ws-table.js",
      "ws-table-plan.js",
      "ws-net.js",
      "ws-feel.js",
      "ws-backup.js",
      "ws-ask-core.js",
      "ws-ask.js",
      "ws-ask-tools.js",
      "ws-ask-apply.js",
      "main.js",
      "releases.js",
      "tour.js",
    ],
  },
  after: { folder: "js", files: ["date-fields.js"] },
};

const read = (...parts) => fs.readFileSync(path.join(SRC, ...parts), "utf8");

/* a file in src/ that is not listed above would silently be left out */
function checkAllListed() {
  for (const folder of ["styles", "js"]) {
    const listed = Object.values(PARTS).flatMap((p) => (p.folder === folder ? p.files : []));
    const extra = fs.readdirSync(path.join(SRC, folder)).filter((f) => !listed.includes(f));
    if (extra.length)
      throw new Error(
        `not listed in build.js: src/${folder}/${extra.join(", ")}. A new file belongs into PARTS; a file left over from an older version must be deleted.`,
      );
  }
}

/* the settings object of a private.js file */
const settingsIn = (code) => vm.runInNewContext(code + "\n;PRIVATE");

/* a private file must have every setting: the app does not expect one to be missing */
function readPrivate(file) {
  const code = fs.readFileSync(file, "utf8");
  const own = settingsIn(code);
  const missing = Object.keys(settingsIn(read("js", "private.js"))).filter((k) => own[k] === undefined);
  if (missing.length) throw new Error(file + " lacks: " + missing.join(", "));
  return code.endsWith("\n") ? code : code + "\n";
}

/* privateFile: used in place of src/js/private.js */
function build(privateFile) {
  checkAllListed();
  const own = privateFile ? readPrivate(privateFile) : "";
  const part = (folder, f) => (own && f === "private.js" ? own : read(folder, f));
  let html = read("index.template.html");
  /* Morrow Table, see table.js: one page as text, for the frame that ws-table.js makes */
  const table = "/* build:table */";
  if (html.split(table).length !== 2) throw new Error("src/index.template.html needs exactly one " + table);
  // This HTML is embedded as JSON, so Git cannot normalize its escaped CRLF later.
  const tableSource = read("table", "app.html").replace(/\r\n?/g, "\n");
  html = html.replace(table, () => JSON.stringify(tableSource).replace(/</g, "\\u003c"));
  /* the installed app takes its first picture from the head of the page, before any code of the page runs */
  const icon = own && settingsIn(own).icon;
  if (icon)
    html = html.replace(/^<link rel="(icon|apple-touch-icon)".*$/gm, (line, rel) =>
      line.includes("svg+xml") ? "" : `<link rel="${rel}" type="image/png" href="${icon}">`,
    );
  for (const [name, { folder, files }] of Object.entries(PARTS)) {
    const mark = "/* build:" + name + " */\n";
    if (html.split(mark).length !== 2) throw new Error("src/index.template.html needs exactly one " + mark.trim());
    const joined = files.map((f) => part(folder, f)).join("");
    html = html.replace(mark, () => joined);
  }
  return html;
}

/* true when both paths name the same file, also through links or another spelling */
function sameFile(a, b) {
  if (path.resolve(a) === path.resolve(b)) return true;
  if (!fs.existsSync(a) || !fs.existsSync(b)) return false;
  const [x, y] = [fs.statSync(a), fs.statSync(b)];
  return x.ino === y.ino && x.dev === y.dev;
}

/* the value after a flag: "" when the flag is absent */
function valueOf(args, flag) {
  const i = args.indexOf(flag);
  if (i < 0) return "";
  if (!args[i + 1] || args[i + 1].startsWith("--")) throw new Error(flag + " needs a file name");
  return args[i + 1];
}

function check() {
  if (fs.readFileSync(INDEX, "utf8") === build()) return console.log("index.html matches src/");
  console.error("index.html differs from src/. Edit the files in src/, then run: node build.js");
  process.exitCode = 1;
}

function main(args) {
  const privateFile = valueOf(args, "--private");
  const out = valueOf(args, "--out");
  if (args.includes("--check")) {
    if (args.length > 1) throw new Error("--check takes no other option");
    return check();
  }
  const known = args.every(
    (a, i) => ["--private", "--out"].includes(a) || ["--private", "--out"].includes(args[i - 1]),
  );
  if (!known) throw new Error("unknown option: " + args.join(" "));
  if (privateFile && (!out || sameFile(out, INDEX)))
    throw new Error("--private needs --out with another file than the repository's index.html");
  fs.writeFileSync(out || INDEX, build(privateFile));
  console.log("wrote " + (out || "index.html"));
}

try {
  main(process.argv.slice(2));
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
