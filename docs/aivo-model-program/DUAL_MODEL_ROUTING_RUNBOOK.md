# Dual-model tutoring routing — operator runbook (ADR 0024)

Owner: model program / ai-svc platform. Dashboard:
`infra/grafana/dual-model-routing.json`. Alerts:
`infra/prometheus/dual-model-routing-alerts.yaml`. Design: `docs/adr/0024-dual-model-tutoring-routing.md`.

## 1. What is deployed today (honest state)

### Connection preparation (2026-10-29)

The current qualification direction is **tutor-first serverless**, not
restarting the legacy 7B fleet. The opt-in
[serverless qualification path](../../infra/runpod/README.md#tutor-and-reasoner-serverless-qualification-opt-in-no-automatic-provisioning)
uses zero minimum / one maximum worker and preserves the gateway,
authenticated ingress and signed release checks. A separate reasoner
qualification profile and model-bound planner/transport are now prepared;
they do not activate workers or authorize evaluation. The reasoner keeps
its own bf16 runtime bounds and separate endpoint. The dedicated dual-pool
instructions below remain the alternative topology, not an instruction to
provision four pods for this qualification.

Staging and production ai-svc values now select only `aivo-tutor` and
`aivo-reasoner`: the tutor is the default, decision and teaching model, and
the reasoner handles planning. Lesson generation uses tutor then reasoner.
The image-certification environment pins the same selection. Neither path
selects the legacy `aivo-educore` model.

Routing is configured for `internal_eval` with rollout percent `0`.
Both gateway values retain a durable hold on all three model IDs; this is
configuration preparation, **not authorization to serve even synthetic
requests through a held gateway**. Removing a hold requires the applicable
signed release decision. The reasoner remains subject to its own ceiling.

Read-only cluster observation on 2026-10-27 found the staging gateway
running, but no production gateway or tutor/reasoner balancer Deployments.
The production workload-trust ConfigMap exists. Do not infer a live
RunPod endpoint or a valid binding from these objects.

Before applying the prepared values:

1. Obtain fresh RunPod inventory, registry bindings and volume observations.
   Do not create paid resources without an approved aggregate cap and deadline.
2. Build and verify the balancer image through its supply-chain workflow;
   compile the pool identities from registry readbacks, never placeholders.
3. Verify each authenticated runtime bridge and deploy through the canonical
   release path with traffic held.
4. Reconcile GitHub variables `AIVO_SELF_HOSTED_MODELS` and
   `AIVO_SELF_HOSTED_DEFAULT_MODEL` to the same pool selection when promoting
   this change, and align `AGENT_EVAL_MODEL_ID` with the tutor identity.
   Certification must fail, not use EduCore, if the newer plane is unavailable.
5. Complete the required evaluation and signed decisions before lifting a
   gateway hold or advancing the rollout stage.

The original implementation snapshot below is historical; its unsigned and
unpinned descriptions are not a substitute for fresh release-target checks.

| Piece | State |
| --- | --- |
| Registry records `ml/model-registry/aivo-tutor.json`, `aivo-reasoner.json` | committed; readiness DERIVED = `metadata_unverified` for both |
| Acquisition candidates (bf16 + official FP8 for each model) | committed with pinned revisions + LFS weight digests; ladders UNSIGNED, no snapshot acquired |
| k8s pool manifests `infra/k8s/model-serving/dual-model-pools.yaml` | committed; all digests are the all-zero UNRESOLVED marker → the startup gate refuses every Pod |
| RunPod templates `infra/runpod/deployments/dual-model/*.json`, fleet pods `aivo-tutor-a/b`, `aivo-reasoner-a/b` | committed; `deploy.py plan` refuses (unpinned), provisioner refuses (`<set-me:…>`) |
| ai-svc routing (`ai_svc/routing`) | committed; `AIVO_FEATURE_DUAL_MODEL_ROUTING` unset/false → legacy chain byte-for-byte |
| Migrations 0263 (family ids) / 0264 (routing ledger + review queue) | committed; applied by `pnpm --filter @aivo/db db:migrate` |

**Nothing serves a learner from either pool until a human signs the ladders.**

## 2. Human governance actions (in order — tooling never advances a rung)

1. `python3 ml/scripts/acquire_base_model.py acquire --candidate ml/acquisition-candidates/qwen3.5-35b-a3b-fp8.json --revision 9d1823d2dee688a6b25e77009dc727688c44936e --cache-root <dir> --operator <you>`
   (the bf16 35B listing is ~67 GiB and needs an explicit `--max-total-bytes`; it is the parity reference, not the serving candidate).
   Same for `qwen3.8-27b.json` at revision `1d4bf0f2ff6012fd82039f2fa52739d0dd7c60c0`.
2. `verify` / `verify-offline` the acquired snapshots; `recheck-upstream` must stay `PASS` with no drift.
3. Four distinct reviewers sign the rungs with `approve` (security → license → benchmark → `approved_for_adaptation`). A `benchmark_qualified` rung for the FP8 tutor variant needs the **bf16 parity evidence** on the curriculum evaluation suite (`edu-eval/1.0.0`).
   The parity gate is **machine-enforced** since the registry carries
   `evaluation.parityScorecardId`: `validate_record` refuses a record that
   asserts an `approvedDeploymentEnvironment` while `servingVariant` is a
   lossy re-encoding (fp8 today) and no parity scorecard id is recorded, and
   refuses a quantized serving variant with no `parity-reference` variant
   declared. This applies to `aivo-tutor` (fp8) and not to `aivo-reasoner`
   (bf16 — it IS the reference). The check asserts only that the evidence
   EXISTS; what counts as parity stays with the suite and its human reviewer.
   **Producing that evidence needs both checkpoints served on GPUs and is
   `BLOCKED_REAL_ENV`; no parity evaluator is implemented yet** (the
   comparison machinery in the evals package has arm/reference/KEY-metric
   support but no precision-arm pair).
4. Register scorecards and bindings for `aivo-tutor` / `aivo-reasoner` through the model-serving gateway; traffic stages need a verified real-data scorecard and a rollback target (the existing ladder, unchanged).
   The ENTRY-rung request bodies are committed ledger artifacts —
   `ml/approvals/qwen3.5-35b-a3b-fp8/bindings/offline.json` and
   `ml/approvals/qwen3.8-27b/bindings/offline.json` (`approved_stock`,
   quarantine-first `stockAcquisition` from the signed ladders) — proven
   registrable through the real route by
   `services/model-serving-svc/tests/test_dual_model_pool_bindings.py`.
   Registering them for real is one call each once a registry exists:
   `POST /api/model-serving/internal/deployments` with the file as the body
   (`binding.register` scope). Shadow and above are NEW documents, never
   edits of these.
5. Only then fill the pinned digests into the binding ConfigMaps / RunPod templates and run the pool matrix (`load-tests/model-serving/dual_model_matrix.py`) against the real endpoints.

## 3. Deploy

```bash
# database (both migrations are idempotent; down files exist)
pnpm --filter @aivo/db db:migrate

# model plane (kustomize base now includes dual-model-pools.yaml)
kustomize build infra/k8s/overlays/model-serving/production | kubectl apply --server-side -f -
kubectl -n aivo-model-serving get deploy -l aivo.dev/pool

# per-replica approval documents (from the ledger export, never hand-edited)
kubectl -n aivo-model-serving create configmap aivo-ali-snapshot-approval-tutor-a \
  --from-file=snapshot.approved.json=<ledger export> --dry-run=client -o yaml | kubectl apply -f -
# … tutor-b, reasoner-a, reasoner-b

# per-replica release targets + ingress tokens (C08/C09): the C01 compiler renders
# aivo-ali-release-target-<replica> (HOLD stubs are committed); the ingress token
# Secret aivo-ali-ingress-auth-<pool> (key: token) comes from Vault/ESO, never a file
kubectl -n aivo-model-serving get configmap -l aivo.dev/pool | grep release-target

# RunPod alternative: per-replica Pods + per-pool balancers (bridge verified read-only
# first — docs/aivo-model-program/RUNTIME_NETWORK_BRIDGE.md §3). Every paid create is a
# FUNDED OPERATION (docs/aivo-model-program/RUNPOD_FUNDED_OPERATIONS.md §5): a resident
# supervisor on an operator host acknowledges it before the POST and owns its deadline,
# spend and shutdown. `provision.mjs` is a retired, read-only legacy lane (gpus / plan /
# status only); its `apply` always refuses and creates nothing.
STATE="$AIVO_PRIVATE_EVIDENCE_DIR/runpod-state/funded"; LEDGER="$AIVO_PRIVATE_EVIDENCE_DIR/budget-ledger.json"
python3 infra/runpod/scripts/deploy.py supervisor run --state-dir "$STATE" --budget-ledger "$LEDGER"   # host A: resident service
for replica in tutor-a tutor-b reasoner-a reasoner-b; do   # the dispatch: another process, same filesystem
  python3 infra/runpod/scripts/deploy.py create \
    --config "infra/runpod/deployments/dual-model/aivo-ali-inference-${replica}.json" \
    --state-dir "$STATE" --budget-ledger "$LEDGER"   # refused until that template is pinned
done
python3 infra/runpod/scripts/deploy.py supervisor alerts --state-dir "$STATE"   # exit 3 = unresolved: stop here
python3 infra/runpod/scripts/verify_bridge.py --url https://<tutor-a>-9090.proxy.runpod.net \
  --expected-artifact-digest sha256:… --expected-model-id aivo-tutor --token-env AIVO_BALANCER_UPSTREAM_TOKEN_TUTOR_A
# pre-apply gate FIRST (must exit 0; today it refuses — no signed balancer image, the
# manifests pin a non-pullable HOLD marker, and the expected identity is <set-me:…>:
# deployable-hold-register.json HM-11 / HM-16 / SH-02)
node scripts/ci/check-deployable-hold-markers.mjs --deployable runtime-balancer
kubectl apply -f infra/runpod/balancer/k8s-dual-model.yaml

# gateway: ONE balancer URL per pool on 9090 (values-<env>-model-serving-svc.yaml
# carries them); the hop token AIVO_MODEL_RUNTIME_<ID>_TOKEN arrives via the
# gateway's ESO Secret, never a values file. A URL is reachability, never a stage.
AIVO_MODEL_RUNTIME_AIVO_TUTOR_URL=http://aivo-runtime-balancer-tutor.aivo-prod.svc.cluster.local:9090
AIVO_MODEL_RUNTIME_AIVO_REASONER_URL=http://aivo-runtime-balancer-reasoner.aivo-prod.svc.cluster.local:9090

# ai-svc
AIVO_SELF_HOSTED_MODELS=aivo-tutor,aivo-reasoner   # the pools are self-hosted models
AIVO_FEATURE_DUAL_MODEL_ROUTING=true
AIVO_DUAL_MODEL_ROLLOUT_STAGE=internal_eval          # then shadow → staff_synthetic → pilot_tenants → percentage → ga
```

## 4. Verify

```bash
# registry validity + derived readiness (never asserted)
cd ml && python -c "import json, aivo_ml.model_registry as r; print(json.dumps(r.validate_model_registry(), indent=1))"

# gateway read model + metrics
curl -H "x-service-token: $INTERNAL_SERVICE_TOKEN" $GATEWAY/api/model-serving/model-registry
curl $GATEWAY/metrics | grep aivo_model_registry_readiness

# ai-svc posture + review queue
curl -H "X-Internal-Auth: $INTERNAL_AI_TOKEN" $AI_SVC/api/ai/routing/status
curl -H "X-Internal-Auth: $INTERNAL_AI_TOKEN" "$AI_SVC/api/ai/routing/review-queue?tenant_id=<tenant>"

# offline routing evaluation (machine-readable report)
cd services/ai-svc && python -m ai_svc.routing.evaluation \
  --corpus tests/fixtures/dual_model_eval_corpus.json --out /tmp/routing-evaluation.json

# pool identity as served (the balancer's aggregate: eligible replicas only)
curl -s http://aivo-runtime-balancer-tutor.aivo-prod.svc.cluster.local:9090/healthz | jq '{status, modelId, modelVersion, artifactDigest, stage, pool, eligible, upstreams: (.upstreams | map_values(.eligibility))}'

# gates
node scripts/ci/check-model-serving-manifests.mjs
node scripts/ci/check-network-policy-render.mjs
node scripts/ci/check-no-mock-inference.mjs
bash scripts/ci/k8s-validate.sh
```

Watch on the dashboard: default-pool share inside 70–85 % (weighted by traffic),
escalation rate, review-queue growth, validation stage failures, pool serving
state vs derived readiness.

## 5. Rollout ladder

| Stage | Who is served by the router | Everyone else |
| --- | --- | --- |
| `disabled` | nobody | legacy chain, no decision |
| `internal_eval` | synthetic evaluation traffic | shadow (decision recorded, never applied) |
| `shadow` | nobody | shadow |
| `staff_synthetic` | staff tenants (`AIVO_DUAL_MODEL_STAFF_TENANTS`), synthetic | shadow |
| `pilot_tenants` | `AIVO_DUAL_MODEL_PILOT_TENANTS` (+ staff) | shadow |
| `percentage` | stable tenant cohort < `AIVO_DUAL_MODEL_ROLLOUT_PERCENT` | shadow |
| `ga` | everyone | — |

Advance one rung at a time; each rung is an env change, no deploy.

## 6. Rollback (instant, no deploy)

```bash
# 1. kill switch — every request returns to the legacy chain immediately
AIVO_KILL_DUAL_MODEL_ROUTING=1
# 2. or step the ladder down / disable the flag
AIVO_DUAL_MODEL_ROLLOUT_STAGE=shadow      # keep recording decisions, serve nothing
AIVO_FEATURE_DUAL_MODEL_ROUTING=false
# 3. serving-side: the gateway's model kill switch and binding rollback (ROLLBACK_RUNBOOK.md)
# 4. data: pnpm --filter @aivo/db db:migrate:down  (0264 exports the review queue + receipt columns first)
```

Verify: `GET /api/ai/routing/status` shows `killSwitch: true` / stage; the
`aivo_dual_model_decisions_total{mode="off"}` counter rises; no
`aivo_dual_model_served_total` increments.

## 7. Alert playbooks

* **DualModelDefaultShareOutOfBand** — compare reason codes on decisions; tune
  `AIVO_DUAL_MODEL_COMPLEXITY_THRESHOLD` (0.50–0.95) only with evidence; never
  move a mandatory-advanced task.
* **DualModelEscalationRateHigh / DualModelFallbackRateHigh** — check pool
  serving state on the gateway; if a pool is unhealthy engage the kill switch;
  if validation is failing, hold the rollout stage and read the failing stage.
* **DualModelPoolUnavailable** — startup-gate step outcomes on the Pods, the
  gateway's binding for the model, the self-hosted breaker / SLO halt counters.
* **DualModelReviewQueueGrowing** — work the queue (`review-queue` route);
  a persistent failing stage is a prompt-family contract or model regression.
* **DualModelReviewNotDurable** — the database is unreachable; every such
  request was refused, not served. Restore the database first.
* **DualModelSafetyEscalations** — the output was never served; investigate the
  pool / family before advancing the ladder.
* **DualModelPoolServingBeforeApproval** — a runtime is live for a model whose
  derived readiness is not approved: engage BOTH kill switches and audit the
  binding ledger. This must never happen; it is a governance breach.

## 8. Privacy / security posture

* Signals never carry learner identity; receipts and the review queue carry the
  opaque platform ids only; metrics carry closed labels only.
* Private reasoning is dropped by the vLLM parser, both runtime adapters and
  ai-svc; only a token count is recorded.
* Uploads are validated (MIME allowlist, 8 MiB decoded ceiling, base64 shape,
  file signature) before any model call.
* The review queue is tenant-scoped in SQL; rows expire (`expires_at`) and lose
  their candidate output on expiry (`review_queue.expire_reviews`).
* The pools have no egress and no dynamic LoRA; the gateway's allowlist and
  NetworkPolicies were extended for the pool Services only.
