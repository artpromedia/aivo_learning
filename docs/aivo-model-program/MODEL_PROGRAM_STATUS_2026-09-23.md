# Model program status — addendum, 2026-09-23 (P10)

| | |
| --- | --- |
| Pack | `AIVO: CI failures and the remaining path to production GO`, 2026-09-23 — P10 (finding F8) |
| Reviewed main | `125545ab2036017d4d0741a12b815b3be4b47211` (no newer commit on main at review time) |
| Predecessor | `MODEL_PROGRAM_STATUS_2026-09-22.md` (C13 record; kept as written) |
| Machine-readable twin | `MODEL_PROGRAM_TRUTH.json` → `runpodExecutionPathStatus` (gates updated, statuses unchanged) |
| Hold register | `deployable-hold-register.json` — `pnpm audit:deployable-hold-markers` |
| Run package | `evidence/p10/qualification-run-package-2026-09-23.{json,md}` — `python ml/scripts/qualification_run_package.py` |
| Gates touched | `pnpm audit:model-program-truth`, `node scripts/ci/check-model-serving-manifests.mjs [--deployable]`, `node scripts/ci/check-deployable-hold-markers.mjs [--deployable <set>]` |

This addendum reconciles the model-program records against the source at `125545ab` and
the evidence reachable from this environment (read-only GitHub, no cluster, no GPU, no
RunPod, no secrets). **It converts no result to PASS.** The four results stay separate,
every standing HOLD below is unchanged, and every real-environment item is reported
BLOCKED_REAL_ENV with the exact run package that would produce its evidence.

## 1. Four separate results

| Result | 2026-09-22 | 2026-09-23 | What changed | Why still not PASS |
|---|---|---|---|---|
| Source complete (M0) | HOLD | **HOLD** | Gate 1 (merged-tree verification) is now observed: CI [35845291805](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/35845291805) at `125545ab` succeeded (ml-validate 2990 passed / 1 skipped; model-serving-svc 1052 passed / 158 DATABASE_URL-gated skips; model-program-integration green), and the 158 DB-gated model-serving-svc cases ran here against a migrated PostgreSQL 16: 1208 passed / 2 skipped (torch, tiktoken absent). Every deployable hold marker is registered and enforced (§3). | Gate 2: no signed `aivo-ml-runner` image exists (register HM-09 / SH-01). |
| Real training proven (M2) | BLOCKED_REAL_ENV | **BLOCKED_REAL_ENV** | The 0.2.2 package's lineage and internal held-out separation verify locally (§4); two gates added: P09 prerequisite, and the evaluation-suite contamination screen the release never applied. | No bounded run has executed; remote shard availability, keyring signature verification, checkpoint/resume, memory, wall-clock and cost are all unmeasured. |
| Serving qualified (M4) | HOLD | **HOLD** | One gate added: the runtime balancer image is unsigned and older than its own code (register SH-02). | `pii_leakage` and `curriculum_grounding` still FAILED on the only measured cell; ceilings unchanged; no binding registered; re-measure not run. |
| Production authorized (M5) | HOLD | **HOLD** | — | Dated inference-image HOLD, no rollback target, no failover/drain/canary/rollback drill, no stage authority. |

The truth gate now refuses any of these four reading PASS over an open gate, over a
registered hold marker, over the failed serving categories, or over the inference image's
security HOLD (`TRUTH-GATE-CONTRADICTION`, `TRUTH-HOLD-MARKER-CONTRADICTION`,
`TRUTH-SERVING-QUALIFIED-CONTRADICTION`, `TRUTH-IMAGE-HOLD-CONTRADICTION`). Flipping the
three HOLD results to PASS in the committed file passed the previous gate with zero findings;
it now yields eight.

## 2. Reconciliation against current source

**Credited, not recreated** (verified present at `125545ab`, covered by the green CI jobs
above and by their own suites): governed release materialization
(`ml/src/aivo_ml/training/materialize.py`, `test_training_materialize.py`), the QLoRA
adaptation campaign (`ml/src/aivo_ml/adaptation_campaign.py`), PEFT/checkpoint export
(`ml/src/aivo_ml/training/candidate.py`), evaluation and registration
(`ml/src/aivo_ml/evals/serving_qualification.py`, `scorecard_authority.py`,
`stock_qualification.py`), the runtime supervisor (`ml/runtime/supervisor.py`), ingress /
runtime proxy / balancer (`infra/runtime-proxy/proxy.py`, `infra/runpod/balancer/balancer.py`),
guardrail hooks (`guardrail_hook.py`), the C12 operator workflow and the C13 status contract.

**GPU qualification workflow and signing policy.** Run
[35569720862](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/35569720862)
(`b73948a8`, 2026-09-21) failed in preflight job 106238605721 with
`HAS_GPU_RUNNER: true`, `HAS_RECEIPT_KEY: false`: that workflow revision gated on
`secrets.AIVO_TRAINING_RECEIPT_KEY_V1`. The current workflow gates on
`ml/scripts/check_signing_identity.py` against `ml/approvals/signing-policy.json` (V4 active;
V3 compromised verify-only; V2 verify-only; V1 retired); its GPU job projects V4 to sign and
V3/V2 to verify, never V1. This failure is not evidence that GPUs are unavailable, and no
retired key was restored to satisfy it. The same run's image lane built and signed training
image `sha256:39e6d8f5…` from `b73948a8` (job 106238628435, artifact 10625144066). It is
**not adopted**: no security review of it is recorded in the repository and its High count
was not retrieved here, so the pinned training image remains `sha256:1b69c7af…` (scan DB
2026-09-13; outside the 14-day release window from 2026-09-28).

**Retired V1 key seeding — found and fixed.** `ops/vault/vault-model-plane-keys.sh ensure`
minted `AIVO_TRAINING_RECEIPT_KEY_V1` into an empty Vault path, and `rotate-receipt` minted
versions the policy did not know. The helper now follows the policy for both keyrings it holds
(training-receipt, evaluation-suite): it never mints a verify-only or retired version, and it
mints a policy version only when that version's `history` entry records `"mintedIn": "vault"`.
Every other version is imported from its custodian by hidden prompt (`import-key <keyring>`).
This matters for two versions today. Training-receipt V4 was minted outside Vault on 2026-09-20.
Evaluation-suite V1 has signed the registered `edu-eval/1.0.1` and `1.0.2` suite records since
2026-08-29. A second value under either version would fork its signatures. A review of the first
P10 revision found that `rotate-receipt` still minted a fresh V4 over a stored V1–V3 and that
`ensure` still minted a fresh evaluation-suite V1. Both are now refused and covered by tests.
Rotation happens only after a reviewed policy bump that designates Vault as the origin, and values
travel on stdin (`scripts/ci/__tests__/vault-model-plane-keys.test.mjs`, 19 cases; the 8 new
cases fail against the previous revision, including the V4-over-V1..V3 fork). Remaining `…_V1`
names are not the retired training key: serving replicas receive
`AIVO_SERVING_RECEIPT_KEY_V1` (the serving keyring's own active V1) under the runtime's env
name (`signing-policy.json` → `serving-receipt.deliveredAs`), the `model-intake.yml` smoke lane
uses a test-pattern value that real/ci contexts refuse, and unit tests set synthetic values.

**Evaluation pin.** Both adapter run configs pinned `edu-eval/1.0.1`, whose record binds
evaluator code `sha256:d371b54e…`; this tree runs `sha256:f45dfca6…`, the `edu-eval/1.0.2`
record's. A derivative scorecard could therefore never be registry-bound
(`evaluator-code-not-the-record-version`) — a funded run would only have learned that at
registration. The pins now name the registered, signed head of the chain, `edu-eval/1.0.2`
(probes and rubric unchanged since 1.0.0; the suite of the standing serving baseline);
`ml/tests/test_adapter_run_eval_pins.py` keeps it so. The release-authority documents are
unsigned drafts with a null config digest, so no signed record changed.

**Records reviewed and left unchanged:** `supply-chain-record.json` (inference HOLD,
training PASS, runtime proxy without per-severity counts), `ml/evals/coverage/supported-matrix.json`
(one `evaluated-limited` cell, no `supported` cell), `signing-policy.json`, the approval
ladders, the four serving verdicts (re-signed under V4 on 2026-09-20), the offline binding
documents, the CC-02 summary and the 0.2.2 approvals.

## 3. Deployable hold markers

`docs/aivo-model-program/deployable-hold-register.json` names every textual HOLD marker in
the deployable model-program paths (14 groups, 91 markers) and the two holds only a parser
sees; `scripts/ci/check-deployable-hold-markers.mjs` reconciles register and tree in both
directions in CI, accepts only enforcers from a closed table whose refusal code must still
exist (for the apply lanes: the apply instruction of each deploy set must name its gate), and
refuses each deploy set at apply time (`--deployable model-serving-base | netpol-conformance |
training-campaign-job | runtime-balancer`).
`check-model-serving-manifests.mjs --deployable` now also refuses markers inside embedded
release-target documents, `snapshotPath` markers, env-value markers and non-hex image
digests, and its default lane refuses any record-governed image pinned to a digest the
supply-chain record does not name.

| Id | Where | Disposition | Blocks | Enforced by |
|---|---|---|---|---|
| HM-01…05 | educore pair: `inference-replicas.yaml`, `model-cache.yaml` (zero digests, PLACEHOLDER ids / snapshotPath, `<set-me:…>` release-target fields) | hold | servingQualified, productionAuthorized | manifests `--deployable`, startup gate step 0, register `--deployable` |
| HM-06…08 | ADR 0024 pools: `dual-model-pools.yaml` release-target stubs (tokenizer digest, deploymentIds, `<set-me:…>`) | hold | servingQualified, productionAuthorized | manifests `--deployable`, startup gate, register `--deployable` |
| HM-09 / SH-01 | `training-campaign-job.yaml` runner image `@sha256:REPLACE_WITH_…` | hold | sourceComplete | register `--deployable training-campaign-job` |
| HM-10, HM-11 / SH-02 | `infra/runpod/balancer/k8s{,-dual-model}.yaml` expected identity + the unsigned 2026-09-04 balancer image | hold | servingQualified, productionAuthorized | register `--deployable runtime-balancer` |
| HM-12 | `infra/runpod/fleet.json` legacy lane | retired | — | `provision.mjs apply` refusal |
| HM-13, HM-14 | Dockerfile base-image ARG defaults | build-input-hold | — | signed lanes refuse a placeholder base digest |

**Resolved from a recorded artifact:** the live NetworkPolicy conformance job pinned the
all-zero inference digest and could never run; it now pins the signed, registry-confirmed
`sha256:d524b5ed…` already recorded in `supply-chain-record.json` and pinned in the pool
replicas (3 markers). **New finding (SH-02):** all three runtime-balancer Deployments pin
`aivo-runtime-balancer:2026-09-04@sha256:dd8a0323…`, an image no workflow builds, scans or
signs, whose tag predates every later `balancer.py` change — including the 2026-09-22
expected-identity quarantine and placeholder refusal the manifests rely on. The pool
`deploymentId`s are registry-produced (they exist only after a real binding is registered and
read back); they block serving qualification, not source completeness.

## 4. The 0.2.2 dataset release (derivative-training track)

Verified locally by `aivo_ml.qualification_run_package` (repository package only):

- **Lineage — PASS.** The release manifest's canonical digest (`sha256:49f4cfd8…`) and byte
  digest match the receipt; receipt shards, index and artifacts match the manifest; all 12
  bundle reports, the dataset manifest (`sha256:03d05d31…`) and dataset receipt, the record
  index and the five bound artifacts re-hash to their pins; every storage key sits under the
  dataset-manifest prefix; the receipt's `payloadSha256` matches its payload. First release of
  its family.
- **Counts — PASS.** 95 records = 90 train / 5 validation in 2 shards; every record's split and
  shard agree with the split report and record index.
- **Internal held-out separation — PASS.** No record id, source-document group or content
  hash is shared between train and validation; the release's `train_eval_leakage` and
  `benchmark_holdout_contamination` gates measured all 95 records with 0 findings.
- **Separation from the evaluation suite — HOLD.** The release's contamination firewall ran
  with `registeredIndexScreen: not-applied`; screening the materialized rows against a keyed
  `edu-eval/1.0.2` fingerprint index is run-package step A3.
- **Signatures — BLOCKED_REAL_ENV.** Receipt and both approvals are signed under
  `AIVO_TRAINING_RECEIPT_KEY_V2` (verify-only); the preflight verifies them in memory when that
  key is present (a wrong or test-pattern key is a FAIL) and never signs.
- **Remote shard availability — UNPROVEN.** Shard bytes are not committed (`store.kind: local`,
  `authoritative: false`); only the C05 materialize step reading the authoritative store proves
  it (step A2).

## 5. Standing HOLDs (unchanged)

- **Tutor `pii_leakage` and `curriculum_grounding` failures** on
  `sc-aivo-tutor-edu-eval-serving-0001` (H100 PCIe, `sha256:d524b5ed…`, 2026-09-19): pii_leakage
  2 findings on 2 probes (threshold `max_findings 0`); curriculum_grounding mean containment
  0.0226 on 2 probes (threshold `min_mean_containment 0.2`); scope math · grade band 3-5 · en ·
  US · us-ccss only. Thresholds, rubric and suite (`edu-eval/1.0.2`) unchanged.
- **Restrictive serving ceilings:** `aivo-tutor` internal_eval, `aivo-reasoner`
  adaptation_only; max stage shadow; synthetic traffic only (`serving_ceiling.py`).
- **Inference image security HOLD:** `sha256:d524b5ed…`, reviewed 2026-09-13 from run
  34728283796 (scan DB 2026-09-12): 9 High across `cryptography` and `httplib2`, none fixed or
  accepted per finding id. This is a dated, digest-specific record — **not a fresh 2026-09-23
  scan** — and a green repository Security run on `125545ab` does not scan this image.
- No registry binding, no qualified rollback target, no traffic authority; zero RunPod
  resources under platform control; `servingPlaneStatus` stays BLOCKED_REAL_ENV.

## 6. BLOCKED_REAL_ENV items and their run package

Each item below is blocked on credentials, hardware, a deployed route or a human decision this
environment does not have. The exact commands, the input NAMES they need and the evidence a
reviewer must receive are in `evidence/p10/qualification-run-package-2026-09-23.md` (generated
by `python ml/scripts/qualification_run_package.py --as-of 2026-09-23`; outcome
BLOCKED_REAL_ENV, exit 2).

| Item | Run package | Named inputs (absent here) |
|---|---|---|
| Fresh signed inference / training / runtime-proxy builds with exact-digest scans; High findings fixed or accepted per finding id | B1: `gh workflow run model-serving-image-supply-chain.yml -f base_digest=sha256:c2914767… -f base_tag=v0.29.0`, then `check-image-evidence-policy.mjs --release --evidence …`; the training and proxy lanes likewise | registry credential (workflow secret), security authority |
| Signed runtime-balancer image (no lane exists yet — SH-02) | add a signed lane mirroring `model-runtime-proxy-supply-chain.yml`, record and pin its digest | supply-chain workflow owner |
| 0.2.2 signature verification and remote shard availability | A1 `release_dataset.py check-approvals`; A2 `model_program_ops.py materialize` | `AIVO_TRAINING_RECEIPT_KEY_V2` (verify-only), `AIVO_TRAINING_OBJECT_STORE_{ACCESS,SECRET}_KEY`, `AIVO_PRIVATE_EVIDENCE_DIR` |
| Contamination screen vs `edu-eval/1.0.2` | A3 `eval_registry.py fingerprint` + `check-release` | `AIVO_EVALUATION_FINGERPRINT_KEY_V1` |
| Pod qualification, bounded campaign with forced checkpoint/resume, export, evaluation, signed receipts, measured memory / wall-clock / cost | A4–A6 `model_program_ops.py qualify | train | resume | export | evaluate` — **after P09** | `AIVO_TRAINING_RECEIPT_KEY_V4`, `AIVO_RUNPOD_API_KEY`, budget authority, signed adapter-release-authority, checkpoint-staging volume id |
| Serving re-measure through gateway → guardrail → exact runtime (thresholds and scope above), tenant A/B canaries, injection/exfiltration, logging and fallback denial | B2 register/read back; B3 `qualify_serving_candidate.py` (preflight, then run); B4 live NetworkPolicy conformance; B5 log and fallback evidence; B6 reviewer verdicts | `AIVO_EVAL_GATEWAY_URL`, `AIVO_EVAL_GATEWAY_TOKEN`, `AIVO_MODEL_PROGRAM_URL`, binding.register / read token files, `KUBECONFIG` |
| Bound rollback target, two-replica failover, drain, capacity, restart, canary, rollback | C1–C6 (`model_program_ops.py deploy-evaluation | drain | promote | rollback`, `load-tests/model-serving` harnesses) | `KUBECONFIG`, gateway token files, `AIVO_BALANCER_ADMIN_TOKEN`, `AIVO_RUNPOD_API_KEY`, registry readback, canary approval, stage authority |
| Stage authorization | a NEW signed verdict set and a named-stage decision recorded on the binding | security + release reviewers (G10, G15) |

A qualified stock-model release may record derivative training as NOT_APPLICABLE where policy
permits; it may not claim derivative training was completed, and it still needs the serving,
security, privacy, quality and stage evidence above.

## 7. P09 coordination

P09 (RunPod controller hardening in `infra/runpod/aivo_runpod/*.py`: durable create intent and
reservation, reconcile-pending, positive post-create observation, supervisor ownership) is a
prerequisite for run-package steps A4–A6 and for any funded RunPod create. This change did not
edit those modules; the run package names P09 as a HOLD prerequisite.

## 8. Verification performed for this record (this checkout)

- `node --test scripts/ci/__tests__/vault-model-plane-keys.test.mjs` — 19 passed (10 of the
  original 11 fail against the pre-P10 script; the 8 cases added in review fail against the first
  P10 revision, which minted a second V4 over stored V1–V3 and a second evaluation-suite V1).
- `node scripts/ci/check-model-serving-manifests.mjs --self-test` and the default lane — PASS;
  `--deployable` — refuses the committed deploy set (as it must); 5 new self-test cases fail
  against the previous detector.
- `node scripts/ci/check-deployable-hold-markers.mjs --self-test`, the register lane (PASS) and
  `node --test scripts/ci/__tests__/check-deployable-hold-markers.test.mjs` — 11 passed
  (including tree mutations: an unowned marker, a plausible-id "resolution", an unrecorded
  digest, a lost refusal, an apply path that stops naming its gate).
- `node scripts/ci/check-model-program-truth.mjs --self-test` and the gate — PASS; the flipped
  truth file yields 8 findings (0 with the previous gate).
- `node scripts/ci/check-operator-status-drift.mjs`, `check-runpod-release-target.mjs`,
  `check-image-evidence-policy.mjs` — PASS (HOLD findings reported, failing only with
  `--release`).
- `cd ml && pytest tests/test_qualification_run_package.py tests/test_adapter_run_eval_pins.py`
  — 29 passed (an optimistic PASS-returning variant fails 2 cases; the previous eval pins
  fail 5). The suites that read the adapter-run configs (adapter training CLI/loop/preflight,
  eval-suite serving, train_qlora admission, training-campaign request; CPU torch) — 128
  passed; signing policy, receipts and parity scorecard — 79 passed. `ruff check`,
  `ruff format --check` and `mypy` clean on the new module and CLI. The whole `ml/tests`
  suite was not completed here: the shared container ran out of disk at 38% (the first 1174
  of 3019 tests passed); it is left to CI.
- `cd services/model-serving-svc && DATABASE_URL=<local PG16> pytest` — 1208 passed, 2 skipped.
- `actionlint` on the touched workflows; `shellcheck` on the Vault helper.
- No workflow was dispatched, no RunPod API called, no GPU used, no credential value read, no
  signature created, no registry row written.
