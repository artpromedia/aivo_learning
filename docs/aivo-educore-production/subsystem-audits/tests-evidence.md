# CURRENT_STATE_AUDIT — Repo-wide Test Evidence for the Model Program

Branch `claude/aivo-educore-open-weight-production-6qq6b8` @ 3feaa49. All paths relative to `/home/user/AIVO-LEARNING-ENTERPRISE-READY`.

## INVENTORY

**ml/ (aivo-ml training pipeline) — 16 test files, 262 tests collected** (`pytest --co` verified)
- `ml/tests/test_corpus.py` — license gate, provenance, dedup/contamination (fail-closed, digest-stable)
- `ml/tests/test_deidentify.py`, `test_scanners.py` — PII/secret/contamination scanners on planted data
- `ml/tests/test_shards.py`, `test_tokenizer.py` — content-addressed shards, BPE determinism, vocab-mismatch rejection (`test_tokenizer.py:142`)
- `ml/tests/test_training.py` — real CPU training loop learns + emits receipt (`:231`), resume/refuse-on-config-change (`:291`), distillation (`:323-393`)
- `ml/tests/test_post_training.py` — SFT/DPO/quantize, tokenizer provenance binds to manifest (`:185`)
- `ml/tests/test_receipts.py` — HMAC receipt sign/verify/tamper/rotation; promotion ladder gates (`:219-280`)
- `ml/tests/test_evals.py` — 14-category suite; `not_run` blocks qualification (`:172`, `src/aivo_ml/evals/suite.py:227-245`)
- `ml/tests/test_export_runtime.py` — bundle digest binding, tampered-bundle refusal (`:91`), **attribution on every response** (`:100`)
- `ml/tests/test_campaign_runner.py` — runner claims campaigns over HTTP, config/corpus digest mismatch fail-closed (`:208,:218`)
- `ml/tests/test_pipeline_end_to_end.py` — Track B compose; unlicensed source stops at first gate (`:164`)
- `ml/tests/test_policy_ranker.py`, `test_policy_promotion.py` — recommendation policy artifact: sensitive-feature refusal, canary-max promotion (`test_policy_promotion.py:70` "promotes to canary and never beyond")
- `ml/tests/test_provenance.py`, `test_tutor_agent_corpus.py` — synthetic-item attribution; 14-tutor + mixture corpus coverage floors, review-ledger gates

**services/model-serving-svc — 10 test files, 74 tests**
- `tests/test_receipt_gate.py` — registration refused without/with-unsigned/tampered/wrong-artifact receipt (`:55-84`); synthetic stops at shadow (`:87`); missing verification key fails closed (`:108`); legacy rows can't justify promotion (`:129`); **rollback endpoint swaps active bindings** (`:155`), rollback without target fails closed (`:203`)
- `tests/test_gateway.py` — token required, ladder enforced, honest 503 envelopes, **kill switch wins** (`:194`), unknown model = 404 not fallback (`:201`), shadow-invoke isolation
- `tests/test_binding_validation.py` — synthetic scorecard can't justify traffic (`:28`), traffic requires rollback target (`:42`), digest format enforced (`:48`)
- `tests/test_model_program_api.py` — grants/manifests/reports/two-person approval/campaign lifecycle w/ signed receipt (`:534`), attempt cap (`:695`)
- `tests/test_model_program_contracts.py` — TS↔Python twin parity incl. license allowlist (`:72`) and transition-digest pin (`:88`)
- `tests/test_egress.py` — hosted providers always denied (`:22`), default-deny allowlist, unparseable host fails closed
- `tests/test_readiness.py` — readiness matrix; unknown ≠ zero (`:104`); registry outage = unavailable envelope (`:157`)
- `tests/test_e2e_model_program.py:254` — **the one full-chain proof**: corpus→governed manifest→campaign→HTTP runner CPU-train→signed receipt→bundle→live runtime→5-stage ladder registration→real eval suite→gateway invoke→ai-svc self-hosted routing with attribution (`:449-479`)

**services/ai-svc — 872 tests**; model-plane relevant: `test_self_hosted_route.py` (kill switch `:54`, breaker `:198-251`), `test_rollout_controls.py` (**canary SLO halt** `:125`), `test_default_first_routing.py` (kill switch `:164`, aivo-id never reaches vendor SDK `:220`), `test_routing_receipts.py` (hashes-never-content `:57`), `test_agent_serving_receipt.py` (**deterministic fallback receipts** `:134-163`; no-attribution ⇒ hosted-fallback label `:65`), `test_certification.py` (~40 tests: sealed scorecard v2, boot fail-closed `:332-409`, SSE-C evidence uploader `:436-614`), `tests/agent_quality_eval/` (live per-tutor eval + HTTP runner fail-closed `test_http_runner.py:146-197`), `test_tutor_agent_turn.py`, `test_tutor_agent_redteam.py`, `test_evaluation_evidence_boundary.py` (410 + eligibility-language refusal)

**services/tutor-svc — 50 test files** (node `tsx --test`): `certification-verify-scorecard.test.ts` (boot verify, digest binding `:122-217`), `echo-certification.test.ts` (say-floor, refusal honesty `:110`), `agent-eval-gate.test.ts` (evidence-gated agentic flag; guard scorecard can never pass live gate), `agent-eval/agent-eval.test.ts` (offline scripted guard corpus, every tutor × level), `agent-eval/live-behavior.test.ts` (real-model suite, **gated on `AGENT_EVAL_ONLINE=1`** `:67`), `all-tutors-agent-matrix.test.ts`, 12 `agent-domain-*.test.ts`, `agent-orchestrator/memory/write-tools`, `rai-gateway.test.ts`

**packages** — `aivo-intelligence-contracts` (9 test files: `model-program.test.ts` state machine + twin digest `:102`; `tutor-agent.test.ts` — learner-scoped adapter unrepresentable `:133`, self-hosted claim w/o digest rejected `:154`; `scorecard-adapters.test.ts` — agent cert never projects to model-plane scorecard `:57`); `tutor-runtime/src/__tests__/agent-ladder.test.ts` (envelope exhaustion → deterministic `:51`, sticky no-climb `:34`); `tutor-sdk`, `tutor-capability-packs` (14-tutor catalogue vs frozen schema); `db/src/__tests__/` (rls-policies, audit-chain-verify, schema-migration-parity, problem-sessions-schema — real Postgres/testcontainers). Model-program migrations exist: `packages/db/drizzle/0201_model_deployment_bindings.sql`, `0214_model_training_governance` (down/), `0215_binding_receipt_gate.sql`, `0216/0217_tutor_agent_*`.

**apps** — `apps/web/src/server/__tests__/personalization.test.ts` (**per-student LoRA retired** `:252-279`), `lora-lifecycle.test.ts` (eval-before-serve, verified adapter erasure `:100-123`); `apps/platform-admin` `model-readiness-adapter.test.ts`, `serve-mode/__tests__/serve-mode.test.ts` (null-not-zero, mock-never-healthy `:169`).

**e2e/** — tutor journeys: `learner-math-tutor.e2e.spec.ts`, `adaptive-tutor-lesson-shell.e2e.spec.ts`, `homework-tutor-shell.e2e.spec.ts`, `tutor-entitlement-usage.e2e.spec.ts`, `tutor-learning-brain-adaptation.e2e.spec.ts`, `tutor-progress-dashboard-update.e2e.spec.ts`, `brain.spec.ts`. **Zero e2e specs reference model-serving, aivo-educore, or artifactDigest** (grep verified). `tests/plane/*.plane.spec.ts` are platform-admin dashboard UI tests on a fixture harness.

## BEHAVIOR (what actually executes, and where)

CI wiring (`.github/workflows/ci.yml`):
- `ml-validate` (`:324-328`) → `reusable-python-validate.yml` runs the **full ml suite with CPU torch** ("requirements.txt pins the torch CPU wheel index… the FULL suite runs — including the training-loop tests"). EXECUTABLE, blocking, **CPU-only tiny models**.
- `model-program-integration` (`:336-399`) → real Postgres 16, migrates the chain, then runs `test_model_program_api.py test_receipt_gate.py test_gateway.py test_readiness.py test_e2e_model_program.py` (`:394-399`). This is the **strongest executable evidence in the program**: real HTTP runner, real HMAC receipts, real eval suite, real DB. Explicitly scoped by its own docstring: *"the artifact is a tiny CPU pipeline-proof model… Nothing here is a production AIVO model"* (`test_e2e_model_program.py:22-26`).
- `python-validate` matrix (`:302-316`, ai-svc/brain-svc/model-serving-svc…) runs infra-free: all `DATABASE_URL`-gated tests skip; `agent_quality_eval` **skips without a provider key** (`test_agent_quality_eval.py:95-98`). Completeness guard (`python-validate-complete`, `:404-433`) prevents unregistered Python services.
- `pnpm turbo test` (`:210-211`) runs all workspace vitest suites (contracts, tutor-runtime, tutor-sdk, responsible-ai-svc, subject-brain-svc, platform-admin, apps/web).
- `billing-integration` (`:493-499`) runs `pnpm --filter @aivo/tutor-svc test` against real Postgres — tutor-svc DB-gated suites execute there.
- `infra-tests` (`:626-681`) runs `packages/db` suite vs real Postgres 16 ("RLS policies, audit chain", blocking) + real NATS/Redis broker specs + realinfra event-chain.
- `e2e.yml` — api project (RBAC/cross-tenant named-first `:58`, then `--project=api` `:62`) + ui-chromium; runs against **apps/web BFF on in-process PGlite, no API keys** — tutor lessons are deterministic scripted content, no LLM, no model plane.
- **Release path only**: `build-artifacts.yml` → `agent-certification.yml` (live model, `docker run` by digest, pytest over production HTTP `:357`, S3-sealed evidence, independent `pnpm agent:eval:verify`); `deploy-production.yml:183-254` refuses to promote without the sealed scorecard and re-verifies it fail-closed. This is EXECUTABLE per release, **not per PR**.
- **Not wired anywhere**: `e2e/playwright.plane.config.ts` (plane dashboard specs) and `e2e/package.json test:baseline-readiness` appear in no workflow. `live-behavior.test.ts` (AGENT_EVAL_ONLINE=1) is opt-in, not in any workflow env.

Spot-run in this audit: `ml/tests/test_receipts.py + test_evals.py` → **37 passed in 0.05s**; collections: ml 262, model-serving 74, ai-svc 872, brain-svc 362.

## CONVENTIONS (patterns to follow when extending)

- **Skip-gate + dedicated CI job**: infra-needing suites carry `pytestmark = skipif(not DATABASE_URL)` and a named blocking CI job supplies the infra (never rely on the matrix run).
- **Twin-literal digest pinning** between TS contracts and Python services (`test_transition_digest_pins_the_twin_literal`, `model-program.test.ts:102`; `test_license_allowlist_matches_ml_twin`).
- **Fail-closed test naming**: `*_is_refused`, `*_fails_closed`, `*_never_*`; validators report **every violation at once** (`test_every_violation_reported_at_once`).
- `not_run`/`not_evaluated` is a first-class blocking status (ml evals + responsible-ai-svc harness), with anti-fabrication regression tests (`eval-harness.test.ts:172-224`).
- Evidence artifacts are content-addressed and sealed (scorecard v2 `post-image-http`, v3 live gate); boot-time verification in both ai-svc and tutor-svc; independent verifier script with its own tests (`scripts/ci/__tests__/verify-agent-scorecard.test.mjs`).
- Unknown ≠ zero; unavailable = typed envelope with `"fallback": "none"` — never mock inference (`invoke.py:1-15`).

## GAPS (claims from the requirement vs tests)

| Claim | Verdict | Evidence |
|---|---|---|
| **Track A loads real weights** | **NO TEST, NO IMPLEMENTATION** | `APPROVED_BASE_MODELS: dict[str, str] = {}` — empty allowlist (`ml/src/aivo_ml/training/config.py:32`); no `from_pretrained`/HF/transformers anywhere in `ml/src`; campaign runner always calls `pretrain()` from scratch (`ml/src/aivo_ml/campaign.py:273-278`); `base_model`/`base_model_license` are receipt **metadata strings only** (`receipts.py:107-108,261-263`). `test_track_a_must_name_its_base_model_and_that_bases_license` (`test_receipts.py:198`) and `model-program.test.ts:48` assert metadata presence, never weight loading. |
| **Random-init refusal** | **NO TEST** (no gate exists) | Nearest proxies: unsigned/incomplete runs unregistrable (`test_receipts.py:188-193`, receipt gate); `test_an_untrained_model_sits_near_uniform_loss` (`test_training.py:146`) is a measurement demo, not a refusal. Term "random-init" appears nowhere in repo. |
| **Tokenizer/architecture mismatch refusal** | **PARTIAL** | Tokenizer artifact self-consistency rejected on vocab mismatch (`test_tokenizer.py:142`); bundle file hashes verified (`export.py:118-142`, `test_export_runtime.py:91`). **Untested/absent**: serve-time cross-check that tokenizer belongs to these weights — `runtime.py:44-49` loads tokenizer and model independently; a same-vocab-size wrong tokenizer inside a re-signed bundle would decode garbage silently. |
| **Digest verification** | **TESTED at bundle/receipt/registration; HOLE at gateway** | Extensive: receipt tamper (`test_receipts.py:111-117`), bundle tamper (`test_export_runtime.py:91`), shard tamper (`test_shards.py:32`), registration digest format (`test_binding_validation.py:48`). **No test** that the gateway verifies the backing runtime serves the bound artifact: `invoke.py:143-151` stamps the **binding's** digest onto any HTTP-200 runtime output without comparing the runtime's self-reported `artifactDigest`. |
| **License gate fail-closed** | **TESTED** | `test_corpus.py:63-104` (no/unapproved license rejected, commercial must name agreement), `test_pipeline_end_to_end.py:164`, source-validator + allowlist twin (`test_model_program_contracts.py:72,146`). Track A base-license is a nonempty-string check only. |
| **No per-student weights** | **TESTED (two layers)** | Contract: learner-scoped adapter unrepresentable (`tutor-agent.test.ts:133`); web retirement: `resolveAdapter`/`triggerLoraTraining` refuse without `AIVO_PER_STUDENT_LORA=legacy-opt-in`, `"on"` invalid (`apps/web/src/server/__tests__/personalization.test.ts:252-279`); verified adapter erasure (`lora-lifecycle.test.ts:100-123`). Gateway has no learner dimension by schema absence (structural, no negative test needed/present). Note the legacy env-var backdoor still exists in code. |
| **Attribution on every response** | **TESTED unit/integration; NOT at e2e** | Runtime attributes every response (`test_export_runtime.py:100`); gateway output attribution asserted in e2e proof (`test_e2e_model_program.py:449-456`); envelope rejects self-hosted claim without digest (`tutor-agent.test.ts:154`); missing attribution demoted to hosted-fallback (`test_agent_serving_receipt.py:65`). No Playwright e2e asserts attribution anywhere. |
| **Canary halt** | **TESTED client-side only, mocked** | `test_slo_breach_halts_the_canary` (`ai-svc tests/test_rollout_controls.py:125`) — `httpx.AsyncClient.post` monkeypatched to raise; asserts halt log, skip counting. **No serving-side automated halt exists** in model-serving-svc (kill switch is a manual env list, `invoke.py:50-52`); no test of halt against a real gateway. |
| **Deterministic fallback** | **TESTED unit-level** | Envelope exhaustion → deterministic rung (`agent-ladder.test.ts:51`); deterministic-fallback receipts name no model (`test_agent_serving_receipt.py:134-163`); gateway never fabricates (`test_gateway.py:176-206`). Untested: byte-determinism of fallback *content* across runs, and fallback behavior at e2e. |

Other gaps: no e2e/ spec touches model serving; `plane` and `baseline-readiness` Playwright configs unwired in CI; live per-tutor certification only on release path (per-PR runs skip via `pytestmark`, `agent_quality_eval/test_agent_quality_eval.py:95`); tutor-svc `live-behavior` suite requires `AGENT_EVAL_ONLINE=1` set in no workflow.

## RISKS

1. **"Track A" is vocabulary, not capability.** Contracts, receipts, and state machines all model track-a, and every gate passes on metadata — a reviewer can mistake schema coverage for an adaptation pipeline. Empty `APPROVED_BASE_MODELS` means the gate currently rejects everything (fail-closed, but also proves nothing was ever loaded).
2. **All quality/serving proofs are CPU pipeline-proofs.** The strongest suite (`model-program-integration`) trains a 32-hidden/2-layer toy for 8 steps; the e2e qualification step accepts **either** pass or 409 (`test_e2e_model_program.py:431-441`) — CI does not pin that any model qualifies, only gate consistency. Real eval scanners exist and are tested, but the e2e governed-manifest path fabricates report digests (`test_e2e_model_program.py:231` — `uuid.hex*2`), so the scan→approval chain there is digest-presence, not scan execution.
3. **Gateway trust boundary**: binding-digest attribution is stamped, not verified, against the runtime (`invoke.py:143-151`); a misconfigured `AIVO_MODEL_RUNTIME_*_URL` pointing at the wrong (cluster-internal, egress-allowed) runtime would serve mis-attributed output — no test covers this.
4. **Canary/rollout evidence is entirely in mocked ai-svc unit tests**; counters and dashboards (`serve-mode.test.ts`, `model-readiness-adapter.test.ts`) test adapters over those counters — a full loop (real gateway + halt + dashboard) is never exercised.
5. **e2e tutor journeys prove the deterministic web BFF, not the model plane** — PGlite, no keys, scripted verdicts (`e2e.yml:7`, `learner-math-tutor.e2e.spec.ts`); green e2e says nothing about self-hosted serving or LLM tutoring.
6. **Legacy per-student LoRA path still ships** behind `AIVO_PER_STUDENT_LORA=legacy-opt-in` (tested refusal, but the code path and `infra/lora` scaffold remain — `docs/aivo-model-program/GAP_LEDGER.md` MTO-13).
7. **Live certification is release-time-only**; between releases, PR CI's behavioral coverage of tutor agents is the offline scripted guard corpus (`agent-eval/agent-eval.test.ts` — proposals scripted, not model-generated), which the eval-gate tests correctly bar from ever satisfying the live gate — but that also means routine CI carries no live-model behavioral signal.