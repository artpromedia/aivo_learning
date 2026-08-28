# Shadow & Canary Runbook

- **Starting commit (Prompt 03 branch base):** `40a4a45b2e4608006a5083b8aedecae150ab0a2d`
- **Code:** `services/model-serving-svc/src/model_serving_svc/rollout.py`
- **Status:** ladder implemented and proven (17 rollout tests). **No shadow
  or canary is running** — no deployed candidate exists (`BLOCKED_REAL_ENV`).

## 1. The ladder (existing, not replaced)

`offline → shadow → staging → canary → production`. Registration remains
`POST /internal/deployments` behind the ADR-0018 signed-receipt gate, the
stage ladder and the rollback requirement. Prompt 02's pipeline can emit
`offline` or `shadow` only; this runbook covers the traffic stages above.

## 2. Shadow

Rules, structural in `shadow_comparison_record()`:

- the existing **production response remains authoritative** and is what
  the learner receives;
- the candidate output is **never shown to the learner**;
- a candidate failure **cannot affect** the learner response — it is
  recorded as `shadowAvailable: false` with the error and nothing else;
- comparisons store **digests and classifications only** — no raw learner
  content, no prompts, no outputs;
- **no shadow output updates learner state** (`learnerStateWrites: 0`; the
  record feeds no writer by construction);
- shadow evidence carries quality, safety, schema, latency and cost.

```bash
# Start shadow: register the candidate at stage `shadow` (receipt-gated),
# then enable shadow routing for the model.
python3 -c "
import sys; sys.path.insert(0,'ml/src')
from aivo_ml.promotion import build_candidate_registration
print(build_candidate_registration(
  model_id='aivo-educore', model_version='ali-0.1.0',
  artifact_digest='sha256:…', stage='shadow',
  scorecard={...}, training_receipt={...},
  gateway_route='model-serving-svc:/v1/aivo-educore/invoke',
  activated_at='…',
  offline_gate_evidence=[{'gate':'aivo-ali-eval','status':'PASS'},
                         {'gate':'capacity-probe','status':'PASS'}]))"
```

## 3. Canary

Stages: **1% → 5% → 25% → 50% → 100%**. Routing is tenant-sticky
(deterministic hash of the tenant boundary under a server-side salt), so a
tenant does not flap between candidate and production mid-session.

**A stage NEVER advances because a timer elapsed.** Every advance requires
all eleven gates:

| Gate | Meaning |
|---|---|
| `minimum_sample_size` | enough traffic to be meaningful |
| `approved_scorecard` | a real-data scorecard for this exact artifact |
| `no_unresolved_p0_incident` | no open P0 |
| `no_cross_tenant_violation` | zero cross-tenant events |
| `no_pii_leakage` | zero PII findings |
| `no_safety_regression` | safety not worse than production |
| `no_schema_regression` | schema validity not worse |
| `latency_within_slo` | p95/p99 inside the approved SLO |
| `cost_within_budget` | inside the approved budget |
| `rollback_target_healthy` | the prior deployment can take traffic now |
| `human_release_authority_approval` | a dated, attributed, rationalized decision |

```bash
# Advance one stage (refused without every gate AND the human approval)
python3 -c "
import sys; sys.path.insert(0,'services/model-serving-svc/src')
from model_serving_svc.rollout import CanaryState, GateEvidence, ADVANCE_GATES
state = CanaryState('dep-candidate', 'dep-previous')
evidence = [GateEvidence(g, True, 'measured') for g in ADVANCE_GATES
            if g != 'human_release_authority_approval']
print(state.advance(evidence, {'approver':'release.authority',
                               'decidedAt':'2026-08-28T12:00:00Z',
                               'rationale':'all gates green'}))"
```

## 4. Automatic rollback (no human required)

Any of these trips an immediate rollback to the named target, resetting
the stage to 0: `cross_tenant_violation`, `pii_leakage`,
`safety_regression`, `schema_regression`, `latency_slo_breach`,
`cost_budget_breach`, `error_rate_breach`. A rolled-back canary cannot be
advanced again — a new candidate must start a fresh rollout.

**Asymmetry by design:** rollback is automatic; promotion always requires
a human.

## 5. Dashboards & alerts

Dashboards: model health · replica health · latency · throughput · queue ·
GPU memory · KV cache · errors · safety · schema validity · tenant quota ·
cost · shadow comparison · canary regression · rollback status. Every
panel uses the closed label vocabulary in `observability.py` — no raw
tenant/learner/email/school identifiers.

Alerts carry owner, severity, runbook link and the rollback instruction;
the automatic-rollback triggers above are the paging set.

## 6. To unblock

A shadow needs a registered candidate (real snapshot + signed receipt +
scorecard) and a serving endpoint. Both are `BLOCKED_REAL_ENV` today.
