# CC-01 — Fresh-Main Evidence Audit and Truth Reconciliation — verification

- **Mission:** CC-01 (no production code changes; audit + truth reconciliation only)
- **Base SHA audited:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` (== `origin/main` head at program start)
- **Branch:** `claude/implement-prompts-2uba3c` (no commits made by this mission; orchestrator commits)
- **Program UTC start:** 2026-09-01T19:55:22Z · **CC-01 UTC start:** 2026-09-01T20:01:40Z · **CC-01 UTC end:** 2026-09-01T20:30:41Z
- **Toolchain:** node v22.22.2, pnpm 10.26.1, python 3.11, torch 2.14 (CPU), pytest, ruff 0.15.8, mypy 1.19.1, kustomize/helm/kubeconform from `/root/.local/bin`
- **Environment truth:** no GPU, no RunPod/registry/object-store credentials, no docker, no Kubernetes cluster; local PostgreSQL 16 available (not needed by this audit).

## 1. Dirty-tree statement (read this first)

The working tree was **clean at 20:01:40Z** (`git status --short` empty) and stayed clean through the
first full suite run (20:02:31Z–20:02:58Z, status captured empty at start, after model-serving and after ml).
From ~20:15Z other missions (CC-04, CC-05, CC-06, CC-07, CC-08, CC-09, CC-11, …) began editing the same
tree concurrently. **Every finding in this bundle was read at the base SHA with `git show 1118c73…:<path>`;
line numbers are base line numbers.** No working-tree file edited by another mission was used as evidence,
and none of their work is certified here (that is CC-37's job). Dirty paths observed at CC-01 end
(excluding CC-01's own files): 90 — e.g. `services/model-serving-svc/src/model_serving_svc/routes/invoke.py`,
`apps/web/src/server/brain/llm.ts`, `ml/src/aivo_ml/evals/*`, `infra/k8s/base/model-serving-networkpolicy.yaml` (deleted),
`docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json` (modified by another mission; CC-01 did not touch it).

## 2. Commands run (exact) and results

| # | command (cwd) | result | tree state |
|---|---|---|---|
| 1 | `node scripts/ci/check-model-program-truth.mjs` (repo root) | **PASS: total=0**, self-test passed | clean base tree, 20:02:31Z |
| 2 | `node scripts/ci/check-model-program-truth.mjs --self-test` | self-test PASS (16 cases) | clean |
| 3 | `cd packages/aivo-intelligence-contracts && npx vitest run` | **12 files, 213 passed, 0 failed, 0 skipped** (2.26s) | clean |
| 4 | `cd services/model-serving-svc && python -m pytest -q -p no:cacheprovider` | **140 passed, 38 skipped, 0 failed** (3.55s) | clean |
| 5 | `cd ml && python -m pytest tests -q -x -p no:cacheprovider` | **459 passed, 0 failed, 0 skipped** (17.48s) | clean |
| 6 | `cd services/model-serving-svc && python -m pytest -q tests/test_config_validator.py tests/test_redteam_contracts.py tests/test_egress.py tests/test_internal_context.py tests/test_serving_isolation.py` | 110 passed (32 + 23 + 6 + 14 + 35) | clean (status `0` right after) |
| 7 | `cd services/model-serving-svc && PYTHONPATH=src python -m model_serving_svc.config_validator --self-test` | self-test PASS: every planted violation detected, control clean | clean |
| 8 | `cd packages/aivo-intelligence-contracts && npx vitest run src/redteam-foundation.test.ts` | 18 passed | clean |
| 9 | `PATH=/root/.local/bin:$PATH kustomize build infra/k8s/overlays/hetzner` | **FAILS**: accumulating resources from '../../base' — no kustomization.yaml in infra/k8s/base (proof for P1-NETPOLICY-ORPHAN / P2-KUSTOMIZE-RENDER-GATE) | infra untouched at that time |
| 10 | `helm template test infra/helm/aivo-service --set networkPolicy.enabled=true …` | renders **0** `kind: NetworkPolicy` (proof for P1-HELM-NETPOL-DEAD); `helm template` without image.repository errors by design (deployment.yaml:54) | infra untouched |
| 11 | `node scripts/ci/check-model-program-truth.mjs` after CC-01 edits, in the **shared dirty tree** | FAIL total=1 — `TRUTH-EVIDENCE-MISSING: docs/aivo-model-program/evidence/cc-04/verification.md`, caused by another mission's in-flight edit of `MODEL_PROGRAM_TRUTH.json` (not a CC-01 file) | dirty |
| 12 | `git archive <base> \| tar -x` into scratch, overlay ONLY CC-01's files (`REDTEAM_GAP_LEDGER.json`, `REDTEAM_READINESS_AUDIT.md`, `evidence/cc-01/*.json`), then `node scripts/ci/check-model-program-truth.mjs` there | **PASS: total=0** (isolated-gate exit=0) — CC-01's changes keep the gate green on the base tree | isolated base tree |
| 13 | JSON validity of the four `evidence/cc-01/*.json` + the edited ledger (`python -c json.load`) | valid | — |

ruff / mypy / typecheck / lint: **NOT_APPLICABLE** — CC-01 changed no Python/TypeScript/YAML source (documentation + evidence only).
No `pnpm install`, no `pip install`, no database created, no git state-changing command run.

## 3. Deliverables (all under `docs/aivo-model-program/evidence/cc-01/`)

| file | content |
|---|---|
| `audit-delta.json` | 40 rows: 25 prompt-01 gaps + 5 confirmed holds + **10 NEW gaps**; per row gapId, previous/current status, base evidence (path:line), reachable prohibited outcome, severity, owner, CC-xx dependencies, acceptance criteria, rollback impact, reclassification reason |
| `inference-paths.json` | 28 generation/inference paths from apps/web, apps/mobile, apps/platform-admin and every services/* to hosted or self-hosted runtime (caller file:line, client/SDK, route, governed?, receipts?, budget?, auth, classification) |
| `write-authority-map.json` | 34 authoritative writes into assessment, Brain, mastery, recommendation, adaptive-policy and IEP stores (writer file:line, table/fields, trigger, canonical owner, classification, idempotency, purpose) + field-level summary + model-output→state paths |
| `verification.md` | this file |
| `artifact-digests.json` | sha256 of every file CC-01 created/changed + sha256 of the base blobs CC-01 audited |

Truth files edited (CC-01 owns them for this wave): `docs/aivo-model-program/REDTEAM_GAP_LEDGER.json`
(six `status` values HOLD→FAIL + one prepended evidence string each; JSON shape, key order and all 25 gapIds
preserved — verified programmatically) and `docs/aivo-model-program/REDTEAM_READINESS_AUDIT.md` (appended
§8 "Re-audit at 1118c73"). `MODEL_PROGRAM_TRUTH.json` was **not** edited: every assertion in it was
re-verified true at base, so no truth change was warranted.

## 4. Inventory at the base SHA (what exists, verified at source)

| Path | Base evidence | Verdict |
|---|---|---|
| Assessment | assessment-svc is the sole writer of assessment attempts/evidence/adaptive-profile revisions (`routes/assessments.ts:76`, `routes/learner-baseline.ts:1135`, `services/evidence-ledger.ts:352`, `services/adaptive-profile-writer.ts:361`); web-local `learner_assessments`/`learner_baselines` exist for the self-contained topology | PASS (ownership) — but it also seeds `learner_skill_mastery` (`baseline-finalizer.ts:489-502`) and patches `brain_states.curriculum_alignment` (`curriculum-alignment.ts:198-206`) |
| Brain | brain-svc canonical lifecycle (`routes/brain.py:263,823,1041,1171,1254`; `clone_pipeline.py:725,910`); **8 other writers** (mastery-svc, learning-svc, recommendation-svc, family-svc ×2, assessment-svc, apps/web web-local, learning-svc test-helper) | FAIL (`P1-COMPETING-MASTERY-WRITERS`) |
| Mastery | mastery-svc BKT/DKT (`mastery_store.py`, `dkt.py`, `aggregate.py:83-100`); gradebook_entries + web_skill_masteries written by learning-svc from **client** `masteryUpdates` (`sessions.ts:1174-1434`); tutor-agent model-proposed delta → gradebook (`write-tools.ts:155-184`) | FAIL (`P1-LEARNING-COMPLETE-CLIENT-MASTERY`, `NEW-TUTOR-AGENT-MODEL-WRITES-GRADEBOOK`) |
| Curriculum | curriculum-svc authoritative (ADR 0040/41); brain-svc `curriculum_engine.py` rephrases via hosted LLM and writes `brain_states.curriculum_alignment` (`routes/curriculum.py:92-110`); sync sources ship `modelTrainingUseAllowed=false` (DATA_RIGHTS_PLAN.md:12,40,49) | FAIL for the brain-svc hosted path; training-rights HOLD (correct) |
| Learning | learning-svc deterministic planner is the only decision writer (`adaptive-lesson-planner.ts:380-389`, `selectionMethod='deterministic-scorer'`); shadow ranker writes nothing and has no consumer (`shadow-ranker.ts:51-57`); `adaptive_policy_outcomes` from server-graded outcomes (`lesson-shell.ts:2127-2142`, `packages/lesson-shell/src/score.ts:156`) | PASS (planner authority) |
| Recommendation | recommendation-svc `profile_recommendations_v2` (ADR 0011; models PROPOSE only via `/propose`); legacy `brain_recommendations` writers still live in brain-svc; two effect appliers (recommendation-svc + family-svc) | FAIL (`NEW-DUAL-RECOMMENDATION-EFFECT-APPLIERS`) |
| AI routing (ai-svc) | self-hosted-first `llm_gateway.py:263-319,445-490` → `self_hosted_route.py:359-420`; routing receipts + tenant ledger on LLM paths; `aivo-*` ids never reach litellm; media paths (image/transcribe/STT/TTS) and 6 call sites without tenant_id bypass receipts/budget; `/api/ai/baseline-image` unauthenticated | PASS-with-caveats (`PASS-AI-SVC-NOT-SECOND-GATEWAY` kept; NEW P2 rows) |
| Model serving | single gateway `invoke.py:82-151`; receipt gate `deployments.py:97-139`; egress denylist `egress.py:31-55`; static token only (`invoke.py:71-79`); `internal_context.py` / `request_controls.py` exist but unwired; **0 active traffic bindings** | FAIL (`P0-AUTH-STATIC-TOKEN`, `P2-INVOKE-UNBOUNDED`) on a PASS core |
| Data governance | migration 0214 (13 tables: training_sources, training_use_grants, manifests, shards, reports, approvals, revocations, synthetic_generation_runs, base_model_registry, training_campaigns…); `model_program.py` 25 internal routes; `ml/datasets/licensed-corpus/manifest.json` 35 real public-domain/CC-BY-SA sources with license_ref + reports (contamination/dedup/stats) | PASS (machinery) / HOLD (no production-scale rights-cleared corpus) |
| Training | `ml/src/aivo_ml/training/{config,pretrain,sft,dpo,qlora,quantize,distill,model}.py`, `receipts.py`, `export.py`, `runtime.py`; `APPROVED_BASE_MODELS = {}` (`config.py:32`); toy artifact `ml/artifacts/aivo-educore-v0.1.0` (track-b, corpusDataOrigin=real, stageCeiling=shadow, HMAC-signed receipts, 2×5.68 MB `model.pt` committed) | HOLD (no base approved; toy only) |
| Evaluation | `ml/src/aivo_ml/evals/{suite,runners,scorecard,harness,aivo_ali}.py`; frozen suite edu-eval/1.0.0 (14 categories); generator bug `run_tutor_engine_campaign.py:277-278` vs `model.py:107-127`; scorecard 14× not_run | FAIL (`P1-EVAL-RUNNER-VOID`) / BLOCKED_REAL_ENV for real evals |
| RunPod | `infra/runpod/aivo_runpod/{client,lifecycle,cache_sync,config}.py` (FakeRunPodClient + RunPodSdkClient; API key env only); `infra/runpod/deployments/*.json` imageDigest=null, modelSnapshotDigest=null; `infra/k8s/model-serving/supply-chain-record.json` all attestations null | BLOCKED_REAL_ENV (honest) |
| platform-admin | reads only: `lib/serve-mode/server.ts:56` (ai-svc `/health/llm`), `lib/platform-api/model-readiness.ts`, intel pages; **no generation call sites** (grep) | PASS (no inference path) |
| apps/mobile | **no generation call sites** (grep); talks to the BFF/tutor-svc REST | PASS (no inference path) |

## 5. Explicit rechecks requested by the mission (all at base)

| Item | Result | Evidence |
|---|---|---|
| Static INTERNAL_SERVICE_TOKEN auth | still sole control; library unwired; runbook over-claims | `invoke.py:71-88,210`; `deployments.py:38-46,101,235`; `internal_context.py:335` (no importer); `INFERENCE_SECURITY_RUNBOOK.md:35-42` |
| Direct Anthropic path (apps/web) | present; three caller sites | `llm.ts:199-201`; `orchestrator.ts:167`; `iep/drafter.ts:566,581`; `iep/service.ts:604`; `apps/web/package.json:51` |
| brain-svc provider paths | ungoverned hosted litellm on five learner-bound routes + admin playground | `llm_gateway.py:76`; `routes/curriculum.py:39,124,187`; `routes/analysis.py:55,148`; `routes/pacing.py:32`; `playground.py:103,113` |
| Eval generator bug | confirmed | `run_tutor_engine_campaign.py:277-278`; `training/model.py:107-127`; `scorecard.json` 14× not_run |
| NetworkPolicy / Helm rendering | orphaned + unbuildable overlay; chart renders no NetworkPolicy | commands #9, #10; `infra/k8s/base` (no kustomization); `values.yaml:264-276` |
| JSON Schema refinements | dropped | `ModelDeploymentBinding.schema.json` (no allOf/if/then); `generate-json-schemas.mjs:36`; Zod refines in `schema.ts` binding block (~:503-516) |
| DB checks 0201 / 0215 | none for traffic invariants; 0215 has receipt_status CHECKs only | `0201_model_deployment_bindings.sql:11-25`; `0215_binding_receipt_gate.sql:22-30` |
| Scorecard origin (0176) | no data_origin AND the table gates two decisions | `0176:386-410`; `mastery-svc dkt.py:131-148`; `recommendation-svc monitor-agent.ts:284-294` |
| Tenant media / cache / logging | unauth tenant-spoofable image endpoint; shared cache key without tenant; payload + raw concept logged | `baseline_images.py:103-118,157,168`; `image_generator.py:62-64,186-196`; `speech_buddy/events.py:92-94` |
| Gateway bounds | none in the route; AdmissionController unwired | `invoke.py:85,130-131`; `request_controls.py:154` (no importer) |
| RunPod null digests | all null | `infra/runpod/deployments/aivo-ali-{inference-a,inference-b,training-a100}.json` imageDigest/modelSnapshotDigest = null |
| Base approvals | empty registry | `ml/src/aivo_ml/training/config.py:32,172-176` |
| Corpus releases | toy licensed corpus only; DATASET_RELEASE_RUNBOOK.md:7-9 honest | `ml/datasets/licensed-corpus/manifest.json` (35 sources, data_origin=real, license/provenance); reports/ |
| Artifacts | one toy artifact, signed receipts (unverifiable here), stageCeiling=shadow | `ml/artifacts/aivo-educore-v0.1.0/campaign.json`, `sft/receipt.json` |
| Active bindings | zero traffic bindings anywhere (only validator self-test fixtures mention canary/production) | `git grep '"stage": "(canary|production)"'` at base |

## 6. Status summary

- **PASS (re-verified):** P0-CONFIG-FAILCLOSE, P0-TRUTH-FILE, P0-CI-TRUTH-GATE, P0-CONTRACT-TESTS, P2-DOCS-STALE-CORRECTED, PASS-RECEIPT-GATE, PASS-EGRESS-CODE, PASS-NO-PER-LEARNER-CONTRACT, PASS-AI-SVC-NOT-SECOND-GATEWAY.
- **FAIL (unchanged):** P0-WEB-BRAIN-THIRD-INFERENCE-PATH, P1-NETPOLICY-ORPHAN, P1-HELM-NETPOL-DEAD, P1-JSONSCHEMA-REFINEMENTS-DROPPED, P1-DB-NO-CHECK-CONSTRAINTS, P1-EVAL-RUNNER-VOID, P2-INVOKE-UNBOUNDED, P2-BASELINE-IMAGE-TENANT-SPOOF, P2-SHARED-MEDIA-CACHE, P2-LEARNER-PAYLOAD-IN-LOGS, P2-NO-LARGE-WEIGHTS-GATE, P2-KUSTOMIZE-RENDER-GATE, P2-EGRESS-MONITORING, P2-GATEWAYROUTE-WEAK.
- **HOLD → FAIL (investigation complete, gap proven):** P0-AUTH-STATIC-TOKEN, P1-SCORECARD-TABLE-NO-ORIGIN, P1-COMPETING-MASTERY-WRITERS, P1-LEARNING-COMPLETE-CLIENT-MASTERY, P1-BRAIN-SVC-HOSTED-GATEWAY, P2-GAP-LEDGER-OVERSTATE.
- **NEW FAIL:** NEW-RUNBOOK-OVERCLAIMS-AUTH-AND-BOUNDS (P1), NEW-TUTOR-AGENT-MODEL-WRITES-GRADEBOOK (P1), NEW-DUAL-RECOMMENDATION-EFFECT-APPLIERS (P1), NEW-AI-SVC-MEDIA-PATHS-UNGOVERNED (P2), NEW-SPEECH-EVAL-DIRECT-HOSTED-ASR (P2), NEW-AI-SVC-CALLS-WITHOUT-TENANT-BUDGET (P2), NEW-AI-SVC-STREAM-PATH-UNRECEIPTED (P2, latent), NEW-TORCH-LOAD-PICKLE (P2).
- **NEW HOLD:** NEW-MASTERY-SVC-INPROCESS-DKT (documented, flag-gated exception — decision for CC-08/CC-32), NEW-DUAL-IEP-STORES (parallel stores by design per 0218 — decision for CC-08).
- **BLOCKED_REAL_ENV:** BLOCKED-GPU (real GPU training/qualification, real baseline evaluation, receipt-signature verification, RunPod pod creation, image build/SBOM/signature) — operator commands: `docs/aivo-model-program/RUNPOD_DEPLOYMENT_RUNBOOK.md` §7 and `infra/k8s/model-serving/supply-chain-record.json.verificationCommands`; nothing in this bundle converts them to PASS.
- **No status was upgraded.** Nothing was marked PASS on the strength of docs, fixtures, local fakes, or another mission's in-flight work.
- **Production decision:** HOLD (unchanged).

## 7. Acceptance criteria (prompt CC-01)

| criterion | status | proof |
|---|---|---|
| Every prior gap is supported by current source/test evidence | PASS | `audit-delta.json` rows (25 gaps + 5 holds) each carry base `path:line` evidence; test counts in §2 |
| No status is upgraded from docs, fixtures, or local fakes alone | PASS | `audit-delta.json.counts.statusChanged=16`, all downgrades or NEW; PASS rows re-proven by commands #1–#8 |
| Generation and write-authority maps are complete | PASS (to the limit of static tracing) | `inference-paths.json` (28 paths incl. explicit NONE rows for mobile/platform-admin/11 services with the greps used); `write-authority-map.json` (34 writes; field-level summary) |
| Truth changes only where final-SHA evidence proves the new state | PASS | only `REDTEAM_GAP_LEDGER.json` statuses (6, all proven at base) and an appended re-audit section; `MODEL_PROGRAM_TRUTH.json` untouched; isolated gate run #12 |

## 8. Rollback

Documentation/evidence only: restore `docs/aivo-model-program/REDTEAM_GAP_LEDGER.json` and
`docs/aivo-model-program/REDTEAM_READINESS_AUDIT.md` to `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
(`git show 1118c73…:<path> > <path>`) and delete `docs/aivo-model-program/evidence/cc-01/`. No runtime,
migration, config or data change was made.

## 9. Operator / orchestrator actions

- CC-37: fold the 10 NEW gap rows from `audit-delta.json` into `REDTEAM_GAP_LEDGER.json` (CC-01 was scoped to status reclassification only), reconcile `GAP_LEDGER.md:11` (P2-GAP-LEDGER-OVERSTATE), and fix the runbook over-claims (NEW-RUNBOOK-OVERCLAIMS-AUTH-AND-BOUNDS) or wire the routes (CC-05/CC-10).
- Consider extending `scripts/ci/check-model-program-truth.mjs` DOC_CLAIM_RULES to "refused/enforced in production" phrases tied to a code probe, and to read `GAP_LEDGER.md` / `REDTEAM_GAP_LEDGER.json`.
- Note for the orchestrator: at CC-01 end the shared-tree truth gate fails only on `evidence/cc-04/verification.md` cited by another mission's edit to `MODEL_PROGRAM_TRUTH.json`; it passes on the base tree with CC-01's files (command #12).

## 10. Remaining blockers for the program (unchanged by this audit)

No approved base model; no production-scale rights-cleared corpus; evaluation harness void (CC-04);
static gateway auth (CC-05); ungoverned generation paths in apps/web and brain-svc (CC-06/CC-07);
competing/ client-/model-writable mastery & Brain state (CC-08); unwired network policy, schema/DB
invariants (CC-09); scorecard origin, privacy edges, bounds, weight supply chain (CC-10); all real-environment
gates BLOCKED_REAL_ENV.
