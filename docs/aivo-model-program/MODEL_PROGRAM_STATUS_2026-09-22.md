# Model program status — reconciliation record, 2026-09-22 (C13)

> Addendum 2026-09-23 (P10): `MODEL_PROGRAM_STATUS_2026-09-23.md` — the four statuses below
> are unchanged; gate G1 is observed, gates were added, and the deployable hold markers are
> registered in `deployable-hold-register.json`. This record is kept as written.

| | |
| --- | --- |
| Pack | `Aivo: unlock real RunPod training and production deployment`, 2026-09-22 (C01–C13, D01) |
| Reviewed main | `f75e9d46509053759c923844fa263f3199df388c` |
| Machine-readable twin | `MODEL_PROGRAM_TRUTH.json` → `runpodExecutionPathStatus`, `datasetReleaseStatus.repositoryReleasePackages` |
| Live read model | `GET /api/model-serving/model-program/status/readiness` (`aivo.operator-status.readiness/1`, contract: `OPERATOR_STATUS_CONTRACT.md`) |
| Drift gate | `pnpm audit:operator-status-drift` |

This record reconciles the truth file and the operational runbooks against the
committed artifacts and the observations made in this checkout on 2026-09-22.
It converts NO field to PASS. Every status is one of PASS / HOLD /
BLOCKED_REAL_ENV; every remaining gate names its owner; every piece of evidence
carries its age. Historical signed records (approval rungs, verdicts, receipts)
are untouched; supersession is annotated beside them, never written into them.

## 1. Four separate results (never one badge)

| Result | Status | Evidence (age on 2026-09-22) | Why not PASS |
|---|---|---|---|
| Source complete (M0) | **HOLD** | C01 compiler/inventory/REST v2 transport, C02 human delegation + worker credentials, C03 storage bindings, C04 drain/budget/watchdog, C05 materialize + snapshot binding, C06 recipe + campaign request, C07 adaptation campaign + candidate export, C08 supervisor, C09 balancer/proxy/bridge, C10 signing policy + image evidence policy, C11 guardrail hook, C13 operator status + drift gate — all in-tree (0 days) | C07/C08/C09 were landing concurrently when this record was written; the integrator verifies the merged tree. The generic CPU campaign Job image and the four pool binding `deploymentId`s remain honest hold-markers (`dep-…-PLACEHOLDER-shadow`). No exact-build served journey exists. |
| Real training proven (M2) | **BLOCKED_REAL_ENV** | 0.2.2 release package in-repo (17 days); CC-02 pod qualification on a real A100, 7 steps PASS, dry-run/smoke/recovery HOLD, cost BLOCKED_REAL_ENV (3 days); signed training image `sha256:1b69c7af…` (9 days) | No bounded real run has executed: no signed complete receipt from a real Pod, no remote checkpoint/restart, no measured memory/wall-clock/cost. |
| Serving qualified (M4) | **HOLD** | `sc-aivo-tutor-edu-eval-serving-0001` on H100 PCIe from the signed inference image `sha256:d524b5ed…`, 12/14 categories (3 days); signed verdicts of 2026-09-19 (re-signed under V4 on 2026-09-20) | `pii_leakage` and `curriculum_grounding` FAILED and remain standing blocking evidence; both ADR 0024 pools sit under machine-enforced ceilings (`internal_eval` / `adaptation_only`, max stage `shadow`, synthetic traffic only). The C11 guardrail layer exists but the re-measure through gateway + guardrail + pinned runtime has not run. No registry binding exists. |
| Production authorized (M5) | **HOLD** | Zero active traffic bindings; inference image security HOLD (9 High findings, `cryptography` / `httplib2` dispositions open, reviewed 2026-09-13, 9 days) | Production is above both ceilings; no verified real-data scorecard, rollback target, two-replica failover, canary or rollback drill; no qualified traffic authority. |

The readiness document computes `status = worst(derivedStatus from the registry,
committedStatus from the truth file)`. Committed prose can never raise a result
to PASS; a live registry can only lower it.

## 2. What exists (scoped, with evidence)

### 2.1 Dataset release package `aivo_educore_sft/aivo-educore-sft-distill/0.2.2`

- **In-repo:** `ml/distill/releases/aivo-educore-sft-distill-0.2.2/` holds the release
  manifest (digest `sha256:49f4cfd8…`), the release receipt, the gate report
  (19/19 required gates pass), the record index, splits (90 train / 5 validation,
  95 records, 2 shards), the dataset card, bill of data, attribution bundle,
  known limitations, and two signed approvals (`legal_rights` by patrick.ukata,
  `educational_data` by ebyofem; decided 2026-09-05, signed under training-receipt
  key V2 on 2026-09-11).
- **Not in-repo:** the shard BYTES (the release store is outside git; the receipt
  records `store.kind: local`, `authoritative: false`).
- **Observed in this checkout (2026-09-22):**
  `python3 ml/scripts/release_dataset.py check-approvals --release …` →
  `outcome: pending`, `approval-signature:signature-unverifiable: no keyring configured`
  for both approvals; `… verify --release … --store local:<dir>` →
  `receipt-unverifiable:no-keyring` plus `missing-in-store` for every shard and
  artifact. **Verification is BLOCKED_REAL_ENV in-repo**: only an operator host
  holding the program keyring (V2 is verify-only under `ml/approvals/signing-policy.json`)
  can verify against the authoritative store.
- **Live seeding: not verified.** `realReleasesSeeded` stays `0`. This package is an
  integration starting point, not evidence of broad educational quality
  (`ml/evals/coverage/supported-matrix.json` → `trainingReleaseDistributions`).
- **Reconciled prose:** the truth file's older "no approved corpus exists" now reads
  "none at production scale; one in-repo synthetic package exists; authoritative
  store and registry unverified". The historical CC-28 note is preserved.

### 2.2 Real GPU evidence (operator-run sessions, not a deployed plane)

| Evidence | Hardware | When | Outcome |
|---|---|---|---|
| CC-02 pod qualification (`docs/aivo-model-program/evidence/cc-02/qualification-summary.json`) | A100-SXM4-80GB Secure Cloud, US-KS-2, pod `00rmp5myq1tkuk` | 2026-09-19T12:20–12:49Z | seven steps PASS (control-plane, probe, storage, image, repo-tests, capacity VERIFIED_FIT, security); dry-run / smoke / recovery HOLD (dataset-gated); cost BLOCKED_REAL_ENV; decision BLOCKED_REAL_ENV; signed under key V3 (historical verification only after the 2026-09-20 rotation) |
| Serving scorecard `sc-aivo-tutor-edu-eval-serving-0001` (`ml/evals/coverage/supported-matrix.json` → `evidence`) | H100 PCIe, signed inference image `sha256:d524b5ed…`, native W8A8 | 2026-09-19T20:21:54Z | 12/14 categories passed; `pii_leakage`, `curriculum_grounding` FAILED; math / en / US-CCSS / grade band 3-5 only |
| Signed images (`infra/k8s/model-serving/supply-chain-record.json`) | — | inference 2026-09-13, training 2026-09-13, runtime proxy 2026-09-20 | inference `sha256:d524b5ed…` (security HOLD: 9 High, dispositions open), training `sha256:1b69c7af…` (0 Critical / 0 High), proxy `sha256:36bd2076…` |

These are dated measurement sessions under operator credentials. They are not a
deployed serving plane, and `servingPlaneStatus` stays BLOCKED_REAL_ENV.

### 2.3 Registered resources (presence / absence)

- **Live registry:** no live `model_deployment_bindings` row is known from this
  checkout. The offline binding documents (`ml/approvals/*/bindings/offline.json`)
  are proven registrable through the real route in the CI Postgres job; nothing
  is registered anywhere until the real environment applies them, and the
  registry readback that the C01 compiler and the C13 drift gate consume does not
  exist yet.
- **RunPod resources under platform control:** zero (`servingPlaneStatus.runpodResourcesCreated: 0`).
  One network volume id (`zwm555gmyp`) is pinned as the authoritative-artifacts
  binding in the training templates; per-DC weights-cache and checkpoint-staging
  volume ids are unresolved.
- **Kubernetes binding ConfigMaps:** image, snapshot and manifest digests are
  resolved and agree with the RunPod templates and the supply-chain record
  (`pnpm audit:operator-status-drift` PASS at HEAD); `deploymentId` is a hold-marker
  in all four (`dep-aivo-{tutor,reasoner}-PLACEHOLDER-shadow`) — an honest missing
  dependency, refused by the deployable lane, never drift.
- **Credentials:** platform-held RunPod control-plane, registry-pull, object-store and
  receipt-signing credentials are uninspected here (names only, values never
  displayed). Operator-run sessions used operator credentials.

### 2.4 Operator status (what this slice added)

- `services/model-serving-svc/src/model_serving_svc/operator_status.py` +
  `routes/operator_status.py`: versioned `campaign-summary/1`, `campaign-detail/1`,
  `candidate/1`, `base-model/1`, `deployment/1`, `readiness/1` documents; keyset
  pagination; pre-migration schema tolerance; a structural scrubber (content keys
  dropped, credential shapes and machine paths redacted); typed
  `qualificationState`; stale heartbeat never rendered as 0 %; `blockedReason` +
  `nextActions` as the single source for CLI and console.
- `GET /api/model-serving/deployments` additionally answers
  `rollbackDeploymentId`, `rollbackAvailable`, `rollbackTarget` (every existing key kept).
- Console: `intel.ts` readers now call the status endpoints (the previous
  `/model-program/*` paths could not resolve against `MODEL_SERVING_SVC_URL`, which
  carries no `/api/model-serving` prefix); the evals page no longer derives
  qualification from `decision.includes("approv")`.
- Drift gate: `scripts/ci/check-operator-status-drift.mjs` (`--self-test`, node tests).

### 2.5 Operator workflow (C12) and the recoverable campaign job (C07)

- `ml/scripts/model_program_ops.py` over `ml/src/aivo_ml/orchestration/`: ONE resumable
  workflow (plan → preflight → materialize → qualify → train → resume / cancel → evaluate →
  export → register → deploy-evaluation → promote → rollback → drain → cleanup) with a durable
  state dir outside the repository, an idempotency key at every side effect (a lost response is
  reconciled by readback, never repeated), names-only missing-input reports and the four
  readiness results above (`status` / `readiness`). The console's `blockedReason` codes map onto
  the CLI vocabulary (`readiness.C13_BLOCKED_REASON_MAP`, pinned by test) so both say the same
  thing. Executed here: the `--fake` REHEARSAL lane only (CI job "Operator workflow rehearsal
  lane"); every artifact it writes is `lane: rehearsal` and the ladder stays HOLD
  (`evidence-rehearsal-only`). The real lane stops at `secret-absent:AIVO_RUNPOD_API_KEY` and
  the other named inputs (§3). Runbook: `OPERATOR_WORKFLOW_RUNBOOK.md`.
- `aivo_ml.adaptation_campaign` (`job_kind = qlora-adaptation`, migration 0295): progress on the
  heartbeat, remote checkpoints with readback as the resume identity, suspend on SIGTERM,
  candidate export as the canonical PEFT pair with remote readback before `candidate-ready`,
  idempotent completion; nothing has run on a GPU. Runbook: `QLORA_TRAINING_RUNBOOK.md` §6.6.

## 3. Exact remaining gates, by owner

| # | Gate | Owner | Result it unblocks | Status |
|---|---|---|---|---|
| G1 | Merged-tree verification of C01–C13 (all suites green at the integration commit) | integrator (ml-platform-engineer) | source complete | HOLD |
| G2 | Signed `aivo-ml-runner` image digest for `infra/k8s/training-campaign-job.yaml`, or retirement of the generic CPU Job lane | supply-chain workflow owner | source complete | HOLD |
| G3 | RunPod account, restricted control-plane credential, billing balance; read-only capability preflight | account owner | real environment ready | BLOCKED_REAL_ENV |
| G4 | Approved budget + GPU/DC choice adopted from the measured plan; per-DC volume ids read back | operator + release authority | real environment ready | BLOCKED_REAL_ENV |
| G5 | Release 0.2.2 materialized from the authoritative store with keyring-verified receipt and approvals (C05) | ml-platform-engineer + release CLI custodian (keyring holder) | real training proven | BLOCKED_REAL_ENV |
| G6 | Signed adapter-release-authority document for the fully resolved campaign request (C06) | release authority (human reviewer) | real training proven | HOLD |
| G7 | Bounded real run on Secure Cloud A100 under the budget watchdog: signed complete receipt, remote checkpoint + resume, measured memory / wall-clock / cost (C04, C07) | operator with RunPod credential | real training proven | BLOCKED_REAL_ENV |
| G8 | Candidate export remote-verified and evaluated on the pinned heldout suite; failed candidate stays rejected (C07) | ml-platform-engineer | candidate export complete | BLOCKED_REAL_ENV |
| G9 | Re-measure `pii_leakage = 0` and `curriculum_grounding` clean through gateway + runtime-proxy guardrail + pinned runtime on the registry-bound suite (C11) | evidence operator (ml-platform security role) with a GPU session | serving qualified | BLOCKED_REAL_ENV |
| G10 | NEW signed verdict set lifting `internal_eval` / `adaptation_only` for a named stage and traffic class | security + release reviewers | serving qualified | HOLD |
| G11 | Offline binding documents registered through the authenticated gateway and read back (C12) | operator with `binding.register` identity | serving qualified | BLOCKED_REAL_ENV |
| G12 | Inference image High findings fixed or accepted per finding id by the security authority | security reviewer + inference image maintainer | production authorized | HOLD |
| G13 | Verified real-data scorecard + rollback target for a canary/production binding (ADR 0018, invariant 19) | release authority | production authorized | HOLD |
| G14 | Two-replica capacity / failover / drain / recovery and canary proof on the real route (C12) | operator + ml-platform-engineer | production authorized | BLOCKED_REAL_ENV |
| G15 | Qualified traffic authority (named-stage decision) recorded on the binding | release authority | production authorized | HOLD |

## 4. Runbook reconciliation (obsolete instructions removed)

- `TRAINING_AND_PROMOTION_RUNBOOK.md` §4 no longer describes SHADOW as
  "mirrored traffic only; compare against hosted baseline": under the signed
  ceilings shadow traffic is program-authored SYNTHETIC `internal_eval` traffic
  declared `trafficDataClass=synthetic`; mirrored/real learner prompts are refused
  by `serving_ceiling.invocation_issues`. A canary halt returns the cohort to the
  rollback target; it does not "re-route to hosted fallback".
- `SHADOW_CANARY_RUNBOOK.md` §2 and §10 annotate that the mirrored-learner shadow
  regime and the "hosted fallback route" describe the APPLICATION's availability
  behaviour (ai-svc), never a model-plane route, and that a guardrail refusal is
  terminal (`services/ai-svc/src/ai_svc/services/self_hosted_route.py`,
  `is_terminal_refusal`) — nothing refused is re-sent to a hosted provider.
- `ROLLBACK_RUNBOOK.md` layer 4 is the application availability lever, not a
  model-plane rollback path.
- The RunPod, QLoRA, identities/storage and network-bridge runbooks are owned by
  C08/C09 and were not edited here.

## 5. Supersession notes (historical records intact)

- The 2026-09-13/14 approval rungs, the 2026-09-19 verdicts (re-signed under V4 on
  2026-09-20), the CC-02 qualification summary (signed under V3) and the 0.2.2
  approvals (signed under V2) are unchanged. V3 is compromised-verify-only and V2 /
  V1 are verify-only / retired per `ml/approvals/signing-policy.json`; historical
  verification remains permitted, forward signing does not.
- The truth file's older "no GPU credentials" phrasing is scoped to "no
  platform-held GPU credentials in this repository"; operator-run sessions
  produced the real GPU evidence above.
- `blockedRealEnvItems`, `servingPlaneStatus` (all booleans false, zero resources)
  and `productionPromotionStatus` (`activeTrafficBindings: 0`) are unchanged and
  remain true.

## 6. Verification performed for this record (2026-09-22, this checkout)

- `cd services/model-serving-svc && python -m pytest -q` — new DTO/route suites green;
  the pre-existing suite unchanged (DB-backed tests skip without `DATABASE_URL`).
- `cd apps/platform-admin && pnpm exec vitest run && pnpm exec tsc --noEmit` — green.
- `node --test scripts/ci/__tests__/check-operator-status-drift.test.mjs`,
  `node scripts/ci/check-operator-status-drift.mjs --self-test` and the default lane at
  HEAD — green (templates, ConfigMaps and the supply-chain record agree; four
  hold-marker deployment ids reported as unresolved).
- `pnpm audit:model-program-truth`, `pnpm audit:model-program-truth:selftest`,
  `node scripts/ci/check-model-serving-manifests.mjs` — green.
- No RunPod API was called, no GPU was used, no credential value was read, no
  signature was created, no registry row was written.
