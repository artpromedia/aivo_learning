# Hosted evidence: parent onboarding, invitations, assessments, baseline
Candidate: main f4b77774900977942d41edaf5cb1f4f633edee55. Notes taken 2026-11-15 (UTC evening).
Local checkout HEAD is 97abb9f0 (docs commit after the candidate).

## Run inventory (from list_workflow_runs)
- e2e.yml: 43747405229 push main f4b777749 success (18:33-18:53Z). Previous: 43743686947 on 91d1e9d7c success; 43731636045 workflow_dispatch branch claude/new-session-bghnlv 2a18bb0b4 success.
- e2e-realinfra.yml: 43747405249 push main f4b777749 success. Previous 43743687068 on 91d1e9d7c success; 43731641668 dispatch on 2a18bb0b4 success.
- mobile.yml: NO run on f4b777749. Newest 43743686954 push main 91d1e9d7c success; 43731644523 dispatch 2a18bb0b4 success.
- mobile-e2e.yml: NO run on f4b777749 or 91d1e9d7c or 2a18bb0b4. Newest 43732098961 (exact-release lane 4ece0717a, head 4ece0717a) FAILURE; 43722369874 (exact-release lane 2bcf1534, head 4ece0717a) FAILURE; 43673448442 schedule on 0005a08a FAILURE.
- deploy-staging.yml: 43752834961 on f4b777749 in_progress (updated 20:26Z); 43746975031 on 91d1e9d7c conclusion skipped; 43726155967 on 4ece0717a success.

## E2E 43747405229 on f4b777749 (candidate) - all 29 jobs' Playwright summaries show zero failed, zero flaky; grep for "flaky|retry #|passed on retry" across all job logs: no match
- api-lanes: tests/onboarding-dob-grade.e2e.spec.ts 5 passed 0 skipped; tests/parent-pin-handoff.spec.ts 3 passed; tests/team-seats.spec.ts 3 passed 2 SKIPPED ("seeded parent reads the canonical snapshot for their learner", "seeded parent cannot read a DIFFERENT learner's team": skip condition in spec = family-svc e2e seed not available); tests/baseline-readiness.e2e.spec.ts 20 skipped in api project (by design, runs in own job); tests/family-golden-journey.e2e.spec.ts 6 skipped in api project, then 6 passed in the golden-journey step ("[golden-journey] suite exit=0 passed=6 (floor: 6)") G1..G6 incl. G2 duplicate parent invite idempotent, G5 duplicate baseline finalize.
- ui-journeys (parent): tests/ui/onboarding-dob-grade.ui.spec.ts 5 passed 0 skipped 0 retries (lane 21 passed).
- baseline-readiness job: 20 passed, "suite exit=0 passed=20 skipped=0 (floor: 20)". Includes S9/S10 declined invite, S12 revoked teacher, FD-2 parent assessment tests.
- discovery-ui job: 12 passed, "suite exit=0 passed=12 skipped=0 (floor: 12)". Includes "an invitation is not accepted by an account of another role..." and finalize/consent journeys.
- learning-loop job: 10 passed (incl. "baseline places reading below grade...").
- authority-stacks: fullstack 19 passed (incl. "invitation delivery: a real comms outage dead-letters the email; resend after recovery delivers"), public enquiry 2 passed.
- ui-journeys (learner-stage): learner-quiz-take.ui.spec.ts 4 passed.
- api-lanes "Collect the staging journey lanes": core 15 collected, fixture 20 collected: load only, log says "nothing ran, nothing is proven beyond loading".
- Oddity observed: runner scripts print "using postgresql-16 binaries at /usr/lib/postgresql/18/bin".

## Deploy - Staging 43726155967 on 4ece0717a (last certified; conclusion success; certify job pushed staging-certified-4ece0717a... tags)
journey-evidence job (checked out 4ece0717a, ran against https://staging.aivolearning.com):
- core lane (staging-chromium): 14 passed + 1 flaky. "OK: 15 staging journey(s) ran, 0 skipped, 0 failed (minimum 10)". FLAKY: store-listings.spec.ts "homepage, footer and sign-in expose only verified live listings, fail closed otherwise" failed then passed on retry #1; error "page.goto: net::ERR_ABORTED at https://staging.aivolearning.com/verify-email". Not one of the four journeys.
  - parent-write-journeys.spec.ts 4 passed 0 skipped 0 retries: "adaptive baseline start persists a session and serves a render-safe item", "respond writes server-side and a FRESH start resumes the same run", 2 cross-tenant refusals. (baseline start + one respond only; no finalize on staging.)
- fixture lane (staging-fixture-chromium): 20 passed, 0 skipped, 0 failed, no retries.
  - invitation-collaboration-acceptance.spec.ts 6 passed; invitation-identity-acceptance.spec.ts 5 passed.
- contract lane: 5 passed.
- clerk exchange lane: 1 passed, 20 skipped "OK (PARTIAL - operator waiver) ... 20 skipped on missing credentials" (sign-in exchange fault states, not the four journeys).
- clerk lane: 21 passed, 0 skipped. J6 new-parent bootstrap -> one user + one tenant, /welcome; J7/J8/J9 invited teacher/caregiver/therapist accepts and gets the invite's role.
- smoke-backend: all required health checks passed (1 waived: comms-svc postmark credential sub-check, SMOKE_ALLOW_DEGRADED_POSTMARK=1).
- dispatch-mobile-e2e dispatched run 43732098961 (suite full, SHA 4ece0717a).

## Mobile E2E (mobile-e2e.yml): no run on the candidate
Newest run 43732098961 "exact-release lane: 4ece0717a" (dispatched by Deploy - Staging 43726155967, suite full), conclusion FAILURE. Only 3 jobs have logs: plan (success), seed-preflight (failure), mobile-e2e-verdict (failure).
- plan selected 68 Android flows and 38 iOS flows. Android list includes baseline-handoff.yaml, care-team-invitation-access.yaml, collaboration-invitation-acceptance.yaml, deeplink-multichild-pin-handoff.yaml, onboarding-school-district-control.yaml, onboarding-school-external-only.yaml, deeplink-learner-quiz-*. iOS list includes onboarding-school-district-control.yaml, onboarding-school-external-only.yaml, deeplink-learner-quiz-cold-scheme.yaml; it does NOT include baseline-handoff, care-team-invitation-access, collaboration-invitation-acceptance.
- seed-preflight: "converge FAILED - 1 alias(es): curriculum.version_publishable; 1 postcondition(s): curriculum-version.publishable" (curriculum fixture versions "have no objective 1-1 for the flows to edit"). "readiness: NOT-READY - 26/27 required alias(es) verified". Unrelated to the four journeys, but it blocked every device job.
- verdict: ANDROID_BUILD, ANDROID, ANDROID_CERT, IOS_BUILD, IOS, IOS_CERT all "skipped"; "seed-preflight did not succeed (failure) - no device evidence exists for this run."
- So ZERO Maestro flows executed. Fixture-only observations from the preflight against staging: "invite.identity_new_account fresh ... minted", "invite.collaboration_existing_account PENDING", "postcondition baseline-handoff.readiness - canonical readiness status=ready canStart=true blockers=[]", "baseline-handoff.baseline-absent". These are fixture states, not journey results.
- Inferred: candidate commit ff32925e ("fix(mobile-e2e): state the fixture syllabus objectives under an Objectives heading") targets this preflight failure; no hosted run has yet shown it fixed.
- Earlier runs: 43722369874 (exact-release lane 2bcf1534) failure; 43673448442 (schedule, 0005a08a) failure. Not read in detail yet.

## E2E 43731636045 workflow_dispatch on branch claude/new-session-bghnlv at 2a18bb0b4 (conclusion success; checkout SHA confirmed in log)
- api-lanes: onboarding-dob-grade.e2e 5 passed; parent-pin-handoff 3 passed; team-seats 3 passed 2 skipped; golden journey 6 passed (floor 6).
- baseline-readiness 20 passed 0 skipped (floor 20); discovery-ui 12 passed 0 skipped (floor 12); learning-loop 10 passed; authority-stacks 19 + 2 passed; learner-quiz-take 4 passed.
- FLAKY (the only flaky in this run): ui-journeys (parent) tests/ui/onboarding-dob-grade.ui.spec.ts:57 "add learner: date of birth and grade suggestion > a confirmed suggestion saves the suggested grade": first attempt FAILED at 1.0m ("Test timeout of 60000ms exceeded"; expect(getByRole('heading', { name: /Mila is added/ })).toBeVisible() element(s) not found, spec line 52), passed on retry #1 in 4.5s. Lane summary "1 flaky, 20 passed (6.4m)".
  - On the candidate run 43747405229 the same test passed first try but took 54.9s against the 60s test timeout (first test in a fresh dev server).

## CI 43747405357 on f4b777749 (candidate; success)
- verify-web-test shards 1-4 EXECUTED (turbo "@aivo/web:test: cache miss, executing"): shard1 266 files passed/2 skipped, 2482 tests passed/7 skipped; shard2 263/5, 2821/20; shard3 267/1, 3252/2; shard4 263/3, 2981/8. Zero failed. Journey-related vitest files seen passing include src/server/__tests__/parent-onboarding-routes.test.ts (16), src/app/onboarding/__tests__/assessment-submit-gate.test.tsx (12), add-learner-exact-grade (21), src/components/invite/AcceptInviteClient.test.tsx (11), src/lib/invites/send-outcome (14), baseline-finalize-failure (15), baseline-start-consent (4), baseline-contributors-compose (9), legacy-baseline-route-guard (9), fd1-discovery-next-steps (42), care-team components.
- verify-test-shard (assessment-svc), (family-svc), (identity-svc), (apps): turbo "FULL TURBO", every task "cache hit, replaying logs" (replayed log lines carry 18:18Z timestamps, before this run started at 18:33Z). So these unit shards did NOT re-execute on the candidate; they replayed results cached from an earlier run (inferred: the 91d1e9d7c run). Replayed totals: assessment-svc node:test 905 tests, 570 pass, 0 fail, 335 skipped; family-svc 998 tests, 293 pass, 0 fail, 705 skipped; identity-svc 1014 tests, 461 pass, 0 fail, 553 skipped. (Inferred: the skipped ones are DB-gated and run in db-certification.)
- db-certification jobs EXECUTED on the candidate (PASS line carries sha f4b77774...): assessment-svc 414 executed, 414 passed, 0 failed, 0 skipped, 60 required suites; family-svc 840/840, 0 skipped, 130 suites; learning-svc 618/618; iep-svc 211/211; integration-svc 182/182; web 34/34. family-svc suite includes team-invite email outcome tests.
- real-service-journeys: 2 passed (public enquiry; not the four journeys).

## E2E real-infra 43747405249 on f4b777749 (candidate; success)
- tests/realinfra/event-chain.spec.ts 5 passed, 0 skipped, no retries: "real-infra: assessment.baseline.completed chain" (POST baseline finalizes + publishes, redelivery idempotent, deny-by-default, events persisted). k6 smoke hits only /api/health and /api/brain/master (thresholds passed). Covers baseline completion event chain only.

## Mobile 43743686954 on 91d1e9d7c (newest; success). NO Mobile run on f4b777749 (inferred: mobile.yml push path filter; candidate changed only apps/web/Dockerfile)
- validate job: unit+contract node:test 1423 pass 0 fail 0 skipped; jest-expo 296 suites / 3721 tests passed, 0 failed. Journey-related suites PASS: baseline-access-states, baseline-consent-order, baseline-discovery-sections, baseline-finalize-gate, baseline-run-write-refusals, onboarding-consent-intent, onboarding-plan-free, onboarding-school-step, pin-gate-identity, screens Baseline, LearnerBaseline, InviteGate, AcceptInvite, Assessment, assessment-submit-gate.
- "E2E flow audit": static check of Maestro flows (242 asserted strings matched). No device execution in this workflow.

## E2E 43743686947 on 91d1e9d7c (main push; success)
- api-lanes: onboarding-dob-grade.e2e 5 passed, parent-pin-handoff 3 passed, team-seats 3 passed 2 skipped, golden journey 6 passed. baseline-readiness 20 passed 0 skipped; discovery-ui 12 passed 0 skipped. onboarding-dob-grade.ui 5 passed, no retry (first test took 44.4s).
- One flaky in this run, not in the four journeys: ui-journeys (marketing-home).

## Deploy - Staging 43752834961 on f4b777749 (CANDIDATE): journey-evidence job FAILED (job 132946424920, 20:26:17Z to 20:32:17Z); certify, dispatch-mobile-e2e, dispatch-model-qualification all "skipped"
Read via get_job_logs (job log) and list_workflow_jobs. Summary line in log: "Candidate SHA f4b777749... test checkout f4b777749... deployed /api/health f4b777749...".
- core lane (staging-chromium) against staging: 14 passed, 1 FAILED. Step "Run exact-SHA journeys against staging" exit 1.
  - FAILED (both attempts): tests/staging/parent-write-journeys.spec.ts:188 "write-path staging journeys (authenticated, durable, fresh-read) > respond writes server-side and a FRESH start resumes the same run".
    - attempt 1 (5.0s): "Error: completed run must not be resumed"; expect(s2.sessionId).not.toBe(s1.sessionId) at spec line 258. Meaning per spec: the respond returned done:true (the answer closed the baseline run), and the next start returned the SAME sessionId instead of a new session.
    - retry #1 (4.8s): "Error: the run must serve an item to answer"; s1.item Received: null at spec line 213 (after a second start, still no item).
  - parent-write-journeys other tests: "adaptive baseline start persists a session and serves a render-safe item" passed (3.7s); 2 cross-tenant refusals passed.
  - assert-journeys-ran: "FAIL: staging journey evidence is incomplete ... 1 REQUIRED journey id(s) ran but did not pass ... This release is NOT certified."
- fixture lane (staging-fixture-chromium): NOT RUN. Steps "Converge the journey fixture manifest (web lane)" and "Run the fixture-manifest journeys against staging" skipped (after the core failure). Assert step: "FAIL: no Playwright JSON report at .../journey-results.fixture.json". Summary lists all 20 fixture journeys "missing", incl. 6 invitation-collaboration-acceptance and 5 invitation-identity-acceptance.
- contract lane: 5 passed. clerk-exchange: 1 passed, 20 skipped (operator waiver). clerk lane: 21 passed 0 skipped (incl. J6 new-parent bootstrap, J7/J8/J9 invited teacher/caregiver/therapist accept).
- No "flaky" in this job. Auth launch verdict line: HOLD (auth exchange evidence, unrelated to the four journeys).
- Same test on the last certified deploy 43726155967 (4ece0717a, 15:38Z): passed first try in 3.5s.
- Not determined from logs: whether this is a product regression or the durable staging fixture learner's baseline run reaching its terminal state. Repo facts: 220 commits and 901 changed files between 4ece0717a and f4b777749; services/assessment-svc/src/routes/learner-baseline.ts changed (+/-225 lines) in commits 8eab5548, 6b57bf5f, 30168f80.
- Deploy - Staging 43752834961 final state (get_workflow_run at ~20:36Z): status completed, conclusion FAILURE.

## Other runs on 2a18bb0b4 (branch claude/new-session-bghnlv, workflow_dispatch 15:45Z): conclusions from listings
- Security & Supply-Chain 43731638696 success (not journey tests; logs not read).
- E2E real-infra 43731641668 success; Mobile 43731644523 success (logs not read; same job content as the runs read above).

## Mobile E2E history (newest first), all FAILURE, none reached a device job
- 43732098961 exact-release 4ece0717a (15:50Z): seed-preflight failure (curriculum fixture). Read.
- 43722369874 exact-release 2bcf1534 (14:04Z, 3 min). Not read.
- 43673448442 schedule 0005a08a (03:40Z, 3 min). Not read.
- 43668927185 exact-release 0005a08a (02:41Z, 3 min). Not read.
- 43639246613 PR lane #444 f5ea5b25 (2026-11-14 20:46Z): read. seed-preflight failure "converge FAILED ... 1 postcondition(s): lease.exclusive"; all device jobs skipped; planned only 6 Android / 4 iOS flows, none of the journey flows.
- 43632191074 PR lane #444 35cf5e41 (2026-11-14 19:27Z): failure. Not read.

## Code reading that bears on the candidate staging failure (files, not logs)
- The failing staging test calls /api/bff/assessment/api/baseline/:learnerId/start -> services/assessment-svc/src/routes/baseline-run.ts ("/api/baseline/:learnerId/start", line 550). At line 687: if the learner's current run has status "awaiting_finalization", start returns 200 with awaitingFinalizationBody(inProgress): the SAME session, no new run. A respond that ends the ladder sets status "awaiting_finalization" (lines 1396, 2066).
- git diff 4ece0717a..f4b777749 for baseline-run.ts is logging-only (req.log -> assessmentRouteLog). So this start behaviour is the same on the last certified commit.
- The staging spec (parent-write-journeys.spec.ts lines 257-258) expects that after respond done:true a fresh start opens a NEW session. Hermetic discovery-ui test "a finalize that never arrived is finished on return: the same run, no new one, its own revision" asserts the opposite for an unfinalized run (passed on the candidate).
- INFERRED (not proven; staging DB not inspected): the durable staging fixture learner's run reached the end of its ladder on this deploy (respond returned done:true), entered awaiting_finalization, and every later start returns that same run with no item. If so, the core lane will fail the same way on every re-run until the fixture run is finalized or reset, or the spec's done:true branch is changed. The spec never finalizes ("Deliberately NOT finalized here").

## Mobile E2E runs that did reach devices (nearest device evidence for the mobile journey flows)
- 43622204165 workflow_dispatch on branch claude/mobile-fixes-bghnlv, release SHA fd5f789f (2026-11-14 17:38Z), run conclusion FAILURE (Android: session-review.yaml product-failure; iOS device small-iphone: learner-lesson-complete failed). Journey flows, all Passed on attempt 1: Android baseline-handoff, care-team-invitation-access, collaboration-invitation-acceptance, deeplink-multichild-pin-handoff, onboarding-school-district-control, onboarding-school-external-only, deeplink-learner-quiz-warm/cold/cold-scheme; iOS onboarding-school-district-control, onboarding-school-external-only, deeplink-learner-quiz-cold-scheme. Retried flow (not a journey flow): iOS iPad parent-learner-switch failed attempt 1, passed attempt 2.
- 43492141321 exact-release lane dda9a65b (2026-11-13 19:25Z), run conclusion FAILURE (device matrix: learner-lesson-complete failed on 3 devices). Same journey flows all Passed on attempt 1 (same platform split).
- fd5f789f and dda9a65b are not in the local clone; ancestry to the candidate not determined.
- baseline-handoff.yaml, care-team-invitation-access.yaml, collaboration-invitation-acceptance.yaml are tagged "android" only: no hosted run executes them on iOS.

## Distance of evidence commits from the candidate (local git)
- 91d1e9d7c: 1 commit behind f4b777749 (apps/web/Dockerfile only). 2a18bb0b4: 7 commits behind (10 files: Dockerfile, values-production.yaml, audit-trail script+test, staging-fixture-controller-core.mts, ai-svc tests, billing-svc stripe.ts + test, tutor-svc db test). 4ece0717a: 220 commits behind, 901 files changed.
