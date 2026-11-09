# ADR 0018 — Model deployment registration verifies training receipts

- **Status:** accepted
- **Date:** 2026-08-11
- **Owners:** model program (Model Training Operationalization, Phase 7)

## Context

`model_deployment_bindings` (migration 0201) enforced contract shape, the
stage ladder, real-data scorecards at traffic stages and rollback
pointers — but trusted one upstream claim it could not check: that the
artifact being registered was actually TRAINED, on text AIVO was licensed
to use. `aivo_ml.receipts` was built to carry that evidence (signed
HMAC-SHA256 receipts binding an artifact digest to its corpus manifest,
tokenizer, config, dedup/contamination reports and honest run status),
and `evaluate_promotion(receipt, stage)` was built to be the gate — but
nothing consumed it. Registration was fail-open on provenance.

## Decision

1. **`POST /internal/deployments` requires the signed training receipt**
   and refuses the binding unless ALL hold:
   - `verify_receipt` passes (well-formed, completed run, signature valid
     under the `AIVO_TRAINING_RECEIPT_KEY_V<N>` keyring — a service
     without the key refuses everything rather than skipping the check);
   - `evaluate_promotion(receipt, stage)` allows the requested stage
     (staging+ requires `data_origin == "real"` — invariant 19; traffic
     stages require a contamination scan);
   - the receipt's artifact digest, model id and model version equal the
     binding's.
   The verified receipt and its payload digest are stored ON the binding
   (`receipt`, `receipt_digest`, `receipt_status='verified'` — migration
   0215) so the registry row carries its own evidence.

2. **Legacy rows are explicitly `unverified_legacy`, never grandfathered.**
   Migration 0215 backfills every pre-gate row to
   `receipt_status='unverified_legacy'`. A CHECK constraint makes
   `verified` impossible without the stored receipt + digest. The status
   is visible on `GET /deployments`.

3. **Legacy rows cannot justify promotion.** The stage-ladder predecessor
   check now requires the prior rung to be `verified` — an
   `unverified_legacy` binding may keep serving where it already is (an
   operator decision to retire it is separate and explicit), but nothing
   climbs on it. The migration path for a legacy binding is
   re-registration through the gate with its real receipt; a binding with
   no receipt to show was never evidenced and must be re-trained or
   retired.

4. **Rollback is one call.**
   `POST /internal/deployments/{id}/rollback` deactivates the binding and
   re-activates its `rollback_deployment_id` target, refusing when there
   is no target, the target is missing, or the target serves a different
   (model, stage). This is the binding-side half of the automatic canary
   halt (the routing-side half lives in ai-svc's SLO halt).

## Consequences

- No new binding can exist without verified training evidence; the stage
  ladder rests on verified rungs only.
- Deployed environments (none exist for this service today) that carry
  pre-gate rows will see them as `unverified_legacy` after 0215 — an
  explicit, queryable inventory of what predates evidence instead of a
  silent blur.
- Registration callers (the campaign pipeline) must pass the signed
  receipt; the campaign domain already stores it at completion, so the
  wiring cost is one field.
- The compat window policy: `unverified_legacy` bindings keep serving
  until re-registered or retired by an operator; they never promote.
