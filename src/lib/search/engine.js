/**
 * Site search engine: MiniSearch + the Hebrew rules (hebrew.js). Runs in the browser; the build script and the tests
 * run the very same code. Documents come from dist/search-docs.json (see scripts/build-search-index.mjs).
 *
 * Doc: { id, url, anchor, page, title, heading, type, kw, text }
 *   one doc per section of a page (or one record: an event, an attraction, a good-to-know card).
 */
import MiniSearch from "minisearch";
import { normalize, tokenize, processTerm, buildQuery, variants, STOPWORDS } from "./hebrew.js";

export function createIndex(docs) {
  // The words that really occur on the site: a prefix is only stripped when what is left is one of them.
  const vocab = new Set();
  for (const d of docs) for (const f of [d.title, d.heading, d.kw, d.text]) for (const t of tokenize(f ?? "")) vocab.add(t);
  const isWord = w => vocab.has(w);
  const ms = new MiniSearch({
    fields: ["title", "heading", "kw", "text"],
    idField: "id",
    tokenize,
    processTerm: t => processTerm(t, isWord),
    searchOptions: { boost: { title: 4, heading: 3, kw: 3, text: 1 } },
  });
  ms.addAll(docs);
  ms.docs = new Map(docs.map(d => [d.id, d]));
  ms.isWord = isWord;
  return ms;
}

/** Typo candidates for a word: adjacent letters swapped (בנקסו -> בנסקו) - the commonest typing slip. */
function swaps(w) {
  const out = [];
  for (let i = 0; i < w.length - 1; i++) if (w[i] !== w[i + 1]) out.push(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2));
  return out;
}

const SEARCH_BASE = { boost: { title: 4, heading: 3, kw: 3, text: 1 }, processTerm: t => normalize(t), tokenize: s => [s] };

/** One OR query over every word, its variants, synonyms and (optionally) typo candidates. leafPart: leaf string -> which typed word it serves. */
function run(ms, q, { fuzzy }) {
  const typed = new Set(q.words);
  const own = new Set(q.parts.flatMap(p => p.own));
  const leafPart = new Map();
  const synLeaf = new Set(q.parts.flatMap(p => p.syn).filter(s => !own.has(s)));
  const queries = q.parts.map((p, i) => {
    const typos = fuzzy && p.own[0].length >= 4 ? swaps(p.own[0]) : []; // only the word as typed, never a derived stem
    typos.forEach(t => own.add(t));
    const leaves = [...new Set([...p.own, ...typos, ...p.syn])];
    for (const l of leaves) { const s = leafPart.get(l) ?? new Set(); s.add(i); leafPart.set(l, s); }
    return { combineWith: "OR", queries: leaves };
  });
  const res = ms.search({ combineWith: "OR", queries }, {
    ...SEARCH_BASE,
    // prefix ("בנס" -> בנסקו) only for what the visitor actually typed; derived stems must match exactly
    prefix: term => term.length >= 3 && typed.has(term),
    fuzzy: fuzzy ? term => (term.length >= 6 ? 0.17 : false) : false,
    boostTerm: term => (own.has(term) ? 1 : 0.35), // a synonym counts less than the word the visitor typed
  });
  return { res, leafPart, synLeaf };
}

/** Groups doc results by page; a page "covers" a typed word if any of its sections matched it (or a variant/synonym). */
function groupPages(ms, res, leafPart, n, synLeaf = new Set()) {
  const byPage = new Map();
  for (const r of res.sort((a, b) => b.score - a.score)) {
    const d = ms.docs.get(r.id);
    const g = byPage.get(d.page) ?? { page: d.page, url: d.url, title: d.title, type: d.type, best: 0, rest: 0, covered: new Set(), coveredOwn: new Set(), hits: [] };
    for (const t of r.queryTerms ?? []) for (const i of leafPart.get(t) ?? []) { g.covered.add(i); if (!synLeaf.has(t)) g.coveredOwn.add(i); }
    if (g.hits.length === 0) g.best = r.score; else g.rest += r.score;
    g.hits.push({ id: d.id, anchor: d.anchor, heading: d.heading, score: r.score, terms: r.queryTerms ?? [] });
    byPage.set(d.page, g);
  }
  return [...byPage.values()].map(g => ({ ...g, coverage: g.covered.size / n, score: (g.best + g.rest * 0.15) * Math.pow(g.covered.size / n, 1.5) }));
}

/**
 * Returns pages, best first: [{ page, url, title, type, score, coverage, hits: [{ id, anchor, heading, score, terms }] }]
 * Soft AND: a page needs most of the typed words somewhere on it (all of them for 1-2 words, ~60% for longer questions),
 * and pages that match more of the words rank higher. Typo tolerance (swapped letters, 1 edit on long words) is added
 * only when no page matched every word. If nothing qualifies, rare matched words give "partial" results.
 * `results.partial` is true when the pages do not contain every typed word.
 */
export function search(ms, text, { limit = 12 } = {}) {
  const q = buildQuery(text, { isWord: ms.isWord });
  const n = q.parts.length;
  if (!n) { const r = []; r.partial = false; return r; }
  const need = n <= 2 ? n : Math.ceil(n * 0.6);
  let { res, leafPart, synLeaf } = run(ms, q, { fuzzy: false });
  let pages = groupPages(ms, res, leafPart, n, synLeaf);
  if (!pages.some(p => p.covered.size === n)) {
    const second = run(ms, q, { fuzzy: true });
    const seen = new Map(res.map(r => [r.id, r]));
    for (const r of second.res) if (!seen.has(r.id)) seen.set(r.id, { ...r, score: r.score * 0.6 });
    for (const [k, v] of second.leafPart) { const s = leafPart.get(k) ?? new Set(); v.forEach(i => s.add(i)); leafPart.set(k, s); }
    second.synLeaf.forEach(s => synLeaf.add(s));
    pages = groupPages(ms, [...seen.values()], leafPart, n, synLeaf);
  }
  let out = pages.filter(p => p.covered.size >= need);
  let partial = out.length > 0 && !out.some(p => p.covered.size === n);
  if (out.length === 0) {
    // nothing has enough of the words: offer pages for the words that are rare on this site (a common word like "טיול" says nothing)
    const perPart = Array.from({ length: n }, (_, i) => pages.filter(p => p.coveredOwn.has(i)).length);
    const rare = new Set(perPart.map((c, i) => (c > 0 && c <= 14 ? i : -1)).filter(i => i >= 0));
    out = pages.filter(p => [...p.coveredOwn].some(i => rare.has(i)));
    partial = out.length > 0;
  }
  out.sort((a, b) => b.score - a.score);
  const result = out.slice(0, limit);
  result.partial = partial;
  return result;
}

/** A short excerpt of `text` around the first matched words: [{ t: "…", hit: false|true }, …]. */
export function makeSnippet(ms, text, queryText, { length = 150 } = {}) {
  const want = new Set(buildQuery(queryText, { isWord: ms.isWord }).parts.flatMap(p => p.own));
  const toks = [...String(text).matchAll(/[\p{L}\p{N}]+/gu)];
  const isHit = m => variants(normalize(m[0]), ms.isWord).some(v => want.has(v));
  const first = toks.find(isHit);
  const start = first ? Math.max(0, first.index - Math.floor(length / 3)) : 0;
  let from = start;
  if (from > 0) { const sp = text.indexOf(" ", from); if (sp > -1 && sp - from < 20) from = sp + 1; }
  const to = Math.min(text.length, from + length);
  const win = text.slice(from, to);
  const out = [];
  let last = 0;
  for (const m of toks) {
    if (m.index < from || m.index + m[0].length > to) continue;
    if (!isHit(m)) continue;
    const a = m.index - from;
    if (a > last) out.push({ t: win.slice(last, a), hit: false });
    out.push({ t: m[0], hit: true });
    last = a + m[0].length;
  }
  if (last < win.length) out.push({ t: win.slice(last), hit: false });
  if (from > 0) out.unshift({ t: "…", hit: false });
  if (to < text.length) out.push({ t: "…", hit: false });
  return out;
}
