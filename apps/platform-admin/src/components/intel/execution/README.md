# Execution detail (D01) — route / API handoff

The one RunPod operations view: `/platform/intel/campaigns/[campaignId]` (RSC shell
`src/app/platform/intel/campaigns/[campaignId]/page.tsx` + client island
`ExecutionDetailClient.tsx`). Everything renders from ONE document — C13's
`campaign-detail/1` (`GET /api/model-serving/model-program/status/campaigns/{id}`,
adapter `lib/platform-api/operator-status.ts` `adaptCampaignDetail`) — read page-locally
through `svcJsonMeta` in the same `OverviewSourceResult` discipline as `lib/platform-api/intel.ts`
(C13-owned; no new endpoint, no new reader there). A 404 is `notFound()`; `forbidden` /
`unconfigured` / transport failures render the unavailable block with the reason code.

The eight panels are server-rendered and stateless (`IdentityPanel.tsx` also exports the
shared chrome: `ExecutionPanel`, `Fact`, `EvidenceChips`, `CommandBlock`, `DigestChip`,
`UnknownValue`). Only `ExecutionActions.tsx` is `"use client"`; the island wires it to
`useStepUp`, `IntelConfirmDialog`, `IntelReceiptHost` and `router.refresh()`.

## Which DTO fields feed which panel

| Panel | `campaign-detail/1` fields | Rendered as |
|---|---|---|
| `ReadinessLadder` | `status`, `failure`, `artifact.receiptPresent/receiptDigest`, `candidate.eligible/remoteVerifiedAt`, `candidateState`, `qualificationState/qualificationSource`, `pool.ceiling`, `pool.bindings[].active/stage/receiptStatus`, `rollback.rollbackAvailable`, `evidence[]`, `schema`, `blockedReason`, `observedAt` | four rungs — training complete / candidate ready / serving qualified / traffic authorized — each PASS/HOLD/FAIL/BLOCKED_REAL_ENV/NOT_APPLICABLE with its own evidence chips (provenance + `asOf` + age vs `observedAt`) and a synthetic/stale caveat. Never one badge. |
| `IdentityPanel` | `id`, `name`, `jobKind`, `track`, `familyMember`, `modelVersion`, `base.*`, `candidate.{baseWeightsDigest,adapterDigest,bundleDigest,tokenizerDigest,imageDigest,sourceSha,recipeId,recipeVersion,remoteVerifiedAt}`, `config.{configDigest,codeSha,evalSuiteVersion}`, `dataset.*`, `manifests[]`, `approvals.*` | digests as `MonoCode` (full value in `title`), missing identity = "unknown · <why>" |
| `EnvironmentBudgetPanel` | `pool.pool`, `pool.ceiling.{name,maxStage,allowedDataClasses}`, `pool.highestStage`, `dataset.dataOrigins`, `jobKind`, `candidate.gpuProfile`, `spend.*` | ceiling badge; typed set comparison dataset classes ⊆ admitted classes; runner topology from `jobKind` (RunPod Pod vs k8s Job); spend keys as measured; `estimatedUsd ≥ requestedUsd` → the `cost-limit` note |
| `PrerequisitesPanel` | `schema`, `blockedReason`, `base.approvalStatus`, `dataset.manifestDigests`, `pool.ceiling` vs `dataset.dataOrigins`, `approvals.approvedAt`, `claim.*`, `heartbeat.*`, `staleHeartbeat`, `artifact.receiptPresent`, `evidence[training-receipt|candidate-evaluation]`, `candidate.remoteVerifiedAt`, `candidate.evaluation`, `nextActions[kind=cli]` | one row per prerequisite: status + provenance (field name) + `asOf` + the EXACT next action — console link, verbatim CLI command block (the DTO's own `cli` action when it names one, else the runbook step), or a named human decision. The blocked reason is also shown in the CLI vocabulary via `tokens.cliVocabularyFor` (twin of `readiness.C13_BLOCKED_REASON_MAP`). Named real inputs are listed by NAME only. |
| `LiveStatePanel` | `status`, `attempt`, `maxAttempts`, `claim.*`, `heartbeat.*`, `staleHeartbeat`, `progress.*`, `failure`, `schema`, `observedAt` | heartbeat tri-state (fresh / stale / unknown); progress bar only when `progress.measured` and fresh; stale → amber "last measured N %" (never 0 %); unmeasured → "unknown" |
| `CheckpointPanel` | `checkpoint.{step,remoteKey,manifestKey,sha256,verifiedAt}`, `nextActions[resume-runner|reclaim-after-lease]` | checkpoint facts + the runner's resume command verbatim + the operator CLI `resume` step |
| `CandidatePanel` | `candidate.*`, `candidateState`, `qualificationState/qualificationSource`, `scorecard.*`, `pool.ceiling`, `evidence[]` | artifacts, receipts, evaluation status / failed categories (verbatim, "no waiver"), recorded scorecard (`dataOrigin` synthetic is amber), allowed ceiling, evidence chips |
| `BindingPanel` | `pool.bindings[]`, `pool.highestStage`, `rollback.{rollbackDeploymentId,rollbackAvailable,rollbackTarget,reason}`, `familyMember` | binding table; live binding = active binding at the highest stage; rollback target identity or the explicit fail-closed path (kill switch for the model); operator CLI `rollback` command. **Eligible capacity is not a field of `campaign-detail/1`** — rendered as unknown with its provenance (the balancer readback the CLI `promote` step records). |
| `ExecutionActions` | `nextActions[]` (`kind`, `operation`, `capability`, `allowed`, `command`, `runbook`, `reason`), `status`, `id` | see below |

## Which actions call which BFF path

All console mutations POST `model-serving/internal/model-program/campaigns/{id}/transition`
with body `{ toStatus, reason }` through `/api/bff/model-serving/**`. The BFF
(`src/app/api/bff/[svc]/[...path]/route.ts`, C02) resolves the operation from
`TRANSITION_OPERATIONS` in `lib/platform-api/model-program-operations.ts`, decides the
capability over the validated session, demands `x-step-up-token` for step-up operations,
and mints the human delegation for exactly that operation. `tokens.ts` `CONSOLE_TRANSITIONS`
is a verbatim twin of that table (the client island cannot import a module that pulls
`node:crypto`); `__tests__/execution-detail.test.tsx` pins the two equal.

| Verb (pack) | DTO `nextActions` entry | Mode | BFF | Capability (service → intel UX) | Step-up |
|---|---|---|---|---|---|
| review · approve | `transition-approved` | console | `toStatus: approved` | `model_program.approve` → `governance.approve` | `model_program.approve` (registered `HighRiskOperationKey`) |
| review · reject | `transition-rejected` | console | `toStatus: rejected` (reason required) | `model_program.qualify` → `governance.approve` | `model_program.qualify` |
| review · qualify | `transition-qualified` | **release** | allowlisted, but the body needs the scorecard document this console does not hold | `model_program.qualify` | — (exact command shown; CLI `evaluate` produces the scorecard) |
| queue | `transition-queued` (from `approved`) | console | `toStatus: queued` | `model_program.operate` → `mlops.operate` | none |
| retry | `transition-queued` (from `failed`, only while `attempt < maxAttempts`; never after an evaluation failure — the producer never offers it) | console | `toStatus: queued` | `model_program.operate` → `mlops.operate` | none |
| cancel | `transition-cancelled` | console (typed `CANCEL`, reason required) | `toStatus: cancelled` | `model_program.operate` → `mlops.operate` | none |
| rollback (campaign stage) | `transition-staging` / `transition-canary` when it is a demotion | console (typed `ROLLBACK`, reason required) | `toStatus: staging|canary` | `model_program.operate` → `mlops.operate` | none at the BFF; a backend `step_up_required` renders the fail-closed state |
| promote (ladder) | `transition-registered/shadow/production` | **release** | refused by the BFF (`404 OPERATION_NOT_ALLOWED`) | `model_program.approve` + step-up at the service | shown as the exact transition command + runbook + CLI step |
| plan / execute | — (runbook) | **cli** | never proxied | — | `model_program_ops.py plan / preflight / materialize / train` |
| resume · cancel Pod · drain · cleanup | `resume-runner` / `reclaim-after-lease` (DTO cli) + runbook | **cli** | never proxied | — | exact commands |
| rollback (deployment binding) | `rollback` (`model-serving:rollback`) | **cli** | never proxied (workload scope, C02) | — | `model_program_ops.py rollback` (qualified target or the recorded fail-closed path) |
| register binding / promote binding | `register-*-binding` (`model-serving:binding.register` / `model-serving:promote`) | **cli** | never proxied | — | `model_program_ops.py deploy-evaluation` / `promote` |
| observe | `observe` (`model_program.read`) | read | `router.refresh()` | — | — |
| human decisions | `review-failure`, `review-scorecard`, `new-campaign`, `new-signed-verdict-set` | human | — | named roles via `requiresCaption` | never signed here |

A `denied` action (capability held by another seat) renders as a caption with
`requiresCaption(...)` — no button. A `refused` action (`allowed: false` from the producer)
renders the producer's reason. `preview` mode (State Gallery) renders console actions as
labels: nothing is wired there.

## Response states (pending / error / retry contracts)

`classifyExecutionResponse(status, body, transportError)` maps the wire to a closed
`ExecutionOutcome` vocabulary; `postExecutionOperation` keeps the FULL body because the BFF
relays the service's FastAPI `detail` envelope verbatim and `bffMutate` would flatten it to
`HTTP_409`. Every outcome carries `next` (`retry` / `reread` / `step-up` / `sign-in` / `cli`
/ `none`) and `retryable`; the panel renders the matching control and an `aria-live` status.

| Outcome | Wire today | Retryable |
|---|---|---|
| `step_up_required` | BFF 401 `{error:"step_up_required"}` → `useStepUp` dialog → retry with the exact grant | via step-up |
| `session_expired` | BFF 401 `SESSION_EXPIRED` | sign in |
| `forbidden` | BFF 403 `capability_denied`; service 403 `automation-cannot-take-human-only-transition`; service 409 `two-person-rule:*` | no |
| `not_console_operation` | BFF 404 `OPERATION_NOT_ALLOWED` | CLI / release |
| `changed_plan` | service 409 `transition-not-allowed:<from>-><to>`; 404 unknown campaign | re-read |
| `stale_evidence` | service 409 `scorecard:*` | CLI (`evaluate`) |
| `prerequisite_missing` | service 409 `no-deployment-binding:*` | CLI (`deploy-evaluation`) |
| `validation` | service 409/422 `reason:*`, `toStatus:*` | yes |
| `conflict` | service 409 without a classified issue | re-read |
| `lost_response` | BFF 502 `SERVICE_UNREACHABLE`, fetch threw | re-read first (the request may have landed) |
| `runtime_unavailable` | BFF 503 `DELEGATION_UNAVAILABLE` / `SERVICE_UNCONFIGURED`, service 503 | yes |
| `interrupted_worker`, `partial_upload`, `cost_limit`, `revoked_artifact` | **reserved issue prefixes** (`lease|claim|worker|runner:*`, `upload|candidate-not-remote-verified:*`, `budget|budget-reservation|cost-limit|spend-cap:*`, `contains-revoked-source|revoked|receipt-revoked|artifact-revoked:*`) — no console route emits them today; the DTO-level states render from `blockedReason` / `candidateState` / `spend` instead | CLI / none |

## What stays CLI-only and why

- **Provisioning, training, resume, Pod cancel, drain, cleanup, deployment rollback, binding
  registration, promotion, kill switch**: the budget ledger, watchdog lease, side-effect ledger
  and the workload scopes (`model-serving:binding.register|promote|rollback|kill-switch`) live
  in the operator CLI (`ml/scripts/model_program_ops.py`, C12) and the registry's
  workload-identity surface; the BFF never allowlists them (C02), so the console shows the
  exact command instead of a lever it cannot honestly pull.
- **Qualification (`qualified`)**: allowlisted, but the transition body must carry the scorecard
  document; the console has no scorecard input and must not construct one.
- **Ladder promotions (`registered` / `shadow` / `production`)**: excluded from the BFF table
  by design (C02 §7.3); shown as release-process entries.
- **Secrets**: named (`AIVO_RUNPOD_API_KEY`, `AIVO_TRAINING_RECEIPT_KEY_V<active>`, …), never
  displayed or pasted; presence is what `preflight` reports.

## Fixtures and gallery

`fixtures.ts` holds one typed `campaign-detail/1` document per state (synthetic ids
`00000000-0000-4000-8000-00000000000n`, digests `sha256:` + one hex char × 64) and the
response-outcome fixtures built through the classifier; `/platform/intel/state-gallery`
renders them in preview mode.
