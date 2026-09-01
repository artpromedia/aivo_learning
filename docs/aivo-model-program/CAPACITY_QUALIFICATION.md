# Capacity Qualification — GPU Benchmark & Load-Test Matrix

- **Starting commit (Prompt 03 branch base):** `40a4a45b2e4608006a5083b8aedecae150ab0a2d`
- **Code:** `load-tests/model-serving/` (matrix, cost model, failure/recovery),
  `ml/src/aivo_ml/capacity_probe.py` (Prompt 02 estimator + allocation test)
- **Result: `BLOCKED_REAL_ENV`.** Every matrix cell, every failure/recovery
  scenario and the cost metric report `BLOCKED_REAL_ENV` — there is no GPU
  and no serving endpoint in this environment. **No benchmark number in
  this repository is a measurement.**

## 1. The matrix

| Axis | Values |
|---|---|
| Input context | 1K · 2K · 4K · 8K · (16K only when a workload justifies it — explicit `--include-16k`) |
| Output length | 64 · 128 · 256 · 512 |
| Active generations | 1 · 10 · 25 · 50 · 100 · 200 |
| Workloads | 16: tutor conversation, Socratic hint, structured lesson JSON, parent explanation, teacher intervention, ELA adaptation, math reasoning w/ deterministic verification, sandboxed coding support, curriculum retrieval, homework image, worksheet image, diagram interpretation, multilingual, accommodation-heavy, safety refusal, prompt-injection attempt |
| Measurements | queue time · TTFT · in/out tokens per second · p50/p95/p99 · GPU utilization · GPU memory · KV-cache utilization · CPU · RAM · network · schema failures · safety failures · OOM · timeouts · cancellations · cost per request · cost per successful interaction |

**Honesty rule enforced in code:** once a concurrency stage fails for a
series, every higher stage is `NOT_RUN` — a stage the hardware could not
execute is never claimed passed (`test_higher_concurrency_is_never_claimed_after_a_failure`).

## 2. Success definition

A **successful interaction** passes ALL seven dimensions: educational
correctness · policy and accommodation adherence · safety · privacy ·
schema validity · latency SLO · no cross-tenant contamination. Anything
less is a failed interaction whose GPU cost is still charged to the
successes in the cost metric.

## 3. Selection metric

`cost_per_successful_interaction = (total GPU seconds / 3600 × $/hour) ÷
successful interactions`. Raw tokens/second is recorded as telemetry and
is structurally excluded from selection. `compare_profiles()` ranks
qualified profiles by this metric and returns `selected: null` with a
`BLOCKED_REAL_ENV` note when no profile has computable real evidence —
which is the current state.

## 4. Capacity probe (pre-flight per profile)

```bash
python3 ml/scripts/capacity_probe.py \
  --snapshot-config /models/current --quantization nf4 --mode sft \
  --context-length 16384 --batch-size 1 --grad-accum 8 --adapter-params 40000000
```
Estimate → allocation test on the real device. Exit non-zero unless the
allocation `VERIFIED_FIT`: an estimate alone is never evidence. Profiles
evaluated: RTX 6000 Ada 48GB, L40S 48GB, A100 PCIe 80GB — **neither the
48GB nor the 80GB class is assumed sufficient or required.**

**CC-02 (2026-09-01):** the probe is wired as the `capacity` step of
`infra/runpod/scripts/run_pod_qualification.sh` (intended configuration:
nf4, sft, context 16384, batch 1, grad-accum 8, 40M adapter params). The
step is `PASS` only on `VERIFIED_FIT` against the real `/models/current`
config; a run against the synthetic fixture
(`ml/tests/fixtures/probe-snapshot-config.json`) is `HOLD` even when it
verifies, and `BLOCKED_REAL_ENV` without a CUDA device — the committed
`docs/aivo-model-program/evidence/cc-02/capacity-probe.json` records
exactly that (`verifiedFit: false`, `estimatedOnly: true`). Still to be
measured on the Pod: peak allocated/reserved memory and fragmentation
margin, OOM → failed receipt with clean release, repeatability after a
clean process restart (see `RUNPOD_POD_QUALIFICATION.md`).

## 5. Failure and recovery scenarios (12, all `BLOCKED_REAL_ENV` today)

terminate replica A during load · terminate replica B during load ·
corrupt a cached model file · revoke an adapter · trip the kill switch ·
remove object-storage access · exceed tenant quota · exceed global budget ·
force OOM · introduce an unhealthy candidate revision · roll back to the
prior deployment · drain and replace a replica without dropping accepted
work.

## 6. Commands

```bash
# Matrix (BLOCKED_REAL_ENV without an endpoint; real driver on a GPU host)
python3 -c "
import sys; sys.path.insert(0,'load-tests/model-serving')
import matrix
cells = matrix.build_matrix(('rtx-6000-ada-48gb','l40s-48gb'), ('aivo-educore',))
print(matrix.to_report(matrix.run_matrix(cells, runner=None)))"

# Failure/recovery plan
python3 -c "
import sys; sys.path.insert(0,'load-tests/model-serving')
import failure_recovery as fr
print(fr.to_report(fr.run_failure_recovery(harness=None)))"
```

## 7. To unblock

Provision a Secure Cloud Pod per profile (deployment runbook), sync a
verified snapshot to the cache, point the matrix runner at the gateway,
then re-run. Only then may any cell read `PASS`, and only then can a
production GPU be selected.
