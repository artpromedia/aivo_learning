# Day-one GO / HOLD matrix (design intent — flip only with verification receipts)

| Surface / capability | Day-one call | Condition |
|---|---|---|
| Learner Today + why-this + fallback | GO | plan service live; fallback library certified |
| Keep-It-Fresh reviews | GO | scheduler calibrated (Brier ≤ 0.12 on pilot) |
| Idea checks (repair) | GO (en) / HOLD (new detectors) | precision ≥ 0.8 reviewed; severity-0 high FPs |
| Oral Reading en-US | GO | ASR p95 < 2s; uncertainty-confirm flow verified |
| Oral Reading es-MX | HOLD → text mode | qualification incomplete (honest copy ships) |
| Math work camera/ink | GO | confirm-before-score verified; typed parity |
| Languages: en full · es lessons · ar interface+RTL | GO as labeled | locale matrix receipts; no silent fallback |
| Parent overview/profile/supports/timeline/digest/privacy | GO | revision + receipts APIs; digest partial-data sections |
| Teacher class/queue/evidence/coplan/reports | GO | queue receipts; exclusion semantics |
| Content studio | GO | deterministic answer-key gate mandatory |
| Care team (scoped) | GO | relationship scope tests green |
| Adaptive Intelligence Ops | GO (read) / guarded actions step-up | telemetry feeds; receipts signing |
| On-call mobile | GO read-only | no guarded mutations on phone |

Standing HOLD triggers: any mock/stub capability detected in prod · aggregate hiding a high-severity FP · digest rendering zeros for missing data · required support appearing in a removal experiment.
