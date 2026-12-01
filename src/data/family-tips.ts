/**
 * "משפחות שטסו ממליצות": tips from families, shown on each guide (FamilyTips.astro).
 *
 * How a tip gets here: a family sends it from the guide (Formspree, subject "טיפ ממשפחה: <guide>"),
 * the owner reads it, and only approved tips are added below - with the family's consent (they tick it in the form).
 * Publish first name / family name and the kids' ages only: never a full surname, photo or contact detail.
 * Fix spelling if needed, but keep the family's words and meaning. Facts in a tip (prices, hours) are the family's
 * experience: if one is wrong or risky, leave it out or add a reply.
 *
 * Keys are guide ids (the file name in src/content/guides). The build checks every tip (see checkTips).
 */
export const TIP_TOPICS = {
  attr: "🎢 אטרקציות",
  small: "🧸 עם קטנים",
  money: "💰 חיסכון",
  nature: "🌲 טבע",
  food: "🍽️ אוכל",
  drive: "🚗 נסיעות",
  stay: "🛏️ לינה",
  trick: "💡 טריק שימושי",
} as const;
export type TipTopic = keyof typeof TIP_TOPICS;

export interface FamilyTip {
  /** Stable id, e.g. "bg-2027-03-levi". */
  id: string;
  /** As the family signed: "משפחת לוי" or a first name. */
  family: string;
  /** When they travelled, as shown: "אוגוסט 2026". */
  when: string;
  /** Same, for sorting: "2026-08". */
  month: string;
  ages: number[];
  /** Day number in the guide's route; leave out for a general tip. */
  day?: number;
  topics: TipTopic[];
  /** What the kids loved most (optional, short). */
  loved?: string;
  tip: string;
  /** The owner's reply, shown under the tip (optional). */
  reply?: string;
  /** Shown first and large ("מומלץ"). */
  featured?: boolean;
  /** Date the owner approved it (YYYY-MM-DD). */
  approved: string;
}

export const familyTips: Record<string, FamilyTip[]> = {
  // bulgaria: [ { id: "bg-...", family: "...", when: "אוגוסט 2026", month: "2026-08", ages: [5, 9], day: 3, topics: ["attr"], tip: "...", approved: "2027-01-10" } ],
};

/** Build-time check: a broken tip fails the build with a clear message instead of a broken page. */
export function checkTips(guide: string, dayCount: number): FamilyTip[] {
  const list = familyTips[guide] ?? [];
  const ids = new Set<string>();
  for (const t of list) {
    const where = `family-tips.ts → ${guide} → ${t.id || "(no id)"}`;
    if (!t.id || ids.has(t.id)) throw new Error(`${where}: missing or duplicate id`);
    ids.add(t.id);
    if (!t.family?.trim() || !t.tip?.trim() || !t.when?.trim()) throw new Error(`${where}: family, when and tip are required`);
    if (!/^\d{4}-\d{2}$/.test(t.month)) throw new Error(`${where}: month must look like 2026-08`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t.approved)) throw new Error(`${where}: approved must be a date (YYYY-MM-DD)`);
    if (t.day !== undefined && (t.day < 1 || t.day > dayCount)) throw new Error(`${where}: day ${t.day} is not in this guide (1-${dayCount})`);
    if (t.ages.some(a => a < 0 || a > 18)) throw new Error(`${where}: ages must be 0-18`);
    for (const k of t.topics) if (!(k in TIP_TOPICS)) throw new Error(`${where}: unknown topic "${k}"`);
    if (/@|\b05\d[-\s]?\d{3}/.test(t.tip + (t.reply ?? ""))) throw new Error(`${where}: looks like contact details - remove them`);
  }
  return list;
}
