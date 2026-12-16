# Rebuilt home builders: acceptance review, 16 Dec 2026 (evening)

Lead review at `d2f50f82`, of the five builders Devin sent as "ready for acceptance" (`1a3094b7`, `15c2a0ea`). Read-only. Two independent reviewers traced each field from the service to the view model. The lead then confirmed the findings marked "confirmed" in the code (lines cited). Tests as written pass: web `rebuilt-homes` 13 of 13 (8 and 5); platform `src/lib/dashboard` 68 of 68, 2 of them for the rebuilt home.

The earlier defects are fixed:
- the special-education 8–30 day band (now Due30 − Due7, total = overdue + Due120, an inconsistent window is unavailable);
- the sponsor field names (`seats.bought`, `activitySuppressionReason`; absent `economics` is "not configured");
- the platform sponsor double count (the bar uses `tc.sponsor`);
- fallbacks to a preview list or to sessions;
- the five dead links in the customer homes.

No fabricated zero was found.

| Builder | Verdict |
| --- | --- |
| Special education (`sped-home.ts`) | **Accepted for Codex to build against**, with two fixes that do not change its shape (below) |
| School (`school-home.ts`) | Not yet |
| District (`district-home.ts`) | Not yet |
| Sponsor (`sponsor-home.ts`) | Not yet |
| Platform (`apps/platform-admin/src/lib/dashboard/rebuilt-home.ts`) | Not yet |

## Shared, all four customer builders

- **"Not read" and "failed" are the same.** `shared.ts:130`: `toDashboardValue(undefined)` returns `unavailable`. A source that was never requested reads as a failure. It must be "not read" (`not_configured`), as E4 required.
- **Panels lose their read state.** The trend, class-health and other panels drop the source's state. An unavailable, not-requested or permission-limited source draws the same empty rows as a successful empty read. Give each panel the source state and reason.

## Special education: accepted, two fixes owed

1. Use the shared not-read fix above. Today "Active interventions" and "Active parent consents" read as failed when not requested.
2. The overdue count covers the last 365 days only (`school-overview.ts`); the label and the attention text must say so. A queue row due in under a day (`Math.round` in `daysUntilReview`) shows "Due in 0 days" while the KPI counts it as overdue, so use the same boundary. The attention items must also respect `inconsistentWindow`.

## School: not yet

1. **Confirmed. "This term" labels a 30-day fallback** (`school-home.ts:72-85`). When no current term exists, the service resolves the period to its fallback `TERM_WINDOW_DAYS = 30` (`school-overview.ts:39,222-227`) with `no_term_calendar`. The builder ignores `bag.periodResolution` and prints "This term (30 days, UTC)". It should print "Last 30 days (UTC)" with a note that no term was found. This is the usual case for a school with no calendar.
2. A class with `status: "no_data"` gets the tone "On track" (`:241`). It needs a no-data tone.
3. "Below mastery target" (`:280-287`) also counts classes judged on completion when mastery is null (`school-overview.ts:908`). Word it for both, or count only classes judged on mastery.
4. The earlier window was read but empty (`previousWindowState: "ok"`, rate null), yet it is labelled "not included in this read" (`:141,169`). Use `missing_earlier_window`.
5. Tests:
   - add an unresolved term, a no-data class, and an earlier window that was read and empty;
   - take the earlier-window fields from `bag.lessonActivity`, as `sources/school.ts` projects them;
   - drop the impossible fixture (an ok envelope with `windows: null`, which `validSchoolData` turns into `contract_mismatch`).

## District: not yet

1. **The period label can name a window other than the one measured** (`district-home.ts:63-65`). When the trend source is unavailable, the label falls back to 7/30/90 from the period name, while `newInPeriod` was measured over `bag.periodResolution.windowDays` (e.g. a 120-day term labelled "Last 90 days"). Take the window from `periodResolution`.
2. **Confirmed. "Upcoming IEP reviews" includes overdue ones.** The service counts `review_date` from 365 days back to 120 days ahead (`district-overview-read.ts:245-246,554-555`). The attention item says "N plan reviews due" with no window (`district-home.ts:252-260`). State the window; do not call overdue reviews upcoming.
3. **The "compliance not configured" item can never appear** (`:273`). The service sends envelope `not_configured`, and `project()` (`sources/district.ts:116-128`) drops data for that state, so `data.state` is never read. The test invents `state: "configured"` on an ok envelope. Read the envelope state.
4. Tests: the `learners` fixture leaves out `newInPeriod`, `previousNewInPeriod` and `previousWindow`, which the service always returns, so the real path is untested. Add term and year labels and the special-education attention item.
5. Notes, not blocking:
   - `sources/district.ts:163` never asks for activity, so "Active learners" is always "not read" in production. That is honest, but say so in the report.
   - `learnerActivity ?? bag.learners.data` (`:70`) replaces the whole object.

## Sponsor: not yet

1. **Confirmed. The pair reason has no sentence, and the sentences are not attached.** `buildSponsorDashboard` emits `small_cell_pair_lt_5` for the pair rule (`sponsor-vouchers.ts:90-95`). The copy map has `pair_lt_5` and no `small_cell_pair_lt_5` (`sponsor-home.ts:79-87`). The map is passed as a whole table, and no withheld value carries its own reason word, so every withheld figure renders one generic sentence. Each value must carry its service reason word and its own sentence.
2. **Confirmed. An absent cohort breakdown reads as "no cohorts".** `buildSponsorDashboard` returns no `cohortsState`, and the builder defaults to `"empty"` (`:398`). It must be "not read".
3. The period label comes from a caller parameter (`Last ${windowDays} days`). The service always measures 30 days (`sponsor-vouchers.ts:756`). Take the window from the service.
4. A term that has ended shows "-6 days remaining" (`:356-441`). Show an ended state.
5. The `vouchers` input shape matches no service response. Leave the voucher mix "not configured" until a read exists, and never mark a capped list (`listSponsorVouchers`, 200 rows) as `basis: complete`.
6. Tests: build the fixture from a real `buildSponsorDashboard` output. Today's has `small_cell_n_lt_5` with 40 assigned (impossible), `vouchers` and `cohorts` the dashboard never returns, and a usage reason in a count field. Cover `small_cell_pair_lt_5`, absent cohorts and the window.

## Platform: not yet

1. **Confirmed. Two dead links.** `/platform/ai-costs` (`rebuilt-home.ts:209,227`) and `/platform/users` (`:248`) have no page under `apps/platform-admin/src/app/platform/`. Link to `ai-governance`, `learners` or `tenants`, or to nothing.
2. **The input types do not match the service.** `PlatformSystemHealthInput` and `PlatformUsageTrendsInput` require a top-level `state`, which neither response has (`platform.ts:716-741`, `:816-824`). Every figure becomes `{state: undefined}` on a real response. The existing adapter (`platform-api/server.ts:300-324`) drops `nonprofit`, `foundation`, `sponsor` and `aiPrevious24h`. Write the adapter, or type the input as the response, and test with the raw response.
3. "Active tenants" counts tenants of every status (`platform.ts:577` groups by type only). Call it "Tenants", or filter by status in the service (a service change; say which).
4. Tests: two today. Add the raw response, the links, `unknown > 0`, and a degraded source.

## What this means for Codex

Apply only the special-education part of the held homes patch, against `sped-home.ts` at `d2f50f82`; the two owed fixes do not change its shape. Hold district, school, sponsor and platform.

## Second review, after `f16a4f6b` (16 Dec, later)

Tests as written pass: web 18 of 18, platform 69 of 69. All links in all five builders now reach real pages. Nothing outside the tests calls any of the five builders yet.

| Builder | Verdict | Still owed |
| --- | --- | --- |
| Special education | **Accepted** (unchanged) | The overdue boundary. The service flags a row overdue by `Math.round(days) < 0` (`school-overview.ts:964-970`), while the KPI counts `reviewDate < now`, so a review 6 hours late shows "Due today" and is counted overdue. Compute both from `reviewDate` against `readAt`. Remove the impossible fixtures: an ok envelope with `windows: null` (`rebuilt-homes.test.ts:314,458`), and a date that cannot be 0 days. |
| School | Not yet | Most items fixed (term label, no-data tone, wording, empty earlier window). **New: the label prints "no term calendar found" for every unresolved reason** (`school-home.ts:85`), including `calendar_unreadable`, a failed read. Choose the words by `reasonCode`. Queue rows still say "Due in 0 days". The overdue KPI lacks the 12-month qualifier. Remove the impossible fixture (`:478`). |
| District | Not yet | The window, the upcoming reviews and compliance are fixed. **New:** the same `reasonCode` wording, and with `period: "term"` and no `periodResolution` (a failed read) the label now claims "This term (90 days)" (`district-home.ts:66-75`). Add the year and unresolved-term tests. |
| Sponsor | Not yet | Each withheld KPI now carries its reason word and sentence, absent cohorts read "not read", and the window is 30 days. **New: an ended term shows `{ok, 0} days`** (confirmed, `sponsor-home.ts:408-416`), a substitute figure. Show "ended" with no number. "Ended" also uses two signals, so `status: expired` with `daysRemaining: 12` shows ended in the KPI and "12 days remaining" in the attention strip: use one signal. Cohort rows carry the sentence but not the reason word. The made-up `vouchers` input can still give `basis: complete`: remove that path until a read exists. The fixture is still hand-built and leaves out `economics`, which the service always returns. Use a real `buildSponsorDashboard` output, and delete the old impossible fixture (`:366-413`). |
| Platform | Not yet | Links and the "Tenants" label are fixed. **No adapter exists:** `adaptMetrics` (`platform-api/server.ts:301-324`) still drops `nonprofit`, `foundation`, `sponsor` and `aiPrevious24h`, and falls back to demo figures. A missing `state` now defaults to "ok". `sources` is typed as objects where the service sends strings. An error body from usage trends has no `points`, so `trends.points.reduce` throws (`rebuilt-home.ts:166`). Write the adapter (no demo fallback, keep every field), and test with raw responses, including a degraded source with a null figure and an error body. |
