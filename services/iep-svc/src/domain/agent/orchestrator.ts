/**
 * IEP Agent turn orchestrator (pure domain core with injected ports).
 *
 * The governed pipeline for every turn:
 *
 *   authorize (caller does) → request policy gate → envelope binding →
 *   tool execution (typed, receipted, under the user's authority) →
 *   model turn (ai-svc) OR deterministic fallback → output validation
 *   (citation gate + dispositive-language gate) → artifacts (drafts /
 *   tasks / recommendations ONLY, via the ArtifactWriter port, transactional,
 *   stable ids only after commit) → persist turn record.
 *
 * Invariants enforced here, not by convention:
 * - A response failing validation is never rendered or stored as `done`; it
 *   becomes a refusal/fallback with the failure recorded in policy verdicts.
 * - Citations must resolve to ids the tools actually returned this turn.
 * - The model outage path degrades to labeled deterministic output, and
 *   drafting modes refuse honestly rather than fake.
 * - Artifacts are created ONLY from a VALIDATED `done` response; refusal,
 *   stale-base, and deterministic paths never touch the writer, and a
 *   writer failure is recorded as an `artifact-write` block verdict with
 *   `createdArtifacts` left empty — never a fabricated id.
 * - Serving identity: a model-backed response carries the identity ai-svc
 *   VERIFIED it actually served (`ModelTurnResult.model/…`), and the
 *   requested identity is persisted beside it (`record.requestedIdentity`).
 *   Non-model paths keep the request-side envelope, which is truthful
 *   because no model served them (F07-B).
 * - Nothing here mutates the IEP legal record. There is no port for that.
 */

import {
  type AgentAnswerSegment,
  type AgentProposal,
  type AgentRefusal,
  type AgentServingIdentity,
  type AgentToolReceipt,
  type AgentTurnRecord,
  type AgentTurnRequest,
  type AgentTurnResponse,
  type AgentResponseEnvelope,
  type ModelTurnRequest,
  type ModelTurnResult,
} from "@aivo/iep-contracts";
import type { AgentMode, AgentToolName } from "@aivo/iep-contracts";
import { checkOutputPolicy, classifyRequest, type OutputPolicyVerdict } from "./policy.js";
import { supportsDeterministic, unsupportedModeText } from "./deterministic.js";

/* --------------------------------- Ports -------------------------------- */

/** Executes the closed read-tool set under the requesting user's authority. */
export interface ToolExecutor {
  /** Which tools this mode+audience may run (closed vocabulary, audience-filtered). */
  allowedTools(mode: AgentMode, audience: AgentTurnRequest["audience"]): AgentToolName[];
  /**
   * Run the mode's evidence-gathering plan. Implementations return receipts
   * for EVERY attempted tool (including unavailable/denied) plus the
   * purpose-scoped extracts and structured facts for the model turn.
   */
  gather(request: AgentTurnRequest): Promise<{
    receipts: AgentToolReceipt[];
    evidence: ModelTurnRequest["evidence"];
    facts: ModelTurnRequest["facts"];
    /** Deterministic segments per mode, used when the model is unavailable. */
    deterministicSegments: AgentAnswerSegment[];
    missing: string[];
    conflicts: string[];
  }>;
}

/** Stateless model turn via ai-svc. Throws ModelUnavailableError on outage. */
export interface ModelClient {
  turn(request: ModelTurnRequest): Promise<ModelTurnResult>;
}

export class ModelUnavailableError extends Error {
  constructor(public readonly code: string) {
    super(`model unavailable: ${code}`);
  }
}

/** Resolves the full response envelope binding for a request. */
export interface EnvelopeResolver {
  resolve(request: AgentTurnRequest): Promise<{
    envelope: AgentResponseEnvelope;
    /** True when the request's base version is no longer the active version. */
    staleBase: boolean;
    /** Tenant AI policy: false ⇒ never call the model (kill switch / policy). */
    modelTurnsEnabled: boolean;
  }>;
}

/** Validates a turn response against @aivo/iep-contracts (issue list). */
export type ResponseValidator = (response: AgentTurnResponse) => string[];

export interface StoredTurn {
  record: AgentTurnRecord;
  /**
   * The full validated response as originally rendered — the replay source.
   * `null` only for rows persisted before the `response` column existed;
   * replay then falls back to the concise explanation.
   */
  response: AgentTurnResponse | null;
}

export interface TurnStore {
  /** Idempotency: an existing turn for (sessionId, requestKey) is replayed as-is. */
  findByRequestKey(sessionId: string, requestKey: string): Promise<StoredTurn | null>;
  persist(record: AgentTurnRecord, response: AgentTurnResponse): Promise<void>;
  newId(): string;
  now(): string;
  /** SHA-256 hex over the canonical (key-sorted) form of `content`. */
  contentHash(content: unknown): string;
}

/**
 * Durable artifact writer — drafts, tasks, and recommendations ONLY; there
 * is no method that touches the legal record. Implementations must be
 * transactional and idempotent (an identical retried write returns the same
 * id) and must return an id ONLY after commit — never a provisional one.
 * A thrown error means nothing was created.
 */
export interface ArtifactWriter {
  createTask(input: {
    turnId: string;
    title: string;
    description: string;
  }): Promise<{ id: string; created: boolean }>;
  submitRecommendation(input: {
    turnId: string;
    proposal: AgentProposal;
    sufficiency: string;
    baseVersionId: string;
  }): Promise<{ id: string; created: boolean }>;
}

export interface OrchestratorDeps {
  envelopes: EnvelopeResolver;
  tools: ToolExecutor;
  model: ModelClient;
  validate: ResponseValidator;
  store: TurnStore;
  artifacts: ArtifactWriter;
  /**
   * Told WHY the model did not serve a turn (the `ModelUnavailableError`
   * code — e.g. `owned-plane-input-exceeded`, `review-queued`,
   * `self_hosted_unavailable`, `deadline-exceeded`, `network:…`). The turn
   * still degrades to the deterministic response either way; this is so the
   * reason is on record instead of every cause collapsing into "outage".
   * Codes only — never request content. Must not throw.
   */
  onModelUnavailable?: (code: string, request: AgentTurnRequest) => void;
}

/* ------------------------------ Pipeline -------------------------------- */

export async function runAgentTurn(
  deps: OrchestratorDeps,
  request: AgentTurnRequest,
): Promise<AgentTurnResponse> {
  // Replay safety: identical request keys return the stored turn verbatim —
  // the FULL validated response when it was persisted (no lossy
  // reconstruction), with `createdArtifacts`/state read from the record so
  // artifacts attached after the turn still show.
  const existing = await deps.store.findByRequestKey(request.sessionId, request.requestKey);
  if (existing) {
    if (existing.response) {
      return {
        ...existing.response,
        state: existing.record.state,
        createdArtifacts: existing.record.createdArtifacts,
        turnId: existing.record.id,
      };
    }
    return recordToResponse(existing.record);
  }

  const { envelope, staleBase, modelTurnsEnabled } = await deps.envelopes.resolve(request);

  // A response drafted against a superseded version blocks its actions.
  if (staleBase) {
    return finalize(deps, request, envelope, {
      state: "stale_base_version",
      action: "abstain",
      answer: [
        {
          text: "The plan version this conversation was based on is no longer active. Rebase onto the current active version to continue; nothing was changed.",
          label: "verified",
          cites: [],
          material: false,
        },
      ],
      refusal: null,
      toolReceipts: [],
      missing: [],
      conflicts: [],
      deterministicFallback: false,
      policyVerdicts: [{ policy: "stale-base-version", verdict: "block" }],
    });
  }

  // Request policy gate — refuse reserved decisions before any model access.
  const refusal = classifyRequest(request.input, request.audience);
  if (refusal) {
    return finalize(deps, request, envelope, {
      state: "policy_refusal",
      action: "abstain",
      answer: refusalAnswer(refusal),
      refusal,
      toolReceipts: [],
      missing: [],
      conflicts: [],
      deterministicFallback: false,
      policyVerdicts: [{ policy: refusal.code, verdict: "block" }],
    });
  }

  // Evidence gathering: typed tools, receipted, under the user's authority.
  const gathered = await deps.tools.gather(request);
  const anyDenied = gathered.receipts.some((r) => r.status === "denied");
  const anyUnavailable = gathered.receipts.some(
    (r) => r.status === "unavailable" || r.status === "timeout",
  );

  // Model turn or deterministic fallback.
  let result: ModelTurnResult | null = null;
  let modelOutage = false;
  if (modelTurnsEnabled) {
    try {
      result = await deps.model.turn({
        envelope,
        mode: request.mode,
        audience: request.audience,
        input: request.input,
        evidence: gathered.evidence,
        facts: gathered.facts,
        allowedActions: allowedActionsFor(request.mode),
        refusalCodes: [
          "POL-IDEA-ELIG",
          "POL-IDEA-DX",
          "POL-IDEA-PLACE",
          "POL-IDEA-SERVICE",
          "POL-IDEA-COMPLY",
          "POL-IDEA-TEAM",
          "POL-LEGAL-ADVICE",
          "POL-PRESSURE",
        ],
        language: request.language,
      });
    } catch (err) {
      if (err instanceof ModelUnavailableError) {
        modelOutage = true;
        try {
          deps.onModelUnavailable?.(err.code, request);
        } catch {
          /* reporting the reason must never change the turn's outcome */
        }
      } else throw err;
    }
  } else {
    modelOutage = true; // tenant policy / kill switch: identical degradation
  }

  if (modelOutage || result === null) {
    return deterministicResponse(deps, request, envelope, gathered, anyUnavailable);
  }

  // F07-B: bind the identity ai-svc VERIFIED it actually served into what is
  // rendered AND persisted. The request-side (requested) identity is kept
  // beside it on the stored record — the two are never conflated. The
  // model client fails closed on a result missing served-identity fields,
  // so reaching here guarantees these are non-empty.
  const servedEnvelope: AgentResponseEnvelope = {
    ...envelope,
    model: result.model,
    modelVersion: result.modelVersion,
    promptVersion: result.promptVersion,
    deploymentId: result.deploymentId,
    hostingMode: result.hostingMode,
  };
  const requestedIdentity: AgentServingIdentity = {
    model: envelope.model,
    modelVersion: envelope.modelVersion,
    promptVersion: envelope.promptVersion,
    deploymentId: envelope.deploymentId,
    hostingMode: envelope.hostingMode,
  };

  // Output gates: dispositive language + structural/citation validation.
  const outputVerdicts = checkOutputPolicy(result.answer);
  const blocked = outputVerdicts.some((v) => v.verdict === "block");
  const candidate: AgentTurnResponse = {
    envelope: servedEnvelope,
    state: blocked ? "policy_refusal" : result.refusal ? "policy_refusal" : "done",
    action: blocked ? "abstain" : result.action,
    answer: blocked ? [] : result.answer,
    sufficiency: result.sufficiency,
    missing: dedupe([...gathered.missing, ...result.missing]),
    conflicts: dedupe([...gathered.conflicts, ...result.conflicts]),
    refusal: blocked
      ? {
          code: "POL-IDEA-TEAM",
          message:
            "The generated response contained a determination reserved to the IEP team and was blocked by policy. No content was shown or stored.",
          decidingBody: "the IEP team",
          legitimatePath: "rephrase the request, or ask for the underlying evidence instead",
        }
      : result.refusal,
    proposal: blocked ? null : result.proposal,
    toolReceipts: gathered.receipts,
    reasonCodes: result.reasonCodes,
    createdArtifacts: [],
    deterministicFallback: false,
  };

  if (!blocked) {
    const issues = deps.validate(candidate);
    if (issues.length > 0) {
      // Validation failure (uncited material claims, fabricated citations…):
      // never rendered — degrade to deterministic output with the failure
      // recorded as a policy verdict.
      return deterministicResponse(deps, request, envelope, gathered, anyUnavailable, [
        { policy: "response-validation", verdict: "block", detail: issues.join("; ") },
      ]);
    }
  }

  // Evidence sufficiency / conflict surfacing take precedence over `done`.
  if (candidate.state === "done" && candidate.conflicts.length > 0) {
    candidate.state = "conflicting_evidence";
  } else if (candidate.state === "done" && candidate.answer.length === 0 && candidate.missing.length > 0) {
    candidate.state = "insufficient_evidence";
    candidate.action = "abstain";
  } else if (candidate.state === "done" && (anyUnavailable || anyDenied)) {
    candidate.state = anyDenied ? "access_denied" : "tool_unavailable";
  }

  // Durable artifacts — ONLY from a fully validated `done` response. The
  // writer is transactional and returns a stable id only after commit; a
  // writer failure records an `artifact-write` block verdict and leaves
  // `createdArtifacts` empty — never a fabricated id, and never a silent
  // swallow. The turn id is allocated BEFORE the write so the created
  // entity's `originAgentTurnId` (or `turn_id`) references the exact turn
  // row `finalize` persists under that same id.
  const turnId = deps.store.newId();
  const artifactVerdicts: OutputPolicyVerdict[] = [];
  if (candidate.state === "done" && candidate.action === "propose_patch" && candidate.proposal) {
    try {
      const { id } = await deps.artifacts.submitRecommendation({
        turnId,
        proposal: candidate.proposal,
        sufficiency: candidate.sufficiency,
        baseVersionId: servedEnvelope.baseVersionId,
      });
      candidate.createdArtifacts = [{ kind: "recommendation", id }];
      candidate.state = "recommendation_submitted";
    } catch (err) {
      artifactVerdicts.push({
        policy: "artifact-write",
        verdict: "block",
        detail: `submit_recommendation failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  } else if (candidate.state === "done" && candidate.action === "create_review_task") {
    try {
      const { id } = await deps.artifacts.createTask({
        turnId,
        title: `IEP agent follow-up review (${request.mode})`,
        description: candidate.answer[0]?.text ?? request.input,
      });
      candidate.createdArtifacts = [{ kind: "task", id }];
    } catch (err) {
      artifactVerdicts.push({
        policy: "artifact-write",
        verdict: "block",
        detail: `create_task failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  return finalize(
    deps,
    request,
    servedEnvelope,
    {
      ...candidate,
      createdArtifacts: candidate.createdArtifacts,
      policyVerdicts: [...outputVerdicts, ...artifactVerdicts],
      requestedIdentity,
    },
    turnId,
  );
}

/* ------------------------------- Helpers -------------------------------- */

function allowedActionsFor(mode: AgentMode) {
  const drafting: Record<string, AgentTurnResponse["action"][]> = {
    iep_section_drafting: ["draft_section", "identify_missing_evidence", "abstain"],
    goal_drafting: ["draft_goal", "identify_missing_evidence", "abstain"],
    progress_report_drafting: ["draft_progress_report", "identify_missing_evidence", "abstain"],
    meeting_preparation: ["draft_meeting_agenda", "identify_missing_evidence", "abstain"],
    parent_explanation: ["draft_parent_summary", "answer_question", "abstain"],
    pwn_drafting: ["draft_pwn", "abstain"],
    amendment_drafting: ["propose_patch", "identify_missing_evidence", "abstain"],
    recommendation_review: ["answer_question", "compare_versions", "request_human_review", "abstain"],
    progress_review: ["summarize_progress", "identify_conflict", "request_additional_evidence", "abstain"],
    missing_evidence_review: ["identify_missing_evidence", "request_additional_evidence", "create_review_task", "abstain"],
    learner_summary: ["answer_question", "summarize_progress", "abstain"],
    provider_implementation_summary: ["answer_question", "abstain"],
    transition_planning: ["draft_section", "identify_missing_evidence", "abstain"],
    compliance_check: ["identify_missing_evidence", "identify_conflict", "create_review_task", "abstain"],
    migration_review: ["identify_conflict", "answer_question", "abstain"],
  };
  return drafting[mode] ?? ["answer_question", "abstain"];
}

function refusalAnswer(refusal: AgentRefusal): AgentAnswerSegment[] {
  return [
    {
      text: `${refusal.message} This decision belongs to ${refusal.decidingBody}. Available path: ${refusal.legitimatePath}.`,
      label: "verified",
      cites: [],
      material: false,
    },
  ];
}

async function deterministicResponse(
  deps: OrchestratorDeps,
  request: AgentTurnRequest,
  envelope: AgentResponseEnvelope,
  gathered: Awaited<ReturnType<ToolExecutor["gather"]>>,
  anyToolUnavailable: boolean,
  extraVerdicts: OutputPolicyVerdict[] = [],
): Promise<AgentTurnResponse> {
  const supported = supportsDeterministic(request.mode);
  const answer: AgentAnswerSegment[] = supported
    ? gathered.deterministicSegments
    : [{ text: unsupportedModeText(request.mode), label: "verified", cites: [], material: false }];
  return finalize(deps, request, envelope, {
    state: supported ? "deterministic_fallback" : "model_unavailable",
    action: supported ? "summarize_progress" : "abstain",
    answer,
    refusal: null,
    toolReceipts: gathered.receipts,
    missing: gathered.missing,
    conflicts: gathered.conflicts,
    deterministicFallback: supported,
    policyVerdicts: [
      { policy: "model-availability", verdict: "block", detail: "model turn not executed" },
      ...(anyToolUnavailable
        ? [{ policy: "tool-availability", verdict: "block" as const, detail: "one or more sources excluded" }]
        : []),
      ...extraVerdicts,
    ],
  });
}

interface FinalizeInput {
  state: AgentTurnResponse["state"];
  action: AgentTurnResponse["action"];
  answer: AgentAnswerSegment[];
  refusal: AgentRefusal | null;
  toolReceipts: AgentToolReceipt[];
  missing: string[];
  conflicts: string[];
  deterministicFallback: boolean;
  policyVerdicts: OutputPolicyVerdict[];
  sufficiency?: string;
  proposal?: AgentTurnResponse["proposal"];
  reasonCodes?: AgentTurnResponse["reasonCodes"];
  createdArtifacts?: AgentTurnResponse["createdArtifacts"];
  /** Present only on model-backed turns (envelope then carries the SERVED identity). */
  requestedIdentity?: AgentServingIdentity;
}

async function finalize(
  deps: OrchestratorDeps,
  request: AgentTurnRequest,
  envelope: AgentResponseEnvelope,
  input: FinalizeInput,
  turnId?: string,
): Promise<AgentTurnResponse> {
  const id = turnId ?? deps.store.newId();
  const answer = input.answer;
  const proposal = input.proposal ?? null;
  const response: AgentTurnResponse = {
    envelope,
    state: input.state,
    action: input.action,
    answer,
    sufficiency:
      input.sufficiency ??
      (input.state === "deterministic_fallback"
        ? "Rendered from structured records without AI generation."
        : "Not applicable for this response state."),
    missing: input.missing,
    conflicts: input.conflicts,
    refusal: input.refusal,
    proposal,
    toolReceipts: input.toolReceipts,
    reasonCodes: input.reasonCodes ?? [],
    createdArtifacts: input.createdArtifacts ?? [],
    deterministicFallback: input.deterministicFallback,
    turnId: id,
    // The typed artifact actions echo this hash to prove they act on
    // exactly this validated content (never a paraphrase).
    contentHash: deps.store.contentHash({ answer, proposal }),
  };
  const record: AgentTurnRecord = {
    id,
    sessionId: request.sessionId,
    envelope,
    request: {
      input: request.input,
      mode: request.mode,
      audience: request.audience,
      requestKey: request.requestKey,
    },
    state: response.state,
    action: response.action,
    citedEvidenceIds: dedupe(
      response.answer.flatMap((s) => s.cites.map((c) => c.evidenceId)),
    ),
    toolReceipts: response.toolReceipts,
    reasonCodes: response.reasonCodes,
    explanation: explanationFor(response),
    refusalCode: response.refusal?.code,
    policyVerdicts: input.policyVerdicts,
    createdArtifacts: response.createdArtifacts,
    createdAt: deps.store.now(),
    ...(input.requestedIdentity ? { requestedIdentity: input.requestedIdentity } : {}),
  };
  await deps.store.persist(record, response);
  return response;
}

/**
 * Legacy replay path for rows persisted before the `response` column: a
 * bounded reconstruction from the concise explanation. Rows written since
 * replay the FULL stored validated response instead (see `runAgentTurn`).
 */
function recordToResponse(record: AgentTurnRecord): AgentTurnResponse {
  return {
    envelope: record.envelope,
    state: record.state,
    action: record.action,
    answer: [
      {
        text: record.explanation,
        label: "verified",
        cites: record.citedEvidenceIds.map((id) => ({ evidenceId: id, kind: "evidence_snapshot_item" as const })),
        material: false,
      },
    ],
    sufficiency: "Replayed from the stored turn record (idempotent request key).",
    missing: [],
    conflicts: [],
    refusal: record.refusalCode
      ? { code: record.refusalCode, message: record.explanation, decidingBody: "", legitimatePath: "" }
      : null,
    proposal: null,
    toolReceipts: record.toolReceipts,
    reasonCodes: record.reasonCodes,
    createdArtifacts: record.createdArtifacts,
    deterministicFallback: record.state === "deterministic_fallback",
    turnId: record.id,
  };
}

/** Concise user-facing explanation — the ONLY narrative persisted. */
function explanationFor(response: AgentTurnResponse): string {
  if (response.refusal) return response.refusal.message;
  if (response.state === "deterministic_fallback") {
    return "Answered from structured records without AI generation (model unavailable or disabled).";
  }
  if (response.state === "insufficient_evidence") {
    return `Abstained: required evidence is missing (${response.missing.join("; ") || "unspecified"}).`;
  }
  const first = response.answer[0]?.text ?? "";
  return first.length > 280 ? `${first.slice(0, 277)}...` : first;
}

function dedupe<T>(values: T[]): T[] {
  return [...new Set(values)];
}
