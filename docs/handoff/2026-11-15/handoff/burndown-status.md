# Burn-down status

Everything in this file is on main as of 17:53 UTC on 2026-11-15 (`91d1e9d7c`): burn-down rounds one to four, the web learner identity fix, the first group of accepted defaults, the 7-day grace migration and the fixes found while assembling the release. Each fix has a test that fails on the old code and was checked by an independent reviewer. The candidate passed E2E, Security, E2E real-infra and Mobile on hosted runners, and CI with every job green except the release gate, which waited for the owner's choice on the shop audit finding (made at 17:40 UTC). Three commits after that last hosted CI run have local proof only until main's CI finishes: the annual price mapping fix, the shop audit acceptance and the annual price ids.

Closed so far: 75 items from `deferred.md` and 56 found in review. Closed in part: 14. Returned for a decision: 7. Not done: 4. Open items found by reviewers: 18 for engineering and 18 for the owner or an operator.

## Closed

| Item | Round | Commits |
|---|---|---|
| D1 | Round one | `0c7e5e538` |
| D14 | Round one | `0c7e5e538`, `f05352f65` |
| D4 | Round two | `12177d3c0`, `77d070dfe`, `6e2cd3ece` |
| D2 | Accepted defaults | `ffba0f38e`, `c38ca89aa`, `3a87b81b8` |
| D10 | Accepted defaults | `7c37e857b`, `83a0b2569`, `64f051732` |
| D11 | Round one | `c38ca89aa` |
| D12 | Accepted defaults | `b1a59b4a1`, `0679e607a` |
| D9 | Round one | `203bd6ee9` |
| X31 | Round one | `d8c4209d1` |
| X20 | Round one | `053f522e6` |
| X22 | Round one | `1e35d584a` |
| X24 | Round one | `87f2e0a40`, `7da120717` |
| X25 | Round one | `1c9b6b841`, `d2ca5a873` |
| X33 | Round one | `223b5d49c` |
| X34 | Round one | `6b57bf5fe` |
| X35 | Round one | `0b3c59204` |
| X17 | Round one | `d72c46de9` |
| X16 | Round one | `08ebc795b` |
| X15 | Round one | `bee30ce06` |
| X14 | Accepted defaults | `5c1860d5a`, `19837f07a`, `b42b02f3b` |
| X28 | Round one | `15920cef8`, `55e8cf54d` |
| X10 | Round one | `264e9beb4` |
| X8 | Round one | `73b15ff9f` |
| X11 | Round one | `138771bd9`, `13ab1b7d0`, `dfcb02941` |
| X9 | Round one | `9b3f073af` |
| T12 | Round two | `ca87ac542`, `b45c09a69` |
| T1 | Round two | `13ce74d65` |
| T6 | Round two | `ba84eb50d`, `b7045e036` |
| X18 | Round two | `30ceb232a`, `b086d3f09` |
| X1 | Round two | `14ca06a88` |
| S23 | Round two | `febe0ee24`, `709bfa6b8` |
| O33 | Round two | `a4fae0609` |
| D13 | Accepted defaults | `b6b088842`, `7c0d1b9b8`, `5e9de112f`, `31a4fb0a5`, `eb803fe1c` |
| O38 | Round two | `f3eb6dc5c` |
| C3 | Round two | `ec14048d2` |
| T4 | Round two | `513a8b73e`, `ef1b1e035` |
| O35 | Round two | `cc823e5bf` |
| O36 | Round two | `cc823e5bf` |
| O37 | Round two | `61972a0e2` |
| C1 | Round two | `86b7f1f8c` |
| C6 | Accepted defaults | `2bfee6d23`, `0c89afd7c` |
| C7 | Round two | `814f71f96`, `94cea9464` |
| O25 | Round two | `8eab55480` |
| Discovery chapter/complete answered 404 or 403 depending on whether the learner exists (found in review) | Round two | `8eab55480` |
| T9 | Round three | `0964b1d6f`, `b667b24ea`, `f0f8580f4` |
| T5 | Round three | `142888be7` |
| D15 | Round three | `6e2467506` |
| No CI job ran the API client drift check (found in review) | Round three | `104ca2aaf` |
| X13 | Accepted defaults | `81938222a`, `060354c4d`, `eca0dc3ff`, `424c4a6d3`, `afe82acbd`, `349bcac21` |
| X29 | Round three | `0209b4bf0`, `fb5c132f0` |
| X30 | Round three | `c166d6836` |
| Push send answered 404 outside its schema (found in review) | Round three | `32e058e14` |
| Transcript digest compare (found in review) | Round three | `e8f5e7000` |
| X19 | Round three | `d376708fb`, `c338cd0c4`, `0f55a2a73` |
| Consent delete wrote no audit row (found in review) | Round three | `3cc632dd3`, `0f55a2a73` |
| Discovery access-preference authority (found in review) | Round three | `e7b1717b2` |
| Docs opt-in documentation (found in review) | Round three | `f6d6ec399`, `8118e709e` |
| X36 | Round three | `8118e709e`, `f7d73cbea` |
| D8 | Round three | `8547c7bcd` |
| C2 | Round three | `f989ab7bc`, `b4231e16d` |
| Plan-change 404 carried no code (found in review) | Round three | `0e78bb83d` |
| Public enquiry journey lost its runner (memory) (found in review) | Round three | `1eaf42c94`, `7f4fc40cb` |
| Memory audit of the other CI jobs (found in review) | Round three | `1eaf42c94`, `947b09a03` |
| Web build headroom recorded and pinned (found in review) | Round three | `1eaf42c94` |
| S14 | Round three | `6b6c5fcff`, `b892d7f8f`, `5fba069fa` |
| C4 | Round three | `934623413`, `afea89748` |
| C8 | Round three | `a69df5011` |
| Keyboard test acted before the lesson was ready (found in review) | Round three | `c3e775f1e`, `4779fde08` |
| T2 | Round three | `c341d1025` |
| T13 | Round three | `e3fe35d67`, `544d6d3c1`, `c835daa99` |
| Logged error objects carried query parameters (found in review) | Round three | `caba9f002` |
| Log lines in five services were no-ops in deployed pods (found in review) | Round three | `30168f802`, `f8d2158ff`, `277b92542` |
| Refused SSO sign-ins were not logged (found in review) | Round three | `4867645e4` |
| A repeat consent revoke wrote a second audit row (found in review) | Round three | `c3c984e58` |
| Dead-lettered safety mail raised no alert (found in review) | Round three | `2d3f51a9d` |
| tutor-svc curriculum drilldown ran without tenant context (found in review) | Round three | `14418d652` |
| billing admin-subscriptions refusals carried no code (found in review) | Round three | `137811f57` |
| Release-gate auditors missed some Next.js route export forms (found in review) | Round three | `1f8fbb41c`, `795f40c8f` |
| api:check passed on a generated file that was never committed (found in review) | Round three | `d349ab5d8` |
| T3 | Round four | `0ae9c2eb2`, `61fd7b8b1`, `985792dd2`, `ff42771cd`, `f16136a0f`, `7c5dea902`, `fe8a19416`, `0a85f6918`, `760c2f8d1`, `c833ede91`, `e277ac415`, `9c2212d45` |
| D13 delete route errors (found in review) | Round four | `d31a2280f` |
| D13 fixture controller document cleanup (found in review) | Round four | `e7a22e63a` |
| Web invitation lease invite.collaboration (found in review) | Round four | `e7a22e63a` |
| Job registry other direction (found in review) | Round four | `d7fe93c02` |
| ai-svc queue INSERT privilege (found in review) | Round four | `fdcc1e399` |
| baseline-access-modes.ts header (found in review) | Round four | `e7b1717b2` |
| roster-grade-band (found in review) | Round four | `6016128aa`, `10c1df156` |
| C6-followup-c (found in review) | Round four | `6016128aa` |
| C1-followup-sessions-copy (found in review) | Round four | `7b31e6f76` |
| mobile-ParentSessions-switcher (found in review) | Round four | `e63f08cf2`, `427d02acb` |
| O37-followup-recommendations-caregiver (found in review) | Round four | `ca085ae23` |
| C6-followup-d (found in review) | Round four |  |
| T-dead-loggers (370 uses, 95 files, 17 services + admin-svc support.ts) (found in review) | Round four | `bf9cb4997`, `8ab8b5e11`, `f7cfad2bc`, `55f1fda5b`, `b17636eba`, `6ad464ad9`, `a51324b26`, `ea4af9938`, `98d96fb90`, `1b5b54861`, `82b718e64`, `352516fb0`, `182cd2781`, `4e529bd6a`, `f06a32647`, `1a6b87d09`, `2a15e779f`, `711c01cd6`, `375d9b7b7`, `e7bd976db`, `334aace3a`, `f1b824623` |
| billing-svc requireAuth 401 code (found in review) | Round four | `43bbcd25e` |
| pg_isready-tcp (found in review) | Round four | `8311db10e` |
| e2e-helper-tests (found in review) | Round four | `24995c29c`, `a0cd21be6` |
| reused-db-proof-T3 (found in review) | Round four | `9c2212d45` |
| memory-telemetry (found in review) | Round four | `24940472a` |
| env-check-rules (found in review) | Round four | `e9c2e4132` |
| journal-guard-listing (found in review) | Round four | `8a01a92e3` |
| W1-resolver (found in review) | Identity fix | `70713bdd3` |
| W1-tutor-svc-gate (found in review) | Identity fix | `92c067651`, `b2e163dd5`, `e6f7b6698` |
| W1-tutor-page (found in review) | Identity fix | `62ebdbf49` |
| matrix (found in review) | Identity fix |  |
| learning-svc-resolveSelfLearner (found in review) | Identity fix | `9d70b3e98` |
| billing-svc-scopeLearner (found in review) | Identity fix | `489fcda19` |
| engagement-svc-requireLearnerAccess (found in review) | Identity fix | `82cee1e23` |
| assessment-svc-accessibility-preferences (found in review) | Identity fix | `019134da1` |
| kindergarten-question (found in review) | Identity fix |  |
| O40 | Accepted defaults | `0c79a48d1` |
| O20 | Accepted defaults | `f3c8dd20a` |
| O21 | Grace provision | `a984a809f`, `79a36cacd`, `07e3d9749`, `803b225e4`, `50a0b7064` |
| P12 | Accepted defaults | `b6757fd19` |
| X27 | Accepted defaults | `9bfd19f9a`, `3e544753f`, `3a3f6f3b5`, `d7c7c5691` |
| O27 | Accepted defaults | `3a3f6f3b5` |
| comms-dead-letters (accepted default) | Accepted defaults | `729b64298` |
| O16 | Accepted defaults | `09ca5f414` |
| O29 | Accepted defaults | `d38c5e2d8` |
| O30 | Accepted defaults | `5c1efa5f4` |
| O31 | Accepted defaults | `ae225c0c1` |
| O32 | Accepted defaults | `743524854` |
| O1 | Accepted defaults | `39f48f72e` |
| O5 | Accepted defaults | `2ec72a2c6` |
| CI jobs with no required check (accepted default) | Accepted defaults | `bf75deb0b` |
| B8 | Accepted defaults | `f3add0496` |
| O9 | Accepted defaults | `60abf7662` |
| P14 | Grace provision | `79a36cacd`, `50a0b7064` |
| runbook (found in review) | Grace provision | `31363c1b7`, `2b8879261` |
| cliff-elsewhere (found in review) | Grace provision |  |
| review-statement-safety (found in review) | Grace provision | `50a0b7064` |
| The authority probe counted a 403 on the live bearer as a pass (found in review) | Round three | `1245a23d7` |

## Closed in part

| Item | Commits | What remains |
|---|---|---|
| P13 | `f79564579`, `fff1b7993` | Operator steps, in this order: (1) store a random secret of 16 or more characters as RTDN_PUSH_TOKEN in the production secret store for billing-svc; (2) append ?token=<it> to the Google Play Pub/Sub push subscription URL; (3) in the same change that delivers the token to the production pods, set BILLING_RTDN_PUSH_TOKEN_REQUIRED=true in the production billing-svc values (infra/helm was not edited); (4) run `node scripts/check-billing-env.mjs` with the production env loaded and confirm there is no RTDN P0. |
| D7 | `5eb9b32e4`, `259d7ed96` | Not yet run against a real Postgres: the DB case in legacy-invoice-repair.test.ts and the two edited invoice-outcome.test.ts cases. CI's post-cycle step `pnpm --filter @aivo/billing-svc test` (migrations.yml) will run them. Production checklist: dry run, then --apply; backfill paid_at on the listed paid invoices with NULL paid_at from Stripe; check the listed active subscriptions in Stripe; confirm the production webhook endpoint's Stripe API version. |
| O34 | `3f7baba79`, `b892d7f8f`, `d87387096` | Operator step 6 in decision-sheet.md (item S3), which should also name the new TOTP secret and enrolment. Provision the synthetic B2B_DISTRICT tenant and its DISTRICT_ADMIN through onboarding, with the password door open (org SSO not enforced, no Clerk-only cut-over). Enrol TOTP on that admin. Store STAGING_PLATFORM_GATE_DISTRICT_EMAIL and STAGING_DISTRICT_TENANT_ID as variables, and _PASSWORD and _TOTP_SECRET as secrets. Then delete DISTRICT_STAGING_PROBE_WAIVER. Proof is the next Deploy — Staging run: job district-fixture-probe must print 'PASS district-staging-probe: 200 contract-valid overview ... bearer minted at run time'. |
| C9 | `908fc9aa2` | (a) iOS coverage needs an owner call on iOS nightly capacity. The options are raising MAX_SHARDS.ios to 7, refreshing the iOS timing baseline, or accepting Android-only. Recommended default: Android-only until the baseline is refreshed, then add a custom-scheme twin. (b) The save, then effective source, then remove round trip is not written. It needs a new fixture alias that clears learner alpha's weekly plans for the week, plus a learner.alpha.weekly-plans mutation domain, in required-state.yaml and the fixture controller. (c) Device proof comes only from the next Mobile E2E Android run. |
| Invite revokes repeat and race | `b93baedf9`, `32938196f` | The parent-invite audit details still store the raw invite address. The item's premise does not hold: every identity-svc invite audit stores the raw email (admin.ts, district-admins.ts, district-invitations.ts, parents.ts, district-onboarding.ts), none stores a hash, and the district audit search reads details::text. Owner decision. Options: (a) keep the address in all invite audits (consistent, search works); (b) store the invite id plus an email hash in ALL invite audits and hash the search term; (c) change only the parent revoke (inconsistent). Recommended default: (a) now, (b) if the owner wants data minimisation. |
| openLessonReady-timeout | `a0cd21be6` | The cap comes from test.info().timeout, which is the whole test budget, not the time left. Playwright's public TestInfo gives no start time, so a helper call late in a test can still end in the generic timeout. Two specs are exposed. (1) lesson-shell-state-contract.ui.spec.ts calls waitForLessonSettled (now 45 s) after a goto and a 60 s waitFor, under the global 60 s test limit. (2) aivo-redesign-w2-visual.ui.spec.ts, as the teammate noted. The fix is a per-spec test timeout (test.describe.configure) in those two specs. They are e2e/tests files outside lane U's listed paths, so I did not edit them. Also untested: whether the w2-a11y warm-up removes the cold-start timeout seen in E2E run 43708297835 needs one E2E run. |
| auditor-scan-roots | `e0ced0bd0` | Owner decision, not implemented: shop POST /api/checkout and POST /api/webhooks/stripe write no audit event, and the shop has no audit sink. They stay as 2 P2 findings. Options: (a) accept the shop_orders and shop_payment_events rows as the record and list both routes with that reason, as billing-svc's webhook already is; (b) add a shop audit sink and emit order and payment-event audits. Recommended default: (a). decision-sheet.md does not list this yet. |
| W1-uncovered-routes |  | No route tests yet for receiptConfirmation, surfaceSubmit, tutorSurface, chat, tutorSession, homework, recommendationCandidates, learningPlan, agentSession. They go through the same single gate, but their success paths need fixtures beyond it. |
| O23 | `5d8b360d5`, `4fc3e59c9` | Operator step: read family-svc's staging logs for event=family_consent_write_non_uuid_tenant_claim over at least 30 consecutive days. If none appear, set FAMILY_CONSENT_REFUSE_NON_UUID_TENANT=1 on family-svc, first in staging, then in production. No deploy value was added (infra is outside this lane). The web and native consent screens have no special copy for tenant_claim_not_uuid; they would show their generic error. |
| O3 | `bff85a779`, `60d09be0d`, `e65464b5c` | Two of the three gates the sheet names are still missing: the whole-learner serve policy (wholeLearnerServePolicy and withholdWholeLearnerSteps in services/learning-svc/src/services/whole-learner-policy.ts) and tutor-unavailable. learning-svc's readiness projection does not report either. They need the owner of learning-svc's lesson-shell routes to either report them on the projection or an internal route, or move the policy into a shared package. kLessons.ts would then apply them. Deployment: tutor-svc pods need LEARNING_SVC_URL and INTERNAL_SERVICE_TOKEN; the outbox drain already depends on both. Without them, K learners with no baseline get the lesson shell. |
| O14 | `8ce0b2a9f` | The generator inputs crosswalk_json and family_matrix_csv for packages/lesson-shell/scripts/generate-nova-topic-crosswalk.py have to come from the contributor who added the script in 36b382125. After they are committed, the template has to absorb the later hand edits (8aea0904a, 710a14435, 54166ffff) before a regenerate-and-compare drift test can pass. Separately, discount_tax (ccss-math.7.RP.A.3) and recursion_trace (ccss-math.HSF.BF.A.2) are still served as Nova pinned-studio practice lessons (templates/studio-practice-manifest.ts lines 161-168), so the owner has to decide whether they are pulled (see newItems). |
| Secret scanning of history | `c6d68ae93` | Once the workflow is on the default branch, a person dispatches it (or waits for the Tuesday 04:41 UTC run) and downloads the gitleaks-history-<run id> artifact. They rotate, or confirm revoked, every credential it names, including the expired download token, and commit the reviewed findings to .gitleaks-history-baseline.json. Then they set GITLEAKS_HISTORY_ENFORCE to "true". |
| P7 | `1d232f6c9`, `291c2cc52` | After the P5 dry run passes on restored production data, the release owner turns it on in two places. They dispatch backup-restore-drill with require_audit_content_verification=true, and they set the repository (or production environment) variable AIVO_REQUIRE_RESTORE_AUDIT_CONTENT_VERIFICATION=true for the deploy gate. Both stay off until then. |
| P8 | `857e5347a`, `87460a46d` | Operator steps (docs/devops/production-deployment-runbook.md): (1) confirm aivo_web is in the cluster the aivo stanza backs up; (2) after 053f522e6 is deployed to production, pick an RFC3339 UTC instant after that deploy and do a read-only dry run of verify-audit-chain.mjs --profile aivo_web --verify-from <instant> (export-sql, count-sql, verify) against a restored copy of aivo_web; (3) add RECOVERY_WEB_AUDIT_VERIFY_FROM=<instant> to configmap/backup-dr-drill-config in aivo-system. The changed verifier is baked into the backup-dr image, so it takes effect only with a newly built, staging-certified candidate. |

## Returned for a decision

| Item | Commits | What remains |
|---|---|---|
| MinIO client image pin in Terraform (operator report) |  | The owner chooses the mc image source, then the tag is pinned by digest in var.mc_image and the 're-pinned' sentence in infra/terraform/README.md is dropped. Recommended default: mirror an mc image into the project's own registry and pin it by digest. Alternatives: bitnamilegacy/minio-client, which is pullable but frozen and third-party, or a Chainguard image, which is unverified because it needs auth. |
| C6-followup-b |  | Options: (a) accept a canonical record only for a learner the caller already guards locally, with the tenant checked; (b) also accept it for learners on the family-svc roster, which widens what a co-parent sees; (c) wait for D10. Recommended default: (c), then (a) bounded by the permission profile that D10 introduces. |
| W1-claim-mismatch |  | Option A (recommended): drop the claim-only branch in isLearnerSessionSelf, keeping only sub === learners.id, so a claim can never make 'self' a different human than the sub; decide together with learning-svc tenant.ts. Option B: keep it as the lane brief specified, documented as relying on the signing key. |
| W1-copy |  | Translator review for ar, de, es, fr, hi, ja, ko, pt, zh. Product decision: keep one 401/403 string (Option A, recommended) or split 401 'sign in again' from 403 (Option B). |
| W1-db-cert-registration |  | Release-policy decision: add a tutor-svc certification leg (recommended, minCases 18) to db-certification-manifest.json and candidate-evidence-policy.json. |
| D1-k-facilitator-observation |  | Options: (a) keep the refusal and show 'a grown-up records this' instead of a failed save (recommended default); (b) require an adult step-up on the device; (c) accept a facilitator attestation in the learner session. |
| D2-actor-columns |  | Options: (a) store a learner actor as learners.userId and compare against both ids (recommended default; billing already does this); (b) store learners.id; (c) document that either value can appear. |

## Not done

| Item | Commits | What remains |
|---|---|---|
| S8 | `a4fae0609`, `d462275c5` | Do this in a later round, after lane A3's controller changes land. Add a learner.session_review alias with its own MAESTRO_SESSION_REVIEW_* env bridge, required-state revision and text, a distinctness check, and a completed-session block under its own lease domain. Point the flow at it and update the planner, then run the e2e-plan, journey-group, fixture-lease and controller tests. The operator then provisions the learner on staging (the Provision Staging E2E Fixtures workflow or the controller's provision verb) and confirms the alias verifies in seed-preflight. |
| S16 |  | Covered: 0 of 168 kinds and 0 of 2 Nova pinned studios. Needed: (1) a real-service browser lane, apps/web plus learning-svc with studio-practice lessons on, using ci.yml's measured settings; the e2e.yml owner owns this lane; (2) a data-model-kind attribute on the TeachingStudio section; (3) a way to pin each kind's skill at prepare; (4) one driver per renderer family. Each kind's run then goes into journey_evidence.web. |
| W1-browser-journey |  | It needs Postgres, identity-svc, the apps/web dev server and BFF, tutor-svc, learning-svc, family-svc, brain-svc or a seeded brain, and billing entitlements or seeded rows. It should cover a grade-3 learner and a kindergarten learner. |
| H1-non-learner-sub-equals-learners-id |  | Recommended: require role LEARNER and the learner's tenant on that branch in each of the four gates. read-policy.ts needs its owner's sign-off because family-svc uses it too. |

## Open items found by reviewers

### For engineering

Still to build. None of these blocks the staging deploy.

- Studios as the teaching surface for every lesson, kindergarten included (your instruction of 2026-11-15). The gap report is `studio-teaching-gap.md`; the design and build come next.
- S16: browser journeys for all 168 studio kinds on real services. The design is done (`work/s16-design.md`); the build follows the studio-led lesson design. It includes the journey 'sign in with a PIN, open a tutor, press Start, reach a lesson', which no browser has run.
- Accepted defaults, group B: O17 and O18 (SCIM and SIS conflicts), O19 and X23 (per-request authority in every service), O4 and B6 (erasure and export classes), X21 (audit anchors).
- Accepted defaults, group C, one at a time: X2 (approval of self-registered districts), X3 (adult web session lifetime), X5, X6 and B4 (the rest of PR #374), B7 (database pooler).
- S8: a dedicated fixture learner for the mobile session-review flow (not built in group A).
- O3 remainder: kindergarten lessons now pass the baseline gate; the whole-learner serve policy and the tutor-unavailable gate are not yet applied to them.
- O14: the Nova crosswalk generator's inputs are not in the repository; the contributor who added the script has them.
- Four older access checks accept a token whose subject equals a learner id without requiring the LEARNER role or the tenant (tutor-svc homework and curriculum, family-svc recognition and accommodation requests, the shared read policy). Narrow them.
- engagement-svc's database suites do not run in CI (no job gives it a database).
- Web build memory: 6.24 GB peak on a 7.9 GB runner. Bring it under 5.5 GB.
- E2E tests that pass only on retry on a cold dev server: the first test of the parent lane (`onboarding-dob-grade`), the admin navigation drawer at 200% zoom, and two lesson specs that need a per-spec timeout.
- family-svc suites that call the parse job with no tenant scope claim other suites' jobs on a shared database.
- recommendation-svc stores a raw driver error message as a decline reason.
- The native roster still prints some Pre-K spellings raw; web words them.
- Web route files outside `src/app/api` are scanned by no release-gate auditor.
- Two latent cases of the learner identity defect, on routes the web learner app does not call today: integration-svc LMS assignments and identity-svc's learner list for a LEARNER token.
- The fixture cleanup cannot see fixture documents once the teacher's versions list passes 100 rows.
- ai-svc's 'could not verify the queue grant' boot path leaves only a log line; no alert watches it.

### For the owner or an operator

These need a choice, a person or an action outside the code.

- Production promotion: apply migrations 0395 to 0412 in production, then deploy within seven days of that migrate (the grace provision runs at migrate and prints how many add-ons and tenants it covers); tell those customers before the printed end time.
- Annual prices: confirm in Stripe that `price_1Uc7QAGfp5ieRP4ZM7SfZlFa` is Pro at $399.90 a year and `price_1Uc7QtGfp5ieRP4Z3JIfHYQS` is Premium at $599.90 a year. I could not read the amounts.
- O34: provision the district fixture tenant and admin, enrol TOTP, store the four settings, then delete the probe waiver.
- P16: provision the production login-gate fixtures before the next production deploy.
- P13 (RTDN): set `RTDN_PUSH_TOKEN` in production and on the Pub/Sub push URL, then set `BILLING_RTDN_PUSH_TOKEN_REQUIRED=true` in the same change.
- O23: read family-svc's staging logs for 30 days for consent writes with a non-UUID tenant claim; if none, set `FAMILY_CONSENT_REFUSE_NON_UUID_TENANT=1`.
- P7 and P8: after the audit-content dry run passes on restored production data, turn on the two switches; P8 also needs an operator dry run of the web database's audit chain.
- MinIO client image: mirror an `mc` image into the project registry; I then pin it by digest.
- History secret scan: once the new workflow has run on main, a person triages its findings into the baseline and rotates anything live.
- Translator review: the nine non-English versions of the tutor-page message, the sessions strings and the grade wording were written by an engineer.
- Kindergarten facilitator observations: a learner session is refused when saving one. Recommended: keep the refusal and show 'a grown-up records this'.
- Learner actor columns: a web learner's audit rows carry the learner record id, an app learner's carry the user id. Recommended: store the user id for both.
- Invite audits store the invitee's address in every identity-svc invite audit, and the district audit search reads it. Recommended: keep it for now.
- Discovery access preferences: an earlier commit already restricts these writes to run-authority holders, which is the option you did not pick. Confirm it or I revert it to the accepted default.
- Tutor page message: one sentence now covers both 'signed out' and 'refused'. Recommended: keep one.
- A database-test certification leg for tutor-svc. Recommended: add it.
- C9 and C8: iOS coverage of the parent Curriculum flow, and a device check of the Sessions screen's accessibility containers.
- The studio journey design raised eight questions and the studio gap report nine; both lists come to you with the studio-led lesson design.
