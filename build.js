// Joins src/ into the single index.html. No packages needed.
//   node build.js           writes index.html
//   node build.js --check   exits 1 when index.html differs from what src/ gives
const fs = require("fs");
const path = require("path");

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
      "print.css",
    ],
  },
  app: {
    folder: "js",
    files: [
      "app-state.js",
      "core-time.js",
      "helpers.js",
      "tasks-filter.js",
      "tasks-list.js",
      "render.js",
      "tasks-desk.js",
      "tasks-templates.js",
      "tasks-desk-detail.js",
      "store.js",
      "google-blocks.js",
      "tasks-actions.js",
      "time-fields.js",
      "tasks-form-block.js",
      "timer-log.js",
      "timer.js",
      "planner-day.js",
      "timer-finish.js",
      "timer-controls.js",
      "archive.js",
      "archive-disk.js",
      "archive-save.js",
      "time-tab.js",
      "tasks-form.js",
      "tasks-delete.js",
      "list-gestures.js",
      "google.js",
      "calendar.js",
      "calendar-drag.js",
      "command-palette.js",
      "calendar-add.js",
      "calendar-event.js",
      "planner-slots.js",
      "planner-parts.js",
      "planner.js",
      "ai.js",
      "calendar-clashes.js",
      "ai-dialog.js",
      "settings.js",
      "main.js",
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
    if (extra.length) throw new Error("not listed in build.js: src/" + folder + "/" + extra.join(", "));
  }
}

function build() {
  checkAllListed();
  let html = read("index.template.html");
  for (const [name, { folder, files }] of Object.entries(PARTS)) {
    const mark = "/* build:" + name + " */\n";
    if (html.split(mark).length !== 2) throw new Error("src/index.template.html needs exactly one " + mark.trim());
    const joined = files.map((f) => read(folder, f)).join("");
    html = html.replace(mark, () => joined);
  }
  return html;
}

function main(args) {
  const html = build();
  if (args.includes("--check")) {
    if (fs.readFileSync(INDEX, "utf8") === html) return console.log("index.html matches src/");
    console.error("index.html differs from src/. Edit the files in src/, then run: node build.js");
    process.exitCode = 1;
    return;
  }
  fs.writeFileSync(INDEX, html);
  console.log("wrote index.html");
}

main(process.argv.slice(2));
