# Close-out: Devin

From the lead, 2026-12-16, written at branch head `bd2f8999`. This list replaces the order in `switch-on/prompt-devin.md` and `cutover/pr-604-devin.md`; the detail of each older item is still in those files. Work top to bottom. Report under "Close-out" in `report-devin-wave2.md`, using the ids below.

## Rules

1. No pull request, no Actions run, no staging, no reply on GitHub. Only the lead does those, and #607 stays closed until the owner says the fixes are in.
2. Gate B: a migration, a route, a role or capability change, or a change to a contract another service or a client reads is a written proposal first. Build after the owner approves its line. If a fix needs one, stop and bring the lead the line. Two changes on this branch crossed that rule (A3, A5); do not add a third.
3. A test fails first. Give the failing command and the passing command in the report. Never loosen the lesson floor, the math check or the red-team review; never approve a lesson by hand.
4. Say what you did not run.
5. Push to `integration/platform-redteam-2026-12-13` only. Merge, never rebase.

## Received and checked by the lead

| Commit | What | The lead's check |
| --- | --- | --- |
| `0f5bff73` | S9, the `0513` edit and its test | Run through the real migrator on a fenced database and on a database that had the old `0513`: holds. All four conditions met |
| `b49d00d2` | Math-check forms | Every form in the review is read correctly now. Two residues in A7 |
| `b81c2e68` | R2 follow-up | Tests pass (11, 28, 85). Three open points in A3 |
| `25d7664d` | S1, hinted Studio rung 1 | Read, not run. A6 |
| `75d0c829` | The 4.MD.B.4 proposal | Read and checked against the code. Returned with four points in A1 |
| `84faa83b` | Checkout S3 to S6 | Read in part. A5 |

## A. Before #607 can reopen

### A1. Revise `switch-on/proposal-4-md-b-4-objective-coverage.md` (still: build nothing)

The proposal is the right shape. Four things stop the lead putting it to the owner as it stands.

1. **`focus: "spread"` is the wrong focus for grade 4.** In `packages/lesson-shell/src/teaching-topic-generators.ts:3570` it renders "The range is …; the IQR is …", and the guided task at `:3581` asks "What is the range of …?". Today only box plots use it (`math-topic-map.ts:3252`). Range and interquartile range are grade 6 terms.
2. **The numbers would print as rounded decimals.** `nlabel` (`teaching-topic-generators.ts:138`) keeps two places. With your proposed values the range prints "0.75" and the interquartile range "0.38" in a lesson about adding and subtracting fractions with eighths.
3. **It is not shown that the topic-map entry is in what the reviewer judged.** Show from the code what the review envelope holds for a generated lesson (`redteam-review-agent.ts`, near line 832), and whether the topic-map teaching segment is in it. If it is not, the entry does not change the verdict and the prompt rule carries the whole fix; say which.
4. **The proof is too thin for one staging run.** A test that the prompt contains a sentence does not show a lesson can be built to it. Add to the proposal, as tests that will fail first:
   - the 4.MD.B.4 teaching segment, rendered: the plot has halves, quarters and eighths; the question is the difference between the longest and the shortest; every number is a fraction; no "range", "IQR" or "median" appears;
   - one hand-built K to 5 plan that follows your new rule (a scored `sort-into-groups@1` step that places measurements on the plot's marks, and a scored step and check that subtract from the plot) passes every deterministic gate: schema, `realizeGeneratedLesson`, the math check. This is a fixture for the gates. It is never written to a reserve.

Then propose the smallest change that gives item 1 its answer: most likely a new focus for line plots (the difference between longest and shortest, in fractions), in the generator, with no renderer change. Say whether web or mobile renders anything differently.

Add two things the next staging run needs, each as a line in the proposal:

- **The review's reason text in the run's diagnostics.** Run 1302 says only `objective_teaching_quality`. If the next run fails, one word is all we get again. Propose carrying the reviewer's stated reason for a rejected fixture lesson into `prepareTraces` (fixture learners only, no learner data), and say what it changes.
- **`owned_model_refused` as its own reason.** Your section 7 shows that a 503 from ai-svc for a refused draft is counted as `ai_unreachable`. Propose the classification (which codes, which reason name, who reads `reason` today) and its test. No gate changes.

### A2. The prompt pin

The lesson-shell prompt text has been different from what `lesson-shell/2.6.0` was sealed against since `c7b35ed0`. That is true on this branch and must not reach `main` that way. It moves once, to `2.7.0`, in the commit that builds A1, with every file your proposal lists. Until then, change nothing more in `lesson_shell_activities.py`. Also say whether `PIPELINE_VERSION` (`aivo-validation/1.4.0`, `validation.py:63`) must move for the two changes to the math check, and what is bound to it.

### A3. R2: three open points on `b81c2e68`

1. **A rule changed without a line.** Both validators now accept `unmappedRequired` on a contract with no approved plan (TypeScript near 704, Python near 509). The lead has put it to the owner as B6.6. Until it is answered, change neither validator again.
2. **A confirmed visual timer or first-then is carried and then nothing happens.** The clinical lead's answer is: "the session must be refused if that support cannot be provided." Today the token sits in `unmappedRequired`; no catalogue entry, no render-profile field, no refusal. With Antigravity, write **one** proposal, `switch-on/proposal-regulation-supports-delivery.md` (B6.7): the catalogue entries, the projection in `adaptation_profile.py` and `adaptation.ts`, one field shape for the render profile (Antigravity has asked for two different ones; agree one), which clients read it, what an older app does with it, and the test from a served session to the renderer. Build nothing.
3. **A surface that does not say which modes it offers.** When `offered` is null, a learner with a confirmed AAC or switch support and no plan is still refused. List every caller of `buildFromAuthority` and `buildTeachingContract` and say, for each, whether it declares its modes. Add a test per caller. If a production surface passes null, that is a defect: say which.

Also say in the report: the modes come from what the confirmed support is compatible with, not from a stored record of the learner. Say whether a stored source exists on this path and why you did not use it.

### A4. Bulk coupon creation can run twice

`services/billing-svc/src/routes/coupons.ts:556-605` inserts the codes one by one outside a transaction and saves the idempotency record only at the end. A request that fails or times out part-way leaves codes behind, and a retry with the same key creates a second set. Make the bulk write and its idempotency record one unit (a failing test first, on Postgres: stop it part-way, retry with the same key, count the codes). Codex removes the retry button for this case in the meantime.

### A5. `unappliedDiscount` (`84faa83b`)

1. The checkout response gained a field and the schema gives its `reason` as any string (`schemas.ts:1198-1205`). The lead has put the field to the owner as B6.12. Make `reason` a closed list: every value `plans.ts:609-682` can produce, named in the schema, with a test that an unlisted value cannot be sent. Give Codex the list.
2. `packages/api-client/openapi/billing-svc.json` does not carry the field. Regenerate it and run `api:check`; report the result.
3. **The per-customer limit now defaults to 1** when a campaign sets none (`discount-reservations.ts:235`). The rule is approved (O6). What it does to codes that exist today is not written anywhere. Write it: which codes have no limit, and what a customer who used one twice sees next time. Give the lead the read-only count as an exact query (D4.5). Do not run it.

### A6. S1: rows written before `25d7664d`

Your report proposes a production count and reclassifying `adaptive_mastery_evidence` rows. Give the lead the exact read-only query (D4.4) and say what you would do for each possible answer. Any reclassification is a data change and its own line. Run nothing.

### A7. Math check: two residues

1. A sign, a space, then a number. `- 1 1/2 = 3/2` passes and `- 1 1/2 = -3/2` is refused: the check drops the sign, as it would for a list mark. For a hyphen that is a fair reading of a bulleted line; pin it with a test so it is a rule and not an accident. `− 1 1/2 = 3/2` (the Unicode minus, which is never a list mark) passes the same way, and that one is a misread: fix it.
2. Your test has no true counterpart for the no-space division, the negative product or the bare-number form. The lead ran them and they pass today; add them so they stay that way (`1 1/2÷3 = 1/2`, `2 x -1 1/2 = -3`, `Step 2 1 1/4 - 2 = -3/4`).

Not asked: `Ribbon 3 1/2 + 1/2 = 1` (a label number, then a fraction) is refused although true. That ambiguity was there before and the refusal is the safe side. Say so in the report and leave it.

### A8. Small answers the lead still needs

One or two lines each, in the report:

1. Which CI job runs `support-tickets-case-number-migration.db.test.ts` with a database, and why it is not in `scripts/ci/db-certification-manifest.json`. Add it if it can skip.
2. Deploy risk 2 (`cutover/pr-604-devin.md`): erasure planning after `0516` and `0518`, on a migrated database.
3. Deploy risk 3: the public start routes (rate limit, expired rows, redirect settings, gateway exposure). The lead holds four web entries on this.
4. "audit emit non-2xx": does the audit record exist on staging? If you cannot tell without staging, say what the lead should look for.
5. Did you read the lead's `57b50d7a8`, and is anything in it wrong?
6. `pr-604-devin.md` section 3 (the lead's changes) and section 4 (Q1 pronunciation list and `content.manage`; Q2 `prelearner-external-delivery.test.ts` outside the glob).
7. Section 2: discount codes with no campaign. The read-only count as an exact query (D4.6) and the smallest options.
8. M1, M2, M4, M8 and the lines under `b403801d6`, `8bbb4545d`, `839910b5d`.

## B. What the switches wait on

Codex and Antigravity cannot start their halves until these land. One home or one area at a time, each with fixtures for every state.

### B1. D14, the console homes' data (opened 13 Dec; nothing built since)

1. Answer the seven notes on routes 1.2, 1.3 and 1.6.
2. Rebuild item 1.1 (the district fields) to the conditions of finding 11.
3. The view-model builders, in this order: district, school, special education, sponsor. Comparison, series and direction on each figure that has them, an explicit "none" with its reason on the rest. **No learner's name in the school and special-education models:** `apps/web/src/lib/admin-dashboard/school-builders.ts:337-374` still puts `learnerName` and `name` in row text and action labels.
4. The platform home: say in one line whether today's `buildDashboard` gives the rebuilt home what it needs. Codex built against it in `b66157d2`.
5. The plan reviews queue read, and the test that each tile's count equals the rows under the same filter.
6. Item 1.4, the sponsor figures: each only after its rule is in the proposal file and the reader test covers it.

### B2. Sponsor roles and admission (approved as B2.1, three conditions)

Sessions already issued keep working, with a test; the web guard and the service check change in one release; the district role is removed only after the owner has seen a read-only query showing no district tenant holds sponsor vouchers. Give the lead that query (D4.3). Do not remove the district role.

### B3. D15 Phase B data: areas 3, 4 and 5

Read hooks and their failure states, fixtures for the adult browser lanes, and the two approved data changes exactly as written in `proposal-d15-iep-section-version.md` and `proposal-d15-learner-picture.md`. Choices 7 and 7b change who can open a page: build them only with a test that sessions issued today still work, and stop if one cannot. Areas 2, 6 and 7 wait for the owner's answer on the name (B1.13).

### B4. D20, the rows marked yours

1. Guardian phone values: omit them and test that they stay absent. `guardian-notices.ts:26,64-79,174` still carries `phone`.
2. Student matching: the guard admits platform and district roles and fills `req.user`, while the handlers expect school access and read `req.auth`. Fix or confirm; say where "verified" email is enforced, what the existing-link fallback does, and that a school administrator sees only their school's queue. Codex's queue screen is held on this.
3. Disconnect: the supported route and the date source, before the button is wired.

## C. The rest of PR 604

In this order, each with its test:

1. **Support, findings 2 to 6:** the unknown send (reply row before the send, an idempotency key, "unknown" is not "failed"); the tenant name unmasked while flagged `masked`; the hand-off state precondition (409); `canAccessTicket` given a row where a tenant id is expected; "queued" with no mail provider. Then the two lower points (the newest-100 inbox; the lookup term in access logs). Codex's held console patch waits on these.
2. S7 (help-center intake `tenantId`), S8 with O4.
3. L1 to L4.
4. F1, F2, F3, F5. A new scope, or dropping the table, is a Gate B line.

## D. Proposals to write (build nothing)

| File to write | What it must hold |
| --- | --- |
| `switch-on/proposal-regulation-supports-delivery.md` | A3 point 2, with Antigravity (B6.7) |
| `switch-on/proposal-support-handoff-team-rule.md` | Support finding 1: which capability resolves which team's hand-off, the policy change, who gains and who loses access (B6.13) |
| `switch-on/proposal-badge-revocation-store.md` | B6.2: the migration, its cost, and what happens without it |
| `switch-on/proposal-d20-export-erase-handlers.md` | The export and erase handlers for `roster_guardian_contacts` and `integration_family_notices`, and the purge rule counsel set. `INTEGRATION_DISCONNECT_PURGE_ENABLED` stays unset |
| DV2-7, `proposal-v2-eligibility.md` | It is not in the repository. Write it complete, or say what is missing |
| O8 | The case with no tenant |
| With Antigravity: `switch-on/proposal-mobile-version-policy.md` and `switch-on/proposal-mobile-d15-switches.md` | Your half: the route or the block, where it is served from, its cache rule, what it costs, and whether `/api/users/me/flags` must change its answer (B6.10, B6.11) |

DV2-5's per-locale gate and fallback path may be built with no number in it (`learner-safety.ts:302` is still an empty list). No number and no fallback wording reaches a learner before the clinical lead has reviewed it.

## Stop and tell the lead when

- a fix needs a migration, a route, a capability or a contract change with no approved line;
- the 4.MD.B.4 fix cannot be made without lowering the floor or loosening a check;
- a D15 access change cannot be tested against today's sessions;
- anything here contradicts the code you find.

---

## Lead, 2026-12-16, after the full-checkout run and the review of your commits

Received: `8d1a8df7`, `ebf4cbb8`, `d21e979b`, `2ff256ca`, `d218d501`. The detail of everything below is in `evidence/closeout-checks-2026-12-16.md`, section 2.2. **The revised 4.MD.B.4 proposal answers the four points and goes to the owner as B6.9**, with the lead's recommendation to approve. Build nothing in it until the owner answers.

These come first, before any new item, because they make the branch fail a check or a rule the lead has to hold:

- **E1. Three admin-service tests fail on your `8d1a8df7`** (whole suite 548 of 553 on a migrated database). Change the tests to the rule you built, nothing else: the school earlier window equals `now - termSince`; the AI-costs stub keys on the query, not on the order of reads, and the failing-read case still expects 200 with `previousCostState: "unavailable"`. Run the **whole** admin-svc suite on a database and give the count.
- **E2. The web typecheck fails on your test** (`rebuilt-homes.test.ts:24,32`): use the scope's `kind` and `schoolId`. Your report says 0 errors; run `pnpm --filter ./apps/web run typecheck` and give its exit code.
- **E3. District item 1.1: one condition is not met.** The opt-in activity read shares the overview's 4-connection pool with no bound of its own. Give it one (one permit, its own timeout, never queued behind or ahead of the core reads), and add a test with a **slow** activity read that shows the core figures arrive within their own budget and the breaker does not move. Then the measurement where the gate measures, with `lesson_sessions` in the seed and the plan output in the report, and note f.
- **E4. The builders.** Fix each defect in section 2.2, point 4 of the evidence file, with a test that fails first. In particular:
  - special education, "Due in 8–30 days" counts reviews due within 7 days twice. The segments of a bar under `basis: complete` must add up to its total; test that for every bar;
  - no figure falls back to `0` or to a preview list; an absent window is "not read", with its reason;
  - the sponsor builder takes the billing service's response as it is (`bought`, `activitySuppressionReason`, `economics.costPerActiveLearnerCents`) and its reason words (`small_cell_n_lt_5`, `complementary_region_lt_5`, `pair_lt_5`, `cohort_usage_withheld`), each with its own sentence. Build the fixtures from a real response of `buildSponsorDashboard`, not from a hand-written shape;
  - the platform builder takes the system-health response as it is;
  - five links go to pages that do not exist, and the web suite fails on them (`scripts/internal-navigation.test.ts`): `/admin/district/billing`, `/admin/district/compliance`, `/admin/school/sped/consent`. Link only to pages that exist, or to none;
  - "not read" and "failed" are different words; a sparkline appears only with its own series and only where a comparison exists; labels say the window the number was measured over.
- **E5. Checkout (`84faa83b`):**
  - a parent who comes back from Stripe and checks out again for the same learner with the same code reuses their own hold and gets the discount, with a test. The new limit of 1 counts subscriptions, not attempts;
  - lock the hold when it is read for attaching, and check that the attach updated a row; a second checkout that loses the race gets no discount and is told why (`unappliedDiscount`), with a test of two at once;
  - release expired holds before any budget check, or drop the route's budget pre-check, which `claimRedemptionSlot` already enforces; test a single-use code after its hold expired;
  - make the S6 test seed an absent limit and not let the fixture turn it into 1.
- **A4 now covers a single code too:** the single create also inserts before recording its key (`coupons.ts:447-478`).

Then the order in the list above (A, then B, then C, then D) is unchanged. In the report, give the whole-suite count for every service you touch, not the count of the files you ran.

**E6, added about 03:00 UTC: the sponsor role (`47e8ddbd`) breaks today's sponsor sessions. Fix it before anything else in section B.** It is on the integration branch only; nothing is deployed. The shape matches B2.1 (operators through audited impersonation, the district role kept until D4.3, the web guard and the service check in one commit), and the test of an already-issued cookie passes. But after that cookie becomes `sponsor_admin`:

1. the web typecheck fails: `src/server/core/rbac.ts:79`, `ROLE_PERMS` has no `sponsor_admin`;
2. `/admin/sponsor/facilitators` still calls `requireRole(["district_admin"])`, so a sponsor loses a page they have today;
3. every sponsor-console entry in `src/components/shell/nav-config.tsx` (the console, facilitators, and the role's nav groups and phone tabs) is `district_admin` only, so a sponsor's navigation loses them;
4. operators have no way in. Read from the code: `impersonate/route.ts:128-130` sets the session role to `mapRole(claims.role)`, which lower-cases `NONPROFIT_ADMIN` to `nonprofit_admin`, finds it missing from the list at lines 23-26, and returns `parent`; `normalizeLegacySponsorSession` only rewrites `district_admin` cookies, so the impersonated session stays `parent` and the console refuses it. With the platform admin's direct entry removed, no operator path is left. Map the identity sponsor roles to `sponsor_admin` there (and in `switch-workspace/route.ts:29`), and show the operator path with a test;
5. go through every one of the 40-odd files that test `"district_admin"` (`grep -rln '"district_admin"' apps/web/src`) and say, for each, whether a sponsor had that access before and must keep it.

The new tests pass as written (web 17 of 17 with `ws-data-a`, billing 3 of 3). Condition 1 of B2.1 is "sessions already issued keep working, and a test shows it". The test must load the pages and navigation a sponsor had before, as the sponsor, and find them; a role-mapping test does not show it.

**E7, added about 03:30 UTC: choice 7 is built wider than the owner approved (`99bcdd99`).** The section version check (B1.B1), the stable learner picture (B1.B2) and the pause in 7b are as proposed, and your tests pass here (web 24 of 24, iep-svc 4 of 4). But the owner approved "paraprofessionals get a **read-only list** in the teacher shell", and `apps/web/src/app/teacher/layout.tsx` now admits `paraprofessional` to the whole teacher area: gradebook, assignments, quizzes, messages, settings and the rest. The permission map (`rbac.ts:83`) gives them no write permission, so the services should refuse their writes, but the pages still show teacher controls, and the `role === "teacher"` scoping in `server/core/scope.ts` decides what they see. Narrow it to the list: one read-only page (and its navigation entry) for paraprofessionals, every other teacher page refusing them with the role-denied screen, and a test that loads the list and one refused page as a paraprofessional. `roleHomeAdmitsRole` returning `true` for every role should follow that, not run ahead of it.

E6, item 6 (added about 04:00 UTC): `src/lib/services/__tests__/auth.test.ts` "keeps a sponsor admin's canonical role" now fails, with the switches off. A session whose web role is still `district_admin` and whose identity token says `NONPROFIT_ADMIN` gets a stand-in token naming `DISTRICT_ADMIN`. The services refuse it, so it fails closed, but a sponsor's calls then fail once their 15-minute token expires on any path that skips `getSession`'s rewrite. Make `mintServiceToken` follow the rewrite (or prove every caller goes through `getSession`) and update the test to cover both the old and the new session.

**Lead, checked about 04:30 UTC on `d4b63b58`:**
- **E1 (`72df2244`) done.** The two admin-svc tests now check the equal earlier window (note b) and pick the stub's rows by query shape, not read order. 13 of 13 pass here on a database. Not a forced pass: the product code is unchanged and the tests now assert what the code does.
- **E2 (`0f524aeb`) done.** The web typecheck is clean (exit 0), which also shows the `ROLE_PERMS` error from E6 is gone.
- **E6 (`dfe9f147`) done except item 6.** Sponsors keep the console, facilitators and their navigation; impersonating a sponsor now gives `sponsor_admin`; the 40 auth, shell and session test files pass. Two notes for the record, no change asked: the impersonation and switch-workspace lists also gained `counselor`, `paraprofessional`, `case_manager` and `community_facilitator`, so impersonating those roles now gives their own role where it gave `parent` (a correction); and a sponsor's web permissions narrow from all of a district admin's to billing and audit, which is B2.1's intent. **Item 6 is still open:** `auth.test.ts` "keeps a sponsor admin's canonical role" still fails.
- E7 and the five dead links (E4) are still open.

**Owner answers, 16 Dec ("all approved, use Aivo Learning"; recorded in `DECISIONS.md`, end of D23).** What they open for you:
- **B6.9 approved, all four parts.** Build A1 and A2 as the revised proposal (`d218d501`) says: the prompt rule, the 4.MD.B.4 teaching segment, the pin moving once to `lesson-shell/2.7.0`, and the scorecard. The floor, the math check and the red-team review stay exactly as they are; if the fix needs any of them loosened, stop and tell the lead.
- **B6.12 approved,** with `reason` as a closed list: finish A5 and give Codex the list.
- **B6.6 approved as a step.** The rule in `b81c2e68` stands. No learner switch is on until B6.7 delivers the supports; the clinical lead's refusal question stays open, so change nothing that refuses or admits a session.
- **B6.5 approved as written.** You build the create-only fixture route in identity-svc, test mode only, exactly as `switch-on/proposal-fixture-register-route.md` says, on its own branch from `main` (first list every row the register transaction writes, as the proposal asks). Push the branch; the lead opens its pull request when the owner says the fixes are in.
- **B1.13: "Aivo Learning".** D15 areas 2, 6 and 7 are open; your B3 data for them comes next after E6 item 6, E7 and E4.

**E7 reopened, about 05:30 UTC, after `39b8a286`.** The shape is right: one read-only list at `/teacher/students`, every other teacher page refused, and the teacher's own list moved unchanged into `TeacherStudentsClient` (byte for byte). The auth tests pass, 338 of 338. But:
1. **The web typecheck fails, 10 errors, and two of them are live defects.** `ParaprofessionalStudentsList.tsx:45-46` reads `students.error` and `students.retry`, which the hook does not have (it has `failed`, `errorCode`, `reload`), and passes `TeacherReadFailure` props it does not take: a failed read shows no failure and no retry. `ResponsiveNavigation.tsx:50` reads `destination.webPath`, which does not exist (the field is `href`): a paraprofessional's navigation shows no entry at all, not even the list.
2. **`TeacherReads.test.tsx` fails 3 tests.** It renders the students page, which is now an async server page. Point it at `TeacherStudentsClient`, and add the paraprofessional list's own read-failure case.
3. **The refusal is in the browser.** `TeacherRoleGate` is a client component, so the server page under it still runs for a paraprofessional and its output is sent in the page payload. Checked: no teacher page loads learner data on the server today (`settings` and `teaching-preview` have their own teacher check; `will-teach` reads a tenant flag), so nothing leaks now. Move the refusal to the server anyway, so that a page that later loads data on the server cannot leak it.
4. **`scope.ts` changes access for three more roles.** `assertCanReadLearner` used to let any role without its own case read any learner in the tenant by id. Now it refuses every role that is not an admin. That closes a read that was too wide, but it changes what counselors, case managers and community facilitators can open, and choice 7 sends counselors and case managers to the therapist workspace "they can already open". List every route those three roles reach through `assertCanReadLearner`, say what each loses, and add a test of today's session for each. Keep the narrowing unless that list shows a page the owner's choice 7 says they keep; if it does, stop and tell the lead.

**E4 checked, about 06:30 UTC, on `484e19fc` (`fcd24301`).** The five dead links are gone. Still open:
1. **The web typecheck fails once more, on your change:** `src/lib/admin-dashboard/sources/school.ts:223`, `d as Record<string, unknown>` (TS2352).
2. **The platform home counts sponsors twice.** `services/admin-svc/src/routes/platform.ts:687` already sets `tenantCounts.sponsor = nonprofit + foundation`; `apps/platform-admin/src/lib/dashboard/rebuilt-home.ts:275` adds `nonprofit + foundation` to it again. Codex's fixture gives 47 where the service total is 42. Confirmed from the code. Fix the builder and its test (the test should expect the service's total).
3. **Codex's held homes patch fails 22 of 178 against your revised builders** (`report-codex-wave2.md`, close-out, C8): 20 sponsor cases because the new consumer reads `dashboard.economics`, which the sponsor adapter does not supply, and 2 overview cases because the builder turns the cumulative 1/3/5 fixture into 1/2/2 buckets. Agree the sponsor shape with Codex in one note, and say in your report whether the 30-day input is cumulative or banded.
4. Codex also asks you to check `sped-home.ts:57` (active goals falling back to an IEP count) and `school-home.ts:260-262` (the upcoming list falling back to total obligations). A missing figure is unavailable, never another figure.
5. **E7 item 2 is still open:** `TeacherReads.test.tsx` fails 3 tests. Codex's `6245b7c4` fixed the list's types and navigation, which closes E7 item 1.

**Lead, 16 Dec afternoon: your current list is `closeout/followup-devin-2026-12-16.md`.** It replaces the notes above from today; where they disagree, it governs.
