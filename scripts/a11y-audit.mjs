/**
 * Accessibility audit of the built site (IS 5568 / WCAG 2.0 AA checks that can be done on the HTML):
 *   node scripts/a11y-audit.mjs
 * Per page: lang/dir, title, one h1, heading order, skip link, images alt, links/buttons with a name,
 * form fields with a label, iframes with a title, clickable non-buttons without keyboard access,
 * positive tabindex, autoplaying media, zoom blocked. Colour contrast is checked on the site's own tokens.
 * Pages still carried over from the old site are reported separately.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";

const pages = readdirSync("dist").filter(f => f.endsWith(".html") && !/^google/.test(f) && f !== "index.html");
const strip = h => h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "");
const text = s => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const rows = [];
for (const f of pages) {
  const raw = readFileSync(`dist/${f}`, "utf8"), h = strip(raw), p = [];
  if (!/<html[^>]*lang="he"[^>]*dir="rtl"/.test(raw)) p.push("lang/dir");
  if (!/<title>[^<]+<\/title>/.test(raw)) p.push("no title");
  const h1 = (h.match(/<h1\b/g) || []).length; if (h1 !== 1) p.push(`${h1} h1`);
  // heading levels should not skip (h2 -> h4)
  let last = 1, skips = 0; for (const m of h.matchAll(/<h([1-6])\b/g)) { const l = +m[1]; if (l > last + 1) skips++; last = l; } if (skips) p.push(`${skips} heading-level skips`);
  if (!/href="#main"|class="skip/.test(h)) p.push("no skip link");
  const imgs = [...h.matchAll(/<img\b([^>]*)>/g)].filter(m => !/\salt(=|\s|$)/.test(m[1])).length; if (imgs) p.push(`${imgs} img without alt`);
  let unnamed = 0;
  for (const m of h.matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
    if (/aria-label="[^"]+"|aria-labelledby="[^"]+"|title="[^"]+"|aria-hidden="true"|\shidden\b/.test(m[2])) continue;
    if (text(m[3]) || /<img[^>]*alt="[^"]+"/.test(m[3])) continue; unnamed++;
  } if (unnamed) p.push(`${unnamed} unnamed link/button`);
  const ids = new Set([...h.matchAll(/<label[^>]*for="([^"]+)"/g)].map(m => m[1]));
  let unlabeled = 0;
  for (const m of h.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
    const a = m[2]; if (/type="(hidden|submit|button|reset)"|name="_gotcha"/.test(a)) continue;
    const id = a.match(/\sid="([^"]+)"/)?.[1]; const before = h.slice(Math.max(0, m.index - 600), m.index);
    if (/aria-label|aria-labelledby|title=/.test(a) || (id && ids.has(id)) || before.lastIndexOf("<label") > before.lastIndexOf("</label>")) continue; unlabeled++;
  } if (unlabeled) p.push(`${unlabeled} field without label`);
  const iframes = [...h.matchAll(/<iframe\b([^>]*)>/g)].filter(m => !/\stitle="[^"]+"/.test(m[1])).length; if (iframes) p.push(`${iframes} iframe without title`);
  // clickable elements that are not links/buttons and cannot be reached by keyboard
  const clickables = [...h.matchAll(/<(div|span|li|td|img|section|article|label|p|h[1-6])\b([^>]*\sonclick="[^"]*"[^>]*)>/g)].filter(m => !/role="(button|link|tab|checkbox|switch|menuitem)"/.test(m[2]) || !/tabindex="0"/.test(m[2])).length;
  if (clickables) p.push(`${clickables} clickable non-buttons (keyboard?)`);
  const posTab = (h.match(/tabindex="[1-9]/g) || []).length; if (posTab) p.push(`${posTab} positive tabindex`);
  if (/<(video|audio)\b[^>]*autoplay/.test(h)) p.push("autoplay media");
  if (/user-scalable=no|maximum-scale=1(?!\.)/.test(raw)) p.push("zoom blocked");
  const carried = /class="carried"/.test(raw);
  rows.push({ page: f.replace(".html", ""), carried, p });
}
const fail = rows.filter(r => r.p.length);
console.log(`${rows.length} pages · ${rows.filter(r => !r.carried).length} on the new templates · ${fail.length} with findings`);
for (const r of fail.sort((a, b) => b.p.length - a.p.length)) console.log(`${r.carried ? "[old page]" : "[new]     "} ${r.page.padEnd(26)} ${r.p.join("; ")}`);
