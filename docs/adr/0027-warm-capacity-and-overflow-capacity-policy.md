# ADR 0027 — Warm capacity and serverless overflow: versioned capacity policy and ADR 0023 reconciliation

- **Status:** accepted (policy and validation landed; NOTHING here activates
  capacity — both pools remain under signed synthetic-only ceilings)
- **Date:** 2026-10-30
- **Owners:** model program / platform infrastructure
- **Source snapshot reconciled:** `main` at
  `5eca5a19394621b1dbf21f4d1b43c3e88506fb0a`

## Context

The warm-capacity work (one warm baseline per enabled pool, bounded
serverless overflow, no learner-visible cold start) needs a capacity
policy that cannot be confused with either the synthetic qualification
setup or a hand-edited production decision. Three documents in this
repository were drifting apart in prose:

- **ADR 0023** (2026-08-27) sized a fleet for **7B–8B models on 48 GB RTX
  6000 Ada cards** and carried a price table from that date. The current
  pools are not that fleet.
- **ADR 0024** (2026-09-08) defined the current dual pools:
  `default-tutoring` → `aivo-tutor` (Qwen3.5-35B-A3B, FP8 serving variant,
  ~35 GiB weights) and `advanced-reasoning` → `aivo-reasoner`
  (Qwen3.8-27B, bf16, ~52 GiB), both on the 80 GB A100 class, two replicas
  across two failure domains, never co-located
  (`ml/runtime/pool_profiles.py` enforces the posture).
- **Signed serving ceilings** (`serving_ceiling.py`, 2026-09-14/20) cap
  `aivo-tutor` at `internal_eval` (synthetic traffic, nothing past shadow;
  pii_leakage and curriculum_grounding failed honestly) and
  `aivo-reasoner` at `adaptation_only` (no serving evidence at all). These
  are code-enforced and pinned to the signed verdict records.

## Decision

1. **ADR 0023's sizing and price table are historical.** They were correct
   for the 7B–8B era and are kept for the record, but they size nothing
   current: the dual 80 GB pools (ADR 0024, `pool_profiles.py`, the model
   registry) are the live authority for GPU class, context bounds,
   concurrency bounds and replica posture. ADR 0023's own revisit trigger
   ("a model above ~8B qualifying for production → A100/Blackwell class")
   has fired. What survives from ADR 0023 unchanged: the gateway stays the
   gate, capacity is not permission, the balancer is the single egress
   point, and training never shares a GPU with live inference.

2. **One versioned capacity-policy document,**
   `infra/runpod/capacity/capacity-policy.v1.json`, validated by
   `infra/runpod/aivo_runpod/capacity_policy.py` and
   `ml/tests/test_capacity_policy.py`, separates three regimes:

   | Class | Capacity | Boundary |
   | --- | --- | --- |
   | `qualification` | existing min 0 / max 1 serverless profiles, `applyEnabled: false` preserved | synthetic traffic only, shadow stage, $100 / four-hour envelope, shutdown-only controller |
   | `pilot_exception` | one warm replica, bounded overflow | ships INACTIVE; needs a signed approval record (path + payloadSha256), future expiry, explicit non-production scope, declared reduced redundancy |
   | `production` | ≥2 warm replicas in ≥2 verified failure domains per enabled pool, bounded overflow | never looser than the registry's own replica posture; activation blocked until the named blockers clear |

   The validator refuses cross-application structurally: a qualification
   policy can never be applied to staging or production, a pilot exception
   can never weaken production, and loosening a referenced qualification
   profile refuses the whole policy.

3. **Signed ceilings outrank the policy.** `capacity_policy.CEILING_TWINS`
   carries the same verdict pins as the gateway's `serving_ceiling.py`
   (tests recompute every pin from the signed evidence files and compare
   the two modules). Any policy intending learner traffic for a capped
   model is a named blocker quoting the lift condition. One warm worker,
   an approved base-model label or a green infrastructure test cannot lift
   a ceiling; only a new signed verdict set meeting the lift condition
   can.

4. **Current-facts snapshot.**
   `infra/runpod/scripts/capacity_facts.py --write` derives
   `infra/runpod/capacity/current-facts.json` from committed sources only
   (registry identity/revision/digests, context and concurrency bounds,
   qualification profiles, ceilings, computed activation blockers);
   `--check` is the drift gate. Live GPU inventory, prices and volume
   observations are release-target compiler inputs, never facts this
   snapshot may assert.

5. **Cost model.** `capacity_policy.cost_worksheet` computes monthly
   estimates from verification-marked quotes
   (`infra/runpod/capacity/cost-worksheet.md`). The $100 qualification
   envelope is reported separately and never funds warm service; no quote
   in the repository is currently verified, so every total is an estimate.

6. **Nothing here mutates the provider.** `capacity_policy` is stdlib-only
   planning/validation: `dry_run_plan` always emits `dryRun: true` with an
   empty `providerMutations` list. Reconciling an approved policy against
   RunPod is later (SG-2) work behind its own durable, fenced authority;
   the evaluation controller (`serverless_control.py`) keeps its original
   shutdown-only scope.

## Activation blockers as of this ADR

From `current-facts.json` (regenerated, not asserted):

- both pools: signed ceiling forbids learner traffic
  (`internal_eval` / `adaptation_only`, synthetic only);
- both pools: no approved data center with a verified signed weights
  snapshot volume and storage binding (a 750 GB snapshot volume existing
  in US-KS-2 does not by itself satisfy the release-target binding);
- both pools: no resolved release target (signature verification, GPU
  observation, registry readback deployment/rollback ids outstanding);
- no approved monthly warm budget;
- pilot exception: inactive, no signed approval, no expiry, no scope.

## Consequences

- SG-1/SG-2 (mixed warm+serverless upstreams, durable bounded autoscaling)
  implement against this policy document instead of inventing their own
  capacity vocabulary, and their appliers must re-verify the blockers this
  module computes.
- A single-replica pilot is possible without touching production
  minimums: pin a signed approval into the `pilot_exception` class with an
  expiry and scope. Until then the exception is inert and the tests keep
  it so.
- Lifting learner-traffic blockers runs through the ceiling lift
  conditions (new signed verdict sets on real evidence), never through
  this policy file.
