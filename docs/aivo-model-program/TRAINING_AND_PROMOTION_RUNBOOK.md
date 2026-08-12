# AIVO Model Program — Training & Promotion Runbook

- **Audited base:** `2d6779f1a07f58be52f8748c617fc2eede5392ad`
- The operational path from an idea to a production binding. Steps marked
  **[HUMAN]** are decisions automation must never make; steps marked
  **[GATE]** fail closed in code. Sections referencing Phase 2–8 machinery
  describe the system as this program builds it; `GAP_LEDGER.md` tracks
  which pieces exist at any moment.

## 0. Roles

| Role | Repository enforcement | May do |
|---|---|---|
| Platform admin | `requirePlatformAdmin` on model-program routes | operate campaigns, register bindings, promote/rollback |
| Data steward | dedicated permission on dataset routes | approve dataset versions, record grants/attestations |
| Reviewer (two-person rule) | second distinct actor id required | co-sign production promotions and dataset approvals |
| Legal/compliance | `compliance:read` queue | review license snapshots, agreements, revocations |

## 1. Dataset lifecycle (Phase 2 domain)

1. Register a training source with class + license snapshot + evidence
   (`DATA_RIGHTS_PLAN.md` §2). **[GATE]** eligibility issue list must be
   empty.
2. **[HUMAN]** record the training-use grant / owner attestation.
3. Build a manifest version: shard store writes content-addressed immutable
   shards; builder emits dedup, contamination, quality, PII reports and
   distribution stats; source weighting recorded.
4. **[HUMAN]** approve the dataset version — approval names the manifest
   digest and the report digests the approver saw. **[GATE]** unresolved
   PII or missing reports block approval.
5. Revocation at any time → tombstone; see `DATA_RIGHTS_PLAN.md` §4.

## 2. Base-model registry (Phase 3, Track-A only)

`APPROVED_BASE_MODELS` stays empty until, per candidate base:
license/weights-terms review, provenance record (artifact digest of the
downloaded weights), capability + safety evaluation under our suites, and
**[HUMAN]** approval row. "Downloadable" never implies "approved". Track-B
(from scratch) campaigns need no base approval.

## 3. Campaign lifecycle (Phase 4 state machine)

```
DRAFT → APPROVED → QUEUED → RUNNING → CHECKPOINTED* → COMPLETED
      → EVALUATING → QUALIFIED | REJECTED
QUALIFIED → REGISTERED → SHADOW → STAGING → CANARY → PRODUCTION
(any active state → CANCELLED; RUNNING → FAILED with retry policy)
```

- DRAFT pins everything: family member (must be `planned` in
  `MODEL_FAMILY_PLAN.md` **[GATE]**), track, config digest, dataset manifest
  version(s) (must be approved **[GATE]**), base model (must be approved if
  Track-A **[GATE]**), eval suite version, code SHA.
- **[HUMAN]** APPROVED requires a distinct approver.
- QUEUED → RUNNING happens ONLY in the runner (CLI on a training host or
  the K8s Job template) — **never inside an API service process** — the
  service API only flips states and validates. **[GATE]** the runner
  re-validates every pin before the first step.
- COMPLETED signs the training receipt (existing `sign_receipt`, keyring
  `AIVO_TRAINING_RECEIPT_KEY_V<N>`; fails closed without a key).
- EVALUATING runs the pinned eval suite version against the artifact;
  produces the scorecard binding: model family/version, artifact digest,
  dataset manifest digests, receipt digest, eval suite version, code SHA,
  runtime image digest, data origin, prompt versions.
- QUALIFIED **[GATE]**: every blocking category passes. REJECTED is
  terminal for the artifact (a new campaign, never a re-roll of the row).

## 4. Registration and the promotion ladder (Phases 7–8)

1. REGISTERED: `POST /internal/deployments` — **[GATE]** the route verifies
   the receipt (`verify_receipt`) and `evaluate_promotion(receipt, stage,
   keyring)` for the requested stage, plus scorecard-digest match. No
   receipt, no binding. Legacy bindings follow the migration ADR
   (`unverified_legacy` explicit status — never silent grandfathering).
2. SHADOW: mirrored traffic only; compare against hosted baseline. Minimum
   soak + no safety regressions before STAGING.
3. STAGING: internal tenants; full eval suite re-run on the SERVED runtime
   (not just the training-side artifact).
4. CANARY **[GATE + HUMAN]**: two-person promotion; rollout percentage and
   tenant-eligibility controls in ai-svc routing; canary cohorts pinned;
   fallback-rate telemetry compared against SLO — breach halts the canary
   automatically and re-routes to hosted fallback.
5. PRODUCTION **[HUMAN]**: sustained canary criteria (duration, volume,
   SLO adherence, safety-incident zero-count) recorded on the binding.
   Hosted fallback REMAINS configured — removing it is a separate decision
   gated on sustained production history, never part of a promotion.
6. Rollback: `rollback_deployment_id` chain; one command/API call; the
   canary halt uses the same path automatically.

## 5. Kill switches and levers (all exist or are added by this program)

| Lever | Effect |
|---|---|
| `AIVO_MODEL_KILL_SWITCH` | gateway refuses invokes (exists) |
| `AIVO_SELF_HOSTED_FIRST=off` | ai-svc routes everything hosted (exists) |
| Circuit breaker (`AIVO_SELF_HOSTED_RETRY_SECONDS`) | automatic per-model suppression (exists) |
| Canary halt (SLO breach) | automatic stage rollback (Phase 8) |
| Ranker kill switch | `aivo-policy` shadow scoring off (Phase 9) |
| Per-campaign cancel | any active state → CANCELLED (Phase 4) |

## 6. What operators must never do

- Train in an API service container "just to test".
- Register a binding by inserting a `model_deployment_bindings` row directly
  (the receipt gate lives in the route; direct writes are an audited
  incident).
- Re-use a REJECTED artifact under a new version string.
- Describe a pipeline, checkpoint, or synthetic CPU test artifact as "a
  trained AIVO model" in any user-facing or sales-facing material. The bar
  for that claim is: artifact + digest + signed receipt + scorecard +
  deployment binding, all linkable.
- Remove hosted fallback configuration on the strength of a good week.
