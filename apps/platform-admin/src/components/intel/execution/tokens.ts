/**
 * Execution detail (D01) — reusable tone / state tokens for the RunPod
 * operations view, mapped onto the EXISTING Intelligence Operations tone
 * vocabulary (`IntelTone` in IntelChrome.tsx). There is no new colour
 * system here: every token resolves to one of ok / warn / danger / neutral /
 * info / violet, and the panels render them through IntelBadge / PostureTile.
 *
 * The two closed vocabularies this module mirrors are producer-owned:
 *   - the C13 campaign blocked reasons (services/model-serving-svc/
 *     src/model_serving_svc/operator_status.py `BLOCKED_REASONS`), and
 *   - the C12 orchestration vocabulary (ml/src/aivo_ml/orchestration/
 *     readiness.py `C13_BLOCKED_REASON_MAP`, `NEXT_ACTIONS`), which the
 *     operator CLI prints. `cliVocabularyFor` is the TS twin of
 *     `readiness.from_c13` so the console and the terminal say the same
 *     thing about the same campaign.
 *
 * Nothing here derives a state from a label substring: the maps below are
 * keyed by the producer's typed codes (`prefix` or `prefix:detail`).
 */
import type { IntelTone } from "@/components/intel/IntelChrome";
import type {
  CandidateState,
  EvidenceState,
  QualificationState,
} from "@/lib/platform-api/operator-status";

// ---------------------------------------------------------------------------
// Tone tokens
// ---------------------------------------------------------------------------

/** Campaign state-machine status → tone (the same mapping the campaigns list uses). */
export function campaignStatusTone(status: string): IntelTone {
  if (status === "running") return "info";
  if (status === "completed" || status === "qualified") return "ok";
  if (status === "failed" || status === "rejected") return "danger";
  if (status === "checkpointed" || status === "queued" || status === "evaluating") return "warn";
  if (["registered", "shadow", "staging", "canary", "production"].includes(status)) return "violet";
  return "neutral";
}

export const CANDIDATE_STATE_TONE: Record<CandidateState, IntelTone> = {
  none: "neutral",
  "training-completed": "info",
  "upload-pending": "warn",
  evaluating: "warn",
  "evaluation-failed": "danger",
  "candidate-ready": "ok",
  qualified: "ok",
  rejected: "danger",
};

export const QUALIFICATION_TONE: Record<QualificationState, IntelTone> = {
  qualified: "ok",
  rejected: "danger",
  evaluating: "warn",
  unevaluated: "neutral",
  not_applicable: "neutral",
};

/** Evidence provenance state → tone. `synthetic` is never green: it is
 *  admissible under the internal_eval ceiling only, and the ceiling stands. */
export const EVIDENCE_TONE: Record<EvidenceState, IntelTone> = {
  measured: "ok",
  synthetic: "warn",
  stale: "warn",
  missing: "neutral",
};

/** Heartbeat freshness is tri-state: unknown is neither fresh nor dead. */
export type HeartbeatFreshness = "fresh" | "stale" | "unknown";
export const HEARTBEAT_TONE: Record<HeartbeatFreshness, IntelTone> = {
  fresh: "ok",
  stale: "warn",
  unknown: "neutral",
};

/** The four readiness rungs share the CLI outcome vocabulary (PASS / HOLD /
 *  FAIL / BLOCKED_REAL_ENV / NOT_APPLICABLE); UNKNOWN is the console's own
 *  word for "the DTO carries no evidence either way". */
export type LadderStatus = "PASS" | "HOLD" | "FAIL" | "BLOCKED_REAL_ENV" | "NOT_APPLICABLE" | "UNKNOWN";
export const LADDER_TONE: Record<LadderStatus, IntelTone> = {
  PASS: "ok",
  HOLD: "warn",
  FAIL: "danger",
  BLOCKED_REAL_ENV: "danger",
  NOT_APPLICABLE: "neutral",
  UNKNOWN: "neutral",
};

export type PrerequisiteStatus = "ok" | "blocked" | "pending" | "unknown" | "not_applicable";
export const PREREQ_TONE: Record<PrerequisiteStatus, IntelTone> = {
  ok: "ok",
  blocked: "danger",
  pending: "warn",
  unknown: "neutral",
  not_applicable: "neutral",
};

/** Deployment stage → tone; only ACTIVE traffic stages read as traffic. */
export function stageTone(stage: string | null, active: boolean): IntelTone {
  if (!stage || !active) return "neutral";
  if (stage === "production") return "ok";
  if (stage === "canary") return "warn";
  return "info";
}

// ---------------------------------------------------------------------------
// Stage ladder facts (twin of operator_status.LADDER_BINDING_STAGE ranks)
// ---------------------------------------------------------------------------

export const STAGE_RANK: Readonly<Record<string, number>> = {
  offline: 0,
  shadow: 1,
  staging: 2,
  canary: 3,
  production: 4,
};
export const TRAFFIC_STAGES: readonly string[] = ["canary", "production"];
export const isTrafficStage = (stage: string | null): boolean => stage != null && TRAFFIC_STAGES.includes(stage);
export const stageRank = (stage: string | null): number | null =>
  stage != null && stage in STAGE_RANK ? STAGE_RANK[stage] : null;

// ---------------------------------------------------------------------------
// Vocabulary: C13 blocked reason → C12 orchestration code (readiness.py twin)
// ---------------------------------------------------------------------------

/** Verbatim twin of `readiness.C13_BLOCKED_REASON_MAP`. */
export const C13_BLOCKED_REASON_TO_CLI: Readonly<Record<string, string>> = {
  "awaiting-approval": "human-decision-required:campaign-approval",
  "awaiting-queue": "human-decision-required:campaign-queue",
  "awaiting-runner": "step-not-run:runner",
  "heartbeat-stale": "training-interrupted:heartbeat-stale",
  "heartbeat-unknown": "training-interrupted:heartbeat-unknown",
  interrupted: "training-interrupted",
  failed: "step-failed:train",
  "attempts-exhausted": "step-failed:attempts-exhausted",
  "evaluation-pending": "human-decision-required:evaluation",
  "evaluation-failed": "candidate-not-exported:evaluation-failed",
  "candidate-not-remote-verified": "candidate-not-exported:not-remote-verified",
  "awaiting-qualification": "serving-not-qualified",
  "no-deployment-binding": "registry-identity-missing",
  ceiling: "ceiling-holds",
  "base-model-not-approved": "human-decision-required:base-model-approval",
  "manifest-digest-missing": "evidence-missing:manifest-digest",
  terminal: "step-failed:terminal",
  "not-a-traffic-stage": "registry-identity-drift:not-a-traffic-stage",
  "binding-inactive": "registry-identity-drift:binding-inactive",
  "scorecard-authority-refused": "authority-missing:scorecard",
  "scorecard-ledger-unavailable": "real-environment-unavailable:scorecard-ledger",
  "rollback-target-missing": "rollback-target-missing",
  "registry-database-unconfigured": "real-environment-unavailable:registry-database",
  "schema-pre-progress-columns": "real-environment-unavailable:schema-pre-progress-columns",
};

/** `prefix:detail` → [prefix, detail | null] (readiness.split_code twin). */
export function splitCode(value: string | null | undefined): [string | null, string | null] {
  if (!value) return [null, null];
  const i = value.indexOf(":");
  if (i < 0) return [value, null];
  return [value.slice(0, i), value.slice(i + 1) || null];
}

/**
 * The orchestration code for a C13 blocked reason (readiness.from_c13 twin):
 * an unknown prefix is kept verbatim under `step-failed`, never dropped.
 */
export function cliVocabularyFor(blockedReason: string | null): string | null {
  if (!blockedReason) return null;
  const [prefix, detail] = splitCode(blockedReason);
  const mapped = prefix ? C13_BLOCKED_REASON_TO_CLI[prefix] : undefined;
  if (!mapped) return `step-failed:${blockedReason}`;
  if (detail && !mapped.includes(":")) return `${mapped}:${detail}`;
  return mapped;
}

/** Which C13 blocked-reason prefixes mean the REAL environment is missing
 *  (BLOCKED_REAL_ENV in the CLI vocabulary), as opposed to a human decision
 *  or a runner step. */
export const REAL_ENV_BLOCKED_PREFIXES: readonly string[] = [
  "registry-database-unconfigured",
  "schema-pre-progress-columns",
  "scorecard-ledger-unavailable",
];

// ---------------------------------------------------------------------------
// Console operations: the BFF allowlist twin (model-program-operations.ts)
// ---------------------------------------------------------------------------

/**
 * Campaign transitions the CONSOLE may request, by `toStatus` — a verbatim
 * twin of `TRANSITION_OPERATIONS` in lib/platform-api/model-program-
 * operations.ts (that module imports node:crypto, so a client island cannot
 * import it; __tests__/execution-detail.test.tsx pins the two tables equal).
 * Every other target — the runner edges and the ladder promotions
 * registered / shadow / production — is refused by the BFF (404
 * OPERATION_NOT_ALLOWED) and stays with the release process.
 */
export const CONSOLE_TRANSITIONS: Readonly<Record<string, { capability: ModelProgramCapabilityName; stepUp: boolean }>> = {
  approved: { capability: "model_program.approve", stepUp: true },
  qualified: { capability: "model_program.qualify", stepUp: true },
  rejected: { capability: "model_program.qualify", stepUp: true },
  queued: { capability: "model_program.operate", stepUp: false },
  cancelled: { capability: "model_program.operate", stepUp: false },
  staging: { capability: "model_program.operate", stepUp: false },
  canary: { capability: "model_program.operate", stepUp: false },
};

export type ModelProgramCapabilityName =
  | "model_program.read"
  | "model_program.author"
  | "model_program.approve"
  | "model_program.qualify"
  | "model_program.operate"
  | "model_program.revoke";

/** Service capability → the intel console capability that gates the UX
 *  (lib/rbac/intel.ts). `read` gates nothing: whoever sees the console reads. */
export const MODEL_PROGRAM_TO_INTEL_CAPABILITY: Readonly<Record<ModelProgramCapabilityName, IntelCapabilityName | null>> = {
  "model_program.read": null,
  "model_program.author": "mlops.operate",
  "model_program.approve": "governance.approve",
  "model_program.qualify": "governance.approve",
  "model_program.operate": "mlops.operate",
  "model_program.revoke": "license.decide",
};
export type IntelCapabilityName = "mlops.operate" | "governance.approve" | "license.decide";

/** Registered step-up operation keys (HIGH_RISK_OPERATIONS) per capability;
 *  operate / author / read have no registered key — the BFF does not gate them. */
export const STEP_UP_OPERATION_FOR: Readonly<Record<ModelProgramCapabilityName, "model_program.approve" | "model_program.qualify" | "model_program.revoke" | null>> = {
  "model_program.read": null,
  "model_program.author": null,
  "model_program.approve": "model_program.approve",
  "model_program.qualify": "model_program.qualify",
  "model_program.operate": null,
  "model_program.revoke": "model_program.revoke",
};

// ---------------------------------------------------------------------------
// Operator CLI catalogue (docs/aivo-model-program/OPERATOR_WORKFLOW_RUNBOOK.md)
// ---------------------------------------------------------------------------

export const OPERATOR_CLI_STEPS = [
  "plan",
  "preflight",
  "materialize",
  "qualify",
  "train",
  "resume",
  "cancel",
  "evaluate",
  "export",
  "register",
  "deploy-evaluation",
  "promote",
  "rollback",
  "drain",
  "cleanup",
  "status",
  "readiness",
] as const;
export type OperatorCliStep = (typeof OPERATOR_CLI_STEPS)[number];

export const OPERATOR_RUNBOOK = "docs/aivo-model-program/OPERATOR_WORKFLOW_RUNBOOK.md";

/** The exact command form the runbook prints. `<plan.json>` / `<dir>` are the
 *  operator's own paths (the state dir is refused inside the repository). */
export function operatorCliCommand(step: OperatorCliStep, extra = ""): string {
  return `python ml/scripts/model_program_ops.py ${step} --plan <plan.json> --state-dir <dir OUTSIDE the repo>${extra ? ` ${extra}` : ""}`;
}

/** What each CLI-only step does, in the runbook's words — shown next to the
 *  command so a CLI entry is never an unexplained lever. */
export const OPERATOR_CLI_NOTES: Readonly<Record<OperatorCliStep, string>> = {
  plan: "Validate + cross-check the plan document; compile the release target (C01). FAIL with the disagreement codes.",
  preflight: "Resolve every prerequisite of every step by NAME; run the C01/C10 gates. BLOCKED_REAL_ENV names the missing secret / evidence and its producer.",
  materialize: "Sealed materialization of the signed release into the private evidence dir (idempotent, never partial).",
  qualify: "The CC-02 Pod qualification — ON the Pod only (host-role:pod).",
  train: "Read the campaign back (must be approved/queued), reserve budget, provision the training Pod under the watchdog lease, then OBSERVE the runner. A lost response is adopted by readback, never re-created.",
  resume: "After a preemption or a lost response: recreate the Pod by the SAME idempotency key and re-claim; the runner resumes from the recorded remote checkpoint.",
  cancel: "Stop the training Pod (SIGTERM → the runner suspends on its last verified checkpoint).",
  evaluate: "qualify_serving_candidate.py through the real gateway route (internal-eval lane, synthetic prompts). The ceiling stands.",
  export: "Read the exported candidate back (aivo.candidate-bundle/1). A failed evaluation never becomes ready by retrying.",
  register: "Register the qualified candidate at the evaluation stage, read back the stage-qualified id, then render/validate/diff the executable manifests against the readback.",
  "deploy-evaluation": "Register the EVALUATION binding (offline/shadow) through binding.register — idempotent, read back before it counts; learner prompts stay refused.",
  promote: "Refused unless sourceComplete and servingQualified are PASS on FRESH evidence and a recovery path is recorded; then the traffic binding with its rollback pointer, a bounded canary, capacity + two-replica failover.",
  rollback: "The recorded target if it is a QUALIFIED traffic deployment, else the recorded fail-closed path (kill switch engaged for the model) — never an unqualified old model, never a hosted provider.",
  drain: "One replica through the application drain on EVERY balancer replica while the other serves.",
  cleanup: "Release outstanding budget reservations, terminate the training Pod, keep every piece of evidence.",
  status: "The four readiness results and the campaign's blocked reason in the CLI vocabulary — the same document this console renders.",
  readiness: "sourceComplete / realTrainingProven / servingQualified / productionAuthorized with evidence refs, ages and the ONE next action.",
};

/** Named external inputs the CLI preflight resolves — NAMES only, by design.
 *  This console cannot see their presence; `preflight` reports it. */
export const PREFLIGHT_INPUT_NAMES: readonly { name: string; producer: string }[] = [
  { name: "AIVO_RUNPOD_API_KEY", producer: "account owner (restricted control-plane credential)" },
  { name: "AIVO_PRIVATE_EVIDENCE_DIR", producer: "operator host" },
  { name: "AIVO_TRAINING_RECEIPT_KEY_V<active>", producer: "release CLI custodian (ml/approvals/signing-policy.json)" },
  { name: "AIVO_EVAL_GATEWAY_URL", producer: "platform ops" },
  { name: "AIVO_EVAL_GATEWAY_TOKEN", producer: "platform ops (token FILE env name)" },
  { name: "AIVO_BALANCER_ADMIN_TOKEN", producer: "platform ops" },
];

// ---------------------------------------------------------------------------
// Formatting helpers (deterministic, UTC, en-US)
// ---------------------------------------------------------------------------

/** "2026-09-22 11:59 UTC" or "unknown". */
export function fmtUtc(iso: string | null | undefined): string {
  if (!iso) return "unknown";
  return `${iso.slice(0, 16).replace("T", " ")} UTC`;
}

/** Compact age: "30s", "12m", "3h", "2d"; null → "unknown". */
export function ageLabel(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return "unknown";
  if (seconds < 90) return `${Math.max(0, Math.round(seconds))}s`;
  if (seconds < 5400) return `${Math.round(seconds / 60)}m`;
  if (seconds < 172800) return `${Math.round(seconds / 3600)}h`;
  return `${Math.round(seconds / 86400)}d`;
}

/** Whole seconds between two ISO instants, or null when either is undatable. */
export function secondsBetween(earlierIso: string | null | undefined, laterIso: string | null | undefined): number | null {
  if (!earlierIso || !laterIso) return null;
  const a = Date.parse(earlierIso);
  const b = Date.parse(laterIso);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.round((b - a) / 1000));
}

/** "sha256:aaaaaaaaaaaa…" — the identity stays copyable via the title. */
export function shortDigest(digest: string | null | undefined, keep = 19): string {
  if (!digest) return "unknown";
  return digest.length > keep + 1 ? `${digest.slice(0, keep)}…` : digest;
}
