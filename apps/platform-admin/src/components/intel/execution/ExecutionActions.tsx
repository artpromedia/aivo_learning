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
import { canIntel, requiresCaption, type IntelCapability, type IntelRole } from "@/lib/rbac/intel";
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

const VERB_LABEL: Record<ExecutionVerb, string> = {
  approve: "Approve campaign",
  reject: "Reject candidate",
  qualify: "Qualify candidate",
  queue: "Queue for a runner",
  retry: "Retry (re-queue after failure)",
  cancel: "Cancel campaign",
  rollback: "Roll back stage",
  promote: "Promote stage",
  evaluate: "Start evaluation",
  "register-binding": "Register binding",
  observe: "Re-read the document",
  cli: "Operator CLI",
  human: "Human decision",
};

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

function fromDtoAction(a: OperatorNextAction, detail: CampaignDetailRow, ctx: ExecutionActionContext): ExecutionAction {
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
    return { ...base, mode: "cli", note: "Runs on the operator host or ON the Pod — never proxied by this console." };
  }
  if (a.kind === "human") {
    const svc = serviceCapabilityName(a.capability);
    const cap = svc ? MODEL_PROGRAM_TO_INTEL_CAPABILITY[svc] : null;
    return {
      ...base,
      verb: "human",
      mode: "human",
      capability: cap,
      requires: cap ? requiresCaption(cap) : null,
      note: "A human decision recorded outside this page; this console never signs as a reviewer.",
    };
  }

  // kind === "api"
  if (a.operation && a.operation.startsWith(TRANSITION_PREFIX)) {
    const toStatus = a.operation.slice(TRANSITION_PREFIX.length);
    const verb = verbForTransition(toStatus, detail.status);
    const rule = CONSOLE_TRANSITIONS[toStatus];
    const label = VERB_LABEL[verb] + (verb === "promote" || verb === "rollback" ? ` → ${toStatus}` : "");
    if (!rule || toStatus === "qualified") {
      const step = RELEASE_STEP_FOR_TRANSITION[toStatus];
      // The service catalogue step-up-gates the ladder promotions (human-only, model_program.approve).
      const stepUpNote = ["registered", "shadow", "production"].includes(toStatus) ? " + step-up" : "";
      return {
        ...base,
        id: `dto:${a.action}`,
        verb,
        label,
        mode: "release",
        command: a.command,
        note: !rule
          ? `Not a console operation: the BFF allowlist refuses \`toStatus: ${toStatus}\` (404 OPERATION_NOT_ALLOWED); the release process records this transition (${a.capability ?? "capability unknown"}${stepUpNote}).${step ? ` Operator CLI step: ${step}.` : ""}`
          : "Qualification needs the scorecard document in the request body; this console has no scorecard input. The operator CLI `evaluate` step produces the scorecard and the release process records the decision (model_program.qualify + step-up).",
      };
    }
    if (a.allowed === false) {
      return {
        ...base,
        verb,
        label,
        mode: "refused",
        note: `The producer says the route would refuse this edge now${a.reason ? "" : " (a visible prerequisite fails)"}.`,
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
      requires: cap ? requiresCaption(cap) : null,
      stepUp,
      transition: {
        toStatus,
        path: transitionPath(detail.id),
        reasonRequired: toStatus === "cancelled" || toStatus === "rejected" || demotion,
        typedKeyword: typedKeywordFor(verb),
      },
      note: allowed
        ? stepUp
          ? "A dated human decision: a fresh step-up grant is required and bound into the delegation."
          : demotion
            ? "Demotion of the campaign stage (reason required). The deployment binding itself is rolled back by the operator CLI `rollback` step."
            : null
        : ctx.canManage
          ? "Your intel seat may not take this decision; the BFF would refuse it (403 capability_denied)."
          : "Read-only access to this console: no mutation is offered.",
    };
  }

  const step = a.capability ? CLI_STEP_FOR_SERVICE_CAPABILITY[a.capability] : undefined;
  if (step) {
    return {
      ...base,
      verb: a.capability === "model-serving:rollback" ? "rollback" : a.capability === "model-serving:promote" ? "promote" : "register-binding",
      label: `${VERB_LABEL[a.capability === "model-serving:rollback" ? "rollback" : a.capability === "model-serving:promote" ? "promote" : "register-binding"]} (${a.action})`,
      mode: "cli",
      command: operatorCliCommand(step),
      runbook: OPERATOR_RUNBOOK,
      note: `Workload scope ${a.capability} is never proxied by this console (C02). ${OPERATOR_CLI_NOTES[step]} Underlying registry call: ${a.command ?? "see runbook"}${a.runbook ? ` (${a.runbook})` : ""}.`,
    };
  }
  if (a.action === "observe" || a.capability === "model_program.read") {
    return { ...base, verb: "observe", label: VERB_LABEL.observe, mode: "read", note: "Re-reads campaign-detail/1 from model-serving-svc." };
  }
  return { ...base, mode: "release", note: `API operation ${a.capability ?? "unknown"} is not a console operation; see the runbook.` };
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

function fromRunbook(step: OperatorCliStep): ExecutionAction {
  const verb: ExecutionVerb = step === "rollback" ? "rollback" : step === "cancel" ? "cancel" : "cli";
  return {
    id: `runbook:${step}`,
    verb,
    label: `${step} (operator CLI)`,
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

export function deriveExecutionActions(detail: CampaignDetailRow, ctx: ExecutionActionContext): ExecutionAction[] {
  const fromDto = detail.nextActions.map((a) => fromDtoAction(a, detail, ctx));
  const fromBook = runbookEntriesFor(detail).map(fromRunbook);
  return [...fromDto, ...fromBook];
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

export const OUTCOME_COPY: Record<ExecutionOutcomeKind, { title: string; tone: IntelTone; body: string }> = {
  idle: { title: "No operation in flight", tone: "neutral", body: "" },
  pending: { title: "Pending", tone: "info", body: "Waiting for the BFF / model-serving-svc. Do not retry until this resolves — a transition is not idempotent across a state change." },
  success: { title: "Recorded", tone: "ok", body: "The service recorded the transition. The page re-reads campaign-detail/1; nothing here is optimistic." },
  step_up_required: { title: "Step-up required", tone: "warn", body: "A fresh step-up grant is required for this dated decision. Complete the step-up dialog; the operation is retried with the exact single-use grant." },
  session_expired: { title: "Session expired", tone: "danger", body: "The console session can no longer be re-minted. Sign in again; nothing was sent upstream." },
  forbidden: { title: "Refused: permission", tone: "danger", body: "The BFF or the service refused this actor (403). Separation of duties and the role matrix are enforced server-side; the page cannot widen them." },
  not_console_operation: { title: "Not a console operation", tone: "neutral", body: "The BFF allowlist refuses this path (404 OPERATION_NOT_ALLOWED). The release process or the operator CLI records it — see the entries below." },
  changed_plan: { title: "Changed plan (409)", tone: "warn", body: "The campaign is no longer in the state this page was rendered from; the edge is not allowed from the current state. Re-read before deciding again." },
  stale_evidence: { title: "Stale evidence (409)", tone: "warn", body: "The evidence bound to the decision no longer matches the campaign (scorecard / digest). A newer evaluation is required; nothing is re-signed." },
  prerequisite_missing: { title: "Prerequisite missing (409)", tone: "warn", body: "A registry prerequisite is absent (a deployment binding at the target stage). Register it through the operator CLI, then re-read." },
  validation: { title: "Request rejected (422)", tone: "warn", body: "The service refused the request body — a required reason or field is missing. Fix the input and retry." },
  conflict: { title: "Conflict (409)", tone: "warn", body: "The service refused the transition for a reason listed below. Re-read the campaign before retrying." },
  lost_response: { title: "Lost response", tone: "danger", body: "No answer arrived from the service (network / gateway timeout). The request MAY have landed: re-read the campaign before retrying; a re-issued transition against a changed state is refused (409), never doubled." },
  interrupted_worker: { title: "Interrupted worker", tone: "warn", body: "The runner holding this campaign was interrupted or its lease is held elsewhere. Resume through the operator CLI; the last verified checkpoint is the restart point." },
  partial_upload: { title: "Partial upload", tone: "warn", body: "The candidate upload did not complete; a partial upload is not a candidate. The runner finishes the idempotent upload on resume." },
  cost_limit: { title: "Cost limit", tone: "danger", body: "The budget ledger refused a further reservation at the cap. Nothing here raises a cap; a new approved budget is a human decision recorded in the plan." },
  revoked_artifact: { title: "Revoked artifact", tone: "danger", body: "A source, manifest or receipt this campaign depends on was revoked. The candidate cannot proceed; a fresh campaign over eligible sources is the only path." },
  runtime_unavailable: { title: "Runtime unavailable (503)", tone: "danger", body: "The delegation signer, the service or its registry is unavailable. Nothing was recorded. Retry when the runtime reports healthy; the CLI `status` step shows the same condition." },
  unknown: { title: "Unrecognized response", tone: "danger", body: "The response did not match any known contract. Re-read the campaign; do not assume the operation landed." },
};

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
  if (status == null) return finish("unknown", "no status");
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
    return finish("changed_plan", "the campaign no longer exists at this id");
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
      message: `${action.label} is ${action.mode}; nothing was sent`,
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
        message: "Verification was cancelled — nothing was changed",
      });
    }
  }
  else await fn();
}

/** The blast-radius confirm for a console action (IntelConfirmDialog contract). */
export function confirmConfigFor(
  action: ExecutionAction,
  detail: CampaignDetailRow,
  onConfirm: (reason: string) => void | Promise<void>,
): IntelConfirmConfig {
  const t = action.transition;
  const name = detail.name ?? detail.id;
  const impact: Record<ExecutionVerb, string[]> = {
    approve: [
      "Records the dated approval on the campaign (draft → approved); the approver must differ from the author.",
      "Admits the campaign to the queue; a runner may then claim it and the operator CLI `train` step may reserve budget and provision a Pod.",
      "Bound to your step-up grant and the request digest — never to a pasted token.",
    ],
    reject: ["Records the rejection with your reason (evaluating → rejected). Terminal for this candidate.", "The artifact never becomes qualified by retry."],
    qualify: ["Not offered from this console (scorecard document required)."],
    queue: ["Clears any stale claim and offers the campaign to a runner.", "No GPU is allocated by this decision; the operator CLI `train` step provisions under the budget ledger."],
    retry: [
      "Re-queues the FAILED attempt: clears the stale claim so a fresh runner can take it.",
      `Attempt ${detail.attempt} of ${detail.maxAttempts || "?"} — max_attempts is enforced by the service; a failed evaluation is never re-queued.`,
    ],
    cancel: ["Stops the campaign state machine (reason required).", "The training Pod is stopped by the operator CLI `cancel` step; the runner suspends on its last verified checkpoint."],
    rollback: [
      `Demotes the campaign stage (${detail.status} → ${t?.toStatus ?? "?"}) with your reason.`,
      "Does NOT move the deployment binding: the registry rollback is the operator CLI `rollback` step (qualified target or the fail-closed path).",
    ],
    promote: [`Moves the campaign stage to ${t?.toStatus ?? "?"} — requires a binding at that stage; the service refuses without one (409).`],
    evaluate: ["Not a console operation."],
    "register-binding": ["Not a console operation."],
    observe: ["Re-reads the document."],
    cli: ["Not a console operation."],
    human: ["Not a console operation."],
  };
  const recovery: Record<ExecutionVerb, string[]> = {
    approve: ["Cancel the campaign (reason required) before a runner claims it.", "Every decision is an append-only event in training_campaign_events."],
    reject: ["A fresh campaign over the same inputs is a new decision; this one stays on the record."],
    qualify: ["—"],
    queue: ["Cancel before a runner claims it."],
    retry: ["Cancel before a runner claims it; the checkpoint stays recorded."],
    cancel: ["Terminal: a new campaign is the only path forward."],
    rollback: ["Promotion again requires a binding at the higher stage and the applicable human decision."],
    promote: ["Demote with a reason (canary → staging, production → canary)."],
    evaluate: ["—"],
    "register-binding": ["—"],
    observe: ["—"],
    cli: ["—"],
    human: ["—"],
  };
  return {
    title: `${action.label} — ${name}?`,
    body: `${detail.id} · status ${detail.status} · observed ${detail.observedAt ?? "unknown"}. Your reason is recorded in the audit event.`,
    tone: action.verb === "cancel" || action.verb === "reject" || action.verb === "rollback" ? "danger" : "warn",
    impact: impact[action.verb],
    recovery: recovery[action.verb],
    affected: [
      { label: "Attempt", value: `${detail.attempt} / ${detail.maxAttempts || "?"}` },
      { label: "Candidate", value: detail.candidateState },
      { label: "Qualification", value: detail.qualificationState },
      { label: "Step-up", value: action.stepUp ? "required" : "not required" },
    ],
    typedKeyword: t?.typedKeyword ?? undefined,
    reasonPlaceholder: t?.reasonRequired ? "Required by the service for this edge — recorded verbatim" : "Recorded in the audit event",
    rolesCaption: action.requires ?? "Platform Admin",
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
  const copy = OUTCOME_COPY[outcome.kind];
  const wired = !preview && typeof onRequest === "function";
  const lastAction = outcome.actionId ? actions.find((a) => a.id === outcome.actionId) : undefined;

  return (
    <section
      id="execution-actions"
      aria-labelledby="execution-actions-heading"
      data-execution-panel="actions"
      data-execution-preview={preview ? "true" : "false"}
      className="min-w-0 rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="execution-actions-heading" className="font-heading text-[15px] font-semibold text-ink">
            Actions
          </h2>
          <p className="mt-0.5 text-[12px] font-semibold text-slate-400">
            Only operations the backend exposes and your seat may perform are offered. CLI-only steps show the exact command; nothing here is a disabled lever.
          </p>
        </div>
        {preview ? <IntelBadge tone="warn">State Gallery preview · not wired</IntelBadge> : null}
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
          <IntelBadge tone={copy.tone}>{copy.title}</IntelBadge>
          {lastAction ? <span className="text-[12px] font-bold text-ink">{lastAction.label}</span> : null}
          {outcome.httpStatus != null ? <MonoCode>HTTP {outcome.httpStatus}</MonoCode> : null}
          {outcome.code ? <MonoCode>{outcome.code}</MonoCode> : null}
        </div>
        {outcome.kind !== "idle" ? (
          <p className="mt-1 text-[12.5px] font-semibold text-slate-600">
            {copy.body}
            {outcome.message ? (
              <>
                {" "}
                <MonoCode className="text-slate-500">{outcome.message}</MonoCode>
              </>
            ) : null}
          </p>
        ) : (
          <p className="mt-1 text-[12px] font-semibold text-slate-400">Pending / error / retry states render here; the page never assumes an operation landed.</p>
        )}
        {outcome.issues.length ? (
          <ul className="mt-1 flex flex-wrap gap-1.5" aria-label="Service issues">
            {outcome.issues.map((i) => (
              <li key={i}>
                <MonoCode className="text-amber-800">{i}</MonoCode>
              </li>
            ))}
          </ul>
        ) : null}
        {outcome.kind !== "idle" && outcome.kind !== "pending" ? (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11.5px] font-semibold text-slate-500">
            <span>
              Next: <b>{outcome.next.replace(/-/g, " ")}</b>
              {outcome.retryable ? " · retryable" : " · not retryable without a re-read"}
            </span>
            {wired && outcome.retryable && lastAction && onRequest ? (
              <Button variant="secondary" className="!px-3 !py-1 text-[12px]" onClick={() => onRequest(lastAction)}>
                Retry {lastAction.label}
              </Button>
            ) : null}
            {wired && onReread && (outcome.next === "reread" || outcome.next === "cli" || outcome.next === "none") ? (
              <Button variant="ghost" className="!px-3 !py-1 text-[12px]" onClick={onReread}>
                Re-read campaign
              </Button>
            ) : null}
            {outcome.kind === "step_up_required" && lastAction && !lastAction.stepUp ? (
              <span className="text-red-700">
                No registered step-up operation exists for this transition (the BFF should not have demanded one) — fail closed; report to platform ops.
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Console decisions */}
      <h3 className="mt-4 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Console decisions</h3>
      {console_.length === 0 && denied.length === 0 && refused.length === 0 ? (
        <p className="mt-1.5 text-[12.5px] font-semibold text-slate-400">No console transition is available from status {detail.status}.</p>
      ) : (
        <ul className="mt-1.5 space-y-2" aria-label="Console decisions">
          {console_.map((a) => (
            <li key={a.id} data-execution-action={a.id} data-action-mode="console" className="flex flex-wrap items-center gap-2">
              {wired ? (
                <Button variant={VERB_VARIANT[a.verb] ?? "secondary"} className="!px-3 !py-1.5 text-[12.5px]" onClick={() => onRequest!(a)} aria-label={a.label}>
                  {a.label}
                </Button>
              ) : (
                <IntelBadge tone={MODE_TONE.console}>{a.label}</IntelBadge>
              )}
              {a.stepUp ? <IntelBadge tone="warn" title={`Registered step-up operation ${a.stepUp}`}>step-up · {a.stepUp}</IntelBadge> : null}
              {a.transition?.typedKeyword ? <MonoCode title="Typed confirmation keyword">type {a.transition.typedKeyword}</MonoCode> : null}
              {a.note ? <span className="text-[11.5px] font-semibold text-slate-400">{a.note}</span> : null}
            </li>
          ))}
          {denied.map((a) => (
            <li key={a.id} data-execution-action={a.id} data-action-mode="denied" className="text-[12.5px] font-semibold text-slate-500">
              <IntelBadge tone={MODE_TONE.denied}>{a.label} · not available to your seat</IntelBadge>
              <span className="ml-2 text-[11.5px] text-slate-400">
                {a.requires ?? "Requires: Platform Admin"}. {a.note}
              </span>
            </li>
          ))}
          {refused.map((a) => (
            <li key={a.id} data-execution-action={a.id} data-action-mode="refused" className="text-[12.5px] font-semibold text-slate-500">
              <IntelBadge tone={MODE_TONE.refused}>{a.label} · refused now</IntelBadge>
              <span className="ml-2 text-[11.5px] text-slate-400">
                {a.reason ?? a.note}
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
          <h3 className="mt-4 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Release process (not console operations)</h3>
          <ul className="mt-1.5 space-y-2" aria-label="Release-process entries">
            {release.map((a) => (
              <li key={a.id} data-execution-action={a.id} data-action-mode="release" className="text-[12.5px] font-semibold text-slate-600">
                <IntelBadge tone={MODE_TONE.release}>{a.label}</IntelBadge>
                {a.serviceCapability ? <MonoCode className="ml-1.5">{a.serviceCapability}</MonoCode> : null}
                {a.note ? <p className="mt-0.5 text-[11.5px] text-slate-400">{a.note}</p> : null}
                {a.command ? <CommandBlock command={a.command} runbook={a.runbook} label={`${a.label} entry`} /> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {/* CLI-only entries */}
      <h3 className="mt-4 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Operator CLI (exact commands — never proxied here)</h3>
      <ul className="mt-1.5 space-y-2" aria-label="Operator CLI entries">
        {cli.map((a) => (
          <li key={a.id} data-execution-action={a.id} data-action-mode="cli" className="text-[12.5px] font-semibold text-slate-600">
            <span className="font-bold text-ink">{a.label}</span>
            {a.reason ? <span className="ml-1 text-slate-400">— {a.reason}</span> : null}
            {a.note ? <p className="mt-0.5 text-[11.5px] text-slate-400">{a.note}</p> : null}
            {a.command ? <CommandBlock command={a.command} runbook={a.runbook} label={`${a.label} command`} /> : null}
          </li>
        ))}
      </ul>

      {/* Human decisions */}
      {human.length ? (
        <>
          <h3 className="mt-4 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Human decisions (never signed by this console)</h3>
          <ul className="mt-1.5 space-y-1.5" aria-label="Human decisions">
            {human.map((a) => (
              <li key={a.id} data-execution-action={a.id} data-action-mode="human" className="text-[12.5px] font-semibold text-slate-600">
                <IntelBadge tone={MODE_TONE.human}>{a.label}</IntelBadge>
                <span className="ml-2 text-[11.5px] text-slate-400">
                  {a.requires ?? (a.serviceCapability ? `capability ${a.serviceCapability}` : "")}
                  {a.reason ? ` — ${a.reason}` : ""}
                  {a.runbook ? (
                    <>
                      {" "}
                      · runbook <MonoCode>{a.runbook}</MonoCode>
                    </>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <p className="mt-4 border-t border-plane-100 pt-2 text-[11px] font-semibold text-slate-400">
        Secrets are named, never displayed or pasted: the CLI resolves them from the existing secret system by NAME. Console decisions travel as a
        signed human delegation minted by the BFF for exactly one operation (C02); the kill switch, promote and rollback stay on the workload
        surface.
      </p>
    </section>
  );
}
