// Takes Morrow Table over from its own repository, KogsScanner, so that Morrow can show it in a frame.
//   node table.js <folder of KogsScanner>    writes src/table/app.html (one page), src/js/dishes.js and table/*.txt (readers, loaded when needed)
// Then run: node build.js. Nothing in src/table or table/ is edited by hand: change KogsScanner/nutrition instead.
const fs = require("fs");
const path = require("path");

const from = process.argv[2];
if (!from) {
  console.error("usage: node table.js <folder of KogsScanner>");
  process.exit(1);
}
const app = path.join(from, "nutrition"),
  read = (f) => fs.readFileSync(path.join(app, f), "utf8"),
  write = (f, text) => {
    fs.mkdirSync(path.dirname(path.join(__dirname, f)), { recursive: true });
    fs.writeFileSync(path.join(__dirname, f), text);
  };

/* the wide layout begins earlier: beside the sidebar of Morrow the frame is about 220 px narrower than the window */
const narrower = (text) =>
  text.replaceAll("min-width:1000px", "min-width:760px").replaceAll("max-width:999.9px", "max-width:759.9px");

/* dark and light follow the setting of Morrow (data-theme), not the one of the system */
function themed(css) {
  const mark = "@media(prefers-color-scheme:dark){";
  let out = css;
  for (let i = out.indexOf(mark); i >= 0; i = out.indexOf(mark)) {
    let depth = 1,
      end = i + mark.length;
    for (; depth; end++) depth += { "{": 1, "}": -1 }[out[end]] || 0;
    const inner = out.slice(i + mark.length, end - 1).trim(),
      root = /^:root\{([^{}]*)\}$/.exec(inner);
    out = out.slice(0, i) + `:root[data-theme=dark]{${root ? root[1] : inner}}` + out.slice(end);
  }
  return out + ":root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}\n";
}

const page = read("index.html"),
  scripts = [...page.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]),
  styles = [...page.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]),
  body = page.slice(page.indexOf("<body>") + 6, page.indexOf('<script src="'));
if (scripts.length < 20 || scripts.at(-1) !== "boot.js")
  throw new Error("index.html of Morrow Table looks different, please check table.js");
const code = ["host.js", ...scripts]
  .map((f) => {
    const text = narrower(read(f));
    if (/<\/script/i.test(text)) throw new Error(f + " contains </script");
    return `<script>/* ${f} */\n${text}\n</script>`;
  })
  .join("\n");
write(
  "src/table/app.html",
  `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Morrow Table</title><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
${themed(narrower(styles.map(read).join("\n")))}</style>
<!--morrow-->
</head><body>${body.trim()}
${code}
</body></html>
`,
);
/* Meal planning shows the same illustrations as Morrow Table */
write(
  "src/js/dishes.js",
  "/* Taken over from KogsScanner/nutrition/dishes.js by table.js. Not edited here. */\n" + read("dishes.js"),
);
for (const [to, file] of [
  ["barcode-1", "zxing-wasm-data.js"],
  ["barcode-2", "zxing-reader.js"],
  ["pdf-1", "pdfjs/pdf.worker.min.mjs"],
  ["pdf-2", "pdfjs/pdf.min.mjs"],
])
  write(`table/${to}.txt`, fs.readFileSync(path.join(from, file), "utf8"));
/* the recipes of the example, for "Sample recipes"; their photos are private and lie beside this file only in the private app */
const example = read("example.js");
write("table/sample-recipes.txt", JSON.stringify(Object.values(JSON.parse(example.slice(example.indexOf("=") + 1).trim().replace(/;$/, "")).recipes)));
console.log(
  `Morrow Table taken over: ${scripts.length + 1} scripts, ${Math.round(fs.statSync(path.join(__dirname, "src/table/app.html")).size / 1024)} KB`,
);
