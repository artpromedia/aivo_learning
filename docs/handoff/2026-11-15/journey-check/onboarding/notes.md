# Parent onboarding (web and native): verification notes

Candidate: main 21dc22a5e (checkout HEAD 12ea50b92 = candidate + one docs commit). Audit pin dda9a65be.
Checked 2026-11-15. Verification only: `git status --short` is empty after the work. No tracked file was changed.
Hosted evidence used: `../hosted.md` (not redone).

Verdict: works-with-defects. No step of the journey fails for a normal parent. Four defects were reproduced, all on
error or edge paths (one wrong-result, two degraded, one cosmetic). The native screens have no test that ran on this
commit and no device run.

## 1. Step table

Status rule used: "proven" = a test exercised the step and passed on this commit, either in a hosted run that
EXECUTED on f4b777749 (hosted.md) or run here. Hosted runs on 91d1e9d7c and turbo cache replays do not count.
"here" = run in this checkout during this pass.

| # | Step | Surface | Code | Proof | Status |
|---|---|---|---|---|---|
| 1 | Sign up or sign in with Clerk, exchange for an Aivo session | web + identity-svc | apps/web/src/components/auth/clerk/*; services/identity-svc/src/routes/clerk-exchange.ts | here: identity tests/clerk-exchange.test.ts + clerk-lifecycle.test.ts pass (in batch 2, e.g. "bootstrap: unknown identity becomes PARENT in a fresh B2C tenant", "concurrent first exchanges ... bootstrap exactly ONE user"). Hosted: staging clerk lane on the candidate deploy 43752834961, 21 passed incl. J6 new-parent bootstrap; web vitest shards executed | proven |
| 2 | Legacy email + password register, email verification | identity-svc | services/identity-svc/src/routes/auth.ts:874 (register), :2677 (verify-email), :2760 | here: register-roles, email-verification, verify-email-canonical-outbox, email-case-and-dispatch pass ("register as PARENT creates that role under a B2C_FAMILY tenant") | proven |
| 3 | Household (tenant) is created with the account | identity-svc | clerk-exchange.ts bootstrap; auth.ts:874 | same tests as 1 and 2; staging J6 "one user + one tenant" | proven |
| 4 | Welcome: accept terms + guardian attestation | web + BFF + identity-svc | apps/web/src/components/auth/clerk/WelcomeScreen.tsx:66-95; apps/web/src/app/api/parent/onboarding/confirmations/route.ts:42; services/identity-svc/src/routes/onboarding-confirmations.ts:61 | here: WelcomeScreen.test.tsx (7), parent-onboarding-routes.test.ts, identity onboarding-confirmations.test.ts (2), live chain J8 + J10 (the page's real version strings `terms-2.3`, `guardian-attestation-2.3`, two parallel posts, repeat is idempotent) | proven |
| 4n | Same on native | native | no caller of `recordOnboardingConfirmations` in apps/mobile/src (grep) | none. Native sign-up records neither confirmation through this route | reading-only |
| 5 | Add learner form: name, ZIP or country, date of birth, grade suggestion, IEP answer | web | apps/web/src/app/onboarding/learner/new/page.tsx:81-117; apps/web/src/components/onboarding/DobGradeFields.tsx:148-190 | hosted: ui-journeys onboarding-dob-grade.ui 5 passed on f4b777749 (BFF on its local store). Here: add-learner-exact-grade + zip-step.fx10 + DobGradeFields suites pass | proven |
| 6 | Grade suggestion from date of birth and place | BFF + package | apps/web/src/app/api/parent/learners/grade-suggestion/route.ts; packages/grade-placement | hosted: api e2e "the grade suggestion answers the same rule" passed. Here: parent-onboarding-routes; scripts/grade-bounds.mts (ages 2 to 22 accepted, 1y364d `too_young`, 23 `too_old`, future `in_future`, 29 Feb in a non-leap year `not_a_date`, 19 to 22 clamp to Grade 12 with confirmation) | proven |
| 7 | Create the learner: BFF POST /api/parent/learners | BFF | apps/web/src/app/api/parent/learners/route.ts:374-611; apps/web/src/server/services/family/identity-upstream.ts | hosted: api e2e onboarding-dob-grade 5 passed (local store only: identity-svc not configured in that lane). Here: live chain BFF -> real identity-svc, 14 cases pass, twice (route-only app and the service's own buildApp()) | proven |
| 8 | Create the learner: identity-svc POST /api/users/learners, idempotent | identity-svc | services/identity-svc/src/routes/users.ts:424-1035; src/lib/provision-operation.ts:17-52 | here: dob-grade-create (8), dob-grade-privacy (2), learner-provisioning (7) pass; scripts/02 replays 18 real BFF requests: 17 accepted with an idempotent replay, 1 refused with a 500 (defect D3) | proven |
| 9 | District step when a ZIP spans districts | web + identity-svc | learner/new/page.tsx:98-107, 362-380; identity affiliation routes | here: zip-step.fx10 (web), identity affiliation, bx10-affiliation-zip, bx10-zip-district, zip-district-resolver, zip-lookup-fallback, internal-affiliation pass. The BFF-to-service hop for this step was not driven as a chain | proven per side |
| 10 | Plan step | web + native | apps/web/src/app/onboarding/plan; apps/mobile/src/components/onboarding/PlanStep.tsx | outside this area (billing); web vitest executed hosted; not examined here | reading-only |
| 11 | Parent assessment, baseline | | | owned by the assessment agents | not in this table |
| 12 | COPPA consent at brain review | web + BFF | apps/web/src/app/onboarding/brain-review/page.tsx:114-123; apps/web/src/lib/api/index.ts:6893; /api/compliance/consent | hosted: web vitest consent suites executed (compliance, consent-ledger, consent-ordering, consent-brain-build); family-svc family-consent-ownership executed in db-certification. Here: identity x33-consent-child-id, consent-revoke-audit-atomicity, d1-consent-revoke-once pass | proven |
| 13 | Create the learner PIN | web page | apps/web/src/app/onboarding/create-pin/page.tsx:27-79 | no repo test renders this page. Here: scripts/05 renders the real page, 5 cases pass (create + confirm saves once for the URL learner, mismatch saves nothing, failed save shows the save error) | proven (by a probe written here) |
| 14 | PIN save: BFF route -> identity-svc | BFF + identity-svc | apps/web/src/app/api/parent/learners/[learnerId]/pin/route.ts:27-134; apps/web/src/lib/auth/learner-pin-remote.ts:153; services/identity-svc/src/routes/users.ts:1038 | here: identity learner-pin (3), web learner-pin-authoritative-store, live chain J1, J9, J11 (set, verify, wrong PIN, other parent 404, service down 503) | proven |
| 15 | Parent-to-learner handoff: PIN gate link and sign-in | web | apps/web/src/app/onboarding/pin-gate/page.tsx:67-92; apps/web/src/lib/auth/actions.ts:637-730 | hosted: parent-pin-handoff.spec 3 passed on f4b777749. Here: sign-in-learner, sign-in-learner-remote, learner-return-to pass; chain J1 verifies the PIN in identity-svc; scripts/04 renders the page (defect D1) | proven, with defect D1 |
| 16 | Parent reads: roster, learner detail, onboarding-context | BFF | apps/web/src/app/api/parent/learners/route.ts:267-358; [learnerId]/route.ts:37; onboarding-context/route.ts:38 | hosted: api e2e reads passed. Here: parent-learners-canonical-placement, canonical-placement-sync, chain J1 + J11 (identity down: roster and context still 200), topology T1 to T3 | proven |
| 17 | Roster behind the BFF: family-svc activity feed | family-svc | services/family-svc/src/routes/parent-dashboard.ts:540 | hosted: d10-co-parent-roster executed in db-certification. Here: activity-feed-roster-failure (2), topology probe against the real route | proven |
| 18 | Learner list behind the BFF: identity-svc GET /api/users/learners | identity-svc | services/identity-svc/src/routes/users.ts:293-398 | here: parent-learner-list (2), dob-grade-visibility (5) | proven |
| 19 | Setup home: which learner, resume | web | apps/web/src/app/onboarding/setup/page.tsx:45-110; apps/web/src/lib/onboarding/setup-roster.ts | here: setup-roster.test.ts; hosted vitest executed SetupHomeStation. The projection it shows belongs to assessment-svc (other agents) | proven for learner selection |
| 20 | Child settings after onboarding (date of birth, grade) | web + identity-svc | apps/web/src/app/(app)/parent/learners/[learnerId]/edit; users.ts:1038-1210 | hosted: web edit-learner suites executed. Here: identity dob-grade-update (6) | proven |
| N1 | Native sign-up, sign-in, OTP | native | apps/mobile/src/screens/ClerkAuth.tsx; src/clerkExchange.ts; src/components/auth/OtpInput.tsx | here: node tests clerk-auth, clerk-errors, clerk-sms-gate, auth-capabilities pass (logic and source contracts, no rendering). Screen suites (jest-expo) could not run here; no device run | unproven on this commit |
| N2 | Native add learner | native | apps/mobile/src/screens/Onboarding.tsx:112, 219-245; src/components/onboarding/DobGradeNative.tsx | here: onboarding-zip-fx10 (source contract), contract.test.ts. No jest suite renders this step. Only the Maestro flows onboarding-school-district-control / onboarding-school-external-only drive it; no device run exists for any recent commit | unproven |
| N3 | Native consent + brain review | native | Onboarding.tsx:477-503 | here: contract.test.ts "mobile onboarding records verifiable COPPA consent before approving the clone" (source contract). No render, no device | unproven |
| N4 | Native PIN step | native | Onboarding.tsx:548-577; src/components/PinPad.tsx:8-15 | none on this commit | unproven |
| N5 | Native PIN gate | native | apps/mobile/src/screens/PinGate.tsx:21-51 | jest pin-gate-identity ran only on 91d1e9d7c (hosted); Maestro deeplink-multichild-pin-handoff has no device run | unproven on this commit |
| N6 | Native resume after closing the app | native logic | apps/mobile/src/components/onboarding/onboardingProgress.ts | here: onboarding-steps.test.ts pass (cursor never moves past server truth, stale cursor restarts, keyed by user and learner) | proven (logic only) |

Counts: 18 proven (one of them with a defect), 2 reading-only, 5 unproven, 0 failing.

Notes that qualify the native rows:
- apps/mobile has no node_modules in this checkout (it is npm-standalone, outside the pnpm workspace), so jest-expo
  cannot run. Installing it means calling the npm registry, which the rules exclude. Nearest evidence: hosted Mobile
  run 43743686954 on 91d1e9d7c, jest-expo 296 suites / 3721 tests passed. `git diff --stat 91d1e9d7c 21dc22a5e`
  touches only apps/web/Dockerfile and e2e/tests/staging/parent-write-journeys.spec.ts, so the mobile and shared web
  sources are byte-identical to what that run tested.
- Both clients call the same client library (apps/mobile/tsconfig.json maps `@/*` to apps/web/src), so the request
  bodies native sends are the ones probes 1 to 3 exercised.
- Last device pass of the onboarding flows: run 43622204165 on fd5f789f1 (498 commits before the candidate).
  `git diff --stat fd5f789f1 21dc22a5e` over Onboarding.tsx, components/onboarding, PinGate.tsx, PinPad.tsx,
  activation-v2, ClerkAuth.tsx, App.tsx, the three flows and their helper shows one change: a comment in
  DobGradeNative.tsx. The BFF and identity-svc behind them did change (learners/route.ts, users.ts,
  guardian-scope-sync.ts, canonical-placement-sync.ts).

## 2. Changes since the audit pin and their tests

`git log --oneline --no-merges dda9a65be..21dc22a5e` over the onboarding paths lists 35 commits. Each behaviour
change has a test, and each test passed on this commit except where noted:

| Commits | Test | Ran |
|---|---|---|
| 092f02ead, 33313e000, 892f68433, b1a59b4a1, 0679e607a, ae225c0c1, 83a0b2569 (roster reads canonical placement, View As, D10, D12, O31) | parent-learners-canonical-placement, canonical-placement-sync, d10-co-parent-mirror, family-wire | hosted vitest executed; first three also here |
| 5c1efa5f4, 2bfee6d23, 7c4e2a5cb, d38c5e2d8 (child settings read-back, O29, O30) | edit-learner-dob, edit-learner, layout-canonical-placement | hosted vitest executed |
| cc823e5bf, b40767848, d4a2d0060 (guardian scope sync) | guardian-scope-sync-single-flight, guardian-acceptance-readback, caregiver-scope-sync | hosted vitest executed; single-flight also here |
| a74aaa965 (unknown age or grade) | LearnersView.placement, learner-placement-text, identity-upstream-timeout | hosted vitest executed; the last also here |
| 203bd6ee9 (co-guardian list, 503 on internal error) | identity parent-learner-list | here, 2 pass |
| 223b5d49c, 3cc632dd3, c3c984e58 (consent child id, revoke) | identity x33-consent-child-id, consent-revoke-audit-atomicity | here, pass |
| 7c37e857b (roster 503, not an empty roster) | family activity-feed-roster-failure | here, 2 pass |
| 873b5b90e, 5d8b360d5, 4fc3e59c9 (consent ownership, O23) | family family-consent-ownership | hosted db-certification executed |
| 83a0b2569 (family half) | family d10-co-parent-roster | hosted db-certification executed |
| cef3a8740, fd5f789f1, de3db49d4, d38c5e2d8 (mobile child settings), 0679e607a (mobile half) | mobile jest EditLearner.test.tsx, roster-status-unknown.test.tsx | NOT on this commit (jest cannot run here); hosted pass on 91d1e9d7c |

## 3. Commands run and results

Scratch database: role `onbcheck`, database `onb_check` on the local PostgreSQL 16, migrated with
`packages/db: DATABASE_URL=... npx tsx src/migrate.ts` (7 s). It is left in place so the probes can be re-run.
To remove: `su postgres -c "psql -c 'DROP DATABASE onb_check' -c 'DROP ROLE onbcheck'"`.
`DB=postgres://onbcheck:onbcheck_local_pw_1234@127.0.0.1:5432/onb_check`. All runs used at most 2 workers.

| # | Where | Command (files) | Result | Log |
|---|---|---|---|---|
| 1 | services/identity-svc | `DATABASE_URL=$DB npx tsx --test --test-concurrency=2 tests/{dob-grade-create,dob-grade-privacy,dob-grade-update,dob-grade-visibility,learner-pin,learner-provisioning,onboarding-confirmations,parent-learner-list}.test.ts` | 35 pass, 0 fail, 0 skipped | identity-batch1.log |
| 2 | services/identity-svc | same, `tests/{register-roles,email-verification,verify-email-canonical-outbox,email-case-and-dispatch,clerk-exchange,clerk-lifecycle,x33-consent-child-id,consent-revoke-audit-atomicity,d1-consent-revoke-once,learner-grade-brain-command,school-year-rollover,mfa-otp-at-rest}.test.ts` | 87 pass, 0 fail, 0 skipped | identity-batch2.log |
| 3 | services/identity-svc | same, `tests/{affiliation,bx10-affiliation-zip,bx10-zip-district,bx10-jurisdiction-public,internal-affiliation,zip-district-resolver,zip-lookup-fallback,access-token-authority,available-roles,refresh-body,ws5-profile-and-password,r2-suspension-enforcement}.test.ts` | 101 pass, 0 fail, 0 skipped | identity-batch3.log |
| 4 | services/family-svc | `npx tsx --test --test-concurrency=2 test/activity-feed-roster-failure.test.ts test/grade-display.test.ts` (the two onboarding suites with no database, so not in db-certification) | 8 pass, 0 fail | family-nondb.log |
| 5 | apps/mobile | `node --experimental-strip-types --test --test-concurrency=2` onboarding-steps, onboarding-zip-fx10, activation-progress, journey-parity, contract, consent-binding-view | 85 pass, 0 fail | mobile-node.log |
| 6 | apps/mobile | same runner: clerk-auth, clerk-errors, clerk-sms-gate, auth-capabilities, auth-link-hint, grade-label-parity, activation-machine, activation-resume-learner, learner-session-reuse, recovery-kind-parity, read-parity, jwt, session-lifecycle, api-timeout, retry-lost-connection | 150 pass, 0 fail | mobile-node2.log |
| 7 | apps/mobile | `node scripts/audit-maestro-flows.mjs && node scripts/lint-maestro-tags.mjs` (static, no device) | exit 0, 242 asserted strings matched | maestro-audit.log |
| 8 | apps/web | `npx vitest run --maxWorkers=2` on 23 onboarding files (parent-onboarding-routes, learner/new tests, learner-pin-authoritative-store, sign-in-learner*, learner-return-to, learner-pin-remote, parent-learners-canonical-placement, canonical-placement-sync, setup-roster, new-learner-lifecycle, d10-co-parent-mirror, WelcomeScreen, learner-create-operation, identity-upstream, guardian-scope-sync ...) | 23 files, 291 tests pass | web-vitest-onboarding.log |
| 9 | services/identity-svc | `npx tsx scripts/grade-bounds.mts` | 20 dates x 2 locations, all typed outcomes, no throw | (stdout) |
| 10 | apps/web | `python3 scripts/i18n-keys.py` | 341 literal message keys used by 17 onboarding files (web and native) exist in all 10 locale catalogs; 0 missing | (stdout) |
| 11 | apps/web | `npx vitest run --config scripts/vitest.probe.config.ts 01-bff-capture` | 1 pass; 18 forwarded requests captured | scripts/captured-bff-requests.json |
| 12 | services/identity-svc | `DATABASE_URL=$DB npx tsx --test scripts/02-identity-replay.test.mts` | 17 of 18 accepted (200, replay 200 with `idempotency-replayed: true`); 1 refused 500 (defect D3). The test fails on that one by design | scripts/identity-responses.json |
| 13 | apps/web | `DATABASE_URL=$DB npx vitest run --config scripts/vitest.probe.config.ts 03-live-chain` | 14 pass | probe3-run2.log |
| 14 | apps/web | same with `PROBE_FULL_APP=1` (identity-svc buildApp()) | 14 pass | probe3-fullapp.log |
| 15 | apps/web | `npx vitest run --config scripts/vitest.ui.config.ts 04-pin-gate` | 1 pass (it asserts the defect D1) | (stdout, quoted below) |
| 16 | apps/web | `npx vitest run --config scripts/vitest.ui.config.ts 05-create-pin` | 5 pass | (stdout) |
| 17 | apps/web | `DATABASE_URL=$DB npx vitest run --config scripts/vitest.probe.config.ts 06-full-topology` | 3 pass | probe6-run2.log |

No test timed out or needed a retry. Two probe runs failed for harness reasons and were fixed and re-run
(probe 3 registered a route twice; probe 6 lacked a session stand-in for the scope sync, log probe6-run1.log).

Not run, with the reason: mobile jest-expo suites (no node_modules in apps/mobile); Playwright specs (need a dev
server, excluded by the rules); Maestro flows (no device); family-svc database suites (executed on the candidate in
hosted db-certification, 840/840).

What the live chain (probes 3 and 6) is: the real BFF route handlers on the web's PGlite store, with `fetch`
handing every upstream request unchanged to the real identity-svc router (and, in probe 6, family-svc's roster
route) on real Postgres. Stand-ins: the signed-in session (a parent seeded in Postgres, JWT signed by
@aivo/security and verified by the services) and `authorize`. Cases that passed:
J1 create with the web form body, read back, roster, onboarding-context without the date of birth, PIN set, PIN
verify, wrong PIN; J2 native body (date only) gives `suggested_auto`; J3 four bad dates are typed 400s and nothing
reaches identity-svc; J4 the same key sent twice in parallel gives one learner and two identical 200s; J5 same key,
different body is 409 IDEMPOTENCY_CONFLICT; J6 identity unreachable is a retryable 503 and the retry creates one
learner; J7 the answer is lost after identity committed, the same-key retry adopts the same learner and the PIN
then saves; J8 and J10 confirmations; J9 PIN shapes; J11 identity down: roster and context still 200, PIN and
confirmations a typed 503; T1 a new parent's empty roster is 200 []; T2 one then two children on the roster with
canonical grade and age; T3 see observation O1.

## 4. Reproduced defects

### D1. The web PIN gate tells a child the PIN is wrong when the PIN service is down or the gate is locked
- Severity: degraded.
- Trigger: on /onboarding/pin-gate?learnerId=...&name=..., enter four digits while `signInLearner` answers
  `{ ok: false, error: "unavailable" }` (identity-svc unreachable, actions.ts:728) or `"locked"` (actions.ts:670, 699).
- Actual: the page shows "Hmm, that's not right. Try again or ask a grown-up." for all three failures. A child with
  the correct PIN is told it is wrong, and retries count against a lock that is already on.
- Expected: three distinct lines, as the other PIN form already has (apps/web/src/components/auth/LearnerProfileForm.tsx:74-79,
  167-174: `lockedTryLater`, `unavailable`). The `onboarding.pinGate` catalog has only `error`.
- Where: apps/web/src/app/onboarding/pin-gate/page.tsx:86-89 (any `ok === false` sets one flag) and :140.
- Reproduction: scripts/04-pin-gate-messages.uiprobe.test.ts (real page, real English catalog). Output:
  `"bad_pin"`, `"locked"` and `"unavailable"` all render "Hmm, that's not right. Try again or ask a grown-up."

### D2. A lost answer followed by a reload creates the same child twice
- Severity: wrong-result. Needs a network failure at one specific moment, so it is rare.
- Trigger: the parent saves the add-learner form; identity-svc commits the learner but the answer does not reach the
  client (BFF returns 503 IDENTITY_UNAVAILABLE, or the client times out). The parent reloads the page, or the app
  is closed and reopened, and sends the form again.
- Actual: a second learner with the same name and date of birth. Probe output:
  `first -> 503 IDENTITY_UNAVAILABLE | resubmit with a new key -> 200 | identity learners: [Mila 2020-01-15 Grade 1, Mila 2020-01-15 Grade 1]`.
- Expected: one child. The retry protection works only while the page stays open: J7 shows the same-key retry adopts
  the first learner.
- Where: the operation key lives only in memory: apps/web/src/app/onboarding/learner/new/page.tsx:57 and
  apps/mobile/src/screens/Onboarding.tsx:119 (`React.useRef`), minted per attempt in
  apps/web/src/lib/api/learner-create-operation.ts:99-104. The server has no other guard
  (services/identity-svc/src/lib/provision-operation.ts:34-40 matches on the key only).
- Reproduction: scripts/03-live-chain.probe.test.ts case D2 (server half, run). The client half (the key is not
  kept across a reload) is from reading the two lines above, not from a browser run.

### D3. A first name longer than 255 characters can never be saved and the client is told to keep retrying
- Severity: degraded (edge input; neither form limits the field: learner/new/page.tsx:166-179 has no maxLength).
- Trigger: POST /api/parent/learners with a 256-character `firstName` and otherwise valid fields.
- Actual: identity-svc answers 500 `{"error":"Failed to create learner"}` (users.ts:1013-1016; `learners.name` and
  `users.name` are varchar(255)); the BFF turns it into 503 IDENTITY_UNAVAILABLE with `retryable: true`
  (identity-upstream.ts:62, route.ts:460-465). The same-key retry gets the same 503 every time. 255 characters saves.
- Expected: a typed, non-retryable 400 (the wire contract says a request that can never succeed must not be a 503).
- Reproduction: scripts/03-live-chain.probe.test.ts case D1, and scripts/02-identity-replay.test.mts
  ("edge: 300-char first name: 500").

### D4. "your child" is hardcoded English on four onboarding pages
- Severity: cosmetic. Shows only when a link carries no `name` parameter.
- Trigger: open /onboarding/create-pin?learnerId=X or /onboarding/pin-gate?learnerId=X in Spanish.
- Actual: "Crea un PIN para your child" and "¡Hola, your child!".
- Expected: a translated fallback (the setup page uses `t("genericLearner")`).
- Where: apps/web/src/app/onboarding/create-pin/page.tsx:17, pin-gate/page.tsx:50, brain-build/page.tsx:35,
  brain-review/page.tsx:30.
- Reproduction: scripts/05-create-pin-page.uiprobe.test.ts, last case.

## 5. Observations, not counted as defects

- O1. After a lost answer with no retry (the state D2 starts from), the child is on the parent's roster with the
  canonical grade and age (probe 6 T3), but the PIN route answers 404 NOT_FOUND until some scope-checked page has
  mirrored the learner into the web store: `PIN before -> 404 | assertCanReadLearner -> true | PIN after -> 200`.
  The PIN route does its own local lookup with no sync (pin/route.ts:38-48). In the onboarding order the
  assessment comes before the PIN, so a parent following the flow does not meet the 404.
- O2. The BFF PIN route accepts 5 and 6 digit PINs (probe J9: "12345" and "123456" are 200) while its error text
  and both UIs say 4 digits, and both gates submit at the fourth digit. Not reachable from the UIs.
- O3. Web and native differ at the PIN step: web asks for the PIN twice and shows it back (create-pin/page.tsx:56-79,
  119-120); native saves on the first entry with no confirmation (Onboarding.tsx:553-561, PinPad.tsx:15). The native
  "Ask a grown-up" on the PIN gate is plain text (PinGate.tsx:47); on web it is a button that notifies the parent.
- O4. The hosted onboarding e2e lanes (api and ui) run the BFF on its local store with identity-svc not configured.
  Before this pass no executed test drove BFF -> identity-svc for learner creation without a mock on one side.

## 6. Not verified

- Any native screen rendering or device behaviour on this commit (rows N1 to N5, 4n).
- Clerk itself and OTP delivery (outside services; only our exchange and error mapping were run).
- A real browser: the reload half of D2, double click, two tabs. Two tabs send two different operation keys, which
  by the code creates two learners; not run in a browser.
- The district step and the plan step as BFF-to-service chains.
- Whether a user whose stored role is not PARENT but whose token says PARENT can create a learner
  (provision-operation.ts:33 refuses when the two differ). Not tested; no evidence such tokens are issued.
- The fix in 21dc22a5e itself (staging spec) has no hosted run yet; it is not in this area.
- The known timing risk: the first onboarding-dob-grade.ui test took 54.9 s of a 60 s timeout on a cold dev server
  (hosted.md). Not re-measured here.
