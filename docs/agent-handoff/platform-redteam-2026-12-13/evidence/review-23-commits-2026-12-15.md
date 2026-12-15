# Review of the 23 commits behind the `lint-commits` failure (2026-12-15)

From the lead. The owner asked for this check before deciding whether the 23 commit subjects are accepted by the commit-message gate.

## What was checked, and how

- **The commits:** the 23 on `integration/platform-redteam-2026-12-13` whose subjects `lint-commits` refuses on pull request 604 (21 with comma-joined scopes, two with Git's default revert title). They were pushed on 14 and 15 December.
- **The code:** as it stands at `a0dea98d5`, the eighth head of the pull request. A defect that a later commit fixed is listed as fixed.
- **The method:** four independent reviewers read the commits by area. The lead then checked each serious finding against the code. The column "Checked" says how: **run** (the lead executed it), **read** (the lead read the lines named), **reviewer** (reported by the reviewer and not re-checked by the lead).
- **CI:** all 23 commits were already in the seventh head, `ed9e18b25`. There 131 checks passed, 27 were skipped and 6 failed. None of the six failures comes from these commits (`authority-stacks`: `ad7bc6097`; `database`: migrations `0516` and `0518`; `focus-compile-ios`: the iOS Focus plugin; `seed-preflight` and `mobile-e2e-verdict`: the `pr` fixture family; `lint-commits`: the subjects).

Accepting a subject does not accept the code. The commits are in the branch whatever the gate says, and the branch is never force-pushed. Each defect below is fixed by a new commit from its lane.

## Verdict per commit

| Commit | Lane | What it is | Verdict |
| --- | --- | --- | --- |
| `7e37c35db` | lead (earlier session) | Git revert of a mobile flow change | No defect. The covering tests pass 28 of 28 |
| `4a8ec5a97` | lead (earlier session) | Git revert of a CI change | No defect. The covering tests pass 9 of 9 |
| `941ca3ec5` | Devin | DV2-2 accommodations event | No code left: `33bf3999b` reverts it exactly |
| `33bf3999b` | Devin | Revert of `941ca3ec5` | No defect |
| `e6163bddc` | Devin | IEP skill picker list and resolver | No defect |
| `d1f5c33db` | Devin | Release gates and one translation key | No defect |
| `737d0a414` | Devin | Earlier skill references on new objectives | No defect |
| `2f9354206` | Antigravity | Tests of security register access | No defect |
| `b47c5f089` | Devin | Lesson skill references to IEP goals | Minor only (M1) |
| `8f84e97fc` | Devin | Confirmed accommodations in lessons | Minor only (M2, M3) |
| `370589533` | Devin | Pilots list envelope and tabs | Minor only (M4) |
| `d816bb0cf` | Devin | Marketing reads content, no longer manages it | Minor, and one owner decision (O3) |
| `9190397bd` | Antigravity | Tests of the discount path | Minor only: the tests cannot see S3 to S6 (M5) |
| `c0d52da20` | Antigravity | Tests of provisioning and coupon gates | Minor only (M6). It records a known blocker that `ad7bc6097` introduced |
| `c496233ca` | Antigravity | First-then strip and visual timer | The feature never appears (F6). Nothing else breaks |
| `3accddaef` | Antigravity | Shared math keypad | Defect S10, and minor ones (M7) |
| `174713984` | Devin | Lesson practice beside IEP goals | Defect S1 |
| `bfc92ef43` | Devin | Reserved discount code carried to checkout | Defects S3 to S6 |
| `b09f9a0c5` | Devin | Content read access across five consoles | Owner decisions O1 and O2 |
| `839910b5d` | Devin | Help-center intake, migration `0512` | Defect S7 |
| `6c778ee69` | Devin | Case numbers, migration `0513` | Defect S9 (recorded earlier), and minor ones (M8) |
| `b403801d6` | Devin | Replies, case actions, hand-offs, migration `0514` | Defects S2, F1, F2, L2, L3 |
| `8bbb4545d` | Devin | Lookup, learner context, consent request, migration `0515` | Defects S8, F3, F4, F5, L1, L4 |

Eight commits have no defect. Six have minor ones only. One adds a feature that nothing switches on. Eight change what a user or an operator gets, in a way that is wrong or that needs the owner's decision.

Both Git revert commits (`7e37c35db`, `4a8ec5a97`) carry a co-author trailer that names a model. That breaks rule 12 and cannot be reworded on a shared branch.

## S: wrong behaviour once deployed

| # | Commit | Where | What is wrong | Checked |
| --- | --- | --- | --- | --- |
| S1 | `174713984` | `services/learning-svc/src/routes/lesson-context-internal.ts:36-41` and `:205` | The count of independent lesson completions shown beside an IEP goal is wrong in both directions. It requires `supportLevel === 0`, but lessons start at rung 1 (`scaffold-fading.ts:59-61`; Lesson Studio always writes 1), and the classifier treats rung 1 as independent. Its exclusion list names outcomes the only writer never stores (`adaptive-lesson-planner.ts:1433-1438`; `packages/pedagogy/src/adaptive/types.ts:499-505`), so at rung 0 a lesson done with hints, or scored below 80%, is counted. A learner with five independent lessons at rung 1 shows 0. The card is on web and mobile with no flag | read |
| S2 | `b403801d6` | `services/admin-svc/src/routes/support.ts:79-106`, used at `:1492` and `:1579` | The owning-team rule for hand-offs rests on read capabilities other roles hold. Every staff role holds `platform.read`, so any of them lists and resolves `devops` and `engineering` hand-offs; Sales (`billing.read`) resolves `finance`; DevOps and Engineering (`security.read`) resolve `security`. **Already with Devin** (`cutover/pr-604-devin.md`, support finding 1) | run (the capability table printed from `hasPlatformCapability`) |
| S3 | `bfc92ef43` | `services/billing-svc/src/routes/plans.ts:591-601` | A parent who reserves a single-use discount code cannot use it. The reservation claims the one slot (`discount-reservations.ts:189`); checkout then runs the full validity check, budget included, before it reaches the step that would recognise the held slot, and answers 422 `campaign.exhausted`. Bulk codes default to single use (`coupons.ts:536`). The check at line 598 is older; this commit makes it the path the web app uses | run (on Postgres, with the route's own functions: after the reservation, `validateCouponRow` returns `exhausted` with 1 of 1 used) |
| S4 | `bfc92ef43` | `plans.ts:591-628` | With no code sent, checkout now picks up the caller's live reservation. If checkout refuses that code, every checkout for that user and tenant is refused, at full price too, until the reservation expires (up to 60 minutes). No route lets the parent release it. Three ways in: a single-use code (S3); a code with no published price campaign, which the redeem route accepts because it does not run the campaign gate; a code limited to another plan, which `t1-checkout-stripe-body.test.ts:435` pins as intended (owner decision O5) | run for the pick-up and the single-use case; read for the rest |
| S5 | `bfc92ef43` | `discount-reservations.ts:104-121`; `apps/web/src/components/parent/LearnerPlanManager.tsx:63` | The pick-up finds only reservations in status `reserved`, and the web app keeps the code in page state. A parent who starts checkout, returns from the payment page without paying and starts again gets a session at full price with no message | read |
| S6 | `bfc92ef43` | `discount-reservations.ts:218-232`; `LearnerPlanManager.tsx:105` | A second checkout re-binds the same reservation to the new session. Two checkouts for two learners can both carry the discount while one redemption is counted. Whether a household gets the discount once per learner is owner decision O6 | read (the reviewer ran it on the tests' in-memory database, which ignores query conditions) |
| S7 | `839910b5d` | `apps/help-center/src/lib/support.ts:233` (field at `:49`); `services/admin-svc/src/routes/support.ts:422-425` | The help-center sends its optional free-text field "Account or organization ID" as `tenantId`. The intake refuses anything but a UUID with 400. The help-center keeps the request in its own store as received, does not retry, and still confirms to the visitor. So a visitor who types a school name or an email there never reaches the staff queue. It takes effect when `SUPPORT_SVC_URL` is set for the help-center | read |
| S8 | `8bbb4545d` | `support.ts:1816-1831` | When a case has no requester account, learner context returns up to 20 learners of the case's whole tenant, in no order, with names unmasked for Support. Any visitor can file such a case with an organisation id. Owner decision O4 | read |
| S9 | `6c778ee69` | `packages/db/drizzle/0513_support_tickets_case_number_and_sla.sql:19` | The backfill updates every ticket. A ticket whose user is under an erasure fence makes the fence trigger refuse the write, and all pending migrations roll back. **Recorded earlier and with Devin**; the owner has the read-only count query | run (earlier, on a scratch database) |
| S10 | `3accddaef` | `packages/learner-ui/src/mathKeypadModel.ts:231-233`; the same rule in `packages/stage-engine/src/scene-engine.ts:349-351` | After the fraction key, each typed character fills the first open slot, so the second digit of a numerator goes into the denominator. Keys fraction, 1, 2, 5 give `1/25`; fraction, minus, 3, 4 give `-/34`. Typing 12, then the fraction key, then 5 gives `12/5`. The approved sample keeps the caret in the numerator until "/" is pressed | run |

## F: features that do not work, and fail closed

| # | Commit | Where | What is wrong | Checked |
| --- | --- | --- | --- | --- |
| F1 | `b403801d6` | `support.ts:1230-1235` and `:1293-1298`; `services/comms-svc/src/routes/notifications.ts:1762-1765` and `:1876-1879` | "Resend invitation" and "sign-in recovery" post a body without `acceptUrl` or `resetUrl`. comms-svc requires them and answers 400. Neither route creates an invitation or a reset token. Both actions send nothing, answer 200 with delivery `failed`, and write that on the case. The test's stub answers 202 to any path | read (both sides) |
| F2 | `b403801d6` | `support.ts:1336` | The step-up scope `mfa:reset` is not in `STEP_UP_SCOPES` (`packages/security/src/index.ts:248-272`). identity-svc refuses to start a step-up for an unknown scope (`step-up.ts:372`), so with step-up enforced, as production requires, MFA reset always answers 401 | read |
| F3 | `8bbb4545d` | `support.ts:1876` | The same for `impersonation:start`; the registered scope is `user:impersonate`. The Support View request always answers 401 in production | read |
| F4 | `8bbb4545d` | `support.ts:1677`, `:1805`, `:1906` | `canAccessTicket(actor, ticket)` passes the row where a tenant id is expected, so an operator bound to a tenant is refused their own tenant's cases on these three routes. **Already with Devin** (support finding 5) | read |
| F5 | `8bbb4545d` | `packages/db/drizzle/0515_support_consent_requests.sql`; `support.ts:1956-1970`; `services/family-svc/src/routes/support-consent.ts:52-97` | The new table is a second consent store that nothing reads. Support View start is in identity-svc and reads `support_view_consent_requests` (migration `0452`), which the proposal said to reuse. An approval here unlocks nothing while the case and the audit log say the customer approved. Nothing notifies the customer or lists their requests. The request and the answer are accepted for a LEARNER account | read (a search of services, apps and packages finds one writer and one answer route) |
| F6 | `c496233ca` | `packages/learner-ui/src/regulationSupportsModel.ts:63-91`; mounts at `LessonShellClient.tsx:1560` and `apps/mobile/src/screens/TutorStage.tsx:1298` | Nothing in the repository sets `firstThen`, `visualTimer` or `regulationSupports` on the render profile, and its support chips come from a fixed table without either (`packages/lesson-shell/src/adaptation.ts:166-181`). The strip and the timer render for no learner. The tests pass because they inject the tokens directly | read |
| F7 | `c0d52da20` | `apps/platform-admin/src/lib/platform-api/index.ts:187-198` | The console sends no idempotency key and no step-up proof, so coupon creation answers 428. Introduced by `ad7bc6097`, not by this commit. **Recorded earlier and with Devin and Codex** | read (earlier) |

## L: latent, live as soon as a fail-closed defect above is fixed

| # | Commit | Where | What is wrong | Checked |
| --- | --- | --- | --- | --- |
| L1 | `8bbb4545d` | `0515_support_consent_requests.sql:9` | `subject_user_id` references `users` with no delete rule. Once a person is the subject of one consent request, deleting their account or erasing their data fails on the foreign key; identity-svc's delete does not touch the table. Blocked in production today only by F3 | run (on Postgres: `DELETE FROM users` fails with `support_consent_requests_subject_user_id_fkey`) |
| L2 | `b403801d6` | `support.ts:1368-1371` | The MFA reset clears the secret and `mfa_enabled` but leaves `mfa_method = 'totp'`, WebAuthn credentials and recovery codes. identity-svc picks the challenge from `mfa_method` (`mfa-initiate.ts:49-63`), so an account with forced MFA is asked for a code it can no longer produce. Blocked today by F2 | read (the lock-out itself is the reviewer's reading) |
| L3 | `b403801d6` | `support.ts:1187-1200` | The target account is found with `ilike(users.email, value)` unescaped, first row, no order. `_` matches any character, so `jo_lee@` can match `jo.lee@`. For a case without a tenant the match is platform-wide. Recovery and MFA reset would act on that account. Limited today by F1 and F2 | read |
| L4 | `8bbb4545d` | `support.ts:1817` | The learner list by `userId` has no tenant condition. Once F4 is corrected, an operator bound to a tenant who opens a case naming another tenant's parent reads that parent's learners | read |

## M: minor

- **M1, `b47c5f089`:** the IEP event's `occurredAt` is the time of emission, not of the lesson (`mastery-signal-emitter.ts:324`). A completion back-filled by the reconciler is dated a day or two late in the IEP observation. Read.
- **M2, `8f84e97fc`:** the tutors hub replaces a no-profile lookup with a bare one and drops the confirmed supports (`lesson-shell.ts:1385-1387`), so it shows a lesson as ready that `/prepare` then refuses for a support the device cannot deliver. Read.
- **M3, `8f84e97fc`:** for a learner with no approved profile, the tutor teaching contract lists no required support, so a confirmed support cannot refuse a tutor session (`services/tutor-svc/src/lib/teaching-contract.ts:562-570`). May be intended; owner decision O7. Reviewer.
- **`174713984`, with S1:** its test seeds outcomes production never writes, so it passes on the wrong rule; `estimate` may be null for every learner in production if the mastery model is off there (reviewer, not settled); no test for unrelated staff in the same tenant.
- **M4, `370589533`:** the pilots list filters on `'EXPIRED'` and `'CANCELED'`, which the status enum does not have (`pilot-status.ts:174`; the enum has `CANCELLED`). A cancelled pilot appears in neither tab. Read. A repeated `tab` or `q` query key would throw (reviewer).
- **`d816bb0cf`:** the generated capability matrix (`docs/platform-capability-matrix.md`) still lists Marketing under content manage. Reviewer.
- **`b09f9a0c5`:** one leg of the new learning-svc role test passes with any permission list, so it cannot fail for what it names. Reviewer.
- **M5, `9190397bd`:** the test's in-memory database ignores every query condition, so it would pass if the reservation lookup lost its user, tenant or status filter. Reviewer.
- **M6, `c0d52da20`:** the two `it.fails` cases stay green after a correct fix, because the fix passes the step-up grant in from the caller. Reviewer.
- **M7, `3accddaef`:** an unfinished fraction (`3/□`) can be submitted from the tutor math beat, and `hasUnfilledMathSlot` has no caller (run). The physical keyboard on Stage scenes accepts digits only, so `/`, `.`, `-` and brackets typed there are dropped (read); no Stage scene at this head expects such an answer (reviewer). Brackets and the fraction key are offered on surfaces whose parser refuses them (reviewer). On a tablet the keys overlap in the mobile spatial answer card, and on web the keypad is wider than its column between about 761 and 1339 px: both computed from the styles by the reviewer, neither rendered. `MathWorkbenchNative.test.tsx` sits in a directory the mobile test run does not collect (reviewer).
- **`c496233ca`, with F6:** the planned time is read from `estimatedSeconds`, which no step has, so the timer could only count up; on mobile the timer restarts after a break; First and Then can show the same word; the web arrow does not mirror in right-to-left locales; one test block claims to check the clock reset and does not. Reviewer.
- **M8, `6c778ee69`:** `lpad(n, 6, '0')` truncates, so ticket 1,000,000 gets `SUP-100000` and the unique index refuses it and every later insert (run: both values give `SUP-100000`). `oldestOpenAt` is parsed as local time, right only while admin-svc runs in UTC (reviewer). The backfill test runs its own copy of the SQL (reviewer).
- **`b403801d6`, reply path:** the email leaves before the record exists and is not idempotent; any 2xx is stored as queued (**both already with Devin**); `first_response_at` is set when delivery failed; the route shares a limiter of five emails per recipient per hour. Reviewer.
- **`8bbb4545d`:** a decided consent request can be decided again, and two answers at once both write; a `subjectUserId` that is not a UUID falls back to the case's user without an error. Reviewer.
- **`839910b5d`:** `requester_email` and `requester_name` are new personal data with no erase or export path, for people who have no account. Reviewer.

## O: decisions for the owner

| # | Question | From | Lead's recommendation |
| --- | --- | --- | --- |
| O1 | May Marketing read learner-level correction records? `resolveCorrectionReader` (`services/learning-svc/src/routes/corrections.ts:111-121`) gives any holder of `content.read` an all-tenant read of incidents, impact records, receipts and jobs. Impact records carry tenant id, learner id, record id and lineage. The file's own header still says every other role is refused. D18 does not approve widening a role's access to learner data | `b09f9a0c5` | No. The content reader sees the incident summary. Impact records, receipts and jobs stay with the platform admin and the tenant's own administrator |
| O2 | May a holder of `content.read` read the reviewer registry (name, contact email, user id, qualification)? `content-reviews.ts:507` | `b09f9a0c5` | No |
| O3 | Should Marketing read safety incidents? The moderation read routes still need `content.manage` (`owner-route-policy.ts:333-336`), which Marketing held on `main` and no longer holds, while the console still gives Marketing the AI governance screen | `d816bb0cf` | The owner's choice. If no, remove the screen from Marketing's console table; if yes, move the three read routes to `content.read` |
| O4 | Should a case with no requester account show any learners? (S8) | `8bbb4545d` | No learners without a requester account |
| O5 | May a reserved code that does not fit the chosen plan stop a checkout that sent no code? (S4) | `bfc92ef43`, `9190397bd` | No. A checkout with no code proceeds at full price and says which code did not apply |
| O6 | May one code discount more than one learner in a household? (S6) | `bfc92ef43` | The owner's choice; the per-user limit suggests once |
| O7 | Must a confirmed support be required in a tutor session when no profile is approved? (M3) | `8f84e97fc` | The owner's choice, with the clinical lead |
| O8 | In account lookup, unmasking needs only that the operator names any open case they can access; results are not limited to that case's tenant or requester (`support.ts:1670-1681`). An operator with no tenant binding can read unmasked names and emails across tenants, 25 a query, and the audit row stores a count, not the query | `8bbb4545d` | Limit unmasked results to the case's tenant, and record the query in the audit row |

**The owner answered all eight on 2026-12-15: "Adopt all eight"** (the lead's recommendations as put to the owner that day; recorded as D22 in `DECISIONS.md`). Two recommendations were made definite when put to the owner: O3 is no, and the console does not show Marketing a page that answers 403; O6 is once per code, in line with the code's per-user limit, unless a campaign says otherwise. O7 stays as built and goes to the clinical lead.

## What was not checked

- No browser, simulator or device rendered anything. The two keypad layout findings are arithmetic from the styles.
- The checkout findings were not run against the payment provider. S3 and the pick-up in S4 ran on Postgres with the route's functions; S5 and S6 were read.
- comms-svc and identity-svc were not run for F1, F2, F3 and L2; both sides of each call were read.
- The Postgres here is 16; CI uses 18.
- The reviewers' own test runs skipped most database suites, because no database was running for them. CI runs those suites, and they passed on the seventh head.
- Whether production sets the mastery model on (the `estimate` question under S1), and whether any operator in production is bound to a tenant (F4).
