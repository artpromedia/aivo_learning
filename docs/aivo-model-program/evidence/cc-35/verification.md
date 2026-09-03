# CC-35 — Export, Sign, Register Offline, and Run Sustained Shadow Evaluation — verification

| field | value |
| --- | --- |
| Base SHA (audited `origin/main` head) | `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` |
| Working-tree HEAD during this mission | `bf049550ce587d4081319e64fcc3b875d4bb6678` at start, `e0803bb93e7351adee808c3a1db3a6d5076fd19a` at evidence capture (orchestrator commits of other missions; none touched a CC-35 file; no commits made by this mission) |
| Branch | `claude/implement-prompts-2uba3c` |
| UTC window | program start `2026-09-01T19:55:22Z`; this mission `2026-09-02T20:01:52Z` → see `artifact-digests.json.generatedAtUtc` |
| Toolchain | python 3.11.15, pytest 9.0.2 (`python -m pytest`), ruff 0.15.8, mypy 2.3.1 (`python -m mypy --version`), torch 2.14.0+cpu, safetensors 0.8.0, FastAPI 0.141.1 / httpx 0.28.1 / SQLAlchemy 2.0.41, node v22.22.2, PostgreSQL 16 (local, throwaway `aivo_cc35_registry` migrated with the full drizzle journal through 0258) |
| Environment truth | NO GPU, NO RunPod Pod/credential, NO object-store/registry credential, NO hosted-model credential, NO approved base model, NO released production-scale dataset, NO qualified candidate (the only CC-34 scorecard is the toy harness proof: `qualification: FAIL`, mode `toy-harness-proof`), NO receipt key for the committed toy artifact, NO `syft`/`grype`/`cosign`, NO Kubernetes cluster, NO human approvals. Every signing key used here is a synthetic pytest key or a throwaway generated inside the evidence-capture shell and discarded; no key value appears in any file. |

## Overall: BLOCKED_REAL_ENV (mission) · repository-local machinery PASS · promotion HOLD

The export → sign → verify → sync → register (offline, then shadow) → sustained shadow evaluation machinery is implemented, fail-closed, pinned, and proven end to end on a tiny synthetic CPU artifact, a local-directory object store, a fake registry resolver AND the real migrated registry, a loopback candidate runtime and the real routes. **Nothing was exported, registered or shadowed for real**: a `qualification` export from the committed toy artifact is refused with every reason listed (`scorecard-not-passing:FAIL`, `scorecard-mode-not-qualification:toy-harness-proof`, `receipt-not-verifiable-here`), the engineering-proof bundle is `offline`-only by construction, the vulnerability scan is `BLOCKED_REAL_ENV` on every bundle built here, `register` is `BLOCKED_REAL_ENV` without a projected workload identity, and no shadow campaign can exist without a registered candidate. A CPU fixture result is never a PASS for a GPU/production gate; the deterministic planner and every existing path keep authority.

## 1. What was built (each behaviour proven by a named test)

| Behaviour | Code | Proof |
|---|---|---|
| **Bundle builder** — receipt-bound weights (`model.pt` + converted `model.safetensors`, every tensor equal) or a SEPARATE safetensors adapter + immutable base-snapshot ref; tokenizer/processor; model + runtime config (approved posture only: `trust_remote_code=false`, runtime LoRA updates disabled, egress disabled, explicit bounds, loopback); prompt/schema/tool/suite/pack versions; CC-34 scorecard bound to artifact AND receipt digest; licence/attribution bundle; SBOM (labelled file inventory when `syft` is absent); vulnerability record (`BLOCKED_REAL_ENV` when `grype` is absent, `FAIL` on Critical/High); signed in-toto/SLSA provenance; manifest hashing every file; `bundle.sig`; signed export receipt; atomic staging (no partial bundle on refusal); immutable output (re-export refused) | `ml/src/aivo_ml/bundle/bundle_builder.py`, `sbom.py` | `ml/tests/test_bundle_builder.py` (21) |
| **Export only from a completed signed receipt + PASS CC-34 scorecard** — `qualification` mode refuses: no scorecard, non-PASS (`FAIL`/`HOLD`/`BLOCKED_REAL_ENV`), `toy-harness-proof` mode, scorecard for another artifact/receipt, leaking scorecard, missing attribution, missing version pins, unverifiable receipt (key not held), unapproved runtime posture; unsigned/tampered receipts, weights that are not the receipt's, revoked artifacts refused in EVERY mode; `engineering-proof` records every limitation and is `offline`-only | same | `test_qualification_export_*`, `test_unsigned_and_tampered_receipts_are_refused_in_every_mode`, `test_weights_that_are_not_the_receipts_are_refused`, `test_revoked_artifact_is_refused`, `test_unapproved_runtime_posture_is_refused`, `test_scorecard_that_leaks_content_is_refused` |
| **Adapter (track-a) bundles** — separate adapter, base bytes never copied, base ref must be an immutable revision at `approved_for_adaptation`, the receipt's snapshot, not revoked; merged adapters refused | same | `test_adapter_bundle_*`, `test_merged_adapter_is_refused` |
| **Byte-level verifier** used before upload, after sync and at startup — recomputes every file digest, refuses unlisted/special files, path tricks, a rewritten manifest (digest pin + signature + receipt binding all catch it), mutable base/image/version refs, revocations (artifact/bundle/source/base), scorecard drift, `shadow` claimed by editing; signature from another key = FAIL, no key = BLOCKED_REAL_ENV; readiness verdict never PASSes an unscanned bundle | `ml/src/aivo_ml/bundle/verify.py` | `ml/tests/test_bundle_verify_and_sync.py` (22) |
| **Object-store round trip** through the CC-02/03 content-addressed layout (`export-bundles/{model}/{version}/{sha256}/{file}`, write-once, principal-checked) and **cache sync that re-verifies with the bundle digest PINNED** and freezes the entry read-only; a tampered store object or cache copy never becomes/stays an entry; **prior-bundle restoration** after a newer bundle is revoked; the real S3 transport without credentials is `BLOCKED_REAL_ENV` | `ml/src/aivo_ml/bundle/store.py` | `test_upload_sync_and_post_sync_verification_round_trip`, `test_tampered_store_copy_never_becomes_a_cache_entry`, `test_model_cache_corruption_blocks_readiness_and_prior_bundle_restores`, `test_prior_bundle_restoration_after_a_newer_bundle_is_revoked`, `test_real_object_store_without_credentials_is_blocked_never_a_pass` |
| **Pod startup step 15 `bundle_verification`** (receipt is step 16) — bundle re-verified from bytes with the pin + revocation list; attribution env (`AIVO_SERVED_MODEL_DIGEST/BUNDLE_DIGEST/MODEL_VERSION`, served model name/version) bound to the bundle; egress disabled, LoRA updates disabled, output bound set; drift/tamper/revocation/unreadable list = FAIL; unscanned = blocked; `--require-bundle`/`AIVO_REQUIRE_RUNTIME_BUNDLE=1` makes absence a FAIL; deployment receipt carries the bundle record; CLI flags | `ml/runtime/startup_validation.py` | `ml/tests/test_bundle_runtime.py` (25); existing `test_startup_weight_tamper.py` + `test_runtime_and_runpod.py` + `test_startup_gate_deploy_wiring.py` (78) unchanged and passing |
| **vLLM posture** — `AIVO_SERVED_BUNDLE_DIGEST`/`MODEL_ID`/`MODEL_VERSION`/`AIVO_DEPLOYMENT_ID` pins, `AIVO_RUNTIME_LORA_UPDATES_DISABLED=1`, `AIVO_MAX_MODEL_LEN`/`AIVO_MAX_NUM_SEQS` bounds; refuses an unpinned bundle digest, attribution without a version, a served-name mismatch, LoRA updates or egress re-enabled | `ml/runtime/vllm_config.py` | `test_vllm_posture_*` |
| **Version attribution on every response** — `RuntimeAttribution` from the pinned env; `normalize_runtime_response`/`invoke_runtime` stamp model/version/artifact/bundle/deployment + routing receipt; a result naming another artifact is refused, a partial identity is never stamped; the CPU runtime loads a v2 bundle through the same verifier and attributes every result | `ml/runtime/adapter.py`, `ml/src/aivo_ml/export.py` (`load_bundle` verifies EVERY listed file, v2 delegates to the verifier, digest pin) | `test_adapter_attributes_every_response_from_the_pinned_environment`, `test_adapter_refuses_to_relabel_*`, `test_cpu_runtime_*`; existing `test_export_runtime.py` (6) unchanged |
| **CLI** `build / verify / sync / restore / registration / register`, exit codes 0 PASS · 1 FAIL · 2 BLOCKED_REAL_ENV with the operator command | `ml/scripts/export_bundle.py` | `ml/tests/test_bundle_cli.py` (4); `evidence/cc-35/export-dry-run/*` |
| **Registration through the EXISTING gate feeder** (`aivo_ml.promotion.build_candidate_registration`): `offline` first; `shadow` only when the SIGNED manifest names it (qualification PASS) with PASS offline-gate rows (pre-upload + post-sync verification, signature, scorecard, vulnerability scan, attribution); canary/production structurally absent; `register` POSTs under a projected workload identity only (static token outside production only) | `ml/src/aivo_ml/bundle/registration.py`, CLI | `test_build_verify_sync_restore_and_registration_flow`; DB-backed `test_shadow_evaluation_registry.py` registers offline→shadow through `POST /internal/deployments` (receipt gate, ladder, `binding.register` scope, rollback target) |
| **Shadow evaluation controller** — declared campaign (candidate deployment/artifact/bundle/version, rollback target, sample target, max duration, `ShadowStopPolicy`, allowed purposes, declared tutors/slices, isolation canaries, safety markers, optional unit cost); minimized context (consent, `model-evaluation` purpose, OPAQUE tenant hash, closed labels, reference ids, schema, serving attribution; identity keys refused); closed-vocabulary metrics for quality (proxy), safety, schema/tool validity, latency, fallback, cost (USD only when declared), cross-tenant isolation, retrieval grounding, coverage, disagreement; redacted records (digests + buckets + labels, content-key scan on every write and restore); admission refusals (stopped, kill switch, binding unverifiable/inactive, revoked, consent, purpose, candidate served the learner, duration, sample target); automatic stop triggers; idempotent stop, never restarts; JSONL ledger restart-safe; process registry (one running campaign per model) | `services/model-serving-svc/src/model_serving_svc/shadow_compare.py`, `rollout.py` (`SHADOW_METRICS`, `SHADOW_STOP_TRIGGERS`, `ShadowStopPolicy`, `evaluate_shadow_stop`) | `services/model-serving-svc/tests/test_shadow_compare.py` (30) |
| **Routes** — `POST /internal/shadow-evaluations` (`binding.register`; candidate verified from registry rows: active `shadow`, `verified` receipt, exact digest/version, rollback target same model + verified; 503 without a registry; 409 when a campaign runs), `GET …/{id}` (`read`), `POST …/{id}/stop` (`kill-switch`; `manual_stop` / `candidate_revoked`, reason required), `POST /v1/{model}/shadow-compare` (`invoke`; the ONLY shadow-traffic entry; same admission bounds as `/invoke`; candidate runtime via `AIVO_MODEL_SHADOW_RUNTIME_<MODEL>_URL` under the egress policy; answers a receipt — no `output`/`text` ever) | `routes/shadow_evaluation.py`, `main.py` (router include) | `tests/test_shadow_evaluation_routes.py` (27, local fakes) + `tests/test_shadow_evaluation_registry.py` (2, real registry) |
| **Proofs with local fakes**: kill switch (env lever, `AIVO_SHADOW_KILL_SWITCH`, and the registry-backed `POST /internal/kill-switch`) → refused + stopped; rollback (`POST /internal/deployments/{id}/rollback` and a fake deactivation) → refused + stopped and the rolled-back candidate cannot start a campaign; artifact/source revocation (`candidate_revoked` stop; revocation lists in the verifier/startup gate/cache sync); model-cache corruption (refused, purged, restored); runtime restart (counters + stop state restored from the ledger through the routes); prior-bundle restoration; attribution drift from the candidate runtime → stopped | above | named tests in both route suites + `test_bundle_verify_and_sync.py` |
| **ai-svc fan-out hook** (additive, default OFF): `shadow_context` (consent + purpose gate, HMAC tenant boundary under `AIVO_SHADOW_TENANT_HASH_SECRET`, minimized attribution), `fan_out_shadow` (allowlisted models only, workload identity or non-production static token, never raises, drops any `output`/`text` from the receipt, counters) — NOT yet wired into `llm_gateway.py` (outside this mission's write set; exact snippet in `orchestratorActions`) | `services/ai-svc/src/ai_svc/services/self_hosted_route.py` | `services/ai-svc/tests/test_self_hosted_shadow_fanout.py` (6) |
| **Runbook** §7–§9: export/sign/verify/sync, register offline→shadow, sustained shadow evaluation (routes, metrics, retention, stop conditions, operator commands, what is and is not proven) | `docs/aivo-model-program/SHADOW_CANARY_RUNBOOK.md` | `node scripts/ci/check-model-program-truth.mjs` PASS (no binding claim) |

## 2. Commands run (exact) and results

| command | passed | failed | skipped | notes |
|---|---|---|---|---|
| `cd ml && python -m pytest tests/test_bundle_builder.py tests/test_bundle_verify_and_sync.py tests/test_bundle_runtime.py tests/test_bundle_cli.py -q` | **72** | 0 | 0 | the four CC-35 suites (builder 21, verify+sync 22, runtime 25, CLI 4) |
| `cd ml && python -m pytest tests/test_export_runtime.py tests/test_runtime_and_runpod.py tests/test_startup_weight_tamper.py tests/test_startup_gate_deploy_wiring.py -q` | **84** | 0 | 0 | pre-existing suites over the files this mission extended (6 + 78) |
| `cd ml && python -m pytest tests -q` (full, first run) | 2300 | 1 | 0 | 977 s. The one failure was CAUSED by this mission (F8): `test_bakeoff_plan.py::test_operator_steps_are_executable_as_written` pins the exact vLLM env of a base-snapshot serve and `vllm_config.to_env()` had gained three unconditional keys. Fixed (bundle-only `bundle_env()`), then: |
| `cd ml && python -m pytest tests/test_bakeoff_plan.py tests/test_bundle_runtime.py tests/test_runtime_and_runpod.py tests/test_startup_weight_tamper.py tests/test_startup_gate_deploy_wiring.py tests/test_bundle_builder.py tests/test_bundle_cli.py -q` (every `vllm_config` consumer + the CC-35 suites, after the fix) | **157** | 0 | 0 | |
| `cd ml && python -m pytest tests -q` (full, re-run after the fix) | **2301** | 0 | 0 | 932 s; the whole `ml/tests` tree including every other mission's suites |
| `ruff check ml` | pass | — | — | whole `ml/` tree clean |
| `ruff format --check <every touched ml file>` | pass | — | — | 16 files already formatted |
| `cd ml && python -m mypy` | pass | — | — | `Success: no issues found in 165 source files` (`src` + `runtime`) |
| `cd services/model-serving-svc && DATABASE_URL=postgres://…/aivo_cc35_registry python -m pytest -q` (full, real registry) | **752** | 0 | 0 | 76 s; includes the 59 CC-35 tests (30 + 27 + 2) and the whole pre-existing service suite (e2e included) |
| `cd services/model-serving-svc && env -u DATABASE_URL python -m pytest tests/test_shadow_compare.py tests/test_shadow_evaluation_routes.py -q` | **57** | 0 | 0 | DB-free: fake resolver + loopback candidate |
| `cd services/model-serving-svc && env -u DATABASE_URL python -m pytest -q` (full, no registry — the CI `python-validate` posture) | **630** | 0 | 122 | the DB-gated suites skip with their printed reason; the CC-35 registry suite is among them |
| `cd services/model-serving-svc && ruff check src tests && python -m mypy` | pass | — | — | `Success: no issues found in 27 source files`; touched files `ruff format --check` clean |
| `cd services/ai-svc && python -m pytest tests/test_self_hosted_shadow_fanout.py tests/test_self_hosted_route.py tests/test_self_hosted_workload_identity.py -q` | **35** | 0 | 0 | bounded: the touched module's suites |
| `cd services/ai-svc && ruff check src/ai_svc/services/self_hosted_route.py && python -m mypy` | pass | — | — | `Success: no issues found in 99 source files` |
| `node scripts/ci/check-model-program-truth.mjs --quiet` | pass | — | — | `PASS: total=0` after the runbook extension (no binding claims) |
| `psql … CREATE DATABASE aivo_cc35_registry` + `DATABASE_URL=… pnpm --filter @aivo/db run db:migrate` | pass | — | — | 259 journaled migrations applied (through `0258_model_serving_shared_state`); left in place for the certifier (`DROP DATABASE aivo_cc35_registry` to remove) |
| `export-dry-run` (16 CLI invocations, §3) | — | — | — | every exit code as expected (`1` refused, `2` BLOCKED_REAL_ENV, `0` offline payload) |

## 3. Export dry run on the toy artifact (`evidence/cc-35/export-dry-run/`)

All against `ml/artifacts/aivo-educore-v0.1.0` (CC-04's toy CPU artifact, receipt signed 2026-08-12 with a key this environment does not hold) and the CC-34 toy scorecard (`qualification: FAIL`, mode `toy-harness-proof`):

| # | command (abridged) | outcome | what it proves |
|---|---|---|---|
| 01 | `build --mode qualification` on the COMMITTED artifact, no key | **refused** (exit 1): `scorecard-not-passing:FAIL`, `scorecard-mode-not-qualification:toy-harness-proof`, `receipt-not-verifiable-here` | a real export from this environment is impossible and says exactly why |
| 02 | `build --mode engineering-proof` on the committed artifact, no key | completed, `offline`-only, `proofLimitations` = `receipt:verification-key-unavailable`, `scorecard-FAIL`, attribution/versions missing, scan blocked, provenance unsigned | the builder runs; nothing is upgraded to PASS |
| 03 | `verify` of 02 | **FAIL** `bundle-unsigned:BLOCKED_REAL_ENV` (+ blocked receipt key / scan) | an unsigned bundle never verifies |
| 04 | `build --mode engineering-proof` on a COPY re-signed with a throwaway key (generated and discarded in the capture shell), versions + attribution supplied | completed, signed, `offline`-only; limitations = `scorecard-FAIL`, `vulnerability-scan:BLOCKED_REAL_ENV`; `bundleDigest sha256:7143a735…` | the full deliverable shape (05-*: manifest, signature, labelled file-inventory SBOM, vulnerability record, signed provenance) |
| 06 | `verify --expected-digest` pre-upload | BLOCKED_REAL_ENV (issues `[]`, blocked `vulnerability-scan`) | verified from bytes; only the scan is missing |
| 07 | `sync --local-store-root … --cache-dir …` | upload PASS (content-addressed keys, locator written); cache sync `blocked_real_env` with post-sync verification issues `[]` | verify again after store/cache sync with the digest pinned |
| 08 | one byte appended to the cache copy's `model.safetensors`, `verify` | **FAIL** `bundle-file-tampered:model.safetensors`, `safetensors-trailing-bytes` | cache corruption blocks readiness |
| 09–10 | `restore --locator` then `verify` | entry purged and re-materialised from the store; verifies again (scan still blocked) | prior-bundle restoration path |
| 11 | `verify --revocations` (artifact digest revoked) | **FAIL** `revoked:artifact:sha256:9bd3b1c7…` | revocation blocks readiness |
| 12 | `verify --expected-digest sha256:000…` | **FAIL** `bundle-digest-drift` | digest drift blocks readiness |
| 13 | `registration --stage offline --post-sync-verification …` | PASS payload (through `build_candidate_registration`; gate rows recorded honestly: verifications BLOCKED_REAL_ENV, signature PASS, scorecard FAIL, scan BLOCKED_REAL_ENV, attribution PASS) | offline registration payload |
| 14 | `registration --stage shadow` | **FAIL** `stage-not-registrable-for-bundle:shadow: the signed manifest names ['offline']` | shadow is structurally unreachable from an engineering proof |
| 15 | `register --gateway-url https://…` with no workload identity | **BLOCKED_REAL_ENV** with the operator command (`--token-file /var/run/secrets/aivo/model-serving-binding-register/token`) | no static secret, no real registry |
| 16 | `build --mode qualification` on the re-signed copy + toy scorecard | **refused**: `scorecard-not-passing:FAIL`, `scorecard-mode-not-qualification:toy-harness-proof` | even with a verifiable receipt the toy scorecard cannot qualify-export |

`evidence/cc-35/shadow-evaluation/` holds a FIXTURE campaign transcript run through the real routes (fake registry rows, loopback candidate, synthetic served outputs): declare → 5 recorded comparisons (metrics: 1 safety flag, 1 invalid tool call, grounded/uncited, coverage `nova`/`sage`, disagreement `major`, cost tokens-only) → a consent-less request refused before any runtime call → kill switch refusal that STOPS the campaign → replica restart restoring identical counters and the stop state from the ledger. The ledger file carries digests and labels only (asserted: no served/candidate text, no request id). It measures no real candidate.

## 4. Acceptance criteria (verbatim) → status

| criterion | status | proof |
|---|---|---|
| Runtime serves only a verified immutable bundle through the governed gateway. | **PASS (repository-local; real deployment BLOCKED_REAL_ENV)** | startup step 15 withholds readiness on any tamper/drift/revocation/posture mismatch and on an unscanned bundle (`test_bundle_runtime.py`); the CPU runtime loads only through the same verifier (`test_cpu_runtime_*`); vLLM posture pins the bundle and refuses LoRA updates/egress (`test_vllm_posture_*`); the only shadow-traffic entry is the gateway's `/v1/{model}/shadow-compare` under the egress policy (`test_no_direct_runtime_and_egress_policy_hold_for_the_candidate`). Not proven: a real Pod, a real vLLM process, the infra wiring of `--bundle-dir/--bundle-digest` (orchestrator action). |
| Shadow has zero learner-impact authority and no official-state writes. | **PASS (structural, proven on fakes)** | the compare route answers receipts only (`test_compare_records_a_receipt_and_never_returns_the_candidate_output`); the ledger refuses content on write and restore; `learnerStateWrites: 0` is structural; `shadow_compare.py` imports no Brain/mastery/planner writer; ai-svc drops `output`/`text` defensively (`test_fan_out_posts_to_the_gateway_and_returns_a_content_free_receipt`); consent/purpose refusals precede any runtime call. |
| Every response identifies model/version/artifact/routing receipt. | **PASS (repository-local)** | `adapter.RuntimeAttribution` stamps model/version/artifact/bundle/deployment + routing receipt on every normalized result and refuses drift; the CPU runtime returns modelId/modelVersion/artifactDigest/bundleDigest; shadow receipts name campaign, candidate deployment, artifact and bundle digests; the existing `/invoke` attribution is unchanged. |
| Sustained shadow evidence meets declared gates or promotion remains HOLD. | **HOLD** | no candidate is registered or shadowed for real; the fixture campaign is labelled evidence of the mechanism only. Promotion stays `HOLD`; `MODEL_PROGRAM_TRUTH.json` is unchanged (`servingPlaneStatus.shadowRunning: false` remains true). |

## 5. Findings / root causes

| id | finding | severity | evidence | resolution |
|---|---|---|---|---|
| F1 | The existing `/v1/{model}/shadow-invoke` (GL-A8-5) returns the shadow candidate's raw `output` to the caller in its `shadow` block — diagnostic by design, but a caller could log or reuse it | P2 | `services/model-serving-svc/src/model_serving_svc/routes/invoke.py:339-347` | out of this mission's write set; the new `/shadow-compare` path returns receipts only and is the route the runbook names; owner follow-up recorded in `open-blockers` snippet |
| F2 | `model_deployment_bindings` has no bundle-digest column; the registry binds the ARTIFACT digest only, so the bundle identity is carried by the registration payload (`bundleDigest`, ignored by the registry) and by the shadow campaign declaration (verified at every comparison against the candidate runtime's attribution) | P2 | `services/model-serving-svc/src/model_serving_svc/contracts.py`, `routes/deployments.py` | recorded; a contract/migration change is a contracts-owner decision (no migration number is assigned to CC-35) |
| F3 | The scorecard authority accepts only the CC-04 `ModelScorecard` document shape; a CC-34 `full-evaluation-scorecard/1` cannot be passed as `scorecardDocument` at shadow, so the bundle carries the CC-34 scorecard (bound by digest) and the registry stores the ref only | P2 | `scorecard_authority.py::evaluate_registration` | recorded for the CC-10/CC-34 owners; below traffic the document is optional today |
| F4 | The toy artifact's `model.pt` uses tied embeddings (shared storage); a naive safetensors conversion fails (`RuntimeError`) — fixed by cloning tensors before `save_file`; the test asserts every converted tensor equals the checkpoint's | P3 | `bundle_builder._convert_to_safetensors` | fixed; `test_safetensors_conversion_carries_every_tensor` |
| F5 | `syft`, `grype`, `cosign` are not installed: the SBOM is a labelled file inventory and the vulnerability record is `BLOCKED_REAL_ENV` on every bundle built here; readiness therefore stays withheld by design | env | `evidence/cc-35/export-dry-run/05-vulnerability-record.json` | operator commands recorded in the records and the runbook |
| F6 | `infra/k8s/model-serving/inference-replicas.yaml` does not pass `--bundle-dir/--bundle-digest/--served-model-version` (the checked-in replicas serve a base snapshot); step 15 reports `not_applicable` there | P2 | `ml/runtime/startup_validation.py`, `infra/k8s/model-serving/inference-replicas.yaml:105-121` | infra-owner delta in `orchestratorActions`; `AIVO_REQUIRE_RUNTIME_BUNDLE=1` makes absence a FAIL once a bundle is deployed |
| F8 | `vllm_config.to_env()` first gained `AIVO_RUNTIME_LORA_UPDATES_DISABLED`, `AIVO_MAX_MODEL_LEN`, `AIVO_MAX_NUM_SEQS` unconditionally; CC-29's bakeoff plan (`aivo_ml/acquisition/bakeoff_plan.py:705-720`) mirrors the base-snapshot serve env byte for byte and its test caught the drift | P2 (self-inflicted, fixed) | first full-suite run: 1 failed | the CC-35 pins now live in `bundle_env()` and are emitted only when a bundle digest is declared; `AIVO_RUNTIME_LORA_UPDATES_DISABLED` is a violation only when explicitly falsy or missing on a bundle serve; bakeoff + runtime + bundle suites green (157) |
| F7 | The ai-svc fan-out hook is additive and tested but not invoked by `llm_gateway.py` (outside this mission's write set); the default is OFF so behaviour is unchanged | P2 | `services/ai-svc/src/ai_svc/services/llm_gateway.py:315-340, 490-510` | exact wiring snippet in `orchestratorActions` |

## 6. Rollback

- Code: the mission is additive. Revert `ml/src/aivo_ml/bundle/`, `ml/scripts/export_bundle.py`, the four `ml/tests/test_bundle_*.py` + `ml/tests/fixtures/bundle_testkit.py`, `services/model-serving-svc/src/model_serving_svc/shadow_compare.py`, `routes/shadow_evaluation.py`, the three `tests/test_shadow_*.py`, `services/ai-svc/tests/test_self_hosted_shadow_fanout.py`; revert the one-word docstring edit in `ml/runtime/__init__.py` ("16-step"); drop the CC-35 blocks from `ml/src/aivo_ml/export.py` (`load_bundle` v2 branch + `BUNDLE_FORMAT_V2`), `ml/runtime/{startup_validation,vllm_config,adapter}.py` (the `bundle_verification` step + inputs/flags, the attribution fields/env, `RuntimeAttribution`), `rollout.py` (the `SHADOW_*`/`ShadowStopPolicy`/`evaluate_shadow_stop` block), `main.py` (one `include_router` line), `self_hosted_route.py` (the `# ── CC-35` block + the two counter-reset lines), and the delimited `<!-- CC-35 … -->` section of `SHADOW_CANARY_RUNBOOK.md`. No migration, no data change, no traffic change.
- Runtime: a deployment that never passes `--bundle-dir` is unaffected (step 15 = `not_applicable`); a shadow campaign is stopped with `POST /internal/shadow-evaluations/{id}/stop` or by the model kill switch; `AIVO_SHADOW_FANOUT` defaults to off.
- Database: none (no migration). `DROP DATABASE aivo_cc35_registry` removes the throwaway registry.

## 7. Operator actions — every one BLOCKED_REAL_ENV or HOLD here

1. **Qualified candidate** (CC-34 `qualification: PASS` in `mode: qualification` on a CUDA host with the pinned image; CC-29 approved base; released datasets) — HOLD upstream.
2. **Receipt key on the export host**: `export AIVO_TRAINING_RECEIPT_KEY_V<N>=…` then `python ml/scripts/export_bundle.py build --run-dir <artifact> --out <bundle> --mode qualification --scorecard <scorecard.json> --attribution-dir <dir> --versions <versions.json> --runtime vllm --image-digest sha256:<pinned> --snapshot-dir /models/<entry> --served-model-name aivo-educore`.
3. **Full SBOM + vulnerability scan**: install `syft`/`grype` on the export host (or run `syft dir:<bundle> -o cyclonedx-json > <bundle>/sbom.json` and `grype sbom:<bundle>/sbom.json -o json --fail-on high > <bundle>/vulnerability.json` before signing).
4. **Object store**: `gh secret set AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY/_SECRET_KEY` (training identity) and `AIVO_MODEL_OBJECT_STORE_ACCESS_KEY/_SECRET_KEY` (serving identity), then `python ml/scripts/export_bundle.py sync --bundle <bundle> --cache-dir /models/<entry> --bucket <bucket> --endpoint-url <url>`.
5. **Pod wiring**: add `--bundle-dir=/models/<entry> --bundle-digest=$(AIVO_SERVED_BUNDLE_DIGEST) --served-model-version=$(AIVO_SERVED_MODEL_VERSION) --revocation-list=/etc/aivo/revocations.json --require-bundle` to both `startup_validation` init containers and set `AIVO_SERVED_BUNDLE_DIGEST`/`AIVO_SERVED_MODEL_VERSION`/`AIVO_RUNTIME_LORA_UPDATES_DISABLED=1` on the runtime container (`infra/k8s/model-serving/inference-replicas.yaml`, infra owner).
6. **Register**: `python ml/scripts/export_bundle.py registration --bundle <bundle> --stage offline … --out payload.json` then `register --payload payload.json --gateway-url https://<gateway>/api/model-serving --token-file <projected model-serving:binding.register token>`; repeat at `shadow` with `--rollback-deployment-id <prior shadow binding>` once the manifest names it.
7. **Shadow campaign**: `POST /internal/shadow-evaluations` (declared sample target/duration/stop policy/canaries), `AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL=<in-cluster candidate>`, `AIVO_SHADOW_LEDGER_DIR=<persistent volume>`, ai-svc `AIVO_SHADOW_FANOUT=on AIVO_SHADOW_FANOUT_MODELS=aivo-educore AIVO_SHADOW_TENANT_HASH_SECRET=<server-side>` after the `llm_gateway.py` wiring lands.
8. **Human release authority** decides promotion beyond shadow; nothing here can.

## 8. Remaining HOLD / BLOCKED_REAL_ENV

- Real export/sign of a qualified candidate: BLOCKED_REAL_ENV (no qualified candidate, no receipt key, no scanner).
- Real object-store sync and cache restore: BLOCKED_REAL_ENV (no credentials).
- Real registration at offline/shadow: BLOCKED_REAL_ENV (no registry deployment, no workload identity); proven against the local migrated registry only.
- Real vLLM Pod startup with a bundle: BLOCKED_REAL_ENV (no GPU, no image, no infra wiring).
- Sustained shadow run and its gates: HOLD (no candidate); promotion HOLD.
- `llm_gateway.py` fan-out wiring, `/shadow-invoke` output exposure, bundle-digest binding column, CC-34 scorecard shape at the authority: owner follow-ups (orchestratorActions).

## 9. Re-verification (2026-09-03, relaunched implementer session)

The 2026-09-02 report transmission did not complete; the orchestrator committed the mission as
`5fd4d01a7b24b5cb5561dba5c650965d6a621aa4` (2026-09-03T01:28:50Z) and relaunched the implementer,
which re-verified the committed work against HEAD `5fd4d01` with zero code changes:

- **Digest integrity:** all 50 file digests in `artifact-digests.json` recomputed — 50/50 match
  the committed tree byte for byte, no drift, no missing file (before this section was appended;
  after it, only this file's digest was refreshed and `reverifiedAtUtc`/`reverifiedAtHead` stamped).
- **Wiring spot-checks:** `main.py` includes the shadow router; `rollout.py` carries
  `SHADOW_METRICS`/`SHADOW_STOP_TRIGGERS`/`ShadowStopPolicy`; `startup_validation.py` step 15 +
  `--require-bundle`/`AIVO_REQUIRE_RUNTIME_BUNDLE`; `export.py` `BUNDLE_FORMAT_V2`; every test
  named in §4 exists at the cited files.
- **Environment note:** the local PostgreSQL cluster was found stopped and restarted with
  `pg_ctlcluster 16 main start`; the throwaway registry `aivo_cc35_registry` (full drizzle
  journal applied) is still in place for the certifier (`DROP DATABASE aivo_cc35_registry` to remove).

| command (2026-09-03 re-run) | passed | failed | skipped | notes |
|---|---|---|---|---|
| `cd ml && python -m pytest tests -q` (full) | **2301** | 0 | 0 | 1181 s (shared CPUs with concurrent missions) |
| `cd services/model-serving-svc && DATABASE_URL=postgres://…/aivo_cc35_registry python -m pytest -q` (full, real registry) | **752** | 0 | 0 | 63 s |
| `cd services/model-serving-svc && env -u DATABASE_URL python -m pytest tests/test_shadow_compare.py tests/test_shadow_evaluation_routes.py -q` | **57** | 0 | 0 | DB-free |
| `cd services/ai-svc && python -m pytest tests/test_self_hosted_shadow_fanout.py tests/test_self_hosted_route.py tests/test_self_hosted_workload_identity.py -q` | **35** | 0 | 0 | bounded |
| `ruff check ml services/model-serving-svc services/ai-svc/src/ai_svc/services/self_hosted_route.py` | pass | — | — | All checks passed |
| `ruff format --check` (26 CC-35-touched Python files) | pass | — | — | already formatted |
| `cd ml && python -m mypy` | pass | — | — | 165 source files |
| `cd services/model-serving-svc && python -m mypy` | pass | — | — | 27 source files |
| `cd services/ai-svc && python -m mypy` | pass | — | — | 99 source files |
| `node scripts/ci/check-model-program-truth.mjs --quiet` | pass | — | — | `PASS: total=0` |

Statuses are unchanged: overall BLOCKED_REAL_ENV, repository-local machinery PASS, promotion HOLD.

## 10. Independent-review fixes (2026-09-03, same relaunched session)

The independent reviewer returned FIX_REQUIRED with one P1 and two P2 defects. All three are
fixed in place; nothing else changed.

### 10.1 P1 — a verbose stop reason could leave a stop unpersisted (fixed)

`ShadowEvaluation.stop()` set the in-memory stopped state, then appended the stop record; the
record's `reason` was clamped only at 500 chars while `assert_no_content()` refuses any
non-sha256 string over 200 chars. An operator stop with a 201–500-char reason (including
`trigger: candidate_revoked` — the revocation path) therefore raised `ShadowRefused` AFTER the
state mutation: 500 from the route, no stop record in the ledger, and a replica restart
`restore()`d the campaign as RUNNING — violating "a stopped campaign never restarts".

Fix (`services/model-serving-svc/src/model_serving_svc/shadow_compare.py`):

- `actor` and `reason` are clamped to `MAX_STOP_TEXT_CHARS = 180` — safely below the ledger's
  200-char content scan, so a verbose incident reason can never turn a stop into a refusal;
- **persist-before-publish**: the stop record is appended to the ledger BEFORE the stopped
  state is published. If the ledger cannot take the record (e.g. a disk error), the exception
  propagates with NOTHING published — memory and bytes still agree (campaign running) instead
  of silently diverging until a restart resurrects the campaign.

Tests: `test_shadow_compare.py::test_operator_stop_with_a_verbose_reason_persists_and_survives_restart`
(380-char reason on a JSONL ledger → clamped record persisted exactly once → a fresh
`ShadowEvaluation` over the same bytes is stopped + revoked),
`::test_a_stop_the_ledger_refuses_is_never_published_in_memory_only` (a ledger that fails the
append leaves the campaign running and un-diverged), and at the route level
`test_shadow_evaluation_routes.py::test_stop_with_a_verbose_incident_reason_is_accepted_and_survives_restart`
(300-char reason → 200, `sc.reset_for_tests()` "restart" → snapshot still `stopped` with
`candidate_revoked`, comparisons refused, candidate runtime never called).

### 10.2 P2 — omitted bundleDigest / modelVersion sailed past the drift check (fixed)

`run_shadow_comparison` treated a candidate runtime that OMITS `bundleDigest` as non-drifting
and never checked `modelVersion`. Since the registry binds no bundle digest (F2), this was the
ONLY bundle-identity check in the shadow plane. The check is now strict equality on
artifactDigest AND bundleDigest AND modelVersion against the campaign declaration — a missing
or empty field is drift, never "close enough".

Tests: `test_shadow_compare.py::test_isolation_violation_and_attribution_drift_stop_immediately`
extended with four drifting outputs (bundleDigest deleted, wrong bundleDigest, wrong
modelVersion, modelVersion None);
`test_shadow_evaluation_routes.py::test_attribution_drift_from_the_candidate_runtime_stops_the_campaign`
extended to three loopback runtimes (relabelled bundle, DROPPED bundleDigest, wrong
modelVersion). `test_shadow_evaluation_registry.py`'s loopback candidate now attributes the
REAL registered version (it previously returned a placeholder — caught by the strict check,
which is the fix working as intended).

### 10.3 P2 — posture claimed per-response attribution on non-bundle serves (fixed)

`runtime_posture_report()` unconditionally published `versionAttribution.onEveryResponse: true`
even for a base-snapshot serve where `adapter.attribution_from_env()` returns None and nothing
is stamped. It now reports `onEveryResponse` = full identity pinned (bundle digest AND model id
AND model version AND deployment id) — exactly the condition under which the adapter stamps.
Test: `ml/tests/test_bundle_runtime.py::test_vllm_posture_pins_the_bundle_and_attribution`
asserts True with the full pin, False for a bare base-snapshot config AND for a partial
identity, and cross-checks `adapter.attribution_from_env(bare.to_env()) is None`.

### 10.4 Gates re-run after the fixes

| command | passed | failed | skipped | notes |
|---|---|---|---|---|
| `cd services/model-serving-svc && DATABASE_URL=postgres://…/aivo_cc35_registry python -m pytest -q` (full, real registry) | **755** | 0 | 0 | 51 s; +3 new tests over the pre-fix 752 |
| `cd services/model-serving-svc && env -u DATABASE_URL python -m pytest tests/test_shadow_compare.py tests/test_shadow_evaluation_routes.py -q` | **60** | 0 | 0 | DB-free (was 57) |
| `cd ml && python -m pytest tests/test_bundle_runtime.py tests/test_bundle_builder.py tests/test_bundle_cli.py tests/test_bundle_verify_and_sync.py -q` | **71** | 0 | 0 | all CC-35 ml suites |
| `cd ml && python -m pytest tests/test_runtime_and_runpod.py tests/test_bakeoff_plan.py tests/test_runpod_qualification.py -q` | **180** | 0 | 0 | every other suite touching the vLLM posture |
| `cd ml && python -m pytest tests -q` (full) | **2301** | 0 | 0 | 1125 s; identical count to the pre-fix runs (tests extended in place, none added in ml) |
| `ruff check` + `ruff format --check` (6 touched files) | pass | — | — | clean |
| `cd ml && python -m mypy` / `cd services/model-serving-svc && python -m mypy` | pass | — | — | 165 / 27 source files |
| `node scripts/ci/check-model-program-truth.mjs --quiet` | pass | — | — | `PASS: total=0` |

### 10.5 Files changed by the review fixes

- `services/model-serving-svc/src/model_serving_svc/shadow_compare.py` — §10.1 + §10.2
- `ml/runtime/vllm_config.py` — §10.3
- `services/model-serving-svc/tests/test_shadow_compare.py` — new + extended tests
- `services/model-serving-svc/tests/test_shadow_evaluation_routes.py` — new + extended tests
- `services/model-serving-svc/tests/test_shadow_evaluation_registry.py` — candidate fixture attributes the registered version
- `ml/tests/test_bundle_runtime.py` — both posture states asserted
- `docs/aivo-model-program/SHADOW_CANARY_RUNBOOK.md` — `attribution_drift` wording updated to
  the strict semantics; stop clamp + persist-before-publish noted
- this file + `artifact-digests.json` — refreshed

Statuses are unchanged: overall BLOCKED_REAL_ENV, repository-local machinery PASS, promotion HOLD.
