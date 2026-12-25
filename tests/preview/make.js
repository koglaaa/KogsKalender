// A test copy with made-up data, to judge a design with a full day in it. The app itself has no sample data.
// Run: node tests/preview/make.js [built index.html] [copy.html]
const fs = require('fs'), path = require('path');
const [from = path.join(__dirname, '../../index.html'), to = 'morrow-preview.html'] = process.argv.slice(2);
const part = name => fs.readFileSync(path.join(__dirname, name), 'utf8');

let html = fs.readFileSync(from, 'utf8');
const put = (find, text, all) => {
  if (!html.includes(find)) throw new Error('not found in the app: ' + find);
  html = all ? html.replaceAll(find, () => text) : html.replace(find, () => text);
};
put('window.claude?.use?.(', 'appUse(', true);
put('indexedDB.open("morrow-table-pictures"', 'indexedDB.open("morrow-preview-pictures"', true);
// the frame of Morrow Table has a clock of its own
put('`<script>window.MORROW=', '`<script>Date=class extends Date{constructor(...a){a.length?super(...a):super(Date.now())}static now(){return super.now()+${pvShift}}};window.MORROW=');
const at = html.lastIndexOf('<script>\n{');
if (at < 0) throw new Error('the script of the app was not found');
html = html.slice(0, at) + '<script>\n{\n' + part('preview.js') + part('preview-data.js') + html.slice(at + '<script>\n{'.length);
fs.writeFileSync(to, html);
console.log('wrote ' + to);
