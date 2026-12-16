# Pull request 604: items for Devin (2026-12-15)

From the lead. Read `SHARED-BRIEF.md` first; every rule there holds. Push to `integration/platform-redteam-2026-12-13` only. No test is skipped, loosened or deleted to make a check pass. Report in `report-devin-wave2.md` under a heading "Pull request 604".

The pull request from the integration branch into `main` failed 28 jobs on its fourth head, `cf498bf24`. The lead read every log. Most causes are fixed by the lead and listed in part 3 so that you can check them. Two items need you, and two need an answer.

## 1. Coupon creation through the staff console does not work (D18 T14)

Since `ad7bc6097`, `POST /api/billing/admin/coupons` and `/bulk` refuse a request with no `Idempotency-Key` (428) and no step-up proof for `config:update` (401). The route is right. Three things in front of it were not brought along, so on this branch no staff member can create a coupon by any path.

| Where | What is wrong |
| --- | --- |
| `services/admin-svc/src/routes/billing-coupons.ts:40-62`, `proxyToBilling` | Forwards `authorization` and `content-type` only. `Idempotency-Key` and `x-step-up-token` are dropped, so every create through the proxy gets 428 |
| `e2e/tests/fullstack/enterprise-positive.fullstack.spec.ts:121-143` | The FINANCE journey creates and disables a coupon through the live proxy and gets 428. The `authority-stacks` job fails on it, and the 10 journeys after it did not run |
| `e2e/fullstack/launcher.ts:465-499` | Issues a step-up proof for `user:impersonate` only. The finance principal has none for `config:update` |
| `apps/platform-admin/src/lib/platform-api/index.ts:187-198` and `CouponsClient.tsx` | The console client sends neither header. Two `it.fails` cases in `apps/platform-admin/src/app/platform/coupons/__tests__/t14-coupon-console-contract.test.ts` pin this "until Devin updates" |

What is needed:

1. The proxy forwards those two headers on coupon writes, and no other new header. Add a test at the proxy that shows both arrive at billing-svc and that a request without them still gets billing-svc's own 428 and 401.
2. The launcher gives the finance principal a real step-up proof for `config:update`, issued by identity-svc's own issuer as the impersonation proof is.
3. The journey completes step-up, sends an idempotency key, and still creates and disables a coupon through the live proxy. A journey that accepts 428 as success is a weakened test.
4. With Codex: the console asks for step-up before a coupon write and sends both headers. The two `it.fails` cases then become `it`.

**Update, 2026-12-15, 16:25 UTC: the lead did items 1 to 3. Do not redo them.** The commits are `34a134ba3` (the proxy and its test) and `2df5fecb4` (the launcher, the runtime helper and the journey), and they are on this branch since its tenth head, pushed on the owner's word on 15 Dec. Pull before you touch these files. Item 4 is still yours, with Codex. What you need to know:

- The proxy forwards `Idempotency-Key` and `x-step-up-token` on coupon create and bulk create only, as the caller sent them. Reads and disable carry neither. If you put step-up on another coupon route, forward the headers there too and extend `services/admin-svc/tests/billing-coupons-forwarding.test.ts`.
- The certification launcher started billing-svc without `IDENTITY_SVC_URL`, so the step-up check answered `verifier_unreachable`. The launcher now sets it. Deployed pods take it from the `aivo-svc-urls` ConfigMap.
- A replay with the same key returns the stored body with `replayed: true` added. The journey pins that, so tell the lead before you change the replay answer.
- The certification stack runs with step-up enforcement off (`ADMIN_ENTERPRISE_STEP_UP_AUTH` is on by default only in production mode), so the lane records the create as `stepUp: skipped`. With the flag on, the coupon journey passes and records `verified`, and the lane then stops at the tenant rename, which answers 401 for scope `tenant:suspend`. Turning the flag on in the lane is the lead's follow-up. Tell the lead if a journey of yours writes through a step-up route.

## 2. A discount code with no price campaign is now refused: say what happens to the codes that exist

`priceCampaignGate` (`services/billing-svc/src/lib/price-campaigns.ts:528-549`) now returns `inactive` when a DISCOUNT code has no `billing_price_campaigns` row. The household quote (`household-billing.ts:1079`) and web checkout (`routes/plans.ts:618`) both call it. This is the fix MK-4 asked for. It has two consequences nobody has recorded:

- The coupon console still creates DISCOUNT codes with no campaign row. Such a code can be created and can never be applied.
- Any DISCOUNT code that exists in production today without a published campaign stops applying when this branch deploys.

Please write, in your report:

1. A read-only query that counts active DISCOUNT codes with no published campaign, for the owner to run or approve against production. Do not run it against production yourself.
2. The smallest option for each consequence (for example: the console creates the campaign row in the same request; existing codes get a campaign through a reviewed backfill, or are left to lapse), and what the parent sees at checkout in each case.

The lead puts this in the pull request's list of production changes and asks the owner.

## 3. What the lead changed in your lane: please read each

All are on the integration branch once the lead's batch lands (commits with `Lane: lead`). Say in your report if any is wrong.

| Area | Change | Why |
| --- | --- | --- |
| `services/billing-svc/tests/coupon-rbac.test.ts`, `access-token-authority.test.ts` | Both start the identity stub your T14 tests use and send the idempotency key and step-up proof. Assertions unchanged | Four cases failed with 428 in `migration-cycle` (required) and two other jobs |
| `services/billing-svc/tests/household-campaign.test.ts` | The fixture also inserts a published campaign for the code | Two cases got `inactive` (part 2 above) |
| `services/integration-svc/__tests__/feature-gates.test.ts` | The case now asserts both the 403 for a caller with no role and the 400 for a district admin with no vendor | D20 N2 put the role check before validation; you updated `enterprise-flag-gating.test.ts` and missed this file |
| `services/learning-svc/src/routes/__tests__/lesson-shell.complete-atomicity.test.ts` | The expected effect keys include `mastery-updated:<session>:<skill>` | `b47c5f089` added the IEP mastery event to the completion transaction |
| `services/admin-svc/src/lib/owner-route-policy.ts:95`, `routes/content-sufficiency.ts:345` | The read list is `curriculum.read`, `content.read`, `content.manage`, in that order | `b09f9a0c5` put `content.read` first, and a refusal names the first entry, so the F3 refusal test failed. Who may read is unchanged |
| `services/admin-svc/tests/platform-capability-authz.test.ts` | The create and delete case runs as the platform admin; a new case refuses Marketing with `content.manage` | `d816bb0cf` made Marketing read-only (D18 choice 5) and left the old case |
| `services/iep-svc/src/routes/schemas.ts`, `lesson-context.ts` | `getIepGoalLessonContext` is on `INLINE_ROUTE_OPERATION_IDS`, and the route takes it through `inlineOperation` | The api-client drift test reported the id as stale |
| `services/family-svc/src/routes/schemas.ts`, `support-consent.ts`, `test/d18-proposal12-support-consent.test.ts` | The consent decision route has a response schema; its test moved from `tests/` to `test/`, uses `dbSuiteSkip()`, and is in the certification manifest | The OpenAPI coverage ratchet failed, and the test sat outside the service's test glob, so no job ran it |
| `apps/web/src/components/parent/CouponRedemptionCard.tsx:125` | Passes the typed code to `onDiscountReserved` | `bfc92ef43` read `res.data.code`, which billing-svc does not send and the type does not have; the web typecheck failed |
| `apps/web/src/lib/api/checkout-tutor-fallback.test.ts:117` | The captured body keeps its declared type | The compiler narrowed it to `null` |
| `ml/evals/registry/suites/edu-eval-2.1.4.json`, `ml/tests/test_curriculum_grounding_suite.py` | Suite 2.1.4 registered, superseding 2.1.3 | `cdbde8560` changed `prompt_builder.py`, a pinned evaluator file |
| `.github/workflows/ci.yml` | Three script tests of yours now run in CI | `check-script-tests-run` found them in no workflow |

## 4. Two questions

1. `GET /api/admin-svc/audio/pronunciation` still needs `content.manage` (`owner-route-policy.ts:273`). Marketing reads content under D18 choice 5 and is refused this list. Intended, or a sixth read to reconcile?
2. `services/assessment-svc/tests/prelearner-external-delivery.test.ts` is outside that service's `test/` glob on `main` too, so no job runs it. Move it, or say why it stays.

## 5. Still open from earlier rounds

- The erasure fence for `integration_family_notices`, `roster_guardian_contacts` and `user_external_identities` is migration `0521`. The owner approved it on 2026-12-15; it is commit `343ea998c` by the lead and reaches the integration branch with the lead's next push. Do not add a second one.
- The rows marked Devin in the table "Open after the approval" in `lead-status.md` (D20) stand, guardian phone numbers from Clever among them.

## Added 2026-12-15, after the fifth head (`336bca953`)

### A race between four assessment-svc test files (exists on `main`; needs you)

`db-certification-assessment` failed one case of 494 on `336bca953`. It passed on the head before, and nothing in assessment-svc changed between the two.

- **The case:** `services/assessment-svc/test/baseline-finalize-e2e.test.ts:351`, "§I: reconciliation worker finalizes a completed-but-unfinalized session exactly once". It asserts `stats.finalized >= 1` and got `{"scanned":3,"finalized":0,"alreadyFinalized":2,"blocked":1}`.
- **The cause:** `reconcileUnfinalizedBaselinesOnce` sweeps every eligible session in the database (`src/jobs/baseline-finalize-reconciliation.ts:97-112`), and four test files call it: `baseline-finalize-e2e`, `p07-four-area-certification` (line 1074), `baseline-finalization-state` (lines 451 and 502, in loops of up to 20 sweeps) and `baseline-run-authority` (line 428). The suite runs its files in parallel against one database (`tsx --test test/*.test.ts`). When another file's sweep runs between this test's back-dating of its session and its own sweep, that sweep finalizes the session first, and this test's sweep then counts it as already finalized. `already_finalized` is only returned when a row the sweep selected as unfinalized was committed by another finalizer before the row lock (`src/services/baseline-finalizer.ts:546` and `:1539`).
- **Not confirmed by a second observation.** The log shows the stats above and no other finalizer for that session; the other files sweep with a silent logger.
- **The four files and the worker are the same on `main`,** so the merge commit of any pull request can fail the same way.
- **Proposed fix (not built):** every test that calls the sweep holds one Postgres advisory lock, on its own connection, from before it back-dates its session until after its assertions. Sweeps then never overlap, and no assertion changes. `p07-four-area-certification` asserts the same count at line 1075 and is exposed in the same way.
- **Do not** change `stats.finalized >= 1` to accept an already finalized session: the test would then pass when the worker did nothing.

**Update, 2026-12-15, about 17:20 UTC: it happened again, and the lead built the proposed fix. Do not redo it.** `db-certification-assessment` failed the same case with the same counts on the tenth head, `ad828ae08` (job 152706374491), and the owner sent the lead the failed job's page. `verify`, a required check, needs `db-certification-assessment`, so the race can hold up a merge. The commit is `3068c6cac` on this branch since its eleventh head.

- **The fix is the one proposed above.** `test/helpers/reconciliation-sweep-lock.ts` holds one Postgres advisory lock in a transaction on its own connection. Five tests take it from before they back-date a run until their last assertion: section I of `baseline-finalize-e2e`, case C8 of `p07-four-area-certification`, the two sweep tests of `baseline-finalization-state` and the consent test of `baseline-run-authority`. With whitespace ignored the diff of the four test files is 24 added lines and no removed line: no assertion changed.
- **Two more ways the same race could fail a test,** found while wrapping them and closed by the same lock: the fairness test of `baseline-finalization-state` asserts the order of two back-dated runs before it sweeps, and both files that sweep twice assert that the second sweep finalizes nothing.
- **A new test that back-dates a run for the sweep, or calls the sweep, must take the lock too.** `baseline-response-time` already avoids the sweep by calling the finalizer for its one run.
- **Not closed by the lock:** a run that any test leaves awaiting finalization for more than the worker's ten minutes of real time becomes eligible without back-dating, and the certification run takes about seven. Nothing fails on that today.

### Three deploy risks in your lane that no check on #604 shows

The lead found these while writing the pull request's description. Each passes CI and can still stop or change a deploy. Please answer each in your report; none is fixed.

1. **`0513_support_tickets_case_number_and_sla` can stop on real data.** Its backfill (`UPDATE "support_tickets" t ... WHERE t.id = n.id`, line 19) updates every ticket. If a ticket's user is under a privacy erasure fence, the fence trigger refuses the write (`subject_erasure_fenced`; the lead reproduced it on a scratch database), and the migrator applies all pending files in one transaction, so all nine roll back. `0478_sped_decision_rule_canonical.sql` skips fenced subjects for this reason (lines 88 to 90). Please say how `0513` should treat a fenced user's tickets: skip them and leave `case_number` null (then the `SET DEFAULT` and the partial unique index need a look), or number them through a path the fence allows. A change to an applied-nowhere migration is still a migration change, so it goes to the owner as a Gate B line. The owner has been asked to run this read-only count in each environment; above zero, `0513` fails as written: `SELECT count(*) FROM support_tickets t JOIN privacy_erasure_fences f ON f.subject_id = t.user_id AND (t.tenant_id IS NULL OR f.tenant_id = t.tenant_id);`
2. **Erasure planning after `0516` and `0518`.** Both add an `ON DELETE CASCADE` child of `users` or `learners`. The erasure planner refuses a plan (409 `privacy_cascade_policy_review_required`) when a table its approved manifest marks for purge has a cascade child the manifest does not also mark. The lead did not read the stored manifest. Please confirm whether erasure and retention plans still build after the two migrations, with a test on a database that has them applied, and bring the export and erase handlers for `roster_guardian_contacts` and `integration_family_notices` with it (already open under D20).
3. **The two public start routes.** `GET /api/auth/sso/clever/start` and `GET /api/auth/sso/google/student/start` need no sign-in and have no flag. Each call for an existing tenant inserts a row into `sso_oauth_transactions` (Clever also writes an audit event), and nothing removes expired rows. `CLEVER_SSO_REDIRECT_URI` and `GOOGLE_STUDENT_SSO_REDIRECT_URI` are in no manifest and default to `https://api.aivolearning.com/...` (`services/identity-svc/src/routes/verified-provider-sso.ts`, lines 172 and 455), so staging would send a learner to production's callback. Please say: what limits the rate of the start routes, what removes expired transaction rows, which value each environment sets for the two redirect settings and where, and whether the gateway exposes the routes today. The lead holds the web forwarding entries for these four routes until this is answered.

### The support routes of D18 proposals 2, 3 and 12: one fix by the lead, six findings for you

The lead applied Codex's held console patch (`staff-journeys/support-ui-proposal-2.patch`) on a side branch, read the handlers it calls and had a second reader check the patch against them. The console part passes its checks. **The patch and its five proxy entries stay held** because of the service findings below: the console proxy is the door to these routes for staff, and the lead will not open it while they stand. Line numbers are `services/admin-svc/src/routes/support.ts` at `812be28de`.

**Fixed by the lead, please read (`812be28de`).** `GET /support/handoffs` and `PATCH /support/handoffs/:handoffId` skipped the tenant rule the case routes apply (`canAccessTicket`). An operator bound to one tenant listed another tenant's hand-offs, with their reason and resolution note, and could resolve them. The list now filters to the operator's tenant when the operator is bound to one, and the update answers 404 before the team check. A new case in `tests/d18-proposal2-reply-fixes-handoffs.test.ts` fails on the code before. Operators with no tenant binding are unaffected. The ten support test files pass 56 of 56 on Postgres.

**Not fixed, yours:**

1. **"A non-owning team cannot resolve a hand-off" does not hold for four of the five teams** (proposal 3's acceptance line). `HANDOFF_TEAM_READ_CAPS` and `HANDOFF_TEAM_RESOLVE_CAPS` (lines 79 to 93) rest on read capabilities that other roles hold. Run against the built capability policy: every staff role holds `platform.read`, so any role, Customer Care, Sales and Marketing included, can list and resolve `devops` and `engineering` hand-offs; Sales holds `billing.read`, so it can resolve `finance`; DevOps and Engineering hold `security.read`, so they can resolve `security`. Only `content` resolution (`content.manage`) is narrow. The existing test checks Support against `finance` only. A fix needs one resolve-level capability per team, or the roles named; either is a change to the capability policy, so it goes to the owner as a Gate B line. Please propose it.
2. **A send whose outcome is unknown is recorded as failed, and the email leaves before the record exists.** `sendCommsInternal` (lines 125 to 151) returns `failed` on a 5 second timeout or any network error, so a reply that comms accepted late is stored and shown as "Email delivery failed", and the operator is led to send it again. The reply route calls comms before its transaction (line 1123 before 1132): if the transaction fails the customer has the email, the route answers 500 and no reply row exists. Please separate "refused" from "not known", write the reply row before sending and update it after, and give comms an idempotency key so a second send of the same reply is dropped.
3. **Account lookup, `type=tenant`: Customer Care receives the tenant's name unmasked with `masked: true`** (lines 1721 to 1725). Proposal 12 lists the tenant name in the card, but a family tenant is named after the parent (identity-svc names it "<parent name>'s Family"), so the name the account branch masks is readable through the tenant branch. The flag is also wrong for Support without an open case (`masked: false`). The console patch only ever sends `type=account`, so this is reachable by a hand-made request. Please mask family tenant names for a masked caller or refuse the type, and make the flag true to the row. The owner is told, because it is a privacy point.
4. **A hand-off update has no state precondition** (lines 1556 and 1590 to 1602). Any allowed status is written whatever the current one, so a second team member with a stale list can move a resolved hand-off back to acknowledged, with `resolvedBy` and `resolvedAt` left set. Please refuse a change out of `resolved` or `declined` with 409.
5. **`canAccessTicket(actor, ticket)` passes the row where the function takes a tenant id** (lines 1677, 1805 and 1906; signature at 164). It fails closed: an operator bound to a tenant is never unmasked and is refused learner context and the Support View request for their own tenant's cases. `ticket` is `any`, so the compiler does not see it. Passing `ticket.tenantId ?? null` widens access to what was intended, so it is yours to change and test, not the lead's.
6. **Outside production with no mail provider, comms answers 202 and the reply is recorded as queued** (lines 143 to 147), so staging shows "Email queued" for a message nobody receives. Please carry the provider's dev-mode answer through, or say in the staging runbook that a queued reply there proves nothing about delivery.

Also from the second reader, lower: the inbox returns the newest 100 hand-offs of any status, so old open items fall out of view; the lookup's search term travels in the query string of a `GET`, so please confirm it is not written to access logs.

## Added 2026-12-15, after staging run 1300 failed twice (not a #604 item; it blocks certification of `main`)

### No lesson for `4.MD.B.4` passes the gates on staging

Staging run 1300 on `b42e412a8` could not be certified: the fixture learner's next lesson is `ccss-math.4.MD.B.4` (tutor nova, cell `gen-nova-ccss-math-4-md-b-4-g4-d4`), and between 12:09 and 12:16 UTC on 15 Dec every candidate was refused. The evidence is in `lead-status.md`, "Run 1300, second attempt", and in Diagnose — Identity Auth runs 27 to 30.

| Stage | Result | Codes |
| --- | --- | --- |
| ai-svc `deterministic_math` | 3 of at least 7 drafts refused | `arithmetic-statement-false`; reasons `claim-fraction-before-end` (path `steps[6].items[3].t`) and `claim-fraction-before-word` (path `steps[3].choices[0].t`, twice) |
| Red-team review | 5 of 5 candidates rejected | `objective_teaching_quality` and `resource_content_accessibility` each time; `unkeyed_order_solution` once |

Please find out which it is for each stage: drafts that are wrong, or a check that misreads them. For the math check the question is whether a measurement in fractions of a unit, or a mixed number, is read as a false arithmetic claim (you fixed a case like this for `4.NF`). For the review, what does `resource_content_accessibility` ask of a lesson whose resource is a line plot, and can the draft meet it today? Do not loosen either gate to get the run through; a fix needs its own test with a `4.MD.B.4` case.

Two smaller findings from the same logs:

- learning-svc reports this refusal to its caller as `ai_unreachable` (`classifyAiSvcFailure` treats every 503 without a safety code that way). ai-svc had answered: `dependency-unavailable`, route outcome `test_bridge_validation_failed`. A reason of its own would have named the cause in the job log.
- ai-svc logged "audit emit non-2xx" after each generation that passed validation (12:10:43, 12:12:33 and 12:14:20 UTC). Please check whether the audit record of those generations exists on staging.


## Added 2026-12-15: the review of the 23 commits the commit-message gate refuses

The owner asked the lead to check those commits for defects before their subjects are accepted. The findings, with file and line and how each was checked, are in `evidence/review-23-commits-2026-12-15.md`. Sixteen of the 23 commits are yours. The numbers below are that file's. Please answer each in your report under "Pull request 604". None is fixed by the lead. A fix that changes a capability, a migration or a contract goes to the owner as a Gate B line first (rule 11).

**New, and they change what a user gets:**

- **S1, lesson practice beside IEP goals (`174713984`).** The count of independent completions is wrong in both directions: it needs rung 0 where lessons start at rung 1, and its exclusion list names outcomes that `persistMasteryEvidence` never writes. Please take the rule from the stored outcome (`mastered_independent`), and seed the test with outcomes the writer produces. Say also whether `estimate` can be anything but null in production.
- **S3 to S6, the reserved discount code at checkout (`bfc92ef43`).** A single-use code that a parent reserves is refused at checkout as exhausted (reproduced on Postgres with the route's functions: after the reservation `validateCouponRow` returns `exhausted` with 1 of 1 used). A reservation that checkout refuses stops every checkout for that user and tenant, at full price too, for up to an hour. A parent who comes back from the payment page without paying gets the next session at full price with no message. A second checkout re-binds the reservation, so two learners can be discounted on one redemption. The owner has answered the two questions about the intended rule (O5 and O6, below).
- **S7, the help-center intake (`839910b5d`).** The free-text "Account or organization ID" field is sent as `tenantId`, and the intake answers 400 to anything but a UUID, so that request never reaches the queue. The proposal says the tenant comes from verified caller context and is null for an unauthenticated visitor. Please stop taking a tenant from the form, and carry what the visitor typed as text on the case.
- **S8, learner context with no requester account (`8bbb4545d`).** It returns 20 learners of the whole tenant. The owner's answer is none (O4, below).

**New, and they fail closed (the feature does not work):**

- **F1:** "Resend invitation" and "sign-in recovery" post bodies that comms-svc refuses (no `acceptUrl`, no `resetUrl`), and neither creates an invitation or a reset token. The proposal said to call identity-svc's recovery endpoints.
- **F2 and F3:** the step-up scopes `mfa:reset` and `impersonation:start` are not registered, so MFA reset and the Support View request always answer 401 where step-up is enforced. The registered scope for impersonation is `user:impersonate`. A new scope is a contract change.
- **F5:** `support_consent_requests` (migration `0515`) is a second consent store that nothing reads. Support View start reads `support_view_consent_requests`, which the proposal said to reuse. Please say which it is to be; if the new table goes, that is a migration change for the owner.

**New, and live as soon as the above are fixed. Please fix them in the same change:**

- **L1:** `support_consent_requests.subject_user_id` has no delete rule, so deleting or erasing a user who is the subject of one request fails on the foreign key (reproduced on Postgres).
- **L2:** the MFA reset leaves `mfa_method`, the WebAuthn credentials and the recovery codes.
- **L3:** the target account is matched with an unescaped `ilike`, first row, no order, and platform-wide for a case without a tenant.
- **L4:** the learner list by `userId` has no tenant condition; it matters once `canAccessTicket` gets the tenant id (support finding 5 above).

**Already with you and found again:** S2 (the hand-off team rule), F4 (`canAccessTicket`), S9 (migration `0513` on a fenced user), and the two reply-path points.

**Minor, in the same file:** M1, M2, M4, M8, and the lines under `b403801d6`, `8bbb4545d` and `839910b5d`.

**The owner answered the eight questions on 2026-12-15 ("Adopt all eight"; D22 in `DECISIONS.md`).** Build to these. Where a fix needs a capability, a migration or a contract change, bring the proposal first (rule 11); the answers say what the rule is, not how it is built.

- **O1:** a holder of `content.read` sees the correction incident summary only. Impact records, receipts and jobs go back to the platform admin and the tenant's own administrator (`resolveCorrectionReader`, `corrections.ts:111-121`). Add a refusal test with a Marketing token for each of those routes, and correct the file's header to what the code does.
- **O2:** a holder of `content.read` does not read the reviewer registry (`content-reviews.ts:507`).
- **O3:** Marketing does not read safety incidents. The moderation routes stay on `content.manage`. With Codex: the console stops requesting the incident grid for a role that cannot read it, and keeps the tenant AI costs grid, which Marketing may read.
- **O4 (with S8):** a case with no requester account returns no learners.
- **O8:** account lookup unmasks only results in the tenant of the open case the operator names, and the audit row records the query. For a case with no tenant, propose what "the case's tenant" means before building; the lead's reading is that nothing is unmasked.
- **O5 (with S4):** a checkout that sent no code is not stopped by a reserved code that does not fit it. It goes ahead at full price and the response says which code did not apply. The case in `t1-checkout-stripe-body.test.ts` that pins the refusal is re-written to the new rule in the same commit, with the reason (rule 4: a changed rule, not a loosened test).
- **O6 (with S6):** one redemption discounts one subscription. A second checkout on the same reservation does not carry the discount unless the campaign allows more than one per user.
- **O7:** no change. The question whether a confirmed support is contract-required in a tutor session with no approved profile goes to the clinical lead through the owner.

## Five findings from GitHub's automated review of the merged pull request (added 2026-12-15, about 20:05 UTC)

Pull request 604 is merged (`0345ef40c` on `main`). These five threads were open at the merge and are open now. Work from `main`. The lead read the code for R1, R3 and R4; R2 is plausible and not traced; R5 is not read. Check each against the code before you change anything, and say so if one is wrong.

**R1, sign-in callbacks are not bound to the browser (the serious one).** `services/identity-svc/src/routes/verified-provider-sso.ts`: the Clever callback (line 217) and the Google student callback (line 484) consume a single-use state held in `sso_oauth_transactions` and then set the session cookies. Nothing ties the state to the browser that called the start route. A person who starts a sign-in and passes the unused callback link to someone else signs that other browser into the first person's account. The PKCE verifier does not help, because the callback reads it from the same transaction.
- Wanted: the start route sets a random value in a `Secure`, `HttpOnly`, `SameSite=Lax` cookie and stores its hash on the transaction; the callback refuses (403 `invalid_state`, and before it consumes the state) when the cookie is missing or does not match. A test in which a second client presents the first client's callback and is refused.
- This is a sign-in path under D20. A new column on `sso_oauth_transactions` is a migration, so ask the owner first (Gate B). Until it is fixed, neither provider's client id and secret go into any environment.

**R2, required supports for a learner with no plan on file.** `services/tutor-svc/src/lib/teaching-contract.ts`, near line 458: for `none_on_file`, confirmed accommodations reach the top-level `requiredAccommodations` but not `contract.supports.required`, so a confirmed `switch_access` does not trigger the refusal for an unsupported response mode. Wanted: carry them through `buildFromAuthority`, the pedagogy builder and the contract validator for this status, with a test of the required list and a test of the refusal. Do not loosen the validator for other statuses.

**R3 and R4, the "role not set up" answer.** `apps/web/src/app/api/auth/login/route.ts` line 84 and `apps/web/src/app/api/auth/token/route.ts` lines 94 and 95 return `next: "/signin/workspace-not-set-up"` on `role_not_enabled`. That page needs a web session or the signed role notice. The login route writes neither, so an INTERVENER or SCHOOL_NURSE is sent back to sign-in with no explanation; write the signed notice first, as the server action and the Clerk exchange path do. The token route serves clients without cookies, which cannot open the page at all; leave `next` out there and keep the error code and message.

**R5, retry after an unreadable answer.** `services/tutor-svc/src/routes/surfaceSubmit.ts`, near line 377: an unreadable answer such as `1//2` returns no scoring receipt and asks for a retry, but `useSurfaceSubmission` keeps `guard.operation`, so the corrected answer is blocked on web and mobile. Wanted: on an acknowledged `unreadable` outcome, clear the stored operation marker and use a new operation id for the next attempt; the unreadable attempt still records no evidence. The mobile side is Antigravity's; agree the contract with them first.

**Update, 2026-12-15, about 20:05 UTC: the owner keeps the merge and the findings are fixed forward. The lead builds R1, R3 and R4; do not start them.** Yours are R2 and R5. If you had begun one of the lead's three, say so through the owner before you go on.

**Update, about 20:40 UTC: R1, R3 and R4 are built** (`57b50d7a8`, `52304ddd1`; see lead-status, "Fix forward after the merge of #604"). R1 needed no migration: the transaction is stored under the hash of the state and a cookie value. Please read `57b50d7a8` when it reaches `main`: it is your service, and you know what else calls those routes.

Reply on each thread of the pull request with the commit that fixes it. Do not resolve R1 yourself: the owner closes security findings.
