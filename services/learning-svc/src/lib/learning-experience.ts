/**
 * Shared plumbing for the Complete Learning Experience routes (E1–E4):
 * co-learning, projects/portfolio, classroom live sessions, offline packages.
 *
 * Every E1–E4 route authorizes through the canonical relationship
 * resolver (`resolveLearnerAccess`, ADR 0011 §3) on EVERY request — reads,
 * joins, shares, classroom commands, exports and queued replays alike — so a
 * supplied parentId / teacherId / classId is never authority, and a revoked
 * relationship stops working on the next call.
 *
 * Errors use the feature-contracts envelope (`LearningExperienceError`).
 * Cross-tenant and unknown learners answer 404 so a foreign record's
 * existence never leaks.
 */
import { createHash, randomInt } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { and, eq, or } from "drizzle-orm";
import { enqueueAdaptiveEvent, learners, resolveLearnerAccess, type LearnerRelationship } from "@aivo/db";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { createCounter, createHistogram } from "@aivo/observability";
import type { LearningExperienceError } from "@aivo/aivo-intelligence-contracts";
import { isTenantFlagEnabled } from "./tenant-flags.js";

export type ExperienceFlag =
  | "coLearningCoach"
  | "learnerProjectsPortfolio"
  | "classroomLiveSessions"
  | "offlineLearningPackages";

export type ExperienceFeature = "co_learning" | "projects" | "portfolio" | "classroom" | "offline";

/** Read at request time so a ConfigMap flip / kill switch applies without a restart. */
export function experienceEnabled(flag: ExperienceFlag): boolean {
  const flags = resolveEnterpriseFlags(process.env);
  switch (flag) {
    case "coLearningCoach":
      return flags.coLearningCoach === true;
    case "learnerProjectsPortfolio":
      return flags.learnerProjectsPortfolio === true;
    case "classroomLiveSessions":
      return flags.classroomLiveSessions === true;
    case "offlineLearningPackages":
      return flags.offlineLearningPackages === true;
  }
}

/**
 * Tenant-scoped E1–E4 gate backed by `district_settings.feature_overrides`
 * (honoring kill switches immediately). Resolves tenant from explicit option,
 * authenticated caller claims, or the target `learners` row when needed.
 */
export async function experienceEnabledForTenant(
  db: unknown,
  req: FastifyRequest | null | undefined,
  flag: ExperienceFlag,
  context?: string | null | { learnerId?: string | null; tenantId?: string | null },
): Promise<boolean> {
  const caller = req ? callerOf(req) : null;
  const opts = typeof context === "string" || context === null ? { learnerId: context } : (context ?? {});
  let tenantId = opts.tenantId ?? caller?.tenantId ?? null;
  const learnerId = typeof opts.learnerId === "string" && UUID_RE.test(opts.learnerId) ? opts.learnerId : null;
  if (learnerId && db && typeof (db as any).select === "function" && (!tenantId || caller?.role === "PLATFORM_ADMIN")) {
    try {
      const [row] = await (db as any)
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      if (row?.tenantId) tenantId = String(row.tenantId);
    } catch {
      /* degrade to caller/env tenant */
    }
  }
  return isTenantFlagEnabled(db, tenantId, flag);
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Client idempotency keys (requestId / clientEventId / opId …). */
export const CLIENT_KEY_RE = /^[A-Za-z0-9._:-]{1,128}$/;

export interface Caller {
  sub: string;
  /** Upper-case JWT role, or "service". */
  role: string;
  tenantId: string | null;
  isService: boolean;
  serviceName: string | null;
}

export function callerOf(req: FastifyRequest): Caller | null {
  const auth = (req as FastifyRequest & { auth?: { sub?: string; role?: string; tenantId?: string } }).auth;
  if (!auth?.sub) return null;
  const isService = auth.role === "service";
  const header = req.headers["x-internal-service"];
  return {
    sub: auth.sub,
    role: isService ? "service" : String(auth.role ?? "").toUpperCase(),
    tenantId: isService
      ? (typeof req.headers["x-tenant-id"] === "string" ? (req.headers["x-tenant-id"] as string) : null)
      : (auth.tenantId ?? null),
    isService,
    serviceName: isService && typeof header === "string" ? header : null,
  };
}

export const ADULT_ROLES = new Set(["PARENT", "CAREGIVER", "TEACHER", "THERAPIST", "SCHOOL_ADMIN", "SPED_LEAD", "DISTRICT_ADMIN", "PLATFORM_ADMIN"]);

export function isAdultCaller(caller: Caller): boolean {
  return !caller.isService && ADULT_ROLES.has(caller.role);
}

export function refuse(
  reply: FastifyReply,
  status: number,
  code: string,
  message: string,
  extra: { retryable?: boolean; currentVersion?: number; recovery?: { action: string; [k: string]: unknown }; [k: string]: unknown } = {},
): FastifyReply {
  const { retryable, currentVersion, recovery, ...rest } = extra;
  const body: LearningExperienceError & Record<string, unknown> = {
    error: {
      code,
      message,
      retryable: retryable ?? (status >= 500 || status === 429),
      ...(currentVersion !== undefined ? { currentVersion } : {}),
      ...(recovery ? { recovery } : {}),
    },
    ...rest,
  };
  return reply.code(status).send(body);
}

export function featureDisabled(reply: FastifyReply, feature: ExperienceFeature): FastifyReply {
  return refuse(reply, 503, "feature_disabled", `${feature} is not enabled for this deployment`, {
    retryable: false,
    recovery: { action: "continue_existing_learning" },
  });
}

export interface AuthorizedLearnerScope {
  learnerId: string;
  tenantId: string;
  relationship: LearnerRelationship;
  relationships: LearnerRelationship[];
  learner: { id: string; tenantId: string; schoolId: string | null; parentId: string; userId: string };
  caller: Caller;
}

/**
 * Relationship-checked learner authorization — the learner-scope gate for
 * every learning-experience route (named after the service's require*Access
 * gate convention, cf. lib/tenant.ts requireLearnerAccess). The caller must be
 * authenticated, in the learner's tenant (resolveLearnerAccess denies
 * cross-tenant before any relationship is considered) and hold one of the
 * `allowed` relationships; a service caller must be explicitly allowed and
 * present a matching x-tenant-id. Sends the refusal itself and returns null
 * when denied.
 */
export async function requireLearnerRelationshipAccess(
  db: unknown,
  req: FastifyRequest,
  reply: FastifyReply,
  learnerId: string,
  allowed: readonly LearnerRelationship[],
  opts: { allowService?: boolean } = {},
): Promise<AuthorizedLearnerScope | null> {
  const caller = callerOf(req);
  if (!caller) {
    refuse(reply, 401, "authentication_required", "sign in to continue");
    return null;
  }
  if (!UUID_RE.test(learnerId)) {
    refuse(reply, 400, "invalid_learner_id", "learnerId must be a uuid");
    return null;
  }
  if (caller.isService) {
    if (!opts.allowService || !caller.serviceName || !caller.tenantId) {
      refuse(reply, 403, "service_caller_not_allowed", "this route needs a user");
      return null;
    }
    const [row] = await (db as any)
      .select({ id: learners.id, tenantId: learners.tenantId, schoolId: learners.schoolId, parentId: learners.parentId, userId: learners.userId })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    if (!row || row.tenantId !== caller.tenantId) {
      refuse(reply, 404, "learner_not_found", "learner not found");
      return null;
    }
    return { learnerId, tenantId: row.tenantId, relationship: "service", relationships: ["service"], learner: row, caller };
  }
  // A learner PIN session identifies the learner by its `learnerId` claim
  // (identity-svc pin-login) or, for web-minted learner sessions, by `sub`;
  // neither equals `learners.userId`, so the shared resolver would not see
  // "self". Same tenant-bound rule as requireSignedInLearner.
  const claimLearnerId = (req as { auth?: { learnerId?: unknown } }).auth?.learnerId;
  if (caller.role === "LEARNER" && caller.tenantId && allowed.includes("self") && (claimLearnerId === learnerId || caller.sub === learnerId)) {
    const [row] = await (db as any)
      .select({ id: learners.id, tenantId: learners.tenantId, schoolId: learners.schoolId, parentId: learners.parentId, userId: learners.userId })
      .from(learners)
      .where(and(eq(learners.id, learnerId), eq(learners.tenantId, caller.tenantId)))
      .limit(1);
    if (!row) {
      refuse(reply, 404, "learner_not_found", "learner not found");
      return null;
    }
    return { learnerId, tenantId: row.tenantId, relationship: "self", relationships: ["self"], learner: row, caller };
  }
  const decision = await resolveLearnerAccess(db as never, {
    actorId: caller.sub,
    actorRole: caller.role.toLowerCase(),
    actorTenantId: caller.tenantId ?? undefined,
    learnerId,
  });
  if (!decision.allow || !decision.learner) {
    const hidden = decision.reason === "learner_not_found" || decision.reason === "cross_tenant_denied";
    refuse(reply, hidden ? 404 : 403, hidden ? "learner_not_found" : "relationship_required", hidden ? "learner not found" : "no active relationship with this learner");
    return null;
  }
  const permitted = decision.relationships.filter((r) => allowed.includes(r));
  if (!permitted.length) {
    refuse(reply, 403, "relationship_required", "this relationship cannot use this route");
    return null;
  }
  const precedence = allowed.find((r) => permitted.includes(r))!;
  return {
    learnerId,
    tenantId: decision.learner.tenantId,
    relationship: precedence,
    relationships: decision.relationships,
    learner: decision.learner,
    caller,
  };
}

/**
 * LEARNER-token self resolution for routes without a learnerId in the path
 * (the device's signed-in learner). Never trusts a body learnerId.
 */
export async function resolveSelfLearner(
  db: unknown,
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<AuthorizedLearnerScope | null> {
  const caller = callerOf(req);
  if (!caller) {
    refuse(reply, 401, "authentication_required", "sign in to continue");
    return null;
  }
  if (caller.role !== "LEARNER" || !caller.tenantId) {
    refuse(reply, 403, "learner_token_required", "this route is for the signed-in learner");
    return null;
  }
  // Two identities name the same learner: identity-svc's learner token
  // (sub = the learner's users.id, learnerId claim = learners.id) and the web
  // PIN session (apps/web signInLearner: sub = learners.id, no learnerId
  // claim). Matching only `learners.userId = sub` without a claim refused
  // every web learner (404 learner_not_found). Still LEARNER-only (above) and
  // bounded to the token's tenant; a token whose ids name two different
  // learner rows is refused rather than resolved to either.
  const claimLearnerId = (req as any).auth?.learnerId;
  const rowId =
    typeof claimLearnerId === "string" && UUID_RE.test(claimLearnerId)
      ? claimLearnerId
      : UUID_RE.test(caller.sub)
        ? caller.sub
        : null;
  const rows = await (db as any)
    .select({ id: learners.id, tenantId: learners.tenantId, schoolId: learners.schoolId, parentId: learners.parentId, userId: learners.userId })
    .from(learners)
    .where(
      and(
        eq(learners.tenantId, caller.tenantId),
        rowId ? or(eq(learners.userId, caller.sub), eq(learners.id, rowId)) : eq(learners.userId, caller.sub),
      ),
    )
    .limit(2);
  const row = rows.length === 1 ? rows[0] : undefined;
  if (!row) {
    refuse(reply, 404, "learner_not_found", "learner not found");
    return null;
  }
  return { learnerId: row.id, tenantId: row.tenantId, relationship: "self", relationships: ["self"], learner: row, caller };
}

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
        .map((k) => [k, stable((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
}

/** sha256 over canonical JSON — idempotency request digests, content digests. */
export function stableDigest(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(stable(value))).digest("hex");
}

export function sha256Hex(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Unambiguous code alphabet (no 0/O/1/I/L). */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export function newShortCode(length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) out += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return out;
}
export function normalizeShortCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const code = input.replace(/[\s-]/g, "").toUpperCase();
  return /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6,12}$/.test(code) ? code : null;
}

/** Postgres unique-violation (23505), however the driver wraps it. */
export function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

// ---------------------------------------------------------------------------
// Outcome measurement + observability
// ---------------------------------------------------------------------------

/** One product transition (counted once: the outbox insert is idempotent). */
export const learningExperienceEventsTotal = createCounter("learning_experience_events_total", ["feature", "event"]);
/** Route latency for the measured budgets (pairing, launch, save, command, reconcile). */
export const learningExperienceRouteSeconds = createHistogram(
  "learning_experience_route_seconds",
  [0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10],
  ["feature", "route"],
);

export function timeRoute(feature: ExperienceFeature, route: string): () => void {
  const start = process.hrtime.bigint();
  return () => {
    const seconds = Number(process.hrtime.bigint() - start) / 1e9;
    learningExperienceRouteSeconds.record(seconds, { feature, route });
  };
}

/**
 * Product outcome event (co-learning joined/handed back, milestone/revision,
 * portfolio share, classroom transition, offline readiness/reconciliation,
 * support acknowledgement). Written on the SAME transaction as the state
 * change; idempotent on (event, aggregate, transition) so retries never count
 * twice. PII-free: no learner id on the outbox row (adaptive_event_outbox is
 * a review_required lifecycle class), no child content in the payload —
 * identifiers and outcome categories only.
 */
export async function emitExperienceEvent(
  tx: unknown,
  input: {
    feature: ExperienceFeature;
    event: string;
    /** null for platform-catalog aggregates (e.g. an offline package with no tenant). */
    tenantId: string | null;
    aggregateType: string;
    aggregateId: string;
    transitionKey: string;
    contract: string;
    categories?: Record<string, string | number | boolean | null>;
  },
): Promise<boolean> {
  const { enqueued } = await enqueueAdaptiveEvent(tx as never, {
    tenantId: input.tenantId,
    learnerId: null,
    eventType: `learning_experience.${input.feature}.${input.event}`,
    aggregateType: input.aggregateType,
    aggregateId: input.aggregateId,
    payload: { contract: input.contract, feature: input.feature, event: input.event, ...(input.categories ?? {}) },
    sourceService: "learning-svc",
    audience: `jetstream:learning_experience.${input.feature}`,
    idempotencyKey: `lx:${input.feature}:${input.event}:${input.aggregateId}:${input.transitionKey}`,
  });
  if (enqueued) learningExperienceEventsTotal.increment(1, { feature: input.feature, event: input.event });
  return enqueued;
}
