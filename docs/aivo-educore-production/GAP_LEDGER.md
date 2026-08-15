# AIVO EduCore Open-Weight Production — GAP LEDGER

Base: `3feaa4928fec` (origin/main). Rows close **only by landed, tested code —
never by documentation** (house convention, docs/aivo-model-program/GAP_LEDGER.md).
Status vocabulary: `open` · `in-progress` · `closed(<commit>)` ·
`blocked-external(<what>)`. A row that needs GPUs, humans, lawyers, or money is
`blocked-external` and stays visible; software cannot close it.

## A. Contracts & registry (Phases 1–2)

| ID | Gap | Status |
|---|---|---|
| EP-1 | No TS/Python/JSON-Schema contracts for: BaseModelCandidate, BaseModelSnapshot, BaseModelTerms, BaseModelApproval, BaseModelSecurityReview, BaseModelCompatibilityReport, ModelTrainingRecipe, GpuExecutionProfile, ModelCandidateEvaluation, CandidateBakeOff, CandidateComparisonReport, ModelSelectionDecision, AivoModelLineage, AivoTrainingStageReceipt, AivoEduCoreArtifact, AivoModelCard, AivoQuantizationReport, AivoDeploymentQualification, ModelRoutingPolicy, ModelRoutingReceipt, ModelCapacitySnapshot | closed(this branch) — `packages/aivo-intelligence-contracts/src/educore-production.ts` + schema/fixtures/artifacts + Python twin `model_serving_svc/educore_contracts.py` |
| EP-2 | `base_model_registry` cannot hold immutable revision, tokenizer/config/model-card/license digests, typed license flags, restrictions, expiration, security review, compatibility report, revocation, or decision history | closed(this branch) — migration 0225 + drizzle mirror + down file |
| EP-3 | TrainingReceipt / ModelScorecard / routing receipts have no TS contract twin (Python-only shapes) | closed(this branch) — stage-receipt/lineage/routing-receipt contracts in EP-1 set; existing Python shapes untouched |
| EP-4 | Twin-literal parity has blind spots (source classes, manifest statuses, campaign state tuple order, report kinds unpinned) | closed(this branch) — parity tests extended over generated artifacts |

## B. Acquisition & Track A (Phases 3–4)

| ID | Gap | Status |
|---|---|---|
| EP-5 | No controlled model-acquisition path (allowlist, HTTPS, immutable revision, content-addressed cache, per-file digests, receipts, quotas, no trust_remote_code) | closed(this branch) — `ml/src/aivo_ml/acquisition/` + CLI + tests |
| EP-6 | Track A cannot load any base weights; no architecture adapters; no random-init refusal proof; no tokenizer/architecture-mismatch refusal | closed(this branch) — `ml/src/aivo_ml/adapters/` (qwen/llama/mistral via transformers), `training/track_a.py`, weight-fingerprint proof test on repo-owned tiny safetensors fixture |
| EP-7 | No HF stack in requirements (transformers/peft/safetensors/accelerate) | closed(this branch) — `ml/requirements-adaptation.txt`, separately installed, CPU-compatible |
| EP-8 | Initial candidates not registered; no revision pinning; no official metadata capture | **blocked-external(network egress + human review)** — registration CLI + candidate seed specs land in this branch as `candidate`/`metadata_unverified`; official metadata fetch, digest capture, and every approval require a credentialed operator run; nothing is hardcoded approved |
| EP-9 | EduChat commercial block / Llama custom-license review / Qwen-Mistral approval decisions | blocked-external(legal + human approvers) — registry represents the states; decisions cannot be manufactured in-repo |

## C. Recipes & GPU execution (Phases 5–7)

| ID | Gap | Status |
|---|---|---|
| EP-10 | No versioned recipe registry (9 recipes with allowed members, rights, precision, promotion ceilings) | closed(this branch) — `ml/src/aivo_ml/recipes.py` + contracts + tests |
| EP-11 | No device-plan contract; no CUDA placement; no BF16/FP16/FP32 policy; no seed/telemetry/OOM classification | closed(this branch) — `ml/src/aivo_ml/gpu/device_plan.py` (+ CPU-provable tests; CUDA branches guarded) |
| EP-12 | No FSDP2 path, no distributed checkpointing, no rank-safe resume, no NCCL health checks | closed(this branch) — `ml/src/aivo_ml/gpu/fsdp.py` + `gpu/dist_checkpoint.py`; world_size 1 gloo proof in CI; multi-GPU proof **blocked-external(GPU hardware)** — see EP-33 |
| EP-13 | No GPU profiles (cpu-proof … 4×H200, custom-reviewed) recorded in campaigns/receipts/scorecards | closed(this branch) — `GpuExecutionProfile` contract + profile registry + receipt fields |
| EP-14 | Training Job template: mutable image tag, no GPU resources, no egress NetworkPolicy, PVCs/namespace/secret undefined, no cloud-neutral profiles | closed(this branch) — `infra/k8s/training/` overhaul (Job + PVCs + namespace + NetworkPolicy + per-profile overlays), digest-pin enforcement documented; cluster application blocked-external(cluster access) |

## D. Data, bake-off, campaign, evaluation (Phases 8–11)

| ID | Gap | Status |
|---|---|---|
| EP-15 | Dataset approvals are delegated self-approvals; no named-operator ratification or independent SME review workflow | machinery closed(this branch) — re-review workflow (`ml/scripts/review_queue.py` extension + named-identity ledger states); the reviews themselves blocked-external(humans) |
| EP-16 | No 10,000-trajectory-per-tutor production floor machinery; current 620/tutor | floor gate closed(this branch) — planning-floor validator (explicitly non-sufficient by itself); data production blocked-external(SMEs + generation budget) |
| EP-17 | No FineWeb-Edu-style quality signal with rights-independence guarantee | closed(this branch) — `corpus/edu_quality.py` (classifier-report shape, threshold versioning, rights-state untouched by construction + test) |
| EP-18 | No bias analysis machinery for multilingual/dialect/SpEd/neurodiversity/non-Western/parent-authored material | closed(this branch) — distribution-report extension + blocking report kind |
| EP-19 | No candidate bake-off domain (stage A screen, stage B finalists, hard gates, disqualification, comparison, human selection) | closed(this branch) — DB tables (0225) + service routes + `ml` bake-off runner + contracts; an actual bake-off run blocked-external(GPU + approved bases) |
| EP-20 | Eval runner crashes on real artifacts (`KeyError: (0, -1)`); membership/inversion/poisoning assets unsupplied; all categories `not_run` | closed(this branch) — `run_tutor_engine_campaign.py` generate fixed, eval assets supplied, regression test; a **measured production-scale scorecard** blocked-external(GPU + real artifact) |
| EP-21 | Eval suite has no per-tutor certification categories, no IEP-agent suite, no pedagogy-benchmark integration, and 14 categories vs the 28 the program requires | closed(this branch) — suite v2 (`edu-eval/2.0.0`): 28 categories + 14 per-tutor certs + separate IEP hard-fail suite + benchmark pin contract (evaluation-only assets) |
| EP-22 | Campaign stages don't produce stage receipts (single terminal receipt only); no production bundle export (tokenizer config, chat template, tool schemas, NOTICE, SBOM, signature) | closed(this branch) — `AivoTrainingStageReceipt` + `export.py` bundle v2 |
| EP-23 | No quantization report contract (current int8 report is local-only) | closed(this branch) — `AivoQuantizationReport` + quantize stage wiring |

## E. Serving, routing, ladder, observability (Phases 12–15)

| ID | Gap | Status |
|---|---|---|
| EP-24 | No GPU runtime (vLLM), no verified-bundle GPU loading, no runtime image, no k8s inference manifests, no digest-verifier init container | code+manifests closed(this branch) — `services/model-serving-svc/runtime-vllm/` + `infra/k8s/inference/`; running it blocked-external(GPU + cluster) |
| EP-25 | Gateway does not cross-check runtime-reported artifact digest against the binding (mis-attribution risk) | closed(this branch) — invoke path verifies `output.artifactDigest` == binding digest, 502 on mismatch, tested |
| EP-26 | No rollout-percent/cohort routing at the serving layer; canary-after-production takes 100 % | closed(this branch) — stage-aware selection + rollout columns + deterministic cohort admission at the gateway, tested |
| EP-27 | No routing-policy store (task class × tutor scope × primary/specialist/fallback chain, versioned, sensitive-attribute rejection) | closed(this branch) — 0225 tables + routes + validator rejecting sensitive-attribute predicates + receipts |
| EP-28 | Route receipts lack the program's required fields (task class, family member, rollout cohort, fallback chain, policy version) | closed(this branch) — `ModelRoutingReceipt` contract + ai-svc emission extension |
| EP-29 | No Prometheus metrics in model-serving-svc; no training/inference metric contract; no alert rules | closed(this branch) — `/metrics` + `ModelCapacitySnapshot` + `infra/k8s/inference/alerts.yaml`; live telemetry blocked-external(deployed runtime) |
| EP-30 | Kill switch is env-only (restart required) | closed(this branch) — DB-backed kill flag on bindings + admin route + env override retained, tested |
| EP-31 | Self-hosted completions record 0 tokens/0 cost in budget ledger | closed(this branch) — usage propagated from runtime response |

## F. Admin, security, CI, E2E (Phases 16–19)

| ID | Gap | Status |
|---|---|---|
| EP-32 | `/platform/model-ops/**` does not exist (13 consoles, RBAC, feed modules, guarded confirms, campaign wizard) | closed(this branch) — per `design_handoff_aivo_educore/`; consoles whose backends are not yet deployed render truthful unavailable/not-served states |
| EP-33 | Zero GPU CI lanes; no GPU smoke/qualification/runtime-qualification workflows | workflow definitions closed(this branch) — `gpu-training-smoke.yml`, `gpu-release-qualification.yml`, `gpu-runtime-qualification.yml` (self-hosted GPU label, dispatch/schedule); execution blocked-external(GPU runners) |
| EP-34 | No CODEOWNERS | closed(this branch) — CODEOWNERS covering ml/**, model-serving-svc/**, model-program migrations, registry, deploy workflows, receipt/scorecard code, routing policy |
| EP-35 | `codeql.yml` referenced by security.yml but absent | closed(this branch) — workflow added |
| EP-36 | No tiny safetensors fixture for ordinary CI (Track A tests must not download candidates) | closed(this branch) — `ml/tests/fixtures/tiny-qwen2/` (repo-owned, generated, ~150 KB) |
| EP-37 | No model-artifact/corpus object-storage buckets in IaC | closed(this branch) — terraform module extension; apply blocked-external(infra dispatch) |
| EP-38 | Receipt signing is symmetric HMAC only; no KMS/HSM path; no bundle signing | interface closed(this branch) — signer abstraction with kms backend stub refusing silently-unverifiable claims; production keys blocked-external(KMS provisioning) |
| EP-39 | model-serving-svc + ml runner have no image builds (absent from ci/components.json) | closed(this branch) — Dockerfiles + components.json rows |

## G. Honesty corrections (from audit §4)

| ID | Gap | Status |
|---|---|---|
| EP-40 | `ml/README.md` stale ("nothing trained", "170 tests") | closed(this branch) |
| EP-41 | `campaign.json` "real evaluation" overstatement in shipped artifact | closed(this branch) — correction note added alongside artifact (artifact itself immutable; a correction record, not a rewrite) |
| EP-42 | tutor-agent FINAL_REPORT internal contradiction | closed(this branch) — stale paragraph corrected in place with dated note |
| EP-43 | Helm networkPolicy values are dead config | closed(this branch) — template added (default off, values now render) |
| EP-44 | `model_deployment_bindings` invisible to drizzle schema/parity test | closed(this branch) — schema mirror added |
| EP-45 | Committed `model.pt` binaries in git (will not scale) | policy closed(this branch) — rule 28/29 documented + CI guard refusing >10 MB weight files outside fixtures; existing proof artifact retained with note |
| EP-46 | Placeholder `runtimeImageDigest` in shipped scorecard | closed(this branch) — schema requires digest-or-absent (never placeholder strings) in suite v2 |

## H. Externally blocked program items (cannot be closed by software)

| ID | Item | Blocked on |
|---|---|---|
| EP-X1 | Official candidate metadata capture + digest pinning for Qwen3-8B, Llama-3.1-8B-Instruct, Mistral-7B-Instruct-v0.3, Qwen2.5-Math/Coder-7B, EduChat | network-credentialed operator run of the acquisition CLI |
| EP-X2 | Human base-model approvals (legal, security, terms) | Legal & Compliance + Security reviewers |
| EP-X3 | Independent re-review of 14 tutor datasets under named identities | SME reviewers |
| EP-X4 | 10k+/tutor production trajectories | data program (SMEs, budget) |
| EP-X5 | Any GPU training/eval/serving execution | GPU hardware (4×H100 SXM 80GB recommended; H200 approved alternative; L40S/H100 pilot inference) |
| EP-X6 | Candidate bake-off runs + human model selection | EP-X1..X5 |
| EP-X7 | Production AIVO EduCore campaign + measured scorecard | EP-X6 |
| EP-X8 | Shadow/staging/canary/production evidence | EP-X7 + deployed runtime |
| EP-X9 | KMS/HSM signing keys, GPU node pools, buckets applied | infra dispatch + cloud budget |
| EP-X10 | GitHub branch/environment protection verification | org admin (settings not in-tree) |
| EP-X11 | CC-BY-SA share-alike vs open-weight distribution legal review | counsel |
