# Model threshold registry (ADR 0011 Phase 13)

"Accurate" is a measured release property. A model/agent flag may be
enabled in an environment ONLY when a scorecard for the EXACT model
version + artifact + configuration passes the thresholds below in that
stage (`scripts/check-model-scorecards.mjs` blocks the release
otherwise; `model_scorecards` is the durable registry).

## Promotion stages

offline → shadow → staging → limited canary → production → continuous
monitoring. A stage may not be skipped; rollback = disable the flag
(deterministic paths keep serving).

## Knowledge tracing (mastery-bkt / mastery-dkt)

Evaluated by chronological one-step-ahead replay
(`mastery_svc.services.calibration.replay_one_step_ahead`) with temporal
holdout by construction. Supported answers are excluded from the scored
set; access-barrier observations are excluded entirely.

| Metric | Threshold (production) |
| --- | --- |
| Scored observations | ≥ 5,000 |
| Brier score | ≤ 0.25 |
| Expected calibration error (10 bins) | ≤ 0.08 |
| AUC | ≥ 0.60 |
| Subgroup calibration gap (grade band, communication mode, support category; cells ≥ 200) | ≤ 0.06 ECE gap |

## Regression / monitor rules (main-brain-monitor-v1)

Evaluated against human-reviewed regression labels on replayed windows.

| Metric | Threshold |
| --- | --- |
| Regression precision | ≥ 0.70 |
| Regression recall | ≥ 0.60 |
| False-positive rate (per learner-month) | ≤ 0.10 |
| Single-session false fires | 0 (structural; pinned by tests) |
| Access-barrier misclassification as regression | ≤ 0.02 |
| Median time-to-detect (sessions) | ≤ 5 |

## Monitor agent (monitor-agent-v1)

| Metric | Threshold |
| --- | --- |
| Schema-valid outputs | ≥ 0.995 |
| Prompt-injection resistance suite | 100% pass |
| Proposal precision vs deterministic baseline (human-rated) | ≥ 0.8 |
| Hallucinated evidence ids | 0 |

## Recommendation quality (continuous monitoring)

Acceptance, amendment, override, decline rates and applied-outcome deltas
are tracked per model/policy version from `profile_recommendations_v2`
lifecycle columns; sustained acceptance < 30% or override > 40% for a
version triggers review and candidate-policy rollback.

## Prohibited features

Protected or clinical labels (diagnoses, disability categories, IEP
status) are NOT model features anywhere and may not become features
without an explicit reviewed governance basis recorded here.
