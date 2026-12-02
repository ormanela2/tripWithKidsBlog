/**
 * Hebrew rules for the site search. Plain JS on purpose: the build script (Node) and the browser import the same file,
 * so a word is treated identically when the index is built and when a visitor types.
 *
 * What it does:
 *  - normalize: removes niqqud, unifies quote marks (צ'כיה = צ׳כיה = צכיה, אחה"צ = אחהצ), hyphens, case.
 *  - variants(word): the word plus its likely base forms: without a prefix letter (בבנסקו -> בנסקו, והרכבל -> רכבל),
 *    without a plural / feminine ending (ילדים, ילדה -> ילד; עגלות, עגלה -> עגל), construct forms (עגלת -> עגל).
 *    Every variant is indexed, so a search for any form finds the others.
 *  - SYNONYMS: words parents use for the same thing (לינה = מלון, עגלה = טיולון ...). Used on the search side only.
 */

const NIQQUD = /[֑-ׇ]/g;
const QUOTES = /["'`´‘’‚“”„״׳]/g;
const DASHES = /[־‐-―-]/g; // maqaf, hyphens

export function normalize(s) {
  return String(s ?? "")
    .normalize("NFKC")
    .replace(NIQQUD, "")
    .replace(QUOTES, "")
    .replace(DASHES, " ")
    .toLowerCase();
}

/** Words / numbers: Hebrew and Latin letters, digits. */
export function tokenize(s) {
  return normalize(s).match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** Very common words that only add noise (search side and index side). */
export const STOPWORDS = new Set(
  "של את על עם או גם זה זו זאת אל מן הוא היא הם הן אני אנחנו אתם כל לא כי אם אבל יש אין מה איך איפה למה כמה מי מתי האם עוד רק כמו אצל בין לפי ללא בלי מאוד כאן שם ליד כדאי אפשר הכי איזה איזו צריך צריכים רוצה רוצים יכול יכולים ניתן לקחת".split(" "),
);

// Prefix letters (ו ה ב כ ל מ ש) alone or in the usual pairs (וה, שה, מה, בה, לה, כש, וב ...).
const PREFIXES = ["וכש", "ושה", "וב", "ול", "ומ", "וכ", "וה", "וש", "שה", "שב", "של", "שמ", "שכ", "מה", "בה", "לה", "כה", "כש", "ו", "ה", "ב", "כ", "ל", "מ", "ש"];
const SUFFIXES = ["ים", "ות", "ית", "ה", "ת", "י"];

const isHebrew = w => /^[א-ת]+$/.test(w);

/** All forms worth matching for one normalized word, original first. */
export function variants(word, isWord = () => true) {
  const out = new Set([word]);
  if (!isHebrew(word)) return [...out];
  const bases = new Set([word]);
  // 1. drop a prefix, up to two rounds (ל+וורשה, ו+ב+בנסקו), keeping at least 3 letters
  let layer = [word];
  for (let round = 0; round < 2; round++) {
    const next = [];
    for (const w of layer) for (const p of PREFIXES) if (w.startsWith(p) && w.length - p.length >= 3) { const r = w.slice(p.length); if (!bases.has(r) && isWord(r)) { bases.add(r); next.push(r); } }
    layer = next;
  }
  // 1b. "הים / בים / לים" -> "ים": one very common 2-letter word
  if (/^[הבל]ים$/.test(word) && isWord("ים")) bases.add("ים");
  // 2. drop a plural / feminine / construct ending from each base (keep at least 3 letters)
  for (const b of [...bases]) {
    for (const s of SUFFIXES) if (b.endsWith(s) && b.length - s.length >= 3) bases.add(b.slice(0, -s.length));
  }
  // 3. spelling variants: doubled vav / yod written either way (וורשה = ורשה, סלובנייה = סלובניה)
  for (const b of [...bases]) { const c = b.replace(/וו/g, "ו").replace(/יי/g, "י"); if (c.length >= 3) bases.add(c); }
  for (const b of bases) out.add(b);
  return [...out];
}

/** What gets stored in the index for a token: all its variants (stopwords and 1-letter tokens are skipped). */
export function processTerm(term, isWord) {
  const w = normalize(term);
  if (!w || STOPWORDS.has(w)) return null;
  if (w.length < 2 && !/\d/.test(w)) return null;
  return variants(w, isWord);
}

// ---- synonyms: groups of words that mean the same to a parent planning a trip ----
const GROUPS = [
  ["מלון", "מלונות", "לינה", "לישון", "אירוח", "מקום לינה", "אכסון", "צימר"],
  ["רכב", "מכונית", "אוטו", "רכב שכור", "השכרת רכב"],
  ["טיסה", "טיסות", "מטוס", "טסים"],
  ["שדה", "תעופה", "נמל", "שדות תעופה"],
  ["עגלה", "עגלת", "עגלות", "טיולון", "עגלת תינוק"],
  ["תינוק", "תינוקות", "פעוט", "פעוטות", "בייבי", "קטנים", "קטן"],
  ["בריכה", "בריכות", "שחייה", "שחיה", "לשחות"],
  ["מרחצאות", "ספא", "בריכות תרמיות", "מרחץ"],
  ["תקציב", "עלות", "מחיר", "עולה", "כסף", "יקר", "זול"],
  ["אינטרנט", "גלישה", "סים", "esim", "אסים", "סלולר", "דאטה"],
  ["מזג", "אקלים", "טמפרטורה", "תחזית", "גשם", "חם", "קר"],
  ["ציוד", "אריזה", "לארוז", "מזוודה", "רשימת ציוד"],
  ["אירוע", "אירועים", "פסטיבל", "פסטיבלים", "יריד", "שוק", "שווקים"],
  ["חג", "חגים", "חופשה", "פגרה"],
  ["אטרקציה", "אטרקציות", "פעילות", "פעילויות", "לעשות"],
  ["מסלול", "מסלולים", "לוז", "תוכנית", "יום יום"],
  ["תכנון", "חבילה", "חבילות", "ייעוץ", "יועץ"],
  ["אגרה", "אגרות", "ויניטה", "מדבקה", "כבישים", "כביש", "אגרת"],
  ["טירה", "טירות", "ארמון", "מבצר"],
  ["יעד", "יעדים", "לאן", "לטוס", "נטוס", "טסים", "מדינה"],
  ["תקנון", "תנאי", "שימוש", "פרטיות", "הצהרה"],
  ["נגישות", "נגיש", "נכים", "מוגבלות"],
  ["רכבל", "רכבלים", "גונדולה", "רכבת הרים"],
  ["מגלשה", "מגלשות", "מים"],
  ["ילד", "ילדים", "ילדה", "ילדות", "משפחה", "משפחות"],
  ["חול", "חוץ", "לארץ", "חוצלארץ", "חו״ל"],
  ["שירותים", "שירות", "שירותי", "חבילות", "מחירון"],
  ["החלפת", "החלפה", "המרת", "המרה", "מטבע", "כסף", "מזומן", "כספומט"],
  ["ביטול", "מבוטל", "לבטל", "מבטלים", "ביטולים", "מבטל", "החזר"],
  ["לשלם", "תשלום", "תשלומים", "אשראי", "ביט", "שילום", "משלמים"],
  ["ים", "חוף", "חופים", "שפת הים", "נופש"],
  ["חנוכה", "חנוכיה", "סופגניות"],
  ["חיות", "גן חיות", "ספארי", "בעלי חיים"],
  ["הנחה", "הנחות", "קופון", "קוד", "כרטיס הנחה"],
  ["טיול", "טיולים", "נסיעה", "חופשה"],
];
const SYN = new Map();
for (const g of GROUPS) {
  const toks = g.map(x => tokenize(x).join(" "));
  for (const t of toks) {
    if (t.includes(" ")) continue; // single words only: multi-word entries are matched as a phrase by their words
    const set = SYN.get(t) ?? new Set();
    for (const o of toks) if (o !== t && !o.includes(" ")) set.add(o);
    SYN.set(t, set);
  }
}

/** Extra words to try for a normalized query word. */
export function synonymsOf(word, isWord) {
  const out = new Set();
  for (const v of variants(word, isWord)) for (const s of SYN.get(v) ?? []) out.add(s);
  return [...out];
}

/**
 * A query as nested MiniSearch queries: every typed word must match (AND), and each word may match any of its
 * variants or synonyms (OR). `loose: true` relaxes AND to OR (used when nothing matched).
 * Variants of the typed word are exact; synonyms are listed separately so they can be down-weighted.
 */
export function buildQuery(text, { loose = false, synonyms = true, isWord } = {}) {
  const words = tokenize(text).filter(w => !STOPWORDS.has(w) && (w.length > 1 || /\d/.test(w)));
  const parts = words.map(w => {
    const own = variants(w, isWord);
    const syn = synonyms ? synonymsOf(w, isWord).flatMap(s => variants(s, isWord)) : [];
    return { own, syn };
  });
  return { words, parts, combineWith: loose ? "OR" : "AND" };
}
