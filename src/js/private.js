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
   brand           sidebar: { name, suite, logo, mark }. logo and mark (folded sidebar) are "data:image/…" addresses;
                   without them the name is shown as text */
const PRIVATE = {
  diskRoot: "",
  calendars: {},
  templates: [],
  aiUser: "",
  aiCity: "",
  aiWorkWords: "",
  aiEventExample: "",
  brand: { name: "Workspace", suite: "", logo: "", mark: "" },
};
