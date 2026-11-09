# Operator Status Contract (C13)

- **Producer:** `services/model-serving-svc/src/model_serving_svc/operator_status.py`
  (pure DTO builders) served by `routes/operator_status.py` under
  `GET /api/model-serving/model-program/status/*` (scope `read`).
- **Consumers:** the operator CLI/`curl` (the raw document) and the
  platform-admin console (`apps/platform-admin/src/lib/platform-api/operator-status.ts`,
  `intel.ts`, the `/platform/intel/{campaigns,deployments,evals}` pages).
  The console renders `blockedReason` and `nextActions` VERBATIM, so CLI
  output and UI cannot disagree.
- **Fixtures:** `apps/platform-admin/src/lib/platform-api/__fixtures__/operator-status/*.json`
  are the byte-exact output of the Python builders at a fixed `now`;
  `services/model-serving-svc/tests/test_operator_status_dtos.py` regenerates
  and compares them (`AIVO_REGENERATE_OPERATOR_STATUS_FIXTURES=1`), and
  `apps/platform-admin/src/lib/__tests__/operator-status-adapter.test.ts`
  drives the adapters from them.
- **Drift gate:** `pnpm audit:operator-status-drift` (see §6).

## 1. Routes

| Route | Document | Notes |
|---|---|---|
| `GET …/status/campaigns?status=&familyMember=&limit=&cursor=` | page of `campaign-summary/1` | keyset cursor over `(created_at, id)`, `limit` 1–200 (default 50) |
| `GET …/status/campaigns/{id}` | `{campaign: campaign-detail/1}` | heavy evidence: config pins, manifests, history, scorecard summary, scrubbed candidate record |
| `GET …/status/candidates?familyMember=&limit=&cursor=` | page of `candidate/1` | completed runs (derivative qualification) |
| `GET …/status/base-models` | page of `base-model/1` | registry EVALUATION (`evaluationState`), a separate kind |
| `GET …/status/deployments?modelId=&active=&stage=&limit=&cursor=` | page of `deployment/1` | rollback target resolved by id; ledger verdict per binding |
| `GET …/status/readiness` | `readiness/1` | FOUR separate results (§5) |

Every list answers the page envelope `aivo.operator-status.page/1`:
`{itemKind, observedAt, schema, limit, count, nextCursor, items[]}` (deployments add
`ledgerState`). `nextCursor` is opaque and `null` on the last page; a
malformed cursor or an unknown filter value is refused with
`422 {"error":"status_query_rejected","issues":[…]}`. Without a registry every
route (except readiness) answers the existing envelope
`503 {"unavailable":{"capabilityId":"model-serving.operator-status","reasonCodes":["registry-database-unconfigured"],"fallback":"none"}}`;
readiness answers `200` with the registry-dependent results `BLOCKED_REAL_ENV`.

**Schema tolerance.** The C07 columns (`job_kind`, `progress`, `candidate`) may not
exist yet. The routes retry without them and every document then carries
`schema: "pre-progress-columns"`; the affected fields are `null`, never a
guessed phase.

## 2. `campaign-summary/1`

| Field | Meaning |
|---|---|
| `id`, `name`, `jobKind`, `familyMember`, `modelVersion`, `track`, `status` | row identity; `jobKind` ∈ `track-b-pretrain` / `qlora-adaptation` (derived from `track` on the pre-migration schema) |
| `base {registryId, modelRef, approvalStatus, approvalStatusKnown}` | base-model registry row (track-a) |
| `dataset {manifestIds, manifestDigests, roles, dataOrigins, releaseId}` | pinned manifests (digests only) and the release id from the pinned config |
| `approvals {createdBy, approvedBy, approvedAt, cancelledBy, cancelledAt, qualifiedBy}` | uuids only; `qualifiedBy` filled on detail from the `evaluating → qualified` event |
| `attempt`, `maxAttempts`, `claim {claimedBy, leaseExpiresAt, leaseActive}` | runner lease |
| `heartbeat {lastAt, ageSeconds, fresh, source}` | `fresh` is `true`/`false`/**`null` when undatable**; `source` ∈ `progress` / `lease-derived` |
| `staleHeartbeat` | `true` only for a `running` row whose heartbeat is dated and older than the stale threshold (`AIVO_OPERATOR_STATUS_STALE_HEARTBEAT_SECONDS`, default = lease) |
| `progress {phase, stepsDone, stepsPlanned, percent, attempt, asOf, measured, schema}` | MEASURED or `null`; `percent` only when both counts are known. **A stale heartbeat keeps the last measured value — never 0.** |
| `failure {code, detail, source}` | sanitized: credential-shaped tokens and machine paths redacted, ≤ 400 chars; never the raw `failure_reason` |
| `checkpoint {step, sha256, remoteKey, manifestKey, verifiedAt}` | reference only |
| `artifact {artifactDigest, receiptDigest, receiptPresent, peftAdapter, bundle}`, `receiptDigests[]`, `spend` | references/digests only |
| `candidate` | §3 summary or `null` |
| `qualificationState` ∈ `unevaluated` / `evaluating` / `qualified` / `rejected` / `not_applicable`; `qualificationSource` ∈ `campaign-transition` / `candidate-evaluation` / `none` | TYPED — from the state machine first, then the candidate's evaluation record; a failed candidate evaluation is `rejected` (never qualified by retry). Never a label substring. |
| `candidateState` ∈ `none` / `training-completed` / `upload-pending` / `evaluating` / `evaluation-failed` / `candidate-ready` / `qualified` / `rejected` | operator lifecycle of the candidate |
| `pool {pool, ceiling, highestStage, bindings[]}` | ADR 0024 pool, the signed ceiling in force, this family member/version's bindings |
| `rollback {rollbackDeploymentId, rollbackAvailable, rollbackTarget, reason}` | from the active highest-stage binding |
| `evidence[] {name, state, provenance, asOf, note}` | `state` ∈ `measured` / `synthetic` / `missing` / `stale` |
| `blockedReason` | closed prefix list (`operator_status.BLOCKED_REASONS`) or a `ceiling:…` issue |
| `nextActions[] {action, kind, command, capability, allowed, operation?, runbook?, reason?}` | §4 |

## 3. `candidate/1` and `base-model/1`

`candidate/1` is one completed campaign as a derivative candidate:
`campaignId`, `identityKind: "aivo_derivative"`, `candidate {state, eligible, bundleDigest,
adapterDigest, baseWeightsDigest, tokenizerDigest, recipeId, recipeVersion, imageDigest,
sourceSha, gpuProfile, remoteKeys, remoteVerifiedAt, evaluation {status ∈ ran|not_run|failed,
scorecardDigest, suiteVersion, failedCategories[], blockers[]}, receipts}`, plus the
summary's `qualificationState`, `pool`, `rollback`, `evidence`, `blockedReason`,
`nextActions`. `eligible` is the producer's remote-verification flag and is
`false` unless the candidate record says otherwise.

`base-model/1` is a registry row: `evaluationState` ∈ `candidate` / `evaluating` /
`approved` / `rejected`, `approval {approvedBy, approvedAt, createdBy}`,
`weightsDigest`, `evaluationReportDigest`, `evidence`, `blockedReason`, `nextActions`.
Base-model evaluation is never conflated with derivative qualification.

## 4. `nextActions` — the closed state machine

Derived from `TRAINING_CAMPAIGN_TRANSITIONS` plus the row's visible prerequisites:

| Row state | `blockedReason` | actions (kind) |
|---|---|---|
| draft | `awaiting-approval` | `transition-approved` (api, `model_program.approve`), `transition-cancelled` |
| approved | `awaiting-queue` | `transition-queued` (api, `model_program.operate`) |
| queued | `awaiting-runner` | `launch-training-pod` (cli, QLoRA only), `launch-runner` (cli) |
| running, fresh | — | `observe` (api), `transition-cancelled` |
| running, stale | `heartbeat-stale:<age>s` | `inspect-pod` (cli), `reclaim-after-lease` (cli) |
| running, undatable | `heartbeat-unknown` | `inspect-pod` (cli) |
| running/interrupted, checkpointed | `interrupted` | `resume-runner` (cli, `--resume-from`) |
| failed | `failed` / `attempts-exhausted` | `review-failure` (human); `transition-queued` (api) below the cap, else `new-campaign` (human) |
| completed, candidate-ready & eligible | `awaiting-qualification` / `evaluation-pending` | `transition-evaluating` (api), `register-offline-binding` (api, `model-serving:binding.register`) |
| completed, evaluation-failed | `evaluation-failed:<categories>` | `review-scorecard` (human), `new-campaign` (human) — never a retry |
| completed, upload-pending | `candidate-not-remote-verified:upload-pending` | `resume-runner` (cli) |
| evaluating | `awaiting-qualification` | `transition-qualified` / `transition-rejected` (human, `model_program.qualify`) |
| qualified … canary | `no-deployment-binding:<stage>` or `ceiling:…` | `register-<stage>-binding` (api) or `new-signed-verdict-set` (human, `allowed: false`); ladder transitions (`allowed` reflects the binding) |
| rejected / cancelled | `terminal:<status>` | `new-campaign` (human) |

`allowed`: `true` = the edge exists and every visible prerequisite holds; `false` = a
visible prerequisite fails (the route would refuse); `null` = depends on the caller's
authority (C02 delegation decides). CLI commands are the documented operator
commands with `<placeholders>` — never a secret value, never a machine-specific path.

## 5. `readiness/1` — four separate results

`results.{sourceComplete, realTrainingProven, servingQualified, productionAuthorized}`,
each `{status ∈ PASS|HOLD|BLOCKED_REAL_ENV, derivedStatus, committedStatus, reasonCodes,
evidence[], gates[], evidenceAsOf, note}`. `derivedStatus` comes from the registry
(bindings, scorecard ledger, campaigns — the invoke route's own verdict via
`scorecard_authority.traffic_binding_issues`); `committedStatus` from
`MODEL_PROGRAM_TRUTH.json → runpodExecutionPathStatus`; `status` is the WORST of the
two. Committed prose can therefore never raise a result to PASS, and the four are
never merged into one badge. `models[]` mirrors `/readiness` per family member
(`servable: null` when the registry is unconfigured). Evidence items older than 30
days are `stale`, never `measured`.

## 6. Drift gate

`node scripts/ci/check-operator-status-drift.mjs [--registry-readback FILE] [--status FILE]
[--inventory FILE] [--json]` compares (a) the committed RunPod templates + Kubernetes
binding ConfigMaps (as classified by the C01 inventory) + the signed supply-chain
record, (b) the registry readback (`{deployments:[…]}`, the same document the C01
compiler takes) and (c) a generated `readiness/1` document. Closed codes:
`TEMPLATE-IMAGE-DRIFT`, `TEMPLATE-SNAPSHOT-DRIFT`, `K8S-IMAGE-DRIFT`,
`K8S-DEPLOYMENT-ID-DRIFT`, `REGISTRY-READBACK-MALFORMED`,
`REGISTRY-DEPLOYMENT-ID-PLACEHOLDER`, `REGISTRY-DIGEST-MISMATCH`,
`REGISTRY-STAGE-ABOVE-CEILING`, `REGISTRY-ROLLBACK-MISSING`, `STATUS-KIND-UNKNOWN`,
`STATUS-STALE`, `STATUS-DEPLOYMENT-ID-DRIFT`, `STATUS-DIGEST-DRIFT`, `STATUS-STAGE-DRIFT`,
`STATUS-OVERCLAIM`, `INVENTORY-UNAVAILABLE`, `SELF-TEST`. Hold-marker deployment ids are
reported as unresolved, never as drift. `--self-test` plants every code.

## 7. Least privilege and content rules

Every route is `require_read`. No document carries heldout answers, prompts,
records, learner/tenant identifiers or secret values: `operator_status.scrub_document`
drops content-shaped keys (`RELEASE_CONTENT_KEYS` plus `heldout*`, `answerKey`,
`prompt(s)`, `messages`, `learnerId`, `token`, `apiKey`, …) and redacts
credential-shaped tokens (JWTs, bearer/worker credentials, `KEY=value`, URL userinfo,
long mixed blobs) and machine paths; `scrub_issues` names what a scrub would change
and the test suite plants secrets to prove they never survive. Digests and code SHAs are
identities and are kept.

## Console execution detail (D01)

`/platform/intel/campaigns/{id}` renders `campaign-detail/1` as one execution view: admitted
identities, environment / budget, prerequisites with the exact next action, live state (a stale
heartbeat keeps its last measured value, never 0 %), checkpoint / resume, candidate, live binding
and rollback target, and FOUR distinct readiness rungs (training complete, candidate ready,
serving qualified, traffic authorized). Console decisions are approve / reject (step-up) and
queue / retry / cancel / demote; registration, promotion, rollback, kill switch, provisioning,
resume and drain stay CLI (`docs/aivo-model-program/OPERATOR_WORKFLOW_RUNBOOK.md`) and the view
shows the verbatim command. `blockedReason` is rendered in the CLI vocabulary through the same
map the CLI uses (`readiness.C13_BLOCKED_REASON_MAP`; the console copy is pinned equal by test).

