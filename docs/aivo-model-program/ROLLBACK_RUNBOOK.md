# Rollback Runbook

- **Starting commit (Prompt 03 branch base):** `40a4a45b2e4608006a5083b8aedecae150ab0a2d`
- **Status:** mechanisms implemented and tested; no live deployment to roll
  back today (`BLOCKED_REAL_ENV`).

## 1. Rollback layers (fastest first)

| Layer | Action | Effect | Human? |
|---|---|---|---|
| 1. Kill switch | `AIVO_MODEL_KILL_SWITCH=aivo-educore` | Gateway returns the truthful unavailable envelope; **no runtime call is attempted** | operator |
| 2. Canary auto-rollback | threshold breach | Stage → 0, traffic returns to the rollback target | **automatic** |
| 3. Binding rollback | `POST /internal/deployments/{id}/rollback` | Deactivates the binding, reactivates its rollback target in one transaction | operator |
| 4. Self-hosted routing off | `AIVO_SELF_HOSTED_FIRST=off` | ai-svc routes to the hosted cascade | operator |
| 5. Replica drain/replace | `deploy.py drain` then `create` | Replace a bad replica without dropping accepted work | operator |

## 2. Automatic rollback triggers

`cross_tenant_violation` · `pii_leakage` · `safety_regression` ·
`schema_regression` · `latency_slo_breach` · `cost_budget_breach` ·
`error_rate_breach`. No human approval is required to roll back; a human
IS required to promote.

## 3. Commands

```bash
# 1. Kill switch (fastest; no runtime call made)
kubectl -n aivo-services set env deploy/model-serving-svc \
  AIVO_MODEL_KILL_SWITCH=aivo-educore

# 2. Binding rollback (registry-owned, transactional)
curl -sS -X POST "$GATEWAY/api/model-serving/internal/deployments/<deploymentId>/rollback" \
  -H "x-service-token: $INTERNAL_SERVICE_TOKEN"     # prod: mTLS/assertion

# 3. Drain and replace a replica (accepted work finishes first)
python3 infra/runpod/scripts/deploy.py drain \
  --config infra/runpod/deployments/aivo-ali-inference-a.json --pod-id <id>
python3 infra/runpod/scripts/deploy.py create \
  --config infra/runpod/deployments/aivo-ali-inference-a.json

# 4. Restore a corrupt cache entry (authoritative store is outside RunPod)
python3 infra/runpod/scripts/sync_model_cache.py sync \
  --snapshot snapshots/aivo-educore/<40-hex> --cache-volume /models \
  --expected-digest sha256:… --region us
python3 infra/runpod/scripts/sync_model_cache.py verify \
  --cache-dir /models/<entry> --expected-digest sha256:…
```

## 4. Preconditions the platform enforces for you

- A canary/production binding **cannot exist without a rollback target**
  (contract + Python validator + the Prompt-01 config validator).
- The rollback target must be the same model and stage, and is
  re-activated in the SAME transaction that deactivates the failing one.
- A corrupt or partial cache entry **blocks readiness** rather than
  serving bad weights, so "roll back" never means "serve the old bytes by
  accident" — the digest pin decides.

## 5. Post-rollback

1. Preserve evidence: the rollback record (`CanaryState.history`), shadow
   comparisons (digests only), `aivo_rollback_events_total`, and the
   failing replica's deployment receipt.
2. Do **not** re-advance the rolled-back canary — cut a new candidate.
3. Record the incident against the gate that failed; a P0 blocks every
   future advance until resolved.
