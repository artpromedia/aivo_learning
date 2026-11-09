# CC-38 — Dual-model tutoring routing (ADR 0024) — verification

| field | value |
| --- | --- |
| Base SHA (`origin/main` head at branch time) | `17f82dff8a81e83343b811571fd42ae53b969785` |
| Branch | `claude/aivo-dual-model-routing-uuqtyl` |
| UTC window | implementation 2026-09-08; final verification pass 2026-09-08T16:00Z → 17:20Z |
| Toolchain | Python 3.11.15, pytest 9.1.1, ruff 0.15.8 (the CI pin), mypy 2.3.1 (CI pins 2.3.0), hypothesis 6.167.1, torch 2.14.0+cpu (installed mid-pass from the CPU wheel index `ml/requirements.txt` pins, exactly as CI's `ml-validate` does), node v22.22.2, pnpm 10.26.1, prettier 3.8.1 (not a CI gate), PostgreSQL 16.13 (local, throwaway databases only), kustomize v5.4.3, helm v3.16.2, kubeconform v0.6.7 |
| Environment truth | 4 shared CPUs, **no GPU** (`nvidia-smi` absent), no RunPod Pod, no Kubernetes cluster, no object-store / registry / hosted-model credential, **no approved base model for either pool**, no human approval signed, no live vLLM endpoint. Everything that needs one of those is `BLOCKED_REAL_ENV` below and is NOT claimed. |
| Status vocabulary | `PASS` / `FAIL` / `HOLD` / `BLOCKED_REAL_ENV` / `NOT_APPLICABLE` (program vocabulary) |

Nothing in this document, in `MODEL_PROGRAM_TRUTH.json` or in the routing
evaluation claims a deployed, approved or learner-serving model. Both pool
models are `metadata_unverified` in the acquisition registry, all four
approval ladders are unsigned, every pool manifest digest is the all-zero
UNRESOLVED marker, and `AIVO_FEATURE_DUAL_MODEL_ROUTING` is `false` in every
committed configuration.

## 1. Repository gates (the same commands CI runs)

All commands run from the repository root unless a `cd` is shown. "PASS" means
exit code 0 and the quoted summary line.

### 1.1 ai-svc (`services/ai-svc`)

| gate | command | result |
| --- | --- | --- |
| lint | `cd services/ai-svc && ruff check .` | PASS — `All checks passed!` |
| format (touched files) | `ruff format --check <34 touched .py files>` | PASS — `34 files already formatted` |
| typecheck | `cd services/ai-svc && python -m mypy` | PASS — `Success: no issues found in 115 source files` |
| tests | `cd services/ai-svc && python -m pytest -q` | PASS — `1240 passed, 14 skipped` (the 14 skips are pre-existing, DB-/network-gated) |
| new suites | `tests/test_dual_model_{routing_policy,routing_properties,validation,orchestrator,gateway,e2e,evaluation}.py` | 90 tests, all inside the run above |
| redaction contract | `python -m pytest -q tests/test_log_redaction.py` | PASS — `92 passed` (after the ADR 0024 allowlist extension, §3.2) |

Two new tests failed in the first full-suite run and passed in isolation: the
process-wide log redactor (`log_redaction.install_log_redaction`, installed by
whichever earlier test built the app) hashed the closed routing vocabulary
(`served_pool`, `selectedModel`, `experimentId`, …) in the receipt log the
tests read. That is the module's documented "unknown key" rule, so the fix is
the one the module prescribes: the closed vocabulary was added to
`ALLOWED_KEYS` (reviewed change, §3.2). No test was weakened.

### 1.2 model-serving-svc (`services/model-serving-svc`)

| gate | command | result |
| --- | --- | --- |
| lint | `cd services/model-serving-svc && ruff check .` | PASS with the CI-pinned ruff 0.15.8 — `All checks passed!` (ruff 0.16.6 additionally reports a pre-existing `RUF036` in `tests/workload_identity_testkit.py:231`, untouched by this branch) |
| format | `ruff format --check <8 touched .py files>` | 3 files would be reformatted — `contracts.py`, `routes/readiness.py`, `tests/test_readiness.py` — **identical verdict on the HEAD versions** (checked in a detached worktree of `17f82dff`), i.e. pre-existing; CI runs `ruff check` only, so they were left as found |
| typecheck | `cd services/model-serving-svc && python -m mypy` | PASS — `Success: no issues found in 31 source files` |
| tests (no DB) | `python -m pytest -q` | PASS — `691 passed, 140 skipped` |
| tests (migrated DB) | `DATABASE_URL=postgres://…/aivo_mss_test python -m pytest -q` (local PostgreSQL migrated through 0264) | PASS — `829 passed, 2 skipped` |
| config validator | `PYTHONPATH=src python -m model_serving_svc.config_validator --self-test` then without flag | PASS — `self-test PASS: every planted violation detected, control clean`; `PASS: 0 violation(s) (non-production)` |
| new suite | `tests/test_dual_model_registry_and_metrics.py` | 6 tests, inside the runs above |

### 1.3 aivo-ml (`ml/`)

| gate | command | result |
| --- | --- | --- |
| lint | `cd ml && ruff check .` | PASS — `All checks passed!` |
| format | `ruff format --check <14 touched files incl. infra/runpod/serving/adapter.py, load-tests/model-serving/dual_model_matrix.py>` | PASS — `14 files already formatted` |
| typecheck | `cd ml && python -m mypy` (files = `src`, `runtime`; `mypy_path` includes `../infra/runpod`) | PASS — `Success: no issues found in 169 source files` |
| tests, torch absent (first pass) | `cd ml && python -m pytest -q --continue-on-collection-errors` | `24 failed, 2029 passed, 18 skipped, 21 errors in 438.79s` — §2: 23 failures + 21 collection errors were `No module named 'torch'`; 1 failure was this branch's and is fixed |
| bakeoff module after the fix | `python -m pytest -q tests/test_bakeoff_plan.py` | PASS — `29 passed` |
| the 19 torch-dependent files, CPU torch installed | `python -m pytest -q tests/test_kt_*.py tests/test_embed_*.py tests/test_policy_*.py tests/test_full_evaluation_privacy.py tests/test_full_evaluation_packs.py tests/test_adapter_training_preflight.py tests/test_adapter_training_cli.py` | PASS — `193 passed in 339.50s` |
| **full suite, CPU torch installed (final)** | `cd ml && python -m pytest -q` | PASS — `2426 passed, 12 warnings in 875.08s (0:14:35)` |
| new suites | `tests/test_dual_model_runtime.py`, `tests/test_model_registry.py` | 85 tests; modified suites `tests/test_bakeoff_candidate_registry.py`, `tests/test_startup_gate_deploy_wiring.py`: 55 tests — all pass inside the run above |

### 1.4 load-tests, TypeScript packages, database

| gate | command | result |
| --- | --- | --- |
| capacity / cost / canary machinery (CC-36) | `cd load-tests && python -m pytest -q` | PASS — `69 passed` (the new `model-serving/dual_model_matrix.py` is imported by `ml/tests/test_dual_model_runtime.py`) |
| turbo typecheck + lint + test for the changed packages | `pnpm turbo typecheck lint test --filter=@aivo/db --filter=@aivo/feature-flags --filter=@aivo/aivo-intelligence-contracts` | PASS — `Tasks: 7 successful, 7 total` |
| frozen JSON Schema artifacts | `pnpm --filter @aivo/aivo-intelligence-contracts schemas:check` | PASS — `JSON Schema artifacts are in sync with src/schema.ts.` |
| DB binding invariants incl. M0263/M0264 attacks | `pnpm --filter @aivo/db exec vitest run src/__tests__/binding-invariants.db.test.ts` (local PostgreSQL) | PASS — `55 passed` |
| migration reversibility | `scripts/migrations/test-migration-reversibility.sh 2` (rolls back exactly 0264 → 0263 and forward again) | PASS — `[verify] RESULT: PASS — upgrade → rollback(K=2) → upgrade-again is clean.` (265 migrations) |
| model-plane consumers | `grep` of every `model-plane.ts` export across `apps/ services/ packages/` | the only consumer outside the contracts package is the DB invariant test above — no other dependent needed a typecheck for the two new family ids |

### 1.5 CI guard scripts

| script | result |
| --- | --- |
| `node scripts/ci/check-model-serving-manifests.mjs` | PASS — self-test passed; `49 manifests, 10 RunPod configs`; `PASS: total=0` |
| `node scripts/ci/check-network-policy-render.mjs` (helm + kustomize on PATH) | PASS — self-test passed, `tools kustomize=true helm=true`, `PASS: total=0` |
| `pnpm ci:k8s-validate` | PASS — `all deploy targets render and pass kubeconform.` |
| `node scripts/ci/check-no-mock-inference.mjs --self-test` / plain / `node --test scripts/__tests__/check-no-mock-inference.test.mjs` | PASS / PASS (`263 production files scanned`, `total=0`) / PASS |
| `pnpm ci:flag-parity` | PASS — `43 enterprise flags checked — no web/backend value drift` |
| `pnpm ci:web-feature-flags` | PASS |
| `node scripts/ci/check-model-program-truth.mjs --self-test` / `pnpm audit:model-program-truth` | PASS / PASS (`total=0`) |
| `node scripts/check-no-hosted-sdk-imports.mjs --self-test` / plain / `node --test …` | PASS / PASS (`4796 file(s)`, `p0=0 p1=0`) / PASS |
| JSON validity of every new/changed `.json` (registry, candidates, RunPod, Grafana, evidence, journal, corpus) | PASS — all parse |

### 1.6 Offline routing evaluation (Phase 10)

`cd services/ai-svc && PYTHONPATH=src python -m ai_svc.routing.evaluation --corpus tests/fixtures/dual_model_eval_corpus.json --out docs/aivo-model-program/evidence/cc-38/routing-evaluation.json`

* Regenerated twice during this pass; both outputs are **byte-identical** to the
  committed report (the suite is deterministic and carries no timestamp).
* `offlineVerdict: PASS` — `dual_routing_validated`: routing agreement 1.0
  (min 0.95), mandatory-advanced coverage 1.0 (min 1.0), default-pool share
  0.625 unweighted / **0.7632 traffic-weighted** (band 0.70–0.85), validation
  catch rate 1.0 (min 0.95), false-block rate 0.0 (max 0.05), high-impact
  downgrades 0 (max 0). Comparison: `tutor_only` misses every mandatory task
  and downgrades 4 high-impact cases; `reasoner_only` costs 4.5× the default
  pool per case; dual routing 2.88×.
* `liveQualityMetrics.status = BLOCKED_REAL_ENV` — no ladder-approved
  deployment exists; live pool quality is measured by the CC-36 matrix
  (`load-tests/model-serving/dual_model_matrix.py`) against real endpoints only.

## 2. Environmental failures in the first `ml/` pass (not caused by this branch) — with evidence

The first `ml/` run had 23 failures and 21 collection errors. Every one was
`ModuleNotFoundError: No module named 'torch'` — directly, through
`pytest.importorskip` in a module import chain, or as the preflight reason
`generation-adapter-self-test-unavailable:torch` — because the container's
`ml` interpreter had no torch. CI's `ml-validate` installs CPU torch
(`ml/requirements.txt` pins the CPU wheel index) and runs them for real.

Two independent proofs that this branch did not cause them:

1. **Same set at the base commit.** The same 16 test files were run at
   `17f82dff` in a detached worktree (`git worktree add --detach … 17f82dff`)
   with the same interpreter — `18 failed, 16 passed, 21 errors` for the
   kt/embed/policy/privacy group and `5 failed` for the adapter-training /
   evaluation-packs group: the **identical set** of test ids as on the branch.
2. **They pass once torch exists.** After installing torch 2.14.0+cpu into the
   same venv, the 19 affected files pass on the branch (`193 passed`) and the
   full suite was re-run (§1.3, final row).

| file | torch absent (branch = HEAD) | cause |
| --- | --- | --- |
| `tests/test_embed_{cli,evaluate,index_artifact,trainer}.py`, `tests/test_kt_{artifact,evaluate,models,shadow,splits,train}.py` | 10 collection errors | `import torch` at module import |
| `tests/test_policy_artifact.py` (7), `tests/test_policy_evaluate.py` (4) | 11 setup errors | torch in fixtures |
| `tests/test_full_evaluation_privacy.py` (7), `tests/test_kt_cli.py` (4), `tests/test_policy_trainer.py` (5), `tests/test_policy_cli.py` (2) | 18 failed | torch |
| `tests/test_adapter_training_preflight.py` (3), `tests/test_adapter_training_cli.py` (1), `tests/test_full_evaluation_packs.py` (1) | 5 failed | `generation-adapter-self-test-unavailable:torch`, `importorskip`, `aivo_ml.kt.evaluate` imports torch |

The ONE failure that was this branch's: `tests/test_bakeoff_plan.py::test_plan_cli_build_sign_verify_and_refusals`
hard-coded four legal-review requests (one per registered candidate); the four
new dual-model candidate records make it eight. The CLI behaviour is correct —
the legal rung is owed for every base model that could serve — so the test now
asserts the written set equals the committed registry (`load_registry()`),
never a hard-coded count. Re-run: `29 passed`.

Other pre-existing conditions found and left as found: 3 unformatted
`model-serving-svc` files (§1.2), one `RUF036` visible only under a newer ruff
than CI pins, and 22 of the 27 pre-existing files this branch modifies were
already prettier-non-compliant at HEAD (prettier is not a CI gate; the repo's
sibling manifests/scripts are not prettier-formatted either). No modified file
changed its prettier status because of this branch's hunks; new files follow
their siblings' conventions (tool-emitted JSON is `json.dumps(indent=2)`).

## 3. Security / privacy findings

### 3.1 Closed on the way (pre-existing gaps)

1. `OCRRequest` accepted any `image_base64` with no size cap or MIME allowlist —
   closed by `vision/upload_validation.py` (`validate_upload`: MIME allowlist,
   `AIVO_MAX_UPLOAD_IMAGE_BYTES` decoded ceiling, base64 shape, file signature
   of the declared type; a mislabelled file is refused, never sniffed) applied
   BEFORE any model call in `routes/homework.py` and `vision/ocr_processor.py`.
2. The gateway's self-hosted branch forwarded only `{"prompt": …}` (system
   prompt, schema, images and bounds never reached a self-hosted deployment).
   Closed: the plane payload carries messages, bounds, schema, images and
   runtime options; the pod adapter enforces the pool's env-bounded contract.
3. `packages/db/drizzle/0248` family CHECK lagged the contract (10 vs 12 ids) —
   closed by 0263 (now 14 in every twin: TS literal, JSON Schema, Python,
   SFT contract, SQL CHECK).
4. No Prometheus exporter on `model-serving-svc` — closed (`GET /metrics`,
   closed label vocabulary asserted by `assert_safe_labels`).

### 3.2 Posture of the new surface

* **Private reasoning never leaves the plane.** The vLLM reasoning parser
  separates it; both runtime adapters drop it and assert on the result
  (`assert_no_private_reasoning`); ai-svc strips `<think>` fences again on
  every candidate; receipts carry a token count only. Property tests cover
  arbitrary interleavings.
* **Metrics and logs carry closed vocabularies only.** Labels are
  `pool` / `thinking_mode` / `task_type` / `reason_code` / `outcome` /
  `rollout_stage` … (taxonomy literals, pinned again by the 0264 CHECK
  constraints). No learner id, tenant id, tutor transcript, IEP content or
  student name is a label or a log value. The log redactor's allowlist was
  extended with exactly those closed keys plus the operator-configured
  experiment id (`AIVO_DUAL_MODEL_EXPERIMENT_ID`); review ids and receipt ids
  stay pseudonymized; digests and deployment ids still pass the free-text
  masks (`hex:` / `uuid:` markers).
* **Learner clients never see routing internals.** `RoutingDecision` is
  receipt-only (`receipt_view()`); `assert_client_safe` guards every response
  envelope; `HighImpactReviewQueued.envelope()` exposes a code and a retryable
  flag, never a score or a model name. Client contracts are byte-identical
  with the flag off (asserted by the gateway suite).
* **High-impact work is never silently downgraded.** Assessment generation /
  review, learning-path decisions and IEP adaptations either run on the
  advanced pool with validation or land in the tenant-scoped
  `ai_routing_review_queue` (503 with a structured envelope); the model never
  writes mastery (unchanged `mastery-svc` authority).
* **Tenant isolation.** Retrieval and the review queue are tenant-scoped in
  SQL; the pool egress allowlist and NetworkPolicies were extended for the pool
  Services only; pods run with no egress and no dynamic LoRA.
* **No mock inference in production paths.** `scripts/ci/check-no-mock-inference.mjs`
  (six rules, self-tested, wired into `ci.yml`) scans 263 production files.
* **Secrets.** None committed; every secret is a Vault/ESO reference or an env
  name (`.env.example` documents names only).

## 4. Not verified here (BLOCKED_REAL_ENV) — what a human must still do

| item | why blocked | how to verify |
| --- | --- | --- |
| bf16 ↔ FP8 parity for `aivo-tutor` (edu-eval/1.0.0) | no GPU, no acquired snapshot | runbook §2 step 3; parity evidence is a precondition for any traffic stage |
| live latency / throughput / TTFT per pool | no vLLM endpoint | `load-tests/model-serving/dual_model_matrix.py` against the pool Services (runbook §4) |
| startup identity check against a real snapshot | no snapshot; the gate is unit-tested against fixtures (`ml/tests/test_dual_model_runtime.py`) | first Pod boot logs `refusing-to-start` / `identity-verified` (runbook §4) |
| Helm/kustomize apply, RunPod provisioning | no cluster / Pod credential | runbook §3 |
| ladder signatures (security → legal → educational → release) for each candidate | four distinct human reviewers; tooling cannot advance a rung | `ml/scripts/acquire_base_model.py approve …` per reviewer host |
| real-data scorecard + rollback target for the `aivo-tutor` / `aivo-reasoner` bindings | needs the above | `POST /internal/deployments` ladder (ADR 0018 invariants) |

No model was signed or approved, and no approved-model evidence was modified
or removed by this branch.
