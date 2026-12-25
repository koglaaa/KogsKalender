/* Private settings, all empty in the public code. A private copy keeps its own version of this file outside the
   repository and builds with:  node build.js --private <that file> --out <its index.html>
   diskRoot        folder where this installation kept its hours archive so far, written with "/" and ending in
                   the archive folder itself, e.g. "D:/…/Hours archive". It stays in use while the folder above
                   it exists on the computer.
   calendars       fallback calendar IDs per category, e.g. { Uni: "…@group.calendar.google.com" }
   templates       recurring-work templates shown until own ones are saved in the app:
                   [{ name, cat, title, days, effort, subs: [[part name, minutes]] }]
   aiUser          name the AI instructions use for the user
   aiCity          city named in front of the time zone in the AI instructions
   aiWorkWords     more words for the category Tutoring in the AI instructions, e.g. "Sprechstunde"
   aiEventExample  one more example of a reference to an event, with its quotes, e.g. '"nach X"'
   icon            picture of the installed app and of the browser tab, a square PNG as data:, at most 1024 px and 256 KB
   converter       folder of the Markdown converter on this computer, written with "/", for the page of Morrow Utility
   previewWords    { word: word }: other names in the made-up data of preview-data.js
   logos           pictures of the products, see brand.js; empty = an M in the colour of the product */
const PRIVATE = {
  diskRoot: "",
  calendars: {},
  templates: [],
  aiUser: "",
  aiCity: "",
  aiWorkWords: "",
  aiEventExample: "",
  icon: "",
  converter: "",
  previewWords: {},
  logos: {},
};
