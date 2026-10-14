# Instruction contract handoff

Base: `3dbbe26ec437a8adb50ae000f402cb0bbeccec9a`. Stage branch: `devin/1792013388-adaptive-contract`. No PR is created by this stage.

## Interfaces to keep

- Extend `@aivo/aivo-intelligence-contracts` rather than adding another tutor registry/profile store. `LessonInstructionContract` version `lesson-instruction/1` binds learner/tenant, approved revision, effective consent, source/version/tree digest/unit/objective/standard/grade, separate target/bridges, existing academic state, access policy, languages, checks, measurement, retention, qualification and provenance.
- `lessonInstructionDigest` covers the complete decision including private authorization identity. `contentInstructionKey` excludes learner/consent/profile identity, preserving every instructional/source constraint. It is not the old cache cell key.
- `LessonInstructionScope` is loaded from the existing approved adaptive profile, consent ledger and curriculum tables. A changed target grade requires a reviewed `synthesisProfile.authorizedCurriculumModification`, exact curriculum/grade pins and matching reviewer/actor. No new approval is granted by loading it. Upstream approval UI/writers must supply this explicit field; ordinary target-grade or reading fields never authorize it.
- Planner constructs the contract before route content selection/generation. No canonical target/scope means `{code: instruction_contract_unresolved, reasons, remediation}`. Target-only sequencing cannot walk to a lower-grade target. Canonical objective identity can exist without a graph skill mapping; it does not invent graph prerequisites.
- Authored/generated templates must already carry the exact `instructionKey`, target skill and scored-step objective metadata. `conformLessonToInstruction` cannot stamp a legacy lesson with a claim it never earned. Bridge prompts are explicitly prefixed, have `masteryDelta: 0`, are not independent checks and are excluded from independent target estimates. Checks and target credit never arise from supported bridge success.
- Full contract lives inside `lesson_sessions.session_data.lessonShell`; digest also pins adaptive plan target standard and mastery evidence plan. Receipt returned to learner contains only version/digest/target/objective roles. Resume preserves it rather than recomputing a new decision over old content. Current consent/profile is checked on canonical locked writes and session reads.
- A `qualified` contract requires a qualification evidence ID; this stage's loader always emits `unqualified`. Required-source identity is not proof of retrieved chunks. Freshness is unknown unless a future governed policy establishes it; retention remains explicitly not scheduled, not fabricated.

## Evidence

- `review-baseline-probes.json`: exact pre-fix R02–R07 source probes, no database effects, no production readback.
- `services/learning-svc/tests/lesson-instruction.test.ts`: deterministic digest; tenant/learner/profile/consent identity; reading versus target grade; missing target; modified curriculum; bridges/no target credit; content key/access/language binding; legacy generated-template rejection.
- `services/learning-svc/tests/lesson-instruction-postgres.test.ts`: **real local PostgreSQL, synthetic fixture**. Creates tenant/learner/approved profile/effective consent/approved brain/baseline flag/premium assignment/verified source/published grade-6 objective/valid standard. Real Fastify prepare produces ready with reading demand 2 while target stays 6; contract persists in session + adaptive plan; answer advances; exact resume/read receipt is preserved; revocation blocks read/answer/resume. Temporary exact-key authored fixture is removed afterward. HTTP brain response is synthetic; no LLM or production qualification is tested.
- Completion atomicity tests retain crash/duplicate/concurrent assertions with explicitly bound fixtures; next-action persistence fixture supplies actual canonical scope instead of persisting an unbound plan.
- Web middleware cutover tests prove live local prepare/session/intake/read/mutation URLs and locale-prefixed forms rewrite to canonical BFF with query/security headers preserved; static catalog and historical adult roll-ups stay distinct. These are actual Next middleware calls, not deployed/network or UI evidence. Existing local engine unit tests retain historical fixtures and are not production qualification.

Commands (Node 24 via nvm):

```sh
pnpm --filter @aivo/aivo-intelligence-contracts build
pnpm --filter @aivo/lesson-shell build
pnpm --filter @aivo/learning-svc typecheck
pnpm --filter @aivo/pedagogy typecheck
pnpm --filter @aivo/lesson-shell typecheck
pnpm --filter @aivo/learning-svc test
pnpm --filter @aivo/pedagogy test
pnpm --filter @aivo/lesson-shell test
# Run migrations first against a disposable local database; never production.
DATABASE_URL=postgres://postgres@127.0.0.1:5432/aivo_contract_test \
  INTERNAL_SERVICE_TOKEN=test-internal-token \
  pnpm --filter @aivo/learning-svc exec tsx --test tests/lesson-instruction-postgres.test.ts
pnpm --filter @aivo/web exec next lint --file src/app/api/lesson-shell/prepare/route.ts
```

The PostgreSQL fixture skips explicitly when the DB prerequisite is absent; the command supplies the required test-only service token. The default full service suite also contains pre-existing environment-dependent skips; do not turn those into a production pass claim. There is no UI-driven test or full fourteen-tutor positive journey in this stage.

## Remaining source work and qualification boundary

1. **Serving/cache PR 2:** fix generated cache identity in schema, unique index, query and write; include version/digest/objective, full access constraints, instruction/target languages, checks/scaffold/source identity. Persist/validate `instructionKey` in every cache/generator/variant path; current conformity prevents incorrect reuse but does not fix cache fragmentation/collisions. Fetch pinned source chunks and require actual grounding receipts; the old empty-pin `not-run` result is not learning success.
2. **Content publication:** publish objective/access-bound authored/generated assets through real checks. Current catalog assets have no instruction key and correctly cannot masquerade as conformant. Do not bulk stamp static lessons. Positive synthetic content is not qualification of the production catalog.
3. **Remaining legacy lane:** `/api/learning/sessions` generation/completion is separate from canonical lesson shell and must not be claimed equivalent. Live web-local shell HTTP routes are now cut over by middleware (including locale-prefixed URLs), so old local session IDs cannot mutate through the old runtime. Historical helper/table cleanup and offline saved-copy retirement UX can follow without reinstating local authority. Canonical offline writes revalidate the stored contract; disconnected local display is not new consent or independently credited learning.
4. **Measurement:** baseline coverage/calibration, domain rubrics (especially gentle/reflective tutors), uncertainty, freshness/sufficiency thresholds, retention scheduling and independent mastery writer/progression policy remain downstream. Repair the historical `any >=70` shortcut and insufficient-batch fading; never present bridge/gentle task completion as academic mastery.
5. **Qualification:** all fourteen tutors, each claimed grade/subject/language/modality, approved modified-curriculum flow and actual model must earn evidence. Upstream reviewed modification writer/UI and operational consent/profile lifecycle require positive fixtures beyond the pure contract test. Current production settings, approvals, deployed DB and outcomes were unavailable; do not infer them.

No deployment, production setting, flag activation, approval grant, merge or PR creation is part of this handoff.
