/**
 * SEO / AEO / GEO audit of the built site (run after `npm run build`):
 *   node scripts/seo-audit.mjs [--json]
 * SEO: title, description, canonical, robots, h1, Open Graph / Twitter, image alt, internal links, sitemap coverage, duplicates.
 * AEO: structured data (JSON-LD parses; Breadcrumb, FAQPage where the page has Q&A, Event for the calendar, ItemList for hubs).
 * GEO: llms.txt, AI crawlers allowed in robots.txt, dates (published/modified), who wrote it (author/about), clear facts in text.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";

const SITE = "https://mataytasim.co.il";
const pages = readdirSync("dist").filter(f => f.endsWith(".html") && !/^google/.test(f));
const sitemap = existsSync("dist/sitemap.xml") ? [...readFileSync("dist/sitemap.xml", "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]) : [];
const robots = existsSync("dist/robots.txt") ? readFileSync("dist/robots.txt", "utf8") : "";
const strip = h => h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "");
const attr = (h, re) => h.match(re)?.[1];
const findings = []; // { page, area, level: high|medium|low, issue }
const add = (page, area, level, issue) => findings.push({ page, area, level, issue });
const titles = new Map(), descs = new Map();
const files = new Set(pages);

for (const f of pages) {
  const raw = readFileSync(`dist/${f}`, "utf8");
  const h = strip(raw);
  const url = f === "index.html" ? `${SITE}/` : `${SITE}/${f}`;
  const noindex = /<meta name="robots" content="[^"]*noindex/.test(raw);
  if (f === "404.html" || f === "index.html" && /http-equiv="refresh"/.test(raw)) continue;
  if (noindex && !sitemap.includes(url)) continue; // deliberately kept out of search
  // ---- SEO basics
  const title = attr(raw, /<title>([^<]*)<\/title>/) ?? "";
  const desc = attr(raw, /<meta name="description" content="([^"]*)"/);
  const canon = attr(raw, /<link rel="canonical" href="([^"]+)"/);
  if (!title) add(f, "SEO", "high", "no title");
  else if (title.length > 65) add(f, "SEO", "low", `title ${title.length} chars (Google shows ~60)`);
  else if (title.length < 25) add(f, "SEO", "low", `title only ${title.length} chars`);
  if (!desc) add(f, "SEO", "medium", "no meta description");
  else if (desc.length > 165) add(f, "SEO", "low", `description ${desc.length} chars (shown ~155)`);
  else if (desc.length < 70) add(f, "SEO", "low", `description only ${desc.length} chars`);
  if (!canon) add(f, "SEO", "high", "no canonical");
  else if (canon !== url) add(f, "SEO", "medium", `canonical points elsewhere: ${canon}`);
  if (noindex) add(f, "SEO", "high", "page is noindex");
  if (!/<html[^>]*lang="he"/.test(raw)) add(f, "SEO", "medium", "html lang is not he");
  const h1 = (h.match(/<h1\b/g) || []).length;
  if (h1 !== 1) add(f, "SEO", "medium", `${h1} h1 headings`);
  if (title) titles.set(title, [...(titles.get(title) ?? []), f]);
  if (desc) descs.set(desc, [...(descs.get(desc) ?? []), f]);
  // ---- social / sharing
  for (const p of ["og:title", "og:description", "og:image", "og:url", "og:type", "og:locale"]) if (!new RegExp(`property="${p}"`).test(raw)) add(f, "SEO", "low", `missing ${p}`);
  if (!/name="twitter:card"/.test(raw)) add(f, "SEO", "low", "missing twitter:card");
  const ogImg = attr(raw, /property="og:image" content="([^"]+)"/);
  if (ogImg?.startsWith(SITE) && !existsSync("dist" + decodeURIComponent(ogImg.slice(SITE.length).split("?")[0]))) add(f, "SEO", "high", `share image missing: ${ogImg}`);
  // ---- images
  const imgs = [...h.matchAll(/<img\b([^>]*)>/g)].map(m => m[1]);
  const noAlt = imgs.filter(a => !/\salt(=|\s|$)/.test(a)).length; // alt="" (decorative) is fine
  if (noAlt) add(f, "SEO", "medium", `${noAlt} images without alt`);
  // ---- internal links
  for (const m of h.matchAll(/href="([^"#?]+)(?:[?#][^"]*)?"/g)) {
    let u = m[1];
    if (/^(https?:|mailto:|tel:|javascript:|data:|\/\/)/.test(u) && !u.startsWith(SITE)) continue;
    if (u.startsWith(SITE)) u = u.slice(SITE.length);
    u = decodeURIComponent(u.replace(/^\//, ""));
    if (!u || u.endsWith("/")) continue;
    if (/\.(pdf|png|jpe?g|webp|svg|ico|xml|txt|json|css|js|woff2)$/i.test(u)) { if (!existsSync(`dist/${u}`)) add(f, "SEO", "high", `broken file link: ${u}`); continue; }
    if (!files.has(u) && !files.has(u + ".html")) add(f, "SEO", "high", `broken internal link: ${u}`);
  }
  // ---- sitemap coverage
  if (!noindex && !sitemap.includes(url)) add(f, "SEO", "medium", "not in sitemap.xml");
  // ---- structured data (AEO)
  const blocks = [...raw.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const types = new Set();
  for (const b of blocks) {
    try {
      const j = JSON.parse(b);
      const walk = n => { if (!n || typeof n !== "object") return; if (Array.isArray(n)) return n.forEach(walk); if (n["@type"]) [].concat(n["@type"]).forEach(t => types.add(t)); Object.values(n).forEach(walk); };
      walk(j);
    } catch { add(f, "AEO", "high", "structured data (JSON-LD) does not parse"); }
  }
  if (!blocks.length) add(f, "AEO", "high", "no structured data");
  if (!types.has("BreadcrumbList") && f !== "index.html") add(f, "AEO", "low", "no BreadcrumbList");
  const qa = (h.match(/<(h[2-4]|summary|dt|button)[^>]*>[^<]{6,140}\?\s*</g) || []).length;
  if (qa >= 3 && !types.has("FAQPage")) add(f, "AEO", "medium", `${qa} question headings on the page but no FAQPage data`);
  const isGuide = /class="gd\b|class="gd /.test(raw) || /id="days"/.test(raw);
  if (isGuide && !types.has("Article") && !types.has("TravelGuide")) add(f, "AEO", "medium", "guide without Article data");
  if (f === "calendar.html" && !types.has("Event")) add(f, "AEO", "high", "events calendar without Event data (events can show in Google's event results and AI answers)");
  if (f === "destinations.html" && !types.has("ItemList")) add(f, "AEO", "low", "destinations hub without ItemList");
  // ---- GEO: dates and authorship
  if (isGuide) {
    if (!/"dateModified"/.test(raw) && !/article:modified_time/.test(raw)) add(f, "GEO", "medium", "no last-updated date (AI tools prefer fresh, dated sources)");
    if (!/"author"/.test(raw)) add(f, "GEO", "low", "no author in structured data");
  }
}
for (const [t, fs] of titles) if (fs.length > 1) add(fs.join(", "), "SEO", "medium", `same title on ${fs.length} pages: ${t}`);
for (const [d, fs] of descs) if (fs.length > 1) add(fs.join(", "), "SEO", "medium", `same description on ${fs.length} pages`);
for (const u of sitemap) { const p = u === `${SITE}/` ? "index.html" : decodeURIComponent(u.slice(SITE.length + 1)); if (!files.has(p) && !existsSync(`dist/${p}`)) add("sitemap.xml", "SEO", "high", `lists a page that does not exist: ${u}`); }
// ---- site-wide GEO
if (!existsSync("dist/llms.txt")) add("(site)", "GEO", "medium", "no /llms.txt (a short guide for AI tools to the site's main pages)");
for (const bot of ["GPTBot", "ClaudeBot", "PerplexityBot", "Google-Extended"]) if (new RegExp(`User-agent:\\s*${bot}[\\s\\S]*?Disallow:\\s*/\\s`, "i").test(robots)) add("robots.txt", "GEO", "high", `${bot} is blocked`);
if (!/Sitemap:/i.test(robots)) add("robots.txt", "SEO", "high", "robots.txt has no Sitemap line");

const order = { high: 0, medium: 1, low: 2 };
findings.sort((a, b) => order[a.level] - order[b.level] || a.area.localeCompare(b.area) || a.page.localeCompare(b.page));
if (process.argv.includes("--json")) console.log(JSON.stringify(findings, null, 1));
else {
  const by = {}; for (const x of findings) by[`${x.level} ${x.area}`] = (by[`${x.level} ${x.area}`] ?? 0) + 1;
  console.log(`${pages.length} pages, ${sitemap.length} in sitemap. Findings: ${findings.length}`, by);
  for (const x of findings) console.log(`[${x.level}] ${x.area.padEnd(3)} ${x.page.padEnd(28)} ${x.issue}`);
}
