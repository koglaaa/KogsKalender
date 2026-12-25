// Development only: every shared component in all its states on one page, with the styles of the built app.
// Run: node tests/showcase.js <out.html> [built index.html]
const fs = require("fs"),
  path = require("path");
const [out, index = path.join(__dirname, "..", "index.html")] = process.argv.slice(2);
if (!out) throw new Error("usage: node tests/showcase.js <out.html> [index.html]");
const styles = [...fs.readFileSync(index, "utf8").matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n")
  /* on the page the product stands on <html>, here on every block */
  .replace(/:root\[data-product/g, "[data-product");
/* hover and focus cannot be held on a still page: their rules are repeated for a class */
const held = styles.replace(/:hover/g, ".isHover").replace(/:focus-visible/g, ".isFocus");

const BUTTONS = [
  ["Main action", "tb pri"],
  ["Second action", "tb"],
  ["Plan action", "aib"],
  ["Quiet action", "ghost"],
];
const STATES = [
  ["Default", "", ""],
  ["Hover", " isHover", ""],
  ["Focus", " isFocus", ""],
  ["Disabled", "", " disabled"],
];
const row = (name, cells) => `<tr><th>${name}</th>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`;
const buttons = `<table><thead>${row("", STATES.map(([s]) => s))}</thead><tbody>${BUTTONS.map(([label, cls]) =>
  row(cls, STATES.map(([, more, attr]) => `<button type="button" class="${cls}${more}"${attr}>${label}</button>`)),
).join("")}</tbody></table>`;
const field = (more = "", attr = "") => `<span class="wsAskQ" style="display:inline-flex"><input class="${more}" value="Long Aufgabenbezeichnung mit Zusatz" aria-label="Field"${attr}></span>`;
const chips = `<div class="dkgrp"><button type="button" class="chip" aria-pressed="true">Selected</button><button type="button" class="chip" aria-pressed="false">Default</button><button type="button" class="chip isHover" aria-pressed="false">Hover</button></div>`;
const panel = (title, body, sub = "") =>
  `<section class="pn lfP"><div class="pnh"><span class="lfPt">${title}</span>${sub ? `<small>${sub}</small>` : ""}</div><div class="pnb">${body}</div></section>`;
const board = `<div class="lfBd">${[
  ["Donaudampfschifffahrt", ["cDone", "cPlan", "cAsk", "cOpen", "cMiss", "cOff", "cDone num"]],
]
  .map(([name, cells]) => `<div class="lfBr"><button type="button" class="nm">${name}</button>${cells.map((c) => `<span class="c"><span class="${c}">${c === "cAsk" ? "?" : c.includes("num") ? "2.5" : ""}</span></span>`).join("")}<b>1/3</b></div>`)
  .join("")}</div><p class="lfQuiet">done, planned, to confirm, open, missed, off, hours</p>`;

const products = ["", "plan", "goals", "table", "train", "ledger", "utility", "guide"];
const page = (dark) => products
  .map((p) => `<div class="show" data-product="${p}"><h2>${p || "workspace"}, ${dark ? "dark" : "light"}</h2>${buttons}<p>${field()} ${field("isFocus")} ${field("", " disabled")}</p>${chips}</div>`)
  .join("");
const states = `<div class="grid">${panel("Loading", '<p class="lfQuiet">Loading …</p>')}${panel(
  "Empty",
  '<p class="lfQuiet">No goals for 2027 yet. A few questions turn what you want into weekly steps.</p><button type="button" class="tb pri">Start the questions</button>',
)}${panel("Error", '<p class="lfQuiet red">Google Calendar could not be read. The days below may hold more.</p><button type="button" class="tb">Read the calendar again</button>')}${panel("Week board", board, "all marks")}${panel(
  "Aufgaben mit sehr langer deutscher Überschrift im Kopf",
  '<p class="lfQuiet">Long labels give way in the head and wrap in the text.</p>',
  "with an equally long note beside it",
)}</div>`;
const html = (dark) => `<!DOCTYPE html><html lang="en" class="wsOn"${dark ? ' data-theme="dark"' : ""} data-density="standard"><meta charset="utf-8"><title>Morrow components</title>
<style>${styles}</style><style>${held}</style><style>html,body{overflow:auto;height:auto}body{padding:24px!important}.show{margin:0 0 32px}.show th{font-weight:400;text-align:left;padding-right:16px}.show td{padding:6px 16px 6px 0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px}</style>
<body class="deskchrome"><h1>Components</h1>${states}${page(dark)}</body></html>`;
fs.writeFileSync(out, html(false));
fs.writeFileSync(out.replace(/\.html$/, "-dark.html"), html(true));
console.log(`wrote ${out} and its dark twin`);
