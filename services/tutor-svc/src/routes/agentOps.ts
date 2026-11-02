/**
 * All-Tutors Agentic Program — Phase 10 per-tutor OPERATIONS surface,
 * extended by Spec 5 (Tutor Agent Operations console) with the persisted
 * lifecycle store, guarded stage/rollout actions, per-tool kill switches,
 * incidents, and recertification holds.
 *
 *   GET  /api/tutor/agent/ops/readiness            — the 14-tutor readiness matrix
 *   POST /api/tutor/agent/ops/:tutorKey/pause      — resumable soft stop
 *   POST /api/tutor/agent/ops/:tutorKey/resume     — lift a pause
 *   POST /api/tutor/agent/ops/:tutorKey/kill       — hard per-tutor withdrawal †
 *   POST /api/tutor/agent/ops/:tutorKey/restore    — lift a kill switch †
 *   POST /api/tutor/agent/ops/:tutorKey/lifecycle/enable_shadow    † [trained/evaluated]
 *   POST /api/tutor/agent/ops/:tutorKey/lifecycle/start_canary     † [shadow]
 *   POST /api/tutor/agent/ops/:tutorKey/lifecycle/raise_traffic    † [canary/production]
 *   POST /api/tutor/agent/ops/:tutorKey/lifecycle/lower_traffic    † [canary/production/degraded]
 *   POST /api/tutor/agent/ops/:tutorKey/lifecycle/rollback_profile † [shadow..degraded]
 *   POST /api/tutor/agent/ops/:tutorKey/tools/:toolId/disable      † per-tool kill
 *   POST /api/tutor/agent/ops/:tutorKey/tools/:toolId/enable       †
 *   GET  /api/tutor/agent/ops/:tutorKey/incidents  — incident list
 *   POST /api/tutor/agent/ops/:tutorKey/incidents  — mark_incident (any stage)
 *   POST /api/tutor/agent/ops/:tutorKey/incidents/:incidentId/resolve
 *   POST /api/tutor/agent/ops/:tutorKey/recert/require — recert hold (any stage)
 *   POST /api/tutor/agent/ops/:tutorKey/recert/clear   — needs a SECOND approver
 *   GET  /api/tutor/agent/ops/:tutorKey/traces     — recent decision traces (sanitised)
 *   GET  /api/tutor/agent/ops/:tutorKey/outcomes   — C6 outcome aggregates (window)
 *   GET  /api/tutor/agent/ops/:tutorKey/audit      — C6 lifecycle audit history (cursor)
 *   GET  /api/tutor/agent/ops/:tutorKey/traces/:traceId — ONE sanitised trace
 *        (same allowlist + the envelope-binding version/serving fields)
 *
 * † = STEP-UP GUARDED (lib/step-up.ts): kill-class and stage/rollout
 * mutations require a fresh single-use `x-step-up-token` (scope
 * "config:update", HIGH_RISK_OPERATIONS tutor_agent.*) when
 * ADMIN_ENTERPRISE_STEP_UP_AUTH is on (default ON in production); a missing
 * or invalid token is a typed 403 STEP_UP_REQUIRED. Every mutation requires
 * a reason of ≥ 8 characters, lands a hash-chained audit event with the
 * actor + reason, and returns a receipt { event, actor, at }.
 *
 * LIFECYCLE VOCABULARY: the persisted `stage` uses the CONTRACT vocabulary
 * (TUTOR_AGENT_READINESS_STATES) — the console legend maps the Spec-5
 * display names onto it; the frozen contract is never renamed. Stage-based
 * enablement is enforced SERVER-SIDE (STAGE_ACTIONS below), and
 * `recertRequired` blocks every stage-ADVANCE action until cleared with a
 * second approver.
 *
 * AUTH — this is a PLATFORM ADMIN surface. tutor-svc's global auth hook
 * (lib/tenant.ts registerAuthHook) has already resolved `request.auth` from
 * a Bearer/cookie JWT or the shared x-service-token. On top of that, every
 * ops WRITE requires role "service" (the admin BFF, which enforces
 * PLATFORM_ADMIN + session upstream — the same trust model as every other
 * tutor-svc internal surface) or a direct PLATFORM_ADMIN JWT. Every ops
 * READ requires a service caller or the canonical `ai.read` capability
 * (Round 2 D1, see requireAiReadOperator). DISTRICT_ADMIN and every other
 * customer role are excluded: pause/kill are platform-wide, cross-tenant
 * controls, and the readiness matrix aggregates traces across tenants.
 *
 * HONESTY RULES:
 * - The matrix reports the profile registry's real program state (readiness
 *   "wired", empty dataset manifests, offline deployment) — it never
 *   upgrades a state the receipts don't back.
 * - Metrics are computed from tutor_decision_traces over a 7-day window;
 *   a tutor with no traffic reports zeros with an explicit "no_traffic"
 *   note instead of fabricated rates.
 * - Trace reads NEVER return raw learner content: no rationale, no action
 *   payload free-text, no observation text — only the action kind and the
 *   version/serving/decision metadata.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import {
  appendAudit,
  auditEvents,
  tutorAgentControls,
  tutorAgentIncidents,
  tutorAgentLifecycle,
  tutorAgentToolControls,
  tutorDecisionTraces,
  tutorSessions,
} from "@aivo/db";
import {
  TUTOR_KEYS,
  type TutorAgentReadinessState,
} from "@aivo/aivo-intelligence-contracts";
import { getTutorAgentProfile } from "../agent/profiles.js";
import {
  resolveTutorAgentGate,
  // The exported cache reset is test-named but it is the only invalidation
  // hook tutor-controls exposes. Without it, the very replica that just
  // acknowledged a kill/pause could keep serving the tutor for up to the
  // controls-cache TTL (15s); other replicas still converge via that TTL.
  _resetTutorControlsCacheForTest as invalidateTutorControlsCache,
} from "../agent/tutor-controls.js";
import {
  clampPercent,
  isContractStage,
  // Same rationale as the controls-cache reset above: the writing replica
  // must see its own lifecycle/tool-control mutation immediately.
  _resetTutorLifecycleCacheForTest as invalidateTutorLifecycleCache,
} from "../agent/tutor-lifecycle.js";
import { decidePlatformCapability } from "@aivo/security";
import { tutorOpsStepUpRefused } from "../lib/step-up.js";
import { TUTOR_SKU_TO_KEY } from "./chat.js";

/** Metrics window. 7 days matches the program's weekly readiness review. */
const TRACE_WINDOW_DAYS = 7;
const TRACES_DEFAULT_LIMIT = 50;
const TRACES_MAX_LIMIT = 200;
/** `reason` is operator prose destined for audit rows — cap, don't reject. */
const REASON_MAX_CHARS = 500;
/** Spec 5 confirm contract: every mutation reason must carry ≥ 8 chars. */
const REASON_MIN_CHARS = 8;
/** Active-session window: an open agent_lesson row older than this counts
 *  as abandoned, not active — an honest staleness bound, stated in `basis`. */
const ACTIVE_SESSION_WINDOW_HOURS = 2;
const INCIDENTS_LIMIT = 50;
const INCIDENT_TRACE_IDS_MAX = 20;

/* ------------------------------ schemas ------------------------------- */
// Local (not in routes/schemas.ts — that file is shared with parallel
// workstreams): passthrough envelopes in the house style so the swagger
// surface stays complete without freezing drizzle row shapes.

const errorResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" } },
} as const;

const passthroughObject = { type: "object", additionalProperties: true } as const;

const tutorKeyParams = {
  type: "object",
  required: ["tutorKey"],
  additionalProperties: true,
  properties: { tutorKey: { type: "string" } },
} as const;

const readinessSchema = {
  tags: ["TutorAgentOps"],
  operationId: "agentOpsReadiness",
  summary: "GET /api/tutor/agent/ops/readiness",
  response: {
    200: passthroughObject,
    401: errorResponse,
    403: errorResponse,
    500: errorResponse,
    503: errorResponse,
  },
} as const;

const controlWriteSchema = (operationId: string, action: string) =>
  ({
    tags: ["TutorAgentOps"],
    operationId,
    summary: `POST /api/tutor/agent/ops/:tutorKey/${action}`,
    params: tutorKeyParams,
    body: passthroughObject,
    response: {
      200: passthroughObject,
      400: errorResponse,
      401: errorResponse,
      403: errorResponse,
      404: errorResponse,
      409: errorResponse,
      500: errorResponse,
      503: errorResponse,
    },
  }) as const;

const tracesSchema = {
  tags: ["TutorAgentOps"],
  operationId: "agentOpsTraces",
  summary: "GET /api/tutor/agent/ops/:tutorKey/traces",
  params: tutorKeyParams,
  response: {
    200: passthroughObject,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    503: errorResponse,
  },
} as const;

const traceByIdParams = {
  type: "object",
  required: ["tutorKey", "traceId"],
  additionalProperties: true,
  properties: { tutorKey: { type: "string" }, traceId: { type: "string" } },
} as const;

const traceByIdSchema = {
  tags: ["TutorAgentOps"],
  operationId: "agentOpsTraceById",
  summary: "GET /api/tutor/agent/ops/:tutorKey/traces/:traceId",
  params: traceByIdParams,
  response: {
    200: passthroughObject,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    503: errorResponse,
  },
} as const;

/* ------------------------------- auth --------------------------------- */

interface OpsIdentity {
  sub: string;
  role: string;
}

function requirePlatformOperator(
  request: FastifyRequest,
  reply: FastifyReply,
): OpsIdentity | null {
  const auth = (request as { auth?: { sub?: string; role?: string } }).auth;
  if (!auth?.sub) {
    reply.code(401).send({ error: "Authentication required", code: "authentication_required" });
    return null;
  }
  if (auth.role === "service" || auth.role === "PLATFORM_ADMIN") {
    return { sub: auth.sub, role: auth.role };
  }
  reply.code(403).send({ error: "Forbidden — platform-operator surface", code: "platform_operator_required" });
  return null;
}

/**
 * Round 2 D1: the READ gate (readiness, incidents list, traces, trace
 * detail, outcomes, audit). It is the canonical `ai.read` capability,
 * decided by decidePlatformCapability exactly as tutorOpsStatus.ts gates
 * the other operator AI reads: a platform-family role whose baseline holds
 * `ai:read` (PLATFORM_ADMIN, DEVOPS, ENGINEERING, SECURITY, MARKETING), or
 * a narrowed token whose explicit bag names `ai:read`. Impersonation tokens
 * and bags without `ai:read` are refused, including a PLATFORM_ADMIN's.
 * Internal service callers (the shared x-service-token transport) are
 * admitted as before, so the reads never become stricter for a service
 * than the writes below. Writes keep `requirePlatformOperator`.
 *
 * The 403 keeps its code (`platform_operator_required`) and adds
 * `required_capability` and `reason`.
 */
function requireAiReadOperator(
  request: FastifyRequest,
  reply: FastifyReply,
): OpsIdentity | null {
  const auth = (request as { auth?: Record<string, unknown> & { sub?: string; role?: string } }).auth;
  if (!auth?.sub) {
    reply.code(401).send({ error: "Authentication required", code: "authentication_required" });
    return null;
  }
  if (auth.role === "service") return { sub: auth.sub, role: "service" };
  const decision = decidePlatformCapability(auth as never, "ai.read");
  if (decision.allowed) return { sub: auth.sub, role: String(auth.role ?? "") };
  reply.code(403).send({
    error: "Forbidden — platform-operator surface",
    code: "platform_operator_required",
    required_capability: "ai.read",
    reason: decision.reason,
  });
  return null;
}

/** Fail-closed key check: only the 14 canonical tutors have an ops surface. */
function asCanonicalTutorKey(raw: string): (typeof TUTOR_KEYS)[number] | null {
  return (TUTOR_KEYS as readonly string[]).includes(raw)
    ? (raw as (typeof TUTOR_KEYS)[number])
    : null;
}

/** Typed 404 for a key outside the 14 canonical tutors (C6). */
function unknownTutor(rawKey: string) {
  return { error: `unknown tutor "${rawKey}"`, code: "tutor_not_found" };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPS_UNAVAILABLE = {
  error: "temporarily_unavailable",
  code: "temporarily_unavailable",
  retryable: true,
} as const;
const OUTCOME_MAX_DAYS = 90;
const OUTCOME_TOP_REASONS = 10;
const rowsOf = (r: any): any[] => (Array.isArray(r) ? r : (r?.rows ?? []));

function encodeSeqCursor(after: number, snapshot: number): string {
  return Buffer.from(JSON.stringify({ a: after, s: snapshot }), "utf8").toString("base64url");
}
function decodeSeqCursor(raw: string): { after: number; snapshot: number } | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 200) return null;
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if (!Number.isSafeInteger(v?.a) || !Number.isSafeInteger(v?.s) || v.a < 0 || v.s < v.a) return null;
    return { after: v.a, snapshot: v.s };
  } catch {
    return null;
  }
}

/** The audit-detail fields the ops routes write — nothing else is echoed. */
const AUDIT_DETAIL_KEYS = [
  "action",
  "reason",
  "paused",
  "killSwitch",
  "fromStage",
  "toStage",
  "fromRollout",
  "toRollout",
  "toolId",
  "disabled",
  "incidentId",
  "title",
  "traceIds",
  "secondApprover",
] as const;
function pickAuditDetails(details: unknown): Record<string, unknown> {
  const d = (details && typeof details === "object" ? details : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of AUDIT_DETAIL_KEYS) if (k in d) out[k] = d[k];
  return out;
}

/* ------------------------------ metrics ------------------------------- */

export interface TutorOpsMetrics {
  turns: number;
  accepted: number;
  fallbackRate: number;
  invalidActionRate: number;
  avgLatencyMs: number;
  /** 7-day p95 agent-turn latency (percentile_cont over trace latencies).
   *  Null when the percentile read failed — never a fabricated number.
   *  NOTE: per-tool failure rates are NOT here on purpose: decision traces
   *  do not record per-tool results, so the signal cannot be computed
   *  honestly from this store. */
  p95LatencyMs: number | null;
  servingModes: Record<string, number>;
  /** Present ONLY when the window held no traces — zeros above are honest. */
  note?: "no_traffic";
}

/** One SQL group per (tutorKey, servingMode) — kept aggregate-side so the
 *  matrix never streams a week of per-turn rows into the service. */
export interface TraceAggregateRow {
  tutorKey: string;
  servingMode: string | null;
  turns: number;
  accepted: number;
  fallbacks: number;
  rejected: number;
  /** numeric avg comes back as a string from pg — coerced in the fold. */
  avgLatencyMs: number | string | null;
}

export function emptyTutorOpsMetrics(): TutorOpsMetrics {
  return {
    turns: 0,
    accepted: 0,
    fallbackRate: 0,
    invalidActionRate: 0,
    avgLatencyMs: 0,
    p95LatencyMs: 0,
    servingModes: {},
    note: "no_traffic",
  };
}

const round4 = (n: number): number => Math.round(n * 10_000) / 10_000;

/** Fold per-serving-mode aggregate rows into one metrics block per tutor. */
export function foldTraceAggregates(
  rows: TraceAggregateRow[],
): Map<string, TutorOpsMetrics> {
  const byTutor = new Map<string, TutorOpsMetrics & { _latencySum: number }>();
  for (const row of rows) {
    const turns = Number(row.turns) || 0;
    if (turns <= 0) continue;
    const entry =
      byTutor.get(row.tutorKey) ??
      ({
        turns: 0,
        accepted: 0,
        fallbackRate: 0,
        invalidActionRate: 0,
        avgLatencyMs: 0,
        servingModes: {},
        _latencySum: 0,
      } as TutorOpsMetrics & { _latencySum: number });
    entry.turns += turns;
    entry.accepted += Number(row.accepted) || 0;
    // Rates are re-derived from summed counts after the loop.
    entry.fallbackRate += Number(row.fallbacks) || 0;
    entry.invalidActionRate += Number(row.rejected) || 0;
    entry._latencySum += (Number(row.avgLatencyMs) || 0) * turns;
    // Pre-program rows carry no serving mode; label them honestly rather
    // than folding them into a real mode's count.
    const mode = row.servingMode ?? "unrecorded";
    entry.servingModes[mode] = (entry.servingModes[mode] ?? 0) + turns;
    byTutor.set(row.tutorKey, entry);
  }
  const out = new Map<string, TutorOpsMetrics>();
  for (const [tutorKey, e] of byTutor) {
    out.set(tutorKey, {
      turns: e.turns,
      accepted: e.accepted,
      fallbackRate: e.turns > 0 ? round4(e.fallbackRate / e.turns) : 0,
      invalidActionRate: e.turns > 0 ? round4(e.invalidActionRate / e.turns) : 0,
      avgLatencyMs: e.turns > 0 ? Math.round(e._latencySum / e.turns) : 0,
      // Percentiles cannot be folded from per-mode averages — merged from
      // the dedicated percentile query by the readiness handler; null until.
      p95LatencyMs: null,
      servingModes: e.servingModes,
    });
  }
  return out;
}

async function loadTraceAggregates(db: any): Promise<TraceAggregateRow[]> {
  const since = new Date(Date.now() - TRACE_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  return (await db
    .select({
      tutorKey: tutorDecisionTraces.tutorKey,
      servingMode: tutorDecisionTraces.servingMode,
      turns: sql<number>`count(*)::int`,
      accepted: sql<number>`count(*) filter (where ${tutorDecisionTraces.decision} like 'accepted%')::int`,
      fallbacks: sql<number>`count(*) filter (where ${tutorDecisionTraces.decision} like 'fallback%')::int`,
      rejected: sql<number>`count(*) filter (where ${tutorDecisionTraces.decision} like 'rejected%')::int`,
      avgLatencyMs: sql<string | null>`avg(${tutorDecisionTraces.latencyMs})`,
    })
    .from(tutorDecisionTraces)
    .where(gte(tutorDecisionTraces.createdAt, since))
    .groupBy(tutorDecisionTraces.tutorKey, tutorDecisionTraces.servingMode)) as TraceAggregateRow[];
}

/** 7-day p95 agent-turn latency per tutor (percentile_cont, aggregate-side).
 *  Null = the percentile read failed; the matrix then renders the p95 cell
 *  as honestly unavailable instead of a fabricated number. */
async function loadLatencyP95(db: any): Promise<Map<string, number> | null> {
  const since = new Date(Date.now() - TRACE_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  try {
    const rows = await db
      .select({
        tutorKey: tutorDecisionTraces.tutorKey,
        p95LatencyMs: sql<
          string | null
        >`percentile_cont(0.95) within group (order by ${tutorDecisionTraces.latencyMs})`,
      })
      .from(tutorDecisionTraces)
      .where(gte(tutorDecisionTraces.createdAt, since))
      .groupBy(tutorDecisionTraces.tutorKey);
    if (!Array.isArray(rows)) return null;
    const out = new Map<string, number>();
    for (const row of rows as Array<{ tutorKey: string; p95LatencyMs: unknown }>) {
      const v = Number(row.p95LatencyMs);
      if (Number.isFinite(v)) out.set(row.tutorKey, Math.round(v));
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * Active agent sessions per tutor from the PERSISTED session store
 * (tutor_sessions): open agent_lesson rows (completed_at IS NULL) started
 * within the staleness window. Persisted ⇒ the count spans all instances;
 * the `basis` string states the exact definition so nobody reads it as a
 * live in-memory connection count. Null = the read failed (honest
 * unavailable, never zero).
 */
async function loadActiveAgentSessionCounts(db: any): Promise<Map<string, number> | null> {
  const since = new Date(Date.now() - ACTIVE_SESSION_WINDOW_HOURS * 60 * 60 * 1000);
  try {
    const rows = await db
      .select({
        tutorSku: tutorSessions.tutorSku,
        n: sql<number>`count(*)::int`,
      })
      .from(tutorSessions)
      .where(
        and(
          eq(tutorSessions.sessionType, "agent_lesson"),
          isNull(tutorSessions.completedAt),
          gte(tutorSessions.startedAt, since),
        ),
      )
      .groupBy(tutorSessions.tutorSku);
    if (!Array.isArray(rows)) return null;
    const out = new Map<string, number>();
    for (const row of rows as Array<{ tutorSku: string; n: unknown }>) {
      const viaRegistry = (TUTOR_SKU_TO_KEY as Record<string, string>)[row.tutorSku];
      const viaAgentPrefix = row.tutorSku?.startsWith("AGENT_")
        ? row.tutorSku.slice(6).toLowerCase()
        : null;
      const key = viaRegistry ?? viaAgentPrefix;
      if (!key) continue;
      out.set(key, (out.get(key) ?? 0) + (Number(row.n) || 0));
    }
    return out;
  } catch {
    return null;
  }
}

/** Open incident count per tutor. Null = read failed (honest unavailable). */
async function loadOpenIncidentCounts(db: any): Promise<Map<string, number> | null> {
  try {
    const rows = await db
      .select({
        tutorKey: tutorAgentIncidents.tutorKey,
        n: sql<number>`count(*)::int`,
      })
      .from(tutorAgentIncidents)
      .where(eq(tutorAgentIncidents.status, "open"))
      .groupBy(tutorAgentIncidents.tutorKey);
    if (!Array.isArray(rows)) return null;
    const out = new Map<string, number>();
    for (const row of rows as Array<{ tutorKey: string; n: unknown }>) {
      out.set(row.tutorKey, Number(row.n) || 0);
    }
    return out;
  } catch {
    return null;
  }
}

/* ------------------------------- audit -------------------------------- */

type OpsAuditEventType =
  | "TUTOR_AGENT_OPS_PAUSED"
  | "TUTOR_AGENT_OPS_RESUMED"
  | "TUTOR_AGENT_OPS_KILLED"
  | "TUTOR_AGENT_OPS_RESTORED"
  | "TUTOR_AGENT_OPS_STAGE_CHANGED"
  | "TUTOR_AGENT_OPS_TOOL_DISABLED"
  | "TUTOR_AGENT_OPS_TOOL_ENABLED"
  | "TUTOR_AGENT_OPS_INCIDENT_OPENED"
  | "TUTOR_AGENT_OPS_INCIDENT_RESOLVED"
  | "TUTOR_AGENT_OPS_RECERT_REQUIRED"
  | "TUTOR_AGENT_OPS_RECERT_CLEARED";

/**
 * Hash-chained audit row for an operator control flip (emitTutorAudit
 * pattern, but ops events are platform-scoped: no tenant, no learner).
 * Audit failures must never mask the control write itself — the switch has
 * already landed, so we log and continue rather than reporting a fake 500.
 */
async function emitOpsAudit(
  db: any,
  request: FastifyRequest,
  eventType: OpsAuditEventType,
  tutorKey: string,
  operator: OpsIdentity,
  details: Record<string, unknown>,
  resourceType = "tutor_agent_control",
): Promise<void> {
  try {
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: null,
      // userId is a uuid column; the synthetic service principal is not one.
      userId: operator.role !== "service" ? operator.sub : null,
      onBehalfOfId: null,
      eventType,
      resourceType,
      resourceId: tutorKey,
      details: { tutorKey, callerRole: operator.role, updatedBy: operator.sub, ...details },
      ipAddress:
        (request.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ||
        request.ip ||
        null,
      userAgent: request.headers["user-agent"] ?? null,
    });
  } catch (err) {
    request.log?.warn?.(
      { eventType, tutorKey, err: (err as Error).message },
      "tutor-svc agent-ops audit append failed",
    );
  }
}

/* ----------------------------- shared bits ----------------------------- */

/** Post-execution receipt (Spec 5 confirm contract item 8): what event was
 *  recorded, by whom, when — rendered by the console FROM this response,
 *  never from a blanket "it worked" assumption. */
function receiptFor(event: OpsAuditEventType, operator: OpsIdentity) {
  return { event, actor: operator.sub, at: new Date().toISOString() };
}

/** Spec 5: every mutation carries an operator reason of ≥ 8 characters —
 *  the row/audit event IS the record other operators read at 3am. Returns
 *  the trimmed reason, or null after sending the typed 400. */
function requireReason(
  body: Record<string, unknown>,
  reply: FastifyReply,
): string | null {
  const reason =
    typeof body.reason === "string" ? body.reason.trim().slice(0, REASON_MAX_CHARS) : "";
  if (reason.length < REASON_MIN_CHARS) {
    reply.code(400).send({
      error: `a reason of at least ${REASON_MIN_CHARS} characters is required`,
      code: "REASON_REQUIRED",
    });
    return null;
  }
  return reason;
}

/* ------------------------------- routes ------------------------------- */

interface ControlAction {
  /** Column flips this action applies (never touches the other switch). */
  set: Partial<{ paused: boolean; killSwitch: boolean }>;
  event: OpsAuditEventType;
  operationId: string;
  /** Kill-class actions additionally require a fresh step-up grant. */
  stepUp: boolean;
}

/**
 * Explicit allowlist projection for trace reads — rationale, action payloads,
 * and observation digests stay server-side. Only `action.kind` (a policy
 * vocabulary token, never learner text) survives. Shared by the list and the
 * single-trace routes so the two can never drift apart.
 */
function projectTraceSummary(r: Record<string, unknown>) {
  return {
    id: r.id,
    seq: r.seq,
    decision: r.decision,
    rung: r.rung,
    servingMode: r.servingMode ?? null,
    fallbackReason: r.fallbackReason ?? null,
    profileVersion: r.profileVersion ?? null,
    latencyMs: r.latencyMs,
    createdAt: r.createdAt,
    actionKind:
      r.action && typeof (r.action as { kind?: unknown }).kind === "string"
        ? (r.action as { kind: string }).kind
        : null,
  };
}

const CONTROL_ACTIONS: Record<string, ControlAction> = {
  // Pause/resume stay role-gated soft stops — a 3am soft stop must never
  // stall on a step-up challenge. Kill/restore are kill-class (§ header):
  // step-up guarded under HIGH_RISK_OPERATIONS "tutor_agent.kill".
  pause: {
    set: { paused: true },
    event: "TUTOR_AGENT_OPS_PAUSED",
    operationId: "agentOpsPause",
    stepUp: false,
  },
  resume: {
    set: { paused: false },
    event: "TUTOR_AGENT_OPS_RESUMED",
    operationId: "agentOpsResume",
    stepUp: false,
  },
  kill: {
    set: { killSwitch: true },
    event: "TUTOR_AGENT_OPS_KILLED",
    operationId: "agentOpsKill",
    stepUp: true,
  },
  restore: {
    set: { killSwitch: false },
    event: "TUTOR_AGENT_OPS_RESTORED",
    operationId: "agentOpsRestore",
    stepUp: true,
  },
};

/* ------------------- Spec 5: stage/rollout action map ------------------- */

interface StageActionSpec {
  /** Contract-vocabulary stages this action may run FROM (server-enforced). */
  from: readonly TutorAgentReadinessState[];
  /** Advances the ladder — blocked while `recertRequired` is set. */
  advance: boolean;
  operationId: string;
}

/**
 * The Spec-5 enablement map in CONTRACT vocabulary. The console renders the
 * same map (disabled actions dimmed with the blocking rule named); this is
 * the enforcing copy. Spec-5 "trained" covers contract trained/evaluated.
 */
export const STAGE_ACTIONS: Record<string, StageActionSpec> = {
  enable_shadow: {
    from: ["trained", "evaluated"],
    advance: true,
    operationId: "agentOpsEnableShadow",
  },
  start_canary: { from: ["shadow"], advance: true, operationId: "agentOpsStartCanary" },
  raise_traffic: {
    from: ["canary", "production"],
    advance: true,
    operationId: "agentOpsRaiseTraffic",
  },
  lower_traffic: {
    from: ["canary", "production", "degraded"],
    advance: false,
    operationId: "agentOpsLowerTraffic",
  },
  rollback_profile: {
    from: ["shadow", "canary", "production", "degraded"],
    advance: false,
    operationId: "agentOpsRollbackProfile",
  },
};

export function registerAgentOpsRoutes(app: FastifyInstance, db: any): void {
  // ── GET /api/tutor/agent/ops/readiness ────────────────────────────────
  app.get("/api/tutor/agent/ops/readiness", { schema: readinessSchema }, async (request, reply) => {
    const operator = requireAiReadOperator(request, reply);
    if (!operator) return;

    // One pass over controls for display + one aggregate query for metrics.
    // resolveTutorAgentGate keeps its own short-lived controls cache, so the
    // 14 gate calls below cost at most one further select.
    let controlRows: Array<{
      tutorKey: string;
      paused: boolean;
      killSwitch: boolean;
      reason: string;
      updatedBy?: string;
      updatedAt?: Date;
    }> = [];
    try {
      controlRows = await db.select().from(tutorAgentControls);
    } catch (err) {
      // The matrix without control rows would silently show every switch as
      // off — for an ops surface that is a lie, so fail loudly instead.
      request.log?.warn?.({ err: String(err) }, "agent-ops controls read failed");
      return reply.code(503).send({ error: "tutor_agent_controls unavailable — matrix withheld" });
    }
    const controls = new Map(controlRows.map((r) => [r.tutorKey, r]));

    let metricsByTutor: Map<string, TutorOpsMetrics>;
    try {
      metricsByTutor = foldTraceAggregates(await loadTraceAggregates(db));
    } catch (err) {
      request.log?.warn?.({ err: String(err) }, "agent-ops trace aggregation failed");
      return reply.code(503).send({ error: "decision-trace metrics unavailable — matrix withheld" });
    }

    // Spec 5: persisted lifecycle + per-tool kill states are load-bearing —
    // rendering "no override" when the table is unreadable would be a lie,
    // so a failed read withholds the matrix like the controls read does.
    // (A non-array result means the store answered with zero rows.)
    let lifecycleByKey: Map<string, Record<string, unknown>>;
    let toolControlsByKey: Map<string, Record<string, unknown>>;
    try {
      const lifecycleRows = await db.select().from(tutorAgentLifecycle);
      lifecycleByKey = new Map(
        (Array.isArray(lifecycleRows) ? lifecycleRows : []).map(
          (r: Record<string, unknown>) => [String(r.tutorKey), r],
        ),
      );
      const toolRows = await db.select().from(tutorAgentToolControls);
      toolControlsByKey = new Map(
        (Array.isArray(toolRows) ? toolRows : []).map((r: Record<string, unknown>) => [
          `${String(r.tutorKey)} ${String(r.toolId)}`,
          r,
        ]),
      );
    } catch (err) {
      request.log?.warn?.({ err: String(err) }, "agent-ops lifecycle read failed");
      return reply
        .code(503)
        .send({ error: "tutor_agent_lifecycle unavailable — matrix withheld" });
    }

    // Supplementary aggregates: a failed read renders the SIGNAL as
    // unavailable (honest per-cell absence) without withholding the matrix.
    const p95ByTutor = await loadLatencyP95(db);
    const sessionsByTutor = await loadActiveAgentSessionCounts(db);
    const incidentsByTutor = await loadOpenIncidentCounts(db);

    const tutors = [];
    for (const tutorKey of TUTOR_KEYS) {
      // The registry test asserts one valid profile per canonical key, so a
      // miss here is registry drift — surface it as an explicit failure row
      // rather than dropping the tutor from a 14-row matrix.
      const profile = getTutorAgentProfile(tutorKey);
      if (!profile) {
        return reply
          .code(500)
          .send({ error: `TutorAgentProfile registry is missing "${tutorKey}"` });
      }
      const control = controls.get(tutorKey);
      const gate = await resolveTutorAgentGate(tutorKey, db);
      const lifecycleRow = lifecycleByKey.get(tutorKey);
      const baseMetrics = metricsByTutor.get(tutorKey);
      const metrics: TutorOpsMetrics = baseMetrics
        ? {
            ...baseMetrics,
            // p95 comes from its own percentile query; null = the read
            // failed or produced no value — never a fabricated number.
            p95LatencyMs: p95ByTutor?.get(tutorKey) ?? null,
          }
        : emptyTutorOpsMetrics();
      tutors.push({
        tutorKey,
        profileVersion: profile.profileVersion,
        personaVersion: profile.personaVersion,
        toolsetVersion: profile.toolsetVersion,
        actionPolicyVersion: profile.actionPolicyVersion,
        domainTools: profile.domainTools,
        modelFamilyBinding: profile.modelFamilyBinding,
        trainingDatasetManifestIds: profile.trainingDatasetManifestIds,
        deploymentStage: profile.deploymentStage,
        rolloutPercent: profile.rolloutPercent,
        readinessState: profile.readinessState,
        reasonCodes: profile.reasonCodes,
        // Spec 5: the persisted lifecycle row the runtime actually consumes.
        // `persisted:false` = no row exists — the registry compile-time
        // state (shown) governs; nothing invents an operator decision.
        lifecycle: lifecycleRow
          ? {
              persisted: true,
              stage: lifecycleRow.stage,
              rolloutPercent: Number(lifecycleRow.rolloutPercent) || 0,
              recertRequired: lifecycleRow.recertRequired === true,
              reason: lifecycleRow.reason ?? "",
              updatedBy: lifecycleRow.updatedBy ?? "",
              updatedAt: lifecycleRow.updatedAt ?? null,
            }
          : {
              persisted: false,
              stage: profile.readinessState,
              rolloutPercent: profile.rolloutPercent,
              recertRequired: false,
            },
        // Per-tool kill states over the profile's real domain toolset.
        tools: profile.domainTools.map((toolId) => {
          const row = toolControlsByKey.get(`${tutorKey} ${toolId}`);
          return {
            toolId,
            disabled: row?.disabled === true,
            reason: (row?.reason as string) ?? "",
            ...(row?.updatedBy ? { updatedBy: row.updatedBy } : {}),
            ...(row?.updatedAt ? { updatedAt: row.updatedAt } : {}),
          };
        }),
        activeSessions:
          sessionsByTutor === null
            ? { state: "unavailable" as const }
            : {
                state: "ok" as const,
                count: sessionsByTutor.get(tutorKey) ?? 0,
                basis: `open agent_lesson sessions (completed_at IS NULL) started in the last ${ACTIVE_SESSION_WINDOW_HOURS}h — persisted store, all instances`,
              },
        openIncidents:
          incidentsByTutor === null
            ? { state: "unavailable" as const }
            : { state: "ok" as const, count: incidentsByTutor.get(tutorKey) ?? 0 },
        control: {
          paused: control?.paused === true,
          killSwitch: control?.killSwitch === true,
          reason: control?.reason ?? "",
          ...(control?.updatedBy ? { updatedBy: control.updatedBy } : {}),
          ...(control?.updatedAt ? { updatedAt: control.updatedAt } : {}),
        },
        gate,
        metrics,
      });
    }

    return {
      generatedAt: new Date().toISOString(),
      windowDays: TRACE_WINDOW_DAYS,
      tutors,
    };
  });

  // ── POST /api/tutor/agent/ops/:tutorKey/{pause,resume,kill,restore} ───
  for (const [action, spec] of Object.entries(CONTROL_ACTIONS)) {
    app.post(
      `/api/tutor/agent/ops/:tutorKey/${action}`,
      { schema: controlWriteSchema(spec.operationId, action) },
      async (request, reply) => {
        const operator = requirePlatformOperator(request, reply);
        if (!operator) return;

        const { tutorKey: rawKey } = request.params as { tutorKey: string };
        const tutorKey = asCanonicalTutorKey(rawKey);
        if (!tutorKey) {
          return reply.code(404).send(unknownTutor(rawKey));
        }

        // Every switch flip must carry an operator-stated reason — the row
        // IS the incident record other operators read at 3am.
        const body = (request.body ?? {}) as Record<string, unknown>;
        const reason = requireReason(body, reply);
        if (reason === null) return;

        // Kill-class actions require a fresh single-use step-up grant
        // (HIGH_RISK_OPERATIONS "tutor_agent.kill"; typed 403 when absent).
        if (spec.stepUp && (await tutorOpsStepUpRefused(request, reply, db))) return;

        const now = new Date();
        const stamp = { reason, updatedBy: operator.sub.slice(0, 128), updatedAt: now };
        // Upsert flips ONLY this action's switch: kill on a never-controlled
        // tutor must create the row (fail-closed hard withdrawal), while a
        // pause must never silently clear an engaged kill switch.
        const [row] = await db
          .insert(tutorAgentControls)
          .values({ tutorKey, ...spec.set, ...stamp })
          .onConflictDoUpdate({
            target: tutorAgentControls.tutorKey,
            set: { ...spec.set, ...stamp },
          })
          .returning();
        if (!row) {
          // No fabricated success: an upsert that returns nothing did not land.
          return reply.code(500).send({ error: "control write did not persist" });
        }

        invalidateTutorControlsCache();
        await emitOpsAudit(db, request, spec.event, tutorKey, operator, {
          reason,
          paused: row.paused === true,
          killSwitch: row.killSwitch === true,
        });

        // Echo the post-write gate so the operator sees the switch actually
        // biting (or an earlier layer still withholding the tutor).
        const gate = await resolveTutorAgentGate(tutorKey, db);
        return {
          tutorKey,
          action,
          control: {
            paused: row.paused === true,
            killSwitch: row.killSwitch === true,
            reason: row.reason ?? reason,
            updatedBy: row.updatedBy ?? stamp.updatedBy,
            updatedAt: row.updatedAt ?? now,
          },
          gate,
          receipt: receiptFor(spec.event, operator),
        };
      },
    );
  }

  // ── Spec 5: guarded stage/rollout actions ─────────────────────────────
  // POST /api/tutor/agent/ops/:tutorKey/lifecycle/{enable_shadow,start_canary,
  // raise_traffic,lower_traffic,rollback_profile}. Enablement is enforced
  // HERE from the persisted stage (or, with no row, the registry state);
  // recertRequired blocks every advance; all are step-up guarded.
  for (const [action, spec] of Object.entries(STAGE_ACTIONS)) {
    app.post(
      `/api/tutor/agent/ops/:tutorKey/lifecycle/${action}`,
      { schema: controlWriteSchema(spec.operationId, `lifecycle/${action}`) },
      async (request, reply) => {
        const operator = requirePlatformOperator(request, reply);
        if (!operator) return;
        const { tutorKey: rawKey } = request.params as { tutorKey: string };
        const tutorKey = asCanonicalTutorKey(rawKey);
        if (!tutorKey) return reply.code(404).send(unknownTutor(rawKey));
        const profile = getTutorAgentProfile(tutorKey);
        if (!profile) {
          return reply.code(500).send({ error: `TutorAgentProfile registry is missing "${tutorKey}"` });
        }

        const body = (request.body ?? {}) as Record<string, unknown>;
        const reason = requireReason(body, reply);
        if (reason === null) return;
        if (await tutorOpsStepUpRefused(request, reply, db)) return;

        // Current stage/rollout: the persisted row when one exists, else
        // the registry compile-time state (never an invented default).
        let existing: Record<string, unknown> | undefined;
        try {
          const rows = await db.select().from(tutorAgentLifecycle);
          existing = (Array.isArray(rows) ? rows : []).find(
            (r: Record<string, unknown>) => r.tutorKey === tutorKey,
          );
        } catch {
          return reply
            .code(503)
            .send({ error: "tutor_agent_lifecycle unavailable — action refused" });
        }
        const currentStage: TutorAgentReadinessState =
          existing && typeof existing.stage === "string" && isContractStage(existing.stage)
            ? existing.stage
            : profile.readinessState;
        const currentRollout = existing
          ? clampPercent(Number(existing.rolloutPercent))
          : clampPercent(profile.rolloutPercent);

        // Server-side enablement: the map IS the rule, in contract vocab.
        if (!spec.from.includes(currentStage)) {
          return reply.code(409).send({
            error: `${action} is not allowed from stage "${currentStage}" (allowed from: ${spec.from.join(", ")})`,
            code: "STAGE_ACTION_NOT_ALLOWED",
            currentStage,
            allowedFrom: spec.from,
          });
        }
        // Recertification hold blocks every ladder ADVANCE until a second
        // approver clears it (recert/clear below).
        if (spec.advance && existing?.recertRequired === true) {
          return reply.code(409).send({
            error: `recertification is required for ${tutorKey} — stage-advance actions are blocked until a second approver clears it`,
            code: "RECERT_REQUIRED",
          });
        }

        // Compute the target stage/rollout per action.
        let nextStage: TutorAgentReadinessState = currentStage;
        let nextRollout = currentRollout;
        const rawPercent = body.percent;
        if (action === "enable_shadow") {
          nextStage = "shadow";
          nextRollout = 0;
        } else if (action === "start_canary") {
          nextStage = "canary";
          nextRollout =
            rawPercent === undefined ? 5 : clampPercent(Number(rawPercent));
          if (nextRollout < 1) {
            return reply.code(400).send({
              error: "start_canary requires a rollout percent of at least 1",
              code: "ROLLOUT_TARGET_INVALID",
            });
          }
        } else if (action === "raise_traffic" || action === "lower_traffic") {
          const target = Number(rawPercent);
          if (!Number.isInteger(target) || target < 0 || target > 100) {
            return reply.code(400).send({
              error: "an integer `percent` between 0 and 100 is required",
              code: "ROLLOUT_TARGET_INVALID",
            });
          }
          if (action === "raise_traffic" && target <= currentRollout) {
            return reply.code(400).send({
              error: `raise_traffic target (${target}%) must exceed the current rollout (${currentRollout}%)`,
              code: "ROLLOUT_TARGET_INVALID",
            });
          }
          if (action === "lower_traffic" && target >= currentRollout) {
            return reply.code(400).send({
              error: `lower_traffic target (${target}%) must be below the current rollout (${currentRollout}%)`,
              code: "ROLLOUT_TARGET_INVALID",
            });
          }
          nextRollout = target;
          // Raising a canary to 100% IS the production promotion — there is
          // no separate promote action; the audit event names both moves.
          if (action === "raise_traffic" && currentStage === "canary" && target === 100) {
            nextStage = "production";
          }
        } else if (action === "rollback_profile") {
          // Rollback target: the registry compile-time state — the last
          // stage that needs no persisted operator decision to justify.
          nextStage = "trained";
          nextRollout = 0;
        }

        const stamp = {
          reason,
          updatedBy: operator.sub.slice(0, 128),
          updatedAt: new Date(),
        };
        const [row] = await db
          .insert(tutorAgentLifecycle)
          .values({
            tutorKey,
            stage: nextStage,
            rolloutPercent: nextRollout,
            recertRequired: existing?.recertRequired === true,
            ...stamp,
          })
          .onConflictDoUpdate({
            target: tutorAgentLifecycle.tutorKey,
            // NEVER touches recertRequired — only recert/require|clear do.
            set: { stage: nextStage, rolloutPercent: nextRollout, ...stamp },
          })
          .returning();
        if (!row) {
          return reply.code(500).send({ error: "lifecycle write did not persist" });
        }
        invalidateTutorLifecycleCache();
        invalidateTutorControlsCache();
        await emitOpsAudit(
          db,
          request,
          "TUTOR_AGENT_OPS_STAGE_CHANGED",
          tutorKey,
          operator,
          {
            action,
            reason,
            fromStage: currentStage,
            toStage: nextStage,
            fromRollout: currentRollout,
            toRollout: nextRollout,
          },
          "tutor_agent_lifecycle",
        );
        const gate = await resolveTutorAgentGate(tutorKey, db);
        return {
          tutorKey,
          action,
          lifecycle: {
            persisted: true,
            stage: row.stage,
            rolloutPercent: Number(row.rolloutPercent) || 0,
            recertRequired: row.recertRequired === true,
            reason: row.reason ?? reason,
            updatedBy: row.updatedBy ?? stamp.updatedBy,
            updatedAt: row.updatedAt ?? stamp.updatedAt,
          },
          ...(action === "rollback_profile"
            ? { rollbackTarget: "profile registry state (trained @ 0% rollout)" }
            : {}),
          gate,
          receipt: receiptFor("TUTOR_AGENT_OPS_STAGE_CHANGED", operator),
        };
      },
    );
  }

  // ── Spec 5: per-tool kill switches ────────────────────────────────────
  // POST /api/tutor/agent/ops/:tutorKey/tools/:toolId/{disable,enable}.
  // The orchestrator's dispatch consults these rows and skips a disabled
  // tool exactly as if it errored — the honest alternate activity serves.
  for (const toolAction of ["disable", "enable"] as const) {
    app.post(
      `/api/tutor/agent/ops/:tutorKey/tools/:toolId/${toolAction}`,
      {
        schema: {
          tags: ["TutorAgentOps"],
          operationId: toolAction === "disable" ? "agentOpsToolDisable" : "agentOpsToolEnable",
          summary: `POST /api/tutor/agent/ops/:tutorKey/tools/:toolId/${toolAction}`,
          params: {
            type: "object",
            required: ["tutorKey", "toolId"],
            additionalProperties: true,
            properties: { tutorKey: { type: "string" }, toolId: { type: "string" } },
          },
          body: passthroughObject,
          response: {
            200: passthroughObject,
            400: errorResponse,
            401: errorResponse,
            403: errorResponse,
            404: errorResponse,
            500: errorResponse,
          },
        } as const,
      },
      async (request, reply) => {
        const operator = requirePlatformOperator(request, reply);
        if (!operator) return;
        const { tutorKey: rawKey, toolId } = request.params as {
          tutorKey: string;
          toolId: string;
        };
        const tutorKey = asCanonicalTutorKey(rawKey);
        if (!tutorKey) return reply.code(404).send(unknownTutor(rawKey));
        const profile = getTutorAgentProfile(tutorKey);
        // Only the profile's real domain tools have an operator switch —
        // the core read belt and write tools are policy-governed, not
        // operator-disablable, and a switch that matches no dispatched tool
        // would be a control that affects nothing.
        if (!profile || !(profile.domainTools as readonly string[]).includes(toolId)) {
          return reply.code(404).send({
            error: `"${toolId}" is not a domain tool of ${tutorKey}`,
            code: "UNKNOWN_TOOL",
          });
        }
        const body = (request.body ?? {}) as Record<string, unknown>;
        const reason = requireReason(body, reply);
        if (reason === null) return;
        if (await tutorOpsStepUpRefused(request, reply, db)) return;

        const disabled = toolAction === "disable";
        const stamp = { reason, updatedBy: operator.sub.slice(0, 128), updatedAt: new Date() };
        const [row] = await db
          .insert(tutorAgentToolControls)
          .values({ tutorKey, toolId, disabled, ...stamp })
          .onConflictDoUpdate({
            target: [tutorAgentToolControls.tutorKey, tutorAgentToolControls.toolId],
            set: { disabled, ...stamp },
          })
          .returning();
        if (!row) {
          return reply.code(500).send({ error: "tool-control write did not persist" });
        }
        invalidateTutorLifecycleCache();
        const event = disabled ? "TUTOR_AGENT_OPS_TOOL_DISABLED" : "TUTOR_AGENT_OPS_TOOL_ENABLED";
        await emitOpsAudit(
          db,
          request,
          event,
          tutorKey,
          operator,
          { toolId, reason, disabled },
          "tutor_agent_tool_control",
        );
        return {
          tutorKey,
          toolId,
          control: {
            disabled: row.disabled === true,
            reason: row.reason ?? reason,
            updatedBy: row.updatedBy ?? stamp.updatedBy,
            updatedAt: row.updatedAt ?? stamp.updatedAt,
          },
          receipt: receiptFor(event, operator),
        };
      },
    );
  }

  // ── Spec 5: incidents ─────────────────────────────────────────────────
  app.get(
    "/api/tutor/agent/ops/:tutorKey/incidents",
    {
      schema: {
        tags: ["TutorAgentOps"],
        operationId: "agentOpsIncidentsList",
        summary: "GET /api/tutor/agent/ops/:tutorKey/incidents",
        params: tutorKeyParams,
        response: { 200: passthroughObject, 401: errorResponse, 403: errorResponse, 404: errorResponse },
      } as const,
    },
    async (request, reply) => {
      const operator = requireAiReadOperator(request, reply);
      if (!operator) return;
      const { tutorKey: rawKey } = request.params as { tutorKey: string };
      const tutorKey = asCanonicalTutorKey(rawKey);
      if (!tutorKey) return reply.code(404).send(unknownTutor(rawKey));
      const rows = (await db
        .select()
        .from(tutorAgentIncidents)
        .where(eq(tutorAgentIncidents.tutorKey, tutorKey))
        .orderBy(desc(tutorAgentIncidents.openedAt))
        .limit(INCIDENTS_LIMIT)) as Array<Record<string, unknown>>;
      return {
        tutorKey,
        count: rows.length,
        incidents: rows.map((r) => ({
          id: r.id,
          title: r.title,
          status: r.status,
          openedBy: r.openedBy,
          openedAt: r.openedAt,
          resolvedBy: r.resolvedBy ?? null,
          resolvedAt: r.resolvedAt ?? null,
          reason: r.reason,
          traceIds: Array.isArray(r.traceIds) ? r.traceIds : [],
        })),
      };
    },
  );

  app.post(
    "/api/tutor/agent/ops/:tutorKey/incidents",
    { schema: controlWriteSchema("agentOpsIncidentOpen", "incidents") },
    async (request, reply) => {
      const operator = requirePlatformOperator(request, reply);
      if (!operator) return;
      const { tutorKey: rawKey } = request.params as { tutorKey: string };
      const tutorKey = asCanonicalTutorKey(rawKey);
      if (!tutorKey) return reply.code(404).send(unknownTutor(rawKey));
      const body = (request.body ?? {}) as Record<string, unknown>;
      const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) : "";
      if (title.length < 3) {
        return reply
          .code(400)
          .send({ error: "a title of at least 3 characters is required", code: "TITLE_REQUIRED" });
      }
      const reason = requireReason(body, reply);
      if (reason === null) return;
      // Optional pinned decision-trace ids — ids only, capped, never text.
      const traceIds = Array.isArray(body.traceIds)
        ? body.traceIds.filter((t): t is string => typeof t === "string").slice(0, INCIDENT_TRACE_IDS_MAX)
        : [];
      const [row] = await db
        .insert(tutorAgentIncidents)
        .values({
          tutorKey,
          title,
          status: "open",
          openedBy: operator.sub.slice(0, 128),
          reason,
          traceIds,
        })
        .returning();
      if (!row) return reply.code(500).send({ error: "incident write did not persist" });
      await emitOpsAudit(
        db,
        request,
        "TUTOR_AGENT_OPS_INCIDENT_OPENED",
        tutorKey,
        operator,
        { incidentId: row.id, title, reason, traceIds },
        "tutor_agent_incident",
      );
      return {
        tutorKey,
        incident: {
          id: row.id,
          title: row.title,
          status: row.status,
          openedBy: row.openedBy,
          openedAt: row.openedAt,
          resolvedBy: null,
          resolvedAt: null,
          reason: row.reason,
          traceIds: Array.isArray(row.traceIds) ? row.traceIds : [],
        },
        receipt: receiptFor("TUTOR_AGENT_OPS_INCIDENT_OPENED", operator),
      };
    },
  );

  app.post(
    "/api/tutor/agent/ops/:tutorKey/incidents/:incidentId/resolve",
    {
      schema: {
        tags: ["TutorAgentOps"],
        operationId: "agentOpsIncidentResolve",
        summary: "POST /api/tutor/agent/ops/:tutorKey/incidents/:incidentId/resolve",
        params: {
          type: "object",
          required: ["tutorKey", "incidentId"],
          additionalProperties: true,
          properties: { tutorKey: { type: "string" }, incidentId: { type: "string" } },
        },
        body: passthroughObject,
        response: {
          200: passthroughObject,
          400: errorResponse,
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
          500: errorResponse,
        },
      } as const,
    },
    async (request, reply) => {
      const operator = requirePlatformOperator(request, reply);
      if (!operator) return;
      const { tutorKey: rawKey, incidentId } = request.params as {
        tutorKey: string;
        incidentId: string;
      };
      const tutorKey = asCanonicalTutorKey(rawKey);
      if (!tutorKey) return reply.code(404).send(unknownTutor(rawKey));
      const body = (request.body ?? {}) as Record<string, unknown>;
      const reason = requireReason(body, reply);
      if (reason === null) return;
      // Bound to id + tutor + open status: resolving a resolved (or foreign)
      // incident is a typed 404, never a silent success.
      const rows = (await db
        .update(tutorAgentIncidents)
        .set({
          status: "resolved",
          resolvedBy: operator.sub.slice(0, 128),
          resolvedAt: new Date(),
        })
        .where(
          and(
            eq(tutorAgentIncidents.id, incidentId),
            eq(tutorAgentIncidents.tutorKey, tutorKey),
            eq(tutorAgentIncidents.status, "open"),
          ),
        )
        .returning()) as Array<Record<string, unknown>>;
      const row = rows[0];
      if (!row) {
        return reply.code(404).send({
          error: `no OPEN incident "${incidentId}" for tutor "${tutorKey}"`,
          code: "INCIDENT_NOT_OPEN",
        });
      }
      // The resolution reason lands on the audit chain (the row keeps its
      // opening reason — history is not overwritten).
      await emitOpsAudit(
        db,
        request,
        "TUTOR_AGENT_OPS_INCIDENT_RESOLVED",
        tutorKey,
        operator,
        { incidentId, reason },
        "tutor_agent_incident",
      );
      return {
        tutorKey,
        incident: {
          id: row.id,
          title: row.title,
          status: row.status,
          openedBy: row.openedBy,
          openedAt: row.openedAt,
          resolvedBy: row.resolvedBy ?? null,
          resolvedAt: row.resolvedAt ?? null,
          reason: row.reason,
          traceIds: Array.isArray(row.traceIds) ? row.traceIds : [],
        },
        receipt: receiptFor("TUTOR_AGENT_OPS_INCIDENT_RESOLVED", operator),
      };
    },
  );

  // ── Spec 5: recertification hold ──────────────────────────────────────
  // require: any operator, any stage. clear: needs a SECOND approver named
  // in the body (≠ the acting operator) — one person cannot both demand and
  // waive recertification.
  for (const recertAction of ["require", "clear"] as const) {
    app.post(
      `/api/tutor/agent/ops/:tutorKey/recert/${recertAction}`,
      {
        schema: controlWriteSchema(
          recertAction === "require" ? "agentOpsRecertRequire" : "agentOpsRecertClear",
          `recert/${recertAction}`,
        ),
      },
      async (request, reply) => {
        const operator = requirePlatformOperator(request, reply);
        if (!operator) return;
        const { tutorKey: rawKey } = request.params as { tutorKey: string };
        const tutorKey = asCanonicalTutorKey(rawKey);
        if (!tutorKey) return reply.code(404).send(unknownTutor(rawKey));
        const profile = getTutorAgentProfile(tutorKey);
        if (!profile) {
          return reply.code(500).send({ error: `TutorAgentProfile registry is missing "${tutorKey}"` });
        }
        const body = (request.body ?? {}) as Record<string, unknown>;
        const reason = requireReason(body, reply);
        if (reason === null) return;

        let secondApprover = "";
        if (recertAction === "clear") {
          secondApprover =
            typeof body.secondApprover === "string" ? body.secondApprover.trim().slice(0, 128) : "";
          if (!secondApprover || secondApprover === operator.sub) {
            return reply.code(400).send({
              error:
                "clearing a recertification hold requires a `secondApprover` distinct from the acting operator",
              code: "SECOND_APPROVER_REQUIRED",
            });
          }
        }

        let existing: Record<string, unknown> | undefined;
        try {
          const rows = await db.select().from(tutorAgentLifecycle);
          existing = (Array.isArray(rows) ? rows : []).find(
            (r: Record<string, unknown>) => r.tutorKey === tutorKey,
          );
        } catch {
          return reply
            .code(503)
            .send({ error: "tutor_agent_lifecycle unavailable — action refused" });
        }
        if (recertAction === "clear" && existing?.recertRequired !== true) {
          // Clearing a hold that is not set would announce an action that
          // changes nothing — refuse with the honest state instead.
          return reply.code(409).send({
            error: `no recertification hold is set for ${tutorKey}`,
            code: "RECERT_NOT_SET",
          });
        }

        const recertRequired = recertAction === "require";
        const stamp = { reason, updatedBy: operator.sub.slice(0, 128), updatedAt: new Date() };
        const [row] = await db
          .insert(tutorAgentLifecycle)
          .values({
            tutorKey,
            // Fresh row seeds from the registry state — the hold does not
            // invent a stage the program never reached.
            stage: existing?.stage ?? profile.readinessState,
            rolloutPercent: existing
              ? clampPercent(Number(existing.rolloutPercent))
              : clampPercent(profile.rolloutPercent),
            recertRequired,
            ...stamp,
          })
          .onConflictDoUpdate({
            target: tutorAgentLifecycle.tutorKey,
            // Only the hold + stamp — stage/rollout stay untouched.
            set: { recertRequired, ...stamp },
          })
          .returning();
        if (!row) return reply.code(500).send({ error: "lifecycle write did not persist" });
        invalidateTutorLifecycleCache();
        const event = recertRequired
          ? "TUTOR_AGENT_OPS_RECERT_REQUIRED"
          : "TUTOR_AGENT_OPS_RECERT_CLEARED";
        await emitOpsAudit(
          db,
          request,
          event,
          tutorKey,
          operator,
          { reason, ...(secondApprover ? { secondApprover } : {}) },
          "tutor_agent_lifecycle",
        );
        return {
          tutorKey,
          lifecycle: {
            persisted: true,
            stage: row.stage,
            rolloutPercent: Number(row.rolloutPercent) || 0,
            recertRequired: row.recertRequired === true,
            reason: row.reason ?? reason,
            updatedBy: row.updatedBy ?? stamp.updatedBy,
            updatedAt: row.updatedAt ?? stamp.updatedAt,
          },
          ...(secondApprover ? { secondApprover } : {}),
          receipt: receiptFor(event, operator),
        };
      },
    );
  }

  // ── GET /api/tutor/agent/ops/:tutorKey/traces ─────────────────────────
  app.get(
    "/api/tutor/agent/ops/:tutorKey/traces",
    { schema: tracesSchema },
    async (request, reply) => {
      const operator = requireAiReadOperator(request, reply);
      if (!operator) return;

      const { tutorKey: rawKey } = request.params as { tutorKey: string };
      const tutorKey = asCanonicalTutorKey(rawKey);
      if (!tutorKey) {
        return reply.code(404).send(unknownTutor(rawKey));
      }

      const rawLimit = Number((request.query as { limit?: string } | undefined)?.limit);
      const limit = Number.isFinite(rawLimit)
        ? Math.min(Math.max(Math.floor(rawLimit), 1), TRACES_MAX_LIMIT)
        : TRACES_DEFAULT_LIMIT;

      let rows: Array<Record<string, unknown>>;
      try {
        rows = (await db
          .select()
          .from(tutorDecisionTraces)
          .where(eq(tutorDecisionTraces.tutorKey, tutorKey))
          .orderBy(desc(tutorDecisionTraces.createdAt))
          .limit(limit)) as Array<Record<string, unknown>>;
      } catch {
        // C6: an unreadable trace store is a typed outage, never "no traces".
        return reply.code(503).send(OPS_UNAVAILABLE);
      }

      const traces = rows.map(projectTraceSummary);

      return { tutorKey, count: traces.length, traces, readAt: new Date().toISOString() };
    },
  );

  // ── GET /api/tutor/agent/ops/:tutorKey/traces/:traceId ────────────────
  // Single-trace read for the Tutor Agent Operations console's trace page.
  // Same allowlist as the list route PLUS the envelope-binding fields the
  // trace row already carries safely (exact version/serving/deployment
  // metadata — TutorAgentTurnEnvelope bindings, never learner content).
  app.get(
    "/api/tutor/agent/ops/:tutorKey/traces/:traceId",
    { schema: traceByIdSchema },
    async (request, reply) => {
      const operator = requireAiReadOperator(request, reply);
      if (!operator) return;

      const { tutorKey: rawKey, traceId } = request.params as {
        tutorKey: string;
        traceId: string;
      };
      const tutorKey = asCanonicalTutorKey(rawKey);
      if (!tutorKey) {
        return reply.code(404).send(unknownTutor(rawKey));
      }

      const traceNotFound = () =>
        reply.code(404).send({
          error: `trace "${traceId}" not found for tutor "${tutorKey}"`,
          code: "TRACE_NOT_FOUND",
        });
      // C6: a malformed id cannot name a trace — same typed 404 (it used to
      // reach Postgres and surface as a 500).
      if (!UUID_RE.test(traceId)) return traceNotFound();

      // Bound to BOTH the id and the tutor key: a trace id from another
      // tutor's timeline is a 404 here, not a cross-tutor read.
      let rows: Array<Record<string, unknown>>;
      try {
        rows = (await db
          .select()
          .from(tutorDecisionTraces)
          .where(
            and(eq(tutorDecisionTraces.tutorKey, tutorKey), eq(tutorDecisionTraces.id, traceId)),
          )
          .limit(1)) as Array<Record<string, unknown>>;
      } catch {
        return reply.code(503).send(OPS_UNAVAILABLE);
      }
      const row = rows[0];
      if (!row) {
        // Typed not-found: absent is a real state, never an empty 200.
        return reply.code(404).send({
          error: `trace "${traceId}" not found for tutor "${tutorKey}"`,
          code: "TRACE_NOT_FOUND",
        });
      }

      return {
        tutorKey,
        trace: {
          ...projectTraceSummary(row),
          // Envelope bindings (nullable for pre-program rows) — version and
          // serving identity only; rationale/action payloads stay excluded.
          policyVersion: row.policyVersion ?? null,
          promptVersion: row.promptVersion ?? null,
          modelId: row.modelId ?? null,
          deploymentId: row.deploymentId ?? null,
          artifactDigest: row.artifactDigest ?? null,
          correlationId: row.correlationId ?? null,
        },
        readAt: new Date().toISOString(),
      };
    },
  );

  // ── C6 (WS3): GET /api/tutor/agent/ops/:tutorKey/outcomes ──────────────
  // Outcome aggregates over the tutor's decision traces for a window of
  // `days` (1–90, default 7): decision-class totals and rates, serving
  // modes, top fallback and rejection reasons, a per-day series and latency
  // (avg + p95). Aggregate-side SQL only — no per-turn rows, no learner,
  // tenant or session identifiers leave the service. A zero-traffic window
  // reports zeros with note "no_traffic" and sourceAsOf null; a failed read
  // is 503, never zeros.
  app.get(
    "/api/tutor/agent/ops/:tutorKey/outcomes",
    {
      schema: {
        tags: ["TutorAgentOps"],
        operationId: "agentOpsOutcomes",
        summary: "GET /api/tutor/agent/ops/:tutorKey/outcomes",
        params: tutorKeyParams,
        response: {
          200: passthroughObject,
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
          422: errorResponse,
          503: errorResponse,
        },
      } as const,
    },
    async (request, reply) => {
      const operator = requireAiReadOperator(request, reply);
      if (!operator) return;
      const { tutorKey: rawKey } = request.params as { tutorKey: string };
      const tutorKey = asCanonicalTutorKey(rawKey);
      if (!tutorKey) return reply.code(404).send(unknownTutor(rawKey));
      const rawDays = (request.query as { days?: string } | undefined)?.days;
      let days = TRACE_WINDOW_DAYS;
      if (rawDays !== undefined) {
        const n = Number(rawDays);
        if (!Number.isInteger(n) || n < 1 || n > OUTCOME_MAX_DAYS) {
          return reply.code(422).send({ error: "days must be an integer 1–90", code: "invalid_days" });
        }
        days = n;
      }
      const to = new Date();
      const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
      const fromIso = from.toISOString();
      const window = sql`tutor_key = ${tutorKey} AND created_at >= ${fromIso}::timestamp`;
      try {
        const [totals] = rowsOf(
          await db.execute(sql`SELECT
              count(*)::int AS turns,
              count(*) FILTER (WHERE decision LIKE 'accepted%')::int AS accepted,
              count(*) FILTER (WHERE decision LIKE 'fallback%')::int AS fallback,
              count(*) FILTER (WHERE decision LIKE 'rejected%')::int AS rejected,
              count(*) FILTER (WHERE decision LIKE 'skipped%')::int AS skipped,
              avg(latency_ms)::float AS avg_latency,
              percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms)::float AS p95_latency,
              max(created_at) AS newest
            FROM tutor_decision_traces WHERE ${window}`),
        );
        const byDay = rowsOf(
          await db.execute(sql`SELECT
              to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day,
              count(*)::int AS turns,
              count(*) FILTER (WHERE decision LIKE 'accepted%')::int AS accepted,
              count(*) FILTER (WHERE decision LIKE 'fallback%')::int AS fallback,
              count(*) FILTER (WHERE decision LIKE 'rejected%')::int AS rejected
            FROM tutor_decision_traces WHERE ${window} GROUP BY 1 ORDER BY 1`),
        );
        const modes = rowsOf(
          await db.execute(sql`SELECT coalesce(serving_mode, 'unrecorded') AS mode, count(*)::int AS n
            FROM tutor_decision_traces WHERE ${window} GROUP BY 1 ORDER BY 2 DESC`),
        );
        const fallbackReasons = rowsOf(
          await db.execute(sql`SELECT coalesce(fallback_reason, decision) AS reason, count(*)::int AS n
            FROM tutor_decision_traces WHERE ${window} AND decision LIKE 'fallback%'
            GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT ${OUTCOME_TOP_REASONS}`),
        );
        const rejectionReasons = rowsOf(
          await db.execute(sql`SELECT decision AS reason, count(*)::int AS n
            FROM tutor_decision_traces WHERE ${window} AND decision LIKE 'rejected%'
            GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT ${OUTCOME_TOP_REASONS}`),
        );
        const turns = Number(totals?.turns ?? 0);
        const rate = (n: unknown) => (turns > 0 ? round4(Number(n) / turns) : 0);
        const newest = totals?.newest ? new Date(totals.newest).toISOString() : null;
        return {
          contract: "tutor-ops-outcomes/v1",
          tutorKey,
          window: { days, from: fromIso, to: to.toISOString() },
          totals: {
            turns,
            accepted: Number(totals?.accepted ?? 0),
            fallback: Number(totals?.fallback ?? 0),
            rejected: Number(totals?.rejected ?? 0),
            skipped: Number(totals?.skipped ?? 0),
          },
          rates: {
            accepted: rate(totals?.accepted),
            fallback: rate(totals?.fallback),
            rejected: rate(totals?.rejected),
          },
          latency: {
            avgMs: turns > 0 && totals?.avg_latency != null ? Math.round(Number(totals.avg_latency)) : null,
            p95Ms: turns > 0 && totals?.p95_latency != null ? Math.round(Number(totals.p95_latency)) : null,
          },
          servingModes: Object.fromEntries(modes.map((m: any) => [String(m.mode), Number(m.n)])),
          topFallbackReasons: fallbackReasons.map((r: any) => ({ reason: String(r.reason), count: Number(r.n) })),
          topRejectionReasons: rejectionReasons.map((r: any) => ({ reason: String(r.reason), count: Number(r.n) })),
          byDay: byDay.map((d: any) => ({
            day: d.day,
            turns: Number(d.turns),
            accepted: Number(d.accepted),
            fallback: Number(d.fallback),
            rejected: Number(d.rejected),
          })),
          ...(turns === 0 ? { note: "no_traffic" as const } : {}),
          basis:
            "tutor_decision_traces in the window; decision classes by prefix " +
            "(accepted|fallback|rejected|skipped). Per-tool outcomes are not recorded on traces.",
          readAt: new Date().toISOString(),
          sourceAsOf: newest,
        };
      } catch (err) {
        request.log?.error?.({ tutorKey, err: (err as Error).message }, "tutor outcome aggregates unavailable");
        return reply.code(503).send(OPS_UNAVAILABLE);
      }
    },
  );

  // ── C6 (WS3): GET /api/tutor/agent/ops/:tutorKey/audit ─────────────────
  // Lifecycle audit history: every hash-chained TUTOR_AGENT_OPS_* event for
  // the tutor (pause/kill/stage/rollout/tool/incident/recert), newest
  // first. Keyset on the audit chain's monotonic seq, pinned to the
  // snapshot the first page saw, with a snapshot total. Details are an
  // explicit allowlist of the fields the ops routes write.
  app.get(
    "/api/tutor/agent/ops/:tutorKey/audit",
    {
      schema: {
        tags: ["TutorAgentOps"],
        operationId: "agentOpsAuditHistory",
        summary: "GET /api/tutor/agent/ops/:tutorKey/audit",
        params: tutorKeyParams,
        response: {
          200: passthroughObject,
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
          422: errorResponse,
          503: errorResponse,
        },
      } as const,
    },
    async (request, reply) => {
      const operator = requireAiReadOperator(request, reply);
      if (!operator) return;
      const { tutorKey: rawKey } = request.params as { tutorKey: string };
      const tutorKey = asCanonicalTutorKey(rawKey);
      if (!tutorKey) return reply.code(404).send(unknownTutor(rawKey));
      const q = (request.query ?? {}) as { cursor?: string; limit?: string };
      let limit = 50;
      if (q.limit !== undefined) {
        const n = Number(q.limit);
        if (!Number.isInteger(n) || n < 1 || n > 200) {
          return reply.code(422).send({ error: "limit must be an integer 1–200", code: "invalid_limit" });
        }
        limit = n;
      }
      let after: number | null = null;
      let snapshot: number | null = null;
      if (q.cursor !== undefined) {
        const decoded = decodeSeqCursor(q.cursor);
        if (!decoded) return reply.code(422).send({ error: "malformed cursor", code: "invalid_cursor" });
        after = decoded.after;
        snapshot = decoded.snapshot;
      }
      try {
        if (snapshot === null) {
          const [head] = rowsOf(await db.execute(sql`SELECT coalesce(max(seq),0)::bigint AS s FROM audit_events`));
          snapshot = Number(head?.s ?? 0);
        }
        const filter = sql`resource_id = ${tutorKey} AND left(event_type, 16) = 'TUTOR_AGENT_OPS_' AND seq <= ${snapshot}`;
        const page = rowsOf(
          await db.execute(
            sql`SELECT id, seq, event_type, user_id, resource_type, details, created_at FROM audit_events WHERE ${filter}${
              after !== null ? sql` AND seq < ${after}` : sql``
            } ORDER BY seq DESC LIMIT ${limit + 1}`,
          ),
        );
        const [{ n }] = rowsOf(await db.execute(sql`SELECT count(*)::int AS n FROM audit_events WHERE ${filter}`));
        const items = page.slice(0, limit);
        const last = items[items.length - 1];
        return {
          contract: "tutor-ops-audit/v1",
          tutorKey,
          items: items.map((r: any) => ({
            id: r.id,
            seq: Number(r.seq),
            event: r.event_type,
            resourceType: r.resource_type ?? null,
            at: r.created_at ? new Date(r.created_at).toISOString() : null,
            actorId: r.user_id ?? (typeof r.details?.updatedBy === "string" ? r.details.updatedBy : null),
            callerRole: typeof r.details?.callerRole === "string" ? r.details.callerRole : null,
            details: pickAuditDetails(r.details),
          })),
          nextCursor: page.length > limit && last ? encodeSeqCursor(Number(last.seq), snapshot) : null,
          total: Number(n),
          readAt: new Date().toISOString(),
        };
      } catch (err) {
        request.log?.error?.({ tutorKey, err: (err as Error).message }, "tutor ops audit history unavailable");
        return reply.code(503).send(OPS_UNAVAILABLE);
      }
    },
  );
}
