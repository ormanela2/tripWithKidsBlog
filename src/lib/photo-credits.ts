/**
 * Credit lines for Wikimedia Commons photos, read from the guides' own content files (the guide that shows the photo
 * records its author and licence). Used where a photo appears outside its guide (home page, search).
 * creditFor("slovenia-day4.jpg") -> { author, license, url } | null
 */
import { readFileSync, readdirSync } from "node:fs";
import { parse } from "yaml";

type Credit = { author: string; license: string; url?: string };
let map: Map<string, Credit> | null = null;

function load(): Map<string, Credit> {
  const m = new Map<string, Credit>();
  const dir = "src/content/guides";
  for (const f of readdirSync(dir).filter(f => f.endsWith(".md"))) {
    const raw = readFileSync(`${dir}/${f}`, "utf8").replace(/\r\n/g, "\n");
    const fm = raw.match(/^---\n([\s\S]*?)\n---/);
    if (!fm) continue;
    const g = parse(fm[1]);
    const photos = [g.hero?.photo, g.hero, ...(g.days ?? []).map((d: any) => d.photo)].filter(Boolean);
    for (const p of photos) {
      const img: string | undefined = p.image ?? p.src;
      if (img && p.credit?.author) m.set(String(img).split("/").pop()!, { author: p.credit.author, license: p.credit.license, url: p.credit.url });
    }
  }
  return m;
}
export const creditFor = (file: string): Credit | null => (map ??= load()).get(file) ?? null;
