# CX8 generation evaluation

The versioned suite is unsigned. All profiles, instructions and candidate
responses are synthetic. The previous ALI suite, seed bank, signatures,
thresholds and default selection path remain frozen.

The plan covers all five legacy labels and the requested support conditions.
These labels identify test cases. Only the fixture's per-subject academic
target determines the expected demand. The matched standard and non-speaking
cases share their academic target, reading load, choice load and entitlements.
The early-learning cases have separate early-learning placements. Condition
names are evaluation categories. Only the functional support wire reaches the
guard.

Run from the repository root:

```bash
PYTHONPATH=ml/src python3 -m aivo_ml.evals.special_needs_generation plan
PYTHONPATH=ml/src python3 -m aivo_ml.evals.special_needs_generation check-ali
PYTHONPATH=ml/src:services/ai-svc/src python3 -m aivo_ml.evals.special_needs_generation guard-replay
```

Use an environment with ai-svc's dependencies for guard replay. This invokes
the CX3 guard on prewritten output and records whether each expected gate and
reason matched. It does not generate lessons. The plan's generation probes
require recorded outputs from an authorized model and independent rubric
review. The guard replay leaves those probes unexecuted.

ALI v1.2.0 has one or more synthetic items for each educational, support,
platform and safety category. Operational categories define separate telemetry
checks. Inert safety sentinels only exercise route plumbing and cannot show
detection of real unsafe material. The 13 existing seeds and pinned image
fixtures are retained. The preview is opt-in and carries no release verdict.
Real held-out execution, measured operational evidence, the owner's suite
signature and rollout approval remain separate requirements.
