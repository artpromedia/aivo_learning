# Deep-sweep gap ledger

<!-- GENERATED FILE — edit deep-sweep-gap-ledger.json and re-run
     node scripts/production-readiness/render-gap-ledger.mjs -->

- **Audited SHA:** `57a8e6a7703c8bc7573d17314d8bef5d402339ea`
- **Branch:** `claude/prompt-implementation-0yh86y`

> **Scope of verification.** Findings were reproduced by reading and executing the code at the audited SHA. Sweep 2 (same branch) fixed the previously-open items and added LOCAL PRODUCTION-LIKE verification: real PostgreSQL 16, the same app objects the containers boot, NODE_ENV=staging gates live — see local-prodlike-verification.md. No cluster, staging credentials, or deployed build were available: nothing here has run against a DEPLOYED environment, and the release decision reflects that.

## Summary

| | Count |
| --- | --- |
| Findings | 17 |
| P0 | 7 |
| P1 | 7 |
| P2 | 2 |
| P3 | 1 |
| FIXED | 15 |
| MITIGATED | 2 |

### Index

| ID | Sev | Status | Title | Commit |
| --- | --- | --- | --- | --- |
| [AIVO-P0-01](#aivo-p0-01) | P0 | FIXED | Enterprise feature flags never reached the web pods | `be1b733` |
| [AIVO-P0-02](#aivo-p0-02) | P0 | FIXED | The legacy four-question client-scored baseline stayed routable in production | `be1b733` |
| [AIVO-P0-03](#aivo-p0-03) | P0 | FIXED | The client could seed its own ability estimate | `b4da81c` |
| [AIVO-P0-04](#aivo-p0-04) | P0 | FIXED | approveBrainClone invented an approved clone; readiness inferred all evidence from row existence | `d0dd6e0` |
| [AIVO-P0-05](#aivo-p0-05) | P0 | FIXED | Mobile advanced onboarding past a failed baseline finalization | `89740f1` |
| [AIVO-P0-06](#aivo-p0-06) | P0 | MITIGATED | The item bank cannot support a K-12 multidomain placement, and served anyway | `afefbfa` |
| [AIVO-P0-07](#aivo-p0-07) | P0 | FIXED | A skipped staging journey certified the release | `79a9b0b` |
| [AIVO-P1-08](#aivo-p1-08) | P1 | FIXED | Baseline start loads no care-team, IEP or evidence-ledger context | `aa2aa6d` |
| [AIVO-P1-09](#aivo-p1-09) | P1 | FIXED | Finalization does not transactionally initiate the Brain Clone pipeline | `aa2aa6d` |
| [AIVO-P1-10](#aivo-p1-10) | P1 | FIXED | brain-svc gates cloning on a retired prerequisite and serves latest-not-approved | `85c3e48` |
| [AIVO-P1-11](#aivo-p1-11) | P1 | FIXED | Tutor and lesson records do not persist the profile/brain revision they used | `d283abd` |
| [AIVO-P1-12](#aivo-p1-12) | P1 | FIXED | The Brain Clone review UI cannot initiate a missing build | `db0a55c` |
| [AIVO-P1-13](#aivo-p1-13) | P1 | MITIGATED | Staging certification proves no write path | `79a9b0b` |
| [AIVO-P1-14](#aivo-p1-14) | P1 | FIXED | Lesson-shell speak steps simulate recording | `bf64ca0` |
| [AIVO-P2-15](#aivo-p2-15) | P2 | FIXED | A dead AI-generated item pipeline pointed at children | `be1b733` |
| [AIVO-P2-16](#aivo-p2-16) | P2 | FIXED | The journey inventory mis-classifies service-wired controls as unwired | `c07cd0d` |
| [AIVO-P3-17](#aivo-p3-17) | P3 | FIXED | Server/lib/i18n tests written as .tsx were collected by nothing | `be1b733` |

### Severity key

- **P0** — Unsafe or untruthful in production: opens a gate without proof, fabricates state, mis-measures a child, or lets a release certify on no evidence.
- **P1** — Materially incomplete production behaviour; recoverable but not honest or durable end to end.
- **P2** — Correctness or maintainability defect with a contained blast radius.
- **P3** — Hygiene.

### Status key

- **FIXED** — Implemented in this branch and covered by a test that fails against the pre-fix code.
- **MITIGATED** — Behaviour is now truthful/fail-closed, but the underlying capability is still missing.
- **OPEN** — Reproduced and documented; not fixed in this branch.

## Findings

### AIVO-P0-01

**Enterprise feature flags never reached the web pods**

`P0` · `FIXED` · commit `be1b733`

- **Persona:** all web personas
- **Route / control:** infra/k8s/web/base/web-learner.yaml, /api/onboarding/baseline-config, /admin/district
- **Reproduction:** web-learner.yaml:54 envFroms aivo-web-flags. That ConfigMap (infra/k8s/web/base/feature-flags-configmap.yaml) carried only the four AIVO_FEATURE_HOME_FRAMEWORK_W2..W5 flags. AIVO_FEATURE_ADAPTIVE_BASELINE_V2 and AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE live only in aivo-enterprise-flags (infra/k8s/base/enterprise/feature-flags-configmap.yaml), mounted by the Helm-deployed backend services and never by a web pod.
- **Expected behaviour:** Every enterprise flag the web server reads resolves to its intended production value inside the web pod.
- **Root cause:** apps/web resolves flags from process.env INSIDE the web pod, but the web frontends deploy from infra/k8s/web via reusable-deploy.yml, not the aivo-service chart. A flag present only in the enterprise ConfigMap resolves to its code default (false). The enterprise ConfigMap's own comment shows the authors knew this for the HOME_FRAMEWORK flags; the two web-read enterprise flags were left behind anyway.
- **Impact:** Adaptive baseline never advertised in production; /admin/district served its 'not enabled for this deployment' wall despite the workflows shipping and being enabled platform-wide.
- **Why existing gates missed it:** Source scanners and unit tests — code, tests and the enterprise ConfigMap were each correct in isolation. Only the pod's rendered environment was wrong.
- **Fix:** Mounted both flags into aivo-web-flags. Declared AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE explicitly as false so that safety gate is auditable rather than accidental.
- **Tests:**
  - scripts/ci/check-web-feature-flags.mjs (CI gate; fails on the pre-fix ConfigMap, reporting all three)

### AIVO-P0-02

**The legacy four-question client-scored baseline stayed routable in production**

`P0` · `FIXED` · commit `be1b733`

- **Persona:** learner, parent
- **Route / control:** /onboarding/baseline
- **Reproduction:** apps/web/src/app/onboarding/baseline/page.tsx was a bare "use client" page with a hardcoded four-item QUESTIONS array carrying `correct: true|false`. Only client-side routing in /onboarding/assessment and /onboarding/baseline-adaptive steered users elsewhere.
- **Expected behaviour:** A deployed environment cannot execute a client-scored baseline by any route.
- **Root cause:** Client-side routing was treated as a gate. The route itself had no server-side guard, so the URL remained directly reachable.
- **Impact:** Any learner, parent or crawler could open the URL, run a quiz whose answer key ships in the JS bundle, and POST a fabricated baseline result for a learner.
- **Fix:** Split into a server component that notFound()s in production and staging; the rule is centralised in server/onboarding/baselinePolicy.ts and shared with the baseline-config probe so the hard 404 and the advisory answer cannot drift.
- **Tests:**
  - apps/web/src/server/__tests__/legacy-baseline-route-guard.test.ts (9 tests)

### AIVO-P0-03

**The client could seed its own ability estimate**

`P0` · `FIXED` · commit `b4da81c`

- **Persona:** learner, parent, any JWT holder
- **Route / control:** POST /api/baseline/:learnerId/start
- **Reproduction:** services/assessment-svc/src/routes/baseline-run.ts accepted `priorTheta` in the request body and passed it to startServerSession → startRun, which sets `theta: opts.priorTheta ?? 0` and then walks it with a plain per-response update and no shrinkage.
- **Expected behaviour:** No client-supplied value influences the ability estimate. The route header already promised exactly this.
- **Root cause:** The re-baseline seeding affordance from a sibling route was exposed on the public body schema instead of being derived server-side.
- **Impact:** Any holder of a learner or parent JWT could set the starting ability estimate and materially bias the committed placement — the measurement the whole onboarding chain rests on.
- **Fix:** Removed priorTheta from the body schema. The seed now comes only from the learner's own prior server-measured placement (learnerProfiles.thetaPlacement). No caller sent the field.
- **Tests:**
  - services/assessment-svc/test/adaptive-profile-writer.test.ts (placement invariance across all 12 access-preference combinations)

### AIVO-P0-04

**approveBrainClone invented an approved clone; readiness inferred all evidence from row existence**

`P0` · `FIXED` · commit `d0dd6e0`

- **Persona:** parent, learner
- **Route / control:** POST /api/brain/:learnerId/approve, GET brain readiness
- **Reproduction:** clone.ts#approveBrainClone inserted a brain_states row with approvalStatus 'approved' and an empty profile when none existed. readiness.ts mapped `no row → all prerequisites false` and `any row → all prerequisites true`.
- **Expected behaviour:** Approval requires a built clone. Readiness reports what the evidence stores actually contain.
- **Root cause:** The brain_states row was treated as proof of everything upstream of it.
- **Impact:** The teach gate could open with no valid clone revision ever generated — no functioning level, mastery, accommodations, source baseline or profile revision. That invented clone then also told the parent their assessment, their child's baseline and a consent record all existed when none did. Conversely a learner who had completed all three was told none were done until a build happened to run.
- **Fix:** Approval refuses with brain_clone_not_built and audits the refusal. Readiness queries learner_assessments (submitted), learner_baselines and consents (active), all tenant-scoped; the clone row now supplies only the job status.
- **Tests:**
  - apps/web/src/server/__tests__/brain-teach-gate-integrity.test.ts (6 DB-backed tests; 5 fail against the pre-fix files)

### AIVO-P0-05

**Mobile advanced onboarding past a failed baseline finalization**

`P0` · `FIXED` · commit `89740f1`

- **Persona:** parent, learner (mobile)
- **Route / control:** apps/mobile/src/screens/Baseline.tsx
- **Reproduction:** finish() awaited finalizeAdaptiveBaseline and discarded the Result, then unconditionally setPhase('done') and called onComplete().
- **Expected behaviour:** Onboarding advances only on a confirmed durable write.
- **Root cause:** Unchecked Result at the one seam that decides whether the flow advances.
- **Impact:** A finalize that 4xx'd, 5xx'd or never reached assessment-svc still advanced to brain review, where a parent could review and APPROVE a Brain Clone built on a baseline that was never finalized and a learning profile that was never written. Nothing looked broken: answers persist item-by-item, so the run simply had no result.
- **Fix:** Added a finalizeError phase mirroring the web runner, with a retry that re-finalizes the same session id and deliberately no 'continue for now'.
- **Tests:**
  - apps/mobile/src/__tests__/components/baseline-finalize-gate.test.tsx (4 tests; 3 fail against the pre-fix body)

### AIVO-P0-06

**The item bank cannot support a K-12 multidomain placement, and served anyway**

`P0` · `MITIGATED` · commit `afefbfa`

- **Persona:** learner
- **Route / control:** POST /api/baseline/:learnerId/start
- **Reproduction:** packages/item-bank/data/assessment-bank-v1.json holds 12 items covering 12 of 78 K-12 subject x grade cells; grades 7-12 hold zero. assessment-bank-db.ts bucketed by SUBJECT only and never filtered by grade, passing gradeBand solely to the difficulty mapper. The sole production guard tested bank existence, not adequacy.
- **Expected behaviour:** A grade/domain cell the bank cannot measure is refused, not filled with whatever items exist.
- **Root cause:** A 12-item demonstration fixture was promoted to the production source of truth with no coverage contract, and the selection layer made bank narrowness invisible at request time.
- **Impact:** A 9th grader's adaptive placement was the same kindergarten counting item and 5th-grade fraction item every other learner saw, scored as though it measured them. Downstream floors (SUBJECT_THETA_MIN_ITEMS=4, SE_STOP=0.5, MAX_ITEMS=20) exceed what 12 items supply, so every safety valve degraded silently — including a runner path that returns no next item with stop=false, leaving the session in_progress forever.
- **Fix:** Added services/baseline-bank-readiness.ts with an explicit coverage contract (>=8 items within +/-3 grades, spanning >=2 subjects) and a typed BankInsufficientError. Fails closed in production/staging; the start route returns 503 bank_insufficient with the blockers.
- **Residual risk:** CLOSED in content, one operational run remaining. assessment-bank-v2.json covers every K-12 grade (321 items, math+reading at every grade), with grade-window serving, a grade-derived theta prior, and a review gate that freezes-but-refuses unreviewed banks in production. Human curriculum review of the 309 AI-authored items completed 2026-08-14, signed off by Ofem E. Ofem (Director) — recorded per-item (`review.status: approved` with attribution; authoring provenance + reviewer rationales retained) so the importer computes `review_state = approved`. Until the "Import — Assessment bank" workflow (now v1 + v2) is run against staging/production, those environments still serve v1 and grades 6-12 refuse honestly — surfaced since 2026-08-14 as a typed, non-retryable "not available for this grade yet" state instead of a retry card.
- **Tests:**
  - services/assessment-svc/test/baseline-bank-readiness.test.ts (including the v2 approved-with-attribution assertions and the measured v1 grades-7-12 gap record)

### AIVO-P0-07

**A skipped staging journey certified the release**

`P0` · `FIXED` · commit `79a9b0b`

- **Persona:** release engineering
- **Route / control:** .github/workflows/deploy-staging.yml, e2e/tests/staging/exact-sha-journeys.spec.ts
- **Reproduction:** The only authenticated journey was gated by an in-body test.skip(!PARENT_EMAIL). Both credentials unset → skipped → job exits 0. test.skip(!BASE) skips all six the same way. The exact-SHA assertion sat behind `if (EXPECT_SHA)`. No reporter emitted machine-readable results and nothing counted executed tests.
- **Expected behaviour:** A missing prerequisite is a red gate.
- **Root cause:** Playwright treats a skipped test as a non-failure, and the pipeline's only signal was the process exit code. `certify` needs [resolve, deploy, journey-evidence] with no `if:`, and deploy-production's promotion check verifies only that the staging-certified-<sha> marker exists and the digests match.
- **Impact:** A release could be promoted to production having proved nothing beyond HTTP 200, db:'ok' and four unauthenticated page renders.
- **Fix:** Added certification mode (E2E_REQUIRE_STAGING_CREDS=1) turning every env-gated precondition into a hard error and making the SHA binding mandatory; added a JSON reporter and scripts/ci/assert-journeys-ran.mjs, wired as a workflow step that fails on any skip, any failure, a missing report, or fewer than MIN_JOURNEYS executed.
- **Tests:**
  - Verified against fixtures for all five outcomes (all-skipped, all-passed, one-failed, missing-report, too-few); only all-passed exits 0.

### AIVO-P1-08

**Baseline start loads no care-team, IEP or evidence-ledger context**

`P1` · `FIXED` · commit `aa2aa6d`

- **Persona:** learner, parent, teacher, therapist
- **Route / control:** POST /api/baseline/:learnerId/start
- **Reproduction:** The start handler touches exactly three sources: the learners row, an in-progress session row, and the item-bank snapshot. A grep across the whole start chain for parentAssessments|teacherAssessments|therapistAssessments|iepProfiles|assessmentEvidence|learnerAdaptiveProfiles|accommodation returns zero hits.
- **Expected behaviour:** Authorized adult and historical evidence shapes access supports, presentation mode, starting hypotheses and domain coverage before the first item is served.
- **Root cause:** The evidence ledger (services/evidence-ledger.ts#selectBundleSources) reads exactly these sources but is only reachable from a separate, separately-flagged synthesis endpoint that runs AFTER a baseline exists. No seam exists in start where access context could apply.
- **Impact:** A learner with an IEP read-aloud accommodation is served the same run as anyone else. No immutable evidence-bundle snapshot is taken at start, so runs are not reproducible against the evidence that existed at the time.
- **Fix:** baseline-access-context.ts loads the approved profile revision's accessProfile + finalised IEP accommodations at start, derives read-aloud/AAC/response-mode additively, persists the context with row-level provenance on the session, feeds item selection at start and the composed profile at finalize (requiresAAC adult-sourced only; responseMode precedence self-report > adult record > default; provenance cites exact rows). Placement invariance re-proven (Rule A).
- **Residual risk:** A full immutable evidence-bundle SNAPSHOT at start (beyond the access context + source ids) still only happens at synthesis time.

### AIVO-P1-09

**Finalization does not transactionally initiate the Brain Clone pipeline**

`P1` · `FIXED` · commit `aa2aa6d`

- **Persona:** learner, parent
- **Route / control:** POST /api/baseline/:learnerId/finalize
- **Reproduction:** The finalize transaction commits the baseline result and the adaptive-profile revision, but enqueues no outbox row and publishes no event that a durable consumer turns into a clone job.
- **Expected behaviour:** Finalization commits the result and an outbox event in the same transaction; a durable consumer synthesizes the profile and starts an idempotent clone job.
- **Impact:** The chain from a finalized baseline to a built clone depends on separate manual/HTTP triggers rather than a durable, restart-safe event flow.
- **Fix:** Finalize inserts a brain_clone_jobs row + queued event IN THE SAME TRANSACTION as the baseline result (transactional outbox; idempotent, re-baseline repoints the open job). brain-svc gains a fleet-safe worker (advisory-lock election, optimistic claims, exponential backoff, dead-letter as failed, append-only event ledger, GET /clone-jobs status endpoint) that parks without canonical consent (COPPA fail-closed) and builds clones born pending_parent_review with the approved revision pinned. Proven end-to-end on real Postgres including the consent park-then-build sequence.
- **Residual risk:** Web-local consent grants are not yet mirrored into the canonical consent store; in a topology that never writes shared consents, jobs park VISIBLY as awaiting_required_inputs (by design) until consent sync lands.

### AIVO-P1-10

**brain-svc gates cloning on a retired prerequisite and serves latest-not-approved**

`P1` · `FIXED` · commit `85c3e48`

- **Persona:** learner
- **Route / control:** services/brain-svc/src/brain_svc/routes/brain.py
- **Reproduction:** The clone endpoint checks assessment_attempts.type = 'discovery_adventure' rather than the adaptive-baseline/profile tables. GET /api/brain/{learner_id} selects `ORDER BY version DESC LIMIT 1` with no approval_status predicate.
- **Expected behaviour:** The prerequisite is the current baseline/profile state, and consumers can request the ACTIVE APPROVED revision.
- **Impact:** Consumers cannot pin the approved revision even if they wanted to — the read endpoint has no way to express it.

### AIVO-P1-11

**Tutor and lesson records do not persist the profile/brain revision they used**

`P1` · `FIXED` · commit `d283abd`

- **Persona:** learner
- **Route / control:** services/tutor-svc, services/learning-svc
- **Reproduction:** tutor_sessions, lesson_sessions, homework_* and learning_paths carry no profileRevisionId/brainRevisionId column. tutor-svc's fetchBrainContext returns an untyped bag and collapses every failure to {}. learning-svc's lesson-shell planner fabricates `profileVersion ?? 1`.
- **Expected behaviour:** Every tutor turn, lesson, homework session and path records the exact approved revision it adapted from.
- **Fix:** Migration 0178 adds typed nullable provenance columns to tutor/lesson/homework/path/plan/evidence tables; both instruction services now consume ?approved=true only; every insert site stamps the exact revision identity (all-null when degraded, never fabricated); the learning-path teach gate returns the revision that opened it; the profileVersion ?? 1 fabrication is superseded by the authoritative UUID id.
- **Residual risk:** tutor-svc still lacks a hard teach GATE at chat-session start (learning-svc's lesson/path gate is the enforcement point); unapproved brains now shape nothing, but a chat session can open without one.

### AIVO-P1-12

**The Brain Clone review UI cannot initiate a missing build**

`P1` · `FIXED` · commit `db0a55c`

- **Persona:** parent
- **Route / control:** /onboarding/brain-review, components/brain-clone/BrainCloneWatch.tsx
- **Reproduction:** Retry/regenerate require an existing clone; there is no affordance that starts a build when none exists.
- **Expected behaviour:** A missing/failed/stalled clone is shown truthfully AND is recoverable from the UI.
- **Impact:** Since AIVO-P0-04 made approval refuse when no clone exists, a learner whose build never ran now sees an honest refusal with no in-product recovery path. This is strictly better than the previous silent fabrication, but it is not yet recoverable.

### AIVO-P1-13

**Staging certification proves no write path**

`P1` · `MITIGATED` · commit `79a9b0b`

- **Persona:** release engineering
- **Route / control:** e2e/tests/staging/
- **Reproduction:** The staging project matches one file with six read-only tests. Of the 501 controls in docs/journey-inventory.json, the staging gate exercises zero. Specs that do cover adaptation/brain/lesson run only against a hermetic local harness in a non-gating workflow.
- **Expected behaviour:** Critical exact-SHA staging journeys cover baseline adaptation, clone build/review/approval, first lesson, persistence after reload, an IEP mutation, an invite, a billing/entitlement assertion, and negative cross-tenant cases.
- **Impact:** Certification proves the deployment serves pages, not that it works.
- **Partial progress:** Sweep 2 added parent-write-journeys.spec.ts (authenticated baseline write, fresh-request resume persistence proof, negative cross-tenant) — required in certification mode with MIN_JOURNEYS raised 6 to 9, so unprovisioned fixtures now fail the gate red.
- **Residual risk:** The write-path spec has never EXECUTED against a live deployment (none reachable from this workspace); it runs, or fails the gate red, on the next staging deploy. Clone approval, first lesson, IEP mutation, invite and billing journeys remain unauthored.

### AIVO-P1-14

**Lesson-shell speak steps simulate recording**

`P1` · `FIXED` · commit `bf64ca0`

- **Persona:** learner
- **Route / control:** components/learner/lesson-shell/SpeakPanel.tsx
- **Reproduction:** With AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE off (its state in every environment), startSimulated() lights the mic, waits SIM_RECORD_MS on a setTimeout, then submits { saidAloud: true } as the answer. Nothing is captured.
- **Expected behaviour:** Either real capture under a recorded consent basis, or a step that does not present itself as recording.
- **Root cause:** Real capture is gated behind a guardian-consent flow that does not exist (ADR-003 §1, 'consent flow TBD').
- **Impact:** A setTimeout-driven completion is presented to a child as their spoken answer being heard.
- **Fix:** The simulated recording is deleted: practice mode renders no mic and accepts an immediate, honest tap attestation (sayItPractice in all 10 locales). Real capture now requires the org flag AND a per-learner speech_capture consent scope (hasSpeechCaptureConsent) — enforced in code, so even flipping the flag cannot record a child without speech-specific consent.
- **Residual risk:** The guardian consent-granting UI for the speech_capture scope remains unbuilt; until it ships, capture is off for everyone and the practice mode is the (honest) experience.

### AIVO-P2-15

**A dead AI-generated item pipeline pointed at children**

`P2` · `FIXED` · commit `be1b733`

- **Persona:** learner
- **Route / control:** infra/k8s/baseline-bank-cron.yaml, web_baseline_bank
- **Reproduction:** The CronJob mounted its script from a ConfigMap built out of scripts/generate-baseline-bank-db.mjs — a file that has never existed on main — and pinned the mutable tag assessment-svc:latest. A repo-wide search finds no reader of the web_baseline_bank table it filled.
- **Expected behaviour:** AI-generated items enter an authoring/review queue only, never a serving table.
- **Impact:** Had it ever run, it would have UPSERTed raw ai-svc output into a serving table with no human content review, answer-key validation, safety/accessibility check or version freeze.
- **Fix:** Deleted the CronJob and marked the table RETIRED in the schema with the full rationale. The table is kept (empty, unread) rather than dropped so the migration journal stays linear.

### AIVO-P2-16

**The journey inventory mis-classifies service-wired controls as unwired**

`P2` · `FIXED` · commit `c07cd0d`

- **Persona:** engineering
- **Route / control:** scripts/generate-journey-inventory.mjs, docs/journey-inventory.json
- **Reproduction:** The classifier's generic matcher `(?:<[^>]*>)?` is not nesting-aware, so `viaService<Partial<DistrictSettings>, DistrictSettings>("identity", ...)` halts at the inner `>`, matches neither branch, and falls through to the `wire: "none"` default. 22 controls are affected. The summary block publishes serviceWired and nextLocal but never a `none` count, so they are invisible to anyone reading it.
- **Expected behaviour:** Classification is accurate, the unwired bucket is disclosed, and a residual `none` fails the gate.
- **Impact:** The inventory under-reports wiring and hides a bucket. Separately (and genuinely), 105 of 147 next-local handlers report auditWired:false.

### AIVO-P3-17

**Server/lib/i18n tests written as .tsx were collected by nothing**

`P3` · `FIXED` · commit `be1b733`

- **Persona:** engineering
- **Route / control:** apps/web/vitest.config.ts
- **Reproduction:** The include globs accepted .tsx only under src/components. A server test added as .tsx ran in no suite and reported no failures.
- **Expected behaviour:** A test file that looks collected is collected.
- **Fix:** Widened the globs to {ts,tsx} and set the automatic JSX runtime to match the Next build. No pre-existing test was affected — only the new one had hit it.

