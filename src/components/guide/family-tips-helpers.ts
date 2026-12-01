/** Shared by FamilyTips.astro and the day tags in StructuredGuide.astro. */

/** First letter shown in the avatar: "משפחת לוי" -> "ל", "דנה" -> "ד". */
export const initial = (family: string) => (family.replace(/^משפחת\s*/, "").trim()[0] ?? "?");

/** A stable soft colour per family (hue 0-359), so the same family always gets the same avatar. */
export function hue(family: string): number {
  let h = 0;
  for (const ch of family) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

/** "ילדים בגילאי 5 ו-9" / "ילד/ה בגיל 4" for screen readers and plain text. */
export const agesLine = (ages: number[]) =>
  ages.length === 0 ? "" : ages.length === 1 ? `ילד/ה בגיל ${ages[0]}` : `ילדים בגילאי ${ages.slice(0, -1).join(", ")} ו-${ages.at(-1)}`;
