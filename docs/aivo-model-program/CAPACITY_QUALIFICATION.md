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

<!-- CC-36: topology, measured-only selection, benchmark plan — begin -->

## 8. CC-36 (2026-09-03): topology qualification, measured-only selection, benchmark plan

**Result: still `BLOCKED_REAL_ENV`.** No GPU, no Pod, no credential and no
approved pinned bundle exist in this environment; nothing below is a
measurement. What changed: the machinery is now fail-closed END TO END —
selection is structurally impossible without measured evidence, the
failure catalogue is proven against local fakes, and the render gates
assert the two-replica topology and the canary allowlist shape.

### 8.1 The training A100 is NOT the HA topology

The single `aivo-ali-training-a100` Pod is a TEMPORARY training resource:
`workload: training`, `maxReplicas: 1`, writable workspace, terminated
after each qualified campaign. It is structurally disjoint from the
production inference topology (two independent read-only replicas,
`aivo-ali-inference-a`/`-b`, distinct data centers, distinct identity).
Enforced, not asserted: `RUNPOD-TOPOLOGY` in
`scripts/ci/check-model-serving-manifests.mjs` fails the gate if the
training config gains replicas or an inference replica reuses its
identity, and `load-tests/tests/test_benchmark_records.py::test_the_training_a100_is_not_the_ha_topology`
pins the same facts.

### 8.2 Success definition and measured-only selection (code, tested)

- `load-tests/model-serving/success_criteria.py`: an interaction is
  successful ONLY when all seven dimensions carry an explicit `PASS`; a
  missing or `NOT_EVALUATED` dimension is a failure; unknown/duplicate
  dimensions are refused; `measured` is sticky-false.
- `cost_model.py`: every sample and every cost report carries `measured`;
  `select_hardware()` REFUSES (raises `SelectionRefused`, message
  `BLOCKED_REAL_ENV`) any profile whose report is not `measured: true`,
  whose cost is not computable, or whose $/hour rate lacks admissible
  provenance (`runpod-billing-export` / `runpod-control-plane-record`
  with a sha256 of the export — mirroring `aivo_runpod/costevidence.py`;
  a typed-in price is an estimate and is refused).
- `matrix.py`: `CellResult.measured` + `selection_rows()` — only PASS
  rows with the FULL measurement schema (TTFT, p50/p95/p99, tokens/s,
  queue, GPU/KV memory, CPU/RAM/network, failure classes, cost/request,
  cost/successful interaction) and `measured=True` are selection-eligible.
- Proof with the local fake runtime (`fake_cluster.fake_matrix_runner`):
  the harness computes cost-per-successful-interaction exactly
  ($0.00125 on the worked shape) AND every fake row is refused by
  selection — `load-tests/tests/test_cost_selection.py`.

### 8.3 Failure/recovery catalogue (15 scenarios)

CC-36 adds `partition_network_between_gateway_and_replica`,
`rotate_workload_identity` and `revoke_a_training_source` to the twelve
in §5. Every scenario is proven against the deterministic local fake
cluster (`fake_cluster.py`; one test per scenario in
`load-tests/tests/test_failure_recovery_fakes.py`), including: kill
switch sheds before any replica accepts work, a corrupt cache blocks
readiness by digest, loss of BOTH replicas sheds rather than serving
unverified bytes, quota shed isolates tenants, drain finishes accepted
work with zero drops. Real-cluster execution of the same catalogue is
`BLOCKED_REAL_ENV`; the operator runs, per scenario, against the
deployed replicas:

```bash
# fail over: terminate one replica under load (repeat for -b)
python3 infra/runpod/scripts/deploy.py drain \
  --config infra/runpod/deployments/aivo-ali-inference-a.json --pod-id <id> \
  --balancer-urls <balancer-1,balancer-2> --state-dir "$STATE/a" --max-inflight-wait-seconds 300
# cache corruption: overwrite one shard on the volume, then verify readiness fails
python3 infra/runpod/scripts/sync_model_cache.py verify \
  --cache-dir /models/<entry> --expected-digest sha256:<pinned>
# kill switch (cluster-wide, registry-backed)
curl -sS -X POST "$GATEWAY/api/model-serving/internal/kill-switch" \
  -H "authorization: Bearer <kill-switch-scope token>" \
  -d '{"modelId":"aivo-educore","engaged":true,"reason":"failure drill"}'
# then drive the catalogue and record honest outcomes
python3 -c "
import sys; sys.path.insert(0,'load-tests/model-serving')
import failure_recovery as fr
print(fr.to_report(fr.run_failure_recovery(harness=<real cluster driver>)))"
```

### 8.4 Benchmark plan per Secure Cloud profile (all `BLOCKED_REAL_ENV`)

Additive benchmark templates live in
`infra/runpod/deployments/benchmarks/` — `aivo-ali-bench-rtx6000ada`,
`aivo-ali-bench-l40s`, `aivo-ali-bench-a100-80gb` — digests `null` on
purpose; `deploy.py plan` refuses each until an operator pins the real
image + snapshot digests. Each carries hard spend/idle caps
(`hardStopAtCeiling`, `idleShutdownMinutes`, `maxTotalSpendUsd`), no
ports, the read-only serving principal. Per profile, the operator:

```bash
# 1. pin the real digests into the benchmark template, then
python3 infra/runpod/scripts/deploy.py plan \
  --config infra/runpod/deployments/benchmarks/aivo-ali-bench-rtx6000ada.json
python3 infra/runpod/scripts/deploy.py create \
  --config infra/runpod/deployments/benchmarks/aivo-ali-bench-rtx6000ada.json \
  --state-dir "$STATE" --budget-ledger "$LEDGER"   # P09: under a resident `deploy.py supervisor run`
# 2. sync + verify the pinned bundle (SHADOW_CANARY_RUNBOOK.md §7), then run
#    the FULL matrix against the Pod's gateway with real evaluators:
python3 -c "
import sys; sys.path.insert(0,'load-tests/model-serving')
import matrix
cells = matrix.build_matrix(('rtx-6000-ada-48gb',), ('aivo-educore',))
print(matrix.to_report(matrix.run_matrix(cells, runner=<real endpoint driver>)))"
# 3. export the billing record for the Pod's lifetime (cost evidence),
#    terminate the Pod, and repeat for l40s-48gb and a100-pcie-80gb.
```

Only rows produced this way (`measured=true`, full schema, billing-backed
rate) can enter `cost_model.select_hardware()`. A fixture/local-fake run
is never a PASS for this gate.

### 8.5 Render-gate topology assertions (live now)

`node scripts/ci/check-model-serving-manifests.mjs` additionally fails on:
fewer than two independent inference Deployments, shared binding/approval
ConfigMaps, missing required pod anti-affinity, missing PDB
(`minAvailable>=1`), missing per-replica Services, missing preStop drain,
inference replicas sharing every data center, a training config with
`maxReplicas != 1`, a missing benchmark profile, or a benchmark record
without hard spend/idle caps (`SERVING-TOPOLOGY`, `RUNPOD-TOPOLOGY`,
`CANARY-ALLOWLIST`; self-tested with planted defects).

<!-- CC-36: topology, measured-only selection, benchmark plan — end -->
