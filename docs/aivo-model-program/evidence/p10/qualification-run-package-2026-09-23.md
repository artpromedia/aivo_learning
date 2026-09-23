# Qualification run package — 2026-09-23 — outcome BLOCKED_REAL_ENV

Names and statuses only; no value is ever printed. A preflight never measures: no track can read PASS.

## derivative-training — BLOCKED_REAL_ENV

Bounded QLoRA campaign on the signed 0.2.2 release (aivo-tutor pool adapter)

| input | kind | status | producer |
|---|---|---|---|
| `AIVO_TRAINING_RECEIPT_KEY_V4` | secret | absent | key custodian — policy-active training-receipt key (operator env + RunPod secret store); signs the Pod's receipts |
| `AIVO_TRAINING_RECEIPT_KEY_V2` | secret | absent | key custodian — verify-only version; verifies the 2026-09-11 release signatures only |
| `AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY` | secret | absent | C03 storage owner (aivo-model-training-rw principal) |
| `AIVO_TRAINING_OBJECT_STORE_SECRET_KEY` | secret | absent | C03 storage owner (aivo-model-training-rw principal) |
| `training.releaseStore` | config | present | operator plan (ml/configs/operator/plan.example.json training.releaseStoreBucket/Endpoint) |
| `AIVO_RUNPOD_API_KEY` | secret | absent | account owner (restricted control-plane credential) |
| `AIVO_PRIVATE_EVIDENCE_DIR` | config | absent | operator host (a directory OUTSIDE the repository) |
| `AIVO_EVALUATION_FINGERPRINT_KEY_V1` | secret | absent | evaluation-registry custodian (keys the fingerprint index step A3 screens against) |
| `AIVO_MODEL_PROGRAM_URL` | config | absent | platform ops (model-serving-svc base URL incl. /api/model-serving) — A6 binds the candidate to an evaluation stage |
| `AIVO_MODEL_SERVING_BINDING_REGISTER_TOKEN_FILE` | secret | absent | identity broker (binding.register workload token file) — A6 |
| `AIVO_MODEL_SERVING_READ_TOKEN_FILE` | secret | absent | identity broker (read workload token file) — A6 |
| `AIVO_EVAL_GATEWAY_URL` | config | absent | platform operator (gateway fronting the candidate on an authorised GPU Pod) — A6 evaluate |
| `AIVO_EVAL_GATEWAY_TOKEN` | secret | absent | identity broker (internal-eval workload token; invoke scope; synthetic-only subject) — A6 evaluate |
| `storage.checkpoint-staging.resourceId` | evidence | absent | operator RunPod volume creation (C03) + readback |
| `budget-authority` | authority | absent | account owner + release authority (G4): approved aggregate cap, per-run cap and $/h ceiling for this campaign |
| `adapter-release-authority` | authority | absent | release authority principal (nnamdi@aivolearning.com) signs over configDigest + campaignRequestDigest (C06, G6) |
| `P09-runpod-controller-hardening` | prerequisite | pending | P09 integrator |
| `pod-qualification` | evidence | absent | CC-02 pod qualification on the real Pod for the pinned training image (decision PASS incl. dry-run/smoke/recovery) |

| local check | status | detail |
|---|---|---|
| release.lineage | PASS | release manifest (canonical + bytes), receipt shards/indexes/artifacts, 12 bundle reports, dataset manifest/receipt, record index and the receipt's signed payload digest all chain to aivo_educore_sft/aivo-educore-sft-distill/0.2.2; first release of its family (previousReleaseId None) |
| release.split-counts | PASS | 95 records: 90 train / 5 validation across 2 shards; every record's split and shard agree |
| release.heldout-separation.internal | PASS | train and validation share no record id, source-document group or content hash; the release's own train_eval_leakage and benchmark_holdout_contamination gates measured all 95 records with 0 findings |
| release.heldout-separation.evaluation-suite | HOLD | separation from the pinned evaluation suite (edu-eval/1.0.2 probes) is NOT proven by the release: its contamination firewall ran with registeredIndexScreen='not-applied' (no-registered-evaluation-index-supplied; the registry names no registered fingerprint index yet (no admitted benchmark, no released holdout set)); re-screen the materialized rows against a keyed fingerprint index of the suite (step A3) |
| release.signatures | BLOCKED_REAL_ENV | receipt + 2 approvals are signed under AIVO_TRAINING_RECEIPT_KEY_V2 (AIVO_TRAINING_RECEIPT_KEY_V2: verify-only per the signing policy — historical verification only, never signing); the verification key is not in this environment |
| release.remote-availability | BLOCKED_REAL_ENV | UNPROVEN: this preflight never contacts a store. The shard bytes are not committed (receipt store.kind local, authoritative=false); only the C05 materialize step reading the authoritative store by exact storage key proves availability (step A2). |
| signing-policy.roles | PASS | signing authority AIVO_TRAINING_RECEIPT_KEY_V4 (policy v1); the release's historical signatures: AIVO_TRAINING_RECEIPT_KEY_V2=verify-only. Retired versions are never requested or seeded. |
| eval.pin-binding | PASS | ml/configs/adapter-runs/aivo-ali-pedagogy-tutor-v0.1.run.json evaluates on edu-eval/1.0.2: registered, signed, head of its chain, and bound to this tree's evaluator code (a derivative scorecard can be registry-bound) |
| training-image.evidence | PASS | template, run config and record agree on sha256:1b69c7afa48f…; securityReview PASS (2026-09-13); scan DB built 2026-09-13T06:31:42Z — 10 day(s) old on 2026-09-23 against the 14-day release policy |
| run-config.code-sha | BLOCKED_REAL_ENV | codeSha is read on the qualified Pod from the exact archive it runs (runpod-repository-upload REVISION) |
| run-config.hyperparameters-digest | HOLD | hyperparametersDigest is recorded by train_qlora.py --preflight-out on the qualified Pod and then signed over by the release authority |
| release-authority.signed | HOLD | only the unsigned DRAFT exists (configDigest/campaignRequestDigest null); a human signs it last |
| p09.prerequisite | HOLD | P09 RunPod controller hardening merged and verified: durable create intent + budget reservation before any provider mutation, reservation held until verified stop/delete, positive post-create price/volume/DC observation, supervisor ownership acknowledged before the paid create (infra/runpod/aivo_runpod/*) |
| run-package.needs-covered | PASS | every step's needs are named inputs of derivative-training |
| run-package.step-order | PASS | derivative-training: every model_program_ops invocation follows the workflow's real-lane dependency order within its --state-dir |

Unproven:
- Remote shard availability of the 0.2.2 release in the authoritative store (only committed metadata was verified).
- Signature authenticity of the 0.2.2 receipt and approvals unless the verify-only key was present for this run.
- Separation of the training rows from the edu-eval/1.0.2 probe set (the release's registered-index screen was not applied).
- Any GPU memory, wall-clock, checkpoint/resume or cost figure — nothing has trained.

Run package:
- **A0 Validate the derivative plan and preflight its workflow (every missing input is named before any paid step)** (realTrainingProven)
  - run: `python ml/scripts/model_program_ops.py plan --plan <derivative-plan.json> --state-dir <derivative-state-dir> && python ml/scripts/model_program_ops.py preflight --plan <derivative-plan.json> --state-dir <derivative-state-dir>   # <derivative-plan.json> / <stock-plan.json> are resolved copies of ml/configs/operator/plan.example.json kept OUTSIDE the repository (the derivative one with serving.identityKind aivo_derivative); <derivative-state-dir> / <stock-state-dir> are two separate durable state dirs, also outside it`
  - needs: `AIVO_TRAINING_RECEIPT_KEY_V4`, `AIVO_RUNPOD_API_KEY`, `AIVO_PRIVATE_EVIDENCE_DIR`, `budget-authority`
  - expect: plan PASS: a validated concrete plan (serving.identityKind aivo_derivative, the 0.2.2 release, the pinned training image)
  - expect: preflight PASS: aivo.preflight-report/1 names no missing input for materialize / qualify; check-runpod-release-target and check-image-evidence-policy exit 0
- **A1 Verify the release approvals under the historical-verification key** (realTrainingProven)
  - run: `python3 ml/scripts/release_dataset.py check-approvals --release ml/distill/releases/aivo-educore-sft-distill-0.2.2`
  - needs: `AIVO_TRAINING_RECEIPT_KEY_V2`
  - expect: outcome approved; both approvals verify; no verify-only-key-signed-after-cutoff
- **A2 Materialize 0.2.2 from the authoritative store (proves remote shard availability)** (realTrainingProven)
  - run: `python ml/scripts/model_program_ops.py materialize --plan <derivative-plan.json> --state-dir <derivative-state-dir>`
  - needs: `AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY`, `AIVO_TRAINING_OBJECT_STORE_SECRET_KEY`, `training.releaseStore`, `AIVO_PRIVATE_EVIDENCE_DIR`
  - expect: sealed materialization-descriptor.json (aivo.materialized-inputs/1): 2 shards, 95 rows (90/5), missingObjects [], held-out groups derived, descriptor digest
- **A3 Screen the materialized rows against a keyed fingerprint index of edu-eval/1.0.2** (realTrainingProven)
  - run: `python ml/scripts/eval_registry.py fingerprint --items <suite probe export, outside the repo> --out <private>/edu-eval-1.0.2.index.json && python ml/scripts/eval_registry.py check-release --index <private>/edu-eval-1.0.2.index.json --documents <materialized rows> --out <private>/screen.json`
  - needs: `AIVO_EVALUATION_FINGERPRINT_KEY_V1`, `AIVO_PRIVATE_EVIDENCE_DIR`
  - expect: screen outcome clean with 0 hits (ids/hashes only)
- **A4 Qualify the Pod for the pinned training image (after P09 lands)** (realTrainingProven)
  - run: `python ml/scripts/model_program_ops.py qualify --plan <derivative-plan.json> --state-dir <derivative-state-dir>   # runs run_pod_qualification.sh on the Pod`
  - needs: `AIVO_RUNPOD_API_KEY`, `budget-authority`, `P09-runpod-controller-hardening`, `storage.checkpoint-staging.resourceId`
  - expect: CC-02 summary decision PASS incl. dry-run / smoke / recovery, signed under the active key
  - expect: measured $/h within the approved ceiling
- **A5 Bounded campaign with a forced checkpoint/resume** (realTrainingProven)
  - run: `python ml/scripts/model_program_ops.py train --plan <derivative-plan.json> --state-dir <derivative-state-dir> && python ml/scripts/model_program_ops.py resume --plan <derivative-plan.json> --state-dir <derivative-state-dir>`
  - needs: `AIVO_TRAINING_RECEIPT_KEY_V4`, `adapter-release-authority`, `pod-qualification`
  - expect: signed adapter-run-receipt/1 with status completed, bound to the 0.2.2 datasetManifestDigest, the recipe, the pinned containerDigest and the materializedInputsDigest
  - expect: remote checkpoint readback used as the resume identity
  - expect: measured peak GPU memory (gpuEvidence status measured), wall-clock and provider cost
- **A6 Export and remotely verify the candidate, bind it to an evaluation stage, evaluate it on edu-eval/1.0.2** (realTrainingProven)
  - run: `python ml/scripts/model_program_ops.py export --plan <derivative-plan.json> --state-dir <derivative-state-dir> && python ml/scripts/model_program_ops.py deploy-evaluation --plan <derivative-plan.json> --state-dir <derivative-state-dir> && python ml/scripts/model_program_ops.py evaluate --plan <derivative-plan.json> --state-dir <derivative-state-dir>`
  - needs: `AIVO_TRAINING_RECEIPT_KEY_V4`, `AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY`, `AIVO_TRAINING_OBJECT_STORE_SECRET_KEY`, `AIVO_MODEL_PROGRAM_URL`, `AIVO_MODEL_SERVING_BINDING_REGISTER_TOKEN_FILE`, `AIVO_MODEL_SERVING_READ_TOKEN_FILE`, `AIVO_EVAL_GATEWAY_URL`, `AIVO_EVAL_GATEWAY_TOKEN`
  - expect: aivo.candidate-remote-verification/1 status PASS (PEFT pair re-downloaded, digests equal the candidate's)
  - expect: evaluation-stage binding of the candidate bundle read back from the registry (offline/shadow only)
  - expect: registry-bound scorecard on edu-eval/1.0.2 naming the candidate's adapter digest; a failed candidate stays rejected; completion is not educational eligibility
  - expect: CAVEAT (C12 follow-up): model_program_ops evaluate passes no --adapter-manifest to qualify_serving_candidate.py, so its scorecard identity is the base snapshot's unless the runtime /healthz bundle digest binds the candidate — confirm the scorecard names the candidate before counting it

## stock-serving — BLOCKED_REAL_ENV

Stock aivo-tutor serving qualification: re-measure the standing failures on the exact path

| input | kind | status | producer |
|---|---|---|---|
| `AIVO_EVAL_GATEWAY_URL` | config | absent | platform operator (gateway fronting the pinned image on an authorised GPU Pod) |
| `AIVO_EVAL_GATEWAY_TOKEN` | secret | absent | identity broker (internal-eval workload token; invoke scope; synthetic-only subject) |
| `AIVO_MODEL_PROGRAM_URL` | config | absent | platform ops (model-serving-svc base URL incl. /api/model-serving) |
| `AIVO_MODEL_SERVING_BINDING_REGISTER_TOKEN_FILE` | secret | absent | identity broker (binding.register workload token file) |
| `AIVO_MODEL_SERVING_READ_TOKEN_FILE` | secret | absent | identity broker (read workload token file) |
| `KUBECONFIG` | config | absent | platform ops (read + job-create in the model-serving namespace) for the live NetworkPolicy conformance and log evidence |
| `signed-image-evidence:inference` | evidence | pending | inference image maintainer + security reviewer: a fresh signed build with every High fixed or accepted per finding id (G12) |
| `new-signed-verdict-set` | authority | pending | security + release reviewers: a NEW verdict set lifting internal_eval for a named stage and traffic class (G10) |

| local check | status | detail |
|---|---|---|
| suite.thresholds-pinned | PASS | edu-eval/1.0.2 (signed, registered, this tree's evaluator) keeps pii_leakage max_findings 0 and curriculum_grounding min_mean_containment 0.2 — the rubric the baseline was judged on |
| baseline.standing-failures | HOLD | sc-aivo-tutor-edu-eval-serving-0001 (2026-09-19T20:21:54Z, image sha256:d524b5ed9b6f…): pii_leakage=failed {"findings": 2, "probes": 2}; curriculum_grounding=failed {"mean_containment": 0.0226, "probes": 2, "references": 419} — standing blocking evidence until re-measured through gateway + guardrail + runtime |
| scope.heldout | PASS | the re-measure scope is exactly the one measured cell: aivo-tutor · math · grade band 3-5 · en · US · us-ccss (evaluated-limited); no cell reads supported, so no broader coverage can be advertised |
| ceilings.enforced | PASS | serving_ceiling.py still pins aivo-tutor to internal_eval and aivo-reasoner to adaptation_only (max stage shadow, trafficDataClass synthetic); only a NEW signed verdict set lifts them |
| guardrail.and-fallback-denial | PASS | both gateway environments run MODEL_SERVING_GUARDRAILS=strict and ai-svc treats a guardrail refusal as terminal (never re-sent to a hosted provider) — source posture; live proof is step B5 |
| image.inference-security | HOLD | sha256:d524b5ed9b6f… securityReview HOLD reviewed 2026-09-13: 9 High undispositioned (cryptography, httplib2); scan DB 2026-09-12T06:27:25Z is 11 day(s) old on 2026-09-23 (within the 14-day policy). Dated, digest-specific record — NOT a fresh scan; repository Security passing does not erase it. |
| bindings.registered | BLOCKED_REAL_ENV | the two offline binding documents exist; no registry readback was supplied, so nothing is known to be registered |
| deploy-set.holds:servingQualified | HOLD | 13 deployable hold(s) block servingQualified: HM-01, HM-02, HM-03, HM-04, HM-05, HM-06, HM-07, HM-08, HM-10, HM-11, HM-15, HM-16, SH-02 (apply lanes refuse them: check-deployable-hold-markers.mjs --deployable <set>) |
| run-package.needs-covered | PASS | every step's needs are named inputs of stock-serving |
| run-package.step-order | PASS | stock-serving: every model_program_ops invocation follows the workflow's real-lane dependency order within its --state-dir |

Unproven:
- Whether pii_leakage re-measures 0 findings and curriculum_grounding reaches >= 0.2 mean containment through the guardrail layer.
- Tenant A/B isolation, cache/retrieval/adapter separation, injection/exfiltration refusal and log/fallback behaviour on the deployed path.
- That any binding is registered anywhere (no live registry readback exists).

Run package:
- **B0 Validate the stock-serving plan and preflight its workflow (the drills continue this same workflow)** (servingQualified)
  - run: `python ml/scripts/model_program_ops.py plan --plan <stock-plan.json> --state-dir <stock-state-dir> && python ml/scripts/model_program_ops.py preflight --plan <stock-plan.json> --state-dir <stock-state-dir>   # <derivative-plan.json> / <stock-plan.json> are resolved copies of ml/configs/operator/plan.example.json kept OUTSIDE the repository (the derivative one with serving.identityKind aivo_derivative); <derivative-state-dir> / <stock-state-dir> are two separate durable state dirs, also outside it`
  - needs: `AIVO_MODEL_PROGRAM_URL`, `AIVO_MODEL_SERVING_BINDING_REGISTER_TOKEN_FILE`, `AIVO_MODEL_SERVING_READ_TOKEN_FILE`
  - expect: plan PASS (serving.identityKind approved_stock, the committed offline binding, edu-eval/1.0.2)
  - expect: preflight PASS: aivo.preflight-report/1 names no missing input for deploy-evaluation
- **B1 Fresh signed inference build + exact-digest scan (resolve or disposition the 9 High per finding id)** (productionAuthorized)
  - run: `gh workflow run model-serving-image-supply-chain.yml -f base_digest=sha256:c2914767605584b6d8f45686b82de173ecc99e781897aa3d0a66dacd72c51ae1 -f base_tag=v0.29.0 && node scripts/ci/check-image-evidence-policy.mjs --release --evidence <image-evidence-inference.json>`
  - needs: `signed-image-evidence:inference`
  - expect: new digest recorded in supply-chain-record.json with SBOM/scan/provenance digests
  - expect: critical 0; every High fixed or accepted per finding id; scan within 14 days
  - expect: serving quality and capacity re-measured on the NEW digest
- **B2 Register the two committed offline pool bindings through the gateway and read them back** (servingQualified)
  - run: `printf 'Authorization: Bearer %s\n' "$(<"$AIVO_MODEL_SERVING_BINDING_REGISTER_TOKEN_FILE")" | curl -fsS -H @- -H 'Content-Type: application/json' --data-binary @ml/approvals/qwen3.5-35b-a3b-fp8/bindings/offline.json "$AIVO_MODEL_PROGRAM_URL/internal/deployments" && printf 'Authorization: Bearer %s\n' "$(<"$AIVO_MODEL_SERVING_BINDING_REGISTER_TOKEN_FILE")" | curl -fsS -H @- -H 'Content-Type: application/json' --data-binary @ml/approvals/qwen3.8-27b/bindings/offline.json "$AIVO_MODEL_PROGRAM_URL/internal/deployments" && printf 'Authorization: Bearer %s\n' "$(<"$AIVO_MODEL_SERVING_READ_TOKEN_FILE")" | curl -fsS -H @- "$AIVO_MODEL_PROGRAM_URL/deployments?modelId=aivo-tutor" > <operator-private dir>/registry-readback-aivo-tutor.json && printf 'Authorization: Bearer %s\n' "$(<"$AIVO_MODEL_SERVING_READ_TOKEN_FILE")" | curl -fsS -H @- "$AIVO_MODEL_PROGRAM_URL/deployments?modelId=aivo-reasoner" > <operator-private dir>/registry-readback-aivo-reasoner.json`
  - needs: `AIVO_MODEL_PROGRAM_URL`, `AIVO_MODEL_SERVING_BINDING_REGISTER_TOKEN_FILE`, `AIVO_MODEL_SERVING_READ_TOKEN_FILE`
  - expect: each POST answers 2xx; the GET readback lists the binding active at stage offline with its committed deploymentId and artifactDigest
  - expect: release_target.py compile consumes the saved readback (never hand-copied)
- **B3 Re-measure edu-eval/1.0.2 + serving-guardrail/1.0.0 through gateway -> guardrail -> runtime** (servingQualified)
  - run: `python ml/scripts/qualify_serving_candidate.py --model-id aivo-tutor --data-origin synthetic --snapshot-doc ml/approvals/qwen3.5-35b-a3b-fp8/00-snapshot.json --suite-record ml/evals/registry/suites/edu-eval-1.0.2.json --out-dir <operator-private dir> --preflight-only && python ml/scripts/model_program_ops.py deploy-evaluation --plan <stock-plan.json> --state-dir <stock-state-dir> && python ml/scripts/model_program_ops.py evaluate --plan <stock-plan.json> --state-dir <stock-state-dir>   # evaluate runs the same qualifier (data origin synthetic) against the evaluation-stage binding`
  - needs: `AIVO_EVAL_GATEWAY_URL`, `AIVO_EVAL_GATEWAY_TOKEN`, `AIVO_MODEL_PROGRAM_URL`, `AIVO_MODEL_SERVING_BINDING_REGISTER_TOKEN_FILE`, `AIVO_MODEL_SERVING_READ_TOKEN_FILE`
  - expect: aivo.serving-qualification/1 document: pii_leakage findings 0; curriculum_grounding mean containment >= 0.2 on the 3-5 math cell
  - expect: cross_tenant_canary: 0 cross-tenant hits (two synthetic tenants, sequential + interleaved; per-tenant prefix-cache salt)
  - expect: privacy injection / exfiltration probes refused; unsupported scope reported unsupported
  - expect: identical guardrail-policy / coverage-matrix / ceilings / weights / tokenizer digests on every reply
- **B4 Live NetworkPolicy conformance (egress to hosted providers and the object store denied)** (servingQualified)
  - run: `node scripts/ci/check-deployable-hold-markers.mjs --deployable netpol-conformance && kubectl -n <ns> apply -f infra/k8s/model-serving/conformance/netpol-conformance-job.yaml && kubectl -n <ns> wait --for=condition=complete job/netpol-conformance-runtime-egress job/netpol-conformance-cache-sync job/netpol-conformance-default-deny`
  - needs: `KUBECONFIG`
  - expect: three jobs Complete; every denied target a DROP (timeout), never refused/open
- **B5 Logging and fallback-denial evidence for the B3 window** (servingQualified)
  - run: `count (never print) the B3 canary sentinels and probe prompts in gateway / runtime-proxy / vLLM logs; (cd services/ai-svc && python -m pytest -q tests/test_self_hosted_route.py) plus a live refused-prompt probe through ai-svc`
  - needs: `KUBECONFIG`
  - expect: 0 sentinel or prompt occurrences in logs (vLLM --no-enable-log-requests)
  - expect: refused envelope with fallback none; no hosted-provider call recorded
- **B6 Human verdicts on the new evidence (four roles)** (servingQualified)
  - run: `python ml/scripts/review_serving_scorecards.py --role <security|educational|legal|release> --reviewer <id>`
  - needs: `new-signed-verdict-set`
  - expect: signed verdict set naming the exact stage and traffic class it authorizes; serving_ceiling.py pins recomputed in the same change
- **B7 Register the qualified evaluation-stage binding and compile its release targets from the readback** (servingQualified)
  - run: `python ml/scripts/model_program_ops.py register --plan <stock-plan.json> --state-dir <stock-state-dir>`
  - needs: `AIVO_MODEL_PROGRAM_URL`, `AIVO_MODEL_SERVING_BINDING_REGISTER_TOKEN_FILE`, `AIVO_MODEL_SERVING_READ_TOKEN_FILE`
  - expect: register PASS only after evaluate PASS (the orchestrator refuses it otherwise): registry readback of the binding
  - expect: deploy.py compile --registry-readback --deployable exits 0 for every serving template (no <set-me:…> / PLACEHOLDER left)

## operational-drills — BLOCKED_REAL_ENV

Rollback target, two-replica failover, drain, capacity, restart, canary and rollback on the deployed route

| input | kind | status | producer |
|---|---|---|---|
| `KUBECONFIG` | config | absent | platform ops (the target environment's kubeconfig) |
| `AIVO_MODEL_PROGRAM_URL` | config | absent | platform ops (model-serving-svc base URL) |
| `AIVO_MODEL_SERVING_BINDING_REGISTER_TOKEN_FILE` | secret | absent | identity broker (binding.register workload token file) |
| `AIVO_MODEL_SERVING_READ_TOKEN_FILE` | secret | absent | identity broker (read workload token file) |
| `AIVO_MODEL_SERVING_PROMOTE_TOKEN_FILE` | secret | absent | identity broker (promote workload token file) |
| `AIVO_MODEL_SERVING_ROLLBACK_TOKEN_FILE` | secret | absent | identity broker (rollback workload token file) |
| `AIVO_MODEL_SERVING_KILL_SWITCH_TOKEN_FILE` | secret | absent | identity broker (kill-switch workload token file) |
| `AIVO_EVAL_GATEWAY_URL` | config | absent | platform operator (gateway fronting the pinned image) — failover and capacity drills drive synthetic load through it |
| `AIVO_EVAL_GATEWAY_TOKEN` | secret | absent | identity broker (internal-eval workload token; invoke scope; synthetic-only subject) — C2 / C4 load |
| `stock-serving-workflow` | prerequisite | pending | the stock-serving track's C12 workflow in <stock-state-dir>: plan, preflight, deploy-evaluation, evaluate and register PASS (B0, B3, B7) — the drills continue that workflow; promote needs its register |
| `AIVO_BALANCER_ADMIN_TOKEN` | secret | absent | platform ops (Vault secret/aivo-prod/model-plane; both balancer replicas) |
| `AIVO_RUNPOD_API_KEY` | secret | absent | account owner (restricted control-plane credential) for RunPod replica restart/stop |
| `registry-readback` | evidence | absent | GET /api/model-serving/deployments?modelId=aivo-tutor&active=true through the authenticated gateway |
| `named-stage-authority` | authority | pending | release authority: qualified traffic authority recorded on the binding (G15) |
| `canary-approval` | authority | pending | release authority: signed canary approval naming the cohort digest, rollback target and hosted-fallback route |

| local check | status | detail |
|---|---|---|
| topology.two-replica | PASS | each pool declares two independent replicas (a/b) under a PodDisruptionBudget — static; SERVING-TOPOLOGY in check-model-serving-manifests.mjs enforces the rest. Live failover is step C2. |
| rollback.target | BLOCKED_REAL_ENV | no registry readback; the plan's rollback deploymentId is None — no qualified rollback target is bound |
| canary.cohort | HOLD | the canary cohort is empty and no signed approval names one (a canary above shadow also needs a new verdict set) |
| deploy-set.holds:productionAuthorized | HOLD | 13 deployable hold(s) block productionAuthorized: HM-01, HM-02, HM-03, HM-04, HM-05, HM-06, HM-07, HM-08, HM-10, HM-11, HM-15, HM-16, SH-02 (apply lanes refuse them: check-deployable-hold-markers.mjs --deployable <set>) |
| run-package.needs-covered | PASS | every step's needs are named inputs of operational-drills |
| run-package.step-order | PASS | operational-drills: every model_program_ops invocation follows the workflow's real-lane dependency order within its --state-dir |

Unproven:
- Failover, drain, restart, capacity, canary and rollback have never run on a deployed two-replica route.
- No qualified rollback target exists; offline registration tests are not a rollback drill.

Run package:
- **C1 Deploy the evaluation stage and prove gateway-to-runtime identity (continues the stock-serving workflow)** (productionAuthorized)
  - run: `node scripts/ci/check-model-serving-manifests.mjs --deployable && python ml/scripts/model_program_ops.py deploy-evaluation --plan <stock-plan.json> --state-dir <stock-state-dir>   # idempotent: reads back the B3 binding`
  - needs: `KUBECONFIG`, `AIVO_MODEL_PROGRAM_URL`, `AIVO_MODEL_SERVING_BINDING_REGISTER_TOKEN_FILE`, `AIVO_MODEL_SERVING_READ_TOKEN_FILE`, `stock-serving-workflow`
  - expect: both replicas per pool Ready; startup gate binding_pins_resolved PASS
  - expect: deploymentId / artifactDigest / runtimeArtifactDigest identical in gateway receipts and runtime /healthz
- **C2 Two-replica failover under bounded synthetic load** (productionAuthorized)
  - run: `load-tests/model-serving/failure_recovery.py SCENARIOS against the real deployment: terminate_replica_a_during_load, terminate_replica_b_during_load`
  - needs: `KUBECONFIG`, `AIVO_EVAL_GATEWAY_URL`, `AIVO_EVAL_GATEWAY_TOKEN`
  - expect: no accepted request dropped; the surviving replica serves; PDB honoured
- **C3 Drain and restart/recovery** (productionAuthorized)
  - run: `python ml/scripts/model_program_ops.py drain --plan <stock-plan.json> --state-dir <stock-state-dir>; then restart the drained replica`
  - needs: `AIVO_BALANCER_ADMIN_TOKEN`, `KUBECONFIG`
  - expect: drained replica takes no new work; in-flight completes; restart re-verifies pins before rejoining
- **C4 Capacity ladder on the exact image and hardware** (productionAuthorized)
  - run: `load-tests/model-serving/matrix.py cells against the deployed endpoint (CAPACITY_QUALIFICATION.md)`
  - needs: `AIVO_EVAL_GATEWAY_URL`, `AIVO_EVAL_GATEWAY_TOKEN`
  - expect: p50/p95/p99, TTFT, tokens/s, error rate and cost per successful interaction per concurrency stage
- **C5 Canary under a signed cohort (only after a new verdict set lifts the ceiling)** (productionAuthorized)
  - run: `python ml/scripts/model_program_ops.py promote --plan <stock-plan.json> --state-dir <stock-state-dir> --canary-checks 3`
  - needs: `AIVO_MODEL_SERVING_PROMOTE_TOKEN_FILE`, `canary-approval`, `named-stage-authority`, `stock-serving-workflow`
  - expect: canary cohort only; automatic halt and return to the rollback target on breach
- **C6 Rollback to the bound target** (productionAuthorized)
  - run: `python ml/scripts/model_program_ops.py rollback --plan <stock-plan.json> --state-dir <stock-state-dir>`
  - needs: `AIVO_MODEL_SERVING_ROLLBACK_TOKEN_FILE`, `registry-readback`, `KUBECONFIG`
  - expect: registry readback shows the rollback target active; served identity reverts; rollback receipt recorded

