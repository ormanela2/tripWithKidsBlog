// @ts-nocheck - plain DOM code shared with the Hebrew engine (src/lib/search/*.js)
/**
 * Site search behaviour: as-you-type dropdown with photos, category tabs, the overlay opened from the menu,
 * and the results page. Loaded on demand by search-boot.ts. The index (/search-docs.json, built by
 * scripts/build-search-index.mjs) is fetched the first time a visitor focuses a search field.
 * Plausible events: Search (tab, results), Search-NoResults (q only when site.search.logQueries is on), Search-Open.
 */
import { createIndex, search, makeSnippet } from "../../lib/search/engine.js";

const TABS = { all: null, dest: ["מדריך יעד", "כל היעדים"], attr: ["אטרקציה"], event: ["אירוע"], tool: ["כלי תכנון"], svc: ["שירותים והמלצות", "מידע"] };
const TAB_LABEL = { all: "הכול", dest: "יעדים", attr: "אטרקציות", event: "אירועים", tool: "כלים", svc: "שירותים" };
const TYPE_ICON = { "מדריך יעד": "🗺️", "כל היעדים": "🌍", "אטרקציה": "🎢", "אירוע": "📅", "כלי תכנון": "🧰", "שירותים והמלצות": "🛍️", "מידע": "ℹ️" };
const TYPE_TILE = { "כלי תכנון": "#e8e4fb", "שירותים והמלצות": "#dff3e6", "מידע": "#eceeed", "אירוע": "#fde7d6", "אטרקציה": "#fdeccb", "מדריך יעד": "#dcecee", "כל היעדים": "#dcecee" };
const COUNTRY_SLUG = { "הונגריה": "budapest", "אוסטריה": "austria", "סלובקיה": "slovakia", "צכיה": "czechia", "פולין": "warsaw", "רומניה": "romania", "סלובניה": "slovenia", "יוון": "athens", "בולגריה": "bulgaria" };
const POP = ["bulgaria", "austria", "budapest", "athens", "slovenia"];
const PIN = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>';
const MAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const config = (() => { try { return JSON.parse($("#sxConfig")?.textContent || "{}"); } catch { return {}; } })();
const track = (name, props) => { try { window.plausible?.(name, props ? { props } : undefined); } catch {} };

let ms = null, meta = null, loading = null;
let tab = "all", typeFilter = new Set(), sort = "rel";

async function load() {
  if (ms) return ms;
  loading ??= fetch("/search-docs.json").then(r => r.json()).then(j => { meta = j.meta; ms = createIndex(j.docs); return ms; });
  return loading;
}

// ---------- results as "entities" (what the visitor sees as one card / one row) ----------
const isGuide = slug => !!meta.days[slug] || slug === "poland-three-experiences" || slug === "slovakia-advanced";
function destSlug(p, hit) {
  if (meta.days[p.page]) return p.page;
  if (p.page === "poland-three-experiences") return "warsaw";
  if (p.page === "slovakia-advanced") return "slovakia";
  const d = ms.docs.get(hit.id), last = (d.heading || "").split("·").pop().trim();
  for (const [slug, n] of Object.entries(meta.short)) if (meta.days[slug] && (n === last || (last && last.includes(n)))) return slug;
  return COUNTRY_SLUG[(d.kw || "").split(" ")[0]] ?? null;
}
function imgOf(p, hit, slug) {
  const m = /^day-(\d+)$/.exec(hit.anchor || "");
  if (m && meta.days[p.page] && meta.dayImgs.includes(p.page + "-" + m[1])) return "/search-img/day-" + p.page + "-" + m[1] + ".webp";
  return slug && meta.destImgs.includes(slug) ? "/search-img/d-" + slug + ".webp" : null;
}
function entities(pages) {
  const out = [];
  for (const p of pages) {
    const multi = p.page === "family-top-attractions" || p.page === "calendar";
    const hits = multi ? p.hits.filter(h => h.heading).slice(0, 4) : [p.hits[0]];
    hits.forEach((h, i) => {
      const doc = ms.docs.get(h.id), slug = destSlug(p, h), guide = isGuide(p.page);
      const type = multi ? doc.type : p.type;
      const title = multi ? doc.heading.split("·")[0].trim() : guide ? meta.short[p.page] || p.title : p.title;
      const place = multi ? doc.heading.split("·").slice(1).join("·").trim() : slug && !guide ? meta.short[slug] || "" : "";
      out.push({
        page: p, hit: h, doc, type, title, place, slug, img: imgOf(p, h, slug), url: p.url + (h.anchor ? "#" + h.anchor : ""),
        sub: guide ? (h.heading && h.anchor && h.heading !== p.title ? h.heading : "מדריך מלא עם מסלול יום אחר יום") : multi ? doc.type : "",
      });
    });
  }
  return out;
}
const allowed = e => { const t = TABS[tab]; return !t || t.includes(e.type); };
const mark = (text, q) => makeSnippet(ms, text, q, { length: 999 }).map(s => (s.hit ? "<b>" + esc(s.t) + "</b>" : esc(s.t))).join("");
const thumb = e => (e.img ? 'style="background-image:url(' + e.img + ')"' : 'style="background:' + (TYPE_TILE[e.type] || "#eee") + '"');

// ---------- the bars ----------
const bars = [];
function popularRows() {
  const rec = (store.get("sx-recent") || []).slice(0, 3);
  return (rec.length ? '<div class="sx-dsec">חיפושים אחרונים</div>' + rec.map(r => '<div class="sx-it" role="option" data-q="' + esc(r) + '"><span class="sx-th" style="font-size:20px">🕘</span><span class="sx-tt"><span class="sx-nm">' + esc(r) + "</span></span><span></span></div>").join("") : "") +
    '<div class="sx-dsec">יעדים פופולריים</div>' + POP.filter(s => meta.days[s]).map(s => '<a class="sx-it" role="option" href="/' + s + '.html"><span class="sx-th" style="background-image:url(/search-img/d-' + s + '.webp)"></span><span class="sx-tt"><span class="sx-nm">' + esc(meta.short[s]) + '</span><span class="sx-sb">מדריך יעד · ' + meta.days[s] + ' ימים</span></span><span class="sx-ty">יעד</span></a>').join("");
}

function setupBar(bar) {
  const input = $(".sx-input", bar), dd = $(".sx-dd", bar), clear = $("[data-sx-clear]", bar), form = $("[data-sx-form]", bar);
  let active = -1, timer = 0;
  const rows = () => $$(".sx-it, .sx-dfoot", dd);
  const setActive = i => {
    const r = rows(); if (!r.length) return;
    active = (i + r.length) % r.length;
    r.forEach((x, k) => { x.classList.toggle("on", k === active); x.setAttribute("aria-selected", String(k === active)); });
    input.setAttribute("aria-activedescendant", r[active].id || "");
    r[active].scrollIntoView({ block: "nearest" });
  };
  const show = html => { dd.innerHTML = html; dd.hidden = false; input.setAttribute("aria-expanded", "true"); active = -1; };
  const hide = () => { dd.hidden = true; input.setAttribute("aria-expanded", "false"); };
  async function typeahead() {
    const q = input.value.trim();
    clear.hidden = !input.value;
    await load();
    if (!q) return show(popularRows());
    const ents = entities(search(ms, q, { limit: 14 })).filter(allowed).slice(0, 6);
    show((ents.length
      ? ents.map((e, i) => '<a class="sx-it" role="option" id="' + dd.id + "-" + i + '" href="' + e.url + '"><span class="sx-th" ' + thumb(e) + ">" + (e.img ? "" : TYPE_ICON[e.type] || "🔎") + '</span><span class="sx-tt"><span class="sx-nm">' + mark(e.title, q) + '</span><span class="sx-sb">' + esc([e.place, e.sub].filter(Boolean).join(" · ")) + '</span></span><span class="sx-ty">' + esc(e.type === "מדריך יעד" ? "יעד" : e.type) + "</span></a>").join("")
      : '<div class="sx-dnone">לא מצאנו התאמה מדויקת ל' + "<bdi>" + esc(q) + "</bdi>" + ". אפשר לנסות את כל התוצאות.</div>") +
      '<div class="sx-dfoot" role="option" data-all tabindex="-1">' + MAG + "חיפוש <bdi>" + esc(q) + "</bdi> בכל האתר</div>");
  }
  input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(typeahead, 40); });
  input.addEventListener("focus", () => { typeahead(); });
  input.addEventListener("keydown", e => {
    if (e.key === "ArrowDown") { e.preventDefault(); if (dd.hidden) typeahead(); else setActive(active + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(active - 1); }
    else if (e.key === "Escape" && !dd.hidden && !$("#sxOverlay")?.contains(bar)) { hide(); }
    else if (e.key === "Enter" && active >= 0) {
      const r = rows()[active];
      if (r?.href) { e.preventDefault(); remember(input.value); track("Search-Result-Click", { from: "dropdown" }); location.href = r.href; }
    }
  });
  form.addEventListener("submit", e => { e.preventDefault(); if (input.value.trim()) submit(input.value); else input.focus(); });
  clear.addEventListener("click", () => { input.value = ""; clear.hidden = true; input.focus(); typeahead(); });
  dd.addEventListener("click", e => {
    const q = e.target.closest("[data-q]"); if (q) { input.value = q.dataset.q; submit(q.dataset.q); return; }
    if (e.target.closest("[data-all]")) { submit(input.value); return; }
    if (e.target.closest("a.sx-it")) { remember(input.value); track("Search-Result-Click", { from: "dropdown" }); }
  });
  document.addEventListener("click", e => { if (!bar.contains(e.target) && !$("#sxOverlay")?.contains(bar)) hide(); });
  $$("[data-sx-tab]", bar).forEach(b => b.addEventListener("click", () => { setTab(b.dataset.sxTab); input.focus(); }));
  bars.push({ bar, input, dd, typeahead, hide });
  const url = new URLSearchParams(location.search);
  if (bar.closest("[data-sx-page]") && url.get("q")) input.value = url.get("q");
}
function setTab(t) {
  tab = t in TABS ? t : "all"; typeFilter.clear();
  $$("[data-sx-tab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.sxTab === tab)));
  if ($("#sxResults") && currentQuery()) renderResults(currentQuery());
  else bars.forEach(b => document.activeElement === b.input && b.typeahead());
}
const currentQuery = () => (bars.map(b => b.input.value.trim()).find(Boolean) || new URLSearchParams(location.search).get("q") || "").trim();
function remember(v) { v = (v || "").trim(); if (v.length > 1) store.set("sx-recent", [v, ...(store.get("sx-recent") || []).filter(x => x !== v)].slice(0, 6)); }

function submit(q) {
  q = (q || "").trim(); if (!q) return;
  remember(q);
  const href = "/search.html?q=" + encodeURIComponent(q) + (tab !== "all" ? "&t=" + tab : "");
  if ($("#sxResults")) { bars.forEach(b => { b.input.value = q; b.hide(); b.input.blur(); }); history.replaceState(null, "", href); renderResults(q, true); }
  else location.href = href;
}

// ---------- results page ----------
async function renderResults(q, scroll = false) {
  await load();
  const root = $("#sxResults");
  const pages = search(ms, q, { limit: 30 });
  let ents = entities(pages).filter(allowed);
  const counts = {}; for (const e of ents) counts[e.type] = (counts[e.type] || 0) + 1;
  const total = ents.length;
  if (typeFilter.size) ents = ents.filter(e => typeFilter.has(e.type));
  if (sort === "az") ents = [...ents].sort((a, b) => a.title.localeCompare(b.title, "he"));
  root.hidden = false;
  $("#sxTitle").innerHTML = "תוצאות עבור <bdi>" + esc(q) + "</bdi><small>" + ents.length + " תוצאות" + (tab !== "all" ? " ב" + TAB_LABEL[tab] : "") + "</small>";
  document.title = q + " - חיפוש באתר | מתי טסים";
  const types = Object.keys(counts);
  $("#sxSide").innerHTML = "<h2 class=\"sx-h\">סוג תוצאה</h2>" + (types.map(t => '<button type="button" class="sx-fo" data-ty="' + esc(t) + '" aria-pressed="' + typeFilter.has(t) + '"><i>' + (typeFilter.has(t) ? "✓" : "") + "</i>" + (TYPE_ICON[t] || "") + " " + esc(t) + "<em>" + counts[t] + "</em></button>").join("") || '<span style="color:var(--sx-ink2);font-size:14px">אין מה לסנן</span>') +
    '<div class="sx-sortbox"><h2 class="sx-h">מיון</h2>' + [["rel", "הכי רלוונטי"], ["az", "אלפביתי"]].map(([k, l]) => '<button type="button" class="sx-fo" data-sort="' + k + '" aria-pressed="' + (sort === k) + '"><i>' + (sort === k ? "✓" : "") + "</i>" + l + "</button>").join("") + "</div>";
  $("#sxChips").innerHTML = '<button type="button" data-ty="" aria-pressed="' + !typeFilter.size + '">הכול</button>' + types.map(t => '<button type="button" data-ty="' + esc(t) + '" aria-pressed="' + typeFilter.has(t) + '">' + (TYPE_ICON[t] || "") + " " + esc(t) + " " + counts[t] + "</button>").join("");
  const list = $("#sxList");
  if (!total) {
    list.innerHTML = '<div class="sx-none"><div class="sx-big" aria-hidden="true">🧭</div><b>לא מצאנו <bdi>' + esc(q) + '</bdi></b><p>נסו מילה אחרת, או שאלו אותי ישירות. אם משהו חסר באתר, אשמח לדעת.</p><a class="sx-wa" href="https://wa.me/' + (root.dataset.wa || "") + "?text=" + encodeURIComponent("חיפשתי באתר: " + q) + '" target="_blank" rel="noopener">שאלו אותי בוואטסאפ</a></div>';
    track("Search-NoResults", config.logQueries ? { tab, q: q.toLowerCase().slice(0, 40) } : { tab });
  } else {
    list.innerHTML = (pages.partial ? '<div class="sx-note">אין עמוד שמכיל את כל המילים. אלה העמודים הקרובים ביותר.</div>' : "") + ents.map((e, i) => {
      const subs = e.page.hits.slice(1).filter(h => h.heading && h.heading !== e.hit.heading).slice(0, 2);
      const loc = [e.place, e.sub].filter(Boolean).join(" · ");
      return '<article class="sx-rc" style="--i:' + i + '"><div class="sx-ph" ' + thumb(e) + ">" + (e.img ? "" : TYPE_ICON[e.type] || "") + '<span class="sx-tg">' + (TYPE_ICON[e.type] || "") + " " + esc(e.type) + '</span></div><div class="sx-rb">' +
        '<a class="sx-rti" href="' + e.url + '">' + mark(e.title, q) + "</a>" +
        (loc ? '<div class="sx-lc">' + (e.place || e.type === "מדריך יעד" ? PIN : "") + "<span>" + esc(loc) + "</span></div>" : "") +
        '<div class="sx-sn">' + makeSnippet(ms, e.doc.text, q, { length: 170 }).map(s => (s.hit ? "<mark>" + esc(s.t) + "</mark>" : esc(s.t))).join("") + "</div>" +
        (subs.length ? '<div class="sx-ch">' + subs.map(h => '<a href="' + e.page.url + (h.anchor ? "#" + h.anchor : "") + '">↳ ' + esc(h.heading) + "</a>").join("") + "</div>" : "") +
        '<div class="sx-rd">לקריאה ←</div></div></article>';
    }).join("");
  }
  if (scroll) track("Search", { tab, results: total });
  if (scroll) root.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "start" });
}
function setupResults() {
  const root = $("#sxResults"); if (!root) return;
  root.addEventListener("click", e => {
    const ty = e.target.closest("[data-ty]");
    if (ty) { const t = ty.dataset.ty; if (!t) typeFilter.clear(); else typeFilter.has(t) ? typeFilter.delete(t) : typeFilter.add(t); renderResults(currentQuery()); return; }
    const so = e.target.closest("[data-sort]"); if (so) { sort = so.dataset.sort; renderResults(currentQuery()); }
  });
  const p = new URLSearchParams(location.search);
  if (p.get("t")) setTab(p.get("t"));
  const q = (p.get("q") || "").trim();
  if (q) { renderResults(q).then(() => track("Search", { tab, results: -1, from: "url" })); }
  else { $("#sxTitle").innerHTML = "חיפוש באתר<small>הקלידו למעלה מה אתם מחפשים</small>"; $("#sxList").innerHTML = ""; }
}

// ---------- overlay (opened from the menu) ----------
let opener = null;
function openOverlay(btn) {
  const ov = $("#sxOverlay"); if (!ov) return;
  opener = btn || document.activeElement; ov.hidden = false; ov.classList.remove("is-closing");
  document.documentElement.style.overflow = "hidden";
  track("Search-Open");
  const b = bars.find(x => ov.contains(x.bar)); b?.input.focus();
}
function closeOverlay() {
  const ov = $("#sxOverlay"); if (!ov || ov.hidden) return;
  const done = () => { ov.hidden = true; ov.classList.remove("is-closing"); document.documentElement.style.overflow = ""; opener?.focus?.(); };
  if (RM) done(); else { ov.classList.add("is-closing"); setTimeout(done, 150); }
}
document.addEventListener("keydown", e => {
  const ov = $("#sxOverlay"); if (!ov || ov.hidden) return;
  if (e.key === "Escape") { e.preventDefault(); closeOverlay(); }
  else if (e.key === "Tab") {
    const f = $$("button, input, a[href], [tabindex='0']", ov).filter(x => x.offsetParent !== null && !x.disabled);
    const a = f[0], z = f.at(-1);
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
});
$("#sxOverlay")?.addEventListener("click", e => { if (e.target.closest("[data-sx-close]")) closeOverlay(); });

// ---------- popular-search chips on the home page ----------
document.addEventListener("click", e => {
  const b = e.target.closest("[data-sx-q]"); if (!b) return;
  const bar = bars.find(x => x.bar.closest("[data-sx-hero]")) ?? bars[0]; if (bar) bar.input.value = b.dataset.sxQ;
  submit(b.dataset.sxQ);
});

// ---------- start ----------
$$("[data-sx-bar]").forEach(setupBar);
setupResults();
export { openOverlay, closeOverlay, setTab, load };
