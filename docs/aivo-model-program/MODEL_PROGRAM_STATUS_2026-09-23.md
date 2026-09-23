# Model program status — addendum, 2026-09-23 (P10)

| | |
| --- | --- |
| Pack | `AIVO: CI failures and the remaining path to production GO`, 2026-09-23 — P10 (finding F8) |
| Reviewed main | `125545ab2036017d4d0741a12b815b3be4b47211` (no newer commit on main at review time) |
| Predecessor | `MODEL_PROGRAM_STATUS_2026-09-22.md` (C13 record; kept as written) |
| Machine-readable twin | `MODEL_PROGRAM_TRUTH.json` → `runpodExecutionPathStatus` (gates updated, statuses unchanged) |
| Hold register | `deployable-hold-register.json` — `pnpm audit:deployable-hold-markers` |
| Run package | `evidence/p10/qualification-run-package-2026-09-23.{json,md}` — `python ml/scripts/qualification_run_package.py` |
| Gates touched | `pnpm audit:model-program-truth[:test]`, `node scripts/ci/check-model-serving-manifests.mjs [--deployable]`, `node scripts/ci/check-deployable-hold-markers.mjs [--deployable <set>]` |
| Review round | The first P10 revision was reviewed on 2026-09-23. The Vault fork, the run-package order / needs / authority, the unbound realTrainingProven and the ungated balancer applies are fixed below. No result changed. |
| Second review | The review-fix head `8ad8e284` was reviewed on 2026-09-23. It found two defects. First, `ml/tests/test_runpod_inventory.py` failed because this record's truth twin spelled out the balancer hold marker. Second, the truth gate let any result leave HOLD as NOT_APPLICABLE. Both are fixed (§1, §8). No result changed. |

This addendum reconciles the model-program records against the source at `125545ab` and
the evidence reachable from this environment (read-only GitHub, no cluster, no GPU, no
RunPod, no secrets). **It converts no result to PASS.** The four results stay separate,
every standing HOLD below is unchanged, and every real-environment item is reported
BLOCKED_REAL_ENV with the exact run package that would produce its evidence.

## 1. Four separate results

| Result | 2026-09-22 | 2026-09-23 | What changed | Why still not PASS |
|---|---|---|---|---|
| Source complete (M0) | HOLD | **HOLD** | Gate 1 (merged-tree verification at reviewed main `125545ab`) is observed there only: CI [35845291805](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/35845291805) at `125545ab` succeeded (ml-validate 2990 passed / 1 skipped; model-serving-svc 1052 passed / 158 DATABASE_URL-gated skips; model-program-integration green), and the 158 DB-gated model-serving-svc cases ran here against a migrated PostgreSQL 16: 1208 passed / 2 skipped (torch, tiktoken absent). It says nothing about the P10 branch head: the second review found the full `ml` suite failing at `8ad8e284`. Every deployable hold marker is registered and enforced (§3). | Gate 2: no signed `aivo-ml-runner` image exists (register HM-09 / SH-01). Gate 3 (added in the second review): the P10 changes have not run in CI at their own integration commit; the local runs in §8 do not replace it. |
| Real training proven (M2) | BLOCKED_REAL_ENV | **BLOCKED_REAL_ENV** | The 0.2.2 package's lineage and internal held-out separation verify locally (§4); two gates added: P09 prerequisite, and the evaluation-suite contamination screen the release never applied. | No bounded run has executed; remote shard availability, keyring signature verification, checkpoint/resume, memory, wall-clock and cost are all unmeasured. |
| Serving qualified (M4) | HOLD | **HOLD** | One gate added: no signed runtime-balancer image exists; the unsigned pin, which predated its own code, was withdrawn to a non-pullable HOLD marker (register HM-15 / HM-16 / SH-02). | `pii_leakage` and `curriculum_grounding` still FAILED on the only measured cell; ceilings unchanged; no binding registered; re-measure not run. |
| Production authorized (M5) | HOLD | **HOLD** | — | Dated inference-image HOLD, no rollback target, no failover/drain/canary/rollback drill, no stage authority. |

The truth gate now refuses any of these four reading PASS in these cases:

- over an open gate (`TRUTH-GATE-CONTRADICTION`);
- over a registered hold marker (`TRUTH-HOLD-MARKER-CONTRADICTION`);
- over the failed serving categories (`TRUTH-SERVING-QUALIFIED-CONTRADICTION`);
- over the inference image's security HOLD (`TRUTH-IMAGE-HOLD-CONTRADICTION`).

Flipping the three HOLD results to PASS in the committed file passed the previous gate with
zero findings; it now yields eight.

The review of the first P10 revision found that realTrainingProven was still checked only
against its own gate strings. A copy with realTrainingProven and all six of its gates set to
PASS printed `PASS: total=0`. That result is now bound to records outside the truth file
(`checkRealTrainingProof`). PASS is refused unless a `proof` object cites these records by
path, and they resolve and agree with the pinned identities:

- a signed, completed `adapter-run-receipt/1`, under a version the signing policy lets sign,
  bound to the 0.2.2 dataset manifest, the recipe, the recorded training image, the
  materialization and the campaign request, with measured GPU memory and wall-clock;
- a signed CC-02 decision of PASS on the Pod;
- a materialization from the authoritative store;
- the remote-verified candidate and that candidate's own scorecard on the pinned signed
  `edu-eval/1.0.2` record;
- a cost measured by the provider;
- the P09 verification.

A missing proof is `TRUTH-TRAINING-PROOF-MISSING`. Citing the committed records is
`TRUTH-TRAINING-PROOF-CONTRADICTION`: the CC-02 summary decided BLOCKED_REAL_ENV, the 0.2.2
package is local, and the scorecard is a stock scorecard, not the candidate's. The
`--truth <copy>` mutation tests in `scripts/ci/__tests__/check-model-program-truth.test.mjs`
cover both findings.

The second review found that the gate cross-checked a result only when it read exactly PASS.
Setting any of the four results to NOT_APPLICABLE, with its gates unchanged, printed
`PASS: total=0`. The gate now refuses that:

- `TRUTH-RESULT-NOT-APPLICABLE`: sourceComplete, servingQualified and productionAuthorized
  apply to every release and may never read NOT_APPLICABLE.
- `TRUTH-TRAINING-NOT-APPLICABLE-UNSUPPORTED`: realTrainingProven may read NOT_APPLICABLE
  only in the case the pack permits, a qualified stock release. That needs:
  - servingQualified reads PASS;
  - every realTrainingProven gate reads NOT_APPLICABLE, and no training `proof` is cited;
  - a `notApplicable` record cites an `approved_stock` binding that has a `stockAcquisition`
    record and no training receipt;
  - the supported matrix records that binding's scorecard with no failed category and cites
    it from a `supported` cell;
  - the record cites the policy source that defines `approved_stock`.

  Citing the committed tutor offline binding is still refused: servingQualified is HOLD, and
  its scorecard failed `curriculum_grounding` and `pii_leakage`.
- An absent or NOT_APPLICABLE `inferenceImageDisposition` is a
  `TRUTH-IMAGE-HOLD-CONTRADICTION` while an inference image is recorded.
- `TRUTH-MARKER-LITERAL`: the truth file names a hold marker by register id and never spells
  one out. The executable-target inventory treats such a string as an unresolved
  placeholder. That is how the review-fix commit broke `ml/tests/test_runpod_inventory.py`.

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

**Operator workflow `evaluate` step — found and fixed (P10 review).** The real-lane
`model_program_ops.py evaluate` (C12) invoked `qualify_serving_candidate.py` without its
required `--data-origin`. argparse therefore exited 2, and the step recorded that driver
defect as BLOCKED_REAL_ENV on every run, so `register` and `promote`, which need `evaluate`
PASS, could never be reached. The step now passes `--data-origin synthetic`, the only origin
the signed ceilings permit, and `ml/tests/test_orchestration_workflow.py` parses the step's
argv under the real CLI. One gap remains open: the step passes no `--adapter-manifest` for a
derivative candidate. The run package flags this at A6. It is a follow-up for the C12 owner;
it was not changed here.

**Records reviewed and left unchanged:** `supply-chain-record.json` (inference HOLD,
training PASS, runtime proxy without per-severity counts), `ml/evals/coverage/supported-matrix.json`
(one `evaluated-limited` cell, no `supported` cell), `signing-policy.json`, the approval
ladders, the four serving verdicts (re-signed under V4 on 2026-09-20), the offline binding
documents, the CC-02 summary and the 0.2.2 approvals.

## 3. Deployable hold markers

`docs/aivo-model-program/deployable-hold-register.json` names every textual HOLD marker in
the deployable model-program paths (16 groups, 94 markers) and the two holds only a parser
sees. `scripts/ci/check-deployable-hold-markers.mjs` does four things:

- It reconciles register and tree in both directions in CI.
- It accepts only enforcers from a closed table whose refusal code must still exist.
- It refuses each deploy set at apply time (`--deployable model-serving-base |
  netpol-conformance | training-campaign-job | runtime-balancer`).
- Since the P10 review, it fails CI on any `kubectl apply|create|replace -f <deploy-set file>`
  in a README, runbook, manifest, script or workflow that does not run that set's gate on the
  same line or within 8 lines above (`HOLD-APPLY-UNGATED`). One such line also un-enforces
  every register-gated entry of the set.

The review found the balancer applied with no gate in `infra/runpod/README.md` (twice) and in
`DUAL_MODEL_ROUTING_RUNBOOK.md`. The scan also found ungated applies of the conformance Job
and the canary allowlist. All six now run their gate first.
`check-model-serving-manifests.mjs --deployable` now also refuses markers inside embedded
release-target documents, `snapshotPath` markers, env-value markers and non-hex image
digests, and its default lane refuses any record-governed image pinned to a digest the
supply-chain record does not name.

| Id | Where | Disposition | Blocks | Enforced by |
|---|---|---|---|---|
| HM-01…05 | educore pair: `inference-replicas.yaml`, `model-cache.yaml` (zero digests, PLACEHOLDER ids / snapshotPath, `<set-me:…>` release-target fields) | hold | servingQualified, productionAuthorized | manifests `--deployable`, startup gate step 0, register `--deployable` |
| HM-06…08 | ADR 0024 pools: `dual-model-pools.yaml` release-target stubs (tokenizer digest, deploymentIds, `<set-me:…>`) | hold | servingQualified, productionAuthorized | manifests `--deployable`, startup gate, register `--deployable` |
| HM-09 / SH-01 | `training-campaign-job.yaml` runner image `@sha256:REPLACE_WITH_…` | hold | sourceComplete | register `--deployable training-campaign-job` (every documented apply gated); non-pullable image marker |
| HM-10, HM-11 | `infra/runpod/balancer/k8s{,-dual-model}.yaml` expected identity `<set-me:…>` | hold | servingQualified, productionAuthorized | register `--deployable runtime-balancer` (every documented apply gated); the Deployment cannot start (HM-15/16) |
| HM-15, HM-16 / SH-02 | the same manifests' balancer image: the unsigned 2026-09-04 `dd8a0323…` pin was **withdrawn** (P10 review) in favour of the non-pullable `@sha256:REPLACE_WITH_SIGNED_BALANCER_IMAGE_DIGEST` | hold | servingQualified, productionAuthorized | register `--deployable runtime-balancer`; kubelet `InvalidImageName` (enforcer `non-pullable-image-marker`) |
| HM-12 | `infra/runpod/fleet.json` legacy lane | retired | — | `provision.mjs apply` refusal |
| HM-13, HM-14 | Dockerfile base-image ARG defaults | build-input-hold | — | signed lanes refuse a placeholder base digest |

**Resolved from a recorded artifact:** the live NetworkPolicy conformance job pinned the
all-zero inference digest and could never run; it now pins the signed, registry-confirmed
`sha256:d524b5ed…` already recorded in `supply-chain-record.json` and pinned in the pool
replicas (3 markers).

**New finding (SH-02).** All three runtime-balancer Deployments pinned
`aivo-runtime-balancer:2026-09-04@sha256:dd8a0323…`. No workflow builds, scans or signs that
image, and its tag predates every later `balancer.py` change, including the 2026-09-22
expected-identity quarantine and placeholder refusal the manifests rely on. In the first P10
revision this hold was enforced only by the pre-apply gate that the manifest headers
mention. The operator runbooks bypassed that gate, and the image could be pulled, so an
operator following them would have started an unsigned balancer serving `<set-me:…>`
identities. The review withdrew the pin. The image is now a non-pullable HOLD marker, so the
manifests fail closed even if the gate is skipped. Only a digest recorded by a signed lane may
replace it; never a hand re-pin, and never `dd8a0323…`.

The pool `deploymentId`s are produced by the registry: they exist only after a real binding
is registered and read back. They block serving qualification, not source completeness.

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

The review of the first P10 revision found three problems in the package, and all three are
corrected:

1. **Order.** The command order did not follow the orchestrator:
   - `materialize` and `qualify` ran without `plan` and `preflight`;
   - `evaluate` ran without `deploy-evaluation`;
   - B2 used `model_program_ops register`, which registers an *evaluated* candidate and
     refuses before `evaluate`.

   The package now runs `plan` and `preflight` first (A0, B0) and runs `deploy-evaluation`
   before `evaluate`. It registers the two committed offline bindings by
   `POST /api/model-serving/internal/deployments` followed by a `GET` readback per model, with
   the token read from its file and passed on stdin. `register` runs only after `evaluate`
   (B7), and the drills continue the stock-serving workflow. `run-package.step-order` walks
   every command against the orchestrator's real-lane DEPENDENCIES.
2. **Uncovered needs.** C2 and C4 needed the eval gateway credentials, but the drills track
   never listed them. `run-package.needs-covered` now FAILs any step need that is not an input
   of its own track.
3. **Release authority.** `release-authority.signed` read PASS for any file at the signed
   path, even `{}`. It now requires a signature over a bound `configDigest` and
   `campaignRequestDigest` from the pinned principal, verified in memory.

| Item | Run package | Named inputs (absent here) |
|---|---|---|
| Fresh signed inference / training / runtime-proxy builds with exact-digest scans; High findings fixed or accepted per finding id | B1: `gh workflow run model-serving-image-supply-chain.yml -f base_digest=sha256:c2914767… -f base_tag=v0.29.0`, then `check-image-evidence-policy.mjs --release --evidence …`; the training and proxy lanes likewise | registry credential (workflow secret), security authority |
| Signed runtime-balancer image (no lane exists yet — SH-02; the manifests pin a non-pullable marker until then) | add a signed lane mirroring `model-runtime-proxy-supply-chain.yml`, record its digest, replace HM-15 / HM-16 with it | supply-chain workflow owner |
| 0.2.2 signature verification and remote shard availability | A0 `model_program_ops.py plan` + `preflight` (derivative plan, own state dir); A1 `release_dataset.py check-approvals`; A2 `model_program_ops.py materialize` | `AIVO_TRAINING_RECEIPT_KEY_V2` (verify-only), `AIVO_TRAINING_OBJECT_STORE_{ACCESS,SECRET}_KEY`, `AIVO_PRIVATE_EVIDENCE_DIR`, `AIVO_RUNPOD_API_KEY`, budget authority |
| Contamination screen vs `edu-eval/1.0.2` | A3 `eval_registry.py fingerprint` + `check-release` | `AIVO_EVALUATION_FINGERPRINT_KEY_V1` |
| Pod qualification, bounded campaign with forced checkpoint/resume, export, evaluation, signed receipts, measured memory / wall-clock / cost | A4–A6 `model_program_ops.py qualify`, `train`, `resume`, `export`, `deploy-evaluation`, `evaluate` — **after P09**; A6 notes that `evaluate` passes no `--adapter-manifest` yet | `AIVO_TRAINING_RECEIPT_KEY_V4`, `AIVO_RUNPOD_API_KEY`, budget authority, signed + bound adapter-release-authority, checkpoint-staging volume id, `AIVO_MODEL_PROGRAM_URL`, binding.register / read token files, `AIVO_EVAL_GATEWAY_URL`, `AIVO_EVAL_GATEWAY_TOKEN` |
| Serving re-measure through gateway → guardrail → exact runtime (thresholds and scope above), tenant A/B canaries, injection/exfiltration, logging and fallback denial | B0 plan + preflight; B2 POST + GET of both offline bindings; B3 `qualify_serving_candidate.py --preflight-only`, then `model_program_ops.py deploy-evaluation` + `evaluate`; B4 live NetworkPolicy conformance (gated); B5 log and fallback evidence; B6 reviewer verdicts; B7 `register` | `AIVO_EVAL_GATEWAY_URL`, `AIVO_EVAL_GATEWAY_TOKEN`, `AIVO_MODEL_PROGRAM_URL`, binding.register / read token files, `KUBECONFIG` |
| Bound rollback target, two-replica failover, drain, capacity, restart, canary, rollback | C1–C6 in the stock-serving state dir (`model_program_ops.py deploy-evaluation`, `drain`, `promote`, `rollback`; `load-tests/model-serving` harnesses) | `KUBECONFIG`, gateway token files (binding.register, read, promote, rollback, kill-switch), `AIVO_EVAL_GATEWAY_URL`, `AIVO_EVAL_GATEWAY_TOKEN`, `AIVO_BALANCER_ADMIN_TOKEN`, `AIVO_RUNPOD_API_KEY`, registry readback, canary approval, stage authority |
| Stage authorization | a NEW signed verdict set and a named-stage decision recorded on the binding | security + release reviewers (G10, G15) |

A qualified stock-model release may record derivative training as NOT_APPLICABLE where policy
permits; it may not claim derivative training was completed, and it still needs the serving,
security, privacy, quality and stage evidence above. The truth gate enforces this in
`checkTrainingNotApplicable` (§1): servingQualified must be PASS, every training gate must be
NOT_APPLICABLE, and the record must cite an `approved_stock` binding with no training receipt,
on a scorecard behind a supported, non-failing cell. No other result may read NOT_APPLICABLE.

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
- `node scripts/ci/check-deployable-hold-markers.mjs --self-test`, the register lane (PASS;
  16 entries, markers hold=84 build-input-hold=2 retired=8) and
  `node --test scripts/ci/__tests__/check-deployable-hold-markers.test.mjs` — 15 passed.
  - The tree mutations cover an unowned marker, a plausible-id "resolution", an unrecorded
    digest, a lost refusal and an apply path that stops naming its gate.
  - The 4 review cases fail against the first P10 revision: an ungated runbook apply, the
    committed docs gated, the balancer images non-pullable, and a re-pin of the withdrawn
    digest.
  - `--deployable`: netpol-conformance exits 0; model-serving-base, training-campaign-job and
    runtime-balancer exit 1, as they must.
- `node scripts/ci/check-model-program-truth.mjs --self-test` and the gate — PASS.
  - The truth file with the three HOLD results flipped yields 8 findings (0 with the pre-P10
    gate).
  - `node --test scripts/ci/__tests__/check-model-program-truth.test.mjs` — 6 passed. A copy
    with realTrainingProven and its six gates flipped to PASS now fails with
    `TRUTH-TRAINING-PROOF-MISSING`; the first P10 revision printed `PASS: total=0`. Citing
    the committed records as proof is `TRUTH-TRAINING-PROOF-CONTRADICTION`.
- `node scripts/ci/check-operator-status-drift.mjs`, `check-runpod-release-target.mjs`,
  `check-image-evidence-policy.mjs` — PASS (HOLD findings reported, failing only with
  `--release`).
- `cd ml && pytest tests/test_qualification_run_package.py tests/test_adapter_run_eval_pins.py`
  — first revision: 29 passed (an optimistic PASS-returning variant fails 2 cases; the
  previous eval pins fail 5).
  - The suites that read the adapter-run configs (adapter training CLI/loop/preflight,
    eval-suite serving, train_qlora admission, training-campaign request; CPU torch) — 128
    passed.
  - Signing policy, receipts and parity scorecard — 79 passed.
- After the review: `pytest tests/test_qualification_run_package.py
  tests/test_adapter_run_eval_pins.py tests/test_orchestration_workflow.py
  tests/test_signing_policy.py tests/test_receipts.py tests/test_serving_qualification.py
  tests/test_source_cards.py` — 166 passed, 1 skipped.
  - The run package has 32 cases. The 11 review cases fail against the first revision: needs
    coverage per track, the drills without the eval gateway token, the dependency walk, a
    reordered sequence, the gateway registration of the offline bindings, and
    empty / unsigned / wrong-approver release authorities.
  - The orchestration evaluate-argv case fails against the previous `steps.py`.
- `ruff check`, `ruff format --check` and `mypy` are clean on the run package, `steps.py` and
  their tests.
- The whole `ml/tests` suite was not completed here: the shared container ran out of disk at
  38% during the first revision (the first 1174 of 3019 tests passed). It is left to CI.
- `cd services/model-serving-svc && DATABASE_URL=<local PG16> pytest` — 1208 passed, 2 skipped.
  It was re-run after the review against a freshly migrated database, which has since been
  dropped.
- `actionlint` on the touched workflows; `shellcheck` on the Vault helper.
- No workflow was dispatched, no RunPod API called, no GPU used, no credential value read, no
  signature created, no registry row written.

### Second review (head `8ad8e284` → this branch)

- **Reproduced.** At `8ad8e284`, `cd ml && pytest tests/test_runpod_inventory.py` gives 1 failed
  and 5 passed. The failing case is `test_classification_of_known_repository_entries`: the
  truth row `runpodExecutionPathStatus.servingQualified.gates[3].gate` is classified
  `placeholder`. With the gate naming the marker by register id, 6 pass.
- **Reproduced.** At `8ad8e284`, a `--truth` copy with any one of the four results set to
  NOT_APPLICABLE (gates unchanged) exits 0 with `PASS: total=0`, for all four. Now each copy
  exits 1:
  - sourceComplete, servingQualified and productionAuthorized each report
    `TRUTH-RESULT-NOT-APPLICABLE`;
  - realTrainingProven reports `TRUTH-TRAINING-NOT-APPLICABLE-UNSUPPORTED` three times
    (servingQualified HOLD, 6 open gates, no `notApplicable` record).
- **Full `ml` suite** (`cd ml && pytest`, a venv with `requirements.txt` (CPU torch) and
  `requirements-dev.txt`, `test_full_evaluation_toy_run.py` included), run at `1bb84cd8`:
  3031 passed, 1 skipped, 0 failed, in 21 min 37 s. The next commit, `94b12959`, changed only
  the node truth gate. The ml suites that read the truth file or run that gate were re-run
  after it (`test_runpod_qualification.py`, `test_eval_all_categories.py`,
  `test_runpod_inventory.py`, `test_qualification_run_package.py`): 171 passed. This is a
  local run; it does not replace sourceComplete gate 3.
- **Truth gate tests.**
  - `node --test scripts/ci/__tests__/check-model-program-truth.test.mjs`: 19 passed, 13 of
    them new. Against the `8ad8e284` checker the file does not load (the new detectors do not
    exist).
  - Disabling each new detector in turn fails between 4 and 10 of the 19 tests. The
    detectors disabled were: NOT_APPLICABLE allowed for every result; training
    NOT_APPLICABLE always accepted; open gates accepted; marker literals ignored; image
    disposition NOT_APPLICABLE ignored.
  - `--self-test`: PASS, with 30 new planted cases (controls included).
  - The gate on the committed file: `PASS: total=0`.
- **Other gates, re-run at this head.** All exit 0:
  - the `check-deployable-hold-markers.mjs` register lane and self-test;
  - `check-model-serving-manifests.mjs` and its self-test;
  - `check-runpod-release-target.mjs`;
  - `check-image-evidence-policy.mjs` (3 HOLD findings, which fail only with `--release`);
  - `check-operator-status-drift.mjs`, `check-no-mock-inference.mjs` and
    `check-network-policy-render.mjs`;
  - the node suites for hold markers (15), Vault (19) and operator-status drift (9).
- **Run package.** Regenerating it with `--as-of 2026-09-23 --source-sha f31f213c…` is
  byte-identical to the committed JSON and markdown, and exits 2 (BLOCKED_REAL_ENV). It does
  not read the truth file.
- **`services/model-serving-svc` pytest.** Without a database: 1052 passed, 158 skipped. The
  operator-status readiness test reads the committed truth file. Against a freshly migrated
  PostgreSQL 16 database of this item's own (dropped afterwards): 1208 passed, 2 skipped.
- `actionlint .github/workflows/ci.yml` is clean.
