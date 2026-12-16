# Devin: follow-up, 16 Dec 2026 (afternoon)

From the lead. Branch: `integration/platform-redteam-2026-12-13`, read at `632b7047`. This replaces the running notes appended to `closeout/prompt-devin.md` today. Where they disagree, this file governs. Sections A to D of that file still stand for anything this file does not mention.

## Rules (unchanged)

- Push to the integration branch only. Fetch and **merge** before you push; never rebase or force-push a shared commit.
- No pull request, no Actions run, nothing on staging or production. The owner has paused Actions until the fixes are in; the lead opens pull requests.
- A migration, new route, capability or contract change needs its own owner line (Gate B). The fixture route below is approved; nothing else new is.
- The lesson floor, the math check and the red-team review are never loosened.
- Before each push: the whole suite of every service and app you touched, `node scripts/run-all-audits.mjs`, and `pnpm --filter ./apps/web run typecheck` (it must exit 0; "0 errors in my files" is not a pass). In the report, give the whole-suite count, not the count of the files you ran.
- Commit trailer `Lane: devin`.

## Checked and closed since this morning

| Item | Commit | The lead's check |
| --- | --- | --- |
| E1, admin-svc tests | `72df2244` | 13 of 13 on a database; tests now assert what the code does |
| E2, web typecheck | `0f524aeb` | exit 0 at the time |
| E5, checkout holds, and A4 for a single code | `dc490966` | billing-svc whole suite **679 of 679** on Postgres 16 with Redis |
| E6, sponsor role, items 1 to 5 | `dfe9f147` | sponsors keep the console, facilitators and navigation; impersonating a sponsor gives `sponsor_admin` |
| E6 item 6, stand-in token | `7d951afd` | `auth.test.ts` passes |
| E4, the five dead links | `fcd24301` | gone |
| E3, the activity read's own pool, permit and timeout | `24089867` | `district-overview-item11` and the other overview tests pass, 21 of 21 |
| The web typecheck | at `632b7047` | exit 0 |
| The platform suite | at `632b7047` | 1,820 of 1,820 |
| A5 / B6.12, closed reason list | `acbff3f8` | nine reasons in `schemas.ts:1127`; Codex's checkout shows each one with its own message |

## 1. Paraprofessionals and the learner read (E7). Do this first

This changes who can open a page, so it comes before everything else.

1. **`src/components/teacher/TeacherReads.test.tsx` fails 3 tests.** It renders `@/app/teacher/students/page`, which is now an async server page. Render `TeacherStudentsClient` (the teacher's list, moved unchanged), and add the paraprofessional list's own read-failure and retry case.
2. **Two commits edited the same files.** Codex's `6245b7c4`/`3fefb8b5` and your `dc490966` both changed `ParaprofessionalStudentsList.tsx` and `ResponsiveNavigation.tsx`. Read the merged result. Make sure there is one version, that its failure state uses the hook's real fields (`failed`, `errorCode`, `reload`), and that a paraprofessional's navigation shows exactly the list. Add a test for each.
3. **Refuse on the server.** `TeacherRoleGate` is a client component, so every teacher page under it still runs on the server for a paraprofessional, and its output goes in the page payload. No teacher page loads learner data on the server today, so nothing leaks now. Refuse paraprofessionals on the server for every teacher page except `/teacher/students`, and test one refused page as a paraprofessional without a browser.
4. **`server/core/scope.ts`, `assertCanReadLearner`'s default branch.** It used to let any role without its own case read any learner in the tenant by id; now only admins can. That closes a read that was too wide. It also changes what counselors, case managers and community facilitators can open. Do these three steps:
   - List every route those three roles reach through `assertCanReadLearner`, and what each now refuses.
   - Add a test with today's session for each role.
   - Keep the narrowing, unless the list shows a page that the owner's choice 7 says they keep ("case managers and counselors land on the case workspace they can already open"). If it does, stop and tell the lead.

## 2. The 4.MD.B.4 lesson fix (B6.9, approved by the owner on 16 Dec). The release path waits on it

Build all four parts of `switch-on/proposal-4-md-b-4-objective-coverage.md` as revised in `d218d501`:

- the lesson prompt rule;
- the 4.MD.B.4 teaching segment with eighths and the grade-4 question;
- the pin moving **once** to `lesson-shell/2.7.0`;
- the scorecard.

Requirements:
- The scorecard runs locally on the generated lessons and shows the objective covered.
- The red-team reviewer still never sees `step.teaching` (`shellLessonForRedteamReview`).
- Contracts, pedagogy and Python parity still pass.

If the fix needs the floor lowered, the math check loosened or the reviewer changed, stop and tell the lead.

## 3. The rebuilt homes (E4, E3)

No home is accepted yet, and Codex's held homes patch waits on each one.

1. **The platform home counts sponsor tenants twice.** `services/admin-svc/src/routes/platform.ts:687` already sets `tenantCounts.sponsor = nonprofit + foundation`. `apps/platform-admin/src/lib/dashboard/rebuilt-home.ts:275` adds `nonprofit + foundation` again (the fixture gives 47 where the service total is 42). Fix the builder, and make the test expect the service's total.
2. **The sponsor shape.** Codex's patch fails 20 sponsor cases against your revised builder, because the consumer reads `dashboard.economics` and the sponsor adapter does not supply it. Agree the shape with Codex in one note in your report: which fields exist, which may be absent, and what absent means.
3. **The 30-day input.** Codex's patch fails 2 overview cases because the builder turns the cumulative 1/3/5 fixture into 1/2/2 buckets. Say in your report whether the input is cumulative or banded, with the service line that decides it. Test the real distribution, and keep a rejection test with a genuinely inconsistent window.
4. **Fallbacks.** Check `sped-home.ts:57` (active goals falling back to an IEP count) and `school-home.ts:260-262` (the upcoming list falling back to total obligations). A missing figure is "not read", with its reason. It is never another figure and never `0`.
5. **E3, the measurement.** Your `EXPLAIN` ran on 1,000 `lesson_sessions` rows and shows a sequential scan. The gate measures at **260,000 learners** (`evidence/d14-phase-b-2026-12-14.md`, lines 206 and 215).
   - Seed `lesson_sessions` at that scale; you may change the seed script, but not the thresholds.
   - Report the plan output, row counts and windows. That is also note f.
   - If it needs an index, that is a Gate B item: stop and tell the lead.
6. When a builder is done, say in your report, builder by builder, "ready for acceptance", with its test count. The lead accepts each one before Codex applies anything.

## 4. Support: the approved recipient rule is not what the service does

The approved proposal (`staff-journeys/proposal-d18-support-reply-handoff.md`, section 4; `DECISIONS.md:483`) says a case without its own `requester_email` answers **422**. `services/admin-svc/src/routes/support.ts:1107-1115` instead falls back to the linked user's email, so an operator can send to an address the case never showed them. Do these three steps:
- Remove the fallback.
- Add a test of a case with a linked user and no requester email, which must answer 422.
- Confirm the rule in your wave 2 report.

Codex also asks for the exact permission the incident screen needs. Name it in the same note.

## 5. Approved builds, in this order after sections 1 to 4

1. **B6.5, the fixture account route (approved as written).** Build `switch-on/proposal-fixture-register-route.md` exactly, test mode only, on its own branch from `main` named `devin/fixture-register-route`.
   - First list every row the register transaction writes.
   - Push the branch; the lead opens its pull request when the owner says the fixes are in.
2. **D15 B3 data for areas 2, 6 and 7.** The owner chose "Aivo Learning" (B1.13), so these areas are open. Codex's access, public-site and document screens wait on your reads. Send each read with its contract and tests, one area at a time, and tell Codex in your report which one landed.

## 6. Proposals still owed (write, build nothing)

- **B6.13:** `switch-on/proposal-support-handoff-team-rule.md`, the hand-off team rule. Codex's support patch is held on it.
- **B6.7:** the field that makes a confirmed visual timer or first-then reach the screen. Antigravity has a draft of the same proposal on its machine; one file, yours, with theirs merged in.
- **D4.5:** what the per-customer limit of 1 does to codes already in use, written up for the owner.
- Codex's question: does a sponsor's 30-day report window shorten after a membership change? Answer it in your report.

## Stop and tell the lead when

- a fix needs a migration, a route or a permission that has no owner line;
- a change alters who can open a page and you have no test of today's sessions;
- the lesson fix needs the floor, the math check or the reviewer changed;
- a test can only pass by changing what it asserts about the product.

## 7. Next, after your report of the afternoon list (added 16 Dec, evening)

The lead has received `1a3094b7`, `15c2a0ea`, `f7a19878`, `6a485c25` and `43e88a51`. It is checking the builders for acceptance itself; you have nothing to do on them unless it writes back. Your next items, in order (7.0 first):

### 7.0 The 4.MD.B.4 fix (`53af89c2`): two things left before it is accepted

Checked by the lead:
- the pin moved once, and no file outside a stale worktree still names `lesson-shell/2.6.0`;
- the prompt rule, the new `fraction_difference` focus and the fraction-only segment are as proposed;
- the floor, the math check and the reviewer envelope are untouched;
- ai-svc's prompt, studio and dual-validation tests pass, 352 of 352, and the candidate test passes 4 of 4.

Two things remain:
1. **The lesson-shell suite fails once, on your new segment** (21,962 of 21,963): "copy-lints the generated math-topic and proposal dump". `4.MD.B.4: variable-free prompt introduced a variable: Read each X on the line plot at its fraction tick mark.` A grade-4 learner can read "X" as a variable, which is what the lint guards. Reword the copy ("each mark on the line plot"), wherever the segment says X. Do not change the lint.
2. **Part 4 of the approved proposal is not built.** These are the two diagnostic lines for the next staging run: the reviewer's quoted reason for a rejected fixture lesson carried into `prepareTraces` (fixture learners only), and a refused draft classified as `owned_model_refused` instead of `ai_unreachable`. Build both exactly as section 5 of the proposal says, with their tests. The next staging run is the proof of the whole fix, so it needs them.

### 7.1 Choice 7: the direction you asked for

Your escalation was right to stop. The answer comes from the owner's choice as the gate page worded it: "Case managers and counselors land on **the case workspace they can already open**, as the samples draw it … **Only the paraprofessional part admits anyone new.**" That workspace is the `(staff)` group (`app/(staff)/layout.tsx` already admits `counselor` and `case_manager`; `/staff/me/caseload`, `/staff/caseload`, `/staff/iep/[learnerId]`). It is not the therapist shell.
1. **Take `case_manager` and `counselor` out of `app/therapist/layout.tsx`.** It goes back to `therapist` only, and `roleHomeAdmitsRole` follows. Their `roleHome` becomes the staff caseload (`/staff/me/caseload`, unless the samples draw another `(staff)` page as their landing; name it in the report).
2. **Scope their reads to their own caseload.** Do it from an assignment the platform already records, never tenant-wide. Candidates: the per-learner case-manager capability iep-svc already enforces; `iepServices.providerId`; a caseload assignment, if one exists. Use the same source in `assertCanReadLearner` and `readableLearnerIds`, so a single read and the list agree.
   - Test, with today's session for each role: an assigned learner opens; an unassigned learner in the same tenant is refused; a learner in another tenant is refused.
   - Keep `community_facilitator` refused as now.
3. **If no existing record says which learners are a case manager's or a counselor's, stop.** A new table, migration, route or capability is a Gate B item for the owner. In that case leave both roles refused for single reads, and write the gap into the report in two lines.

### 7.2 The sign-in return path accepts a link to another site

Found on review of `f7a19878`. It is older than your commit: `safeReturnToRaw` in `lib/auth/actions.ts:116` has the same check. Both it and your new `sanitizeReturnTo` in `lib/auth/session.ts` accept any value that starts with `/` and not `//`. So `/signin?returnTo=/\evil.example` passes. Browsers read `/\` as `//`, so the redirect after sign-in (`actions.ts:270`) goes to another site. The same happens with a tab or newline after the first slash.
- Replace both checks with one shared function. Resolve the value with `new URL(raw, "https://aivo.invalid")`, require that origin to stay the same, and reject backslashes and any control or whitespace character before parsing.
- Return the path, search and hash only.
- Add tests:
  - `/\evil.example`, `/%5Cevil.example`, `/\tevil.example`, `//evil.example` and `https://evil.example` are refused;
  - `/parent/home?tab=1#x` passes.

### 7.3 Then section B4 (D20, the rows marked yours) and section C (the rest of PR 604) of `closeout/prompt-devin.md`, in that order

The same rules and the same stop list apply. The test-only fixture route stays on `devin/fixture-register-route` until the lead opens its pull request.

### 7.0b Diagnostics: one point (from the check of `d2f50f82`)

Copy-lint now passes, and the diagnostics test passes 4 of 4. The reviewer quotes go out when the caller is a service and sends `x-fixture-diagnostics: 1`. The proposal says "set exclusively for verified fixture learners". Also require the learner to be a fixture learner, by whatever marker the fixture controller's learners carry. If no such marker exists, say so in the report and leave it as it is.

### 7.4 The rebuilt home builders (added after the lead's acceptance review)

The lead reviewed the five builders you sent: `evidence/builder-acceptance-2026-12-16.md`. **Special education is accepted** for Codex to build against, with two fixes that keep its shape. **District, school, sponsor and platform are not yet.** Fix every item in that file, each with a test that fails first. Then send each builder back as "ready for acceptance".
- Do the shared not-read fix in `shared.ts` first; it touches all four.
- The platform's input types must match the service's real responses, and the tests must use those responses.

This goes after 7.0 to 7.2 and before 7.3.

### 7.5 After the lead's check of `7ecde926`, `badbc357`, `d3d9fe87` and `f16a4f6b` (16 Dec, later)

**Done and checked:**
- **7.1:** `/therapist` is therapist-only again; case managers and counselors land on `/staff/me/caseload`.
- **7.2:** one strict return-path check, used by both callers; it refuses backslashes, encoded backslashes, control characters and other origins.
- **B4.1:** guardian phone omitted.
- **B4.2:** a school administrator now sees only their own schools' queue.

The web auth, scope and teacher tests pass, 587 of 587.

Still owed, in this order:
1. **Case managers' caseload comes from the wrong record.** You scoped `case_manager` and `counselor` by `iep_services.providerId`, the therapist's service line. iep-svc decides a case manager from an active, unexpired `sped_team_memberships` row (`services/iep-svc/src/lib/authz.ts:16,110,192`, role `case_manager` / `team_member`). A case manager who delivers no service line sees no learner at all. Use the same rule as iep-svc's `resolveIepLearnerAccess` (team membership, plus a service line for providers), in both `assertCanReadLearner` and `readableLearnerIds`. Test a case manager with a team membership and no service line (sees the learner), an expired membership (refused) and another school's learner (refused).
2. **integration-svc fails one test after `d3d9fe87`** (883 of 884 on a database). `d20-proposal3-student-matching.test.ts:119` "matches by SIS ID, then email, then existing LTI link" expects one email match and gets 0. The new verified-email rule rejects the fixture's email. Requiring a verified email is right: give the fixture a verified email, and add the case that an unverified email does not match. Run the whole service suite before you push.
3. **The builders** (`evidence/builder-acceptance-2026-12-16.md`, "Second review"):
   - special education is accepted, with the overdue boundary owed;
   - school, district, sponsor and platform are not yet. The defects your fix introduced come first: the ended term shown as 0 days, the two signals for "ended", and "no term calendar found" for a failed read. Then the platform adapter.
4. B4.3 (disconnect): state the supported route and the date source in the report, as B4 asked. Then section C.

### 7.6 After the lead's check of `d6b97387` and `43e88a51` (16 Dec, overnight)

**Done and checked:** 7.5.2 (integration-svc matching fixture), 7.5.4 (B4.3 route and date source in the report). The web builder and scope tests pass (57 of 57), and the platform dashboard tests pass (70 of 70). School and district now word a failed calendar read correctly and no longer say "Due in 0 days". The sponsor's ended term is one signal and no longer shows 0 days. **School, district and sponsor are accepted** for Codex to build against, with one note: the sponsor's not-read voucher panel sets `basis: latest_rows, limit 0`. Give it the same basis as every other not-read panel.

Still owed, in this order:

1. **The case manager caseload read never runs in staging or production.** The web app has its own database (`apps/web/src/server/db/client.ts:116-121` refuses to share the platform database). No web migration creates `sped_team_memberships`, so the new query always fails with "relation does not exist". `isMissingRelationError` swallows that, and the result is the service lines alone, the same as before. The tests pass only because they mock the table. The lead's 7.5.1 instruction was wrong to point you at the table; this is the correction. Two more points if the read ever did run:
   - the family-role filter does not match iep-svc. iep-svc skips `parent_guardian` and `eligible_student` (`services/iep-svc/src/lib/authz.ts:97`); yours skips `parent`, `guardian`, `student` and `learner`;
   - it ignores a learner released from the district (`authz.ts:241`).

   **Do this instead.** Remove `spedTeamMemberships` from `apps/web/src/server/db/schema/iep.ts`, and remove the table read and the error swallow from `scope.ts`. For `case_manager`, ask iep-svc as the wizard already does. Export `fetchCaseloadLearnerIds` from `apps/web/src/server/services/iep/canonical-caseload.ts`; it calls `GET /api/iep/case-manager/caseload`, which applies the membership, state and plan rules. Use its ids together with the service lines, in both `assertCanReadLearner` and `readableLearnerIds`. If iep-svc is unreachable, keep the service lines alone: never widen on a failure. Leave `counselor` and `therapist` on service lines; that endpoint lists case managers only.

   Test it with a mocked iep-svc, not a mocked table:
   - a case manager on the caseload with no service line (admitted);
   - iep-svc down (service lines only);
   - a learner in another school (refused);
   - a teacher, a therapist and a counselor (unchanged, today's sessions).

   This changes who can open a page, so the today's-sessions cases are required.
2. **The comms-svc colour ratchet fails** after `43e88a51` (D15 area 7). `node --test scripts/ci/__tests__/check-design-ratchets.test.mjs` reports `services/comms-svc` at 180 raw colour literals against its record of 171. That is the nine hex values in `services/comms-svc/src/lib/document-layout.ts`. Take them from `NATIVE_TOKENS.access` in `@aivo/design-tokens`; the values are the same. First check that comms-svc's build and start can load that package (its entry is TypeScript source). If they cannot, stop and tell the lead. Do not raise the ledger.
3. **The platform builder is not on any page.** `buildRebuiltPlatformHomeViewModel` and the two new adapters are called only by their tests. With `AIVO_PLATFORM_HOME_V3` on, `/platform` renders `PlatformHome` from `buildDashboard` (`apps/platform-admin/src/app/platform/page.tsx:51-55`). Build nothing new tonight. In your report, either:
   - name the change that would put the builder on the page; or
   - propose deleting it.

   The lead takes the platform home's acceptance from what the page renders.
4. Then section C of `closeout/prompt-devin.md`, as far as it gets.

Run the web scope, auth and teacher tests, and the design ratchet test, before you push.

**Lead, 16 Dec, 06:40 UTC.** You had pushed nothing for two hours, so the lead did 7.6 items 1 and 2:
- **Item 1** (`af50ba22`): the caseload now comes from iep-svc, the table read is gone, and today's sessions are tested.
- **Item 2** (`32188b17`): comms-svc is back under its colour record without raising it. The token package cannot be loaded by `node dist/index.js` yet. If you want the document layout to read `@aivo/design-tokens`, propose giving that package a JavaScript build first.

Still yours:
- **Item 3:** the platform builder, report only.
- **Item 4:** section C.
- **One more:** `services/reports-svc/tests/role-exports.db.test.ts` fails 4 of 7 locally against Postgres. The export job ends `source_unavailable`. It fails the same way with your `pdf.ts` change reverted, and no workflow runs that file. Find out whether it failed on `main` too, and say so in your report.
