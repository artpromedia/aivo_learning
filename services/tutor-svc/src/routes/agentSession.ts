/**
 * Wave E (S9) — tutor agent session routes.
 *
 *   POST /api/tutor/agent/session/open                 — start an agent session
 *   POST /api/tutor/agent/session/:sessionId/turn      — one observation → one decision
 *   POST /api/tutor/agent/session/:sessionId/close     — finish (learner done / player unmount)
 *
 * Callers are the web BFF (x-service-token) — session/role/scope/consent are
 * enforced there; this service re-anchors tenant via the learner row. The
 * routes are a thin shell: all decision logic lives in
 * `agent/orchestrator.ts` (unit-tested with faked deps), and the ai-svc
 * model turn is invoked over the shared X-Internal-Auth contract.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import type { FastifyInstance } from "fastify";
import { and, asc, desc, eq, gt, isNull, or, sql } from "drizzle-orm";
import {
  tutorSessions,
  tutorDecisionTraces,
  tutorSessionEvidence,
  tutorMemories,
  tutorAgentOutcomes,
  tutorLearningPlans,
  tutorOutcomeRecords,
  lookupGoverningProfile,
} from "@aivo/db";
import { refusalForLookup } from "../lib/instructional-context.js";
import {
  canonicalSubjectForTutor,
  negotiateFunctioningLevelDetailed,
  planReadinessOf,
  resolveCanonicalTeachingContext,
  selectPlanningBand,
} from "../lib/canonical-context.js";
import { createLogger } from "@aivo/observability";
import { namedResponseLanguage } from "../lib/response-language.js";
import { internalServiceHeaders } from "@aivo/security";
import type { TutorFunctioningLevel } from "@aivo/tutor-sdk";
import {
  AgentOrchestrator,
  initialAgentState,
  type AgentSessionState,
  type AiTurnResult,
  type LessonObservation,
  type OrchestratorDeps,
} from "../agent/orchestrator.js";
import {
  fetchBrainContext as fetchBrainContextShared,
  fetchBrainContextDetailed as fetchBrainContextDetailedShared,
  brainIdentityFrom,
  type BrainContextFetch,
} from "../lib/brain.js";
import { executeDomainTool } from "../agent/tools.js";
import { makePgAgentStore } from "../agent/decision-store.js";
import { executeWriteTool, type WriteToolDeps } from "../agent/write-tools.js";
import { executeRememberTool, type MemoryDeps } from "../agent/memory.js";
import { getTutorDefinition } from "../modes/registry.js";
import { getTutorAgentProfile } from "../agent/profiles.js";
import { getPedagogyPack } from "../agent/pedagogy/registry.js";
import { renderPedagogyContext } from "../agent/pedagogy-context.js";
import { resolveTutorAgentGate } from "../agent/tutor-controls.js";
import {
  admitByLifecycle,
  getTutorLifecycleDetailed,
  toolDisabledError,
} from "../agent/tutor-lifecycle.js";
import { agenticGate } from "../agent/eval-gate.js";
import {
  tutorAgenticModeFlagOn,
  TUTOR_AGENTIC_FLAG_OFF_REASON,
} from "../agent/agentic-availability.js";
import {
  gateClientGradeOverrides,
  negotiateFunctioningLevel,
  normalizeGradeBand,
  type DeliveryLevelSource,
} from "../lib/learnerContext.js";
import { resolveMemoryConsent } from "../lib/personalizationConsent.js";
import {
  normalizeOfferedResponseModes,
  refreshSessionTeaching,
  resolveSessionDeliveryLevel,
  resolveSessionSubject,
  resolveSessionTeaching,
  sessionTeachingRefusalBody,
  type SessionDeliveryLevelSource,
  type SessionTeaching,
  type SessionTeachingResolution,
} from "../lib/teaching-contract.js";
import { composeAndPersistPlanForSession, loadLatestPlanRow } from "./learningPlan.js";
import { agentOpenClaim } from "../lib/agent-open-binding.js";
import { composeOutcomeRecord } from "../agent/outcome-updater.js";
import {
  teachingContractReceiptView,
  type TutorLearningPlanV2,
  type TutorOutcomeRecordV1,
} from "@aivo/aivo-intelligence-contracts";

/**
 * The audit row and the open response keep the delivery-level source
 * vocabulary older readers know. The governed context is its own source;
 * the brain's per-subject and aggregate levels keep their existing labels.
 */
const LEGACY_DELIVERY_SOURCE: Record<SessionDeliveryLevelSource, DeliveryLevelSource> = {
  trusted_service_override: "trusted_service_override",
  governed_subject_context: "governed_subject_context",
  brain_subject_level: "brain_flp",
  brain_alignment_subject_level: "brain_alignment",
  brain_aggregate_level: "brain_flp",
  grade_band: "grade_band",
  default: "default",
};
import { resolveTenantIdForLearner } from "../lib/tenant.js";
import { emitTutorAudit } from "../lib/audit.js";
import { loadAuthorizedLearner } from "../lib/scope.js";
import {
  CLIENT_SCORE_KEYS,
  resolveLessonShellVerdict,
  type LessonShellStepReceipt,
} from "../lib/receipt-observation.js";
import {
  checkLearnerSessionAccess,
  meterTutorSessionStart,
  sessionDenialPayload,
} from "../lib/entitlements.js";
import {
  heartbeatUsageForLessonSession,
  completeUsageForLessonSession,
} from "@aivo/entitlement-runtime";
import { isTutorKey } from "@aivo/billing-entitlements";
import { loadDapeProfile } from "../lib/dape.js";
import { getActiveCurriculumFocus } from "./curriculum.js";
import {
  fetchCurriculumContext,
  isAuthoritativeCurriculumContext,
  legacyUploadsFallbackEnabled,
  toCurriculumFocus,
} from "../lib/curriculum-context.js";
import { TUTOR_SKU_TO_KEY } from "./chat.js";
import {
  agentSessionOpenSchema,
  agentSessionTurnSchema,
  agentSessionCloseSchema,
  agentMemoriesListSchema,
  agentMemoryDeleteSchema,
} from "./schemas.js";
import { tutorRouteLog } from "../lib/route-log.js";
import { holdUntilDiscoveryReleased } from "../lib/discovery-release.js";

const logger = createLogger("tutor-svc.agent-routes");

// ── Spec 4: adult session-review projections ────────────────────────────────
// Decision traces → adult-facing timeline rows. The projection is a pure,
// exported function so the leak contract is unit-testable: NO learner free
// text (observation digests, prompts, responses) and NO provider/model
// identifiers (modelId, deploymentId, artifactDigest) ever leave this shape.

/** Closed adult tier vocabulary — the ladder rung + serving mode mapped. */
export type AdultServedTier = "full" | "checkpoint" | "deterministic";

export interface AdultActionRow {
  seq: number;
  /** Validated action kind, or the decision class when no action ran. */
  kind: string;
  /** Short line from action fields (scaffold text, break minutes, modality).
   *  Empty when the action carries no adult-renderable field — never invented. */
  what: string;
  /** The stored rationale digest VERBATIM. Absent when none was stored. */
  why?: string;
  at: string | null;
  tier: AdultServedTier;
  /** True where servingMode / fallbackReason / the decision marks a fallback. */
  fallback: boolean;
}

const TIER_ORDER: readonly AdultServedTier[] = ["full", "checkpoint", "deterministic"];

function adultTierOf(rung: unknown, servingMode: unknown): AdultServedTier {
  if (servingMode === "deterministic_fallback" || servingMode === "unavailable") return "deterministic";
  if (rung === "checkpoint" || rung === "deterministic") return rung;
  return "full";
}

const clip = (v: unknown, max = 160): string => (typeof v === "string" ? v.slice(0, max) : "");

/** One decision-trace row → one adult timeline row (leak-safe projection). */
export function projectAdultActionRow(trace: {
  seq: number;
  action: unknown;
  rationale: string | null;
  decision: string;
  rung: string | null;
  servingMode: string | null;
  fallbackReason: string | null;
  createdAt: Date | string | null;
}): AdultActionRow {
  const action = (trace.action ?? null) as ({ kind?: unknown } & Record<string, unknown>) | null;
  const actionKind = typeof action?.kind === "string" ? action.kind : null;
  const decisionClass = String(trace.decision ?? "").split(":")[0] || "skipped";
  let what = "";
  switch (actionKind) {
    case "insert_scaffold":
      what = clip(action?.scaffold);
      break;
    case "remediate":
      what = clip(action?.focus);
      break;
    case "switch_modality":
      what = clip(action?.modality, 32);
      break;
    case "offer_break": {
      const seconds = Number(action?.duration_seconds);
      what = Number.isFinite(seconds) && seconds > 0 ? `${Math.max(1, Math.round(seconds / 60))} min` : "";
      break;
    }
    case "end_early":
      what = clip(action?.reason);
      break;
    case "present_surface":
      what = clip(action?.surface_type, 64);
      break;
    case "say":
      what = clip(action?.text, 140);
      break;
    default:
      what = "";
  }
  const why = clip(trace.rationale, 500).trim();
  const at =
    trace.createdAt instanceof Date
      ? trace.createdAt.toISOString()
      : typeof trace.createdAt === "string"
        ? trace.createdAt
        : null;
  const fallback =
    decisionClass === "fallback" ||
    Boolean(trace.fallbackReason) ||
    trace.servingMode === "hosted_fallback" ||
    trace.servingMode === "deterministic_fallback" ||
    trace.servingMode === "unavailable";
  return {
    seq: trace.seq,
    kind: actionKind ?? decisionClass,
    what,
    ...(why ? { why } : {}),
    at,
    tier: adultTierOf(trace.rung, trace.servingMode),
    fallback,
  };
}

/** Most degraded tier the session actually served at — never overclaims. */
export function mostDegradedTier(rows: readonly AdultActionRow[]): AdultServedTier | null {
  if (rows.length === 0) return null;
  let worst = 0;
  for (const row of rows) worst = Math.max(worst, TIER_ORDER.indexOf(row.tier));
  return TIER_ORDER[worst];
}

const adultSessionReadParams = {
  type: "object",
  required: ["sessionId"],
  additionalProperties: true,
  properties: { sessionId: { type: "string" } },
} as const;

const agentSessionActionsSchema = {
  tags: ["Tutor Agent"],
  operationId: "tutorAgentSessionActionsList",
  summary: "GET /api/tutor/agent/sessions/:sessionId/actions",
  params: adultSessionReadParams,
  response: { 200: { type: "object", additionalProperties: true }, 404: { type: "object", additionalProperties: true } },
} as const;

const agentSessionEvidenceSchema = {
  tags: ["Tutor Agent"],
  operationId: "tutorAgentSessionEvidenceList",
  summary: "GET /api/tutor/agent/sessions/:sessionId/evidence",
  params: adultSessionReadParams,
  response: { 200: { type: "object", additionalProperties: true }, 404: { type: "object", additionalProperties: true } },
} as const;

const IS_PROD = process.env.NODE_ENV === "production";
const AI_SVC_URL = process.env.AI_SVC_URL ?? "http://localhost:3004";
const INTERNAL_AI_TOKEN =
  internalSenderSecret("INTERNAL_AI_TOKEN");
if (IS_PROD && !INTERNAL_AI_TOKEN) {
  throw new Error(
    "tutor-svc: INTERNAL_AI_TOKEN must be set in production (shared with ai-svc tutor-agent routes).",
  );
}

/** Server-side budget for one ai-svc turn. The lesson player enforces its
 *  own 1500ms render deadline; this cap only stops a hung upstream from
 *  pinning a connection — the ladder handles ordinary slowness. */
const AGENT_TURN_TIMEOUT_MS = parseInt(process.env.AGENT_TURN_TIMEOUT_MS || "4000", 10);

const TUTOR_KEY_TO_SKU: Record<string, string> = Object.fromEntries(
  Object.entries(TUTOR_SKU_TO_KEY).map(([sku, key]) => [key, sku]),
);

const BEAT_KINDS = new Set([
  "welcome",
  "goal",
  "story",
  "micro",
  "example",
  "guided",
  "check",
  "celebrate",
  "progress",
  "next",
]);

/** The observation fields a client is trusted to report: where it is in
 *  the lesson, what it showed, what the learner said and how long it took.
 *  The verdict block is filled in by the route from the scoring receipt. */
export type ClientLessonObservation = Omit<
  LessonObservation,
  "isCorrect" | "attemptsOnBeat" | "hintsUsed" | "scaffoldsUsed" | "recentMissStreak"
>;

export type ParsedTurnObservation =
  | { ok: true; observation: ClientLessonObservation; receipt: LessonShellStepReceipt }
  | {
      ok: false;
      code: "invalid_observation" | "receipt_required" | "client_scored_observation_rejected";
      error: string;
    };

/** Verdict-derived keys a turn body may never carry (A06): the durable
 *  outcome route's score keys plus the live signals the agent reads. */
const CLIENT_VERDICT_KEYS = [
  ...CLIENT_SCORE_KEYS,
  "attemptsOnBeat",
  "recentMissStreak",
  "expectedAnswer",
] as const;

/** Validate + normalise the observation body. A body that asserts its own
 *  verdict is refused distinctly; a well-formed one yields the client
 *  fields and the receipt the route resolves server-side. */
export function parseObservation(raw: unknown): ParsedTurnObservation {
  const invalid = (error: string): ParsedTurnObservation => ({
    ok: false,
    code: "invalid_observation",
    error,
  });
  if (!raw || typeof raw !== "object") return invalid("observation must be an object");
  const o = raw as Record<string, unknown>;
  for (const key of CLIENT_VERDICT_KEYS) {
    if (key in o) {
      return {
        ok: false,
        code: "client_scored_observation_rejected",
        error: `observation carries client-scored field "${key}" — send the scoring receipt instead`,
      };
    }
  }
  const beatIndex = Number(o.beatIndex);
  const totalBeats = Number(o.totalBeats);
  const beatKind = o.beatKind;
  if (!Number.isInteger(beatIndex) || beatIndex < 0) return invalid("beatIndex must be >= 0");
  if (!Number.isInteger(totalBeats) || totalBeats <= 0 || beatIndex >= totalBeats) {
    return invalid("totalBeats must be > beatIndex");
  }
  if (beatKind !== "guided" && beatKind !== "check") return invalid("beatKind must be guided|check");
  if (typeof o.prompt !== "string" || typeof o.learnerResponse !== "string") {
    return invalid("prompt and learnerResponse must be strings");
  }
  const beatKinds = Array.isArray(o.beatKinds)
    ? o.beatKinds.filter((k): k is LessonObservation["beatKinds"][number] =>
        BEAT_KINDS.has(String(k)),
      )
    : [];
  if (beatKinds.length > 0 && beatKinds.length !== totalBeats) {
    return invalid("beatKinds must cover every beat");
  }
  const r = (o.receipt ?? null) as Record<string, unknown> | null;
  if (
    !r ||
    typeof r !== "object" ||
    r.kind !== "lesson_shell_step" ||
    typeof r.lessonSessionId !== "string" ||
    !r.lessonSessionId ||
    typeof r.stepId !== "string" ||
    !r.stepId ||
    typeof r.clientEventId !== "string" ||
    !r.clientEventId
  ) {
    return {
      ok: false,
      code: "receipt_required",
      error:
        'observation.receipt must be { kind: "lesson_shell_step", lessonSessionId, stepId, clientEventId }',
    };
  }
  const num = (v: unknown): number | undefined =>
    typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined;
  return {
    ok: true,
    observation: {
      beatIndex,
      totalBeats,
      beatKind,
      beatKinds,
      prompt: o.prompt.slice(0, 2_000),
      learnerResponse: o.learnerResponse.slice(0, 2_000),
      secondsOnBeat: num(o.secondsOnBeat),
      skillId: typeof o.skillId === "string" ? o.skillId.slice(0, 200) : undefined,
      frustrationEvent: o.frustrationEvent === true ? true : undefined,
    },
    receipt: {
      kind: "lesson_shell_step",
      lessonSessionId: r.lessonSessionId.slice(0, 64),
      stepId: r.stepId.slice(0, 200),
      clientEventId: r.clientEventId.slice(0, 200),
      // C04: the canonical receipt id (verdict row id) when the client has it.
      ...(typeof r.receiptId === "string" && r.receiptId
        ? { receiptId: r.receiptId.slice(0, 64) }
        : {}),
    },
  };
}

async function defaultCallAiTurn(payload: Record<string, unknown>): Promise<AiTurnResult> {
  const res = await fetch(`${AI_SVC_URL}/api/ai/tutor-agent/turn`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Internal-Auth": INTERNAL_AI_TOKEN,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(AGENT_TURN_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`ai-svc tutor-agent turn returned ${res.status}`);
  return (await res.json()) as AiTurnResult;
}

/** S11 — ai-svc parent-summary composition. Null on ANY failure: the
 *  caller keeps its deterministic summary and the close never breaks. */
async function defaultComposeParentNote(
  payload: Record<string, unknown>,
): Promise<string | null> {
  try {
    const res = await fetch(`${AI_SVC_URL}/api/ai/tutor-agent/parent-summary`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Auth": INTERNAL_AI_TOKEN,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(2_500),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { summary?: string | null };
    return typeof body.summary === "string" && body.summary ? body.summary : null;
  } catch {
    return null;
  }
}

const RECOMMENDATION_SVC_URL = process.env.RECOMMENDATION_SVC_URL ?? "http://localhost:3066";

/** Drizzle-backed write-tool deps (S11).
 *
 *  CC-07 follow-up (NEW-TUTOR-AGENT-MODEL-WRITES-GRADEBOOK): the former
 *  supplemental-mastery dep that UPDATEd gradebook_entries.mastery_score
 *  from the model's delta is deleted. The model's signal is persisted on the
 *  tutor_session_evidence row ONLY — `tutor_session_evidence.mastery_delta`
 *  now holds the PROPOSED delta (status `proposed`) and no code path applies
 *  it. Official mastery moves only through learning-svc / mastery-svc
 *  server-verified grading or a human decision. */
export function makeWriteToolDeps(db: any): WriteToolDeps {
  return {
    async insertEvidence(row) {
      if (row.status !== "proposed") {
        throw new Error(`evidence row status must be "proposed" (got ${String(row.status)})`);
      }
      // C05: the effect identity rides on the row and the UNIQUE partial
      // index (migration 0287) makes a re-run of the same identity a no-op —
      // the writer itself refuses the duplicate, not a check-then-insert.
      // Fix round 3: the insert goes through the store's effect transaction
      // (`effectTx`) so the row commits together with the claim-fenced
      // ledger completion and rolls back when the claim was lost.
      const handle = (row.effectTx as typeof db | null | undefined) ?? db;
      await handle
        .insert(tutorSessionEvidence)
        .values({
          tenantId: row.tenantId,
          sessionId: row.sessionId,
          learnerId: row.learnerId,
          skillId: row.skillId,
          kind: row.kind,
          note: row.note,
          // Column semantics: the model's PROPOSED delta. Never applied.
          masteryDelta: row.proposedMasteryDelta,
          effectKey: row.effectKey,
        })
        .onConflictDoNothing({
          target: tutorSessionEvidence.effectKey,
          where: sql`"effect_key" IS NOT NULL`,
        });
    },
    async proposeRecommendation(input) {
      // ADR 0011: /propose requires a verified SERVICE identity — the
      // canonical header set (the historic bare call 401'd in production
      // and the agent read it as transport trouble).
      const res = await fetch(`${RECOMMENDATION_SVC_URL}/api/recommendations/propose`, {
        method: "POST",
        headers: internalServiceHeaders({
          serviceName: "tutor-svc",
          audience: "recommendation-svc",
          tenantId: (input as { tenantId?: string }).tenantId,
          // C05: the call's effect identity (tenant, learner, authorized
          // attempt, receipt, position, tool) is the idempotency key, so a
          // crash + retry or duplicate delivery proposes exactly once.
          idempotencyKey: `tutor-propose:${input.effectKey}`,
        }),
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(2_500),
      });
      if (res.status === 201 || res.status === 200) {
        // 201: created. 200 (fix round 3): the service already holds the
        // record filed under this idempotency key — a re-sent identity
        // (crash + retry) lands nothing twice and is reported as a replay.
        const body = (await res.json()) as {
          recommendation?: { id?: string };
          idempotentReplay?: boolean;
        };
        return {
          id: body.recommendation?.id,
          ...(res.status === 200 || body.idempotentReplay === true ? { idempotentReplay: true } : {}),
        };
      }
      // Policy refusals come back as structured rejections the model can
      // learn from; anything else is transport trouble → throw → { error }.
      if (res.status === 403 || res.status === 409 || res.status === 422 || res.status === 429) {
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          message?: string;
          existingId?: string;
        };
        return {
          rejected: body.error ?? `status_${res.status}`,
          detail: body.message ?? "",
          ...(typeof body.existingId === "string" && body.existingId ? { existingId: body.existingId } : {}),
        };
      }
      // Fix round 6: the status rides on the error so the write-tool layer
      // can tell a definitive refusal (auth / routing / request shape —
      // nothing filed) from an outcome the service alone knows.
      throw Object.assign(new Error(`recommendation-svc propose returned ${res.status}`), { status: res.status });
    },
  };
}

/** Drizzle-backed memory deps (S12). */
export function makeMemoryDeps(db: any): MemoryDeps {
  return {
    async insertMemory(input) {
      // C05: same identity discipline as the evidence writer (0287 unique
      // partial index on effect_key): a re-run never writes a second memory.
      // Fix round 3: inserted through the store's effect transaction so the
      // row commits with the claim-fenced ledger completion (or not at all).
      const handle = (input.effectTx as typeof db | null | undefined) ?? db;
      await handle
        .insert(tutorMemories)
        .values({
          tenantId: input.tenantId,
          learnerId: input.learnerId,
          tutorKey: input.tutorKey,
          kind: input.kind,
          content: input.content,
          sourceSessionId: input.sessionId,
          expiresAt: input.expiresAt,
          effectKey: input.effectKey,
        })
        .onConflictDoNothing({
          target: tutorMemories.effectKey,
          where: sql`"effect_key" IS NOT NULL`,
        });
    },
    async listMemories(input) {
      const rows = await db
        .select()
        .from(tutorMemories)
        .where(
          and(
            eq(tutorMemories.tenantId, input.tenantId),
            eq(tutorMemories.learnerId, input.learnerId),
            eq(tutorMemories.tutorKey, input.tutorKey),
            gt(tutorMemories.expiresAt, new Date()),
          ),
        )
        .orderBy(desc(tutorMemories.createdAt))
        .limit(input.k);
      return rows as Array<{
        id: string;
        kind: string;
        content: string;
        createdAt: Date;
        expiresAt: Date;
      }>;
    },
  };
}

// Uses the shared brain helper: authenticates with x-service-token and reads
// brain-svc's real (top-level, camelCased) shape — the old inline version sent
// no token (→401) and read a non-existent `state` wrapper, so it always
// returned `{}` and the agent never saw the learner's brain.
async function defaultFetchBrainContext(learnerId: string): Promise<Record<string, unknown>> {
  return fetchBrainContextShared(learnerId);
}

export function registerAgentSessionRoutes(
  app: FastifyInstance,
  db: any,
  depOverrides: Partial<OrchestratorDeps> & {
    /** F06a — typed profile-state fetch used by the open handler. */
    fetchBrainContextDetailed?: (learnerId: string) => Promise<BrainContextFetch>;
  } = {},
  routeOpts: {
    /** S11 — injectable for tests; default calls ai-svc /parent-summary. */
    composeParentNote?: (payload: Record<string, unknown>) => Promise<string | null>;
  } = {},
): void {
  const composeParentNote = routeOpts.composeParentNote ?? defaultComposeParentNote;
  // F06a: the open handler consumes the TYPED fetch so the profile state
  // (usable/stale/not_assessed/unauthorized/unavailable) is auditable. A
  // legacy dep-injected plain fetch is wrapped: a non-empty context is
  // usable, an empty one can only honestly be reported as unavailable.
  const fetchBrainContextDetailed: (learnerId: string) => Promise<BrainContextFetch> =
    depOverrides.fetchBrainContextDetailed ??
    (depOverrides.fetchBrainContext
      ? async (learnerId: string) => {
          const context = await depOverrides.fetchBrainContext!(learnerId);
          return {
            state: Object.keys(context).length > 0 ? "usable" : "unavailable",
            context,
          };
        }
      : fetchBrainContextDetailedShared);
  // C05: the session read / state save / trace insert PLUS the durable
  // decision record (atomic per-receipt claim with a bounded lease, locked
  // finalize) and the effect-identity ledger live in one drizzle store —
  // agent/decision-store.ts — so the turn's persistence contract is
  // testable against real Postgres and never depends on this process.
  const store: OrchestratorDeps["store"] = makePgAgentStore(db);

  const deps: OrchestratorDeps = {
    store: depOverrides.store ?? store,
    callAiTurn: depOverrides.callAiTurn ?? defaultCallAiTurn,
    fetchBrainContext: depOverrides.fetchBrainContext ?? defaultFetchBrainContext,
    // Authority and the required-support version are re-read for every NEW
    // turn through the shared governed lookup, the same way agent open, chat
    // and homework read them.
    resolveTeachingAuthority:
      depOverrides.resolveTeachingAuthority ??
      ((args) =>
        refreshSessionTeaching(db, {
          tenantId: args.tenantId,
          learnerId: args.learnerId,
          tutorKey: args.tutorKey,
          held: args.held,
          responseLanguage: args.responseLanguage ?? null,
          ...(args.offeredResponseModes !== undefined
            ? { offeredResponseModes: normalizeOfferedResponseModes(args.offeredResponseModes) }
            : {}),
          brainFetch: fetchBrainContextDetailed,
        })),
    getCurriculumFocus:
      depOverrides.getCurriculumFocus ??
      (async (learnerId: string, subject: string) => {
        // Shared-resolver first (assignment-backed precedence), legacy
        // weekly-focus upload only when the resolver has nothing
        // authoritative AND the WS4 legacy-fallback flag is still on —
        // same adoption as chat/homework sessions.
        try {
          const context = await fetchCurriculumContext(learnerId, subject);
          if (context && isAuthoritativeCurriculumContext(context)) {
            return toCurriculumFocus(context);
          }
          if (!legacyUploadsFallbackEnabled()) return null;
          const focus = await getActiveCurriculumFocus(db, learnerId, subject);
          if (focus) {
            logger.info("tutor_legacy_curriculum_focus_used", {
              learnerId,
              subject,
              surface: "agent_session_open",
            });
          }
          return focus;
        } catch {
          return null;
        }
      }),
    // Wave E (S10): the real domain adapters (math-recognizer-svc,
    // science-solver-svc, speech-eval-svc, in-process EF breakdown).
    runDomainTool:
      depOverrides.runDomainTool ?? ((name, args, ctx) => executeDomainTool(name, args, ctx)),
    // Wave E (S11): write tools — evidence ledger + recommendation proposal.
    runWriteTool:
      depOverrides.runWriteTool ??
      ((name, args, ctx) => executeWriteTool(name, args, ctx, makeWriteToolDeps(db))),
    // Wave E (S12): episodic memory — write + top-k retrieval.
    runMemoryTool:
      depOverrides.runMemoryTool ??
      ((args, ctx) => executeRememberTool(args, ctx, makeMemoryDeps(db))),
    retrieveMemories:
      depOverrides.retrieveMemories ?? ((input) => makeMemoryDeps(db).listMemories(input)),
    // A07: LIVE per-turn consent re-check against the canonical ledger, so a
    // mid-session revocation blocks the next memory read/write (the value the
    // session opened with is never trusted for the life of the session).
    resolveMemoryConsent:
      depOverrides.resolveMemoryConsent ??
      (async ({ tenantId, learnerId }) => {
        const d = await resolveMemoryConsent({ db, tenantId, learnerId });
        return { allowed: d.allowed, recordId: d.recordId };
      }),
    // Spec 5: per-tool operator kill switch — a disabled tool is skipped by
    // the dispatch exactly as if it errored (honest alternate path serves).
    isToolWithheld:
      depOverrides.isToolWithheld ??
      ((tutorKey: string, toolId: string) => toolDisabledError(db, tutorKey, toolId)),
    onRungDrop: depOverrides.onRungDrop,
    now: depOverrides.now,
  };
  const orchestrator = new AgentOrchestrator(deps);

  // ── POST /api/tutor/agent/session/open ────────────────────────────────
  app.post("/api/tutor/agent/session/open", { schema: agentSessionOpenSchema }, async (request, reply) => {
    // Operator rollout layer: the canonical manifest flag `tutorAgenticMode`
    // (env AIVO_FEATURE_TUTOR_AGENTIC_MODE) sits ON TOP of the evidence gate
    // below. Flag off → the same fail-closed refusal, with a distinct
    // operator-readable reason. The flag can only WITHHOLD the surface —
    // turning it on never bypasses the gate, which is always consulted next.
    if (!tutorAgenticModeFlagOn()) {
      return reply.code(403).send({
        error: `agentic mode is not enabled: ${TUTOR_AGENTIC_FLAG_OFF_REASON}`,
        code: "AGENTIC_DISABLED",
      });
    }
    // PR3-P1-05: agentic mode is evidence-gated. An operator flag alone can
    // never enable it — a current, integrity-verified PASS scorecard from
    // `pnpm agent:eval` is required, else the session is refused with the
    // operator-readable reason (deterministic tutoring is unaffected).
    const agenticDecision = agenticGate();
    if (!agenticDecision.enabled) {
      return reply.code(403).send({ error: `agentic mode is not enabled: ${agenticDecision.reason}`, code: "AGENTIC_DISABLED" });
    }
    const body = (request.body ?? {}) as Record<string, unknown>;
    const learnerId = typeof body.learnerId === "string" ? body.learnerId : "";
    const tutorKey = typeof body.tutorKey === "string" ? body.tutorKey : "";
    if (!learnerId || !tutorKey) {
      return reply.code(400).send({ error: "learnerId and tutorKey required" });
    }

    const def = getTutorDefinition(tutorKey);
    if (!def) return reply.code(404).send({ error: `unknown tutor "${tutorKey}"` });
    if (!def.toolset || !def.actionPolicy) {
      return reply.code(409).send({ error: `tutor "${tutorKey}" has no agent policy` });
    }

    // All-Tutors program: PER-TUTOR gate layered after the global gates —
    // active contract-valid profile + AGENT_ENABLED_TUTORS certification
    // boundary + operator pause/kill switch. One tutor's withdrawal never
    // touches the other thirteen.
    const tutorGate = await resolveTutorAgentGate(tutorKey, db);
    if (!tutorGate.available) {
      // An authority OUTAGE (unreadable switch/lifecycle store) is a typed
      // 503, distinguishable from a policy refusal: the client may retry; it
      // must never read it as "disabled by an operator".
      if (tutorGate.reasonCode === "tutor_authority_unavailable") {
        return reply.code(503).send({
          error: `agentic availability for ${tutorKey} cannot be verified right now: ${tutorGate.reason}`,
          code: "AGENTIC_UNAVAILABLE",
          reasonCode: tutorGate.reasonCode,
        });
      }
      return reply.code(403).send({
        error: `agentic mode is not enabled for ${tutorKey}: ${tutorGate.reason}`,
        code: "AGENTIC_DISABLED_FOR_TUTOR",
        reasonCode: tutorGate.reasonCode,
      });
    }

    // Spec 5: the persisted lifecycle store is CONSUMED here — a persisted
    // stage outside the learner-facing ladder refuses agentic (the gate
    // above already caught it; this also enforces the ROLLOUT percent,
    // which needs the learnerId: stable learner-hash mod 100 < percent, so
    // the same learner never flaps across turns. Canary cohort exclusions
    // are future policy — nothing enforces them yet and nothing claims to.
    // Absent row = registry state governs (exactly the pre-store behavior);
    // an UNREADABLE store is a typed outage, never "absent row" — admission
    // on a failed lifecycle read would let a persisted disable be bypassed
    // by taking its store down.
    const lifecycleRead = await getTutorLifecycleDetailed(db, tutorKey);
    if (lifecycleRead.state === "unavailable") {
      return reply.code(503).send({
        error: `agentic availability for ${tutorKey} cannot be verified right now — the lifecycle store is temporarily unreadable`,
        code: "AGENTIC_UNAVAILABLE",
        reasonCode: "tutor_authority_unavailable",
      });
    }
    const lifecycleAdmission = admitByLifecycle(lifecycleRead.row, learnerId);
    if (!lifecycleAdmission.admitted) {
      return reply.code(403).send({
        error: `agentic mode is not enabled for ${tutorKey}: ${lifecycleAdmission.reason}`,
        code: "AGENTIC_DISABLED_FOR_TUTOR",
        reasonCode: lifecycleAdmission.reasonCode,
      });
    }

    // Ownership gate: the BFF previously enforced this upstream, but the
    // route must not rely on the caller alone — re-anchor learner scope here.
    const authedLearner = await loadAuthorizedLearner(db, request, reply, learnerId);
    if (!authedLearner) return;

    const tenantId = await resolveTenantIdForLearner(request, db, learnerId);
    if (!tenantId) {
      return reply.code(400).send({ error: "Unable to resolve tenantId for learner" });
    }
    // Discovery release: no agent lesson before discovery is complete.
    if (await holdUntilDiscoveryReleased(db, reply, learnerId, tenantId)) return;

    // Profile Visibility & Recap §1: the same governed-profile outcomes as
    // the lesson shell and the homework helper — withdrawn consent / a
    // guardian change request opens no new adaptive session; an unreadable
    // profile is a recoverable refusal, never a session planned without the
    // learner's required accommodations.
    const governLookup = await lookupGoverningProfile(db, { tenantId, learnerId });
    const governRefusal = refusalForLookup(governLookup);
    if (governRefusal) return reply.code(governRefusal.status).send(governRefusal.body);

    // Server-side entitlement enforcement. A frontend lock badge is not a
    // security control: opening an agent session must verify the tutor is
    // included in the learner's EFFECTIVE plan (assignment → tenant
    // subscription → Free) and that weekly time remains on metered plans.
    // Service-token callers (BFF prefetch) are pre-authorized upstream and
    // bypass, matching the chat path.
    const canonicalTutorKey = isTutorKey(tutorKey) ? tutorKey : null;
    let gate: Awaited<ReturnType<typeof checkLearnerSessionAccess>> = null;
    if ((request as { auth?: { role?: string } }).auth?.role !== "service" && canonicalTutorKey) {
      gate = await checkLearnerSessionAccess({
        db,
        learnerId,
        tenantId,
        tutorKey: canonicalTutorKey,
      });
      if (gate && !gate.access.allowed) {
        return reply.code(403).send(sessionDenialPayload(gate.access));
      }
    }

    // F06a: the typed fetch distinguishes the five profile states instead
    // of collapsing them all to `{}`. Non-usable states still degrade to
    // deterministic tutoring (never a refusal) — but the STATE is recorded
    // in the audit row and the open response, so a fleet running without
    // adaptation is diagnosable instead of silent.
    const brainFetch = await fetchBrainContextDetailed(learnerId);
    const profileState = brainFetch.state;
    const brainContext = brainFetch.context;

    // PI-02: merge the governing approved revision's per-subject placements,
    // accessProfile, and requiredAccommodations onto brainContext so agent
    // planning never lags behind a newly approved profile revision.
    if (governLookup.status === "approved") {
      const govRev = governLookup.revision;
      const bc = brainContext as Record<string, unknown>;
      bc.learning_profile_revision_id = govRev.id;
      if (govRev.accessProfile && typeof govRev.accessProfile === "object") {
        bc.access_profile = { ...(bc.access_profile && typeof bc.access_profile === "object" ? (bc.access_profile as Record<string, unknown>) : {}), ...(govRev.accessProfile as Record<string, unknown>) };
      }
      const existingAcc = Array.isArray(bc.active_accommodations) ? (bc.active_accommodations as unknown[]) : [];
      if (governLookup.requiredAccommodations.length > 0) {
        bc.active_accommodations = [...new Set([...existingAcc, ...governLookup.requiredAccommodations])];
      }
      if (govRev.academicPlacements && typeof govRev.academicPlacements === "object") {
        const alignObj =
          bc.curriculum_alignment && typeof bc.curriculum_alignment === "object"
            ? ({ ...(bc.curriculum_alignment as Record<string, unknown>) } as Record<string, unknown>)
            : {};
        const levelsObj =
          alignObj.delivery_levels && typeof alignObj.delivery_levels === "object"
            ? ({ ...(alignObj.delivery_levels as Record<string, unknown>) } as Record<string, unknown>)
            : {};
        for (const [k, p] of Object.entries(govRev.academicPlacements as Record<string, { currentInstructionalLevel?: unknown }>)) {
          if (typeof p?.currentInstructionalLevel === "string" && !p.currentInstructionalLevel.includes(".")) {
            levelsObj[k] = p.currentInstructionalLevel;
          }
        }
        if (typeof govRev.enrolledGrade === "string" && !alignObj.grade_band) {
          alignObj.grade_band = govRev.enrolledGrade;
        }
        alignObj.delivery_levels = levelsObj;
        bc.curriculum_alignment = alignObj;
      }
    }

    // Four-area Discovery P04 (NEW-agent-session-resolver-and-client-grade):
    // client-supplied grade signals are honoured ONLY for a trusted SERVICE
    // caller (BFF), after normalizeGradeBand validation. For a learner or parent
    // token they are IGNORED and audited — a learner must never raise or lower
    // their own delivery band, grade or functioning level through the body.
    const isServiceCaller = (request as { auth?: { role?: string } }).auth?.role === "service";
    const trusted = gateClientGradeOverrides(body, isServiceCaller);
    const { deliveryLevel: trustedDeliveryLevel, gradeBand: trustedGradeBand } = trusted;
    const ignoredClientOverrides = trusted.ignored;
    if (ignoredClientOverrides.length > 0) {
      logger.warn("agent session: ignored client-supplied grade overrides (non-service token)", {
        learnerId,
        role: (request as { auth?: { role?: string } }).auth?.role ?? null,
        ignored: ignoredClientOverrides,
      });
    }

    const requestedLevel =
      trusted.functioningLevel ||
      (brainContext as { functioning_level_profile?: { level?: string } })
        .functioning_level_profile?.level ||
      "STANDARD";

    const subject = String(def.subjects[0] ?? "math");
    // The subject this session is FOR. A tutor that owns two subjects (Sage:
    // reading and writing; Compass: executive function and life skills) used
    // to resolve its FIRST one for every session, so a writing session was
    // planned from the reading placement. A requested subject the tutor owns
    // is honoured; anything else falls back to the tutor's first subject.
    const sessionSubject = resolveSessionSubject(tutorKey, body.subject);
    // B05: ONE server-owned teaching context for this (tenant, learner,
    // subject): governed per-subject instructional level with provenance,
    // presentation grade, accommodations and verified response methods.
    // Every planner below reads from it; the raw body never selects a band.
    const canonical = await resolveCanonicalTeachingContext(db, {
      tenantId,
      learnerId,
      subject: sessionSubject.canonical ?? canonicalSubjectForTutor(tutorKey, def),
      brainFetch: fetchBrainContextDetailed,
      lookup: governLookup,
      fallbackBrainContext: brainContext as Record<string, unknown>,
      enrolledGrade: (authedLearner as { gradeLevel?: string | null } | null)?.gradeLevel ?? null,
    });

    // B06: a NON_VERBAL / PRE_SYMBOLIC learner is never silently negotiated
    // to a verbal level. A less supportive level is accepted only when the
    // access profile verifies a response method the learner can use.
    const negotiation = negotiateFunctioningLevelDetailed(requestedLevel as TutorFunctioningLevel, def, {
      responseModes: canonical.responseModes,
      communicationAccessMode: canonical.communicationAccessMode,
    });
    if (!negotiation.ok || !negotiation.negotiated) {
      if (negotiation.reason === "tutor_declares_no_levels") {
        return reply.code(409).send({ error: `tutor ${def.id} declares no functioning levels` });
      }
      return reply.code(409).send({
        error: `tutor ${def.id} does not support ${negotiation.requested} and no usable non-verbal response method is verified for this learner`,
        code: "functioning_level_unsupported",
        requestedLevel: negotiation.requested,
        nearestSupportedLevel: negotiation.negotiated,
        verifiedResponseMethods: negotiation.usableResponseMethods,
        recovery: {
          action: "use_compatible_mode",
          message: "Open a tutor or lesson shell that supports this functioning level, or record the learner's usable response method (touch, switch, eye gaze, AAC or partner-assisted) on the access profile.",
        },
      });
    }
    const negotiated = negotiation.negotiated;
    try {
      const focus = await deps.getCurriculumFocus(learnerId, subject);
      if (focus) (brainContext as Record<string, unknown>).curriculum_focus = focus;
    } catch {
      // best-effort enrichment only
    }
    // S13: Vigor branches on DAPE — load the profile like the chat path
    // does so the agent's context (and snapshot tool) carries it.
    if (tutorKey === "vigor") {
      try {
        const dapeProfile = await loadDapeProfile(db, learnerId);
        if (dapeProfile.active) {
          (brainContext as Record<string, unknown>).dape_profile = dapeProfile;
        }
      } catch {
        // best-effort enrichment only
      }
    }
    if (trustedGradeBand) {
      (brainContext as Record<string, unknown>).grade_band = trustedGradeBand;
    }

    // F06b + P04: the delivery level derives from the profile the server already
    // holds; a body override is honoured ONLY for a trusted service caller
    // (validated), recorded as `trusted_service_override`. The "3" default is a
    // LAST resort that names itself in the audit row.
    const gatedBody: Record<string, unknown> = {
      ...body,
      deliveryLevel: trustedDeliveryLevel ?? undefined,
      gradeBand: trustedGradeBand ?? undefined,
    };
    // ONE resolution: the governed per-subject context decides the delivery
    // level, exactly as it decides the planning band below. The previous
    // second resolver could pick the learner's AGGREGATE level ahead of this
    // subject's own, forwarded whatever spelling was stored, and ended in a
    // literal "3"; its answer was what the session and ai-svc then used.
    const sessionLevel = resolveSessionDeliveryLevel({
      trustedOverride: trustedDeliveryLevel,
      governedBand: canonical.instructionalBand,
      governed: canonical.governance === "governed" && canonical.instructionalBandSource !== "not_assessed",
      brainContext: brainContext as Record<string, unknown>,
      subjectKeys: [...new Set([sessionSubject.canonical, subject].filter((k): k is string => Boolean(k)))],
      normalize: normalizeGradeBand,
    });
    const deliveryLevel = sessionLevel.level;
    const deliveryLevelSource: DeliveryLevelSource = LEGACY_DELIVERY_SOURCE[sessionLevel.source];

    // The session's teaching contract, resolved BEFORE anything is written:
    // a required way of responding that cannot be delivered by the client
    // surface refuses the open as a recoverable access barrier — never a
    // session that silently lacks an approved support. When an explicit active
    // IEP goal is requested, bind `approved_individualized` fail-closed.
    const rawOfferedModes =
      body.offeredResponseModes ??
      (body.clientCapabilities && typeof body.clientCapabilities === "object"
        ? (body.clientCapabilities as Record<string, unknown>).responseModes
        : undefined);
    const offeredResponseModes = normalizeOfferedResponseModes(rawOfferedModes);
    const requestedIepGoalId =
      typeof body.iepGoalId === "string" && body.iepGoalId.trim().length > 0
        ? body.iepGoalId.trim()
        : null;

    const openedTeaching = await resolveSessionTeaching(db, {
      tenantId,
      learnerId,
      tutorKey,
      subjectRequested: sessionSubject.requested,
      lookup: governLookup,
      ...(offeredResponseModes !== null ? { offeredResponseModes } : {}),
      ...(requestedIepGoalId ? { iepGoalId: requestedIepGoalId } : {}),
      // The brain was already fetched for this open: reuse it.
      brainFetch: async () => brainFetch,
      learnerGradeLevel: (authedLearner as { gradeLevel?: string | null } | null)?.gradeLevel ?? null,
    }).catch(
      (): SessionTeachingResolution => ({
        status: "unavailable",
        reason: "resolution_error",
        requiredAccommodations:
          governLookup.status === "approved" || governLookup.status === "none_on_file"
            ? [...(governLookup.requiredAccommodations ?? [])]
            : [],
      }),
    );
    if (openedTeaching.status === "refused") {
      return reply.code(openedTeaching.httpStatus).send(sessionTeachingRefusalBody(openedTeaching));
    }
    let sessionTeaching: SessionTeaching | null = openedTeaching.status === "unavailable" ? null : openedTeaching.teaching;
    const lessonRunId = typeof body.lessonRunId === "string" ? body.lessonRunId : null;
    // A07: tutor memory is gated on a CURRENT server decision from the
    // canonical ai_personalization ledger — NEVER a client-declared body
    // boolean. `body.consents` is ignored for this decision (a learner or any
    // caller cannot self-assert consent). Absent/declined/expired/revoked all
    // resolve to memory OFF while ordinary profile-based practice still works.
    // Re-evaluated live on every turn (orchestrator.resolveMemoryConsent), so
    // a mid-session revocation blocks the next read/write.
    const memoryConsent = await resolveMemoryConsent({ db, tenantId, learnerId });
    const agentState = initialAgentState({
      tutorKey,
      negotiatedLevel: negotiated,
      deliveryLevel,
      lessonRunId,
      aiPersonalizationConsent: memoryConsent.allowed,
      teaching: sessionTeaching,
    });

    const [session] = await db
      .insert(tutorSessions)
      .values({
        tenantId,
        learnerId,
        tutorSku: TUTOR_KEY_TO_SKU[tutorKey] ?? `AGENT_${tutorKey.toUpperCase()}`,
        tutorName: def.persona.name,
        sessionType: "agent_lesson",
        functioningLevel: negotiated,
        brainContext,
        // AIVO-P1-11: typed revision provenance (see chat.ts).
        ...brainIdentityFrom(brainContext),
        messages: [],
        agentState,
      })
      .returning();

    // F06c: bind the pre-session learning plan at open, server-side — the
    // production client never calls POST /plan. Best-effort: an unplannable
    // tutor or missing reviewed pack never blocks the session (deterministic
    // tutoring is the designed degradation), and POST /plan stays idempotent
    // against the row this writes.
    // The outcome is recorded on the open audit: a session bound to a lesson
    // run whose objective has no tutor-svc mapping or content runs without
    // a plan, and operators can see exactly why.
    // B05: the planning band comes from the canonical context (trusted
    // service override → governed per-subject level → the resolved delivery
    // level), and composition receives the GATED body — the raw client body
    // can no longer smuggle a gradeBand/contentPack past the gate above.
    const planningBand = selectPlanningBand({
      trustedOverride: trustedGradeBand,
      canonical,
      resolvedDeliveryLevel: deliveryLevel,
    });
    let planBinding: { outcome: string; reason?: string; detail?: string } = { outcome: "not_attempted" };
    let boundPlan: TutorLearningPlanV2 | null = null;
    try {
      const composed = await composeAndPersistPlanForSession(db, request, session, gatedBody, {
        planningBand: planningBand.band,
        planningBandSource: planningBand.source,
        trustBodyGradeBand: isServiceCaller,
      });
      if (composed.outcome === "created" || composed.outcome === "existing") boundPlan = composed.plan;
      planBinding = {
        outcome: composed.outcome,
        ...(composed.outcome === "objective_unmapped" ? { reason: composed.reason } : {}),
        ...("detail" in composed && typeof composed.detail === "string" ? { detail: composed.detail } : {}),
      };
    } catch (err) {
      const code = (err as { code?: unknown } | null)?.code;
      planBinding = { outcome: typeof code === "string" ? code : "error", detail: err instanceof Error ? err.message : String(err) };
      tutorRouteLog.logger.warn(
        { err, sessionId: session.id },
        "plan-at-open composition failed (non-blocking)",
      );
    }
    // The closed outcome/reason pair is what leaves the server (audit row,
    // open claim, plan readiness); a free-text composition detail stays in
    // the server log only.
    const planBindingClaim: { outcome: string; reason?: string } = {
      outcome: planBinding.outcome,
      ...(planBinding.reason ? { reason: planBinding.reason } : {}),
    };
    if (planBinding.detail && planBinding.outcome !== "created" && planBinding.outcome !== "existing") {
      // The closed outcome/reason only: the free-text detail can carry a raw
      // driver message (a thrown composition error is logged, reduced, above).
      tutorRouteLog.logger.info(
        { sessionId: session.id, outcome: planBinding.outcome, reason: planBinding.reason ?? null },
        "plan-at-open did not bind a plan",
      );
    }
    const planReadiness = planReadinessOf(planBindingClaim, lessonRunId);

    // Bind the composed plan's objective into the teaching contract (unless
    // the session is already explicitly bound to an approved individualized
    // IEP goal, which must NEVER be overwritten by a generic curriculum objective).
    if (
      boundPlan &&
      sessionTeaching &&
      sessionTeaching.contract.objective.kind !== "approved_individualized"
    ) {
      const objective = boundPlan.objective;
      const standard = objective.standardRefs?.[0];
      const rebound = await resolveSessionTeaching(db, {
        tenantId,
        learnerId,
        tutorKey,
        subjectRequested: sessionTeaching.subjectRequested,
        lookup: governLookup,
        ...(offeredResponseModes !== null ? { offeredResponseModes } : {}),
        brainFetch: async () => brainFetch,
        learnerGradeLevel: (authedLearner as { gradeLevel?: string | null } | null)?.gradeLevel ?? null,
        held: sessionTeaching,
        objective: {
          kind: "enrolled_curriculum",
          targetObjectiveId: objective.objectiveId,
          standardCode: standard?.code ?? null,
          framework: standard?.framework ?? null,
          subjectId: objective.subjectId,
        },
      }).catch((): SessionTeachingResolution => ({ status: "unchanged", teaching: sessionTeaching! }));
      if (rebound.status === "resolved") {
        sessionTeaching = rebound.teaching;
        try {
          await db
            .update(tutorSessions)
            .set({ agentState: { ...agentState, teaching: sessionTeaching } })
            .where(eq(tutorSessions.id, session.id));
        } catch (err) {
          // The session keeps the open-time contract; the first turn
          // re-resolves and persists the objective-bound one.
          tutorRouteLog.logger.warn({ err, sessionId: session.id }, "teaching contract objective bind was not persisted");
        }
      }
    }

    // SG12: the open response and the audit row state what this open
    // ACHIEVED — a bound plan (for the lesson run, or tutor-led) or
    // conversation only, with a closed reason — never an unconditional
    // "full".
    const openClaim = agentOpenClaim(planBindingClaim, { lessonRunId });

    // Meter usage-limited (Free) learners: reserve a chunk of the weekly
    // pool tied to this agent session. Turns heartbeat it; close reconciles
    // and releases the remainder.
    let usage: Awaited<ReturnType<typeof meterTutorSessionStart>> = null;
    if (gate?.access.allowed && gate.access.usageLimited && canonicalTutorKey) {
      try {
        usage = await meterTutorSessionStart({
          db,
          learnerId,
          tenantId,
          gate,
          tutorKey: canonicalTutorKey,
          sessionId: session.id,
          sourcePlatform: "learner_app",
        });
      } catch (err) {
        tutorRouteLog.logger.warn(
          { err, sessionId: session.id },
          "agent session usage reservation failed (non-blocking)",
        );
      }
    }

    await emitTutorAudit({
      db,
      request,
      eventType: "TUTOR_AGENT_SESSION_OPENED",
      tenantId,
      learnerId,
      sessionId: session.id,
      details: {
        tutorKey,
        lessonRunId,
        // Free text (planBinding.detail) never lands on the audit row or the
        // wire; only the closed outcome/reason vocabulary does.
        planBinding: planBindingClaim,
        openRung: openClaim.rung,
        openBindingState: openClaim.binding.state,
        degradedReason: openClaim.degradedReason,
        teachingMode: planReadiness.teachingMode,
        functioningLevel: negotiated,
        functioningLevelNegotiation: negotiation.kind,
        profileState,
        deliveryLevel,
        deliveryLevelSource,
        // B05: the canonical per-subject level the plan was selected at.
        instructionalLevel: {
          subject: canonical.subject.canonical ?? canonical.subject.requested,
          band: canonical.instructionalBand,
          source: canonical.instructionalBandSource,
          presentationGrade: canonical.presentationGrade,
          governance: canonical.governance,
          measurementState: canonical.measurement.state,
        },
        planningBand: planningBand.band,
        planningBandSource: planningBand.source,
        // P04: client-supplied grade overrides ignored for a non-service token.
        ...(ignoredClientOverrides.length > 0 ? { ignoredClientOverrides } : {}),
      },
    });

    // D1 adapter contract: the wire carries the same delivery-level
    // provenance the audit row records, plus the learner's approved brain
    // revision — the client renders a "personalized" claim only from a
    // usable profile with a real revision, never from the persona version.
    const learnerProfileRevision =
      profileState === "usable" ? brainIdentityFrom(brainContext).brainVersion : null;
    return {
      sessionId: session.id,
      tutorKey,
      tutorName: def.persona.name,
      negotiatedLevel: negotiated,
      profileState,
      profileRevision: learnerProfileRevision,
      deliveryLevel,
      deliveryLevelSource,
      // SG12: the OPEN claim — "full" only with a bound plan, otherwise
      // "conversation" with a closed degradedReason and the binding state.
      rung: openClaim.rung,
      degradedReason: openClaim.degradedReason,
      binding: openClaim.binding,
      // B06: honest plan readiness. `teachingMode` tells the client whether
      // this session carries a validated, target-bound plan or is
      // conversation-only help; an assigned lesson without a binding names
      // its recovery and can never complete as taught/mastered.
      planReadiness,
      instructionalLevel: {
        subject: canonical.subject.canonical ?? canonical.subject.requested,
        band: canonical.instructionalBand,
        source: canonical.instructionalBandSource,
        presentationGrade: canonical.presentationGrade,
        governance: canonical.governance,
        measurementState: canonical.measurement.state,
        planningBand: planningBand.band,
        planningBandSource: planningBand.source,
      },
      functioningLevelNegotiation: {
        requested: negotiation.requested,
        negotiated: negotiation.negotiated,
        kind: negotiation.kind,
        verifiedResponseMethods: negotiation.usableResponseMethods,
      },
      profileVersion: getTutorAgentProfile(tutorKey)?.profileVersion ?? null,
      // The scope every turn of this session is composed from and validated
      // against: exact grade, the one subject, the objective, the language,
      // the plan revision and the required supports. Content-free. Null when
      // no contract could be built — those turns run on legacy fields and
      // say so on each decision.
      teaching: sessionTeaching
        ? {
            ...teachingContractReceiptView(sessionTeaching.contract),
            subjectSource: sessionTeaching.contract.subject.source,
            deliveryLevelResolved: sessionLevel.resolved,
          }
        : { state: "unavailable", deliveryLevelResolved: sessionLevel.resolved },
      ...(usage ? { usage } : {}),
    };
  });

  // ── POST /api/tutor/agent/session/:sessionId/turn ─────────────────────
  app.post("/api/tutor/agent/session/:sessionId/turn", { schema: agentSessionTurnSchema }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as Record<string, unknown>;
    const learnerId = typeof body.learnerId === "string" ? body.learnerId : "";
    const parsed = parseObservation(body.observation);
    if (!parsed.ok && parsed.code !== "invalid_observation") {
      return reply.code(400).send({ error: parsed.code, message: parsed.error });
    }
    if (!learnerId || !parsed.ok) {
      return reply.code(400).send({ error: "learnerId and a valid observation are required" });
    }

    const authedLearner = await loadAuthorizedLearner(db, request, reply, learnerId);
    if (!authedLearner) return;
    if (await holdUntilDiscoveryReleased(db, reply, learnerId, authedLearner.tenantId)) return;

    // Red-team G07: a voice recording rides on the AUTHENTICATED request —
    // never on a model tool call — and is validated here before any tool can
    // use it. The capture identifiers are what the live ASR contract
    // (speech-eval-svc → ai-svc transcription) requires.
    let voiceCapture:
      | { audioBase64: string; mimeType?: string; sessionId: string; turnId: string; captureGeneration: string }
      | undefined;
    const rawCapture = body.voiceCapture as Record<string, unknown> | undefined;
    if (rawCapture && typeof rawCapture === "object") {
      const str = (k: string, max: number) =>
        typeof rawCapture[k] === "string" ? String(rawCapture[k]).slice(0, max) : "";
      const audioBase64 = typeof rawCapture.audioBase64 === "string" ? rawCapture.audioBase64 : "";
      // ~3 MB of base64 (~2.2 MB audio) is plenty for one spoken turn.
      if (!audioBase64 || audioBase64.length > 3_000_000) {
        return reply.code(400).send({ error: "voiceCapture.audioBase64 missing or too large" });
      }
      const sessionIdField = str("sessionId", 160);
      const turnId = str("turnId", 160);
      const captureGeneration = str("captureGeneration", 160);
      if (!sessionIdField || !turnId || !captureGeneration) {
        return reply.code(400).send({
          error: "voiceCapture requires sessionId, turnId and captureGeneration",
        });
      }
      voiceCapture = {
        audioBase64,
        mimeType: str("mimeType", 60) || undefined,
        sessionId: sessionIdField,
        turnId,
        captureGeneration,
      };
    }
    const authHeader = request.headers.authorization;
    const learnerAuthorization =
      typeof authHeader === "string" && authHeader.startsWith("Bearer ") ? authHeader : undefined;

    // A06: the session row comes FIRST so the receipt is bound to the lesson
    // run this agent session was opened for before anything in it is used.
    const [sessionRow] = await db
      .select()
      .from(tutorSessions)
      .where(eq(tutorSessions.id, sessionId));
    if (!sessionRow || sessionRow.sessionType !== "agent_lesson") {
      return reply.code(404).send({ error: "Agent session not found" });
    }
    if (sessionRow.learnerId !== learnerId) {
      return reply.code(403).send({ error: "learner does not match session" });
    }
    if (sessionRow.completedAt) {
      return reply.code(409).send({ error: "agent session is closed" });
    }
    const state = (sessionRow.agentState ?? null) as AgentSessionState | null;
    const lessonRunId = typeof state?.lessonRunId === "string" ? state.lessonRunId : null;
    if (
      !lessonRunId ||
      parsed.receipt.lessonSessionId.toLowerCase() !== lessonRunId.toLowerCase()
    ) {
      return reply.code(403).send({ error: "foreign_receipt" });
    }
    // The verdict and every verdict-derived signal come from the shell's
    // event log for the AUTHORIZED learner — never from the body.
    const verdict = await resolveLessonShellVerdict(
      db,
      { tenantId: authedLearner.tenantId, learnerId, lessonSessionId: lessonRunId },
      parsed.receipt,
    );
    if (!verdict) return reply.code(422).send({ error: "unverified_observation" });
    const observation: LessonObservation = {
      ...parsed.observation,
      isCorrect: verdict.isCorrect,
      attemptsOnBeat: verdict.attemptsOnBeat,
      hintsUsed: verdict.hintsUsed,
      scaffoldsUsed: verdict.scaffoldsUsed,
      recentMissStreak: verdict.recentMissStreak,
    };

    // 14-Tutor program: bind the tutor's versioned pedagogy pack and the
    // session's active learning plan (when one exists) into the turn
    // context. Best-effort — a missing pack/plan never blocks the turn,
    // and richer context never widens the guard chain.
    const contextBlocks: string[] = [];
    try {
      const pack = state ? getPedagogyPack(state.tutorKey) : undefined;
      if (pack) {
        const [planRow] = await db
          .select()
          .from(tutorLearningPlans)
          .where(eq(tutorLearningPlans.sessionId, sessionId))
          .orderBy(desc(tutorLearningPlans.planVersion))
          .limit(1);
        const plan = (planRow?.document ?? null) as {
          misconceptionHypotheses: never[];
          representationLadder: never[];
          objective: never;
        } | null;
        const gradeBand =
          typeof (sessionRow.brainContext as Record<string, unknown> | null)?.grade_band ===
          "string"
            ? ((sessionRow.brainContext as Record<string, unknown>).grade_band as string)
            : undefined;
        const block = renderPedagogyContext({ pack, gradeBand, plan });
        if (block) contextBlocks.push(block);
      }
    } catch {
      // context enrichment is never load-bearing
    }

    const result = await orchestrator.runTurn({
      sessionId,
      learnerId,
      observation,
      contextBlocks,
      getDefinition: getTutorDefinition,
      // Envelope bindings: which profile/policy/prompt versions decided
      // this turn, persisted on every decision trace.
      getProfileBindings: (tutorKey: string) => {
        const profile = getTutorAgentProfile(tutorKey);
        return profile
          ? {
              profileVersion: profile.profileVersion,
              actionPolicyVersion: profile.actionPolicyVersion,
              promptVersion: profile.promptVersion,
            }
          : undefined;
      },
      correlationId: String(request.id ?? ""),
      // K-T3: the lesson's response language, when the turn names one.
      responseLanguage: namedResponseLanguage(body),
      // R17: client surface capabilities (offered response modes) checked on every turn.
      ...(body.offeredResponseModes !== undefined ||
      (body.clientCapabilities &&
        typeof body.clientCapabilities === "object" &&
        "responseModes" in (body.clientCapabilities as Record<string, unknown>))
        ? {
            offeredResponseModes: normalizeOfferedResponseModes(
              body.offeredResponseModes ??
                (body.clientCapabilities as Record<string, unknown>).responseModes,
            ),
          }
        : {}),
      receipt: { source: "lesson_shell_step", eventId: verdict.eventId },
      // G07: server-resolved capture + the learner's own verified
      // authorization — score_pronunciation accepts nothing else.
      voiceCapture,
      learnerAuthorization,
    });
    if ("error" in result) {
      if (result.refusal) {
        // The governing authority refused this NEW turn before any model was
        // called (consent withdrawn or expired, guardian changes requested,
        // profile unreadable, or a required support that cannot be
        // delivered). Audited content-free; the learner's recorded answer is
        // untouched and the same receipt can be decided once it is resolved.
        await emitTutorAudit({
          db,
          request,
          eventType: "TUTOR_AGENT_SESSION_TURN",
          tenantId: authedLearner.tenantId,
          learnerId,
          sessionId,
          details: {
            verdictSource: "lesson_shell_step",
            verdictEventId: verdict.eventId,
            refused: true,
            refusalCode: result.refusal.code,
            ...(result.refusal.reason ? { refusalReason: result.refusal.reason } : {}),
            retryable: result.refusal.retryable,
            modelCalled: false,
          },
        });
        return reply.code(result.status).send(result.refusal);
      }
      return reply.code(result.status).send({ error: result.error });
    }
    // C05: another delivery of this receipt owns the decision claim and has
    // not finished — an EXPLICIT in-progress state (202), never a second
    // decision. The client applies nothing and may retry after retryAfterMs,
    // when it receives the replay under the same decisionId.
    if (result.kind === "in_progress") {
      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_AGENT_SESSION_TURN",
        tenantId: authedLearner.tenantId,
        learnerId,
        sessionId,
        details: {
          beatKind: observation.beatKind,
          beatIndex: observation.beatIndex,
          totalBeats: observation.totalBeats,
          verdictSource: "lesson_shell_step",
          verdictEventId: verdict.eventId,
          decisionId: result.decisionId,
          inProgress: true,
          replayed: false,
        },
      });
      return reply.code(202).send(result);
    }

    // Server-side usage heartbeat for metered (Free) sessions — the elapsed
    // time since the previous turn moves reserved → committed in the weekly
    // ledger. Best-effort; the close path reconciles.
    try {
      await heartbeatUsageForLessonSession(db, {
        lessonSessionId: sessionId,
        expectedLearnerId: learnerId,
      });
    } catch {
      // non-blocking
    }

    await emitTutorAudit({
      db,
      request,
      eventType: "TUTOR_AGENT_SESSION_TURN",
      tenantId: authedLearner.tenantId,
      learnerId,
      sessionId,
      details: {
        beatKind: observation.beatKind,
        beatIndex: observation.beatIndex,
        totalBeats: observation.totalBeats,
        verdictSource: "lesson_shell_step",
        verdictEventId: verdict.eventId,
        decisionId: result.decisionId,
        replayed: result.replayed,
      },
    });

    return result;
  });

  // ── POST /api/tutor/agent/session/:sessionId/close ────────────────────
  app.post("/api/tutor/agent/session/:sessionId/close", { schema: agentSessionCloseSchema }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as Record<string, unknown>;
    const [session] = await db
      .select()
      .from(tutorSessions)
      .where(and(eq(tutorSessions.id, sessionId), eq(tutorSessions.sessionType, "agent_lesson")));
    if (!session) return reply.code(404).send({ error: "Agent session not found" });

    const authedLearner = await loadAuthorizedLearner(db, request, reply, session.learnerId);
    if (!authedLearner) return;
    // Discovery release, before the outcome and progress the close records.
    if (await holdUntilDiscoveryReleased(db, reply, session.learnerId, authedLearner.tenantId)) return;

    if (session.completedAt) {
      return { status: "closed", sessionId, alreadyClosed: true };
    }
    const durationSeconds = Math.max(
      0,
      Math.floor((Date.now() - new Date(session.startedAt).getTime()) / 1000),
    );
    const agentState = (session.agentState ?? null) as AgentSessionState | null;
    const closeReason = typeof body.reason === "string" ? body.reason : "player_done";

    // All reads happen OUTSIDE the completion transaction (F05): the tx
    // holds only the claim and the durable outcome writes.
    let traces: Array<{
      seq: number;
      decision: string;
      latencyMs: number;
      fallbackReason: string | null;
      profileVersion: string | null;
    }> = [];
    let evidence: Array<{ id: string; note: string; skillId: string | null }> = [];
    if (agentState && agentState.seq > 0) {
      traces = (await db
        .select()
        .from(tutorDecisionTraces)
        .where(eq(tutorDecisionTraces.sessionId, sessionId))) as typeof traces;
      traces.sort((a, b) => a.seq - b.seq);
      evidence = (await db
        .select()
        .from(tutorSessionEvidence)
        .where(eq(tutorSessionEvidence.sessionId, sessionId))) as typeof evidence;
    }
    const decisions = traces.map((t) => t.decision).slice(-40);
    const countAccepted = (prefix: string) =>
      decisions.filter((d) => d === `accepted:${prefix}`).length;

    // F06c: when a plan bound this session and no outcome record exists
    // yet, compose the MINIMAL honest TutorOutcomeRecord — no per-segment
    // observations were carried on the wire, so no correctness is invented:
    // the record anchors the retention schedule and the supports the agent
    // actually rendered, nothing more. PF06: it is stored as PROVISIONAL —
    // receipt-backed evidence arriving later via POST /outcome enriches it
    // (never blocked by it), and an outcome that already exists is kept.
    let outcomeRecord: TutorOutcomeRecordV1 | null = null;
    let outcomePlan: TutorLearningPlanV2 | null = null;
    let outcomeNextReviewAt: Date | null = null;
    if (agentState && agentState.seq > 0) {
      try {
        const planRow = await loadLatestPlanRow(db, sessionId);
        if (planRow) {
          const [existingOutcome] = await db
            .select()
            .from(tutorOutcomeRecords)
            .where(eq(tutorOutcomeRecords.sessionId, sessionId))
            .limit(1);
          if (!existingOutcome) {
            const plan = planRow.document as unknown as TutorLearningPlanV2;
            const supportsRendered = [
              ...(countAccepted("insert_scaffold") > 0 ? ["scaffold"] : []),
              ...(countAccepted("offer_break") > 0 ? ["break"] : []),
              ...(countAccepted("switch_modality") > 0 ? ["modality_switch"] : []),
            ];
            // PF06: PROVISIONAL — closing a session proves no criterion;
            // POST /outcome is the finalization boundary and enriches this
            // record in place (history kept) with verified evidence.
            outcomeRecord = composeOutcomeRecord({
              plan,
              sessionId,
              observations: [],
              misconceptions: [],
              supportsUsed: supportsRendered,
              completeness: "provisional",
            });
            outcomePlan = plan;
            const anchoredAt = new Date(outcomeRecord.retentionSchedule.anchoredAt ?? Date.now());
            const firstInterval = outcomeRecord.retentionSchedule.intervals[0];
            outcomeNextReviewAt = firstInterval
              ? new Date(anchoredAt.getTime() + firstInterval.afterDays * 24 * 60 * 60 * 1000)
              : null;
          }
        }
      } catch (err) {
        // Composition is pure; a failure here would also fail every retry,
        // so it cannot be allowed to wedge the close claim below.
        tutorRouteLog.logger.warn(
          { err, sessionId },
          "close-time outcome record composition failed (non-fatal)",
        );
        outcomeRecord = null;
        outcomePlan = null;
      }
    }

    // F05: ONE transaction claims completion and writes every durable
    // outcome effect. The claim (`completedAt IS NULL`) makes concurrent or
    // repeated closes replay; a failed outcome insert aborts the claim, the
    // route 500s, and the session stays open so the retry redoes everything.
    const closedAt = new Date();
    const claimedClose = await db.transaction(async (tx: any) => {
      const claimed = await tx
        .update(tutorSessions)
        .set({ completedAt: closedAt, durationSeconds })
        .where(and(eq(tutorSessions.id, sessionId), isNull(tutorSessions.completedAt)))
        .returning({ id: tutorSessions.id });
      if (!claimed || claimed.length === 0) return false;

      // Phase 5 — the tutor-agent outcome loop: one measured session
      // outcome linked to the decision traces. Outcomes NEVER trigger a
      // weight update; they feed the offline dataset pipeline only after
      // de-identification and governance approval.
      if (agentState && agentState.seq > 0) {
        const endedEarly = traces.some((t) => t.decision === "accepted:end_early");
        const outcomeKind = endedEarly
          ? "ended-early"
          : closeReason === "abandoned"
            ? "abandoned"
            : "completed-session";
        const fallbacks = traces.filter((t) => t.decision.startsWith("fallback:"));
        const avgLatency =
          traces.length > 0
            ? Math.round(traces.reduce((a, t) => a + (t.latencyMs || 0), 0) / traces.length)
            : null;
        await tx.insert(tutorAgentOutcomes).values({
          tenantId: session.tenantId,
          learnerId: session.learnerId,
          sessionId,
          tutorKey: agentState.tutorKey,
          profileVersion: traces.find((t) => t.profileVersion)?.profileVersion ?? null,
          outcomeKind,
          evidenceChannel: "independent",
          evidenceIds: evidence.map((e) => e.id),
          sessionCompleted: outcomeKind === "completed-session",
          fallbackReason:
            fallbacks.length > 0
              ? (fallbacks[fallbacks.length - 1].fallbackReason ??
                fallbacks[fallbacks.length - 1].decision.slice(0, 160))
              : null,
          latencyMs: avgLatency,
        });
      }

      if (outcomeRecord && outcomePlan) {
        // The pre-tx existence read above is only an optimization: a
        // concurrent POST /outcome can commit between that read and this
        // insert. The unique partial index (migration 0280,
        // tutor_outcome_records_session_uq) is the real invariant — on
        // conflict this minimal record LOSES and the close defers to the
        // receipt-backed record, exactly the documented contract.
        const outcomeInsert = await tx
          .insert(tutorOutcomeRecords)
          .values({
            tenantId: session.tenantId,
            learnerId: session.learnerId,
            sessionId,
            tutorKey: outcomeRecord.tutorKey,
            planId: outcomeRecord.planId,
            planVersion: outcomeRecord.planVersion,
            document: outcomeRecord,
            nextReviewAt: outcomeNextReviewAt,
            completeness: "provisional",
          })
          .onConflictDoNothing({
            target: tutorOutcomeRecords.sessionId,
            // Arbiter = the PARTIAL unique index; the installed drizzle
            // renders the index predicate through the legacy `where` key.
            where: sql`"session_id" IS NOT NULL`,
          })
          .returning({ id: tutorOutcomeRecords.id });
        if (outcomeInsert.length > 0) {
          await tx
            .update(tutorLearningPlans)
            .set({ status: "completed" })
            .where(
              and(
                eq(tutorLearningPlans.planId, outcomePlan.planId),
                eq(tutorLearningPlans.planVersion, outcomePlan.planVersion),
              ),
            );
        } else {
          tutorRouteLog.logger.info(
            { sessionId },
            "close-time outcome record lost the insert race — deferring to POST /outcome's record",
          );
        }
      }
      return true;
    });
    if (!claimedClose) {
      return { status: "closed", sessionId, alreadyClosed: true };
    }

    // Reconcile the weekly usage ledger for metered (Free) sessions —
    // best-effort OUTSIDE the tx: the sweeper reconciles abandoned
    // reservations, so this write has its own repair path.
    try {
      await completeUsageForLessonSession(db, {
        lessonSessionId: sessionId,
        finalActiveSeconds: durationSeconds,
        expectedLearnerId: session.learnerId,
      });
    } catch {
      // non-blocking — the sweeper reconciles abandoned reservations
    }

    // S11 — agent-composed parent note. Only when the agent actually made
    // decisions; built from the decision-trace + evidence ledgers (counts
    // and kinds, never raw learner responses). Null on any failure: the
    // web summary stays purely deterministic. Decoration, so best-effort
    // outside the completion transaction.
    let parentNote: string | null = null;
    if (agentState && agentState.seq > 0) {
      try {
        const num = (v: unknown) =>
          typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
        parentNote = await composeParentNote({
          tutor_key: agentState.tutorKey,
          tenant_id: session.tenantId,
          learner_id: session.learnerId,
          session_id: sessionId,
          learner_first_name:
            typeof body.learnerFirstName === "string" && body.learnerFirstName
              ? body.learnerFirstName.slice(0, 60)
              : "Your learner",
          digest: {
            beats_completed: num(body.beatsCompleted),
            checks_correct: num(body.checksCorrect),
            checks_total: num(body.checksTotal),
            scaffolds_inserted: countAccepted("insert_scaffold"),
            remediations: countAccepted("remediate"),
            breaks_taken: countAccepted("offer_break"),
            ended_early: decisions.includes("accepted:end_early"),
            focus_skills: [
              ...new Set(evidence.map((e) => e.skillId).filter((s): s is string => Boolean(s))),
            ].slice(0, 8),
            decisions,
            evidence_notes: evidence.map((e) => e.note).slice(0, 5),
          },
          delivery_level: agentState.deliveryLevel,
          functioning_level: agentState.negotiatedLevel,
          locale: typeof body.locale === "string" ? body.locale : undefined,
        });
      } catch (err) {
        tutorRouteLog.logger.warn(
          { err, sessionId },
          "agent parent-note composition failed (non-fatal)",
        );
      }
    }

    logger.info("agent session closed", {
      sessionId,
      durationSeconds,
      reason: typeof body.reason === "string" ? body.reason : "player_done",
      parentNote: parentNote ? "composed" : "none",
    });

    await emitTutorAudit({
      db,
      request,
      eventType: "TUTOR_AGENT_SESSION_CLOSED",
      tenantId: session.tenantId,
      learnerId: session.learnerId,
      sessionId,
      details: {
        durationSeconds,
        reason: typeof body.reason === "string" ? body.reason : "player_done",
        parentNote: parentNote ? "composed" : "none",
      },
    });

    return { status: "closed", sessionId, durationSeconds, parentNote };
  });

  // ── S12: parent-facing memory surface (BFF-guarded) ────────────────────
  // GET    /api/tutor/agent/memories/:learnerId      — list unexpired rows
  // DELETE /api/tutor/agent/memories/:learnerId/:id  — parent delete
  app.get(
    "/api/tutor/agent/memories/:learnerId",
    { schema: agentMemoriesListSchema },
    async (request, reply) => {
      const { learnerId } = request.params as { learnerId: string };
      const authedLearner = await loadAuthorizedLearner(db, request, reply, learnerId);
      if (!authedLearner) return;
      const rows = await db
        .select()
        .from(tutorMemories)
        .where(
          and(eq(tutorMemories.learnerId, learnerId), gt(tutorMemories.expiresAt, new Date())),
        )
        .orderBy(desc(tutorMemories.createdAt))
        .limit(100);
      return {
        memories: (rows as Array<Record<string, unknown>>).map((r) => ({
          id: r.id,
          tutorKey: r.tutorKey,
          kind: r.kind,
          content: r.content,
          createdAt: r.createdAt,
          expiresAt: r.expiresAt,
        })),
      };
    },
  );

  app.delete(
    "/api/tutor/agent/memories/:learnerId/:memoryId",
    { schema: agentMemoryDeleteSchema },
    async (request, reply) => {
      const { learnerId, memoryId } = request.params as {
        learnerId: string;
        memoryId: string;
      };
      const authedLearner = await loadAuthorizedLearner(db, request, reply, learnerId);
      if (!authedLearner) return;
      const deleted = await db
        .delete(tutorMemories)
        .where(and(eq(tutorMemories.id, memoryId), eq(tutorMemories.learnerId, learnerId)))
        .returning({ id: tutorMemories.id });
      if (!deleted || deleted.length === 0) {
        return reply.code(404).send({ error: "Memory not found" });
      }
      logger.info("tutor memory deleted by guardian surface", { learnerId, memoryId });
      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_AGENT_MEMORY_DELETED",
        tenantId: authedLearner.tenantId,
        learnerId,
        sessionId: null,
        details: { memoryId },
      });
      return { deleted: true, id: memoryId };
    },
  );

  // ── Spec 4: adult session-review reads (BFF-guarded, like memories) ─────
  // GET /api/tutor/agent/sessions/:sessionId/actions   — decision-trace timeline
  // GET /api/tutor/agent/sessions/:sessionId/evidence  — evidence ledger (≤5)
  //
  // `:sessionId` accepts EITHER the agent session id or the lesson-run id the
  // agent session was opened with (agentState.lessonRunId) — the adult review
  // page holds the lesson-shell session id, never the agent internals.

  /** Resolve the agent session by id or lessonRunId; null when none exists. */
  async function loadAdultAgentSession(sessionId: string): Promise<Record<string, unknown> | null> {
    const rows = await db
      .select()
      .from(tutorSessions)
      .where(
        and(
          eq(tutorSessions.sessionType, "agent_lesson"),
          or(
            eq(tutorSessions.id, sessionId),
            sql`${tutorSessions.agentState}->>'lessonRunId' = ${sessionId}`,
          ),
        ),
      )
      .orderBy(desc(tutorSessions.startedAt))
      .limit(1);
    return (rows as Array<Record<string, unknown>>)[0] ?? null;
  }

  app.get(
    "/api/tutor/agent/sessions/:sessionId/actions",
    { schema: agentSessionActionsSchema },
    async (request, reply) => {
      const { sessionId } = request.params as { sessionId: string };
      const session = await loadAdultAgentSession(sessionId);
      if (!session) {
        return reply.code(404).send({ error: "Agent session not found", code: "AGENT_SESSION_NOT_FOUND" });
      }
      const authedLearner = await loadAuthorizedLearner(db, request, reply, String(session.learnerId));
      if (!authedLearner) return;
      const agentSessionId = String(session.id);
      const traces = (await db
        .select()
        .from(tutorDecisionTraces)
        .where(eq(tutorDecisionTraces.sessionId, agentSessionId))
        .orderBy(asc(tutorDecisionTraces.seq))) as Array<{
        seq: number;
        action: unknown;
        rationale: string | null;
        decision: string;
        rung: string | null;
        servingMode: string | null;
        fallbackReason: string | null;
        createdAt: Date | string | null;
        profileVersion: string | null;
      }>;
      const actions = traces.map(projectAdultActionRow);
      return {
        sessionId: agentSessionId,
        tutorKey: (session.agentState as { tutorKey?: string } | null)?.tutorKey ?? null,
        profileVersion: traces.find((t) => t.profileVersion)?.profileVersion ?? null,
        servedTier: mostDegradedTier(actions),
        count: actions.length,
        actions,
      };
    },
  );

  app.get(
    "/api/tutor/agent/sessions/:sessionId/evidence",
    { schema: agentSessionEvidenceSchema },
    async (request, reply) => {
      const { sessionId } = request.params as { sessionId: string };
      const session = await loadAdultAgentSession(sessionId);
      if (!session) {
        return reply.code(404).send({ error: "Agent session not found", code: "AGENT_SESSION_NOT_FOUND" });
      }
      const authedLearner = await loadAuthorizedLearner(db, request, reply, String(session.learnerId));
      if (!authedLearner) return;
      const agentSessionId = String(session.id);
      // The orchestrator caps evidence writes at 5/session; the read re-caps
      // for defense in depth so the adult panel can never overflow.
      const rows = (await db
        .select()
        .from(tutorSessionEvidence)
        .where(eq(tutorSessionEvidence.sessionId, agentSessionId))
        .orderBy(asc(tutorSessionEvidence.createdAt))
        .limit(5)) as Array<{
        id: string;
        skillId: string | null;
        kind: string;
        note: string;
        createdAt: Date | string | null;
      }>;
      const evidence = rows.map((r) => ({
        id: r.id,
        skill: r.skillId ?? null,
        kind: r.kind,
        text: r.note,
        at:
          r.createdAt instanceof Date
            ? r.createdAt.toISOString()
            : typeof r.createdAt === "string"
              ? r.createdAt
              : null,
      }));
      return { sessionId: agentSessionId, count: evidence.length, evidence };
    },
  );
}
