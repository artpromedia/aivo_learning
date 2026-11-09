// No "use client": this module holds the PURE action model + wire
// classifier + dispatch contract and a hook-free component. The State
// Gallery (a server component) calls `deriveExecutionActions` on the server
// and renders the component in preview mode (no handlers); the execution
// detail island (ExecutionDetailClient.tsx, "use client") renders it with
// handlers inside the client boundary. A "use client" directive here would
// turn every export into a client reference for server importers.
import type { HighRiskOperationKey } from "@aivo/security/platform";
import { Button } from "@/components/primitives";
import { IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import type { IntelConfirmConfig } from "@/components/intel/IntelConfirmDialog";
import type { CampaignDetailRow, OperatorNextAction } from "@/lib/platform-api/operator-status";
import type { Result } from "@/lib/platform-api/types";
import type { ConfirmOutcome } from "@/components/ui/ConfirmDialog";
import { canIntel, requiresCaption, type IntelCapability, type IntelRole, type IntelRoleTranslator } from "@/lib/rbac/intel";
import { CommandBlock } from "./IdentityPanel";
import {
  CONSOLE_TRANSITIONS,
  MODEL_PROGRAM_TO_INTEL_CAPABILITY,
  OPERATOR_CLI_NOTES,
  OPERATOR_RUNBOOK,
  STEP_UP_OPERATION_FOR,
  isTrafficStage,
  operatorCliCommand,
  splitCode,
  stageRank,
  type ModelProgramCapabilityName,
  type OperatorCliStep,
} from "./tokens";
import { cn } from "@/lib/cn";
import { useTranslations } from "next-intl";
import { wireValueLabel } from "@/i18n/wire-value-label";

/**
 * Execution actions (D01) — plan / review / execute, cancel, retry, drain,
 * rollback, rendered ONLY for operations that exist on the backend AND the
 * actor may perform, with the step-up and permission-denial paths rendered
 * and every CLI-only operation shown as the exact runbook command.
 *
 * Three pure pieces (unit-tested from the fixtures) and one component:
 *   - `deriveExecutionActions` — the DTO's `nextActions` + the runbook's
 *     phase entries → typed `ExecutionAction`s with a MODE:
 *       console  a BFF-allowlisted campaign transition the actor may take
 *       denied   the transition exists but the actor's seat may not take it
 *                (rendered as a caption, never a button)
 *       refused  the producer says the route would refuse it right now
 *       release  a transition the BFF does not allowlist (registered /
 *                shadow / production / evaluating / qualified-with-scorecard)
 *                — the release process records it; exact command shown
 *       cli      an operator CLI step (never proxied by this console)
 *       human    a named human decision (never signed here)
 *       read     re-read the document
 *   - `classifyExecutionResponse` — the wire response (BFF envelope or the
 *     service's FastAPI `detail`) → a closed `ExecutionOutcome` vocabulary
 *     with pending / error / retry contracts;
 *   - `runExecutionAction` — the dispatch: step-up-gated transitions go
 *     through `useStepUp.run` (the registered HighRiskOperationKey), the
 *     rest post directly; a backend `step_up_required` on an operation with
 *     no registered key renders the fail-closed state instead of looping.
 */

// ---------------------------------------------------------------------------
// Action model
// ---------------------------------------------------------------------------

export type ExecutionVerb =
  | "approve"
  | "reject"
  | "qualify"
  | "queue"
  | "retry"
  | "cancel"
  | "rollback"
  | "promote"
  | "evaluate"
  | "register-binding"
  | "observe"
  | "cli"
  | "human";

export type ExecutionActionMode = "console" | "denied" | "refused" | "release" | "cli" | "human" | "read";

export interface ExecutionTransition {
  toStatus: string;
  /** BFF path (`model-serving/…`) — the island posts here. */
  path: string;
  reasonRequired: boolean;
  typedKeyword: string | null;
}

export interface ExecutionAction {
  id: string;
  verb: ExecutionVerb;
  label: string;
  mode: ExecutionActionMode;
  source: "dto" | "runbook";
  /** Intel capability that gates the console button (UX; the BFF re-decides). */
  capability: IntelCapability | null;
  /** "Requires: …" caption when denied. */
  requires: string | null;
  /** Registered step-up operation, or null when the BFF does not gate it. */
  stepUp: HighRiskOperationKey | null;
  transition: ExecutionTransition | null;
  command: string | null;
  runbook: string | null;
  /** The producer's reason / refusal reason, verbatim. */
  reason: string | null;
  /** The console's explanation of the mode. */
  note: string | null;
  /** Service capability named by the DTO (diagnostic). */
  serviceCapability: string | null;
  /** Localized confirm/dispatch copy, resolved when the model is derived. */
  copy?: ExecutionActionCopy;
}

export interface ExecutionActionCopy {
  title: string;
  body: string;
  impact: string[];
  recovery: string[];
  affected: { label: string; value: string }[];
  reasonPlaceholder: string;
  rolesCaption: string;
  notSent: string;
  verificationCancelled: string;
}

export interface ExecutionActionContext {
  role: IntelRole;
  canManage: boolean;
}

const TRANSITION_PREFIX = "model_program.campaign.transition.";
const transitionPath = (campaignId: string) => `model-serving/internal/model-program/campaigns/${encodeURIComponent(campaignId)}/transition`;

function verbForTransition(toStatus: string, fromStatus: string): ExecutionVerb {
  if (toStatus === "approved") return "approve";
  if (toStatus === "rejected") return "reject";
  if (toStatus === "qualified") return "qualify";
  if (toStatus === "cancelled") return "cancel";
  if (toStatus === "queued") return fromStatus === "failed" ? "retry" : "queue";
  if (toStatus === "evaluating") return "evaluate";
  const to = stageRank(toStatus);
  const from = stageRank(fromStatus);
  if (to != null && from != null && to < from) return "rollback";
  return "promote";
}

const VERB_LABEL_KEY: Record<ExecutionVerb, string> = {
  approve: "approve",
  reject: "reject",
  qualify: "qualify",
  queue: "queue",
  retry: "retry",
  cancel: "cancel",
  rollback: "rollback",
  promote: "promote",
  evaluate: "evaluate",
  "register-binding": "registerBinding",
  observe: "observe",
  cli: "cli",
  human: "human",
};

/** Translator over `platformB.intelRoles` (the seat translator the island
 *  already passes); the action model's copy lives under its `execution.*`. */
export type ExecutionTranslator = (key: string, values?: Record<string, string | number>) => string;
const echoTranslator: ExecutionTranslator = (key) => key;
const asExecutionTranslator = (translate?: IntelRoleTranslator): ExecutionTranslator =>
  (translate as unknown as ExecutionTranslator | undefined) ?? echoTranslator;
const verbLabel = (tx: ExecutionTranslator, verb: ExecutionVerb) => tx(`execution.verbs.${VERB_LABEL_KEY[verb]}`);

const RELEASE_STEP_FOR_TRANSITION: Readonly<Record<string, OperatorCliStep>> = {
  registered: "register",
  shadow: "deploy-evaluation",
  production: "promote",
  evaluating: "evaluate",
  qualified: "evaluate",
};

const CLI_STEP_FOR_SERVICE_CAPABILITY: Readonly<Record<string, OperatorCliStep>> = {
  "model-serving:binding.register": "deploy-evaluation",
  "model-serving:promote": "promote",
  "model-serving:rollback": "rollback",
};

function serviceCapabilityName(cap: string | null): ModelProgramCapabilityName | null {
  return cap && cap in MODEL_PROGRAM_TO_INTEL_CAPABILITY ? (cap as ModelProgramCapabilityName) : null;
}

/** Typed keyword for the worst decisions (IntelConfirmDialog contract). */
function typedKeywordFor(verb: ExecutionVerb): string | null {
  if (verb === "rollback") return "ROLLBACK";
  if (verb === "cancel") return "CANCEL";
  if (verb === "approve") return "APPROVE";
  if (verb === "reject") return "REJECT";
  return null;
}

function fromDtoAction(
  a: OperatorNextAction,
  detail: CampaignDetailRow,
  ctx: ExecutionActionContext,
  translateRole?: IntelRoleTranslator,
): ExecutionAction {
  const tx = asExecutionTranslator(translateRole);
  const base: ExecutionAction = {
    id: `dto:${a.action}`,
    verb: "cli",
    label: a.action,
    mode: "cli",
    source: "dto",
    capability: null,
    requires: null,
    stepUp: null,
    transition: null,
    command: a.command,
    runbook: a.runbook,
    reason: a.reason,
    note: null,
    serviceCapability: a.capability,
  };

  if (a.kind === "cli") {
    return { ...base, mode: "cli", note: tx("execution.notes.cli") };
  }
  if (a.kind === "human") {
    const svc = serviceCapabilityName(a.capability);
    const cap = svc ? MODEL_PROGRAM_TO_INTEL_CAPABILITY[svc] : null;
    return {
      ...base,
      verb: "human",
      mode: "human",
      capability: cap,
      requires: cap ? requiresCaption(cap, translateRole) : null,
      note: tx("execution.notes.human"),
    };
  }

  // kind === "api"
  if (a.operation && a.operation.startsWith(TRANSITION_PREFIX)) {
    const toStatus = a.operation.slice(TRANSITION_PREFIX.length);
    const verb = verbForTransition(toStatus, detail.status);
    const rule = CONSOLE_TRANSITIONS[toStatus];
    const label = verb === "promote" || verb === "rollback" ? `${verbLabel(tx, verb)} → ${toStatus}` : verbLabel(tx, verb);
    if (!rule || toStatus === "qualified") {
      const step = RELEASE_STEP_FOR_TRANSITION[toStatus];
      // The service catalogue step-up-gates the ladder promotions (human-only, model_program.approve).
      const stepUpNote = ["registered", "shadow", "production"].includes(toStatus) ? tx("execution.notes.stepUpSuffix") : "";
      return {
        ...base,
        id: `dto:${a.action}`,
        verb,
        label,
        mode: "release",
        command: a.command,
        note: !rule
          ? tx("execution.notes.releaseNotAllowed", {
              status: toStatus,
              capability: a.capability ?? tx("execution.notes.capabilityUnknown"),
              stepUp: stepUpNote,
              cliStep: step ? tx("execution.notes.cliStep", { step }) : "",
            })
          : tx("execution.notes.qualify"),
      };
    }
    if (a.allowed === false) {
      return {
        ...base,
        verb,
        label,
        mode: "refused",
        note: a.reason ? tx("execution.notes.refused") : tx("execution.notes.refusedPrerequisite"),
      };
    }
    const cap = MODEL_PROGRAM_TO_INTEL_CAPABILITY[rule.capability];
    const stepUp = rule.stepUp ? STEP_UP_OPERATION_FOR[rule.capability] : null;
    const allowed = ctx.canManage && cap != null && canIntel(ctx.role, cap);
    const demotion = verb === "rollback";
    return {
      ...base,
      verb,
      label,
      mode: allowed ? "console" : "denied",
      capability: cap,
      requires: cap ? requiresCaption(cap, translateRole) : null,
      stepUp,
      transition: {
        toStatus,
        path: transitionPath(detail.id),
        reasonRequired: toStatus === "cancelled" || toStatus === "rejected" || demotion,
        typedKeyword: typedKeywordFor(verb),
      },
      note: allowed
        ? stepUp
          ? tx("execution.notes.stepUp")
          : demotion
            ? tx("execution.notes.demotion")
            : null
        : ctx.canManage
          ? tx("execution.notes.seatDenied")
          : tx("execution.notes.readOnly"),
    };
  }

  const step = a.capability ? CLI_STEP_FOR_SERVICE_CAPABILITY[a.capability] : undefined;
  if (step) {
    return {
      ...base,
      verb: a.capability === "model-serving:rollback" ? "rollback" : a.capability === "model-serving:promote" ? "promote" : "register-binding",
      label: tx("execution.labels.withAction", { label: verbLabel(tx, a.capability === "model-serving:rollback" ? "rollback" : a.capability === "model-serving:promote" ? "promote" : "register-binding"), action: a.action }),
      mode: "cli",
      command: operatorCliCommand(step),
      runbook: OPERATOR_RUNBOOK,
      note: tx(a.runbook ? "execution.notes.workloadWithRunbook" : "execution.notes.workload", {
        capability: a.capability ?? "",
        cliNote: OPERATOR_CLI_NOTES[step],
        command: a.command ?? tx("execution.notes.seeRunbook"),
        runbook: a.runbook ?? "",
      }),
    };
  }
  if (a.action === "observe" || a.capability === "model_program.read") {
    return { ...base, verb: "observe", label: verbLabel(tx, "observe"), mode: "read", note: tx("execution.notes.observe") };
  }
  return { ...base, mode: "release", note: tx("execution.notes.apiNotConsole", { capability: a.capability ?? tx("execution.notes.unknown") }) };
}

/** Runbook entries relevant to the campaign's phase (exact CLI commands). */
export function runbookEntriesFor(detail: CampaignDetailRow): OperatorCliStep[] {
  const s = detail.status;
  if (s === "draft" || s === "approved") return ["plan", "preflight", "materialize"];
  if (s === "queued") return ["preflight", "train"];
  if (s === "running" || s === "checkpointed") return ["train", "resume", "cancel"];
  if (s === "failed") return ["resume", "train", "cleanup"];
  if (s === "completed") return ["export", "deploy-evaluation", "evaluate"];
  if (s === "evaluating") return ["evaluate"];
  if (s === "qualified" || s === "registered" || s === "shadow" || s === "staging") return ["register", "deploy-evaluation", "promote"];
  if (isTrafficStage(s)) return ["promote", "rollback", "drain", "cleanup"];
  return ["status"];
}

function fromRunbook(step: OperatorCliStep, tx: ExecutionTranslator): ExecutionAction {
  const verb: ExecutionVerb = step === "rollback" ? "rollback" : step === "cancel" ? "cancel" : "cli";
  return {
    id: `runbook:${step}`,
    verb,
    label: tx("execution.labels.runbookStep", { step }),
    mode: "cli",
    source: "runbook",
    capability: null,
    requires: null,
    stepUp: null,
    transition: null,
    command: operatorCliCommand(step),
    runbook: OPERATOR_RUNBOOK,
    reason: null,
    note: OPERATOR_CLI_NOTES[step],
    serviceCapability: null,
  };
}

export function deriveExecutionActions(
  detail: CampaignDetailRow,
  ctx: ExecutionActionContext,
  translateRole?: IntelRoleTranslator,
  statusLabel?: (status: string) => string,
): ExecutionAction[] {
  const tx = asExecutionTranslator(translateRole);
  const fromDto = detail.nextActions.map((a) => fromDtoAction(a, detail, ctx, translateRole));
  const fromBook = runbookEntriesFor(detail).map((step) => fromRunbook(step, tx));
  return [...fromDto, ...fromBook].map((action) => ({ ...action, copy: actionCopyFor(action, detail, tx, statusLabel) }));
}

// ---------------------------------------------------------------------------
// Outcome vocabulary + wire classification
// ---------------------------------------------------------------------------

export const EXECUTION_OUTCOME_KINDS = [
  "idle",
  "pending",
  "success",
  "step_up_required",
  "session_expired",
  "forbidden",
  "not_console_operation",
  "changed_plan",
  "stale_evidence",
  "prerequisite_missing",
  "validation",
  "conflict",
  "lost_response",
  "interrupted_worker",
  "partial_upload",
  "cost_limit",
  "revoked_artifact",
  "runtime_unavailable",
  "unknown",
] as const;
export type ExecutionOutcomeKind = (typeof EXECUTION_OUTCOME_KINDS)[number];

export type ExecutionNext = "none" | "retry" | "reread" | "step-up" | "sign-in" | "cli";

export interface ExecutionOutcome {
  kind: ExecutionOutcomeKind;
  actionId: string | null;
  httpStatus: number | null;
  code: string | null;
  issues: string[];
  message: string;
  retryable: boolean;
  next: ExecutionNext;
  receipt: { campaignId: string | null; status: string | null } | null;
}

export const IDLE_OUTCOME: ExecutionOutcome = {
  kind: "idle",
  actionId: null,
  httpStatus: null,
  code: null,
  issues: [],
  message: "",
  retryable: false,
  next: "none",
  receipt: null,
};

/** Tone per outcome; the title/body copy lives under
 *  `platformB.intelExecution.actions.outcomes.<kind>` (see `outcomeTitleKey`). */
export const OUTCOME_COPY: Record<ExecutionOutcomeKind, { tone: IntelTone }> = {
  idle: { tone: "neutral" },
  pending: { tone: "info" },
  success: { tone: "ok" },
  step_up_required: { tone: "warn" },
  session_expired: { tone: "danger" },
  forbidden: { tone: "danger" },
  not_console_operation: { tone: "neutral" },
  changed_plan: { tone: "warn" },
  stale_evidence: { tone: "warn" },
  prerequisite_missing: { tone: "warn" },
  validation: { tone: "warn" },
  conflict: { tone: "warn" },
  lost_response: { tone: "danger" },
  interrupted_worker: { tone: "warn" },
  partial_upload: { tone: "warn" },
  cost_limit: { tone: "danger" },
  revoked_artifact: { tone: "danger" },
  runtime_unavailable: { tone: "danger" },
  unknown: { tone: "danger" },
};

export const outcomeTitleKey = (kind: ExecutionOutcomeKind) => `actions.outcomes.${kind}.title` as const;
export const outcomeBodyKey = (kind: ExecutionOutcomeKind) => `actions.outcomes.${kind}.body` as const;

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

function classifyIssue(issue: string): ExecutionOutcomeKind | null {
  const [prefix] = splitCode(issue);
  if (!prefix) return null;
  if (prefix === "transition-not-allowed") return "changed_plan";
  if (prefix === "two-person-rule") return "forbidden";
  if (prefix === "scorecard") return "stale_evidence";
  if (prefix === "no-deployment-binding") return "prerequisite_missing";
  if (prefix === "reason" || prefix === "toStatus") return "validation";
  if (["contains-revoked-source", "revoked", "receipt-revoked", "artifact-revoked", "source-revoked"].includes(prefix)) return "revoked_artifact";
  if (["budget", "budget-reservation", "cost-limit", "spend-cap"].includes(prefix)) return "cost_limit";
  if (["claim", "lease", "worker", "worker-credential", "runner"].includes(prefix)) return "interrupted_worker";
  if (["upload", "partial-upload", "candidate-not-remote-verified"].includes(prefix)) return "partial_upload";
  if (["evidence-stale", "stale-evidence"].includes(prefix)) return "stale_evidence";
  return null;
}

const NEXT_FOR: Record<ExecutionOutcomeKind, ExecutionNext> = {
  idle: "none",
  pending: "none",
  success: "reread",
  step_up_required: "step-up",
  session_expired: "sign-in",
  forbidden: "none",
  not_console_operation: "cli",
  changed_plan: "reread",
  stale_evidence: "cli",
  prerequisite_missing: "cli",
  validation: "retry",
  conflict: "reread",
  lost_response: "reread",
  interrupted_worker: "cli",
  partial_upload: "cli",
  cost_limit: "none",
  revoked_artifact: "none",
  runtime_unavailable: "retry",
  unknown: "reread",
};

const RETRYABLE: ReadonlySet<ExecutionOutcomeKind> = new Set(["validation", "runtime_unavailable"]);

/**
 * Wire response → outcome. `body` is the parsed JSON (or null). Handles the
 * BFF envelopes (`{error, code}`), the service's FastAPI `detail` (a string
 * or `{error, issues, reason}`), and transport failures (`transportError`).
 */
export function classifyExecutionResponse(status: number | null, body: unknown, transportError?: string | null): ExecutionOutcome {
  const j = isObj(body) ? body : {};
  const detail = isObj(j.detail) ? j.detail : null;
  const marker = String(j.code ?? j.error ?? detail?.error ?? (typeof j.detail === "string" ? j.detail : "") ?? "").toLowerCase();
  const issues = Array.isArray(detail?.issues) ? detail!.issues.map(String) : Array.isArray(j.issues) ? (j.issues as unknown[]).map(String) : [];
  const reason = typeof detail?.reason === "string" ? detail.reason : typeof j.reason === "string" ? j.reason : null;
  const code = String(j.code ?? detail?.error ?? j.error ?? "") || null;

  const finish = (kind: ExecutionOutcomeKind, message: string, extra: Partial<ExecutionOutcome> = {}): ExecutionOutcome => ({
    kind,
    actionId: null,
    httpStatus: status,
    code,
    issues,
    message,
    retryable: RETRYABLE.has(kind),
    next: NEXT_FOR[kind],
    receipt: null,
    ...extra,
  });

  if (transportError) return finish("lost_response", `transport: ${transportError}`);
  if (status == null) return finish("unknown", "no_status");
  if (marker === "step_up_required") return finish("step_up_required", "step_up_required");
  if (marker === "session_expired") return finish("session_expired", "session_expired");
  if (status >= 200 && status < 300) {
    return finish("success", "transitioned", {
      receipt: { campaignId: typeof j.campaignId === "string" ? j.campaignId : null, status: typeof j.status === "string" ? j.status : null },
    });
  }
  if (status === 401) return finish("session_expired", marker || "unauthorized");
  if (status === 403) return finish("forbidden", reason ?? marker ?? "forbidden");
  if (status === 404) {
    if (marker === "operation_not_allowed") return finish("not_console_operation", typeof j.detail === "string" ? j.detail : "OPERATION_NOT_ALLOWED");
    return finish("changed_plan", "campaign_not_found");
  }
  if (status === 409 || status === 422) {
    for (const issue of issues) {
      const kind = classifyIssue(issue);
      if (kind) return finish(kind, issue);
    }
    if (status === 422) return finish("validation", marker || "unprocessable");
    return finish("conflict", reason ?? marker ?? "conflict");
  }
  if (status === 502 || status === 504 || marker === "service_unreachable") return finish("lost_response", marker || `HTTP_${status}`);
  if (status === 503) return finish("runtime_unavailable", marker || "unavailable");
  return finish("unknown", marker || `HTTP_${status}`);
}

export type ExecutionPost = (path: string, body: unknown, stepUpToken?: string) => Promise<ExecutionOutcome>;

/** Browser → BFF POST that keeps the FULL response body for classification
 *  (bffMutate flattens a FastAPI `detail` envelope to `HTTP_409`). */
export async function postExecutionOperation(
  path: string,
  body: unknown,
  stepUpToken?: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ExecutionOutcome> {
  try {
    const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
    if (stepUpToken) headers["x-step-up-token"] = stepUpToken;
    const res = await fetchImpl(`/api/bff/${path}`, { method: "POST", headers, body: JSON.stringify(body), cache: "no-store" });
    const json: unknown = await res.json().catch(() => null);
    return classifyExecutionResponse(res.status, json);
  } catch (err) {
    return classifyExecutionResponse(null, null, err instanceof Error ? err.message : "network");
  }
}

// ---------------------------------------------------------------------------
// Dispatch contract (pure; the island wires useStepUp + fetch)
// ---------------------------------------------------------------------------

export interface StepUpRunner {
  run: (operation: HighRiskOperationKey, actionLabel: string, fn: (stepUpToken?: string) => Promise<Result<unknown>>) => Promise<ConfirmOutcome | void>;
}

export async function runExecutionAction(opts: {
  action: ExecutionAction;
  reason: string;
  stepUp: StepUpRunner;
  post: ExecutionPost;
  onOutcome: (outcome: ExecutionOutcome) => void;
}): Promise<void> {
  const { action, reason, stepUp, post, onOutcome } = opts;
  const t = action.transition;
  if (action.mode !== "console" || !t) {
    onOutcome({
      ...IDLE_OUTCOME,
      kind: "not_console_operation",
      actionId: action.id,
      message: action.copy?.notSent ?? `${action.label}: ${action.mode}`,
      next: NEXT_FOR.not_console_operation,
    });
    return;
  }
  onOutcome({ ...IDLE_OUTCOME, kind: "pending", actionId: action.id, message: `${action.label} → ${t.toStatus}` });
  const fn = async (stepUpToken?: string): Promise<Result<unknown>> => {
    const outcome = await post(t.path, { toStatus: t.toStatus, reason }, stepUpToken);
    onOutcome({ ...outcome, actionId: action.id });
    if (outcome.kind === "success") return { status: "success", data: outcome.receipt ?? {} };
    if (outcome.kind === "step_up_required") return { status: "error", error: "step_up_required" };
    return { status: "error", error: outcome.kind, code: outcome.code ?? undefined };
  };
  if (action.stepUp) {
    const result = await stepUp.run(action.stepUp, action.label, fn);
    if (result?.status === "step_up_cancelled") {
      onOutcome({
        ...IDLE_OUTCOME,
        actionId: action.id,
        message: action.copy?.verificationCancelled ?? "",
      });
    }
  }
  else await fn();
}

const IMPACT_KEYS: Record<ExecutionVerb, string[]> = {
  approve: ["approve1", "approve2", "approve3"],
  reject: ["reject1", "reject2"],
  qualify: ["qualify1"],
  queue: ["queue1", "queue2"],
  retry: ["retry1", "retry2"],
  cancel: ["cancel1", "cancel2"],
  rollback: ["rollback1", "rollback2"],
  promote: ["promote1"],
  evaluate: ["notConsole"],
  "register-binding": ["notConsole"],
  observe: ["observe1"],
  cli: ["notConsole"],
  human: ["notConsole"],
};

const RECOVERY_KEYS: Record<ExecutionVerb, string[] | null> = {
  approve: ["approve1", "approve2"],
  reject: ["reject1"],
  qualify: null,
  queue: ["queue1"],
  retry: ["retry1"],
  cancel: ["cancel1"],
  rollback: ["rollback1"],
  promote: ["promote1"],
  evaluate: null,
  "register-binding": null,
  observe: null,
  cli: null,
  human: null,
};

/** Localized confirm + dispatch copy for one action (resolved at derive time). */
function actionCopyFor(
  action: ExecutionAction,
  detail: CampaignDetailRow,
  tx: ExecutionTranslator,
  statusLabel?: (status: string) => string,
): ExecutionActionCopy {
  const t = action.transition;
  const name = detail.name ?? detail.id;
  const values = {
    attempt: detail.attempt,
    maxAttempts: detail.maxAttempts || "?",
    from: detail.status,
    to: t?.toStatus ?? "?",
  };
  const recovery = RECOVERY_KEYS[action.verb];
  return {
    title: tx("execution.confirm.title", { label: action.label, name }),
    body: tx("execution.confirm.body", { id: detail.id, status: statusLabel?.(detail.status) ?? tx("execution.notes.unknown"), observed: detail.observedAt ?? tx("execution.notes.unknown") }),
    impact: IMPACT_KEYS[action.verb].map((key) => tx(`execution.confirm.impact.${key}`, values)),
    recovery: recovery ? recovery.map((key) => tx(`execution.confirm.recovery.${key}`, values)) : ["—"],
    affected: [
      { label: tx("execution.confirm.affected.attempt"), value: `${detail.attempt} / ${detail.maxAttempts || "?"}` },
      { label: tx("execution.confirm.affected.candidate"), value: detail.candidateState },
      { label: tx("execution.confirm.affected.qualification"), value: detail.qualificationState },
      { label: tx("execution.confirm.affected.stepUp"), value: action.stepUp ? tx("execution.confirm.affected.required") : tx("execution.confirm.affected.notRequired") },
    ],
    reasonPlaceholder: t?.reasonRequired ? tx("execution.confirm.reasonRequired") : tx("execution.confirm.reasonAudit"),
    rolesCaption: action.requires ?? tx("roles.platform-admin"),
    notSent: tx("execution.dispatch.notSent", { label: action.label, mode: action.mode }),
    verificationCancelled: tx("execution.dispatch.verificationCancelled"),
  };
}

/** The blast-radius confirm for a console action (IntelConfirmDialog contract). */
export function confirmConfigFor(
  action: ExecutionAction,
  detail: CampaignDetailRow,
  onConfirm: (reason: string) => void | Promise<void>,
  translateRole?: IntelRoleTranslator,
): IntelConfirmConfig {
  const copy = action.copy ?? actionCopyFor(action, detail, asExecutionTranslator(translateRole));
  return {
    title: copy.title,
    body: copy.body,
    tone: action.verb === "cancel" || action.verb === "reject" || action.verb === "rollback" ? "danger" : "warn",
    impact: copy.impact,
    recovery: copy.recovery,
    affected: copy.affected,
    typedKeyword: action.transition?.typedKeyword ?? undefined,
    reasonPlaceholder: copy.reasonPlaceholder,
    rolesCaption: copy.rolesCaption,
    confirmLabel: action.label,
    onConfirm,
  };
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const MODE_TONE: Record<ExecutionActionMode, IntelTone> = {
  console: "violet",
  denied: "neutral",
  refused: "warn",
  release: "info",
  cli: "neutral",
  human: "info",
  read: "neutral",
};

const VERB_VARIANT: Partial<Record<ExecutionVerb, "primary" | "secondary" | "danger" | "ghost">> = {
  approve: "primary",
  reject: "danger",
  cancel: "danger",
  rollback: "danger",
  retry: "secondary",
  queue: "secondary",
  promote: "secondary",
};

export function ExecutionActions({
  detail,
  actions,
  outcome,
  onRequest,
  onReread,
  preview = false,
}: {
  detail: CampaignDetailRow;
  actions: ExecutionAction[];
  outcome: ExecutionOutcome;
  /** Opens the blast-radius confirm for a console action (island only). */
  onRequest?: (action: ExecutionAction) => void;
  onReread?: () => void;
  /** State Gallery mode: nothing is wired; console actions render as labels. */
  preview?: boolean;
}) {
  const console_ = actions.filter((a) => a.mode === "console");
  const denied = actions.filter((a) => a.mode === "denied");
  const refused = actions.filter((a) => a.mode === "refused");
  const release = actions.filter((a) => a.mode === "release");
  const cli = actions.filter((a) => a.mode === "cli");
  const human = actions.filter((a) => a.mode === "human");
  const t = useTranslations("platformB.intelExecution");
  const common = useTranslations("platformB.common");
  const copy = OUTCOME_COPY[outcome.kind];
  const wired = !preview && typeof onRequest === "function";
  const lastAction = outcome.actionId ? actions.find((a) => a.id === outcome.actionId) : undefined;

  return (
    <section
      id="execution-actions"
      aria-labelledby="execution-actions-heading"
      data-execution-panel="actions"
      data-execution-preview={preview ? "true" : "false"}
      className="min-w-0 rounded-lg border border-plane-200 bg-white p-5 "
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="execution-actions-heading" className="font-heading text-base font-semibold text-ink">
            {t("actions.title")}
          </h2>
          <p className="mt-0.5 text-xs font-semibold text-slate-500">
            {t("actions.intro")}
          </p>
        </div>
        {preview ? <IntelBadge tone="warn">{t("actions.previewBadge")}</IntelBadge> : null}
      </header>

      {/* Outcome — aria-live so screen readers hear state changes. */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-execution-outcome={outcome.kind}
        className={cn(
          "mt-3 rounded-xl border p-3",
          outcome.kind === "idle" ? "border-plane-100 bg-plane-50/60" : copy.tone === "danger" ? "border-red-200 bg-red-50" : copy.tone === "warn" ? "border-amber-200 bg-amber-50" : copy.tone === "ok" ? "border-emerald-200 bg-emerald-50" : "border-sky-200 bg-sky-50",
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <IntelBadge tone={copy.tone}>{t(outcomeTitleKey(outcome.kind))}</IntelBadge>
          {lastAction ? <span className="text-xs font-bold text-ink">{lastAction.label}</span> : null}
          {outcome.httpStatus != null ? <MonoCode>HTTP {outcome.httpStatus}</MonoCode> : null}
          {outcome.code ? <MonoCode>{outcome.code}</MonoCode> : null}
        </div>
        {outcome.kind !== "idle" ? (
          <p className="mt-1 text-xs font-semibold text-slate-600">
            {t(outcomeBodyKey(outcome.kind))}
            {outcome.message ? (
              <>
                {" "}
                <MonoCode className="text-slate-500">{outcome.message}</MonoCode>
              </>
            ) : null}
          </p>
        ) : (
          <p className="mt-1 text-xs font-semibold text-slate-500">{t("actions.idleHint")}</p>
        )}
        {outcome.issues.length ? (
          <ul className="mt-1 flex flex-wrap gap-1.5" aria-label={t("actions.serviceIssues")}>
            {outcome.issues.map((i) => (
              <li key={i}>
                <MonoCode className="text-amber-800">{i}</MonoCode>
              </li>
            ))}
          </ul>
        ) : null}
        {outcome.kind !== "idle" && outcome.kind !== "pending" ? (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
            <span>
              {t("actions.nextLabel")} <b>{t(`actions.next.${outcome.next}`)}</b>
              {outcome.retryable ? t("actions.retryable") : t("actions.notRetryable")}
            </span>
            {wired && outcome.retryable && lastAction && onRequest ? (
              <Button variant="secondary" className="!px-3 !py-1 text-xs" onClick={() => onRequest(lastAction)}>
                {t("actions.retry", { label: lastAction.label })}
              </Button>
            ) : null}
            {wired && onReread && (outcome.next === "reread" || outcome.next === "cli" || outcome.next === "none") ? (
              <Button variant="ghost" className="!px-3 !py-1 text-xs" onClick={onReread}>
                {t("actions.reread")}
              </Button>
            ) : null}
            {outcome.kind === "step_up_required" && lastAction && !lastAction.stepUp ? (
              <span className="text-red-700">
                {t("actions.noStepUpOperation")}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Console decisions */}
      <h3 className="mt-4 text-xs font-extrabold text-slate-500">{t("actions.consoleDecisions")}</h3>
      {console_.length === 0 && denied.length === 0 && refused.length === 0 ? (
        <p className="mt-1.5 text-xs font-semibold text-slate-500">{t("actions.noTransition", { status: wireValueLabel(detail.status, (key) => common(key as never), "unknown") })}</p>
      ) : (
        <ul className="mt-1.5 space-y-2" aria-label={t("actions.consoleDecisions")}>
          {console_.map((a) => (
            <li key={a.id} data-execution-action={a.id} data-action-mode="console" className="flex flex-wrap items-center gap-2">
              {wired ? (
                <Button variant={VERB_VARIANT[a.verb] ?? "secondary"} className="!px-3 !py-1.5 text-xs" onClick={() => onRequest!(a)} aria-label={a.label}>
                  {a.label}
                </Button>
              ) : (
                <IntelBadge tone={MODE_TONE.console}>{a.label}</IntelBadge>
              )}
              {a.stepUp ? <IntelBadge tone="warn" title={t("actions.stepUpTitle", { operation: a.stepUp })}>{t("actions.stepUpBadge", { operation: a.stepUp })}</IntelBadge> : null}
              {a.transition?.typedKeyword ? <MonoCode title={t("actions.typedKeywordTitle")}>{t("actions.typedKeyword", { keyword: a.transition.typedKeyword })}</MonoCode> : null}
              {a.note ? <span className="text-xs font-semibold text-slate-500">{a.note}</span> : null}
            </li>
          ))}
          {denied.map((a) => (
            <li key={a.id} data-execution-action={a.id} data-action-mode="denied" className="text-xs font-semibold text-slate-500">
              <IntelBadge tone={MODE_TONE.denied}>{t("actions.deniedBadge", { label: a.label })}</IntelBadge>
              <span className="ml-2 text-xs text-slate-500">
                {a.requires ?? t("actions.requiresDefault")}. {a.note}
              </span>
            </li>
          ))}
          {refused.map((a) => (
            <li key={a.id} data-execution-action={a.id} data-action-mode="refused" className="text-xs font-semibold text-slate-500">
              <IntelBadge tone={MODE_TONE.refused}>{t("actions.refusedBadge", { label: a.label })}</IntelBadge>
              <span className="ml-2 text-xs text-slate-500">
                {a.reason === null ? a.note : <MonoCode>{a.reason}</MonoCode>}
                {a.command ? (
                  <>
                    {" "}
                    · <MonoCode>{a.command}</MonoCode>
                  </>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Release-process entries */}
      {release.length ? (
        <>
          <h3 className="mt-4 text-xs font-extrabold text-slate-500">{t("actions.releaseHeading")}</h3>
          <ul className="mt-1.5 space-y-2" aria-label={t("actions.releaseEntries")}>
            {release.map((a) => (
              <li key={a.id} data-execution-action={a.id} data-action-mode="release" className="text-xs font-semibold text-slate-600">
                <IntelBadge tone={MODE_TONE.release}>{a.label}</IntelBadge>
                {a.serviceCapability ? <MonoCode className="ml-1.5">{a.serviceCapability}</MonoCode> : null}
                {a.note ? <p className="mt-0.5 text-xs text-slate-500">{a.note}</p> : null}
                {a.command ? <CommandBlock command={a.command} runbook={a.runbook} label={t("actions.entryLabel", { label: a.label })} /> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {/* CLI-only entries */}
      <h3 className="mt-4 text-xs font-extrabold text-slate-500">{t("actions.cliHeading")}</h3>
      <ul className="mt-1.5 space-y-2" aria-label={t("actions.cliEntries")}>
        {cli.map((a) => (
          <li key={a.id} data-execution-action={a.id} data-action-mode="cli" className="text-xs font-semibold text-slate-600">
            <span className="font-bold text-ink">{a.label}</span>
            {a.reason ? <span className="ml-1 text-slate-500">— {a.reason}</span> : null}
            {a.note ? <p className="mt-0.5 text-xs text-slate-500">{a.note}</p> : null}
            {a.command ? <CommandBlock command={a.command} runbook={a.runbook} label={t("actions.commandLabel", { label: a.label })} /> : null}
          </li>
        ))}
      </ul>

      {/* Human decisions */}
      {human.length ? (
        <>
          <h3 className="mt-4 text-xs font-extrabold text-slate-500">{t("actions.humanHeading")}</h3>
          <ul className="mt-1.5 space-y-1.5" aria-label={t("actions.humanEntries")}>
            {human.map((a) => (
              <li key={a.id} data-execution-action={a.id} data-action-mode="human" className="text-xs font-semibold text-slate-600">
                <IntelBadge tone={MODE_TONE.human}>{a.label}</IntelBadge>
                <span className="ml-2 text-xs text-slate-500">
                  {a.requires ?? (a.serviceCapability ? t("actions.capability", { capability: a.serviceCapability }) : "")}
                  {a.reason === null ? null : <> — <MonoCode>{a.reason}</MonoCode></>}
                  {a.runbook ? (
                    <>
                      {" "}
                      · {t("actions.runbook")} <MonoCode>{a.runbook}</MonoCode>
                    </>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <p className="mt-4 border-t border-plane-100 pt-2 text-xs font-semibold text-slate-500">
        {t("actions.footer")}
      </p>
    </section>
  );
}
