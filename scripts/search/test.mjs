/**
 * Search quality test: every query must return one of its expected pages in the top 3.
 *   node scripts/search/test.mjs [--all]     (needs dist/search-docs.json: run npm run build first)
 * The list lives in scripts/search/queries.json: add a line for every real search that failed on the live site.
 */
import { readFileSync } from "node:fs";
import { createIndex, search } from "../../src/lib/search/engine.js";

const docs = JSON.parse(readFileSync("dist/search-docs.json", "utf8")).docs;
const minArg = process.argv.indexOf("--min");
const MIN = minArg > -1 ? Number(process.argv[minArg + 1]) : 1; // pass rate needed for exit code 0 (1 = every query)
const t0 = performance.now();
const ms = createIndex(docs);
const buildMs = Math.round(performance.now() - t0);
const Q = JSON.parse(readFileSync(process.argv.find(a => a.endsWith(".json")) ?? "scripts/search/queries.json", "utf8"));
let ok = 0, ms1 = 0; const fails = [];
for (const [q, want] of Q) {
  const t = performance.now(); const r = search(ms, q); ms1 += performance.now() - t;
  const top = r.slice(0, 3).map(x => x.page);
  const rank = r.findIndex(x => want.includes(x.page));
  if (want.length === 0) { if (r.length === 0 || r.partial) ok++; else fails.push({ q, want: ["(nothing)"], top, found: `${r.length} wrong results`, n: r.length }); continue; }
  if (rank >= 0 && rank < 3) { ok++; if (process.argv.includes("--all")) console.log(`ok   ${q}  -> #${rank + 1} ${r[rank].page}`); }
  else fails.push({ q, want, top, found: rank >= 0 ? `#${rank + 1}` : "no", n: r.length });
}
console.log(`\n${ok}/${Q.length} queries return an expected page in the top 3  (index build ${buildMs} ms, avg search ${(ms1 / Q.length).toFixed(1)} ms)`);
for (const f of fails) console.log(`FAIL "${f.q}"  wanted ${f.want.slice(0, 3).join("|")}${f.want.length > 3 ? "…" : ""}  got [${f.top.join(", ")}] (${f.n} pages; expected ${f.found})`);
process.exit(ok / Q.length >= MIN ? 0 : 1);
