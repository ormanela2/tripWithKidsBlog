/**
 * Events calendar pipeline (calendar.html). Deterministic steps only; the research, verification and
 * Hebrew proofreading are done by the agents in .claude/agents/ (run them with /update-events).
 *
 *   node scripts/events.mjs status [--from YYYY-MM-DD]      window (4 months), coverage per country/type, gaps
 *   node scripts/events.mjs holidays [--from YYYY-MM-DD]    public holidays in the window (Nager.Date, free, no key)
 *                                                            -> events-pipeline/holidays.json (facts only, no Hebrew)
 *   node scripts/events.mjs check                           validate events-pipeline/staging.json (drafts)
 *   node scripts/events.mjs merge <decisions.json>          add approved drafts to src/data/events.json
 *
 * Files in events-pipeline/ are working files for one run; only src/data/events.json reaches the site.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";

const WINDOW_MONTHS = 4; // owner decision, 29 Nov 2026
export const COUNTRIES = {
  england: { iso: "GB", flag: "🇬🇧", name: "אנגליה", subdivision: "GB-ENG" },
  hungary: { iso: "HU", flag: "🇭🇺", name: "הונגריה" },
  austria: { iso: "AT", flag: "🇦🇹", name: "אוסטריה" },
  slovakia: { iso: "SK", flag: "🇸🇰", name: "סלובקיה" },
  greece: { iso: "GR", flag: "🇬🇷", name: "יוון" },
  czechia: { iso: "CZ", flag: "🇨🇿", name: "צ'כיה" },
  poland: { iso: "PL", flag: "🇵🇱", name: "פולין" },
  romania: { iso: "RO", flag: "🇷🇴", name: "רומניה" },
  slovenia: { iso: "SI", flag: "🇸🇮", name: "סלובניה" },
  bulgaria: { iso: "BG", flag: "🇧🇬", name: "בולגריה" },
};
const TYPES = ["festival", "holiday", "kids", "market"];
const DIR = "events-pipeline";
const LIVE = "src/data/events.json";

const [cmd, ...rest] = process.argv.slice(2);
const opt = k => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : undefined; };
const iso = d => d.toISOString().slice(0, 10);
const today = opt("from") ? new Date(opt("from") + "T00:00:00Z") : new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
const windowEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + WINDOW_MONTHS, today.getUTCDate()));
const win = { from: iso(today), to: iso(windowEnd) };
const live = () => JSON.parse(readFileSync(LIVE, "utf8"));
const inWindow = e => e.end >= win.from && e.start <= win.to;
mkdirSync(DIR, { recursive: true });

if (cmd === "status") {
  const ev = live().events.filter(inWindow);
  console.log(`Window: ${win.from} -> ${win.to} (${WINDOW_MONTHS} months). Live events in window: ${ev.length}`);
  for (const [c, info] of Object.entries(COUNTRIES)) {
    const mine = ev.filter(e => e.country === c);
    const byType = TYPES.map(t => `${t} ${mine.filter(e => e.type === t).length}`).join(", ");
    console.log(`  ${info.flag} ${c.padEnd(9)} ${String(mine.length).padStart(3)}  (${byType})  cities: ${[...new Set(mine.map(e => e.city))].join(", ") || "-"}`);
  }
  const cities = {};
  for (const e of live().events) (cities[e.country] ??= new Set()).add(e.city);
  writeFileSync(`${DIR}/scope.json`, JSON.stringify({ window: win, countries: Object.fromEntries(Object.entries(COUNTRIES).map(([c, i]) => [c, { ...i, cities: [...(cities[c] ?? [])] }])), types: TYPES, existingKeys: live().events.map(e => e.key) }, null, 2));
  console.log(`Wrote ${DIR}/scope.json (window, countries, the cities already in the calendar, existing keys).`);
} else if (cmd === "holidays") {
  const years = [...new Set([today.getUTCFullYear(), windowEnd.getUTCFullYear()])];
  const out = [];
  for (const [c, info] of Object.entries(COUNTRIES)) {
    for (const y of years) {
      const url = `https://date.nager.at/api/v3/PublicHolidays/${y}/${info.iso}`;
      const r = await fetch(url, { headers: { "User-Agent": "mataytasim-site-build/1.0 (events calendar)" } });
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      for (const h of await r.json()) {
        if (h.date < win.from || h.date > win.to) continue;
        // Nationwide only (for England: also holidays that apply in England).
        if (h.counties && !(info.subdivision && h.counties.includes(info.subdivision))) continue;
        if (!h.types?.includes("Public")) continue;
        out.push({ country: c, date: h.date, localName: h.localName, name: h.name, source: { url, kind: "holiday-api", fetchedAt: iso(new Date()) } });
      }
    }
  }
  writeFileSync(`${DIR}/holidays.json`, JSON.stringify({ window: win, holidays: out }, null, 2));
  console.log(`${out.length} public holidays in ${win.from} -> ${win.to} -> ${DIR}/holidays.json`);
} else if (cmd === "check") {
  const f = `${DIR}/staging.json`;
  if (!existsSync(f)) throw new Error(`${f} not found: run the researcher first`);
  const { drafts } = JSON.parse(readFileSync(f, "utf8"));
  const keys = new Set(live().events.map(e => e.key));
  const problems = [];
  const need = ["key", "country", "flag", "city", "title", "type", "start", "end", "description", "tip"];
  for (const d of drafts) {
    const p = [];
    for (const k of need) if (!d[k] || String(d[k]).trim() === "") p.push(`missing ${k}`);
    if (d.country && !COUNTRIES[d.country]) p.push(`unknown country ${d.country}`);
    if (d.type && !TYPES.includes(d.type)) p.push(`unknown type ${d.type}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.start ?? "") || !/^\d{4}-\d{2}-\d{2}$/.test(d.end ?? "")) p.push("dates must be YYYY-MM-DD");
    else { if (d.end < d.start) p.push("end before start"); if (d.end < win.from || d.start > win.to) p.push(`outside the window ${win.from}..${win.to}`); }
    if (!d.source?.url || !d.source?.evidence || !["official", "tourism-board", "holiday-api"].includes(d.source?.kind)) p.push("source needs url, kind and evidence");
    if (keys.has(d.key)) p.push("already in the calendar (same key)");
    if (d.url && !/^https:\/\//.test(d.url)) p.push("url must be https");
    if (/[a-z]{3,}/i.test(d.description ?? "") && !/[֐-׿]/.test(d.description ?? "")) p.push("description must be Hebrew");
    if (p.length) problems.push(`${d.key ?? "(no key)"}: ${p.join("; ")}`);
  }
  console.log(`${drafts.length} drafts, ${problems.length} with problems`);
  for (const p of problems) console.log("  - " + p);
  process.exitCode = problems.length ? 1 : 0;
} else if (cmd === "merge") {
  const decisionsFile = rest[0];
  if (!decisionsFile) throw new Error("usage: merge <decisions.json>  ({ approved: [{ key, edits? }] })");
  const { approved } = JSON.parse(readFileSync(decisionsFile, "utf8"));
  const { drafts } = JSON.parse(readFileSync(`${DIR}/staging.json`, "utf8"));
  const proof = existsSync(`${DIR}/proofread.json`) ? JSON.parse(readFileSync(`${DIR}/proofread.json`, "utf8")).results ?? [] : [];
  const verif = existsSync(`${DIR}/verification.json`) ? JSON.parse(readFileSync(`${DIR}/verification.json`, "utf8")).results ?? [] : [];
  const data = live();
  let nextId = Math.max(...data.events.map(e => e.id)) + 1;
  const added = [];
  for (const a of approved) {
    const d = drafts.find(x => x.key === a.key);
    if (!d) throw new Error(`approved key not in staging: ${a.key}`);
    if (data.events.some(e => e.key === d.key)) continue;
    const v = verif.find(x => x.key === d.key);
    if (v?.verdict === "reject" && !a.override) throw new Error(`${d.key} was rejected by the verifier; approve it with "override": true only on the owner's explicit decision`);
    // Proofreading fixes the owner accepted come as edits; anything else stays as drafted.
    const e = {
      id: nextId++, key: d.key, country: d.country, flag: d.flag ?? COUNTRIES[d.country].flag, city: d.city, title: d.title, type: d.type,
      start: d.start, end: d.end, description: d.description, tip: d.tip, stores: d.stores ?? null, url: d.url ?? null,
      source: { ...d.source, ...(v?.verdict === "ok" && { verifiedAt: v.checkedAt }) },
      ...a.edits,
    };
    data.events.push(e); added.push(e.key);
  }
  data.events.sort((x, y) => x.start.localeCompare(y.start) || x.id - y.id);
  data.updated = iso(new Date());
  writeFileSync(LIVE, JSON.stringify(data, null, 2) + "\n");
  console.log(`added ${added.length} events to ${LIVE}${proof.length ? ` (${proof.length} proofreading notes were in the review)` : ""}`);
} else {
  console.log("usage: node scripts/events.mjs status|holidays|check|merge <decisions.json>");
  process.exitCode = 2;
}
