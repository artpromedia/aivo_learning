/**
 * Wave E (S9) — the Tutor Agent Orchestrator.
 *
 * tutor-svc owns the agent session: it holds state between stateless
 * turns (token envelope, degradation-ladder rung, turn seq — persisted in
 * `tutor_sessions.agent_state`), executes the read tools the model may
 * request, and validates every proposed action against the
 * `SessionMachine.proposeTransition` guard before anything reaches a
 * learner. ai-svc (`/api/ai/tutor-agent/turn`) owns only the model turn.
 *
 * Layered guarantees (each independent of the others):
 *   1. ai-svc validates the reply protocol + quality-gates learner text.
 *   2. This orchestrator restricts `allowed_actions` to the tutor's
 *      per-functioning-level `actionPolicy` and `allowed_tools` to the
 *      executable subset of the tutor's declared `toolset`.
 *   3. The SessionMachine mirror rejects structurally illegal moves
 *      (acting on a complete session, re-opening instruction during the
 *      celebration wind-down, free-text `say` below the floor).
 *   4. The AgentLadder drops a struggling session toward deterministic
 *      mode — agentic is never load-bearing.
 *
 * Every turn — accepted, rejected, fallback, or rung-skipped — appends a
 * `tutor_decision_traces` row so the session's reasoning replays in order.
 */
import { SessionMachine } from "@aivo/stage-runtime";
import type { Beat, FunctioningLevel } from "@aivo/stage-ui";
import {
  AgentLadder,
  type AgentRung,
  type LadderSnapshot,
  type RungDrop,
} from "@aivo/tutor-runtime";
import type {
  AgentActionKind,
  AgentToolId,
  TutorDefinition,
  TutorFunctioningLevel,
} from "@aivo/tutor-sdk";
import { createLogger, recordAgentRungDrop, recordAgentTurn } from "@aivo/observability";
import { createHash } from "node:crypto";
import {
  DEFAULT_DECISION_LEASE_MS,
  effectIdentityKey,
  isAmbiguousExternalResult,
  type AppliedEffect,
  type BaseAgentStore,
  type DecisionRecordStore,
  type EffectApplyResult,
} from "./decision-store.js";
import { DOMAIN_TOOL_SCHEMAS } from "./tools.js";
import { WRITE_TOOL_SCHEMAS } from "./write-tools.js";
import { MEMORY_TOP_K, REMEMBER_TOOL_SCHEMA, renderMemoryContext } from "./memory.js";
import { renderSelPhraseBankBlock } from "./sel-phrase-bank.js";
import { deriveRung, guardChildReply, VALIDATOR_VERSION } from "../lib/answer-withholding.js";
import { checkReplyLanguage, responseLanguageField } from "../lib/response-language.js";
import type { SupportedLocale } from "@aivo/i18n-contract";
import { CATALOGUE_BREAK_PREVIEW_NOTE } from "../lib/curriculum-context.js";
import {
  normalizeTeachingAct,
  teachingContractReceiptView,
  type TeachingActRecord,
  type TeachingContract,
  type TeachingContractChange,
} from "@aivo/aivo-intelligence-contracts";
import {
  applyRequiredFloorToBrain,
  contractForTurn,
  parseSessionTeaching,
  sessionTeachingRefusalBody,
  type SessionTeaching,
  type SessionTeachingResolution,
} from "../lib/teaching-contract.js";

const logger = createLogger("tutor-svc.agent");

// ── Wire contracts ──────────────────────────────────────────────────────────

/** Beat kinds the web lesson player reports (see lesson-player.tsx). */
export type LessonBeatKind =
  | "welcome"
  | "goal"
  | "story"
  | "micro"
  | "example"
  | "guided"
  | "check"
  | "celebrate"
  | "progress"
  | "next";

/**
 * One observation from the lesson player: the learner just answered.
 *
 * The position, prompt and response are what the client saw and said. The
 * verdict block (`isCorrect` through `recentMissStreak`) is SERVER-derived:
 * the route resolves the client's scoring receipt against the lesson-shell
 * event log (lib/receipt-observation.ts) and fills these in; a body that
 * carries them is refused before the orchestrator runs (A06 / C04). The
 * answer key never rides on this shape.
 */
export interface LessonObservation {
  beatIndex: number;
  totalBeats: number;
  beatKind: "guided" | "check";
  /** Full beat-kind sequence so the machine mirror is structurally honest. */
  beatKinds: LessonBeatKind[];
  prompt: string;
  learnerResponse: string;
  /** Server verdict for the step (the `:verdict` lesson-shell event). */
  isCorrect: boolean;
  /** Submissions the shell recorded for this step. */
  attemptsOnBeat?: number;
  /** Hints the learner requested on this step. */
  hintsUsed?: number;
  /** Scaffolds the support ladder applied on this step. */
  scaffoldsUsed?: number;
  /** Consecutive non-correct verdicts up to and including this one. */
  recentMissStreak?: number;
  secondsOnBeat?: number;
  skillId?: string;
  /** Wave E (S10): the learner showed frustration this beat (e.g. opened
   *  the break screen mid-item). Triggers a fresh snapshot re-fetch. */
  frustrationEvent?: boolean;
}

/** The scoring receipt a turn consumed: names the verdict row, never the
 *  verdict. One receipt drives at most one decision (see `runTurn`). */
export interface TurnReceipt {
  source: "lesson_shell_step";
  eventId: string;
}

/**
 * Red-team G07: the voice recording for THIS turn, resolved by the route
 * from the request the authenticated learner sent — never from model tool
 * arguments. Carries the capture identifiers the live ASR contract
 * (speech-eval-svc → ai-svc transcription) requires.
 */
export interface VoiceCaptureContext {
  audioBase64: string;
  mimeType?: string;
  sessionId: string;
  turnId: string;
  captureGeneration: string;
}

/** Receipt ids remembered per session for replay detection. */
export const MAX_CONSUMED_RECEIPTS = 200;

/** Persisted between turns in `tutor_sessions.agent_state`. */
export interface AgentSessionState {
  seq: number;
  envelope: { limit: number; used: number };
  ladder: LadderSnapshot;
  tutorKey: string;
  negotiatedLevel: TutorFunctioningLevel;
  deliveryLevel: string;
  lessonRunId: string | null;
  /** Wave E (S11): per-session write-tool usage (caps enforced here). */
  writes: { evidence: number; proposals: number; memories: number };
  /** Wave E (S12): consent facts recorded at open (BFF-guarded). Memory
   *  reads/writes are refused without ai_personalization. */
  consent: { aiPersonalization: boolean };
  /** A06: verdict event ids already turned into a decision (newest last,
   *  bounded to MAX_CONSUMED_RECEIPTS). Absent on states persisted before
   *  the field existed; `parseAgentState` defaults it. */
  consumedReceipts?: string[];
  /**
   * The session's `teaching-contract/1` with the authority it was built
   * under and the approved required supports. Resolved at open and
   * re-resolved before every NEW turn. Absent on sessions opened before the
   * field existed (the next turn resolves one) and null when no contract
   * could be built — those turns run on the legacy fields, labelled so.
   */
  teaching?: SessionTeaching | null;
}

/** The validated agent action, as returned by ai-svc (snake_case wire). */
export type AgentWireAction = { kind: AgentActionKind } & Record<string, unknown>;

/** ai-svc `/api/ai/tutor-agent/turn` response (TurnResult). */
export interface AiTurnResult {
  kind: "action" | "tool_request" | "fallback";
  action?: AgentWireAction | null;
  tool_calls?: Array<{ name: string; arguments: Record<string, unknown> }> | null;
  rationale?: string;
  fallback_reason?: string | null;
  usage?: { prompt_tokens?: number; completion_tokens?: number; model?: string };
  /** Honest serving receipt (ai-svc TurnServing). `aivo_self_hosted` only
   *  ever arrives with the gateway's own artifact attribution. */
  serving?: {
    mode?: string;
    model?: string;
    deployment_id?: string | null;
    artifact_digest?: string | null;
    serving_stage?: string | null;
    prompt_version?: string;
    /** True only for a fresh inference on a gateway-attributed owned artifact. */
    fresh_owned_inference?: boolean;
    cache_hit?: boolean;
    /** The ai-svc routing receipt for this turn (opaque id). */
    receipt_id?: string | null;
    /** Model outputs produced and rejected before this result. */
    rejected_attempts?: number;
    /** `teaching-contract/1` provenance and the output boundary's verdict. */
    teaching?: Record<string, unknown> | null;
  };
}

/** The decision as persisted on its `tutor_agent_decisions` record (C05):
 *  what a replay serves verbatim. */
export interface StoredTurnDecision {
  kind: "action" | "deterministic";
  /** Present only when kind === "action". */
  action: AgentWireAction | null;
  /** SessionMachine effect for an accepted action. */
  effect: "advance" | "insert_beat" | "non_structural" | "end" | null;
  /** Why the turn was deterministic (rung skip / fallback / guard reject). */
  reason: string | null;
  rung: AgentRung;
  seq: number;
  latencyMs: number;
  /** BX07: present when an accepted action carried learner-visible text and
   *  answer-withholding/1 judged it (outcome + version only, never codes). */
  answerWithholding?: { outcome: "pass" | "block"; version: typeof VALIDATOR_VERSION };
  /**
   * `teaching-act/1`: what this turn did, the scope it was composed from,
   * what served it and what the output boundary enforced. Persisted with
   * the decision, so a retried or duplicated delivery replays the SAME
   * record — one receipt per decision however often it is delivered. It
   * never confers teaching credit. Absent on decisions stored before it
   * existed.
   */
  teachingAct?: TeachingActRecord;
}

/** What the orchestrator returns to the BFF for one turn. */
export interface TurnDecision extends StoredTurnDecision {
  /**
   * C05: the stable id of the durable decision record for this receipt.
   * A retried or duplicated delivery of the same receipt returns the SAME
   * id with the SAME decision, so a client can apply a decision exactly
   * once however many times the response reaches it.
   */
  decisionId: string;
  /** True when this response replays a decision made earlier (by this or
   *  another agent session on the same authorized attempt). */
  replayed: boolean;
}

/**
 * C05: the explicit in-progress state — another delivery of this receipt
 * holds the decision claim and has not finished. Nothing to apply; the
 * client may retry after `retryAfterMs` and will then receive the replay.
 */
export interface TurnInProgress {
  kind: "in_progress";
  decisionId: string;
  seq: number;
  rung: AgentRung;
  retryAfterMs: number;
  latencyMs: number;
}

export type TurnResult = TurnDecision | TurnInProgress;

/**
 * A turn that was not decided. `refusal` is present when the governing
 * authority refused the turn (withdrawn or unreadable profile, or a required
 * support that cannot be delivered): the typed, learner-safe body the route
 * answers with. Nothing was sent to a model and the learner's answer is
 * preserved.
 */
export interface TurnError {
  error: string;
  status: 403 | 404 | 409 | 503;
  refusal?: ReturnType<typeof sessionTeachingRefusalBody>;
}

/** C05: per-turn effect-identity context (see `AgentOrchestrator.runEffect`). */
interface EffectContext {
  decisionId: string;
  /** The decision claim this turn holds (effects are re-takeable by the
   *  claim's current holder, see decision-store `beginEffect`). */
  claimToken: string;
  attemptId: string;
  receiptEventId: string;
  leaseMs: number;
  /** Next call position PER TOOL (0-based ordinal of this tool's effectful
   *  calls this turn). Keyed per tool so a recovered turn whose model
   *  re-orders its calls still meets the identity the crashed run used. */
  next: Record<string, number>;
  /** Effect keys already counted against `agent_state.writes` for this
   *  turn: the crashed run's `done` rows a recovered claim seeded, and
   *  every call this run counted. A replayed identity is never counted
   *  twice; a genuinely new identity always is. */
  counted: Set<string>;
  /** Fix round 3: set when the ledger refused an effect because this
   *  worker no longer holds the decision claim (its lease was recovered).
   *  The tool loop stops at once and the turn reports in-progress without
   *  another model call or effect. */
  claimLost: boolean;
}

/**
 * Which per-session write counter one effect result counts against — ONE
 * rule for the live call and for a recovered claim's ledger seed. A
 * validation error costs nothing; a memory or proposal counts only when
 * the writer reports it landed.
 */
function countsAsWrite(
  tool: string,
  result: Record<string, unknown>,
): "evidence" | "proposals" | "memories" | null {
  if (result.error) return null;
  if (tool === "file_evidence") return "evidence";
  if (tool === "propose_recommendation" && result.proposed === true) return "proposals";
  if (tool === MEMORY_TOOL && result.remembered === true) return "memories";
  return null;
}

// ── Dependencies (injectable so the loop is unit-testable) ──────────────────

export interface AgentSessionRow {
  id: string;
  tenantId: string;
  learnerId: string;
  tutorSku: string;
  sessionType: string | null;
  functioningLevel: string | null;
  brainContext: Record<string, unknown> | null;
  agentState: AgentSessionState | null;
  completedAt: Date | null;
}

export interface DecisionTraceInput {
  tenantId: string;
  sessionId: string;
  learnerId: string;
  tutorKey: string;
  seq: number;
  observationDigest: string;
  action: AgentWireAction | null;
  rationale: string;
  decision: string;
  rung: AgentRung;
  latencyMs: number;
  /** All-Tutors program: exact version/serving bindings for the turn
   *  (TutorAgentTurnEnvelope). Populated on every new trace. */
  profileVersion?: string;
  policyVersion?: string;
  promptVersion?: string;
  modelId?: string;
  servingMode?: string;
  fallbackReason?: string;
  deploymentId?: string;
  artifactDigest?: string;
  correlationId?: string;
}

/**
 * The orchestrator's persistence contract. `loadSession` / `saveAgentState`
 * / `insertTrace` are the historical surface; C05 adds the durable decision
 * record (atomic receipt claim with a bounded lease, locked finalize) and
 * the effect-identity ledger — see agent/decision-store.ts. Unit harnesses
 * wrap a plain three-method fake with `memoryDecisionStore`; the route
 * wires `makePgAgentStore`.
 */
export type AgentStore = BaseAgentStore & DecisionRecordStore;

export interface OrchestratorDeps {
  store: AgentStore;
  /** C05: how long one worker owns a claimed receipt before another may
   *  recover it (default AGENT_DECISION_LEASE_MS / 30s). */
  decisionLeaseMs?: number;
  /** POST to ai-svc /api/ai/tutor-agent/turn with X-Internal-Auth. */
  callAiTurn(payload: Record<string, unknown>): Promise<AiTurnResult>;
  /**
   * Re-resolve the governing authority and the required-support version for
   * a NEW turn (never for a replay: a settled receipt returns its stored
   * decision before this is consulted). Withdrawn or unreadable authority,
   * or a required support that cannot be delivered, is a typed refusal — no
   * model is called and the claim is released so the turn can be retried
   * once the cause is resolved. Optional so legacy tests run unchanged; the
   * route always wires it.
   */
  resolveTeachingAuthority?(args: {
    tenantId: string;
    learnerId: string;
    sessionId: string;
    tutorKey: string;
    held: SessionTeaching | null;
    responseLanguage?: string | null;
    offeredResponseModes?: readonly string[] | null;
  }): Promise<SessionTeachingResolution>;
  /** Read tools. Failures resolve to an error payload, never throw a turn. */
  fetchBrainContext(learnerId: string): Promise<Record<string, unknown>>;
  getCurriculumFocus(learnerId: string, subject: string): Promise<unknown | null>;
  /**
   * Wave E (S10): domain tool executor (read_math_work, score_pronunciation,
   * evaluate_science_answer, break_down_task → their backing services).
   * Failures resolve to `{ error }`. When absent, domain tools are not
   * offered to the model.
   */
  runDomainTool?(
    name: string,
    args: Record<string, unknown>,
    ctx: {
      learnerId: string;
      /** The session's verified tenant — forwarded by tools that call
       *  budget-attributed peers (speech-eval-svc → ai-svc). */
      tenantId?: string;
      observation: LessonObservation;
      /** Compact brain context (DAPE profile, grade band, language profile)
       *  so access-profile-aware tools never fabricate an access fact. */
      brain?: Record<string, unknown>;
      /** Red-team G07: the SERVER-resolved voice capture for this turn —
       *  score_pronunciation uses only this, never model-supplied audio. */
      voiceCapture?: VoiceCaptureContext;
      /** The learner's verified Bearer authorization for this request,
       *  forwarded so speech-eval-svc's governed ASR call can satisfy its
       *  live contract (x-aivo-learner-authorization). */
      learnerAuthorization?: string;
    },
  ): Promise<Record<string, unknown>>;
  /**
   * Wave E (S11): write-tool executor (file_evidence,
   * propose_recommendation → agent/write-tools.ts). When absent, write
   * tools are never offered. Per-session caps are enforced HERE (via
   * agent_state.writes), not in the executor.
   */
  runWriteTool?(
    name: string,
    args: Record<string, unknown>,
    ctx: {
      tenantId: string;
      sessionId: string;
      learnerId: string;
      tutorKey: string;
      observation: LessonObservation;
      /** C05: the server-issued identity of this call (bound to tenant,
       *  learner, authorized attempt, receipt, position and tool). The
       *  writer must refuse to apply it twice. */
      effectKey: string;
      /** C05 (fix round 3): the store's effect transaction handle (a
       *  drizzle `tx`) for a database writer — the row insert MUST go
       *  through it so it commits together with the fenced ledger
       *  completion and rolls back when the decision claim was lost.
       *  `null` for the external recommendation proposal. */
      effectTx: unknown;
    },
  ): Promise<Record<string, unknown>>;
  /** Wave E (S12): the `remember` executor. `allowedKinds` carries the
   *  tutor's declared memoryPolicy.kinds for the kind gate. */
  runMemoryTool?(
    args: Record<string, unknown>,
    ctx: {
      tenantId: string;
      sessionId: string;
      learnerId: string;
      tutorKey: string;
      allowedKinds: readonly string[];
      /** C05: the server-issued identity of this call (see runWriteTool). */
      effectKey: string;
      /** C05 (fix round 3): the effect transaction handle (see runWriteTool). */
      effectTx: unknown;
    },
  ): Promise<Record<string, unknown>>;
  /** Wave E (S12): top-k unexpired memory retrieval for the turn context. */
  retrieveMemories?(input: {
    tenantId: string;
    learnerId: string;
    tutorKey: string;
    k: number;
  }): Promise<Array<{ kind: string; content: string }>>;
  /**
   * A07: live per-turn resolution of ai_personalization consent against the
   * canonical ledger. When present, its result — not the value the session
   * opened with — decides whether memory is enabled this turn, so a
   * mid-session revocation blocks the next read/write. Absent (tests/legacy)
   * falls back to the session's stored consent.
   */
  resolveMemoryConsent?(input: {
    tenantId: string;
    learnerId: string;
  }): Promise<{ allowed: boolean; recordId?: string | null }>;
  /**
   * Spec 5: per-tool operator kill switch consult. When present, a tool the
   * operator disabled short-circuits to the returned `{ error }` payload —
   * EXACTLY the payload a failing tool produces — so the model takes the
   * existing honest alternate path. Null = tool not withheld. When absent,
   * no per-tool controls apply (tests, legacy wiring).
   */
  isToolWithheld?(tutorKey: string, toolId: string): Promise<{ error: string } | null>;
  onRungDrop?(sessionId: string, drop: RungDrop): void;
  now?(): number;
}

// ── Tunables ─────────────────────────────────────────────────────────────────

/** Per-session token envelope (matches the ai-svc default). */
export const SESSION_TOKEN_ENVELOPE = 8_000;
/** Tool roundtrips per turn — mirrors ai-svc MAX_TOOL_ROUNDTRIPS. */
export const MAX_TOOL_ROUNDTRIPS = 3;
/** ai-svc must answer within the gateway floor; the ladder handles slowness. */
export const ENVELOPE_FLOOR_TOKENS = 200;

/** The always-executable read belt (served in-process by this module). */
export const READ_TOOLS: ReadonlySet<AgentToolId> = new Set([
  "get_learner_snapshot",
  "get_skill_position",
  "get_curriculum_context",
] as AgentToolId[]);

/**
 * Domain tools (Wave E S10) — executable only when the orchestrator was
 * wired with a `runDomainTool` dep (the route wires the real adapters in
 * `agent/tools.ts`; tests inject fakes). A tutor may DECLARE these in its
 * toolset, but the model is offered only what this process can execute.
 */
export const DOMAIN_TOOLS: ReadonlySet<AgentToolId> = new Set([
  "read_math_work",
  "evaluate_science_answer",
  "score_pronunciation",
  "break_down_task",
  // All-Tutors Agentic Program — every canonical tutor carries at least
  // one domain tool with a real executor (agent/domain/*). Tools whose
  // backend is unavailable refuse honestly; none fabricate success.
  "analyze_writing",
  "inspect_historical_source",
  "run_code",
  "select_regulation_activity",
  "lookup_geography_fact",
  "analyze_rhythm_pattern",
  "adapt_movement_activity",
  "get_language_activity",
  "run_engineering_calc",
  "critique_artwork_composition",
] as AgentToolId[]);

/** Write tools (Wave E S11) — executable only with a runWriteTool dep. */
export const WRITE_TOOLS: ReadonlySet<AgentToolId> = new Set([
  "file_evidence",
  "propose_recommendation",
] as AgentToolId[]);

/** Per-session write caps (bounded agency — see agent/write-tools.ts). */
export const WRITE_CAPS = { evidence: 5, proposals: 1, memories: 2 } as const;
export type WriteCapCounter = keyof typeof WRITE_CAPS;
/** The one payload a capped write tool is refused with — by the gate in
 *  `executeTool` (counter as loaded) and by the commit-time fence in the
 *  decision store (counter as CURRENT under the session lock, fix round 4). */
export function capReachedRefusal(counter: WriteCapCounter): string {
  switch (counter) {
    case "evidence":
      return `evidence cap reached (${WRITE_CAPS.evidence}/session) — decide without filing more`;
    case "proposals":
      return `proposal cap reached (${WRITE_CAPS.proposals}/session)`;
    case "memories":
      return `memory cap reached (${WRITE_CAPS.memories}/session) — decide without writing more`;
  }
}

/** The memory tool id (Wave E S12) — offered only when the tutor's
 *  memoryPolicy allows it, a memory executor is wired, AND the session
 *  carries ai_personalization consent. */
export const MEMORY_TOOL: AgentToolId = "remember" as AgentToolId;

const TOOL_SCHEMAS: Record<string, { description: string; parameters: Record<string, unknown> }> = {
  get_learner_snapshot: {
    description:
      "Current learner profile: functioning level, grade band, mastery levels, preferred modality, accommodations.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  get_skill_position: {
    description:
      "Where the learner stands on the skill behind the current activity (mastery, streaks, attempts).",
    parameters: {
      type: "object",
      properties: { skill_id: { type: "string" } },
      additionalProperties: false,
    },
  },
  get_curriculum_context: {
    description:
      "The learner's active school-syllabus focus for this subject (topics, standards, keywords), when one exists.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
};

/**
 * Snapshot re-fetch triggers (S10): when the live session contradicts the
 * cached learner picture, refresh it BEFORE the model decides — pre-seeded
 * as a get_learner_snapshot tool result so no roundtrip is spent.
 */
export function shouldRefetchSnapshot(
  observation: LessonObservation,
  brain: Record<string, unknown>,
): boolean {
  if (observation.frustrationEvent) return true;
  if ((observation.recentMissStreak ?? 0) >= 2) return true;
  const processingMs = Number(
    (brain as { processing_speed_ms?: unknown }).processing_speed_ms ??
      (brain as { functioning_level_profile?: { processing_speed_ms?: unknown } })
        .functioning_level_profile?.processing_speed_ms,
  );
  if (
    Number.isFinite(processingMs) &&
    processingMs > 0 &&
    (observation.secondsOnBeat ?? 0) * 1000 > 2 * processingMs
  ) {
    return true;
  }
  return false;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

export function observationDigest(observation: LessonObservation): string {
  return createHash("sha256")
    .update(JSON.stringify(observation, Object.keys(observation).sort()))
    .digest("hex")
    .slice(0, 16);
}

export function initialAgentState(input: {
  tutorKey: string;
  negotiatedLevel: TutorFunctioningLevel;
  deliveryLevel: string;
  lessonRunId: string | null;
  /** S12: recorded at open; the BFF only opens behind the consent guard. */
  aiPersonalizationConsent?: boolean;
  /** The teaching contract resolved at open, when one could be built. */
  teaching?: SessionTeaching | null;
}): AgentSessionState {
  return {
    seq: 0,
    envelope: { limit: SESSION_TOKEN_ENVELOPE, used: 0 },
    ladder: { rung: "full", latencies: [], consecutiveFailures: 0 },
    tutorKey: input.tutorKey,
    negotiatedLevel: input.negotiatedLevel,
    deliveryLevel: input.deliveryLevel,
    lessonRunId: input.lessonRunId,
    writes: { evidence: 0, proposals: 0, memories: 0 },
    consent: { aiPersonalization: input.aiPersonalizationConsent ?? false },
    consumedReceipts: [],
    ...(input.teaching !== undefined ? { teaching: input.teaching } : {}),
  };
}

function parseAgentState(raw: unknown, fallbackTutorKey: string): AgentSessionState {
  const base = initialAgentState({
    tutorKey: fallbackTutorKey,
    negotiatedLevel: "STANDARD",
    deliveryLevel: "3",
    lessonRunId: null,
  });
  if (!raw || typeof raw !== "object") return base;
  const s = raw as Partial<AgentSessionState>;
  return {
    seq: typeof s.seq === "number" && s.seq >= 0 ? s.seq : base.seq,
    envelope:
      s.envelope && typeof s.envelope.limit === "number" && typeof s.envelope.used === "number"
        ? { limit: s.envelope.limit, used: Math.max(0, s.envelope.used) }
        : base.envelope,
    ladder: (s.ladder as LadderSnapshot) ?? base.ladder,
    tutorKey: typeof s.tutorKey === "string" && s.tutorKey ? s.tutorKey : base.tutorKey,
    negotiatedLevel: (s.negotiatedLevel as TutorFunctioningLevel) ?? base.negotiatedLevel,
    deliveryLevel: typeof s.deliveryLevel === "string" ? s.deliveryLevel : base.deliveryLevel,
    lessonRunId: typeof s.lessonRunId === "string" ? s.lessonRunId : null,
    writes:
      s.writes &&
      typeof s.writes.evidence === "number" &&
      typeof s.writes.proposals === "number"
        ? {
            evidence: Math.max(0, s.writes.evidence),
            proposals: Math.max(0, s.writes.proposals),
            memories: Math.max(0, typeof s.writes.memories === "number" ? s.writes.memories : 0),
          }
        : base.writes,
    consent: {
      aiPersonalization: s.consent?.aiPersonalization === true,
    },
    consumedReceipts: Array.isArray(s.consumedReceipts)
      ? s.consumedReceipts
          .filter((id): id is string => typeof id === "string" && id.length > 0)
          .slice(-MAX_CONSUMED_RECEIPTS)
      : [],
    // Re-validated on every load: a contract that no longer seals is dropped
    // (the next turn resolves a fresh one), never used as stored.
    ...(s.teaching !== undefined ? { teaching: parseSessionTeaching(s.teaching) } : {}),
  };
}

/** Lesson beat kind → stage Beat type for the SessionMachine mirror. */
function mirrorBeatType(kind: LessonBeatKind): Beat["type"] {
  switch (kind) {
    case "guided":
    case "check":
      return "interaction";
    case "micro":
    case "example":
      return "demonstration";
    case "celebrate":
    case "progress":
    case "next":
      return "celebration";
    default:
      return "narration";
  }
}

/**
 * Build a SessionMachine that mirrors the web lesson player's position so
 * `proposeTransition` enforces the same structural rules the stage engine
 * enforces for native sessions. The mirror carries beat KINDS only — no
 * learner content rides through it.
 */
export function buildMachineMirror(
  observation: LessonObservation,
  functioningLevel: TutorFunctioningLevel,
): SessionMachine {
  const kinds: LessonBeatKind[] =
    observation.beatKinds.length > 0
      ? observation.beatKinds
      : (Array.from({ length: observation.totalBeats }, (_, i) =>
          i === observation.beatIndex ? observation.beatKind : "micro",
        ) as LessonBeatKind[]);
  const beats: Beat[] = kinds.map((kind, i) => ({
    id: `b${i}`,
    type: mirrorBeatType(kind),
    tutorState: "idle",
  }));
  const index = Math.max(0, Math.min(observation.beatIndex, beats.length - 1));
  const currentKind = kinds[index] ?? observation.beatKind;
  const phase =
    mirrorBeatType(currentKind) === "celebration"
      ? "celebration"
      : index === 0
        ? "opening"
        : "core";
  return SessionMachine.restore(
    { learnerId: "mirror", functioningLevel: functioningLevel as FunctioningLevel, beats },
    {
      phase,
      currentBeatIndex: index,
      beats,
      totalBeats: beats.length,
      xpEarned: 0,
      coinsEarned: 0,
      correctCount: 0,
      totalAttempts: 0,
      startedAt: Date.now(),
      learnerId: "mirror",
      functioningLevel: functioningLevel as FunctioningLevel,
      answers: [],
      masteryDeltas: {},
      isComplete: false,
    },
  );
}

/** Compact persona context for the model — deterministic, no PII. */
export function buildPersonaContext(input: {
  def: TutorDefinition;
  negotiatedLevel: TutorFunctioningLevel;
  deliveryLevel: string;
  gradeBand?: string;
  curriculumFocusTitle?: string;
  /**
   * BX08: false when the focus is a skill-graph break preview
   * (`curriculum_focus.classClaim === false`) — it is not the school
   * syllabus, so the line never calls it one.
   */
  curriculumFocusClassClaim?: boolean;
}): string {
  const { def } = input;
  const lines = [
    `You are ${def.persona.name}, an AIVO tutor (${def.subjects.join(", ")}). ${def.persona.tagline}`,
    `Learner: functioning level ${input.negotiatedLevel}` +
      (input.gradeBand ? `, grade band ${input.gradeBand}` : "") +
      `, delivery level ${input.deliveryLevel}.`,
    "You are observing a live lesson and choose ONE next move after each learner answer.",
    "Prefer the least intrusive effective move: advance while learning is on track; insert_scaffold or remediate after repeated misses on the same idea; offer_break when frustration or fatigue shows; end_early only when continuing would harm the learner.",
    "Keep any learner-visible text short, concrete, and encouraging — one or two sentences.",
  ];
  if (input.curriculumFocusTitle) {
    lines.push(
      input.curriculumFocusClassClaim === false
        ? `Break-day practice focus, matched to the learner's level (not the class's assigned work): ${input.curriculumFocusTitle}.`
        : `School syllabus focus this week: ${input.curriculumFocusTitle}.`,
    );
  }
  return lines.join("\n");
}

function compactBrainSnapshot(brain: Record<string, unknown>): Record<string, unknown> {
  const pick = (key: string) => (brain[key] === undefined ? undefined : brain[key]);
  const snapshot: Record<string, unknown> = {
    functioning_level_profile: pick("functioning_level_profile"),
    grade_band: pick("grade_band"),
    mastery_levels: pick("mastery_levels"),
    preferred_modality: pick("preferred_modality"),
    modality_fit: pick("modality_fit"),
    // `active_accommodations` is the approved list and the key agent open
    // merges the governed REQUIRED supports under. This snapshot used to
    // read only the legacy `accommodations` key, which neither open nor the
    // brain writes — so the model never saw a required support.
    accommodations: pick("active_accommodations") ?? pick("accommodations"),
    // The approved required supports, kept apart so the model can tell what
    // it must never remove from what is merely in use.
    required_accommodations: pick("required_accommodations"),
  };
  for (const k of Object.keys(snapshot)) {
    if (snapshot[k] === undefined) delete snapshot[k];
  }
  // Hard cap so a bloated brain row can't blow the prompt budget.
  const json = JSON.stringify(snapshot);
  return json.length > 4_000 ? { note: "snapshot too large; key fields only" } : snapshot;
}

// ── The orchestrator ─────────────────────────────────────────────────────────

/**
 * C05: the model-facing summary of what a recovered decision already did.
 * Names tools and counts only — never the learner text a memory or an
 * evidence note carried (the structured tool_results carry the writers'
 * own fixed-shape results).
 */
export function renderEffectsAlreadyApplied(
  applied: readonly AppliedEffect[],
  interrupted: readonly AppliedEffect[],
): string | null {
  if (applied.length === 0 && interrupted.length === 0) return null;
  const tally = (rows: readonly AppliedEffect[]) => {
    const counts = new Map<string, number>();
    for (const r of rows) counts.set(r.tool, (counts.get(r.tool) ?? 0) + 1);
    return [...counts.entries()].map(([tool, n]) => (n > 1 ? `${tool} ×${n}` : tool)).join(", ");
  };
  const lines = [
    "EFFECTS ALREADY APPLIED FOR THIS STEP: a previous attempt at this very turn was interrupted before it could answer.",
  ];
  if (applied.length > 0) {
    lines.push(
      `Already filed and counted (their results are in TOOL RESULTS, flagged idempotent_replay): ${tally(applied)}. Do NOT file them again — decide with them in place.`,
    );
  }
  if (interrupted.length > 0) {
    lines.push(
      `Interrupted before confirmation (may or may not have landed): ${tally(interrupted)}. If you still want that effect, request it again exactly once — it is settled at most once.`,
    );
  }
  return lines.join("\n");
}

/**
 * BX07: learner-visible text fields per action kind — the twin of ai-svc
 * `agent/actions.py learner_visible_text` (say.text, advance.encouragement,
 * insert_scaffold.scaffold, remediate.focus).
 */
const LEARNER_VISIBLE_FIELDS: Partial<Record<AgentActionKind, string>> = {
  say: "text",
  advance: "encouragement",
  insert_scaffold: "scaffold",
  remediate: "focus",
};

/**
 * Run answer-withholding/1 on an accepted action's learner-visible text.
 *
 * The answer key never reaches the agent (A06: it never rides the
 * observation, and the route resolves only the verdict), so the validator
 * works from the step prompt the learner saw — it derives the key for a
 * one-expression arithmetic prompt and otherwise applies its pattern and
 * own-problem layers — with the learner's response as learner text (a
 * correct answer the learner already gave is not leaked by confirming it).
 *
 * On failure the field is replaced with the deterministic ladder step for
 * the learner's rung; an `advance` encouragement is dropped instead (the
 * lesson is moving on, so a ladder line about this step would mislead).
 * Rung: a correct verdict → review_chat; otherwise hints + scaffolds
 * already used on the step mapped through `deriveRung`.
 */
export function withholdAnswerInAction(
  action: AgentWireAction,
  observation: LessonObservation,
  locale?: string | null,
): { action: AgentWireAction; outcome: "pass" | "block" | null; codes: string[] } {
  const field = LEARNER_VISIBLE_FIELDS[action.kind];
  const value = field ? action[field] : undefined;
  if (!field || typeof value !== "string" || value.trim() === "") {
    return { action, outcome: null, codes: [] };
  }
  const rung = observation.isCorrect
    ? "review_chat"
    : deriveRung({
        hintCount: (observation.hintsUsed ?? 0) + (observation.scaffoldsUsed ?? 0),
        learnerSubmittedAnswer: false,
      });
  const guard = guardChildReply(value, {
    surface: "tutor_agent",
    expectedAnswer: null,
    problemText: observation.prompt,
    rung,
    choices: null,
    learnerText: observation.learnerResponse,
    locale: locale ?? null,
  });
  if (guard.outcome === "pass") return { action, outcome: "pass", codes: [] };
  const next: AgentWireAction = { ...action };
  if (action.kind === "advance") delete next[field];
  else next[field] = guard.text;
  return { action: next, outcome: "block", codes: [...guard.verdict.codes] };
}

export class AgentOrchestrator {
  constructor(private readonly deps: OrchestratorDeps) {}

  /**
   * Run one agent turn for an open agent session. Never throws for model,
   * tool, or guard trouble — every non-action path returns a deterministic
   * decision so the lesson player can always fall back to today's flow.
   */
  async runTurn(input: {
    sessionId: string;
    learnerId: string;
    observation: LessonObservation;
    /** TutorDefinition resolver — injected so tests can use fixtures. */
    getDefinition(tutorKey: string): TutorDefinition | undefined;
    /**
     * 14-Tutor Agentic Completeness: extra versioned context blocks the
     * route assembles (pedagogy pack slice, active learning-plan state).
     * Appended AFTER the persona context; the guard chain is unchanged —
     * richer context never widens what the model may do.
     */
    contextBlocks?: readonly string[];
    /** TutorAgentProfile version bindings for the trace envelope. Optional
     *  so legacy tests run unchanged; the route always wires it. */
    getProfileBindings?(tutorKey: string):
      | { profileVersion: string; actionPolicyVersion: string; promptVersion: string }
      | undefined;
    /** Correlation id for the turn (the route passes its request id). */
    correlationId?: string;
    /** Red-team G07: server-resolved voice capture for this turn (route-
     *  validated), consumed only by score_pronunciation. */
    voiceCapture?: VoiceCaptureContext;
    /** The learner's verified Bearer authorization for this request. */
    learnerAuthorization?: string;
    /**
     * A06: the server-resolved scoring receipt behind `observation`. A
     * receipt this session already turned into a decision replays as a
     * deterministic no-op — no model call, no trace, no seq bump — so a
     * retried or duplicated answer can never buy a second decision.
     */
    receipt?: TurnReceipt;
    /**
     * K-T3: the lesson's response language named on the turn request
     * (supported locales only). Forwarded to ai-svc only when not English;
     * the learner-visible reply is checked against it and the verdict logged.
     */
    responseLanguage?: SupportedLocale | null;
    /** R17: client surface capabilities (offered response modes) for capability enforcement. */
    offeredResponseModes?: readonly string[] | null;
  }): Promise<TurnResult | TurnError> {
    const now = this.deps.now ?? Date.now;
    const started = now();

    const session = await this.deps.store.loadSession(input.sessionId);
    if (!session) return { error: "agent session not found", status: 404 };
    if (session.sessionType !== "agent_lesson") {
      return { error: "not an agent session", status: 409 };
    }
    if (session.completedAt) return { error: "agent session is closed", status: 409 };
    if (session.learnerId !== input.learnerId) {
      return { error: "learner does not match session", status: 403 };
    }

    const state = parseAgentState(session.agentState, "nova");
    const consumedReceipts = state.consumedReceipts ?? [];

    // C05: claim the receipt durably BEFORE any model or tool effect. The
    // decision record is keyed on the tenant + receipt (not the session), so
    // a concurrent delivery, a client retry, or a second agent session on
    // the same lesson run all resolve against ONE record: replay when it is
    // decided, explicit in-progress while the owner's lease is live,
    // recovery once a crashed owner's lease expired.
    const leaseMs = this.deps.decisionLeaseMs ?? DEFAULT_DECISION_LEASE_MS;
    const attemptId = state.lessonRunId ?? input.sessionId;
    const claim = await this.deps.store.claimDecision({
      tenantId: session.tenantId,
      learnerId: session.learnerId,
      sessionId: input.sessionId,
      attemptId,
      receiptSource: input.receipt?.source ?? "none",
      receiptEventId: input.receipt?.eventId ?? null,
      leaseMs,
    });
    if (claim.status === "decided") {
      return { ...claim.decision, decisionId: claim.decisionId, replayed: true };
    }
    if (claim.status === "in_progress") {
      return {
        kind: "in_progress",
        decisionId: claim.decisionId,
        seq: state.seq,
        rung: state.ladder.rung,
        retryAfterMs: Math.max(250, Math.min(leaseMs, claim.leaseExpiresAt.getTime() - now())),
        latencyMs: Math.max(0, Math.round(now() - started)),
      };
    }
    const decisionId = claim.decisionId;
    const claimToken = claim.claimToken;
    if (input.receipt && consumedReceipts.includes(input.receipt.eventId)) {
      // The claim is fresh, yet the session state already lists the
      // receipt: it was consumed by a state persisted BEFORE the decision
      // record existed (migration 0287), so there is no stored decision to
      // replay. The historical deterministic no-op stands — under an id
      // that is stable for the (session, receipt) pair — and the unused
      // claim is released without any effect.
      await this.deps.store
        .failDecision({ decisionId, claimToken, error: "receipt consumed by a pre-0287 session state" })
        .catch(() => {});
      return {
        kind: "deterministic",
        action: null,
        effect: null,
        reason: "receipt_already_observed",
        rung: state.ladder.rung,
        seq: state.seq,
        latencyMs: 0,
        decisionId: `legacy:${input.sessionId}:${input.receipt.eventId}`,
        replayed: true,
      };
    }
    try {
      // C05: a recovered claim re-runs the model, which may plan the step
      // differently from the crashed run (re-ordered, fewer or more tool
      // calls). The ledger already knows what that run applied: read it
      // BEFORE deciding so the durable rows are counted against the caps
      // exactly once and the model is told what this step already filed.
      let recoveredEffects: AppliedEffect[] = [];
      if (claim.recovered) {
        recoveredEffects = await this.deps.store.listDecisionEffects(decisionId);
        logger.warn("agent decision claim recovered from an expired lease", {
          sessionId: input.sessionId,
          decisionId,
          attempts: claim.attempts,
          effectsApplied: recoveredEffects.filter((e) => e.status === "done").length,
          effectsInterrupted: recoveredEffects.filter((e) => e.status === "pending").length,
        });
      }
      return await this.decideClaimed({
        ...input,
        session,
        state,
        consumedReceipts,
        attemptId,
        decisionId,
        claimToken,
        leaseMs,
        started,
        recoveredEffects,
        voiceCapture: input.voiceCapture,
        learnerAuthorization: input.learnerAuthorization,
      });
    } catch (err) {
      // An unexpected throw releases the claim immediately so the retry
      // (or another replica) can recover it without waiting out the lease.
      await this.deps.store
        .failDecision({ decisionId, claimToken, error: err instanceof Error ? err.message : String(err) })
        .catch(() => {});
      throw err;
    }
  }

  /** The claimed turn: model loop, guards and the locked finalize. */
  private async decideClaimed(input: {
    sessionId: string;
    learnerId: string;
    observation: LessonObservation;
    getDefinition(tutorKey: string): TutorDefinition | undefined;
    contextBlocks?: readonly string[];
    getProfileBindings?(tutorKey: string):
      | { profileVersion: string; actionPolicyVersion: string; promptVersion: string }
      | undefined;
    correlationId?: string;
    receipt?: TurnReceipt;
    voiceCapture?: VoiceCaptureContext;
    learnerAuthorization?: string;
    responseLanguage?: SupportedLocale | null;
    offeredResponseModes?: readonly string[] | null;
    session: AgentSessionRow;
    state: AgentSessionState;
    consumedReceipts: string[];
    attemptId: string;
    decisionId: string;
    claimToken: string;
    leaseMs: number;
    started: number;
    /** The ledger of a RECOVERED claim (empty for a fresh one). */
    recoveredEffects: AppliedEffect[];
  }): Promise<TurnResult | TurnError> {
    const now = this.deps.now ?? Date.now;
    const { session, state, consumedReceipts, decisionId, claimToken, started } = input;
    /** Counters as loaded — the finalize merges only this turn's DELTAS. */
    const loadedWrites = { ...state.writes };
    const loadedEnvelopeUsed = state.envelope.used;

    // C05: a recovered claim's `done` effects are durable rows the crashed
    // run never got to persist a count for (its finalize never committed).
    // Count them into THIS turn's delta up front — whatever the retry's
    // model then does — and remember their keys so a re-request that
    // replays one of them is not counted a second time. Interrupted
    // (`pending`) rows are not counted: whether they landed is unknown
    // until the same identity is re-requested and settled by the
    // idempotent writer.
    const appliedBefore = input.recoveredEffects.filter((e) => e.status === "done");
    const interruptedBefore = input.recoveredEffects.filter((e) => e.status === "pending");
    const countedKeys = new Set<string>();
    for (const effect of appliedBefore) {
      countedKeys.add(effect.effectKey);
      const counter = countsAsWrite(effect.tool, effect.result);
      if (counter) state.writes[counter] += 1;
    }

    // A07: re-resolve optional-memory consent LIVE against the canonical
    // ledger and overwrite the session's stored decision before any memory
    // gate reads it. This makes revocation take effect on the very next turn
    // (and a grant added after open take effect) — the memoryEnabled gate,
    // retrieval block, and the remember-tool guard all key off state.consent.
    // Fail-closed: a missing dep leaves the stored value; a false result
    // disables memory regardless of what the session opened with.
    if (this.deps.resolveMemoryConsent) {
      try {
        const live = await this.deps.resolveMemoryConsent({
          tenantId: session.tenantId,
          learnerId: session.learnerId,
        });
        state.consent.aiPersonalization = live.allowed === true;
      } catch {
        state.consent.aiPersonalization = false;
      }
    }

    // Authority and the required-support version are re-resolved LIVE for
    // this new turn (a replay returned its stored decision before reaching
    // here). A consent withdrawn mid-session, a profile that cannot be read
    // or a required support that cannot be delivered stops the turn before
    // any model is called; a corrected revision or a changed support gives
    // this turn — and every later one — the new contract. The claim is
    // released on refusal so the same receipt can be decided once the cause
    // is resolved: the learner's answer is preserved, not consumed.
    let requiredFloorWithoutContract: string[] = [];
    let teachingChanges: TeachingContractChange[] = ["none"];
    if (this.deps.resolveTeachingAuthority) {
      let resolution: SessionTeachingResolution;
      try {
        resolution = await this.deps.resolveTeachingAuthority({
          tenantId: session.tenantId,
          learnerId: session.learnerId,
          sessionId: input.sessionId,
          tutorKey: state.tutorKey,
          held: state.teaching ?? null,
          responseLanguage: input.responseLanguage ?? null,
          ...(input.offeredResponseModes !== undefined
            ? { offeredResponseModes: input.offeredResponseModes }
            : {}),
        });
      } catch {
        // An unreadable authority is never read as "no requirements".
        resolution = { status: "refused", code: "profile_temporarily_unavailable", httpStatus: 503, retryable: true };
      }
      if (resolution.status === "refused") {
        await this.deps.store
          .failDecision({ decisionId, claimToken, error: `teaching authority refused: ${resolution.code}` })
          .catch(() => {});
        return { error: resolution.code, status: resolution.httpStatus, refusal: sessionTeachingRefusalBody(resolution) };
      }
      if (resolution.status === "resolved") {
        state.teaching = resolution.teaching;
        teachingChanges = resolution.changes;
      } else if (resolution.status === "unchanged") {
        state.teaching = resolution.teaching;
      } else {
        state.teaching = null;
        requiredFloorWithoutContract = resolution.requiredAccommodations;
      }
      if (!teachingChanges.includes("none")) {
        // Content-free: which parts of the scope changed, never their values.
        logger.info("agent turn re-resolved its teaching contract", {
          sessionId: input.sessionId,
          decisionId,
          changes: teachingChanges,
        });
      }
    }
    // The contract for THIS turn: the session's contract plus the class of
    // the learner's verified previous response (the lesson shell's server
    // verdict — never the request body, never model text).
    const turnContract: TeachingContract | null = state.teaching
      ? contractForTurn(state.teaching.contract, {
          isCorrect: input.observation.isCorrect,
          hintsUsed: input.observation.hintsUsed,
          scaffoldsUsed: input.observation.scaffoldsUsed,
        })
      : null;

    const def = input.getDefinition(state.tutorKey);
    if (!def) {
      await this.deps.store
        .failDecision({ decisionId, claimToken, error: `unknown tutor "${state.tutorKey}"` })
        .catch(() => {});
      return { error: `unknown tutor "${state.tutorKey}"`, status: 409 };
    }

    const drops: RungDrop[] = [];
    const ladder = AgentLadder.restore(state.ladder, {
      onDrop: (drop) => {
        drops.push(drop);
        logger.warn("agent ladder drop", { sessionId: input.sessionId, ...drop });
        // S13: A/B telemetry — rung drops are the pilot's key health signal.
        recordAgentRungDrop(state.tutorKey, drop);
        this.deps.onRungDrop?.(input.sessionId, drop);
      },
    });
    // C05: every ladder event this turn records is kept so the finalize can
    // replay it onto whatever ladder snapshot is CURRENT under the session
    // lock — a competing turn's rung drop or latency sample is never lost.
    type LadderEvent =
      | { t: "turn"; latencyMs: number }
      | { t: "failure"; reason: string }
      | { t: "envelope_exhausted" };
    const ladderEvents: LadderEvent[] = [];
    const ladderRecord = {
      turn(latencyMs: number) {
        ladder.recordTurn(latencyMs);
        ladderEvents.push({ t: "turn", latencyMs });
      },
      failure(reason: string) {
        ladder.recordFailure(reason);
        ladderEvents.push({ t: "failure", reason });
      },
      envelopeExhausted() {
        ladder.recordEnvelopeExhausted();
        ladderEvents.push({ t: "envelope_exhausted" });
      },
    };

    const digest = observationDigest(input.observation);
    const bindings = input.getProfileBindings?.(state.tutorKey);
    const finish = async (
      decision: string,
      result: Omit<StoredTurnDecision, "rung" | "seq" | "latencyMs">,
      extras: {
        action?: AgentWireAction | null;
        rationale?: string;
        /** Serving receipt from ai-svc when a model call actually served. */
        serving?: AiTurnResult["serving"];
      } = {},
    ): Promise<TurnResult | { error: string; status: 409 }> => {
      const latencyMs = Math.max(0, Math.round(now() - started));
      // S13: A/B telemetry — one counter increment per turn (tutor × rung
      // × outcome class); the deterministic arm has no turns at all.
      recordAgentTurn(state.tutorKey, ladder.current(), decision);
      // Envelope binding: a turn that never reached a model — or whose
      // model answer was discarded — is deterministic_fallback with the
      // decision string's reason. A model-served turn carries the ai-svc
      // serving receipt verbatim; this service never upgrades a mode.
      const serving = extras.serving;
      const servingMode =
        result.kind === "action" && serving?.mode
          ? serving.mode
          : "deterministic_fallback";
      // `teaching-act/1`: what this turn did and under which scope. Built
      // here so it is persisted with the decision and replayed verbatim.
      const boundary = (serving?.teaching ?? null) as { supports?: { passed?: unknown; enforced?: unknown; unverified?: unknown } } | null;
      const teachingAct = normalizeTeachingAct({
        decisionKind: result.kind,
        action: result.action ? { kind: String(result.action.kind), approach: result.action.approach } : null,
        contract: turnContract ? teachingContractReceiptView(turnContract) : null,
        serving: {
          mode: serving?.mode ?? null,
          modelId: serving?.model || null,
          deploymentId: serving?.deployment_id ?? null,
          artifactDigest: serving?.artifact_digest ?? null,
          servingStage: serving?.serving_stage ?? null,
          promptVersion: serving?.prompt_version || bindings?.promptVersion || null,
          cacheHit: serving?.cache_hit === true,
          freshOwnedInference: serving?.fresh_owned_inference === true,
          receiptId: serving?.receipt_id ?? null,
          rejectedAttempts: Number(serving?.rejected_attempts ?? 0) || 0,
        },
        supports:
          boundary?.supports && typeof boundary.supports === "object"
            ? {
                passed: boundary.supports.passed !== false,
                enforced: Array.isArray(boundary.supports.enforced) ? boundary.supports.enforced.map(String) : [],
                unverified: Array.isArray(boundary.supports.unverified) ? boundary.supports.unverified.map(String) : [],
              }
            : null,
        priorResponseClass: turnContract?.priorResponse?.class ?? null,
      });
      const tokenDelta = Math.max(0, state.envelope.used - loadedEnvelopeUsed);
      const writeDelta = {
        evidence: Math.max(0, state.writes.evidence - loadedWrites.evidence),
        proposals: Math.max(0, state.writes.proposals - loadedWrites.proposals),
        memories: Math.max(0, state.writes.memories - loadedWrites.memories),
      };
      // C05: ONE short transaction, under the session row lock, merges this
      // turn's DELTAS onto the state current at that moment — seq is
      // assigned there (current + 1), counters are added rather than
      // overwritten, the ladder events are replayed — then writes the trace
      // and flips the decision record to `decided`. The receipt therefore
      // becomes consumed in the same commit as the seq bump and the trace: a
      // crash anywhere before it leaves none of them, and the lease lets a
      // retry re-decide exactly once (its tool effects dedupe by identity).
      const fin = await this.deps.store.finalizeDecision({
        sessionId: input.sessionId,
        decisionId,
        claimToken,
        merge: (currentRaw) => {
          const current = parseAgentState(currentRaw, state.tutorKey);
          const seq = current.seq + 1;
          const mergedLadder = AgentLadder.restore(current.ladder, { onDrop: () => {} });
          for (const ev of ladderEvents) {
            if (ev.t === "turn") mergedLadder.recordTurn(ev.latencyMs);
            else if (ev.t === "failure") mergedLadder.recordFailure(ev.reason);
            else mergedLadder.recordEnvelopeExhausted();
          }
          const rung = mergedLadder.current();
          const mergedConsumed = input.receipt
            ? [...(current.consumedReceipts ?? []), ...consumedReceipts, input.receipt.eventId]
            : [...(current.consumedReceipts ?? []), ...consumedReceipts];
          const nextState: AgentSessionState = {
            ...current,
            seq,
            ladder: mergedLadder.snapshot(),
            envelope: {
              limit: current.envelope.limit,
              used: current.envelope.used + tokenDelta,
            },
            writes: {
              evidence: current.writes.evidence + writeDelta.evidence,
              proposals: current.writes.proposals + writeDelta.proposals,
              memories: current.writes.memories + writeDelta.memories,
            },
            // A07: the LIVE consent resolution persists, never the stale open-time value.
            consent: { aiPersonalization: state.consent.aiPersonalization },
            consumedReceipts: [...new Set(mergedConsumed)].slice(-MAX_CONSUMED_RECEIPTS),
            // The contract this turn was re-resolved under persists for the
            // next one (the SESSION contract, not this turn's prior-response copy).
            ...(state.teaching !== undefined ? { teaching: state.teaching } : {}),
          };
          const stored: StoredTurnDecision = { ...result, rung, seq, latencyMs, teachingAct };
          return {
            state: nextState,
            decision: stored,
            trace: {
              tenantId: session.tenantId,
              sessionId: input.sessionId,
              learnerId: session.learnerId,
              tutorKey: state.tutorKey,
              seq,
              observationDigest: digest,
              action: extras.action ?? null,
              rationale: extras.rationale ?? "",
              decision,
              rung,
              latencyMs,
              profileVersion: bindings?.profileVersion,
              policyVersion: bindings?.actionPolicyVersion,
              promptVersion: serving?.prompt_version || bindings?.promptVersion,
              modelId: serving?.model || undefined,
              servingMode,
              fallbackReason:
                servingMode === "deterministic_fallback"
                  ? (result.reason ?? decision).slice(0, 160)
                  : undefined,
              deploymentId: serving?.deployment_id ?? undefined,
              artifactDigest: serving?.artifact_digest ?? undefined,
              correlationId: input.correlationId,
            },
          };
        },
      });
      if (!fin.ok && fin.reason === "session_closed") {
        // The session was closed (learner left / adult closed it) while
        // this turn sat at the model: the finalize saw completed_at under
        // the row lock and persisted nothing. Release the claim and answer
        // exactly as the load-time check would have — the client's
        // closed-session guard is then redundant, not load-bearing.
        logger.warn("agent decision refused: session closed during the turn", {
          sessionId: input.sessionId,
          decisionId,
        });
        await this.deps.store
          .failDecision({ decisionId, claimToken, error: "session closed during the turn" })
          .catch(() => {});
        return { error: "agent session is closed", status: 409 };
      }
      if (!fin.ok) {
        // Another replica recovered this claim while we were deciding (our
        // lease ran out) — or the session row is gone. Nothing of this
        // turn was persisted; report the honest in-progress state and let
        // the client retry against the record that now owns the receipt.
        logger.warn("agent decision finalize refused", {
          sessionId: input.sessionId,
          decisionId,
          reason: fin.reason,
        });
        return {
          kind: "in_progress",
          decisionId,
          seq: state.seq,
          rung: ladder.current(),
          retryAfterMs: 250,
          latencyMs,
        };
      }
      return { ...fin.decision, decisionId, replayed: false };
    };

    // 1. Ladder gate — never consult a model the rung has retired.
    const beatClass = input.observation.beatKind === "check" ? "check" : "other";
    if (!ladder.shouldConsult(beatClass)) {
      return finish(`skipped:rung_${ladder.current()}`, {
        kind: "deterministic",
        action: null,
        effect: null,
        reason: `ladder_${ladder.current()}`,
      });
    }

    // 2. Envelope gate — spent sessions go deterministic without an LLM call.
    if (state.envelope.limit - state.envelope.used < ENVELOPE_FLOOR_TOKENS) {
      ladderRecord.envelopeExhausted();
      return finish("skipped:envelope_exhausted", {
        kind: "deterministic",
        action: null,
        effect: null,
        reason: "envelope_exhausted",
      });
    }

    // 3. Policy: actions for this functioning level; tools we can execute.
    const allowedActions: readonly AgentActionKind[] = def.actionPolicy[
      state.negotiatedLevel
    ] ?? ["advance", "switch_modality", "offer_break", "end_early", "present_surface"];
    // S12: memory is offered only with policy + executor + consent aligned.
    const memoryEnabled =
      def.memoryPolicy.canRemember === true &&
      Boolean(this.deps.runMemoryTool) &&
      state.consent.aiPersonalization === true;
    const offeredTools = def.toolset.filter(
      (t) =>
        READ_TOOLS.has(t) ||
        (DOMAIN_TOOLS.has(t) && Boolean(this.deps.runDomainTool)) ||
        (WRITE_TOOLS.has(t) && Boolean(this.deps.runWriteTool)) ||
        (t === MEMORY_TOOL && memoryEnabled),
    );
    // The required floor is applied to the brain at EVERY read below: the
    // stored open-time copy here, the mid-session refresh, and the snapshot
    // tool. A raw brain-svc read never displaces an approved support.
    const requiredFloor = state.teaching?.requiredAccommodations ?? requiredFloorWithoutContract;
    let brain = applyRequiredFloorToBrain((session.brainContext ?? {}) as Record<string, unknown>, requiredFloor);
    // The subject the session is FOR (the contract's), not the tutor's first.
    const subject = String(state.teaching?.contract.subject.id ?? def.subjects[0] ?? "math");

    // 3b. Mid-session snapshot re-fetch (S10): frustration, a 2-miss
    // streak, or a beat running >2× the learner's processing speed means
    // the cached picture is stale — refresh it and pre-seed the result so
    // the model starts from current state without spending a roundtrip.
    let toolResults: Array<{ name: string; result: Record<string, unknown> }> = [];
    if (shouldRefetchSnapshot(input.observation, brain)) {
      try {
        const fresh = await this.deps.fetchBrainContext(session.learnerId);
        if (fresh && Object.keys(fresh).length > 0) {
          brain = applyRequiredFloorToBrain({ ...brain, ...fresh }, requiredFloor);
        }
        toolResults.push({
          name: "get_learner_snapshot",
          result: compactBrainSnapshot(brain),
        });
      } catch {
        // Stale context is still usable context — proceed without the refresh.
      }
    }
    // C05: the recovered turn's model sees the crashed run's applied
    // effects exactly as it would have seen its own tool results — flagged
    // as replays — so it decides WITH them in place instead of repeating
    // them; an interrupted one is named so it can be re-requested (same
    // identity → settled once by the idempotent writer).
    for (const effect of appliedBefore) {
      toolResults.push({
        name: effect.tool,
        result: { ...effect.result, idempotent_replay: true, applied_before_recovery: true },
      });
    }

    const gradeBand =
      typeof brain.grade_band === "string" ? (brain.grade_band as string) : undefined;
    const focus = (brain as { curriculum_focus?: { title?: unknown; classClaim?: unknown } })
      .curriculum_focus;
    let personaContext = buildPersonaContext({
      def,
      negotiatedLevel: state.negotiatedLevel,
      deliveryLevel: state.deliveryLevel,
      gradeBand,
      curriculumFocusTitle: typeof focus?.title === "string" ? focus.title : undefined,
      curriculumFocusClassClaim: focus?.classClaim !== false,
    });

    // With a teaching contract, ai-svc renders the mandatory block (grade,
    // subject, objective, required supports) from that validated object.
    // Without one the approved required supports still belong in EVERY
    // teaching turn, so they are stated here — never left to an optional
    // snapshot tool the model may not call.
    if (!turnContract && requiredFloor.length > 0) {
      personaContext += `\nRequired supports for this learner (never remove, weaken or describe as optional): ${requiredFloor.join(", ")}.`;
    }

    // S13: per-tutor onboarding specialisations.
    // Vigor — an active DAPE (adapted PE) plan changes what "advance" may
    // ask of the learner; surface it explicitly, not buried in a snapshot.
    const dape = (brain as { dape_profile?: { active?: boolean } }).dape_profile;
    if (dape?.active === true) {
      personaContext +=
        "\nThis learner has an ACTIVE DAPE (adapted physical education) plan: keep every movement or activity suggestion within the adapted track and never propose standard-intensity alternatives.";
    }
    // Harmony — emotional language comes from the reviewed SEL phrase bank.
    if (def.persona.id === "harmony") {
      personaContext += `\n\n${renderSelPhraseBankBlock()}`;
    }

    // S12: retrieval — top-k unexpired memories ride into the context as a
    // compact block. Read side shares the same consent + policy gate.
    if (memoryEnabled && this.deps.retrieveMemories) {
      try {
        const rows = await this.deps.retrieveMemories({
          tenantId: session.tenantId,
          learnerId: session.learnerId,
          tutorKey: state.tutorKey,
          k: MEMORY_TOP_K,
        });
        const block = renderMemoryContext(
          rows.map((r) => ({
            id: "",
            kind: r.kind,
            content: r.content,
            createdAt: "",
            expiresAt: "",
          })),
        );
        if (block) personaContext = `${personaContext}\n\n${block}`;
      } catch {
        // Memory retrieval is enrichment — a miss never blocks the turn.
      }
    }

    // 14-Tutor program: route-assembled pedagogy/plan context blocks ride
    // after the persona block. Bounded upstream; empty blocks are skipped.
    for (const block of input.contextBlocks ?? []) {
      if (typeof block === "string" && block.length > 0) {
        personaContext = `${personaContext}\n\n${block}`;
      }
    }
    const recoveryBlock = renderEffectsAlreadyApplied(appliedBefore, interruptedBefore);
    if (recoveryBlock) personaContext = `${personaContext}\n\n${recoveryBlock}`;

    // Response language: honour the learner's stored instruction language
    // (brain-svc surfaces it as brain_context.language_profile) so the agentic
    // tutor speaks the child's enrolled language. ai-svc resolves a name or a
    // BCP-47 code and falls back to English when this is absent.
    const languageProfile = (
      brain as {
        language_profile?: {
          preferred_instruction_language?: unknown;
          primary_language?: unknown;
          dominant_language?: unknown;
        };
      }
    ).language_profile;
    const localePref =
      (typeof languageProfile?.preferred_instruction_language === "string" &&
        languageProfile.preferred_instruction_language) ||
      (typeof languageProfile?.primary_language === "string" &&
        languageProfile.primary_language) ||
      (typeof languageProfile?.dominant_language === "string" &&
        languageProfile.dominant_language) ||
      undefined;

    // C05: the effect-identity context for this turn. Every effectful tool
    // call (memory / evidence / proposal) takes the next position and is
    // bound to tenant, learner, authorized attempt, receipt and tool.
    const effects: EffectContext = {
      decisionId,
      claimToken,
      attemptId: input.attemptId,
      receiptEventId: input.receipt?.eventId ?? `decision:${decisionId}`,
      leaseMs: input.leaseMs,
      next: {},
      counted: countedKeys,
      claimLost: false,
    };

    // 4. Model loop with tool roundtrips (caps mirrored on the ai-svc side).
    let aiResult: AiTurnResult | null = null;
    let usedTokens = 0;
    for (let roundtrip = 0; roundtrip <= MAX_TOOL_ROUNDTRIPS; roundtrip += 1) {
      if (roundtrip > 0) {
        // C05 (fix round 3): heartbeat — a slow-but-alive turn that is
        // making progress (tools ran, another roundtrip follows) keeps its
        // receipt for one more lease; a dead worker's lease still lapses on
        // time. Fenced on the claim: a lost claim is simply not extended
        // (the ledger refuses its next effect and the finalize its commit).
        await this.deps.store
          .touchDecision(decisionId, claimToken, input.leaseMs)
          .catch(() => false);
      }
      try {
        aiResult = await this.deps.callAiTurn({
          tutor_key: state.tutorKey,
          tenant_id: session.tenantId,
          learner_id: session.learnerId,
          session_id: input.sessionId,
          persona_context: personaContext,
          observation: { ...input.observation },
          allowed_actions: [...allowedActions],
          allowed_tools: offeredTools.map((name) => ({
            name,
            ...(name === MEMORY_TOOL
              ? REMEMBER_TOOL_SCHEMA
              : (TOOL_SCHEMAS[name] ?? DOMAIN_TOOL_SCHEMAS[name] ?? WRITE_TOOL_SCHEMAS[name])),
          })),
          tool_results: toolResults,
          roundtrip,
          model_tier: "decision",
          token_envelope: {
            limit: state.envelope.limit,
            used: state.envelope.used + usedTokens,
          },
          delivery_level: state.deliveryLevel,
          functioning_level: state.negotiatedLevel,
          locale: localePref,
          ...responseLanguageField(input.responseLanguage ?? null),
          // The ONE governed object ai-svc builds the prompt block from and
          // validates the accepted action against. `delivery_level` and
          // `locale` above stay for older ai-svc builds and lose to it.
          ...(turnContract ? { teaching_contract: turnContract } : {}),
        });
      } catch (err) {
        ladderRecord.failure(err instanceof Error ? err.message : String(err));
        return finish(`fallback:transport`, {
          kind: "deterministic",
          action: null,
          effect: null,
          reason: "ai_unreachable",
        });
      }
      usedTokens +=
        (aiResult.usage?.prompt_tokens ?? 0) + (aiResult.usage?.completion_tokens ?? 0);
      if (aiResult.kind !== "tool_request") break;
      const calls = aiResult.tool_calls ?? [];
      toolResults = [];
      for (const call of calls) {
        toolResults.push({
          name: call.name,
          result: await this.executeTool(call.name, call.arguments ?? {}, {
            tenantId: session.tenantId,
            sessionId: input.sessionId,
            learnerId: session.learnerId,
            tutorKey: state.tutorKey,
            subject,
            brain,
            observation: input.observation,
            voiceCapture: input.voiceCapture,
            learnerAuthorization: input.learnerAuthorization,
            state,
            def,
            effects,
          }),
        });
        if (effects.claimLost) break;
      }
      if (effects.claimLost) {
        // C05 (fix round 3): the ledger refused an effect because another
        // delivery recovered this receipt's claim. Nothing of this turn
        // can commit (the finalize is fenced on the same token), so stop
        // HERE — no further tool, no further model call, no effect — and
        // report the honest in-progress state: the client's re-delivery
        // meets the record that now owns the receipt.
        logger.warn("agent decision claim lost during the tool loop", {
          sessionId: input.sessionId,
          decisionId,
        });
        return {
          kind: "in_progress",
          decisionId,
          seq: state.seq,
          rung: ladder.current(),
          retryAfterMs: 250,
          latencyMs: Math.max(0, Math.round(now() - started)),
        };
      }
    }

    state.envelope = { ...state.envelope, used: state.envelope.used + usedTokens };
    if (state.envelope.limit - state.envelope.used < ENVELOPE_FLOOR_TOKENS) {
      ladderRecord.envelopeExhausted();
    }
    const latency = Math.max(0, Math.round(now() - started));

    if (!aiResult || aiResult.kind !== "action" || !aiResult.action) {
      const reason = aiResult?.fallback_reason ?? "no_action";
      ladderRecord.failure(reason);
      return finish(
        `fallback:${reason}`.slice(0, 120),
        {
          kind: "deterministic",
          action: null,
          effect: null,
          reason: "agent_fallback",
        },
        { serving: aiResult?.serving },
      );
    }

    // 5. Structural guard — the SessionMachine mirror has the last word.
    const machine = buildMachineMirror(input.observation, state.negotiatedLevel);
    const verdict = machine.proposeTransition(aiResult.action);
    if (!verdict.accepted) {
      ladderRecord.turn(latency);
      return finish(
        `rejected:${verdict.reason}`.slice(0, 120),
        {
          kind: "deterministic",
          action: null,
          effect: null,
          reason: `guard_${verdict.reason}`,
        },
        { serving: aiResult.serving },
      );
    }

    ladderRecord.turn(latency);
    // 6. BX07: answer-withholding/1 on every learner-visible text field
    // before the action is emitted (and before it is stored for replay).
    const withheld = withholdAnswerInAction(aiResult.action, input.observation, localePref);
    if (withheld.outcome === "block") {
      logger.warn("answer-withholding replaced learner-visible agent text with the ladder step", {
        sessionId: input.sessionId,
        kind: aiResult.action.kind,
        codes: withheld.codes,
      });
    }
    // K-T3: record (never enforce) whether the learner-visible text is in the
    // named response language.
    const visibleField = LEARNER_VISIBLE_FIELDS[withheld.action.kind];
    checkReplyLanguage(
      (event) => logger.info("model_response_language", { sessionId: input.sessionId, ...event }),
      "tutor_agent",
      input.responseLanguage ?? null,
      visibleField ? withheld.action[visibleField] : undefined,
    );
    return finish(`accepted:${aiResult.action.kind}`, {
      kind: "action",
      action: withheld.action,
      effect: verdict.effect,
      reason: null,
      ...(withheld.outcome
        ? { answerWithholding: { outcome: withheld.outcome, version: VALIDATOR_VERSION } }
        : {}),
    }, { action: withheld.action, rationale: aiResult.rationale ?? "", serving: aiResult.serving });
  }

  /**
   * C05: run ONE effectful tool call under its server-issued identity. The
   * ledger (`beginEffect`) is consulted first: an identity already applied
   * returns its stored result — the model sees exactly what it would have
   * seen, and nothing is filed twice — and an identity another worker is
   * applying right now is refused honestly instead of raced. The writer
   * then runs under the claim fence (`applyEffect`): a database writer
   * inserts its row in the SAME short transaction as the fenced ledger
   * completion (rolled back when the claim was lost); the external
   * proposal re-checks the claim right before its POST and settles the
   * ledger afterwards. A lost claim (fix round 3) runs no writer, counts
   * nothing and stops the turn (`EffectContext.claimLost`).
   */
  private async runEffect(
    tool: string,
    ctx: { tenantId: string; sessionId: string; learnerId: string; effects: EffectContext },
    run: (effectKey: string, effectTx: unknown) => Promise<Record<string, unknown>>,
    opts: { external: boolean; cap?: WriteCapCounter },
  ): Promise<{ result: Record<string, unknown>; alreadyCounted: boolean }> {
    // Per-tool position: the n-th `file_evidence` of this turn is the same
    // identity whatever other tools the model calls around it.
    const position = ctx.effects.next[tool] ?? 0;
    ctx.effects.next[tool] = position + 1;
    const identity = {
      tenantId: ctx.tenantId,
      learnerId: ctx.learnerId,
      sessionId: ctx.sessionId,
      attemptId: ctx.effects.attemptId,
      receiptEventId: ctx.effects.receiptEventId,
      decisionId: ctx.effects.decisionId,
      claimToken: ctx.effects.claimToken,
      position,
      tool,
    };
    const effectKey = effectIdentityKey(identity);
    const lost = (): { result: Record<string, unknown>; alreadyCounted: boolean } => {
      ctx.effects.claimLost = true;
      return {
        result: {
          error: "this step's decision was taken over by another delivery — nothing was applied; stop and decide nothing",
        },
        alreadyCounted: true,
      };
    };
    const begun = await this.deps.store.beginEffect(identity, effectKey, ctx.effects.leaseMs);
    if (begun.status === "claim_lost") return lost();
    if (begun.status === "done") {
      // Already applied (by the crashed run of this decision, or earlier in
      // this turn's own ledger seed): the model sees the stored result; the
      // cap counts it only if nothing counted it yet.
      const alreadyCounted = ctx.effects.counted.has(effectKey);
      ctx.effects.counted.add(effectKey);
      return { result: { ...begun.result, idempotent_replay: true }, alreadyCounted };
    }
    if (begun.status === "pending") {
      return {
        result: {
          error: `this ${tool} effect is already being applied for this step — decide without repeating it`,
        },
        alreadyCounted: true,
      };
    }
    const alreadyCounted = ctx.effects.counted.has(effectKey);
    // Fix round 7 (verify-6 F1): a re-taken identity — whether the row it
    // took over was `pending` (an earlier holder was handed it and never
    // settled it) or `failed` (the fix round 5 rewind) — earns NO credit
    // for a `duplicate_pending` refusal. A `pending` row proves only that
    // the identity was handed out: the earlier POST may never have left
    // (crash between mint and send), or may itself have been refused with
    // its completion lost. recommendation-svc replays a repeated key
    // BEFORE its pending rule, so had this identity's POST landed the
    // re-send is answered 200 `idempotentReplay` naming OUR record (that
    // path is what counts it); a 409 to the re-send is the service's
    // verdict on a key it never filed, and the record it names is another
    // proposal's. The refusal therefore reaches the model as a refusal on
    // every path, counts nothing, and the session's proposal slot stays
    // available. (`begun.retakenFrom` remains store telemetry only.)
    let applied: EffectApplyResult;
    try {
      applied = await this.deps.store.applyEffect(
        identity,
        effectKey,
        (effectTx) => run(effectKey, effectTx),
        {
          external: opts.external,
          // Fix round 4: the per-session cap is enforced again WHERE THE
          // EFFECT COMMITS (under the session row lock, counting the rows
          // overlapping turns landed but have not merged yet) — the gate
          // in executeTool reads the counter as loaded at the top of the
          // turn and cannot see a concurrent turn's writes.
          cap: opts.cap
            ? {
                counter: opts.cap,
                limit: WRITE_CAPS[opts.cap],
                refusal: capReachedRefusal(opts.cap),
                counts: (t, r) => countsAsWrite(t, r) === opts.cap,
              }
            : undefined,
        },
      );
    } catch (err) {
      // The writer (or its transaction) failed: nothing landed. Release the
      // identity (fenced: only our own pending row flips to failed) so the
      // model may request it again, and surface the failure as a payload.
      const message = err instanceof Error ? err.message : String(err);
      await this.deps.store
        .completeEffect(effectKey, { error: message }, false, ctx.effects.claimToken)
        .catch(() => false);
      throw err;
    }
    if (applied.status === "cap_reached") {
      // The session reached the cap between the gate and the commit (an
      // overlapping turn's write landed first): the writer never ran, the
      // ledger row is settled as refused, the model is told exactly what
      // the gate would have told it. Nothing counts.
      return { result: { error: capReachedRefusal(opts.cap!) }, alreadyCounted: true };
    }
    if (applied.status === "claim_lost") {
      if (applied.landed) {
        logger.warn("agent external effect landed under a lost claim; left pending for the recovered holder", {
          sessionId: ctx.sessionId,
          decisionId: ctx.effects.decisionId,
          tool,
          effectKey,
        });
      }
      return lost();
    }
    const result = applied.result;
    if (opts.external && isAmbiguousExternalResult(result)) {
      // Fix round 5 (verify-4 F1): the outbound call THREW (timeout /
      // network) — it may have landed on the service. The ledger row is
      // `failed`, but the identity is NOT abandoned: rewind the per-tool
      // position so the model's next call of this tool re-takes the same
      // row (`beginEffect` re-takes `failed` rows for the claim holder)
      // and re-sends the SAME idempotency key — the service then replays
      // the record it holds (landed → counted once) or creates it once
      // (nothing landed). A fresh key for a different type can no longer
      // go out beside a landed proposal. Nothing is counted here and the
      // key is not marked counted, so the settled re-take counts exactly
      // once; until then the cap fence reserves the slot (capCountLocked).
      ctx.effects.next[tool] = position;
      return { result, alreadyCounted: true };
    }
    ctx.effects.counted.add(effectKey);
    if (opts.external && begun.retaken && result.idempotent_replay === true && typeof result.note !== "string") {
      // Fix round 5 / 7: the re-take of an identity whose earlier attempt
      // timed out (`failed`) or was interrupted before settling (`pending`)
      // resolved to the record the service already held under this key —
      // it had landed, and the service's key replay (200) is the ONLY
      // evidence that counts it. Say so to the model — it may have
      // re-requested with different arguments; the durable record is the
      // earlier one.
      return {
        result: {
          ...result,
          note: "an earlier attempt of this call had already been filed; this is that record (nothing was filed twice)",
        },
        alreadyCounted,
      };
    }
    return { result, alreadyCounted };
  }

  /** Execute one tool. Errors become payloads — a flaky instrument never
   *  kills the turn; the model simply sees what it asked for failed. */
  private async executeTool(
    name: string,
    args: Record<string, unknown>,
    ctx: {
      tenantId: string;
      sessionId: string;
      learnerId: string;
      tutorKey: string;
      subject: string;
      brain: Record<string, unknown>;
      observation: LessonObservation;
      voiceCapture?: VoiceCaptureContext;
      learnerAuthorization?: string;
      state: AgentSessionState;
      def: TutorDefinition;
      effects: EffectContext;
    },
  ): Promise<Record<string, unknown>> {
    try {
      // Spec 5: operator per-tool kill switch — consulted BEFORE dispatch so
      // a disabled tool is skipped exactly as if it had errored. The model
      // sees the same `{ error }` payload a flaky instrument produces and
      // takes the alternate activity; nothing fabricates a tool result.
      if (this.deps.isToolWithheld) {
        const withheld = await this.deps.isToolWithheld(ctx.tutorKey, name);
        if (withheld) return withheld;
      }
      switch (name) {
        case "get_learner_snapshot": {
          const brain = await this.deps.fetchBrainContext(ctx.learnerId);
          const merged = Object.keys(brain).length > 0 ? brain : ctx.brain;
          // The fresh read replaces the snapshot; the required floor the
          // turn was opened under is re-applied on top of it.
          const floor = Array.isArray(ctx.brain.required_accommodations)
            ? (ctx.brain.required_accommodations as unknown[]).filter((a): a is string => typeof a === "string")
            : [];
          return compactBrainSnapshot(applyRequiredFloorToBrain(merged, floor));
        }
        case "get_skill_position": {
          const skillId =
            typeof args.skill_id === "string" && args.skill_id
              ? args.skill_id
              : (ctx.observation.skillId ?? "unknown");
          const mastery = (ctx.brain.mastery_levels ?? {}) as Record<string, unknown>;
          return {
            skill_id: skillId,
            mastery: typeof mastery[skillId] === "number" ? mastery[skillId] : null,
            recent_miss_streak: ctx.observation.recentMissStreak ?? 0,
            attempts_on_beat: ctx.observation.attemptsOnBeat ?? 1,
            hints_used: ctx.observation.hintsUsed ?? 0,
          };
        }
        case "get_curriculum_context": {
          const focus = await this.deps.getCurriculumFocus(ctx.learnerId, ctx.subject);
          if (!focus) return { note: "no active school syllabus for this subject this week" };
          // BX08: a skill-graph break preview is not the school syllabus the
          // tool description promises — say so beside it.
          return (focus as { classClaim?: unknown }).classClaim === false
            ? { focus, note: CATALOGUE_BREAK_PREVIEW_NOTE }
            : { focus };
        }
        default:
          // Wave E (S10): domain tools route to the injected adapter belt.
          if (DOMAIN_TOOLS.has(name as AgentToolId) && this.deps.runDomainTool) {
            return await this.deps.runDomainTool(name, args, {
              learnerId: ctx.learnerId,
              tenantId: ctx.tenantId,
              observation: ctx.observation,
              brain: ctx.brain,
              voiceCapture: ctx.voiceCapture,
              learnerAuthorization: ctx.learnerAuthorization,
            });
          }
          // Wave E (S12): the memory tool — consent + policy + cap gated.
          if (name === MEMORY_TOOL && this.deps.runMemoryTool) {
            if (ctx.state.consent.aiPersonalization !== true) {
              return { error: "memory requires ai_personalization consent" };
            }
            if (ctx.def.memoryPolicy.canRemember !== true) {
              return { error: "this tutor's memory policy does not allow remembering" };
            }
            if (ctx.state.writes.memories >= WRITE_CAPS.memories) {
              return { error: capReachedRefusal("memories") };
            }
            const { result, alreadyCounted } = await this.runEffect(
              name,
              ctx,
              (effectKey, effectTx) =>
                this.deps.runMemoryTool!(args, {
                  tenantId: ctx.tenantId,
                  sessionId: ctx.sessionId,
                  learnerId: ctx.learnerId,
                  tutorKey: ctx.tutorKey,
                  allowedKinds: ctx.def.memoryPolicy.kinds,
                  effectKey,
                  effectTx,
                }),
              { external: false, cap: "memories" },
            );
            const counter = alreadyCounted ? null : countsAsWrite(name, result);
            if (counter) ctx.state.writes[counter] += 1;
            return result;
          }
          // Wave E (S11): write tools — per-session caps enforced HERE so
          // the cap survives stateless turns via agent_state.writes.
          if (WRITE_TOOLS.has(name as AgentToolId) && this.deps.runWriteTool) {
            if (name === "file_evidence" && ctx.state.writes.evidence >= WRITE_CAPS.evidence) {
              return { error: capReachedRefusal("evidence") };
            }
            if (
              name === "propose_recommendation" &&
              ctx.state.writes.proposals >= WRITE_CAPS.proposals
            ) {
              return { error: capReachedRefusal("proposals") };
            }
            const cap: WriteCapCounter | undefined =
              name === "file_evidence" ? "evidence" : name === "propose_recommendation" ? "proposals" : undefined;
            const { result, alreadyCounted } = await this.runEffect(
              name,
              ctx,
              (effectKey, effectTx) =>
                this.deps.runWriteTool!(name, args, {
                  tenantId: ctx.tenantId,
                  sessionId: ctx.sessionId,
                  learnerId: ctx.learnerId,
                  tutorKey: ctx.tutorKey,
                  observation: ctx.observation,
                  effectKey,
                  effectTx,
                }),
              // The proposal is an outbound POST (external); evidence is a row.
              { external: name === "propose_recommendation", cap },
            );
            // Count only effective writes — a validation error costs
            // nothing — and never an identity already counted (a replay of
            // the crashed run's row that the recovery seeded).
            const counter = alreadyCounted ? null : countsAsWrite(name, result);
            if (counter) ctx.state.writes[counter] += 1;
            return result;
          }
          return { error: `tool "${name}" is not executable here` };
      }
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }
}
