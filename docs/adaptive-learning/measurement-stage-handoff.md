# Measurement stage handoff

## Scope and boundary

- Branch: `devin/1792018603-adaptive-measurement`.
- Exact inherited input: `a456cc7450489d09e566014f50ab4cb400f1d8b5`.
- Main audit reference: `3dbbe26ec437a8adb50ae000f402cb0bbeccec9a`.
- Implements the measurement-stage source controls for Workstream 2 / PR 4. No PR, deployment, production mutation, flag enablement or merge was performed.
- **Source implemented and local synthetic integration tested does not mean serving qualified, production authorized, or learning outcomes measured.** None of those latter three are asserted.

## Canonical path and evidence trace

`assessment-svc` remains the owner of contributions, readiness, attempts/responses, measured baselines, revisions and subject-entry work samples. `brain-svc` still owns approved brain state; `learning-svc` still owns curriculum-bound planning and lesson delivery. Clients do not score, approve or write an alternate mastery/profile authority.

| Step                         | Source path / invariant                                                                                                                                                                                                                                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Parent/caregiver submission  | `routes/parent-assessment.ts` persists submitter identity, relationship, decision authority and submission versions. Caregiver role is not parent decision authority.                                                                                                                                                    |
| Teacher/therapist submission | `routes/teacher-assessment.ts`, `routes/therapist-assessment.ts`; canonical live relationship checks apply. Bare tenant membership is not learner access.                                                                                                                                                                |
| Consent and relationship     | `lib/learner-access.ts`, `lib/profile-read-authorization.ts`, canonical learner policy and current purpose-bound consent. Lookup failure is unavailable, not implicit authorization.                                                                                                                                     |
| Extraction and provenance    | `services/evidence-extractor.ts`, `services/official-evidence-materializer.ts`, `services/evidence-ledger.ts`. Latest completed version per contributor is selected while source history remains. Reports, learner voice, direct task, standardized and official evidence retain their different meanings.               |
| Conflict and missingness     | `services/profile-synthesizer.ts` preserves contradictions, hypotheses, missing evidence and field provenance. It does not average adult reports into scores, diagnoses or academic placements.                                                                                                                          |
| Readiness                    | `services/baseline-readiness.ts`: explicit required, unwaived unsatisfied inputs block; optional entries never become an indefinite wait. Existing readiness/access gates remain in force.                                                                                                                               |
| Baseline                     | `routes/baseline-run.ts`, baseline selection/presentation services and pinned scored bank. Adult evidence can inform access, pacing, motivation and safe probes, not answer keys or scores. No scored blueprint, generator, estimator or accommodation scoring rule was changed here.                                    |
| Late contribution            | The canonical synthesis trigger appends a `pending_review` revision, not approved state. It now stores `synthesisProfile.proposedUpdate`: governing revision ID, deduplicated evidence IDs and explicit affected field paths. These are returned on raw revision summaries; neither receipt nor synthesis self-approves. |
| Approval                     | Existing role/school-scoped revision review remains the only approval path. Synthesis preserves baseline measurement timestamps and lineage; adult receipt/approval never pretends to remeasure the learner.                                                                                                             |

Files in that table are relative to `services/assessment-svc/src/`. Readiness, authorization, extraction, synthesis, official-evidence and PostgreSQL baseline regressions were executed rather than treating this trace as proof by itself.

## R06 reproduction and changed behavior

1. Generate the inventory and review manifest below from the pinned v2 bank. Discovery is short, with academic math/reading measurement and separately governed Speech/SEL sections; it is not fourteen academic placement tests. Inventory depth is not the same as Discovery serving coverage.
2. Observe missing bank cells and unknown/unsupported calibration and exposure. Authored difficulty is provisional item ordering, not field calibration. A bank import marked `review_state=approved` does **not** establish field calibration, construct validity or production qualification.
3. Enter a published, verified-curriculum lesson with an approved profile and current runtime-personalization consent. Web `LessonShellClient` and native `TutorStage` mount the same assessment client on welcome. An optional collapsed work sample is available for all 16 canonical subject IDs behind the 14 tutors; there is no extra tutor roster or fourteen-long-test onboarding.
4. `POST /api/assessment/subject-entry` validates session, tenant, current learner access, governing revision, consent, published/effective curriculum version, verified source, objective/unit and subject. Concurrent starts reuse one attempt for that session/revision/consent.
5. `POST /api/assessment/subject-entry/:attemptId/respond` stores work, assistance, source actor, rubric, construct and objective provenance. Correctness/confidence stay SQL NULL; independence is explicitly unverified. Completion is **pending human review**, not skill establishment. Client correctness fields are rejected before Fastify can strip them; generic legacy assessment writes cannot bypass these rules.
6. Learner-authored work or explicitly partner-transcribed learner work is direct task evidence; adult observation is adult report. Partner transcription is not a verified independent performance. Text-mode music, communication, PE and executive-function samples explicitly do not claim pitch, hearing, motor, articulation, diagnosis or general ability measurement.
7. Raw review: `GET /api/assessments/learner/:learnerId/profile/entry-work-samples` uses canonical raw-profile authorization, tenant scoping, bounded result count and no-store responses. Guardian/school-scoped reviewer/service/audited support policies are inherited; learner sessions and care-team roles cannot use this raw surface. No new reviewer UI, automatic adjudication or profile approval was introduced.
8. `learning-svc` can add the latest matching, recent direct-task attempt ID as instruction lineage. It never changes sufficiency, academic placement, theta, mastery, estimate or uncertainty from the sample, and never copies math/reading into another domain. Adult reports are not direct-task lineage. Current revision/consent, subject, version and a 30-day/nonfuture completion window are required. Bounded instruction remains possible with provisional/missing evidence.
9. Fail assessment service calls without manufacturing success: clients display retry state and keep normal lesson navigation usable. They do not locally persist an authoritative sample.
10. Withdraw or expire a pinned scale artifact after a point claim has been stored. The loader now re-reads mutable governance each claim, without restart. Family, care-team and raw revision/adaptive-profile reads revalidate stored subject measurements. Missing, invalid, withdrawn, expired or not-yet-active artifacts remove point precision. Legacy exact strings cannot bypass lineage. Historical storage stays immutable; projection degradation is not a historical rewrite.

R06's **source gap for optional entry and live precision governance is addressed**. Its **bank depth, field calibration, fairness and measurement-qualification findings remain open operational/content dependencies**. These work samples are not validated scored instruments and do not close those evidence gaps.

## Reproducible bank audit

Run under Node 24 from the repository root:

```sh
pnpm --filter @aivo/assessment-svc exec tsx scripts/item-review-manifest.ts "$PWD/packages/item-bank/data/assessment-bank-v2.json" > docs/adaptive-learning/item-review-calibration-manifest.json
pnpm --filter @aivo/assessment-svc exec tsx scripts/bank-inventory.ts --file "$PWD/packages/item-bank/data/assessment-bank-v2.json" --json > docs/adaptive-learning/discovery-bank-inventory.json
```

The manifest records the import-compatible `bankContentHash` separately from `parsedDocumentHash`; the latter is not misrepresented as a raw file hash. Canonical aliases (including `social_studies` and `sel`) are normalized for coverage while original bank labels remain on item rows.

- Bank: `baseline-core@v2.0.0`, 321 authored items.
- Recomputed import content hash: `sha256:3e29d98d49f1f03414f16fdaac48ee54c3e510c64b787052c167b6b2b23d94aa`.
- Item counts: math 82; reading 81; science 50; writing 45; social-studies 41; social 22. Ten other canonical domains have no items in this bank.
- Across 16 subjects × 13 K–12 grades: 208 cells, 142 empty; 182 have fewer than six items. Even a six-item/two-skill quantity floor does not validate independent evidence or a claim.
- 309 rows report `authored_provisional` with sample size 0. Twelve rows report `field_calibrated_2pl` and sizes 590–1105. **Those labels/sample sizes have not been independently verified.** Every manifest item therefore has `fieldCalibrationVerified: false`.
- Each cell reports distinct skills and difficulty range/buckets. Each item reports authored IRT values, reported calibration method/sample size/run, review metadata and unquantified uncertainty.
- Exposure counts are unavailable, not zero. There is no exposure-aware serving guarantee in this offline manifest.
- Human measurement review, independently evidenced calibration and fairness/DIF signoff are `required_not_evidenced`. Language, disability/access mode, grade/age, jurisdiction and lawful adequately sampled demographic groups require review. Generated wording/answers and accommodation equivalence need qualified construct review; no qualification is inferred from successful generation or existing authored reviews.

## Commands and local evidence

All Node commands used Node 24.19.0. Logs are local execution evidence, not production attestations. PostgreSQL fixtures are synthetic learners, curriculum approvals, consent, profile approvals and **test-only** scale artifacts, not human review, real calibration or outcomes.

| Command                                                                                                                                    | Result                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter @aivo/db db:migrate` with local `DATABASE_URL`                                                                              | Passed against real PostgreSQL.                                                                                                 |
| `pnpm assessment:bank:import:v2` with local `DATABASE_URL`                                                                                 | Imported/froze the 321-item bank with the hash above.                                                                           |
| `pnpm --filter @aivo/assessment-svc build`                                                                                                 | Passed.                                                                                                                         |
| `pnpm --filter @aivo/learning-svc typecheck`                                                                                               | Passed.                                                                                                                         |
| `pnpm --filter @aivo/web typecheck`                                                                                                        | Passed (`tsc --noEmit`).                                                                                                        |
| `pnpm --filter @aivo/web lint`                                                                                                             | Passed, including API no-fabricated-success ratchet; existing warnings remain.                                                  |
| `cd apps/mobile && npm run typecheck`                                                                                                      | Passed.                                                                                                                         |
| `cd apps/mobile && npm test`                                                                                                               | Passed: 1,272 tests, no skips. This configured script is the full mobile node-test suite, not Jest component tests.             |
| `cd apps/mobile && npm run test:components -- --runInBand subject-entry-diagnostic`                                                        | Passed: 2 native component tests.                                                                                               |
| `cd apps/web && pnpm exec vitest run src/components/learner/lesson-shell/SubjectEntryDiagnostic.test.tsx src/server/__tests__/bff.test.ts` | Passed: 11 shipping-hook/component/BFF tests, including late-save isolation between lesson sessions.                            |
| Learning instruction unit + real PostgreSQL command below                                                                                  | Passed: 11 tests, no skips; includes direct-work-sample lineage without changing academic state, and exclusion of adult report. |
| Focused assessment unit + real PostgreSQL command below                                                                                    | Passed: 109 tests, no skips.                                                                                                    |

```sh
# A dedicated local DB is required; never point fixture suites at production.
export AIVO_REQUIRE_DB_CERTIFICATION=1
# Supply DATABASE_URL securely for the dedicated local database.
pnpm --filter @aivo/assessment-svc exec tsx --test --test-concurrency=1 \
  test/subject-entry-persistence.test.ts test/baseline-measurement-persistence.test.ts \
  test/family-learning-profile-v2.test.ts test/baseline-readiness-resolver.test.ts \
  test/baseline-readiness-gates.test.ts test/care-team-profile-authorization.test.ts \
  test/evidence-extractor.test.ts test/profile-synthesizer.test.ts \
  test/official-evidence-materializer.test.ts test/subject-measurement.test.ts \
  test/measurement-stage.test.ts
pnpm --filter @aivo/learning-svc exec tsx --test \
  tests/lesson-instruction-postgres.test.ts tests/lesson-instruction.test.ts
```

These cover all canonical subjects, durable attempts/responses, concurrent-start retry identity, assistance/source distinction, consent and relationship denials, legacy write refusal, published curriculum/current profile rechecks, no academic placement backfill, pending proposal affected fields, live artifact expiry/withdrawal and immutable historical storage. Shell component tests do not certify physical assistive technology, device E2E, multilingual validity or a production deployment. No UI-driven testing was requested/run.

Local PostgreSQL used TCP `127.0.0.1:5432` and database `aivo_measurement_test`. Existing migration scripts required the local role to have `CREATEROLE`; this was granted only in this disposable test environment. A socket-query URL was rejected by the driver and replaced with TCP. No production roles/settings were changed. Stale workspace exports required rebuilding existing db/pedagogy/lesson-shell packages; no dependency or lockfile changes were needed.

## Migration, rollback and next-stage dependencies

- **No new migration.** Existing `assessment_attempts` / `assessment_responses` JSON metadata and existing curriculum provenance columns hold the new sample type; proposed updates are metadata on append-only pending revisions. Existing migrations were applied only to the local test DB.
- Rollback: revert this stage source commit and redeploy through the normal authorized path if required. Do not delete attempts/responses or historical revisions. Existing rows remain readable storage; no schema downgrade is required. Retain fail-closed precision safeguards when evaluating a selective rollback.
- No serving or measurement flags were enabled. The entry route requires approved current context and never bypasses a missing profile, consent, curriculum or normal teach gate.
- Measurement leads must approve domain/grade blueprints, depth, independent-information requirements, access-mode equivalence and exact-grade claim policy. Calibrators must supply verifiable methods, samples and immutable governed artifacts. Fairness/DIF reviewers must provide real evidence before production qualification.
- Operators must provide actual exposure/administered-item histories, deployment/observability evidence and production approval. Do not use generated candidate JSON, synthetic approvals, authored labels or this handoff as those receipts.
- Work-sample content is a short English text/partner-transcription initial path. It does not establish multilingual or sensory/motor test validity. Qualified domain/language instruments and any reviewer product surface must be separately governed; pending samples are available via the authorized canonical raw review API, not automatically applied to a profile.
- The next stage can consume the shared `subject-entry/1` contract and pending proposal metadata. It must preserve evidence kinds, support attribution, uncertainty and the separation between reviewed observations, measured academic claims and approved brain changes.

## Claim ledger

| Claim                                       | Status                                                                                    |
| ------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Stage source implemented                    | Yes, within the bounded unscored work-sample and live precision scope above.              |
| Local integration tested                    | Yes, real PostgreSQL with explicitly synthetic fixtures; component/unit checks as listed. |
| Calibrated domain/grade serving qualified   | **Not evidenced.**                                                                        |
| Production authorized/deployed              | **No.**                                                                                   |
| Human measurement/fairness signoff obtained | **No.**                                                                                   |
| Learner learning outcomes measured          | **No.**                                                                                   |
