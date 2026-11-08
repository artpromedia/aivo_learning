# PreK-12 adaptive teaching, assessment and persistence — backend workstream report

Branch: `claude/new-session-twf6vb` · Audit baseline: `main 0d6c415fefcb36e942820a3bead9b417a45dda72`
(main was still at the baseline when this branch was cut; no newer fix on main touched the audited
files). Open PRs inspected: [#374](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/pull/374)
(red-team backend fixes — 189 files, none in family-svc/learning-svc/tutor-svc source) and
[#385](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/pull/385) (K12-2 Wave 2 draft
skills — curriculum seeds only). Neither overlaps this branch; the 18,810 K-12 draft slots and the
Wave-5 lesson-pack work on main are untouched.

This document is the reviewable hand-off: what was reproduced, what was fixed (with the regression
that fails on the baseline and passes now), the exact commands and results, and — separately — the
gates that are NOT established by this work.

Companion files: [contracts.md](./contracts.md) (every changed/added API: success and all
non-success payloads, authorization and idempotency rules), [migration-0388.md](./migration-0388.md)
(rollback and backfill plan), [runtime-band-matrix.md](./runtime-band-matrix.md) /
[runtime-band-matrix.json](./runtime-band-matrix.json) (tutor × exact grade runtime content binding, one
layer of the coverage record).

## 1. Findings reproduced and repaired

Each regression suite below was executed against the baseline source (fixes stashed) and FAILED on
every case, then passed with the fixes. The baseline run output is recorded in §4.

| # | Finding (audit) | Reproduced | Fix | Regression |
|---|---|---|---|---|
| B01 | `POST /api/family/quizzes/:id/submit` preferred a UUID `body.learnerId` before resolving the LEARNER identity and skipped the relationship guard; quiz read/submit were not tenant scoped; any tenant user could take any published quiz | yes — cross-tenant read 200, learnerId spoof 201 | one `resolveQuizActor` for GET take, POST submit and the learner's own submission read: token-bound learner (spoof → 403 `learner_identity_mismatch`), tenant-scoped quiz, publication + assignment (author's ACCEPTED link or active classroom); adults need a live relationship; PLATFORM_ADMIN/tenant membership alone is refused; author results route tenant-scoped | `services/family-svc/test/quiz-submission-integrity.test.ts` (cases 1–3, 7) |
| B02 | Every raw answer was graded and inserted; repeated correct answers counted twice; no unique (submission, question); writes outside a transaction; no replay protection | yes — duplicate answer scored 2× | pre-write validation (duplicate/unknown question, malformed/non-string answer, off-option, stale `quizVersion`), exactly-one grade per authored question, bounded totals, one transaction (submission + responses + audit + receipt), `Idempotency-Key` replay; migration 0388: unique index, `submission_key`, check constraints, reviewed dedup backfill | same file (cases 4–6, 8) |
| B03 | Adult review passed `skillId: resp.stepId` — a shell step id masqueraded as a graph skill | yes — outbox observation `skill_id = "s1"` | `resolveReviewSkillBinding` resolves the canonical skill from the ORIGINAL lesson session (construct → template primary graph skill → flagged legacy code) after tenant/learner/session/step/item-version/rubric checks; the service refuses `skillId === stepId` | `services/learning-svc/tests/domain-review-integrity.test.ts` (cases 1, 5, 7) |
| B04 | `decideDomainReview` wrote decision, response result and outbox in three separate statements; concurrent confirm/reject both proceeded; the outbox key `mastery-observations:<session>:<learner>` made the second reviewed step in a session a no-op | yes — second review `enqueued:false`; crash left decided review without evidence | one transaction with `SELECT … FOR UPDATE` + pending→decided compare-and-set; review-scoped outbox key and `event_id`; injected DB crash rolls everything back; exactly one winner under concurrency | same file (cases 2, 3, 4, 6) |
| B05 | Legacy plan picked the FIRST default pack before resolving grade; agent open sanitized into `gatedBody` but composition received the raw body; composition preferred `body.gradeBand`/brain `grade_band` over the per-subject level | yes — grade-5 band planned from math-K; raw body reached `composeAndPersistPlanForSession` | `lib/canonical-context.ts`: one governed per-subject context (`resolveCanonicalTeachingContext`), `selectPlanningBand`, `gateClientContentPack`; agent open passes the gated body + planning band; composition precedence planning band → trusted body → session delivery level → brain grade (audited); legacy route resolves level first and selects by band tier; request packs validated for subject/band binding | `services/tutor-svc/tests/canonical-context.test.ts`, `tests/tutor-plan-level-binding.test.ts`, B05/B06 cases in `tests/agent-session-route.test.ts` |
| B06 | Session-open said `rung=full` while plan binding failed silently; NON_VERBAL learners could be negotiated to LOW_VERBAL silently | yes | `planReadiness` (target_bound vs conversation_only, assigned, canCompleteAsTaught, actionable recovery) + `instructionalLevel` on the open response and audit; `negotiateFunctioningLevelDetailed` refuses a verbal negotiation without a verified non-verbal response method (409 `functioning_level_unsupported`); `POST /plan` reads `body.gradeBand` only from a service caller | same suites |
| B12 (scoring part) | NOVA-RATIO compared numbers only; typed `1/2` vs `0.5` was not equivalent; no item-defined precision | yes | `parseRationalAnswer` (integer/decimal/fraction/mixed, no eval), `ratioTolerance` from `precision`/`tolerance`, `ratioCellEquals`; missing cell → `malformed` | `services/learning-svc/tests/nova-ratio-equivalence.test.ts` |
| B13 | Shop return page could not show verified state (no order-status API); help-center success page rendered "received" for any `?id` | yes | `GET /api/order-status` (Stripe session → persisted `shop_orders` row, webhook-authoritative status, no customer data) + return-page lookup; help-center success page renders an `unconfirmed` state unless the owner cookie matches a persisted record (copy in 10 locales) | `apps/shop/tests/order-status.test.mjs`; help-center catalog parity test |
| B15 | Only POST/DELETE question existed; create wrote `sortOrder` 0/1; deletes with responses 500'd on the FK | yes | PATCH/reorder/duplicate/guarded DELETE with author+tenant scope, If-Match version guard (every mutation bumps the quiz version → in-flight takes get `quiz_version_changed`), unique complete ordering, immutable published-attempt snapshots (`question_has_submissions`), duplicate replay on Idempotency-Key, OpenAPI schemas, BFF allowlist | `services/family-svc/test/teacher-quiz-question-builder.test.ts` |

Also fixed while there: `GET /api/family/teacher/quizzes/:id/results` requires a teacher role and is
tenant scoped; the family-svc OpenAPI ratchet improved from 65 to 61 uncovered routes.

## 2. Contracts published

[contracts.md](./contracts.md) lists, for every changed or added endpoint, the authorization rule
(tenant / actor / learner), the idempotency rule for every mutation, the success payload and every
non-success payload with stable error codes. Frontend (Devin) and integration should generate fixtures
from it; the family-svc OpenAPI document also carries schemas for the new routes.

## 3. Migrations

One migration: `0388_quiz_submission_integrity` with a reviewed down file and an in-migration backfill
(parked duplicates + recomputed totals). Details and operator pre-flight in
[migration-0388.md](./migration-0388.md). `pnpm --filter @aivo/db run db:check:down` passes (406/406).

## 4. Commands and results

Environment: fresh local PostgreSQL 16.15 cluster (`aivo_test`), full journal applied (0000–0388),
`app_runtime` role provisioned with `scripts/ci/db-certification.mjs provision-runtime-role --service
family-svc --disposable-cluster` for the RLS suites. No live learner environment was touched; every
suite uses synthetic tenants it creates and removes. Node 22.23.4, pnpm 10.26.1.

### 4.1 Baseline reproduction (fixes stashed, new suites run against `0d6c415f` source)

```
services/family-svc  test/quiz-submission-integrity.test.ts   8/8 subtests not ok
services/learning-svc tests/domain-review-integrity.test.ts   7/7 tests not ok
services/tutor-svc    (legacy route) grade-5 band → math-k pack; agent open: raw body reached composition
```

### 4.2 Regression and affected suites (with fixes)

| Suite | Result |
|---|---|
| family-svc `quiz-submission-integrity`, `teacher-quiz-question-builder`, `teacher-quizzes`, `learner-quizzes`, `teacher-quiz-submission-review`, `quiz-fixture-helper` | 32 pass / 0 fail |
| family-svc full `test/*.test.ts` (first run, no RLS role) | 862 tests: 853 pass, 4 fail (3 prerequisite failures = missing `AIVO_RLS_RUNTIME_DATABASE_URL`; 1 = `quiz-fixture-helper` answering "true" to a multiple-choice question, now answers per type), 5 subtests counted twice by the reporter |
| family-svc RLS-dependent suites with the provisioned role (`care-support-evidence`, `role-task-http`, `teacher-quiz-submission-review`, `quiz-submission-integrity`) | 31 pass / 0 fail |
| family-svc full `test/*.test.ts` with the provisioned `app_runtime` role (second run, after the fixture fix) | 862 tests: 857 pass, 0 fail, 5 skipped (declared skips) — exit 0 |
| learning-svc `domain-item-scoring`, `domain-review-integrity`, `nova-ratio-equivalence` | 32 pass / 0 fail |
| tutor-svc full `tests/*.test.ts` | 1600 tests: 1599 pass, 1 fail — `tests/e3-homework-problem-session-complete.test.ts`, which fails identically on the baseline (verified with tutor-svc src stashed); unrelated to this branch |
| apps/shop `node --test tests/*.test.mjs` | 16 pass |
| apps/help-center `catalog-parity.test.ts` | 12 pass |
| apps/web `src/server/__tests__/bff-allowlist.test.ts` | 20 pass |
| Typecheck (`tsc --noEmit`): packages/db, family-svc, learning-svc, tutor-svc, apps/shop, apps/help-center | clean |
| family-svc `check:openapi-coverage` | 257/318 covered; 61 uncovered (baseline lowered 65 → 61) |

learning-svc full suite: see §4.4.

### 4.3 Repository gates (`pnpm -w run …` at this branch head)

| Gate | Exit | Note |
|---|---|---|
| curriculum:coverage | 0 | |
| k12:validate | 0 | |
| k12:quality | 0 | |
| k12:coverage:check | 0 | ratchet unchanged — this branch adds no curriculum content |
| subject:coverage | 0 | |
| assessment:bank:validate | 0 | |
| persistence:stubs | 0 | |
| check:no-coming-soon | 0 | |
| prod:no-demo | 0 | |
| route:audit | 0 | |
| destinations:audit | 0 | |
| mastery:write-authority:strict | 1 | **pre-existing**: every reported item is a registered `CC-08-HOLD-*` in files this branch does not touch (family-svc brain-approval / recommendation-effects, learning-svc placement-probe, tutor-svc chat, apps/web brain mirror). The non-strict `mastery:write-authority` baseline is unchanged. Owners are named in the hold registry. |

### 4.4 Long-running suites

- learning-svc `bash tests/run-tests.sh tests/*.test.ts src/routes/__tests__/*.test.ts` against the
  local database (with `AIVO_MASTERY_MODEL_ENABLED` unset except where a suite sets it): explainer lane
  11/11; main lane 1158 tests — 1156 pass, 2 fail, both resolved after the run:
  - `tests/kt3-language-services.test.ts` "English is unchanged — a typed string cell is incorrect"
    pinned the pre-B12 behaviour; the case now asserts the B12 contract (typed English numerals and
    fractions read; comma decimals and prose stay incorrect) and passes together with
    `nova-ratio-equivalence` (11/11).
  - `tests/problem-session-ledger-service-auth.test.ts` failed at load with
    `ERR_MODULE_NOT_FOUND … @aivo/audit-svc/dist/index.js` — an unbuilt workspace package in this
    container, not a code failure; after `pnpm --filter @aivo/audit-svc build` it passes (4/4).

## 5. Not done in this PR — explicit gaps with owners

These are reported as open so that no gate is weakened to claim them. Where a contract is needed the
shape is proposed in `contracts.md` terms; nothing below is wired.

| Item | State today | What this PR did | Owner / next step |
|---|---|---|---|
| B07 PreK observation/discovery | **Delivered on this branch** — [contracts-b07-prek-observation.md](./contracts-b07-prek-observation.md): `prek_observation_evidence` (migration 0390, K12-5 four-state ladder, `k12w5-prek-*` skills validated), adult-assisted recording + summary routes, learning-svc first-lesson probe intake (one outbox row per observed skill, levels from server facts only), pure per-subject derivation (`not_measured` / `emerging` / `observed_independent`, thresholds 3 skills × 2 occasions). `completePrekObservationalBaseline` keeps the honest interim placement and now carries the derived status + unobserved protocols. | assessment-svc store/routes/derivation; learning-svc probe hook; tests on real Postgres | PRE_K stays `scaffold` for every tutor (graphs are `draft`, K12-5 blocker B1) — the serving gate is documented in the contract, not flipped; composing the PRE_K pack through the lesson shell with `prekProbeBindingFromPack` is the content/tutor follow-up |
| B08 coverage derivation | ledger says 56/56 covered while the universe report has 23 lesson-bound entries | runtime band matrix generated from registry truth, labelled as ONE layer; Compass EF 6–8 gap and PreK gap called out | integration workstream: recompute universe/pack ledger with layered coverage record |
| B09 PreK seeding (skills, evidence, items, lessons, world-languages catalogue) | none seeded | none — draft presence is not serving eligibility | curriculum seeding workstream (PR #385 lineage) |
| B10 server-side keys / Pixel code receipts / Lingua speaking capture / Speech Discovery probes | **delivered in the B10 follow-up** (see [contracts-b10-evidence.md](./contracts-b10-evidence.md)): tutor-svc `POST /api/tutor/internal/code-runs` issues a versioned assessed-code receipt from the real sandboxed runner (fail-closed `code_runner_unavailable`) and the `PIXEL-CODE@v1` scorer judges the receipt's recorded outputs against the server-side key, persisting the receipt in `domain_item_responses.evidence`; speech-eval `POST /attempts` returns a verifiable receipt + internal verification read, and a speak step's `speech` response is verified (learner/session/step/digest) and scored from the recorded transcript — low confidence / poor audio → inconclusive, typed fallback → `recorded` with no acoustic evidence; assessment-svc educational communication probes (`source: educational_probe`, migration 0391) with a specialist-review queue and separate `educational_probe` vs `clinical_evidence` provenance | Pixel/Lingua/Speech evidence paths, tests, contract doc | content: PIXEL-CODE items with declared `tests` and Lingua `speechTolerance` authoring; mobile/web: send the speech receipt instead of typed text on speak steps |
| B09 PreK seeding (skills, evidence, items, lessons, world-languages catalogue) | K12-5 repair: 16 draft `k12w5-prek-*` graphs (206 skills, observation ladder); B09: a PRE_K-labelled pack for every tutor (13 new + Nova + Echo, 15 total, 42 PreK skills with a bound planner loop) and the typed world-languages inventory on `GET /api/tutors/lingua`; PreK is still `scaffold` for all 14 tutors — see [prek-packs-b09.md](./prek-packs-b09.md) | packs, inventory, binding tests, regenerated ledgers and band matrix; draft presence is still not serving eligibility (graphs draft, 0 PreK items, no observation-capture renderer) | early-childhood specialist review of the graphs; PreK observation-protocol item kind; renderer/scorer observation capture; WL program decision |
| B10 server-side keys / Pixel code receipts / Lingua speaking capture / Speech Discovery probes | keys already stay server-side in the item bank and quiz routes; Pixel/Lingua/Speech evidence paths unchanged | NOVA-RATIO equivalence only | learning-svc + tutor-svc: versioned assessed-code receipt path; acoustic capture contract; specialist-review tasks |
| B11 completion → progress → next lesson exactly-once | existing completion claim/outbox path unchanged; adult-review evidence identity fixed (B04) | B04 | integration: journey proof with DB read-after-write |
| B12 (surface part) one fixed fraction task per grade / ink artifact API / assignment launches | **done in follow-up commits**: versioned server-held catalogue (K-2 / 3-5 fraction line / 6-8 / 9-12) resolved through the governed per-subject resolver, attempt-bound scoring with Idempotency-Key replay and `stale_task_version`, durable ink artifacts (`stale_version`, `complete\|incomplete\|unreadable`), allowlisted assignment launches (`assignment_task_mismatch`); web fallback returns an explicit `unavailable` state and holds no key; migration 0392 | see [contracts-b12-math-surface.md](./contracts-b12-math-surface.md); `services/learning-svc/tests/math-surface-api.test.ts` (11/11), apps/web `surfaces.test.ts` + `new-learner-lifecycle.test.ts` | — |
| B07 PreK observation/discovery | `completePrekObservationalBaseline` still finalizes `not_measured` with zero scored items; PreK is `scaffold` for all 14 tutors (see band matrix) | documented; no scaffold relabeling | assessment-svc + content: play/observation probes with adult-assisted evidence; keep `not_measured` until evidence exists |
| B08 coverage derivation | ledger says 56/56 covered while the universe report has 23 lesson-bound entries | runtime band matrix generated from registry truth, labelled as ONE layer; Compass EF 6–8 gap and PreK gap called out. **Follow-up on this branch:** the universe report is now the one layered record (ten distinct layers, `instruction.binding` = template / pack_bound / both / none, per subject × exact grade, PreK only through PRE_K packs) — see [coverage-layers-b08.md](./coverage-layers-b08.md) | done on this branch (regenerated reports, CI gate moved to `pnpm k12:coverage:check`) |
| B09 PreK seeding (skills, evidence, items, lessons, world-languages catalogue) | none seeded | none — draft presence is not serving eligibility | curriculum seeding workstream (PR #385 lineage) |
| B10 server-side keys / Pixel code receipts / Lingua speaking capture / Speech Discovery probes | keys already stay server-side in the item bank and quiz routes; Pixel/Lingua/Speech evidence paths unchanged | NOVA-RATIO equivalence only | learning-svc + tutor-svc: versioned assessed-code receipt path; acoustic capture contract; specialist-review tasks |
| B11 completion → progress → next lesson exactly-once | existing completion claim/outbox path unchanged; adult-review evidence identity fixed (B04) | B04. **Follow-up on this branch:** real-DB journey suite `services/learning-svc/tests/b11-completion-exactly-once.integration.test.ts` + fixes — see [journey-b11.md](./journey-b11.md) | browser/native lanes and live-model behaviour remain with the integration workstream |
| B12 (surface part) one fixed fraction task per grade / ink artifact API / assignment launches | not changed | scoring equivalence only | learning-svc task/artifact API; web-local fallback through the per-subject resolver |
| B14 mobile baseline access modes / LearnerVoice states | LearnerVoice routes already return `stale_version` (with `currentVersion`, `retryable`), `idempotency_key_conflict`, `authorization_unavailable` (503), audience/preview recovery; mobile transport maps them to conflict/unavailable kinds | verified, not changed | mobile: render the typed states; assessment-svc: typed capability/permission states for baseline access modes |
| B16 Parent Continuity family-to-school link / school-change | **now wired** (follow-up commits on this branch): `GET /api/family/continuity/destinations` (guardian / co-parent / platform only; linkable B2B_SCHOOL / B2B_DISTRICT tenants, display fields only, ≤20 per page), draft refusals for non-linkable destinations and foreign staff, idempotent decision replays, destination-admin inbox invitations pinned by tests; web + native draft screens search/select a destination with typed `idle/loading/empty/error/forbidden/unavailable/success` states — see [contracts-b16-continuity.md](./contracts-b16-continuity.md) | `services/family-svc/test/b16-continuity-destinations.test.ts` (7 cases), mobile + web component tests | external affiliation / reassessment routing stay `unavailable` receipts until `IDENTITY_SVC_URL` / `RECOMMENDATION_SVC_URL` are configured (unchanged, honest) |
| B12 (surface part) one fixed fraction task per grade / ink artifact API / assignment launches | not changed | scoring equivalence only | learning-svc task/artifact API; web-local fallback through the per-subject resolver |
| B14 mobile baseline access modes / LearnerVoice states | **Closed in a follow-up on this branch** — see [contracts-b14-access-states.md](./contracts-b14-access-states.md): assessment-svc `GET /api/assessment/baseline/access-modes` (typed `available | requires_permission | unavailable | pending_review` per mode, construct restrictions, preferences version), `PUT /api/assessment/baseline/access-preferences` (compare-and-set, `409 stale_version{currentVersion}`, `409 mode_not_available{state}`), start refuses a non-available mode and marks `readAloudSuppressed: construct_restricted` on decoding items; migration 0393; family-svc shares carry `reviewState`, overview carries `expressionModes` + `supportCardRevision`; mobile access check + LearnerVoice and web VoiceExperience render every state and advance versions after save | assessment-svc, family-svc, mobile, web (this branch) | — |
| B16 Parent Continuity family-to-school link / school-change | mobile renders an honest `unavailable` state for `family_to_school_link` and `school_change`; continuity transitions/preview/decisions/commit exist for other kinds | preserved the honest refusal | family-svc: destination-school lookup, scoped invitations/approvals, auditable transitions with tenant boundaries |

## 6. Separate gates (not established here)

Live content qualification, scale/calibration, deployed-evidence and live-model behaviour are
separate gates. Nothing in this PR relabels a deterministic test, an API payload screenshot or a pack
count as any of them. The `AIVO_MASTERY_MODEL_ENABLED` flag is set only inside the learning-svc test
process; no live learner's level or mastery was imported, calibrated or changed.

## 7. Commits on this branch

```
428f9496 fix(assessment): bind quiz submissions to identity and make adult review atomic
7a11fa7b fix(tutor-svc): plan from one canonical per-subject teaching context
bb65c903 feat(contracts): quiz builder, rational scoring, verified shop and help-center receipts
7fa487af docs(audit): backend contracts, migration 0388 plan, runtime band matrix; schema + allowlist
```
2e071bf9 docs(audit): backend workstream report; quiz fixture answers per question type
2de0625a test(learning-svc): K-T3 English NOVA-RATIO case follows the B12 equivalence contract
(plus the final report update commit)
