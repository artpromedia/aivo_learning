# Cost Model — Cost per Successful Learner Interaction

- **Starting commit (Prompt 03 branch base):** `40a4a45b2e4608006a5083b8aedecae150ab0a2d`
- **Code:** `load-tests/model-serving/cost_model.py`
- **Current value: `BLOCKED_REAL_ENV`.** No GPU, no endpoint, no
  measurements. The calculator **refuses** to produce a number from fewer
  than 100 real samples rather than estimating one.

## 1. Definition

```
cost_per_successful_interaction = (total GPU seconds ÷ 3600 × $/GPU-hour)
                                  ÷ number of SUCCESSFUL interactions
```

A **successful interaction** passes ALL of: educational correctness ·
policy and accommodation adherence · safety · privacy · schema validity ·
latency SLO · no cross-tenant contamination.

Failed interactions still consume GPU seconds, and that cost is carried by
the successes. This is deliberate: a fast, cheap GPU with a high failure
rate loses to a slower one that actually produces usable tutoring.

## 2. Why not tokens per second

Raw input/output tokens per second is **telemetry, never the selection
metric** — it is recorded in the matrix and structurally excluded from
selection (`PROHIBITED_SELECTION_METRICS`, and the bake-off suite from
Prompt 02 enforces the same rule). A model that streams quickly but fails
schema validation or leaks across tenants has an *infinite* cost per
successful interaction.

## 3. Inputs required (none available today)

| Input | Source | Status |
|---|---|---|
| GPU $/hour per profile | RunPod Secure Cloud pricing at deploy time | not recorded (no deployment) |
| GPU seconds per request | runtime telemetry | `BLOCKED_REAL_ENV` |
| Per-dimension verdicts | aivo-ali eval suite + gateway safety/schema checks | `BLOCKED_REAL_ENV` |
| Sample count ≥ 100 | load-test matrix run | `BLOCKED_REAL_ENV` |

## 4. Worked shape (illustrative only — NOT a measurement)

With 100 samples, 80 successful, 100 GPU-seconds total at $3.60/GPU-hour:
total cost $0.10 → cost per request $0.001 → **cost per successful
interaction $0.00125**. This appears here only to show the arithmetic and
is exercised as a unit test; it is not evidence about any real model,
GPU or deployment.

## 5. Profile comparison

`compare_profiles()` ranks qualified profiles (RTX 6000 Ada 48GB, L40S
48GB, A100 PCIe 80GB) by this metric. A profile without a computable cost
cannot win; when none has real evidence the result is
`selected: null` with a `BLOCKED_REAL_ENV` note — the current state, and
the reason **no production GPU has been selected**.

## 6. Budget enforcement (live today)

Independent of selection, the gateway enforces a monthly GPU budget per
tenant and sheds with `monthly-gpu-budget-exhausted` before any GPU second
is spent (`request_controls.py`), and `cost_budget_breach` is an automatic
canary-rollback trigger.

<!-- CC-36: measured-only selection — begin -->

## 7. CC-36 (2026-09-03): selection structurally refuses estimates

- Every `InteractionSample` and every cost report now carries `measured`
  (sticky-false: one unmeasured sample makes the whole report an
  estimate). Per-dimension verdicts come from
  `load-tests/model-serving/success_criteria.py` — a dimension that was
  not evaluated is a FAILED dimension, never a pass.
- `select_hardware(per_profile, rate_evidence)` is the ONLY selection
  entry point. It raises `SelectionRefused` (`BLOCKED_REAL_ENV`) unless a
  profile has `measured: true`, a computable cost AND
  `GpuRateEvidence` with admissible provenance: the $/hour figure must
  come from a `runpod-billing-export` or `runpod-control-plane-record`
  (content-addressed with its sha256) — the same rule as
  `infra/runpod/aivo_runpod/costevidence.py`. A remembered pricing-page
  number is refused by name (`rate-source-not-admissible`).
- The refusal is itemised: the result names every refused profile and
  why (`not-measured`, `no-computable-cost`, `no-rate-evidence`), so an
  operator can see exactly which evidence is missing.
- Proof: `load-tests/tests/test_cost_selection.py` — the local fake
  runtime reproduces the §4 worked shape exactly ($0.00125) and every
  fake row is refused by selection; the cheapest profile loses when its
  evidence is an estimate.
- Current value of every input in §3: still `BLOCKED_REAL_ENV`. **No
  production GPU is selected**, and the code now makes selecting one
  without measurements impossible rather than merely discouraged.

<!-- CC-36: measured-only selection — end -->
