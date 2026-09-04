# Implementation Sequence — Model-Plane Remediation

- **Starting commit:** `22a45266b1bfbb93537ec2dbd99dae5425be44bf`
- **Source of truth:** [`REDTEAM_GAP_LEDGER.json`](./REDTEAM_GAP_LEDGER.json).
  This document orders that ledger into buildable waves and states what is
  already done on this branch.
- **Production decision throughout:** **HOLD** until Wave 4 completes and a
  production-grade artifact clears real GPU training + a real baseline
  evaluation.

Each wave lists gap ids, why it is sequenced there, and its dependency. A wave
does not start until its dependencies are green.

> **CC-37 status update (2026-09-03, HEAD `feca6ca27ff96561f5ed560d1c7f7ab107cb0b1f`) —
> independent certification:** Waves 0–3 are verified complete at HEAD (32 of 42 gap-ledger
> rows PASS; every named CI gate green with self-tests; the Wave-1/2/3 items below that read
> as open were closed by CC-05..CC-12 and follow-ups — the gap ledger rows carry the
> per-item proof). Still open inside Waves 1–3: `P1-COMPETING-MASTERY-WRITERS` (16 ratcheted
> `CC-08-HOLD-*` writers), `P2-EGRESS-MONITORING` (counter never incremented, no /metrics),
> and 3 new CC-37 P2 rows (`NEW-CC37-*`). **Wave 4 has not started and remains
> BLOCKED_REAL_ENV** (no GPU/credentials/corpus/human approvals). Production decision stays
> **HOLD**; every family is HOLD at offline/shadow and NO_GO at staging/canary/production
> (`evidence/cc-37/decisions.json`).

## Wave 0 — DONE on this branch (repository-local P0 foundation)

Proven with tests; no production/GPU dependency.

| Gap | What shipped |
|---|---|
| `P0-CONFIG-FAILCLOSE` | Fail-closed production config validator (7 conditions) + boot lifespan + 32 tests + self-test |
| `P0-TRUTH-FILE` | `MODEL_PROGRAM_TRUTH.json` (honest, machine-readable) |
| `P0-CI-TRUTH-GATE` | `check-model-program-truth.mjs` — contradiction gate, 16-case self-test, wired into `ci.yml` + release gate |
| `P0-CONTRACT-TESTS` | 5 invariants proven (18 TS + 22 Python tests) |
| `P0-AUTH-STATIC-TOKEN` (design) | `PRODUCTION_AUTH_MIGRATION.md` — no production change made |
| `P2-DOCS-STALE-CORRECTED` | `ml/README.md` + `CURRENT_STATE_AUDIT.md` corrected to match the truth file |

## Wave 1 — Close the ungoverned generation paths (P0/P1, no GPU)

Highest residual risk: generation that reaches a hosted provider outside the
governed plane, and mastery/Brain writes outside the owning services.

1. `P0-WEB-BRAIN-THIRD-INFERENCE-PATH` — route the `apps/web` brain generation
   through `ai-svc` (self-hosted-first) or the model-serving gateway; remove the
   direct provider SDK from the app. Keep per-student LoRA retired (already
   `legacy-opt-in`). **Depends on:** nothing. **Largest single item.**
2. `P1-BRAIN-SVC-HOSTED-GATEWAY` — classify each `brain-svc` generation path;
   route learner-facing generation through the sanctioned plane; isolate,
   budget, and access-control the operator playground. **Depends on:** 1
   (shared routing pattern).
3. `P1-COMPETING-MASTERY-WRITERS`, `P1-LEARNING-COMPLETE-CLIENT-MASTERY` —
   classify each writer to `brain_states`/mastery as governed projection vs
   competing writer; route competing writers through the owning service; stop
   trusting client-supplied `masteryUpdates`. **Depends on:** an ownership
   decision per writer (some are `NEEDS_HUMAN_DECISION`).

Acceptance: no learner-facing generation reaches a hosted provider outside
`ai-svc`/model-serving; a single system of record per mastery/Brain field.

## Wave 2 — Defense-in-depth + contract/DB hardening (P1, no GPU)

The code-half enforcement already holds; this wave closes the gaps beneath it.

1. `P1-NETPOLICY-ORPHAN` + `P2-KUSTOMIZE-RENDER-GATE` — confirm the deploy
   mechanism with infra, wire the model-serving egress NetworkPolicy into the
   applied set, and add a CI kustomize-render + kubeconform gate so an orphaned
   resource fails. **This is the item this prompt deliberately did NOT touch**
   (changing the applied manifest set is an active network-config change).
2. `P1-HELM-NETPOL-DEAD` — render a NetworkPolicy template from the Helm values
   (candidate: port the stale branch's template after review).
3. `P1-JSONSCHEMA-REFINEMENTS-DROPPED` — encode the traffic-stage real-data +
   rollback constraints in the generated JSON Schema (`allOf/if-then`) or route
   non-TS consumers through a validator.
4. `P1-DB-NO-CHECK-CONSTRAINTS`, `P1-SCORECARD-TABLE-NO-ORIGIN` — new migration
   (number `0243+`, never the stale `0225`) adding CHECK constraints for
   traffic-stage real-data + rollback + stage enum, and a `data_origin` column
   on `model_scorecards` if it gates any traffic decision.
5. `P2-GATEWAYROUTE-WEAK`, `P2-INVOKE-UNBOUNDED` — tighten the `gatewayRoute`
   shape; add request-size / output / concurrency bounds to the gateway.

Acceptance: the traffic-stage invariants are enforced at the DB, the JSON
Schema, and the gateway — not only in TS/Python app code.

## Wave 3 — Privacy + operability edges (P2, no GPU)

1. `P2-BASELINE-IMAGE-TENANT-SPOOF` — authenticate tenant context (no
   client-asserted `tenant_id`) on budget-attributed endpoints.
2. `P2-SHARED-MEDIA-CACHE` — tenant-scope the generated-image cache key/volume.
3. `P2-LEARNER-PAYLOAD-IN-LOGS` — remove learner content from logs; log
   hashes/ids (follow the routing-receipt pattern).
4. `P2-NO-LARGE-WEIGHTS-GATE`, `P2-EGRESS-MONITORING` — add the large-weights CI
   gate (candidate: port the stale `check-no-large-weights.mjs`) and a detective
   alert on model-serving egress to a hosted-provider host.
5. `P1-EVAL-RUNNER-VOID` — fix the eval harness so it produces real per-category
   results on the toy artifact (CPU) — the prerequisite for any real baseline.

Acceptance: no learner content leaves the plane in logs/cache; the eval harness
produces real (toy-scale) results.

## Wave 4 — Real-environment qualification (BLOCKED_REAL_ENV)

Cannot start until Waves 1–3 are green AND real GPUs/credentials exist.

1. Acquire a production-scale, license-cleared corpus (`DATA_RIGHTS_PLAN.md`).
2. Approve a base model into `APPROVED_BASE_MODELS` with a completed
   compatibility + security + license review (track-a) — or run track-b at
   scale.
3. Real GPU training → real baseline evaluation across all 14 categories → GPU
   qualification (smoke + FSDP2).
4. `P0-AUTH-STATIC-TOKEN` Phase 3 — enforce workload identity / mTLS / signed
   assertions in production (separate gated change; `PRODUCTION_AUTH_MIGRATION.md`).
5. Promote via the receipt gate (offline → shadow → staging → canary →
   production), each stage with a real-data scorecard and a rollback target.

Only after Wave 4 does the production decision change from **HOLD**.

## Sequencing rationale

- Wave 0 (done) makes fabricated readiness and unsafe config **fail CI/boot**,
  so no later wave can silently regress into a false PASS.
- Wave 1 removes the paths that could leak learner data to a hosted provider or
  corrupt official state — the outcomes the ownership charter most protects.
- Waves 2–3 are pure hardening with no external dependency, so they proceed in
  parallel with Wave 1 where teams differ.
- Wave 4 is the only wave that requires GPUs/credentials; everything provable
  in-repo is done first, so the real-environment spend is gated behind a clean,
  fully-enforced plane.
