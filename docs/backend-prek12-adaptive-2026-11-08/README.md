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

### 4.5 Phase 2 — integrated tree (head after merging all seven streams)

Environment as in 4.4, database recreated from the full journal (0000–0393, 393 entries), reviewed
v2 bank imported for the assessment prerequisites, `app_runtime` role provisioned. Every curriculum
ledger was regenerated by its script on the integrated tree before these runs.

| Gate (`pnpm -w run …`) | Exit |
|---|---|
| curriculum:coverage, k12:validate, k12:quality, k12:coverage:check (126/4452, ratchet holds), k12:depth:check, k12:prek-sheet:check, k12:test | 0 |
| subject:coverage, assessment:bank:validate, persistence:stubs, check:no-coming-soon, prod:no-demo, route:audit, destinations:audit | 0 |
| check:mobile-web-parity, mobile:parity:strict | 0 |
| mastery:write-authority (ratchet, 29 baseline holds unchanged) | 0 |
| mastery:write-authority:strict | 1 — the same 29 pre-existing `CC-08-HOLD-*` writers; none added by this branch |
| `@aivo/db` db:check:down (410/410), check:schema-drift | 0 |
| family-svc check:openapi-coverage (new routes carry schemas; baseline 61) | 0 |
| tutor-svc runtime-band-matrix `--check` | 0 |

Stream suites on the integrated tree (see each contract document for the exact files):

| Suite set | Result |
|---|---|
| learning-svc completion path: b11 exactly-once, prek probe, reconciler, p04 durable completion, review integrity, pixel receipts, lingua speech, math surface, emitter, ix04, placement probe, complete-atomicity | 86 pass / 0 fail |
| assessment-svc: prek observation evidence, speech probes, access modes (pure + DB), curriculum link/alignment, item presentation | 85 pass / 0 fail |
| family-svc: b16 destinations, continuity (F2), learner-voice states, quiz integrity, question builder | 51 pass / 0 fail |
| tutor-svc: internal code runs, agent domain code, k12-4 ledger, k12-5 PreK binding (14 tutors), pack band groups, level binding, legacy route, canonical context, agent session route, prek probe producer, coverage matrix | 368 pass / 0 fail |
| speech-eval-svc full | 54 pass / 0 fail |
| packages/content-pack full (984), packages/skill-graphs (19) | pass |

### 4.6 Phase 2 — full service suites on the integrated tree

| Service (`tsx --test` over every suite; real Postgres, `app_runtime` role, v2 bank imported) | Result |
|---|---|
| family-svc `test/*.test.ts` | 874 tests: 869 pass, 0 fail, 5 declared skips |
| learning-svc `bash tests/run-tests.sh tests/*.test.ts src/routes/__tests__/*.test.ts` | explainer lane 11/11; main lane 1198 pass, 0 fail |
| tutor-svc `tests/*.test.ts` (incl. the pre-existing e3 homework suite, which passes once `@aivo/audit-svc` is built) | 1700 pass, 0 fail |
| assessment-svc `test/*.test.ts` | 825 pass, 0 fail |
| speech-eval-svc `tests/*.test.ts` | 54 pass, 0 fail |

Two test-only fixes were needed for the integrated tree and are recorded as such: the reconciler suite
now pins the mastery-model flag off and plants its session outside sibling suites' default scan
window (cross-process interference on a shared database, not a product defect), and the K-T3 English
NOVA-RATIO case follows the B12 equivalence contract.


## 5. Phase 2 — the items first reported as "not done", now delivered, and what remains

Phase 1 (sections 1–4) repaired B01–B06, B12 scoring, B13 and B15. Phase 2 merged the K12-5 PreK
repair branch (`claude/new-session-ftvl6b`: the `k12w5-prek-*` graphs, the first PRE_K Nova pack,
the Compass executive-function 6–8 pack, the objective-depth ledger) and implemented every remaining
item in seven parallel streams, each with its own contract document. The same branch's two later
commits — the **owner-approved PreK program** (`7a0775b7`: approval recorded 2026-11-08, all 16 PreK
graphs `reviewed` 1.0.0, a hand-authored PRE_K pack per tutor plus 16 protocol-derived packs, the
618-protocol PreK observation bank, PRE_K `authored` for all 14 tutors; `dca343ea`: the owner's
read-through of the generated packs) — were merged afterwards as `0812fdb9`, taking upstream's content,
graphs, bank and content tests as authoritative and reconciling the Phase 2 code onto them (details in
[prek-packs-b09.md §4](./prek-packs-b09.md)). Nothing below relabels a draft as served content; the
gates that stay open are stated per row.

| Item | Delivered on this branch | Contract / evidence | Still open (owner) |
|---|---|---|---|
| B07 PreK observation / first-lesson probes | assessment-svc owns `prek_observation_evidence` (migration 0390; K12-5 four-state ladder, skills validated against the `k12w5-prek-*` graphs, privacy fence). Routes: adult recording `POST /api/assessment/prek/observations` (parent of own learner / linked teacher or therapist / platform; LEARNER refused), learner summary `GET`, internal intake for probes. Pure derivation `not_measured` → `emerging` → `observed_independent` (named thresholds: 3 distinct skills, 2 occasions; never theta/percentile/clinical). `completePrekObservationalBaseline` keeps the honest interim placement and now returns per-subject PreK status, evidence counts and `nextSteps` (unobserved protocols). Probe producers: learning-svc shell completion (`lessonShell.prekObservationProbes`) and tutor-svc agent outcomes for plans composed from a PRE_K pack — one outbox row per skill, ladder level from server facts only (partner_assisted / prompted / independent / not_observed; incorrect yields no record), delivered through each service's drain to the intake with service auth, failing closed in production without `ASSESSMENT_SVC_URL`. | [contracts-b07-prek-observation.md](./contracts-b07-prek-observation.md); `services/assessment-svc/test/prek-observation-evidence.test.ts`, `services/learning-svc/tests/prek-observation-probe.test.ts`, `services/tutor-svc/tests/prek-probe-observations.test.ts` | ~~Graph specialist review~~ closed by the owner-approved merge (16 graphs `reviewed`, PRE_K `authored`, production plans PreK and the tutor-svc probe producer now runs on real sessions); ~~PreK bank items~~ closed (618-protocol observation bank, adult-run); a renderer step that captures an adult's ladder judgement in-lesson is still open (curriculum owner + assessment contract owners) |
| B08 layered coverage record | `scripts/curriculum/k12-coverage-report.mjs` rewritten (schema v2): ten distinct layers per universe entry — catalogue, skill, prerequisites, instruction (`template` / `pack_bound` / `template_and_pack` / `none`, reusing the K12-5 objective-depth join), items, renderer, scoring, reviewed, runtime, quality — reported per subject × exact grade, never per tutor; PreK credited only through PRE_K-labelled packs (K-2 fallback named, never counted). Report sharded per subject; drift test added; `k12-5-objective-depth.mjs --check` made worktree-aware. | [coverage-layers-b08.md](./coverage-layers-b08.md) (reconciles 56/56 slices vs 23 vs 112 vs 126); regenerated `docs/curriculum/k12-coverage-report*`, `docs/curriculum/k12-5/objective-depth-ledger*` | Reviewed layer: templates carry no reviewer attestation (counted neither for nor against); Compass life 6–8 and 38 EF skills remain `mapping_only` (Compass curriculum). After the owner-approved merge the layered report reads **332 of 4,452** complete (PreK 206/206, PRE_K items from the reviewed PreK bank); upstream's single-layer count was 333 — the difference is `u.reading.ccss.rf-2-4b`, whose only template has no graded step, so its scoring layer fails by design |
| B09 PreK content for every tutor + world-languages inventory | First delivered as 13 draft PRE_K packs (one per remaining tutor) with PRE_K left `scaffold`; then superseded by the owner-approved program merged in `0812fdb9`: a hand-authored PRE_K pack for **every** tutor on the now-**reviewed** `k12w5-prek-*` graphs (25 activities, five functioning levels with authored LV/NV/PS variants, ladder rubric on every check, no speed scoring), 16 protocol-derived PRE_K packs (1,264 activities, owner read-through recorded), `coverageMatrix.PRE_K` `authored` for all 14 tutors (proven by `curriculum:coverage`). Kept from B09: typed `SUPPORTED_WORLD_LANGUAGES` inventory (Spanish authored at novice-low 6–8 only; PreK = language-agnostic exposure on the reviewed graph; nine candidates `not_authored`) on `GET /api/tutors/lingua`; band-generic runtime honesty fixes (plan routes skip scaffold-band packs without the scaffold opt-in); the runtime band matrix generator (PRE_K now `A/E` for all 14). Ledgers: K12-4 56 covered / 0 `covered_except_prek`; PreK entries exact-bound 206/206; depth ledger 318 complete / 0 loop_bound. | [prek-packs-b09.md](./prek-packs-b09.md); content-pack suite 1,027 tests; tutor-svc `k12-5-prek-binding` covers all 14 tutors; every `k12:*` and curriculum check exits 0 on the merged head | World-languages program decision on offered languages; in-lesson adult observation capture step; EF 6–8 and the K-12 `mapping_only` backlog; real learner journeys (upstream blockers B4, B5, B8, B10, B12) |
| B10 Pixel code receipts / Lingua speaking / Speech Discovery probes | Versioned `code-run-receipt@v1` (shared in `@aivo/security`): tutor-svc `POST /api/tutor/internal/code-runs` runs declared test cases through the real sandboxed runner (fail-closed without `CODE_RUNNER_MODE=subprocess`); learning-svc `PIXEL-CODE@v1` scorer judges the receipt against server-only tests (all pass → correct; miss → incorrect; timeout/runner unavailable → inconclusive; unbound/unverifiable → malformed), receipt persisted as evidence, replay never re-runs. Lingua: speak steps accept a verified speech-eval attempt receipt (learner/session/step/digest checked), scored from the recorded transcript with declared tolerance; low confidence → inconclusive; a typed answer on a speak step is `typed_fallback` and can never become acoustic evidence. Speech Discovery: six educational communication probes (migration 0391) with a specialist review queue; educational and clinical provenance reported separately and a clinical relabel is refused. | [contracts-b10-evidence.md](./contracts-b10-evidence.md); tutor-svc `internal-code-runs`, learning-svc `pixel-code-receipt-scoring`, `b10-lingua-speech-capture`, speech-eval-svc `b10-attempt-receipt`, assessment-svc `speech-educational-probes` | Web/mobile clients sending speech receipts on speak steps; content authoring of PIXEL-CODE `tests` and `speechTolerance`; `SPEECH_LANGUAGE` role in the security enum (frontend + content owners) |
| B11 completion → evidence → progress → next lesson, exactly once | Real-DB journey suite `services/learning-svc/tests/b11-completion-exactly-once.integration.test.ts` (8 cases) and the defects it exposed, fixed: zero-evidence completions (reflection-only / unscored / all-guided) no longer fold mastery, write the web store or emit movement/proxy observations; `expectedOutboxKeys` honours the same evidence and `practice_only` gates as the route and keys by graph skill; owner 5xx on `learning.mastery_observations` / `learning.lesson_completed` now retries durably instead of dead-lettering; the completion receipt carries a `delivery` freshness block. | [journey-b11.md](./journey-b11.md); suite 3/8 pass on pre-fix source → 8/8 with fixes | Access-barrier completion arm needs governing-profile fixtures; reconciler is not quarantine-aware; browser/native lanes and live owner services (integration workstream) |
| B12 math surface API | Versioned server-held task catalogue (K-2 / 3-5 fraction line / 6-8 / 9-12) resolved through the learner's per-subject instructional level (`@aivo/pedagogy` resolver on the governing revision, brain row and enrolled grade; labelled sources); attempts scored server-side with equivalent rational forms and item precision; durable ink/drawing artifacts with optimistic concurrency and `complete | incomplete | unreadable` reload states; allowlisted assignment launches (409 on task-version drift); migration 0392. Web fallback now calls the canonical API and returns an explicit `unavailable` state — the local Grade-3 key is gone. | [contracts-b12-math-surface.md](./contracts-b12-math-surface.md); `services/learning-svc/tests/math-surface-api.test.ts` (11), web surfaces tests | Teacher authoring UI for the assignment ↔ task binding; mobile jest for the surface screen (environment) |
| B14 typed access-mode and LearnerVoice states | assessment-svc `GET /api/assessment/baseline/access-modes` (per mode: available / requires_permission / unavailable / pending_review with reason, source, retryable, recovery; construct restrictions from the bank; speech capability from speech-eval-svc, degrading to unavailable + retryable) and `PUT /api/assessment/baseline/access-preferences` with mandatory `If-Match`/`expectedVersion` → `409 stale_version { currentVersion }`, `409 mode_not_available`; migration 0393 (version column). Baseline start refuses a non-available response mode and marks construct-restricted read-aloud as suppressed instead of applying it silently. LearnerVoice: `reviewState`, `expressionModes`, share stale-version detail; web and mobile render every state (microphone denial is explicit, never a silent fall back to typing). | [contracts-b14-access-states.md](./contracts-b14-access-states.md); assessment-svc `baseline-access-modes(-db)` (25), family-svc `learner-voice-states`, mobile jest (52), web (39) | Copy added in English only for the new keys (locale fallback); tenant flag for baseline speech (plugs into the derivation) |
| B16 Parent Continuity school link / school change | `GET /api/family/continuity/destinations` (guardian / co-parent / platform only; linkable active school and district tenants; display fields only; cursor paging); drafts validate the destination and refuse staff outside the destination tenant (403 `CROSS_TENANT_DENIED`, audited); the previewed transition IS the invitation in the destination admins' inbox; decisions replay idempotently (`200 replayed: true`) and conflicting decisions 409. Web and mobile draft screens search and select a destination with typed states; the hard "school lookup unavailable" block is gone; copy in all 10 locales. | [contracts-b16-continuity.md](./contracts-b16-continuity.md); `services/family-svc/test/b16-continuity-destinations.test.ts` (7, 0/7 on baseline), continuity suites (15), web (50), mobile (13) | External affiliation / reassessment effects stay honest `unavailable` receipts until `IDENTITY_SVC_URL` / `RECOMMENDATION_SVC_URL` are configured; native review of machine-translated copy |

## 6. Separate gates (not established here)

Live content qualification, scale/calibration, deployed-evidence and live-model behaviour are
separate gates. Nothing in this PR relabels a deterministic test, an API payload screenshot or a pack
count as any of them. The `AIVO_MASTERY_MODEL_ENABLED` flag is set only inside the learning-svc test
process; no live learner's level or mastery was imported, calibrated or changed.

## 6. K12-6 — kindergarten skill lessons (follow-up to the PreK program)

Measured first: K read **17 of 356** universe entries complete because 328 K skills on the reviewed K-8 graphs
had no pack composing a planner loop. The PreK pattern was applied: authored lesson sources per skill
(`scripts/curriculum/k-lessons/`), a generator with an authoring-time validator mirroring the content-pack
floor, 16 generated `<subject>-k-lessons-fall-2026` packs (328 skills, 2,624 activities, five functioning
levels, keyed and rubric-scored, nothing timed), registered behind each tutor's hand-authored K pack. The real
planner binds every skill; K now reads **346 of 356** complete (the 10 left map only to grade-1/2 depth skills)
and layered universe coverage **663 of 4,452**. **Human read-through of the generated content is pending** and
stated in every pack. Details, evidence and open gates: [k-lessons-k12-6.md](./k-lessons-k12-6.md).

## 6b. K1–K6 — kindergarten backend contracts and screen wiring

The merged frontend branch shipped the K screens unmounted and asked for six backend contracts.
All six are built and the screens are mounted, in three streams on the binding design in
[contracts-k1-k6.md](./contracts-k1-k6.md) (as-built sections per stream):

| Contract | Owner | Delivered |
|---|---|---|
| K1 placement provenance | assessment-svc | `measured_band_extended` → grade band with a `prek_transition` record on the first K baseline; `GET /api/baseline/:learnerId/placements` adds `measuredBand`, `deliveryLevelsStatus`, `transitionedFromPreK`, `placementSource` |
| K2 K lesson steps | tutor-svc | `k_lesson` session type (no agentic gate): open, server-projected steps (resolved variant per functioning level, checksum-verified inline SVG, never a key), server-scored answers with reteach routing and 409 `SURFACE_TASK_CHANGED`, skip, completion through the shared outcome recording, delivery receipt; migration 0395 |
| K3 rubric review | learning-svc | tutor → learning internal intake creates the `domain_items`/response/review rows for every K summative; queue rows carry `kind`, `rubric`, `answer`, `touches`; decide accepts `{ criteria, decision: confirm \| needs_another_look }` with `rubric_incomplete`, one mastery observation on confirm, 409 `review_already_decided` with `decidedBy` |
| K4 progress projection | learning-svc | `GET /api/learning/learners/:learnerId/k-progress` from tutor-svc's internal K evidence feed + confirmed reviews; `not_started \| emerging \| developing \| secure`, never θ |
| K5 try-at-home | tutor-svc | transfer tasks per reached skill; idempotent adult acknowledgement; never moves mastery |
| K6 facilitator observations | assessment-svc | migration 0394 widens the observation table to K skills (`grade_band`); `POST/GET /api/assessment/k/observations` on the PreK ladder and rules, statuses per band, alignment never written for K |

Mounts: learner stage switch (`KStageClient` / `KStageNative` when the planning band is K, else the
lesson shell unchanged), teacher review queue (`KRubricReview`, mobile `TeacherHome`), parent learner
pages (`KParentProgress` with PreK history only for transitioned learners, try-at-home). BFF allowlist
entries, `journeys:inventory:write`, `route:audit`, `destinations:audit`, `check:mobile-web-parity`,
`mobile:parity:strict`, `route-intent:contract`, `i18n:audit` and `i18n:call-sites` all pass on the merged
head. Caveats: mobile `tsc` and Jest cannot run in this container (Expo / React Native packages are not
installed); the K content itself still carries the pending human read-through from K12-6.

## 7. Branch layout

`claude/new-session-twf6vb` (designated) is fast-forwarded to the integrated head; `twf6vb-integration`
is the same history (kept while the seven Phase 2 streams were merged from their worktree branches).
Phase 1 commits: `428f9496` (B01–B04), `7a11fa7b` (B05/B06), `bb65c903` (B12 scoring, B13, B15),
`7fa487af` / `2e071bf9` / `2de0625a` / `f0459f45` (schemas, allowlist, docs, tests). Phase 2: the merge of
`claude/new-session-ftvl6b` (K12-5 PreK repair) and one merge commit per stream (B16 `f4dd752c`, B07
`70960432`, B12 `3198b4e8`, B14 `0d782c57`, B10 `83f40323`, B08/B11 `546d2c80`, B09 `40a94561`), plus the
tutor-svc PreK probe producer (`c94dd6cb`), two test isolation fixes and the regenerated ledgers. Then
the merge of the owner-approved PreK program from `claude/new-session-ftvl6b` (`0812fdb9`, upstream
`7a0775b7` + `dca343ea`) followed by one reconciliation commit (inventory/test updates, regenerated
ledgers and band matrix, these docs); then K12-6 (`e02d748c` pilot + the full kindergarten skill-lesson
commit).
Then the merge of `devin/1794111535-classroom-screen-wiring` (20 frontend commits: F01–F10 fixes, the
unmounted kindergarten screens with their K1–K6 backend-contract note, shop/help-center hardening).
Resolution rules: B12's canonical math-surface API wins over the branch's web-local task bank (its
parity test was dropped and the e2e spec aligned); the branch's shop order-status page and help-center
confirmation helper supersede the Phase 1 versions; the mobile baseline and learner-voice screens carry
both sides (B14 typed access states and outcomes + the branch's read-aloud, decoding guard, load
states and revoke failure); the 25 English-only B14 access-state keys were translated into the nine
other web locales so `i18n:audit` holds.
No pull request was opened and nothing was deployed or pushed to main.
