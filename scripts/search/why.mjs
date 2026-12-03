// node scripts/search/why.mjs "query" slug,slug  : for each typed word, which of the expected pages contain it (raw text), and how many pages in total
import { readFileSync } from "node:fs";
import { tokenize, variants, STOPWORDS } from "../../src/lib/search/hebrew.js";
const docs = JSON.parse(readFileSync("dist/search-docs.json", "utf8")).docs;
const [q, want = ""] = process.argv.slice(2);
const pageText = new Map(); for (const d of docs) pageText.set(d.page, (pageText.get(d.page) ?? "") + " " + [d.title, d.heading, d.kw, d.text].join(" "));
const toks = p => new Set(tokenize(p).flatMap(variants));
const pageToks = new Map([...pageText].map(([k, v]) => [k, toks(v)]));
for (const w of tokenize(q).filter(w => !STOPWORDS.has(w))) {
  const vs = variants(w); const pages = [...pageToks].filter(([, s]) => vs.some(v => s.has(v))).map(([k]) => k);
  console.log(`${w.padEnd(10)} on ${String(pages.length).padStart(2)} pages${want ? "  expected-with-word: " + want.split(",").filter(x => pages.includes(x)).join(",") + " | missing: " + want.split(",").filter(x => !pages.includes(x)).join(",") : ""}`);
}
