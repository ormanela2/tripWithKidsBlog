/**
 * Events calendar data (calendar.html). Source of truth: src/data/events.json.
 * Checked at build time: a broken or incomplete event stops the build instead of reaching the site.
 * New events come from the events agents (.claude/agents/events-*.md) and go live only after the owner approves them.
 */
import { z } from "zod";
import raw from "./events.json";

export const EVENT_COUNTRIES = ["england", "hungary", "austria", "slovakia", "greece", "czechia", "poland", "romania", "slovenia", "bulgaria"] as const;
export const COUNTRY_CODE: Record<(typeof EVENT_COUNTRIES)[number], string> = { england: "GB", hungary: "HU", austria: "AT", slovakia: "SK", greece: "GR", czechia: "CZ", poland: "PL", romania: "RO", slovenia: "SI", bulgaria: "BG" };
export const EVENT_TYPES = ["festival", "holiday", "kids", "market"] as const;
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = z.string().trim().min(1);

export const eventSchema = z.object({
  /** Running number, kept stable: the page links to events by it. */
  id: z.number().int().positive(),
  /** Stable readable key: country-city-title-year. Used to spot duplicates. */
  key: text,
  country: z.enum(EVENT_COUNTRIES),
  flag: text,
  city: text,
  title: text,
  type: z.enum(EVENT_TYPES),
  start: isoDate,
  end: isoDate,
  description: text,
  /** Always shown in the event card. */
  tip: text,
  /** Shops on public holidays, e.g. "🔴 רוב החנויות סגורות". */
  stores: text.nullable(),
  /** Official page of the event (shown to visitors). */
  url: z.url().nullable(),
  /** Where the facts came from (filled by the agents; null for events written by hand before them). */
  source: z.object({
    url: z.url(),
    kind: z.enum(["official", "tourism-board", "holiday-api"]),
    fetchedAt: isoDate,
    /** Short quote from the page that shows the date. */
    evidence: text,
    verifiedAt: isoDate.optional(),
  }).nullable(),
}).refine(e => e.end >= e.start, { message: "end before start" });

const file = z.object({ schemaVersion: z.literal(1), updated: isoDate, events: z.array(eventSchema) }).superRefine((f, ctx) => {
  const ids = new Set<number>(), keys = new Set<string>();
  for (const e of f.events) {
    if (ids.has(e.id)) ctx.addIssue({ code: "custom", message: `duplicate id ${e.id}` });
    if (keys.has(e.key)) ctx.addIssue({ code: "custom", message: `duplicate key ${e.key}` });
    ids.add(e.id); keys.add(e.key);
  }
});

const parsed = file.safeParse(raw);
if (!parsed.success) throw new Error(`src/data/events.json is not valid:\n${parsed.error.issues.map(i => `- ${i.path.join(".")}: ${i.message}`).join("\n")}`);
export const events = parsed.data.events;

/** The list as a script-safe JSON literal (for the calendar page's own script). */
export const eventsJson = JSON.stringify(events).split("<").join("\\u003c");
