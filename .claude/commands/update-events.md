---
description: Update the events calendar (calendar.html) for the next 4 months - research, verify, proofread, owner review, then merge
argument-hint: "[country ids, comma-separated; default all 9]"
---

Update the events calendar for: $ARGUMENTS (empty = all 9 countries: england, hungary, austria, slovakia, greece, czechia, poland, romania, slovenia).

Rules: nothing reaches `src/data/events.json` without the owner's approval on the review page. Work on the review branch (`w16-guides` or a new branch), never on `main`.

1. **Scope**: `node scripts/events.mjs status` (writes events-pipeline/scope.json) and `node scripts/events.mjs holidays` (writes events-pipeline/holidays.json). Report the coverage table.
2. **Research**: run the `events-researcher` agent once per country (up to 3 at a time), each writing `events-pipeline/staging-<country>.json`. Then merge all of them into `events-pipeline/staging.json` as `{ "window": ..., "drafts": [...] }` and run `node scripts/events.mjs check`; send drafts that fail the check back to the researcher or drop them (say which).
3. **Verify**: run the `events-verifier` agent on staging.json -> events-pipeline/verification.json.
4. **Proofread**: run the `hebrew-proofreader` agent on staging.json -> events-pipeline/proofread.json.
5. **Review page**: publish (or update) the owner's review artifact. One card per draft: Hebrew title, city, type, dates, description, tip, source link + evidence quote, the verifier's verdict and issues, the proofreader's suggestions (each with "accept"). Buttons per draft: approve / reject / edit text. A second section lists live events the verifier flagged (changed / cancelled). Decisions are saved in the artifact's database so Claude can read them.
6. **Stop and tell the owner** the review page link and the counts (drafts per country/type, verdicts, proofreading suggestions).
7. **After the owner says they finished**: read the decisions, write them to `events-pipeline/decisions.json` as `{ "approved": [ { "key": "...", "edits": { "description": "..." } } ] }` (accepted proofreading suggestions and the owner's own edits go in `edits`), run `node scripts/events.mjs merge events-pipeline/decisions.json`, apply approved changes to live events by hand (with their sources), `npm run build`, check calendar.html, commit and push the branch, and give the owner the preview link. Merge to `main` only after the owner says "מאשר".
