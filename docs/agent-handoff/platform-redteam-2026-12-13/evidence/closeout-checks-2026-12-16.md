# Close-out checks, 2026-12-16 (the lead)

Branch `integration/platform-redteam-2026-12-13` at `d218d501` (later rows at `023b0418`, where marked), a complete checkout in the lead's container: every workspace dependency installed (`pnpm install --frozen-lockfile`), every package under `packages/` built (62 of 62), a local Postgres 16. Nothing here ran in Actions. #607 stays closed.

This is the lead's items L1 (review of the lane commits) and L3 (the checks Codex could not run) from `closeout/prompt-claude-code.md`, plus the first local run of the suites with the new-design switches on (Part 3).

## 1. What was run, and the result

| Check | Command | Result |
| --- | --- | --- |
| Release gate, 67 audits | `node scripts/run-all-audits.mjs` | **67 of 67** with `helm` v3.16.3 and `kustomize` v5.5.0 on the path. Without them two gates fail with `RENDER-TOOL-MISSING` (`audit:network-policy-render`, `audit:guardrail-flags-render`); that is the container, not the code |
| Platform console typecheck | `pnpm --filter ./apps/platform-admin run typecheck` | **Fails, 2 errors**, both in `src/components/platform-admin-a/__tests__/batch-three.test.tsx:217,235`: `operator` is required since Codex's `eb2204b4` and the test does not pass it |
| Web typecheck | `pnpm --filter ./apps/web run typecheck` | **Fails, 2 errors**, both in `src/lib/admin-dashboard/rebuilt-homes/__tests__/rebuilt-homes.test.ts:24,32`: `schoolSelection` is not a field of `CustomerAdminScope` (Devin's `d21e979b`; the scope's field is `kind`) |
| Platform console unit suite, switches as today | `npx vitest run` in `apps/platform-admin` | **1,794 of 1,795**. One failure: `batch-two.test.tsx:207`, broken by Codex's `71dcb0fe` (below) |
| The same, every switch on | the same, with the thirteen variables in section 3 set to `true` | **1,786 of 1,795.** The same failure, and 8 more in `access/__tests__/localized-pages`, `intel/__tests__/intel-page-render` and `tenants/__tests__/page-localization`: all three are server pages that change under `AIVO_PLATFORM_CONTROL_PLANE_V2`, which stays off by D14 choice 4 |
| The same, every switch on except the control plane | the same, without `AIVO_PLATFORM_CONTROL_PLANE_V2` | **1,794 of 1,795**: only the switch-independent failure. The rebuilt platform home passes with its switch on |
| Admin service, whole suite on a fresh migrated database | `pnpm test` in `services/admin-svc`, `DATABASE_URL` set | **548 of 553, 3 failing, 2 skipped.** The three are existing tests that Devin's `8d1a8df7` changed the ground under (below). Devin's report gave 9 of 9 for the files it ran |
| Web unit suite, switches as today | `npx vitest run` in `apps/web` | **14,522 of 14,523 run (48 skipped; 1,344 of 1,358 files, 13 skipped).** One failure: `scripts/internal-navigation.test.ts`, five links in Devin's new builders to pages that do not exist (`district-home.ts:187,198,284` to `/admin/district/billing` and `/admin/district/compliance`; `sped-home.ts:125,190` to `/admin/school/sped/consent`). Started at `d218d501`; the branch moved to `023b0418` during the run, which added two web files, both new |
| Billing service, whole suite on a fresh migrated database | `pnpm test` in `services/billing-svc` | **657 of 673** without Redis; the 16 are one file (`enrollment-certification-transactions.test.ts`, "Connection is closed"). With a local Redis that file passes 15 of 15: **673 of 673** at `023b0418`, Devin's bulk-coupon transaction (`54baa7cb`) and the closed `unappliedDiscount.reason` list (`acbff3f8`) included |
| Math check after Devin's A7 (`2919fe98`) | `pytest tests/test_dual_model_validation.py`, and the lead's forms | 33 pass. `− 1 1/2 = 3/2` (Unicode minus, space) is now refused; a hyphen and a space keep the list-mark reading, as asked |
| Browser lane coverage | `node --test scripts/ci/__tests__/e2e-heavy-isolation.test.mjs` | **Fails** (as on 16 Dec at `bd2f8999`): three new specs are in no lane |
| Teaching contract, earlier on 16 Dec | the three suites | 11, 28 and 85 pass |

## 2. The failures, and whose they are

### 2.1 Codex

1. **`batch-three.test.tsx:217,235` (typecheck).** `eb2204b4` made `operator: CouponOperator` required on `CouponsClient` (`CouponsClient.tsx:479`). The only real caller (`coupons/page.tsx:77-80`) passes it. The fix is in the test: pass an operator fixture. Making the prop optional would let a write dialog open with no operator.
2. **`batch-two.test.tsx:207` (unit).** `71dcb0fe` made `AiGovernanceClient` default to `canReadIncidents = false`, so with no prop it creates no moderation grid, nothing reports the moderation source as failed, and the hand-built moderation tile keeps its "7". The test is about an authorized operator whose read fails: mount it with `canReadIncidents`. Add a denied case that asserts no moderation request is made. **Not a leak:** the real page renders the moderation tiles only when the capability holds and the server read succeeded.
3. **Single coupon creation, after an uncertain result.** Billing inserts the code before it records the idempotency key (`services/billing-svc/src/routes/coupons.ts:447-478`). A retry with the same key that lands in between gets `409 duplicate_code`, which the dialog shows as "nothing is confirmed; please retry" (`CouponApproval.tsx:145-146`). The coupon exists and every retry gets 409. When the dialog is already uncertain, a 409 `duplicate_code` means "may already exist: check the list". Devin's A4 makes the service write one unit for bulk; it applies to a single code too.
4. The report (`cfc9f633`) says the focused typecheck found 0 diagnostics; the full one finds 2, both from this lane.

### 2.2 Devin

1. **Three admin-service tests (`8d1a8df7`).** None is a product regression; all three are tests left behind by a change the lead asked for.
   - `overview-honesty.test.ts`, "widened session read isolates current and previous windows": it still asserts the earlier window is exactly 7 days. Note b made the windows equal in elapsed time, so the earlier window now equals `now - termSince`. Assert that.
   - `ws2-ai-costs.test.ts`, two cases: the stub numbers reads of `ai_usage_log` by the order `.then` is called. Moving the earlier-window read into the parallel batch (note a) made it the first read, so the stub hands the current read the earlier rows (first case: 0 requests instead of 2) and throws on the current read instead of the earlier one (second case: 503 instead of 200). The route is right: the earlier read's failure is caught inside its own branch. Key the stub on the query (the `lt` bound), not on the order.
2. **`rebuilt-homes.test.ts:24,32` (web typecheck).** `schoolSelection` never existed; the scope has `kind: "organization" | "school" | "caseload"` and `schoolId`. Devin's report says "0 errors in `src/lib/admin-dashboard/`".
3. **District overview item 1.1 (`ebf4cbb8`).** Conditions met: at most 8 statements by default, no read of `lesson_sessions` unless `includeActivity` is asked, bounds cast to the column type, equal half-open windows, the API contract regenerated and consistent, no index or migration. **Not met: "a slow or failed new read cannot hold up, trip or evict the other eight."** `readLearnerActivity` runs on the overview's own pool (4 connections, `src/index.ts:254-263`), beside a semaphore that also admits 4 core reads, with no bound of its own. A burst of `includeActivity` requests on a large tenant holds the pool while the core reads' timers run out and count toward the shared breaker. The isolation test only throws at once; it never tests a slow read. **Also not done:** the measurement where the gate measures, with `lesson_sessions` in the seed and the plan in the report (condition 3), and note f.
4. **The rebuilt-home builders (`d21e979b`).** The name rule holds: no learner name in the school or special-education view models, and the test bites. Defects, each checked against the service or confirmed by the lead where marked:
   - special education, "Due in 8–30 days" uses `reviewsDue30`, which the service counts from now to 30 days (`school-overview.ts:426-437`), so reviews due within 7 days are counted twice and the bar's segments do not add up to its total under `basis: complete` (lead-confirmed);
   - special education, figures fall back to `0` or to the capped preview list when the service's windows are absent: fabricated zeros, and counts taken from a list the service says not to count from;
   - sponsor: the builder's input shape is not what the billing service returns (`purchased` for `bought`, `activityReason` for `activitySuppressionReason`, dollars for `economics.costPerActiveLearnerCents`; lead-confirmed), and its reason words (`small_group`, `protects_other_group`) are not the service's (`small_cell_n_lt_5`, `complementary_region_lt_5`, `pair_lt_5`, `cohort_usage_withheld`). Every unknown reason maps to "small group", so a figure withheld to protect another group would say the wrong thing. The cohort `sharePct` carries an active rate, where the contract defines a share of the total;
   - district: the "Active learners" sparkline is the average-mastery series, and is drawn even when there is no comparison; without `includeActivity` (which no caller sends) the figure is always "unavailable", the word for a failed read; "New learners" falls back to a 30-day count under a 7- or 90-day label;
   - school: "Active learners" falls back to a count of sessions; `sources/school.ts` does not pass the earlier-window fields to the builder, so the school home has no comparisons; "term" and "year" are labelled "Last 90 days";
   - platform (`rebuilt-home.ts`): its input shape is not the system-health response's;
   - every label is English only;
   - **five links go to pages that do not exist** (the web suite's one failure, section 1).
   None of this is wired to a page yet, so none of it reaches a user today. It must be right before Codex builds on it.
5. **Checkout S3 to S6 (`84faa83b`).** O5 and O6 are implemented as written, and the tests bite. Three defects:
   - **A parent who goes back from Stripe and checks out again is refused the discount for 25 hours.** The page resends the code it reserved; the hold is already attached, the `checkout_created` row counts as one use, and the new default limit of 1 answers 422 `per_user_limit_reached`. Before the fix that parent got the discount. One subscription for one learner is not two; a retry for the same learner and code must reuse its own hold. If the owner meant otherwise, it is the owner's call; the lead's reading of O6 is that it did not;
   - **two checkouts at once can share one hold:** the hold is read with no lock, the second attach is a silent zero-row update that nobody checks (`plans.ts:724`), and if the second session is paid the discount is given and no redemption is recorded;
   - **S3 still fails after a hold expires and before the daily sweep:** the route checks the budget before expired holds are released, so a single-use code reads as exhausted. `claimRedemptionSlot` already enforces the budget.
   - The S6 test's fixture maps an absent limit to 1 itself, so the new default is not what it tests.
6. **Sound on review:** `18cb0218` (O1, O2), `6c4e1d8b` (T14 wrappers), `5b8e483c` (R5), `1fbddf40` and `25d7664d` (S1; the S1 test calls the helper directly, so the route's wiring is untested).
7. **The sponsor role (`47e8ddbd`, pushed during this check) breaks today's sponsor sessions.** The web typecheck fails a third time (`src/server/core/rbac.ts:79`: no `sponsor_admin` in `ROLE_PERMS`); a sponsor whose cookie is normalised to `sponsor_admin` loses `/admin/sponsor/facilitators` (`requireRole(["district_admin"])`) and every sponsor entry in the navigation (`nav-config.tsx:149-150` and the role's groups); the impersonation and switch-workspace routes do not know the role and map unknown roles to `parent`, while the commit removes the platform admin's direct entry, so operators have no way in (read from `impersonate/route.ts:128-130`: the impersonated sponsor's session becomes `parent`). Its tests pass as written (web `b2-sponsor-admission` with `ws-data-a` 17 of 17; billing `b2-sponsor-admission` 3 of 3) but check the role mapping, not the pages. Back to Devin as E6.
8. **Choice 7 is built wider than approved (`99bcdd99`).** The section version check, the stable learner picture and the 7b pause match the proposals, and the commit's tests pass here (web `b3-d15-picture-and-roles` with `s1-provisionable-roles` 24 of 24; iep-svc `section-version` 4 of 4). But the teacher layout admits paraprofessionals to the whole teacher area, where the owner approved a read-only list. The services should refuse their writes (`rbac.ts:83` gives no write permission); the pages still show teacher controls. Back to Devin as E7.
9. **The revised 4.MD.B.4 proposal (`d218d501`)** answers the four points. The lead checked two of its claims in the code: the reviewer is never given `step.teaching` (`served-lesson-gate.ts`), and neither app validates the teaching segment against the schema, so the new focus value cannot break an older app. It goes to the owner as B6.9 with the lead's recommendation to approve.

### 2.3 Antigravity

1. **The keypad: a minus, then the fraction key, gives an unfinished fraction that is submitted** (`7b24f6c8`, lead-confirmed). "minus, fraction, 3, 4" builds `-/34`: the fraction key appends "/" to any entry without one (`mathKeypadModel.ts:275-277`, `scene-engine.ts:340-342`), and `hasUnfilledMathSlot` only looks for a leading or trailing "/" (`:208-216`). The grader reads it as an invalid fraction and the learner loses an attempt. The same for `./5`. This is exactly the class of defect M7 was about.
2. **"/" from a physical keyboard is not consumed** (`StageScene.tsx:336-357`, no `preventDefault`). In Firefox "/" opens Quick Find and takes the next keys. Not checked in a browser.
3. **An unknown stage shows the same word twice in First-Then** (`e72e80e4`): with an empty first label the copy falls back to "Finish and celebrate" for both halves. It is the defect F6 asked to remove, and it shows only once the widgets are switched on (B6.7).
4. **The Maestro walk retries the same wrong choice with the stage on** (`walk-lesson-fast.yaml:411-422`: the pattern matches every stage choice and Maestro taps the first). **The stage-on completion branch drops three checks** the stage-off branch keeps (the learner's name, the placeholder check, the recap copy; `learner-lesson-complete.yaml:491-511`). **The focus-guard flow opens a custom-scheme link** that iOS answers with a system dialog nothing taps (the flow is tagged post-v1). Every selector the seven flows use exists in `apps/mobile/src`; the `lesson-finish-armed` wrapper adds no screen-reader stop and does not move the button.
5. **The console's popover pulls focus back to its trigger on every close** (`ConsoleFrame.tsx:77`), including when the person clicked somewhere else: focus lands on the Account button instead of where they clicked.
6. **The plane spec** checks provenance and chart tables only if something is rendered, so it passes on an empty page.
7. **The report (`ba6642b2`)** cites two commit ids that do not exist (`53fb3958`, `8bcdb690`; the commits are `5bcd0b66` and `e0f4cd46`) and a 21 of 21 pass for a file that fails at that commit.
8. **Sound on review:** `fddd7c5b` (M5), `a17b7be1` (M6), `5bcd0b66`, `e0f4cd46`, `8c661331` (R5 tests), `a9ca0efb`.

## 3. The switch-on run

The thirteen variables set to `true`: `AIVO_FEATURE_ONE_PRODUCT_ACCESS`, `_FAMILY`, `_EDUCATOR`, `_IEP`, `_PUBLIC_SITE`, `AIVO_FEATURE_ADMIN_DASHBOARDS_V3`, `AIVO_PLATFORM_HOME_V3`, `AIVO_PLATFORM_CONTROL_PLANE_V2`, `AIVO_FEATURE_ADULT_EXPERIENCE_V2`, `AIVO_FEATURE_LEARNER_EXPERIENCE_V2`, `AIVO_FEATURE_LEARNER_STAGE_V1`, `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO`, `EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO`.

Results are in section 1. The web suite with every switch on: WEB_ON_RESULT

What a unit run with the switches on does not show: a page whose switch is read at build time, any browser journey, the phone app, and the services' own readers of `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` (learning-svc), which were not run with it on.

## 4. Side effect noted

`node scripts/run-all-audits.mjs` rewrites `docs/i18n/platform-i18n-matrix.json` in place: the web catalogues now hold 29,263 keys against the 29,140 the committed file records. No gate failed on it. The lead restored the file and did not commit the regenerated one; whoever last added catalogue keys should regenerate it in their commit.

## 5. Not checked

- Any browser spec, any Maestro flow, any mobile test, the learning-svc, billing-svc, tutor-svc and identity-svc suites.
- The performance bench for the district overview.
- `api:check` across all services (Devin regenerated only admin-svc's; billing-svc's is known to lack `unappliedDiscount`).
- Everything the three reviews list as unverifiable by reading: real pool contention, Stripe behaviour, rendering in Firefox and right to left.
