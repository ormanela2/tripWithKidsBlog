# Events agent for calendar.html: plan

**Goal:** an agent that keeps the events calendar full and up to date. It searches for real events in every place the calendar covers, drafts them in the calendar's format, and the owner approves before anything goes live.

## Today (29 Nov 2026)
- `calendar.html` has **127 events hard-coded in a script** (`src/carried/calendar/scripts.json`, `var EVENTS = [...]`), all in 2026.
- **Countries:** England 19, Austria 18, Slovakia 17, Czechia 16, Hungary 15, Greece 15, Poland 12, Romania 11, Slovenia 4.
- **Types:** festival 50, holiday 49, kids 20, market 8.
- **Fields per event:** country, flag, city, title, type, start/end date, description, tip, url.
- Only a few events have a source link, nothing records where a fact came from, and 2027 is empty.

## How it will work

```
 sources (official sites, tourism boards, holiday API)
        │
 1. events-researcher (agent) ──► src/data/events.staging.json   (drafts only)
        │
 2. events-verifier (agent) ───► re-checks every draft + every live event
        │
 3. owner review page (approve / reject / edit per event)
        │
 4. script merges approved ──► src/data/events.json ──► branch ──► "מאשר" ──► live
```

### Step 0: move the data out of the code (one-time, no visible change)
- Move the 127 events into `src/data/events.json` with a schema that the build checks.
- The calendar page reads that file instead of the inline list. The page looks and works exactly as today.
- **New fields per event:**
  - `id`: stable, e.g. `hu-budapest-sziget-2027`
  - `start` / `end`: ISO dates
  - `ages`: optional
  - `source`: `{ url, kind: official | tourism-board | holiday-api, fetchedAt, evidence }`, where evidence is a short quote from the page that shows the date
  - `status`: published or past
- Past events drop off automatically at build time.

### Step 1: researcher agent (`.claude/agents/events-researcher.md`)
- **Input:** the list of places, which is every city already in the calendar plus every base in the guides (Zakopane, Lipno, Liptov, Salzburgerland, Bled, Brasov…), and a time window (default: the next 12 months).
- **Search order per place:**
  1. Official event or organiser pages.
  2. National and city tourism boards: VisitBritain, austria.info, wien.info, visitbudapest, slovakia.travel, czechtourism, poland.travel, romania.travel, slovenia.info, visitgreece.
  3. **Public holidays:** a free public-holiday API (Nager.Date, no key).
- **What it writes:** drafts in the same format.
  - The description and the family tip are in **its own Hebrew wording**, never copied.
  - Each draft carries its source link and the quote that proves the date.
  - It flags whether the event suits kids.
- **Rules:**
  - No event without a source page that shows the date.
  - No ratings, reviews or photos from commercial sites.
  - Duplicates are skipped.
  - It respects each site's robots.txt and rate limits.
- **Where it writes:** `events.staging.json` only. It never touches the live file.

### Step 2: verifier agent (`.claude/agents/events-verifier.md`)
- Opens every source again, independently, and checks that the title and dates really appear there.
- Flags:
  - date conflicts
  - cancellations
  - "date to be announced"
  - a dead link
  - an aggregator or reseller page used instead of the official one
- Re-checks the **live** events too, because dates move and events get cancelled.

### Step 3: owner review
- A private review page (like the QA checklist), one card per proposed event:
  - title, city, dates, description and tip
  - the source link
  - the verifier's verdict
  - buttons: ✅ approve, ❌ reject, ✏️ fix the text
- Changes to live events (new dates, cancellations) appear in the same place.

### Step 4: publish
- A script merges approved events into `events.json` on the review branch and builds.
- After "מאשר", it merges to `main` and the site deploys as usual.

### Running it
- **On demand:** a command such as `/update-events`, optionally for one country or month.
- **Automatic:** a monthly scheduled cloud run that prepares the drafts and the review page, then notifies the owner. Nothing goes live without approval.

## Decisions for the owner
1. **Time window:** the next 6 or 12 months?
2. **Places:** only the 9 countries in the calendar today, or also every guide destination?
3. **Which kinds:** keep the 4 types, or add new ones (e.g. "school holidays abroad", "Christmas markets" as their own type)?
4. **How many:** a cap per city per month, so the calendar stays useful rather than crowded?
5. **Ticket links:** where an official ticket partner exists (e.g. the Ticketmaster affiliate already on the site), add it, marked as a partner link?

## Effort
- **Step 0 (data file + schema):** about half a day. Low risk; the page looks the same.
- **Steps 1–2 (two agents + checks):** about a day, plus one trial run on one country (suggest Hungary) to tune quality.
- **Step 3 (review page) and step 4 (merge script):** about half a day.
- **Monthly schedule:** after two good manual runs.

## Owner decisions (29 Nov 2026) and what is built
- **Decisions:** 4 months ahead; the same 9 countries; the same 4 types; no ticket partner links for now. Prove it works first, then extend.
- **Added: a Hebrew proofreader agent** that checks spelling, grammar, agreement, punctuation, consistent place names and the site's voice. It only suggests fixes, and the owner accepts each one.
- **Built:**
  - `src/data/events.json` + `src/data/events.ts`: the schema is checked at build, and the page gets the list at build time. The 127 events are identical to before.
  - `scripts/events.mjs`: status, holidays (Nager.Date), check, merge.
  - `.claude/agents/events-researcher.md`, `events-verifier.md`, `hebrew-proofreader.md`.
  - `.claude/commands/update-events.md`: the full run, which stops for owner review before anything merges.
- **First coverage check:** only 5 live events fall in the window (Dec 2026 to Mar 2027), and there are 62 public holidays in the window across the 9 countries.

## First full run (29-30 Nov 2026) ✅ live
- **Hungary trial:** 14 drafts, 9 approved. Owner rejected small-town markets; the researcher now follows that rule.
- **8 more countries:** 92 drafts, verified 72 ok / 18 fix / 2 reject, with 51 Hebrew suggestions. 87 approved with all fixes and corrections. The Warsaw lights were left out (unconfirmed). The London fireworks were kept by owner override.
- **Corrected live events:** Vörösmarty, Vienna Rathausplatz, Prague Old Town Square, Kraków, and Romania National Day (location).
- **Result:** 223 events in the calendar, 101 of them in Dec 2026 to Mar 2027 (was 5).
- **Next run:** early January 2027, for the window to early May. Re-check the Patras carnival, Chinese New Year London, Budapest/Brașov markets and Easter markets, which had no official dates yet.
