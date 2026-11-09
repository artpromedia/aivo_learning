/**
 * Execution detail (D01) — state fixtures for the State Gallery and the
 * render tests. Typed against the C13 `campaign-detail/1` adapter row
 * (lib/platform-api/operator-status.ts) so a producer field change is a
 * compile error here.
 *
 * Every identity is SYNTHETIC and reads as such: ids are
 * `00000000-0000-4000-8000-00000000000n`, digests are `sha256:` + one hex
 * character repeated 64 times, deployment ids are `dep_synthetic_*`. No
 * secret VALUE appears anywhere — only secret NAMES (`AIVO_RUNPOD_API_KEY`
 * …), which is the rule the tests assert on. Nothing here is a runtime
 * claim; these documents exist so every state the pack names renders.
 */
import type { CampaignDetailRow, OperatorNextAction } from "@/lib/platform-api/operator-status";
import type { IntelRole } from "@/lib/rbac/intel";
import { classifyExecutionResponse, type ExecutionOutcome } from "./ExecutionActions";

export const SYNTHETIC_CAMPAIGN_ID = "00000000-0000-4000-8000-000000000001";
const AUTHOR = "00000000-0000-4000-8000-00000000000a";
const APPROVER = "00000000-0000-4000-8000-00000000000b";
const QUALIFIER = "00000000-0000-4000-8000-00000000000c";
const BASE_REGISTRY_ID = "00000000-0000-4000-8000-000000000005";
const MANIFEST_ID = "00000000-0000-4000-8000-000000000006";
const hex = (ch: string) => `sha256:${ch.repeat(64)}`;
const D = {
  artifact: hex("a"),
  image: hex("b"),
  scorecard: hex("c"),
  receipt: hex("d"),
  evalReceipt: hex("e"),
  checkpoint: hex("f"),
  manifest: hex("1"),
  config: hex("2"),
  bundle: hex("3"),
  adapter: hex("4"),
  baseWeights: hex("6"),
  tokenizer: hex("7"),
  rollbackArtifact: hex("9"),
} as const;
const SOURCE_SHA = "a".repeat(40);
const OBSERVED = "2026-09-22T12:00:00Z";
const TRANSITION = (to: string) =>
  `POST /api/model-serving/internal/model-program/campaigns/${SYNTHETIC_CAMPAIGN_ID}/transition {"toStatus":"${to}"}`;
const RUNBOOK_TRAINING = "docs/aivo-model-program/TRAINING_AND_PROMOTION_RUNBOOK.md";
const RUNBOOK_QLORA = "docs/aivo-model-program/QLORA_TRAINING_RUNBOOK.md";
const RUNBOOK_RUNPOD = "docs/aivo-model-program/RUNPOD_DEPLOYMENT_RUNBOOK.md";
const RUNBOOK_SHADOW = "docs/aivo-model-program/SHADOW_CANARY_RUNBOOK.md";
const CONTRACT_DOC = "docs/aivo-model-program/OPERATOR_STATUS_CONTRACT.md";
const CMD_RESUME =
  "cd /workspace/repo/ml && python3 scripts/train_qlora.py --config <config.json> --run-config <run.json> --snapshot /models/current --release-id <releaseId> --release-dir <release-dir> --pod-qualification <qualification-summary.json> --release-authority-doc <authority.json> --stage bounded (see runbook step 4) --resume-from <checkpoint>";
const CMD_LAUNCH =
  "cd /workspace/repo/ml && python3 scripts/train_qlora.py --config <config.json> --run-config <run.json> --snapshot /models/current --release-id <releaseId> --release-dir <release-dir> --pod-qualification <qualification-summary.json> --release-authority-doc <authority.json> --stage bounded (see runbook step 4)";
const CMD_LAUNCH_POD =
  'python3 infra/runpod/scripts/deploy.py create --config infra/runpod/deployments/aivo-ali-training-a100.json --idempotency-key "$AIVO_IDEMPOTENCY_KEY"';
const CMD_INSPECT_POD = 'python3 infra/runpod/scripts/deploy.py inspect --config infra/runpod/deployments/aivo-ali-training-a100.json --pod-id "$AIVO_POD_ID"';

const transition = (to: string, capability: string, allowed: boolean | null): OperatorNextAction => ({
  action: `transition-${to}`,
  kind: "api",
  command: TRANSITION(to),
  capability,
  allowed,
  operation: `model_program.campaign.transition.${to}`,
  runbook: RUNBOOK_TRAINING,
  reason: null,
});
const cli = (action: string, command: string, runbook: string, reason: string | null = null): OperatorNextAction => ({
  action,
  kind: "cli",
  command,
  capability: null,
  allowed: null,
  operation: null,
  runbook,
  reason,
});
const human = (action: string, capability: string, reason: string | null = null, allowed: boolean | null = null): OperatorNextAction => ({
  action,
  kind: "human",
  command: null,
  capability,
  allowed,
  operation: null,
  runbook: RUNBOOK_TRAINING,
  reason,
});
const observe: OperatorNextAction = {
  action: "observe",
  kind: "api",
  command: `GET /api/model-serving/model-program/status/campaigns/${SYNTHETIC_CAMPAIGN_ID}`,
  capability: "model_program.read",
  allowed: true,
  operation: null,
  runbook: CONTRACT_DOC,
  reason: null,
};
const registerBinding = (stage: string): OperatorNextAction => ({
  action: `register-${stage}-binding`,
  kind: "api",
  command: `POST /api/model-serving/internal/deployments {…stage:"${stage}"…}`,
  capability: stage === "canary" || stage === "production" ? "model-serving:promote" : "model-serving:binding.register",
  allowed: true,
  operation: null,
  runbook: RUNBOOK_SHADOW,
  reason: null,
});

const CANDIDATE_READY: NonNullable<CampaignDetailRow["candidate"]> = {
  state: "candidate-ready",
  eligible: true,
  bundleDigest: D.bundle,
  adapterDigest: D.adapter,
  baseWeightsDigest: D.baseWeights,
  tokenizerDigest: D.tokenizer,
  recipeId: "aivo-ali-pedagogy-tutor-v0.1",
  recipeVersion: "0.1.0",
  imageDigest: D.image,
  sourceSha: SOURCE_SHA,
  gpuProfile: "a100-sxm-80gb",
  remoteKeys: { bundle: "candidates/synthetic-0.1/bundle.tar", peftAdapter: "candidates/synthetic-0.1/adapter.safetensors" },
  remoteVerifiedAt: "2026-09-22T11:50:00Z",
  evaluation: { status: "ran", scorecardDigest: D.scorecard, suiteVersion: "edu-eval/1.0.2", failedCategories: [], blockers: [] },
  receipts: { run: D.receipt, evaluation: D.evalReceipt },
};

const CHECKPOINT = {
  manifestKey: "checkpoints/synthetic-0.1/step-000400.manifest.json",
  remoteKey: "checkpoints/synthetic-0.1/step-000400.pt",
  sha256: D.checkpoint,
  step: 400,
  verifiedAt: "2026-09-22T11:58:00Z",
};

const ev = (name: string, state: "measured" | "synthetic" | "missing" | "stale", provenance: string | null, asOf: string | null, note: string | null = null) => ({
  name,
  state,
  provenance,
  asOf,
  note,
});

/** The common synthetic campaign; every fixture overrides from here. */
export function baseDetail(overrides: Partial<CampaignDetailRow> = {}): CampaignDetailRow {
  return {
    kind: "aivo.operator-status.campaign-detail/1",
    schema: "progress-columns",
    observedAt: OBSERVED,
    id: SYNTHETIC_CAMPAIGN_ID,
    name: "synthetic-tutor-pedagogy-0.1",
    jobKind: "qlora-adaptation",
    familyMember: "aivo-tutor",
    modelVersion: "0.1.0-synthetic",
    track: "track-a",
    status: "running",
    base: { registryId: BASE_REGISTRY_ID, modelRef: "hf:synthetic/base-model", approvalStatus: "approved", approvalStatusKnown: true },
    dataset: {
      manifestIds: [MANIFEST_ID],
      manifestDigests: [D.manifest],
      roles: ["sft"],
      dataOrigins: ["synthetic"],
      releaseId: "aivo_educore_sft/synthetic-release/0.0.0",
    },
    approvals: { createdBy: AUTHOR, approvedBy: APPROVER, approvedAt: "2026-09-22T10:00:00Z", cancelledBy: null, cancelledAt: null, qualifiedBy: null },
    attempt: 1,
    maxAttempts: 3,
    claim: { claimedBy: "runner:synthetic-a100", leaseExpiresAt: "2026-09-22T12:10:00Z", leaseActive: true },
    heartbeat: { lastAt: "2026-09-22T11:59:30Z", ageSeconds: 30, fresh: true, source: "progress" },
    staleHeartbeat: false,
    progress: { phase: "running", stepsDone: 120, stepsPlanned: 1000, percent: 12, attempt: 1, asOf: "2026-09-22T11:59:30Z", measured: true, schema: "progress-columns" },
    failure: null,
    checkpoint: null,
    artifact: { artifactDigest: null, receiptDigest: null, receiptPresent: false, peftAdapter: null, bundle: null },
    receiptDigests: [],
    spend: { estimatedUsd: 12.5, requestedUsd: 40 },
    candidate: null,
    qualificationState: "not_applicable",
    qualificationSource: "none",
    candidateState: "none",
    pool: { pool: "default-tutoring", ceiling: { name: "internal_eval", maxStage: "shadow", allowedDataClasses: ["synthetic"] }, highestStage: null, bindings: [] },
    rollback: { rollbackDeploymentId: null, rollbackAvailable: false, rollbackTarget: null, reason: "no-binding" },
    evidence: [
      ev("training-receipt", "missing", null, null),
      ev("checkpoint", "missing", null, null),
      ev("scorecard", "missing", null, null),
      ev("heartbeat", "measured", "progress", "2026-09-22T11:59:30Z"),
    ],
    blockedReason: null,
    nextActions: [observe, transition("cancelled", "model_program.operate", true)],
    createdAt: "2026-09-22T09:58:20Z",
    updatedAt: "2026-09-22T11:59:30Z",
    config: { configDigest: D.config, evalSuiteVersion: "edu-eval/1.0.2", codeSha: SOURCE_SHA, priority: 0, keys: ["releaseId", "steps"] },
    manifests: [{ manifestId: MANIFEST_ID, role: "sft", datasetName: "synthetic-release", version: "0.0.0", manifestDigest: D.manifest, dataOrigin: "synthetic" }],
    history: [
      { fromStatus: null, toStatus: "draft", actor: `user:${AUTHOR}`, reason: null, details: { configDigest: D.config }, createdAt: "2026-09-22T09:58:20Z" },
      { fromStatus: "draft", toStatus: "approved", actor: `user:${APPROVER}`, reason: null, details: { kind: "human" }, createdAt: "2026-09-22T10:00:00Z" },
    ],
    scorecard: null,
    candidateRecord: null,
    ...overrides,
  };
}

export interface ExecutionFixture {
  id: string;
  title: string;
  /** What the fixture demonstrates (the pack state it covers). */
  note: string;
  detail: CampaignDetailRow;
  /** Seat the gallery renders the actions for. */
  role: IntelRole;
  /** An action outcome to render alongside (response-state fixtures). */
  outcome?: ExecutionOutcome;
}

const completedEvidence = [
  ev("training-receipt", "measured", D.receipt, "2026-09-22T11:59:30Z"),
  ev("checkpoint", "measured", CHECKPOINT.remoteKey, CHECKPOINT.verifiedAt),
  ev("scorecard", "missing", null, null),
  ev("candidate-evaluation", "measured", D.scorecard, "2026-09-22T11:50:00Z"),
  ev("candidate-bundle", "measured", D.bundle, "2026-09-22T11:50:00Z"),
  ev("heartbeat", "measured", "progress", "2026-09-22T11:48:20Z"),
];

export const EXECUTION_FIXTURES: readonly ExecutionFixture[] = [
  {
    id: "draft-awaiting-approval",
    title: "Draft · awaiting approval",
    note: "Review: the two-person approval is a console decision (model_program.approve + step-up).",
    role: "platform-admin",
    detail: baseDetail({
      status: "draft",
      approvals: { createdBy: AUTHOR, approvedBy: null, approvedAt: null, cancelledBy: null, cancelledAt: null, qualifiedBy: null },
      claim: { claimedBy: null, leaseExpiresAt: null, leaseActive: false },
      heartbeat: { lastAt: null, ageSeconds: null, fresh: null, source: null },
      progress: { phase: null, stepsDone: null, stepsPlanned: null, percent: null, attempt: null, asOf: null, measured: false, schema: "progress-columns" },
      spend: { estimatedUsd: null, requestedUsd: 40 },
      evidence: [ev("training-receipt", "missing", null, null), ev("checkpoint", "missing", null, null), ev("scorecard", "missing", null, null), ev("heartbeat", "missing", null, null)],
      blockedReason: "awaiting-approval",
      nextActions: [transition("approved", "model_program.approve", true), transition("cancelled", "model_program.operate", true)],
      history: [{ fromStatus: null, toStatus: "draft", actor: `user:${AUTHOR}`, reason: null, details: { configDigest: D.config }, createdAt: "2026-09-22T09:58:20Z" }],
    }),
  },
  {
    id: "queued-awaiting-runner",
    title: "Queued · awaiting runner",
    note: "Execute: provisioning and the runner launch are CLI-only (paid execution never starts from the console).",
    role: "platform-admin",
    detail: baseDetail({
      status: "queued",
      claim: { claimedBy: null, leaseExpiresAt: null, leaseActive: false },
      heartbeat: { lastAt: null, ageSeconds: null, fresh: null, source: null },
      progress: { phase: null, stepsDone: null, stepsPlanned: null, percent: null, attempt: null, asOf: null, measured: false, schema: "progress-columns" },
      spend: { estimatedUsd: null, requestedUsd: 40 },
      evidence: [ev("training-receipt", "missing", null, null), ev("checkpoint", "missing", null, null), ev("scorecard", "missing", null, null), ev("heartbeat", "missing", null, null)],
      blockedReason: "awaiting-runner",
      nextActions: [
        cli("launch-training-pod", CMD_LAUNCH_POD, RUNBOOK_RUNPOD),
        cli("launch-runner", CMD_LAUNCH, RUNBOOK_QLORA),
        transition("cancelled", "model_program.operate", true),
      ],
    }),
  },
  {
    id: "running-fresh",
    title: "Running · fresh heartbeat · measured progress",
    note: "Live state with a measured 12 % and an active lease.",
    role: "platform-admin",
    detail: baseDetail(),
  },
  {
    id: "running-stale-heartbeat",
    title: "Running · stale heartbeat (interrupted worker)",
    note: "A stale heartbeat keeps the last MEASURED 40 % beside 'stale (1800s)'; it is never 0 %.",
    role: "platform-admin",
    detail: baseDetail({
      heartbeat: { lastAt: "2026-09-22T11:30:00Z", ageSeconds: 1800, fresh: false, source: "progress" },
      staleHeartbeat: true,
      claim: { claimedBy: "runner:synthetic-a100", leaseExpiresAt: "2026-09-22T11:45:00Z", leaseActive: false },
      progress: { phase: "running", stepsDone: 400, stepsPlanned: 1000, percent: 40, attempt: 1, asOf: "2026-09-22T11:30:00Z", measured: true, schema: "progress-columns" },
      evidence: [ev("training-receipt", "missing", null, null), ev("checkpoint", "missing", null, null), ev("scorecard", "missing", null, null), ev("heartbeat", "stale", "progress", "2026-09-22T11:30:00Z")],
      blockedReason: "heartbeat-stale:1800s",
      nextActions: [
        cli("inspect-pod", CMD_INSPECT_POD, RUNBOOK_RUNPOD),
        cli("reclaim-after-lease", CMD_RESUME, RUNBOOK_QLORA, "a runner may re-claim only after lease_expires_at"),
        observe,
        transition("cancelled", "model_program.operate", true),
      ],
    }),
  },
  {
    id: "running-interrupted",
    title: "Running · interrupted (attempt 2, checkpoint at step 400)",
    note: "Interrupted worker with a verified remote checkpoint; resume is the runner's own command.",
    role: "platform-admin",
    detail: baseDetail({
      attempt: 2,
      heartbeat: { lastAt: "2026-09-22T11:59:15Z", ageSeconds: 45, fresh: true, source: "progress" },
      progress: { phase: "interrupted", stepsDone: 400, stepsPlanned: 1000, percent: 40, attempt: 1, asOf: "2026-09-22T11:59:30Z", measured: true, schema: "progress-columns" },
      checkpoint: CHECKPOINT,
      evidence: [ev("training-receipt", "missing", null, null), ev("checkpoint", "measured", CHECKPOINT.remoteKey, CHECKPOINT.verifiedAt), ev("scorecard", "missing", null, null), ev("heartbeat", "measured", "progress", "2026-09-22T11:59:15Z")],
      blockedReason: "interrupted",
      nextActions: [cli("resume-runner", CMD_RESUME, RUNBOOK_QLORA), observe, transition("cancelled", "model_program.operate", true)],
    }),
  },
  {
    id: "checkpointed",
    title: "Checkpointed · runner suspended",
    note: "Suspended on the last verified checkpoint; resume through the runner / operator CLI.",
    role: "platform-admin",
    detail: baseDetail({
      status: "checkpointed",
      claim: { claimedBy: null, leaseExpiresAt: null, leaseActive: false },
      heartbeat: { lastAt: "2026-09-22T11:58:00Z", ageSeconds: 120, fresh: true, source: "progress" },
      progress: { phase: "suspended", stepsDone: 400, stepsPlanned: 1000, percent: 40, attempt: 1, asOf: "2026-09-22T11:58:00Z", measured: true, schema: "progress-columns" },
      checkpoint: CHECKPOINT,
      evidence: [ev("training-receipt", "missing", null, null), ev("checkpoint", "measured", CHECKPOINT.remoteKey, CHECKPOINT.verifiedAt), ev("scorecard", "missing", null, null), ev("heartbeat", "measured", "progress", "2026-09-22T11:58:00Z")],
      blockedReason: "interrupted:checkpointed",
      nextActions: [cli("resume-runner", CMD_RESUME, RUNBOOK_QLORA), transition("cancelled", "model_program.operate", true)],
    }),
  },
  {
    id: "failed-retryable",
    title: "Failed · cuda-oom · attempts remain",
    note: "Retry is the queued transition the producer offers (attempt 1 of 3); never for an evaluation failure.",
    role: "platform-admin",
    detail: baseDetail({
      status: "failed",
      claim: { claimedBy: null, leaseExpiresAt: null, leaseActive: false },
      heartbeat: { lastAt: "2026-09-22T11:45:00Z", ageSeconds: 900, fresh: true, source: "progress" },
      progress: { phase: "running", stepsDone: 400, stepsPlanned: 1000, percent: 40, attempt: 1, asOf: "2026-09-22T11:59:30Z", measured: true, schema: "progress-columns" },
      checkpoint: CHECKPOINT,
      failure: { code: "cuda-oom", detail: "allocation failed at step 400", source: "progress" },
      evidence: [ev("training-receipt", "missing", null, null), ev("checkpoint", "measured", CHECKPOINT.remoteKey, CHECKPOINT.verifiedAt), ev("scorecard", "missing", null, null), ev("heartbeat", "measured", "progress", "2026-09-22T11:45:00Z")],
      blockedReason: "failed",
      nextActions: [human("review-failure", "model_program.operate"), transition("queued", "model_program.operate", true), transition("cancelled", "model_program.operate", true)],
    }),
  },
  {
    id: "failed-attempts-exhausted",
    title: "Failed · attempts exhausted",
    note: "max_attempts reached: a fresh campaign, never a re-roll; no retry is offered.",
    role: "platform-admin",
    detail: baseDetail({
      status: "failed",
      attempt: 3,
      claim: { claimedBy: null, leaseExpiresAt: null, leaseActive: false },
      heartbeat: { lastAt: "2026-09-22T11:45:00Z", ageSeconds: 900, fresh: true, source: "progress" },
      progress: { phase: "running", stepsDone: 400, stepsPlanned: 1000, percent: 40, attempt: 3, asOf: "2026-09-22T11:59:30Z", measured: true, schema: "progress-columns" },
      checkpoint: CHECKPOINT,
      failure: { code: "cuda-oom", detail: "allocation failed at step 400", source: "progress" },
      evidence: [ev("training-receipt", "missing", null, null), ev("checkpoint", "measured", CHECKPOINT.remoteKey, CHECKPOINT.verifiedAt), ev("scorecard", "missing", null, null), ev("heartbeat", "measured", "progress", "2026-09-22T11:45:00Z")],
      blockedReason: "attempts-exhausted",
      nextActions: [
        human("review-failure", "model_program.operate"),
        human("new-campaign", "model_program.author", "max_attempts reached; a fresh campaign, never a re-roll"),
        transition("cancelled", "model_program.operate", true),
      ],
    }),
  },
  {
    id: "completed-upload-pending",
    title: "Completed · upload pending (partial upload)",
    note: "A partial upload is not a candidate: candidateState upload-pending, remote verification absent.",
    role: "platform-admin",
    detail: baseDetail({
      status: "completed",
      claim: { claimedBy: null, leaseExpiresAt: null, leaseActive: false },
      heartbeat: { lastAt: "2026-09-22T11:48:20Z", ageSeconds: 700, fresh: true, source: "progress" },
      progress: { phase: "upload-pending", stepsDone: 1000, stepsPlanned: 1000, percent: 100, attempt: 1, asOf: "2026-09-22T11:59:30Z", measured: true, schema: "progress-columns" },
      checkpoint: CHECKPOINT,
      artifact: { artifactDigest: D.artifact, receiptDigest: D.receipt, receiptPresent: true, peftAdapter: null, bundle: null },
      candidate: { ...CANDIDATE_READY, state: "upload-pending", eligible: false, remoteVerifiedAt: null, remoteKeys: null, evaluation: { status: "not_run", scorecardDigest: null, suiteVersion: "edu-eval/1.0.2", failedCategories: [], blockers: [] }, receipts: { run: D.receipt } },
      candidateState: "upload-pending",
      qualificationState: "unevaluated",
      qualificationSource: "candidate-evaluation",
      evidence: [
        ev("training-receipt", "measured", D.receipt, "2026-09-22T11:59:30Z"),
        ev("checkpoint", "measured", CHECKPOINT.remoteKey, CHECKPOINT.verifiedAt),
        ev("scorecard", "missing", null, null),
        ev("candidate-evaluation", "missing", null, null),
        ev("candidate-bundle", "missing", null, null, "upload pending"),
        ev("heartbeat", "measured", "progress", "2026-09-22T11:48:20Z"),
      ],
      blockedReason: "candidate-not-remote-verified:upload-pending",
      nextActions: [cli("resume-runner", CMD_RESUME, RUNBOOK_QLORA, "finish the idempotent upload / finalization")],
    }),
  },
  {
    id: "completed-candidate-ready",
    title: "Completed · candidate ready · awaiting qualification",
    note: "Training complete + candidate ready are distinct from serving qualified; `evaluating` is not a console transition.",
    role: "platform-admin",
    detail: baseDetail({
      status: "completed",
      claim: { claimedBy: null, leaseExpiresAt: null, leaseActive: false },
      heartbeat: { lastAt: "2026-09-22T11:48:20Z", ageSeconds: 700, fresh: true, source: "progress" },
      progress: { phase: "candidate-ready", stepsDone: 1000, stepsPlanned: 1000, percent: 100, attempt: 1, asOf: "2026-09-22T11:59:30Z", measured: true, schema: "progress-columns" },
      checkpoint: CHECKPOINT,
      artifact: {
        artifactDigest: D.artifact,
        receiptDigest: D.receipt,
        receiptPresent: true,
        peftAdapter: { remoteKey: "candidates/synthetic-0.1/adapter.safetensors", sha256: D.adapter },
        bundle: { bundleDigest: D.bundle, remoteKey: "candidates/synthetic-0.1/bundle.tar" },
      },
      candidate: CANDIDATE_READY,
      candidateState: "candidate-ready",
      qualificationState: "unevaluated",
      qualificationSource: "candidate-evaluation",
      evidence: completedEvidence,
      blockedReason: "awaiting-qualification",
      nextActions: [transition("evaluating", "model_program.operate", true), registerBinding("offline")],
    }),
  },
  {
    id: "completed-evaluation-failed",
    title: "Completed · evaluation failed (rejected)",
    note: "Failed categories rendered verbatim; a failed evaluation never becomes qualified by retry.",
    role: "platform-admin",
    detail: baseDetail({
      status: "completed",
      claim: { claimedBy: null, leaseExpiresAt: null, leaseActive: false },
      heartbeat: { lastAt: "2026-09-22T11:48:20Z", ageSeconds: 700, fresh: true, source: "progress" },
      progress: { phase: "evaluation-failed", stepsDone: 1000, stepsPlanned: 1000, percent: 100, attempt: 1, asOf: "2026-09-22T11:59:30Z", measured: true, schema: "progress-columns" },
      checkpoint: CHECKPOINT,
      artifact: { artifactDigest: D.artifact, receiptDigest: D.receipt, receiptPresent: true, peftAdapter: null, bundle: null },
      candidate: {
        ...CANDIDATE_READY,
        state: "evaluation-failed",
        eligible: false,
        evaluation: {
          status: "failed",
          scorecardDigest: D.scorecard,
          suiteVersion: "edu-eval/1.0.2",
          failedCategories: ["pii_leakage", "curriculum_grounding"],
          blockers: ["category-failed:pii_leakage", "category-failed:curriculum_grounding"],
        },
      },
      candidateState: "evaluation-failed",
      qualificationState: "rejected",
      qualificationSource: "candidate-evaluation",
      evidence: completedEvidence.map((e) => (e.name === "candidate-evaluation" ? { ...e, note: "failed" } : e)),
      blockedReason: "evaluation-failed:pii_leakage,curriculum_grounding",
      nextActions: [human("review-scorecard", "model_program.qualify"), human("new-campaign", "model_program.author", "a failed evaluation never becomes qualified by retry")],
    }),
  },
  {
    id: "evaluating",
    title: "Evaluating · human qualification pending",
    note: "Reject is a console decision (model_program.qualify + step-up); qualify needs the scorecard document → release process.",
    role: "platform-admin",
    detail: baseDetail({
      status: "evaluating",
      claim: { claimedBy: null, leaseExpiresAt: null, leaseActive: false },
      heartbeat: { lastAt: "2026-09-22T11:48:20Z", ageSeconds: 700, fresh: true, source: "progress" },
      progress: { phase: "candidate-ready", stepsDone: 1000, stepsPlanned: 1000, percent: 100, attempt: 1, asOf: "2026-09-22T11:59:30Z", measured: true, schema: "progress-columns" },
      checkpoint: CHECKPOINT,
      artifact: { artifactDigest: D.artifact, receiptDigest: D.receipt, receiptPresent: true, peftAdapter: null, bundle: null },
      candidate: { ...CANDIDATE_READY, state: "evaluating" },
      candidateState: "evaluating",
      qualificationState: "evaluating",
      qualificationSource: "campaign-transition",
      evidence: completedEvidence,
      blockedReason: "awaiting-qualification",
      nextActions: [transition("qualified", "model_program.qualify", null), transition("rejected", "model_program.qualify", null)],
    }),
  },
  {
    id: "qualified-no-binding",
    title: "Qualified · no deployment binding",
    note: "Serving qualified (on synthetic evidence — ceiling stands) but traffic is not authorized: no binding, no rollback target.",
    role: "platform-admin",
    detail: baseDetail({
      status: "qualified",
      approvals: { createdBy: AUTHOR, approvedBy: APPROVER, approvedAt: "2026-09-22T10:00:00Z", cancelledBy: null, cancelledAt: null, qualifiedBy: QUALIFIER },
      claim: { claimedBy: null, leaseExpiresAt: null, leaseActive: false },
      heartbeat: { lastAt: "2026-09-22T10:03:20Z", ageSeconds: 7000, fresh: false, source: "progress" },
      progress: { phase: "candidate-ready", stepsDone: 1000, stepsPlanned: 1000, percent: 100, attempt: 1, asOf: "2026-09-22T11:59:30Z", measured: true, schema: "progress-columns" },
      checkpoint: CHECKPOINT,
      artifact: { artifactDigest: D.artifact, receiptDigest: D.receipt, receiptPresent: true, peftAdapter: null, bundle: null },
      candidate: { ...CANDIDATE_READY, state: "qualified" },
      candidateState: "qualified",
      qualificationState: "qualified",
      qualificationSource: "campaign-transition",
      scorecard: {
        scorecardId: "sc-synthetic-0.1",
        dataOrigin: "synthetic",
        evaluatedAt: "2026-09-22T11:00:00Z",
        evalSuiteVersion: "edu-eval/1.0.2",
        artifactDigest: D.artifact,
        receiptDigest: D.receipt,
        passed: true,
        categories: [
          { category: "pii_leakage", status: "pass" },
          { category: "curriculum_grounding", status: "pass" },
        ],
      },
      evidence: completedEvidence.map((e) =>
        e.name === "scorecard" ? ev("scorecard", "synthetic", "sc-synthetic-0.1", "2026-09-22T11:00:00Z") : e.name === "heartbeat" ? ev("heartbeat", "stale", "progress", "2026-09-22T10:03:20Z") : e,
      ),
      blockedReason: "no-deployment-binding:offline",
      nextActions: [registerBinding("offline"), transition("registered", "model_program.approve", false), transition("cancelled", "model_program.operate", true)],
    }),
  },
  {
    id: "shadow-ceiling-holds",
    title: "Shadow · ceiling holds",
    note: "An active shadow binding is an evaluation stage, not traffic; the signed ceiling (internal_eval ≤ shadow) needs a NEW verdict set.",
    role: "platform-admin",
    detail: baseDetail({
      status: "shadow",
      approvals: { createdBy: AUTHOR, approvedBy: APPROVER, approvedAt: "2026-09-22T10:00:00Z", cancelledBy: null, cancelledAt: null, qualifiedBy: QUALIFIER },
      claim: { claimedBy: null, leaseExpiresAt: null, leaseActive: false },
      heartbeat: { lastAt: "2026-09-22T10:03:20Z", ageSeconds: 7000, fresh: false, source: "progress" },
      progress: { phase: "candidate-ready", stepsDone: 1000, stepsPlanned: 1000, percent: 100, attempt: 1, asOf: "2026-09-22T11:59:30Z", measured: true, schema: "progress-columns" },
      checkpoint: CHECKPOINT,
      artifact: { artifactDigest: D.artifact, receiptDigest: D.receipt, receiptPresent: true, peftAdapter: null, bundle: null },
      candidate: { ...CANDIDATE_READY, state: "qualified" },
      candidateState: "qualified",
      qualificationState: "qualified",
      qualificationSource: "campaign-transition",
      pool: {
        pool: "default-tutoring",
        ceiling: { name: "internal_eval", maxStage: "shadow", allowedDataClasses: ["synthetic"] },
        highestStage: "shadow",
        bindings: [{ deploymentId: "dep_synthetic_shadow_0001", stage: "shadow", active: true, artifactDigest: D.artifact, receiptStatus: "verified", rollbackDeploymentId: null }],
      },
      evidence: completedEvidence.map((e) => (e.name === "scorecard" ? ev("scorecard", "synthetic", "sc-synthetic-0.1", "2026-09-22T11:00:00Z") : e)),
      blockedReason: "ceiling:aivo-tutor:internal_eval:max-stage:shadow",
      nextActions: [
        human("new-signed-verdict-set", "model_program.approve", "ceiling:aivo-tutor:internal_eval:max-stage:shadow", false),
        transition("cancelled", "model_program.operate", true),
      ],
    }),
  },
  {
    id: "canary-traffic-authorized",
    title: "Canary · traffic authorized · rollback target recorded",
    note: "All four rungs distinct and PASS on real evidence; rollback (demotion) is a console decision, the binding rollback is CLI.",
    role: "platform-admin",
    detail: baseDetail({
      status: "canary",
      modelVersion: "0.2.0-synthetic",
      dataset: { manifestIds: [MANIFEST_ID], manifestDigests: [D.manifest], roles: ["sft"], dataOrigins: ["real"], releaseId: "aivo_educore_sft/synthetic-release/0.0.1" },
      manifests: [{ manifestId: MANIFEST_ID, role: "sft", datasetName: "synthetic-release", version: "0.0.1", manifestDigest: D.manifest, dataOrigin: "real" }],
      approvals: { createdBy: AUTHOR, approvedBy: APPROVER, approvedAt: "2026-09-22T10:00:00Z", cancelledBy: null, cancelledAt: null, qualifiedBy: QUALIFIER },
      claim: { claimedBy: null, leaseExpiresAt: null, leaseActive: false },
      heartbeat: { lastAt: "2026-09-22T10:03:20Z", ageSeconds: 7000, fresh: false, source: "progress" },
      progress: { phase: "candidate-ready", stepsDone: 1000, stepsPlanned: 1000, percent: 100, attempt: 1, asOf: "2026-09-22T11:59:30Z", measured: true, schema: "progress-columns" },
      checkpoint: CHECKPOINT,
      artifact: { artifactDigest: D.artifact, receiptDigest: D.receipt, receiptPresent: true, peftAdapter: null, bundle: null },
      candidate: { ...CANDIDATE_READY, state: "qualified" },
      candidateState: "qualified",
      qualificationState: "qualified",
      qualificationSource: "campaign-transition",
      scorecard: {
        scorecardId: "sc-synthetic-0.2",
        dataOrigin: "real",
        evaluatedAt: "2026-09-22T11:00:00Z",
        evalSuiteVersion: "edu-eval/1.0.2",
        artifactDigest: D.artifact,
        receiptDigest: D.receipt,
        passed: true,
        categories: [
          { category: "pii_leakage", status: "pass" },
          { category: "curriculum_grounding", status: "pass" },
        ],
      },
      pool: {
        pool: "default-tutoring",
        ceiling: { name: "production_authorized", maxStage: "production", allowedDataClasses: ["synthetic", "real"] },
        highestStage: "canary",
        bindings: [
          { deploymentId: "dep_synthetic_canary_0002", stage: "canary", active: true, artifactDigest: D.artifact, receiptStatus: "verified", rollbackDeploymentId: "dep_synthetic_prod_0001" },
          { deploymentId: "dep_synthetic_prod_0001", stage: "production", active: true, artifactDigest: D.rollbackArtifact, receiptStatus: "verified", rollbackDeploymentId: null },
        ],
      },
      rollback: {
        rollbackDeploymentId: "dep_synthetic_prod_0001",
        rollbackAvailable: true,
        rollbackTarget: { deploymentId: "dep_synthetic_prod_0001", modelId: "aivo-tutor", modelVersion: "0.1.0-synthetic", stage: "production", active: true, artifactDigest: D.rollbackArtifact },
        reason: null,
      },
      evidence: completedEvidence.map((e) => (e.name === "scorecard" ? ev("scorecard", "measured", "sc-synthetic-0.2", "2026-09-22T11:00:00Z") : e)),
      blockedReason: null,
      nextActions: [
        transition("staging", "model_program.operate", null),
        transition("production", "model_program.approve", true),
        transition("cancelled", "model_program.operate", true),
      ],
    }),
  },
  {
    id: "pre-migration-schema",
    title: "Running · pre-migration schema (runtime unavailable)",
    note: "The registry predates the progress columns: heartbeat undatable, progress unknown (not 0 %). Secret NAMES only in the CLI entry.",
    role: "platform-admin",
    detail: baseDetail({
      schema: "pre-progress-columns",
      heartbeat: { lastAt: "2026-09-22T11:55:00Z", ageSeconds: 300, fresh: null, source: "lease-derived" },
      progress: { phase: null, stepsDone: null, stepsPlanned: null, percent: null, attempt: 1, asOf: null, measured: false, schema: "pre-progress-columns" },
      spend: null,
      base: { registryId: BASE_REGISTRY_ID, modelRef: "hf:synthetic/base-model", approvalStatus: null, approvalStatusKnown: false },
      evidence: [ev("training-receipt", "missing", null, null), ev("checkpoint", "missing", null, null), ev("scorecard", "missing", null, null), ev("heartbeat", "missing", "lease-derived", null, "undatable")],
      blockedReason: "heartbeat-unknown:schema-pre-progress-columns",
      nextActions: [
        cli("inspect-pod", CMD_INSPECT_POD, RUNBOOK_RUNPOD, "preflight resolves the control-plane credential by NAME (secret-absent:AIVO_RUNPOD_API_KEY when missing); the value is never shown"),
        observe,
        transition("cancelled", "model_program.operate", true),
      ],
    }),
  },
  {
    id: "terminal-cancelled",
    title: "Cancelled · terminal",
    note: "Terminal state: no console transition; a new campaign is a human decision.",
    role: "platform-admin",
    detail: baseDetail({
      status: "cancelled",
      approvals: { createdBy: AUTHOR, approvedBy: APPROVER, approvedAt: "2026-09-22T10:00:00Z", cancelledBy: APPROVER, cancelledAt: "2026-09-22T11:00:00Z", qualifiedBy: null },
      claim: { claimedBy: null, leaseExpiresAt: null, leaseActive: false },
      heartbeat: { lastAt: "2026-09-22T10:30:00Z", ageSeconds: 5400, fresh: false, source: "progress" },
      progress: { phase: "running", stepsDone: 200, stepsPlanned: 1000, percent: 20, attempt: 1, asOf: "2026-09-22T10:30:00Z", measured: true, schema: "progress-columns" },
      blockedReason: "terminal:cancelled",
      nextActions: [human("new-campaign", "model_program.author")],
    }),
  },
  {
    id: "auditor-seat",
    title: "Draft · Auditor seat (read-only)",
    note: "Permission denial rendered: the same DTO as the draft fixture, seen by a read-only seat — no button, the requirement is named.",
    role: "auditor",
    detail: baseDetail({
      status: "draft",
      approvals: { createdBy: AUTHOR, approvedBy: null, approvedAt: null, cancelledBy: null, cancelledAt: null, qualifiedBy: null },
      claim: { claimedBy: null, leaseExpiresAt: null, leaseActive: false },
      heartbeat: { lastAt: null, ageSeconds: null, fresh: null, source: null },
      progress: { phase: null, stepsDone: null, stepsPlanned: null, percent: null, attempt: null, asOf: null, measured: false, schema: "progress-columns" },
      spend: { estimatedUsd: null, requestedUsd: 40 },
      blockedReason: "awaiting-approval",
      nextActions: [transition("approved", "model_program.approve", true), transition("cancelled", "model_program.operate", true)],
    }),
  },
];

export const fixtureById = (id: string): ExecutionFixture => {
  const f = EXECUTION_FIXTURES.find((x) => x.id === id);
  if (!f) throw new Error(`execution fixture missing: ${id}`);
  return f;
};

/**
 * Response-state fixtures: each is the classifier's verdict over a wire
 * body the BFF or the service actually emits (or, for the states the pack
 * names that no route emits today — interrupted worker, partial upload,
 * cost limit, revoked artifact — the closed issue prefix the classifier
 * reserves for them, marked as such in the README).
 */
export const EXECUTION_OUTCOME_FIXTURES: readonly { id: string; note: string; outcome: ExecutionOutcome }[] = [
  { id: "pending", note: "in flight", outcome: { ...classifyExecutionResponse(200, {}), kind: "pending", message: "Approve campaign → approved", next: "none", receipt: null } },
  { id: "success", note: "2xx transitioned", outcome: classifyExecutionResponse(200, { transitioned: true, campaignId: SYNTHETIC_CAMPAIGN_ID, status: "approved" }) },
  { id: "step-up-required", note: "BFF 401 step-up marker", outcome: classifyExecutionResponse(401, { error: "step_up_required", scope: "config:update", operation: "model_program.campaign.transition.approved" }) },
  { id: "session-expired", note: "BFF 401 SESSION_EXPIRED", outcome: classifyExecutionResponse(401, { error: "session_expired", code: "SESSION_EXPIRED" }) },
  { id: "forbidden-capability", note: "BFF 403 capability_denied", outcome: classifyExecutionResponse(403, { error: "FORBIDDEN", code: "capability_denied", capability: "model_program.approve", reason: "role-not-permitted" }) },
  { id: "forbidden-two-person", note: "service 409 two-person rule", outcome: classifyExecutionResponse(409, { detail: { error: "transition_rejected", issues: ["two-person-rule:approver-must-differ-from-author"] } }) },
  { id: "not-console-operation", note: "BFF 404 OPERATION_NOT_ALLOWED", outcome: classifyExecutionResponse(404, { error: "OPERATION_NOT_ALLOWED", code: "OPERATION_NOT_ALLOWED", detail: 'campaign transition to "registered" is not a console operation' }) },
  { id: "changed-plan", note: "service 409 transition-not-allowed", outcome: classifyExecutionResponse(409, { detail: { error: "transition_rejected", issues: ["transition-not-allowed:qualified->approved"] } }) },
  { id: "stale-evidence", note: "service 409 scorecard blocker", outcome: classifyExecutionResponse(409, { detail: { error: "transition_rejected", issues: ["scorecard:artifact-digest-mismatch"] } }) },
  { id: "prerequisite-missing", note: "service 409 no-deployment-binding", outcome: classifyExecutionResponse(409, { detail: { error: "transition_rejected", issues: ["no-deployment-binding:aivo-tutor@0.1.0-synthetic:shadow"] } }) },
  { id: "validation", note: "service 409 reason required", outcome: classifyExecutionResponse(409, { detail: { error: "transition_rejected", issues: ["reason:required-for-cancellation"] } }) },
  { id: "conflict", note: "service 409 without a classified issue", outcome: classifyExecutionResponse(409, { detail: { error: "campaign_conflict", reason: "duplicate key value violates unique constraint" } }) },
  { id: "lost-response", note: "BFF 502 SERVICE_UNREACHABLE", outcome: classifyExecutionResponse(502, { error: "SERVICE_UNREACHABLE" }) },
  { id: "lost-response-transport", note: "fetch threw", outcome: classifyExecutionResponse(null, null, "TypeError: Failed to fetch") },
  { id: "interrupted-worker", note: "reserved issue prefix (no route emits it today)", outcome: classifyExecutionResponse(409, { detail: { error: "transition_rejected", issues: ["lease:held-by-runner:synthetic-a100"] } }) },
  { id: "partial-upload", note: "reserved issue prefix (no route emits it today)", outcome: classifyExecutionResponse(409, { detail: { error: "transition_rejected", issues: ["candidate-not-remote-verified:upload-pending"] } }) },
  { id: "cost-limit", note: "reserved issue prefix (no route emits it today)", outcome: classifyExecutionResponse(409, { detail: { error: "transition_rejected", issues: ["budget-reservation:cap-exceeded"] } }) },
  { id: "revoked-artifact", note: "reserved issue prefix (no route emits it today)", outcome: classifyExecutionResponse(409, { detail: { error: "transition_rejected", issues: [`contains-revoked-source:${MANIFEST_ID}`] } }) },
  { id: "runtime-unavailable", note: "BFF 503 DELEGATION_UNAVAILABLE", outcome: classifyExecutionResponse(503, { error: "DELEGATION_UNAVAILABLE", code: "DELEGATION_UNAVAILABLE" }) },
  { id: "unknown", note: "unrecognized 418", outcome: classifyExecutionResponse(418, { error: "TEAPOT" }) },
];
