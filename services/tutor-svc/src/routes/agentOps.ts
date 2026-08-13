/**
 * All-Tutors Agentic Program — Phase 10 per-tutor OPERATIONS surface.
 *
 *   GET  /api/tutor/agent/ops/readiness            — the 14-tutor readiness matrix
 *   POST /api/tutor/agent/ops/:tutorKey/pause      — resumable soft stop
 *   POST /api/tutor/agent/ops/:tutorKey/resume     — lift a pause
 *   POST /api/tutor/agent/ops/:tutorKey/kill       — hard per-tutor withdrawal
 *   POST /api/tutor/agent/ops/:tutorKey/restore    — lift a kill switch
 *   GET  /api/tutor/agent/ops/:tutorKey/traces     — recent decision traces (sanitised)
 *   GET  /api/tutor/agent/ops/:tutorKey/traces/:traceId — ONE sanitised trace
 *        (same allowlist + the envelope-binding version/serving fields)
 *
 * AUTH — this is a PLATFORM ADMIN surface. tutor-svc's global auth hook
 * (lib/tenant.ts registerAuthHook) has already resolved `request.auth` from
 * a Bearer/cookie JWT or the shared x-service-token. On top of that, every
 * ops route requires role "service" (the admin BFF, which enforces
 * PLATFORM_ADMIN + session upstream — the same trust model as every other
 * tutor-svc internal surface) or a direct PLATFORM_ADMIN JWT. DISTRICT_ADMIN
 * is deliberately excluded: pause/kill are platform-wide, cross-tenant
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
import { and, desc, eq, gte, sql } from "drizzle-orm";
import {
  appendAudit,
  auditEvents,
  tutorAgentControls,
  tutorDecisionTraces,
} from "@aivo/db";
import { TUTOR_KEYS } from "@aivo/aivo-intelligence-contracts";
import { getTutorAgentProfile } from "../agent/profiles.js";
import {
  resolveTutorAgentGate,
  // The exported cache reset is test-named but it is the only invalidation
  // hook tutor-controls exposes. Without it, the very replica that just
  // acknowledged a kill/pause could keep serving the tutor for up to the
  // controls-cache TTL (15s); other replicas still converge via that TTL.
  _resetTutorControlsCacheForTest as invalidateTutorControlsCache,
} from "../agent/tutor-controls.js";

/** Metrics window. 7 days matches the program's weekly readiness review. */
const TRACE_WINDOW_DAYS = 7;
const TRACES_DEFAULT_LIMIT = 50;
const TRACES_MAX_LIMIT = 200;
/** `reason` is operator prose destined for audit rows — cap, don't reject. */
const REASON_MAX_CHARS = 500;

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
      500: errorResponse,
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
    reply.code(401).send({ error: "Authentication required" });
    return null;
  }
  if (auth.role === "service" || auth.role === "PLATFORM_ADMIN") {
    return { sub: auth.sub, role: auth.role };
  }
  reply.code(403).send({ error: "Forbidden — platform-operator surface" });
  return null;
}

/** Fail-closed key check: only the 14 canonical tutors have an ops surface. */
function asCanonicalTutorKey(raw: string): (typeof TUTOR_KEYS)[number] | null {
  return (TUTOR_KEYS as readonly string[]).includes(raw)
    ? (raw as (typeof TUTOR_KEYS)[number])
    : null;
}

/* ------------------------------ metrics ------------------------------- */

export interface TutorOpsMetrics {
  turns: number;
  accepted: number;
  fallbackRate: number;
  invalidActionRate: number;
  avgLatencyMs: number;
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

/* ------------------------------- audit -------------------------------- */

type OpsAuditEventType =
  | "TUTOR_AGENT_OPS_PAUSED"
  | "TUTOR_AGENT_OPS_RESUMED"
  | "TUTOR_AGENT_OPS_KILLED"
  | "TUTOR_AGENT_OPS_RESTORED";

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
): Promise<void> {
  try {
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: null,
      // userId is a uuid column; the synthetic service principal is not one.
      userId: operator.role !== "service" ? operator.sub : null,
      onBehalfOfId: null,
      eventType,
      resourceType: "tutor_agent_control",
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

/* ------------------------------- routes ------------------------------- */

interface ControlAction {
  /** Column flips this action applies (never touches the other switch). */
  set: Partial<{ paused: boolean; killSwitch: boolean }>;
  event: OpsAuditEventType;
  operationId: string;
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
  pause: { set: { paused: true }, event: "TUTOR_AGENT_OPS_PAUSED", operationId: "agentOpsPause" },
  resume: { set: { paused: false }, event: "TUTOR_AGENT_OPS_RESUMED", operationId: "agentOpsResume" },
  kill: { set: { killSwitch: true }, event: "TUTOR_AGENT_OPS_KILLED", operationId: "agentOpsKill" },
  restore: {
    set: { killSwitch: false },
    event: "TUTOR_AGENT_OPS_RESTORED",
    operationId: "agentOpsRestore",
  },
};

export function registerAgentOpsRoutes(app: FastifyInstance, db: any): void {
  // ── GET /api/tutor/agent/ops/readiness ────────────────────────────────
  app.get("/api/tutor/agent/ops/readiness", { schema: readinessSchema }, async (request, reply) => {
    const operator = requirePlatformOperator(request, reply);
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
        control: {
          paused: control?.paused === true,
          killSwitch: control?.killSwitch === true,
          reason: control?.reason ?? "",
          ...(control?.updatedBy ? { updatedBy: control.updatedBy } : {}),
          ...(control?.updatedAt ? { updatedAt: control.updatedAt } : {}),
        },
        gate,
        metrics: metricsByTutor.get(tutorKey) ?? emptyTutorOpsMetrics(),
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
          return reply.code(404).send({ error: `unknown tutor "${rawKey}"` });
        }

        // Every switch flip must carry an operator-stated reason — the row
        // IS the incident record other operators read at 3am.
        const body = (request.body ?? {}) as Record<string, unknown>;
        const reason =
          typeof body.reason === "string" ? body.reason.trim().slice(0, REASON_MAX_CHARS) : "";
        if (!reason) {
          return reply
            .code(400)
            .send({ error: "a non-empty reason is required", code: "REASON_REQUIRED" });
        }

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
        };
      },
    );
  }

  // ── GET /api/tutor/agent/ops/:tutorKey/traces ─────────────────────────
  app.get(
    "/api/tutor/agent/ops/:tutorKey/traces",
    { schema: tracesSchema },
    async (request, reply) => {
      const operator = requirePlatformOperator(request, reply);
      if (!operator) return;

      const { tutorKey: rawKey } = request.params as { tutorKey: string };
      const tutorKey = asCanonicalTutorKey(rawKey);
      if (!tutorKey) {
        return reply.code(404).send({ error: `unknown tutor "${rawKey}"` });
      }

      const rawLimit = Number((request.query as { limit?: string } | undefined)?.limit);
      const limit = Number.isFinite(rawLimit)
        ? Math.min(Math.max(Math.floor(rawLimit), 1), TRACES_MAX_LIMIT)
        : TRACES_DEFAULT_LIMIT;

      const rows = (await db
        .select()
        .from(tutorDecisionTraces)
        .where(eq(tutorDecisionTraces.tutorKey, tutorKey))
        .orderBy(desc(tutorDecisionTraces.createdAt))
        .limit(limit)) as Array<Record<string, unknown>>;

      const traces = rows.map(projectTraceSummary);

      return { tutorKey, count: traces.length, traces };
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
      const operator = requirePlatformOperator(request, reply);
      if (!operator) return;

      const { tutorKey: rawKey, traceId } = request.params as {
        tutorKey: string;
        traceId: string;
      };
      const tutorKey = asCanonicalTutorKey(rawKey);
      if (!tutorKey) {
        return reply.code(404).send({ error: `unknown tutor "${rawKey}"` });
      }

      // Bound to BOTH the id and the tutor key: a trace id from another
      // tutor's timeline is a 404 here, not a cross-tutor read.
      const rows = (await db
        .select()
        .from(tutorDecisionTraces)
        .where(
          and(eq(tutorDecisionTraces.tutorKey, tutorKey), eq(tutorDecisionTraces.id, traceId)),
        )
        .limit(1)) as Array<Record<string, unknown>>;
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
      };
    },
  );
}
