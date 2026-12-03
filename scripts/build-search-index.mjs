/**
 * Builds the site-search records: dist/search-docs.json (run after `astro build`; wired into postbuild).
 * One record per section of every public page (split at h1-h3 and at each day card of the guides), plus records for
 * content that pages draw with JavaScript and a plain page scan would miss: calendar events, the top-5 attractions,
 * the "good to know" cards. The browser builds the index from this file (src/lib/search/engine.js).
 *
 *   node scripts/build-search-index.mjs            # writes dist/search-docs.json
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { parse } from "node-html-parser";
import { parse as parseYaml } from "yaml";
import { mkdirSync } from "node:fs";

const DIST = "dist";
const today = new Date().toISOString().slice(0, 10);

// ---- what each page is, in the words the search results show ----
const GUIDES = new Set(["athens", "austria", "budapest", "bulgaria", "czechia", "poland-south", "romania", "slovakia", "slovenia", "warsaw", "poland-three-experiences", "slovakia-advanced"]);
const TOOLS = new Set(["weather", "calendar", "budget", "packing", "quiz", "planning", "transport-europe", "tips", "austria_trivia_game", "questionnaire_form"]);
const SERVICES = new Set(["packages", "services", "esim", "airport-hotels", "car-rental-partners", "car-rental-klasswagen", "family-top-attractions"]);
const typeOf = slug => (GUIDES.has(slug) ? "מדריך יעד" : TOOLS.has(slug) ? "כלי תכנון" : SERVICES.has(slug) ? "שירותים והמלצות" : slug === "destinations" ? "כל היעדים" : "מידע");

// Extra words visitors may type that are not in the page text (English names, spellings, nearby places).
const PAGE_KW = {
  athens: "Athens Greece יוון אתונה אקרופוליס",
  austria: "Austria Vienna Salzburg אוסטריה וינה זלצבורג",
  budapest: "Budapest Hungary הונגריה בודפשט",
  bulgaria: "Bulgaria Sofia Bansko Plovdiv Rila Pamporovo בולגריה סופיה בנסקו פלובדיב רילה פמפורובו",
  czechia: "Czech Czechia Prague Cesky Krumlov Lipno צכיה צ'כיה פראג צסקי קרומלוב ליפנו",
  "poland-south": "Poland Zakopane Krakow פולין זקופנה קרקוב טטרה",
  warsaw: "Poland Warsaw פולין ורשה",
  "poland-three-experiences": "Poland Warsaw Krakow Zakopane פולין ורשה קרקוב זקופנה",
  romania: "Romania Brasov Bran Dracula רומניה ברשוב ברן דרקולה טרנסילבניה",
  slovakia: "Slovakia Tatra Bratislava סלובקיה טטרה ברטיסלבה",
  "slovakia-advanced": "Slovakia Tatra GOPASS סלובקיה טטרה גופס",
  slovenia: "Slovenia Bled Ljubljana סלובניה בלד לובליאנה",
  weather: "weather forecast תחזית מזג אוויר",
  calendar: "events festivals holidays markets אירועים פסטיבלים חגים שווקים יריד חג המולד",
  budget: "budget calculator תקציב מחשבון עלות",
  packing: "packing list ציוד אריזה רשימת ציוד לארוז מזוודה",
  quiz: "quiz where to travel שאלון לאן טסים יעד מתאים",
  esim: "eSIM internet roaming אינטרנט בחו״ל גלישה סים",
  "airport-hotels": "airport hotels מלונות ליד שדה תעופה",
  "car-rental-partners": "car rental השכרת רכב BARKRO ברקרו בארקרו",
  "car-rental-klasswagen": "car rental השכרת רכב Klass Wagen קלאס וואגן קלאסוואגן",
  "transport-europe": "roads tolls vignette כבישים אגרות ויניטה תחבורה רכב שכור",
  packages: "planning package חבילת תכנון מחיר 900",
  services: "תכנון טיול מותאם אישית חבילה אור",
  about: "אור מתי טסים מי אנחנו מי אני מי עומד מאחורי האתר מי כותב צוות",
  accessibility: "נגישות תקן 5568",
  terms: "תקנון תנאי שימוש פרטיות",
  tips: "tools planning כלים תכנון טיפים",
  destinations: "כל היעדים השוואה זמן טיסה",
  "family-top-attractions": "top attractions אטרקציות מובילות",
};

// Extra words for particular sections (what parents call things that the page words differently).
const SECTION_KW = [[/packing .*תינוקות/, "עגלה עגלת תינוק טיולון חיתולים בקבוק מוצץ"]];

const EXCLUDE = "script,style,noscript,svg,template,nav,footer,aside,.email-popup,.ft-sheet,.ft-toast,.feedback-widget,.credits,.skip-link,[data-search-ignore]";
const HEADING = new Set(["H1", "H2", "H3"]);

const clean = s => s.replace(/\s+/g, " ").trim();

function sectionsOf(html) {
  const root = parse(html, { blockTextElements: { script: false, style: false, noscript: false } });
  const main = root.querySelector("main") ?? root.querySelector("body") ?? root;
  main.querySelectorAll(EXCLUDE).forEach(n => n.remove());
  const secs = [{ heading: "", anchor: "", text: [] }];
  let curAnchor = "";
  (function walk(node) {
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { const t = c.text; if (t.trim()) secs.at(-1).text.push(t); continue; }
      if (c.nodeType !== 1) continue;
      const tag = c.tagName;
      const id = c.getAttribute?.("id");
      if (id && !/^(day-body|stop|ft)/.test(id)) curAnchor = id;
      const isDay = c.classList?.contains("day__card");
      const isCat = c.classList?.contains("cat-card"); // packing list: one record per category
      if (HEADING.has(tag) && clean(c.text)) {
        secs.push({ heading: clean(c.text), anchor: c.getAttribute("id") || curAnchor, text: [] });
        continue; // the heading text is the heading, not body text
      }
      if (isDay) {
        const dayNo = clean(c.querySelector(".day__meta b")?.text ?? ""), title = clean(c.querySelector(".day__title")?.text ?? "");
        secs.push({ heading: [dayNo, title].filter(Boolean).join(": "), anchor: id || curAnchor, text: [] });
        c.querySelector(".day__top")?.remove(); // its date, stop count, badge and preview repeat what the heading and the stops already say
      }
      if (isCat) secs.push({ heading: clean(c.querySelector(".cat-card__title")?.text ?? ""), anchor: c.getAttribute("id") || id || curAnchor, text: [] });
      walk(c);
      secs.at(-1).text.push(" ");
    }
  })(main);
  return secs.map(s => ({ ...s, text: clean(s.text.join(" ")) })).filter(s => s.text.length > 0 || s.heading);
}

const docs = [];
let n = 0;
const add = d => docs.push({ id: `d${n++}`, kw: "", anchor: "", heading: "", ...d });

// ---- pages ----
const files = readdirSync(DIST).filter(f => f.endsWith(".html") && !/^(google|404|index)/.test(f));
const pageTitles = {};
for (const f of files) {
  const slug = f.replace(/\.html$/, "");
  const html = readFileSync(`${DIST}/${f}`, "utf8");
  if (/<meta name="robots" content="[^"]*noindex/.test(html)) continue;
  const rawTitle = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? slug;
  const title = rawTitle.replace(/&#39;|&quot;|&amp;/g, m => ({ "&#39;": "'", "&quot;": '"', "&amp;": "&" })[m]).replace(/\s*\|\s*מתי טסים\s*$/u, "").replace(/\s*-\s*מתי טסים\s*$/u, "").replace(/\s+\d{4}:.*$/u, m => m).trim();
  pageTitles[slug] = title;
  const type = typeOf(slug);
  const description = clean((html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "").replace(/&#39;|&quot;|&amp;/g, m => ({ "&#39;": "'", "&quot;": '"', "&amp;": "&" })[m]));
  const base = { page: slug, url: `/${f}`, title, type };
  if (description) add({ ...base, heading: "", kw: PAGE_KW[slug] ?? "", text: description });
  for (const s of sectionsOf(html)) {
    if (!s.text && !s.heading) continue;
    add({ ...base, anchor: s.anchor, heading: s.heading, text: s.text, kw: SECTION_KW.find(([re]) => re.test(slug + " " + s.heading))?.[1] ?? "" });
  }
}

// ---- calendar events (drawn by JS on calendar.html) ----
const fmt = iso => new Date(iso + "T00:00:00Z").toLocaleDateString("he-IL", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const COUNTRY_HE = { england: "אנגליה", greece: "יוון", hungary: "הונגריה", slovakia: "סלובקיה", czechia: "צ'כיה", austria: "אוסטריה", poland: "פולין", romania: "רומניה", slovenia: "סלובניה", bulgaria: "בולגריה" };
const events = JSON.parse(readFileSync("src/data/events.json", "utf8")).events.filter(e => e.end >= today);
for (const e of events) {
  add({ page: "calendar", url: "/calendar.html", title: pageTitles.calendar ?? "לוח אירועים", type: "אירוע", anchor: "",
    heading: `${e.title} · ${e.city}`, kw: `${COUNTRY_HE[e.country] ?? ""} ${e.city} אירוע`, text: clean(`${fmt(e.start)}${e.end !== e.start ? " עד " + fmt(e.end) : ""}. ${e.description} ${e.tip ?? ""}`) });
}

// ---- top-5 attractions (drawn by JS on family-top-attractions.html) ----
const topJs = readFileSync("public/family-top-attractions.embed.js", "utf8");
const top = JSON.parse(topJs.slice(topJs.indexOf("{"), topJs.lastIndexOf("}") + 1));
for (const d of top.destinations) for (const a of d.attractions) {
  add({ page: "family-top-attractions", url: "/family-top-attractions.html", title: pageTitles["family-top-attractions"] ?? "אטרקציות מובילות", type: "אטרקציה", anchor: "",
    heading: `${a.nameHe} · ${d.nameHe}`, kw: `${a.nameEn ?? ""} ${d.nameHe}`,
    text: clean([a.why, a.tip, a.type, a.ages && `גילאים: ${a.ages}`, a.duration, a.location, a.hours, a.price, (a.highlights ?? []).join(", ")].filter(Boolean).join(". ")) });
}

// ---- "good to know" cards (drawn by JS in every guide) ----
const GTK_GUIDE = { CZ: "czechia", AT: "austria", SK: "slovakia", RO: "romania", PL: "warsaw", SI: "slovenia", HU: "budapest", GR: "athens", BG: "bulgaria" };
const gtk = JSON.parse(readFileSync("src/data/good-to-know.json", "utf8"));
for (const [code, g] of Object.entries(gtk)) {
  const slug = GTK_GUIDE[code]; if (!slug || !pageTitles[slug]) continue;
  for (const it of g.items) add({ page: slug, url: `/${slug}.html`, title: pageTitles[slug], type: typeOf(slug), anchor: "know", heading: `${g.title_he}: ${it.title_he}`, text: it.summary_he });
}

// ---- meta for the results UI: destination names, day counts, which photos exist ----
const COVERS = { bulgaria: "bulgaria-hero", austria: "austria-day1", budapest: "budapest-day4", athens: "athens-hero", slovenia: "slovenia-day4", romania: "romania-day1", slovakia: "slovakia-day8", czechia: "czechia-day9", warsaw: "warsaw-day8", "poland-south": "poland-south-day6" };
const meta = { short: {}, days: {}, destImgs: Object.keys(COVERS), dayImgs: [] };
for (const slug of Object.keys(COVERS)) {
  const fm = readFileSync(`src/content/guides/${slug}.md`, "utf8").replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---/);
  const g = fm ? parseYaml(fm[1]) : {};
  meta.short[slug] = g.name ?? slug;
  meta.days[slug] = g.days?.length ?? g.trip?.days ?? 0;
}
meta.short["poland-three-experiences"] = "פולין: שלוש חוויות";
meta.short["slovakia-advanced"] = "סלובקיה למתקדמים";
// Result photos (small WebP files, loaded only when results are shown): one per destination, one per guide day.
try {
  const { default: sharp } = await import("sharp");
  const out = `${DIST}/search-img`;
  mkdirSync(out, { recursive: true });
  const PH = "src/assets/photos/commons/";
  for (const [slug, file] of Object.entries(COVERS)) await sharp(`${PH}${file}.jpg`).resize({ width: 640, withoutEnlargement: true }).webp({ quality: 68 }).toFile(`${out}/d-${slug}.webp`);
  for (const slug of Object.keys(COVERS)) for (let n = 1; n <= 14; n++) {
    const f = `${PH}${slug}-day${n}.jpg`;
    if (existsSync(f)) { await sharp(f).resize({ width: 520, withoutEnlargement: true }).webp({ quality: 66 }).toFile(`${out}/day-${slug}-${n}.webp`); meta.dayImgs.push(`${slug}-${n}`); }
  }
} catch (e) { console.warn("search: result photos skipped (" + e.message + ")"); }

writeFileSync(`${DIST}/search-docs.json`, JSON.stringify({ meta, docs }));
const kb = Math.round(JSON.stringify(docs).length / 1024);
console.log(`search: ${docs.length} records from ${files.length} pages + ${events.length} events + attractions + tips -> dist/search-docs.json (${kb} KB)`);
