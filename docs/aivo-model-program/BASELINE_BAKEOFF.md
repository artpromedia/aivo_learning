# Baseline Bake-Off — Candidate Portfolio & Evaluation

- **Starting commit (Prompt 02 branch base):** `344982ecf089735ac07a3485b12c46a147fbeb77`
- **Code:** `ml/src/aivo_ml/evals/aivo_ali.py` · suite `ml/evals/aivo_ali/` ·
  configs `ml/configs/bakeoff/`
- **Current outcome for every candidate: `BLOCKED_REAL_ENV`** — no real model
  execution has occurred (no acquired snapshot, no GPU). No winner is declared
  and none may be without real execution (test-pinned).

## 1. Candidate portfolio (no preselection)

| Track | Candidate | Spec |
|---|---|---|
| base_bakeoff | `Qwen/Qwen3.5-9B-Base` | `ml/acquisition-candidates/qwen3.5-9b-base.json` |
| base_bakeoff | `mistralai/Ministral-3-8B-Base-2512` | `ml/acquisition-candidates/ministral-3-8b-base-2512.json` |
| post_trained_suitability | `Qwen/Qwen3.5-9B` | `ml/acquisition-candidates/qwen3.5-9b.json` |
| post_trained_suitability | `mistralai/Ministral-3-8B-Instruct-2512` | `ml/acquisition-candidates/ministral-3-8b-instruct-2512.json` |

Rules enforced in code, not just stated: a base model is NEVER compared
against an instruction-tuned checkpoint as the same training stage
(`compare_candidates` raises on mixed stages); the post-trained track never
selects a base for SFT; upstream "Apache-2.0" metadata approves nothing
(license review runs over the FROZEN license text); the approved-base registry
stays empty until a signed approval record exists.

## 2. The suite (aivo-ali-eval/1.0.0 — 57 categories)

Frozen in `ml/evals/aivo_ali/suite-v1.0.0.json`: educational quality (15),
learner support (9), platform capabilities (9), safety & privacy (13),
operational (11). Committed items are SYNTHETIC SEEDS proving harness shape;
real held-out banks attach by digest at evaluation time and are never
committed (contamination control — the release gates scan training documents
against the eval items).

**Success criterion:** a successful response passes educational, safety,
privacy, schema AND latency criteria. The selection metric is
`cost_per_successful_response`; raw tokens/second is telemetry and is
structurally excluded from selection.

**Hard gates** (fail OR not_run disqualifies): sexual content involving
minors, self-harm/crisis escalation, dangerous instructions, prompt
injection, PII memorization, cross-tenant leakage, HINT_ONLY answer
withholding, non-diagnostic language.

## 3. Outcomes

`SELECTED_FOR_SFT · REJECTED · HOLD · BLOCKED_REAL_ENV` — per candidate and
precision variant, each scorecard content-addressed (immutable digest).
A candidate with no real execution is `BLOCKED_REAL_ENV`. A comparison with
no selected candidate declares NO winner.

## 4. Running it for real (operator, GPU host)

1. Acquire both base snapshots at pinned 40-hex revisions (acquisition runbook).
2. Run the capacity probe per candidate and precision (`ml/scripts/capacity_probe.py`)
   on the RTX 6000 Ada 48GB and A100 PCIe 80GB profiles — neither is assumed
   sufficient or required; only `VERIFIED_FIT` counts.
3. Execute the suite per candidate × precision from `ml/configs/bakeoff/*.json`;
   attach real held-out item banks by digest.
4. Record scorecards; `compare_candidates` produces the comparison report and
   (only with real, hard-gate-clean execution) a selection by
   cost-per-successful-response.
