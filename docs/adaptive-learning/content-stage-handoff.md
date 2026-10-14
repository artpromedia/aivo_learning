# Content stage / PR 2 handoff

Input: `36a4d7e96b84b33273d0aa6c4d529d01630546f4` (preserved unchanged).
Branch: `devin/1792015420-adaptive-content`. No PR, deployment, merge, production setting, flag activation or approval grant.

## Source delivered

- Canonical lesson prepare retrieves an internal-service-authorized published curriculum bundle before authored selection or generation. Retrieval checks learner/tenant, effective assignment scope, source verification, version, unit, objective, validated standards and safe document extraction in one repeatable-read transaction. Real objective/document text is returned with computed SHA-256 hashes; no invented excerpts or empty-source proof. Assignment identity/effective scope participates in the bundle/cache identity. Objective text alone is explicitly not treated as factual grounding by independent review.
- The complete objective, standards, ordered bridges, language pair, access/scaffold/check/measurement constraints and authorized source bundle cross `generateLessonContent` to ai-svc. Untrusted skill/standard/objective declarations are validated independently; they are never overwritten to match the request. Bridge normalization that would alter the evaluated artifact is refused. Contract-bound composition cannot rewrite an evaluated lesson afterward.
- ai-svc independently reviews objective, subject, sources, access, language and answers, without repair. Every required review must pass; missing, failed, malformed or unresolved review/model/evaluator receipts refuse serving. Deterministic source integrity, exact target and answer structure must actually pass for canonical content. Arithmetic/readability heuristics still report honest `not-run` where inapplicable; they are not substituted for the required independent subject/answer/access review.
- Generated identity is `content-cache/2`: tenant, learner, profile revision/consent, full generation inputs, curriculum/objective/source and assignment scope, difficulty, languages/access, prompt/schema/model-policy/gate/evaluator/qualification versions and immutable model/evaluator digest pins. The content instruction key now includes tenant and explicit curriculum authorization (not private learner identity). This deliberately sacrifices cross-learner reuse rather than risk private-source leakage.
- Stored `originalGeneration` retains original inputs, raw payload/citations and evaluation proof. Cache hits must validate the same identity, original payload and receipt against those original inputs; the original receipt/timestamp is returned unchanged. No new receipt is minted for a legacy cache row or a new objective. Retirement still excludes the row. An unbound legacy row cannot become authoritative by inference.
- Authored content requires its original exact instruction key, artifact/source hash, grounding receipt and all six original reviewed verdicts. Authored variants additionally bind certification to instruction/source/artifact identity and original reviewer/answer-key-preservation fields. Selection cannot manufacture a review or bulk stamp the existing static catalogue.
- Version changes: `lesson-shell/1.2.0`, `lesson-model-policy/1.1.0`, `grounding-gates/2`, `content-generation/2026-10-14.1`, `instruction-evaluation/1`. Existing scorecards must not be silently reused for changed prompts/policy.

## Migration and rollback

`packages/db/drizzle/0306_adaptive_content_identity.sql` adds nullable cache key/identity, a unique active/non-retired cache identity index and authored-variant instruction/artifact/source hashes. Journal index 306 is registered. No legacy identity is backfilled, and no legacy approval is inferred.

Use a reviewed maintenance window and normal migration authorization; this stage used only disposable local PostgreSQL:

```sh
source ~/.nvm/nvm.sh && nvm use 24
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_adaptive_content_test pnpm --filter @aivo/db db:migrate
# Roll back the latest migration using the repository ledger-aware down runner:
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_adaptive_content_test pnpm --filter @aivo/db db:migrate:down -- --steps 1
# Restore forward before running the new application:
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_adaptive_content_test pnpm --filter @aivo/db db:migrate
pnpm db:verify:reversibility 1
```

The down migration removes only new binding metadata/indexes; it does not delete original cached lesson/quality data. Reversibility verification passed upgrade → down(1) → upgrade, identical schema, zero unexpected row changes across 686 tables. Do not roll back DB columns while this application revision is serving.

## Executable evidence and exact statuses

All Node commands used Node 24.19.0 via nvm and pnpm 10.26.1. Python commands used Python 3.11 in `~/.venvs/adaptive-content`. DB tests used the disposable migrated local database above. Synthetic source verification/review/model responses are explicitly fixture-only and are **not** real human approval or model qualification.

```sh
pnpm --filter @aivo/aivo-intelligence-contracts build
pnpm --filter @aivo/pedagogy build
pnpm --filter @aivo/lesson-shell build
pnpm --filter @aivo/db build
pnpm --filter @aivo/learning-svc typecheck
pnpm --filter @aivo/lesson-shell typecheck
pnpm --filter @aivo/aivo-intelligence-contracts typecheck
pnpm --filter @aivo/aivo-intelligence-contracts test
pnpm --filter @aivo/lesson-shell test
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_adaptive_content_test pnpm --filter @aivo/learning-svc exec tsx --test tests/adaptive-content.test.ts tests/lesson-instruction*.test.ts tests/lesson-script-generator*.test.ts tests/grounding*.test.ts tests/lesson-metrics.test.ts tests/content-variant*.test.ts tests/adaptive-lesson-planner.test.ts
```

Results: builds/typechecks **PASS**; contracts **957 PASS**; lesson-shell **372 PASS**; focused learning tests **75 PASS / 0 FAIL / 0 SKIP**. After extending the PostgreSQL route fixture to also prepare generated-ready sessions and reuse their original cache proof, that fixture was rerun and passed. It retains the original authored prepare/answer/resume/read and consent-revocation checks, not just safe refusal checks.

`adaptive-content.test.ts` executes complete context forwarding over a real local HTTP boundary, raw mismatched target/standard/objective refusal, missing sources/evaluation, proof/payload/input/citation tampering, authored review selection and immutable composition, plus actual PostgreSQL persistence/query/retirement/legacy isolation. Changed objective, curriculum tree/version, source digest, assignment/authorization, access constraints/modality, languages, tenant and qualification scope cannot reuse/relabel cached content. PostgreSQL lookup negative probes verify isolation, not source-string searches.

```sh
# From services/ai-svc:
~/.venvs/adaptive-content/bin/python -m pytest -q
~/.venvs/adaptive-content/bin/mypy --config-file pyproject.toml
# From services/curriculum-svc:
CURRICULUM_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_adaptive_content_test ~/.venvs/adaptive-content/bin/python -m pytest -q
~/.venvs/adaptive-content/bin/mypy --config-file pyproject.toml
# From repo root:
~/.venvs/adaptive-content/bin/ruff check services/ai-svc/src services/ai-svc/tests/test_instruction_evaluation.py services/curriculum-svc/src services/curriculum-svc/tests/test_grounding_bundle.py
pnpm turbo lint --filter=@aivo/learning-svc --filter=@aivo/lesson-shell --filter=@aivo/aivo-intelligence-contracts --filter=@aivo/db
```

Results: AI **1397 PASS / 15 SKIP** (existing prerequisite-dependent tests; no live-model evidence), curriculum **671 PASS**, mypy **118 AI / 27 curriculum sources PASS**, ruff **PASS**. The PostgreSQL-backed curriculum test exercises real authenticated FastAPI retrieval, real extracted text/hashes, missing token, foreign tenant/objective, assignment/source revocation and infected/missing source text. Later assignment-scope receipt changes were rerun against PostgreSQL and passed. TypeScript packages expose no `lint` tasks; the configured turbo lint equivalent exits successfully with **0 tasks executed**, not a claimed TS-lint pass. Direct eslint was unavailable. Typechecks were run instead; no lint gate was added or disabled.

## Broad suite is not green — reproduced exact-input gap

Full service command:

```sh
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_adaptive_content_test pnpm --filter @aivo/learning-svc test
# After builds/migrations, equivalent direct test invocation for comparison:
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_adaptive_content_test pnpm --filter @aivo/learning-svc exec tsx --test tests/*.test.ts src/routes/__tests__/*.test.ts evals/__tests__/*.test.ts
```

Final branch: **467 PASS / 99 FAIL / 0 SKIP**. Exact input SHA in a separate detached worktree: **461 PASS / 99 FAIL / 0 SKIP**. Both used the same disposable DB and dependency versions. Workspace dependencies were installed offline; unchanged package dist artifacts were copied, and changed input-stage contracts/pedagogy/lesson-shell/db were rebuilt from the exact input source. The normalized failing-name sets are identical; no new failure was ignored. `content-stage-test-inventory.json` preserves that comparison and the 99 failures.

These legacy positive prepare/journey fixtures have not been migrated to approved-profile/canonical-source/original-review prerequisites from the input contract stage. They include authored variant, scene/keyless/atomic answer, explainer, holiday, mobile-sequence and old cross-learner provenance tests. Do not claim those journeys passed or change them to expect a blocked state. The downstream journey/qualification owner must rebuild their positive fixture state and replace obsolete cross-learner cache expectations with authorized same-scope evidence. This stage instead supplies an executable, real-DB positive authored/generated prepare/cache/resume fixture and negative probes, without bypassing production gates.

## Operational handoff and qualification boundary

1. **Source implemented and local integration tested:** yes, with the broad-suite caveat above. No completion claim for all-fourteen tutor production journeys.
2. **Content/source publication:** operators must provide genuinely verified/published, effective assigned curriculum and safe extracted source material. Existing catalogue templates intentionally lack contract-bound original reviews and will not be relabeled. Objective-only bundles cannot prove factual claims by themselves.
3. **Serving/model qualification:** configure actual immutable `AIVO_LESSON_MODEL_DIGEST` and `AIVO_LESSON_EVALUATOR_DIGEST` matching gateway artifact receipts, and earn current policy/prompt/evaluation/grade/subject/language/access scorecards. Missing/mismatched pins remain unresolved. Independent fixture verdicts are not evidence of real model accuracy or qualified serving.
4. **Authored qualification:** author/reviewer workflow must publish exact instruction/artifact/source identity, original review reference and verdicts/certification fields. Tests create only labeled synthetic evidence; this stage creates no real approval.
5. **Production authorization:** deploy/service-token/URL settings, production DB migration/readback, consent/profile lifecycle and activation require separate authorized operations. None performed here.
6. **Learning outcomes/UI:** baseline calibration, measurement/progression/retention, fourteen tutors, each claimed subject/grade/language/access mode, web/mobile runtime and real outcome claims require subsequent source stages and qualification. No UI-driven testing or outcome measurement here.

Parent workflow should use this cumulative branch as the next stage input, preserve upstream commits, and partition PR 2 itself. Do not use this document or a candidate scorecard as a release permit.

Pre-commit reproduction: `.husky/pre-commit` initially failed because the workspace does not install Prettier. Retry the unchanged hook with `npm exec --yes --package prettier@3.6.2 --package lint-staged@16.2.6 -- .husky/pre-commit`; no repository hook or dependency policy is bypassed or changed.
