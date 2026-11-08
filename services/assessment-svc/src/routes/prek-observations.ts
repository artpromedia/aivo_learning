/**
 * PreK observation evidence routes (audit item B07).
 *
 *   POST /api/assessment/prek/observations            adult-assisted recording
 *   GET  /api/assessment/prek/observations?learnerId  per-subject / per-skill summary
 *   POST /api/assessment/internal/prek-observations   learning-svc first-lesson probe intake
 *
 * Authorization (recording and reading):
 *   - PARENT: the learner's owner or a guardian seat (`canAccessLearner`);
 *   - TEACHER / THERAPIST: same tenant AND a live relationship
 *     (`canAccessLearner` → teacher link / progress-read grant or caseload);
 *   - PLATFORM_ADMIN: allowed (platform support surface);
 *   - the SERVICE principal (x-service-token) on the public route: a trusted
 *     relay (the web BFF) that enforced the adult's relationship on its side;
 *     recorded as observer role PLATFORM_ADMIN with no user id;
 *   - LEARNER: refused (403 adult_observer_required) — a child never reports
 *     their own ladder level;
 *   - every other role: 403 observer_role_not_allowed.
 *   An adult whose relationship the policy engine cannot DECIDE gets the
 *   service's 503 authorization_unavailable (never an allow, never a 403).
 *
 * Idempotency: `Idempotency-Key` (`^[A-Za-z0-9._:-]{1,200}$`) scopes the
 * batch; each observation's row key is `<key>:<index>`. A replay returns
 * `deduped: true` with nothing inserted; the same key with a different
 * learner / skill / level is 409 idempotency_key_conflict. Without the
 * header each call records new rows (key = fresh uuid).
 *
 * The internal intake is x-service-token ONLY (no JWT path): learning-svc's
 * outbox drain posts one batch per (session, skill) with per-step
 * idempotency keys `<sessionId>:step:<stepId>:<skillId>`.
 */
import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import { learners, PREK_OBSERVATION_SOURCES, type PrekObservationSource } from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { canAccessLearner } from "../lib/learner-access.js";
import { emitAssessmentAudit } from "../lib/audit.js";
import {
  IDEMPOTENCY_KEY_RE,
  PREK_OBSERVATION_LEVELS,
  PREK_SUBJECT_STATUSES,
  PrekIdempotencyConflictError,
  derivePrekStatuses,
  loadPrekObservations,
  prekNextSteps,
  recordPrekObservations,
  summarizePrekObservations,
  validatePrekObservations,
  type PrekObservationInput,
  type PrekObserver,
} from "../services/prek-observation-evidence.js";

export const PREK_OBSERVATIONS_PATH = "/api/assessment/prek/observations";
export const PREK_OBSERVATIONS_INTERNAL_PATH = "/api/assessment/internal/prek-observations";

/** Batch bound: one recording session's worth of observations. */
export const PREK_OBSERVATIONS_BATCH_MAX = 50;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

interface AuthClaims {
  sub: string;
  tenantId?: string;
  role: string;
}

/** The adult-facing sources; `first_lesson_probe` is reserved for the internal intake. */
const ADULT_SOURCES: readonly PrekObservationSource[] = ["adult_observation", "play_discovery"];

function serviceTokenPresented(req: FastifyRequest): boolean {
  const internalToken = process.env.INTERNAL_SERVICE_TOKEN;
  const presented = (req.headers as Record<string, unknown>)["x-service-token"];
  return Boolean(internalToken && typeof presented === "string" && presented === internalToken);
}

async function authenticate(req: FastifyRequest, reply: FastifyReply): Promise<AuthClaims | null> {
  if (serviceTokenPresented(req)) {
    return {
      sub: `service:${String((req.headers as Record<string, unknown>)["x-internal-service"] ?? "unknown")}`,
      role: "SERVICE",
      tenantId: "*",
    };
  }
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "Authentication required" });
    return null;
  }
  try {
    return (await verifyJWT(auth.slice(7))) as AuthClaims;
  } catch {
    reply.code(401).send({ error: "Invalid token" });
    return null;
  }
}

type ObserverDecision =
  | { ok: true; observer: PrekObserver }
  | { ok: false; status: 403; error: "adult_observer_required" | "observer_role_not_allowed" | "observer_relationship_required" };

/** Who may record / read observations for this learner, and how the observer is recorded. */
async function resolveObserver(db: any, claims: AuthClaims, learner: any): Promise<ObserverDecision> {
  const role = String(claims.role ?? "").toUpperCase();
  if (role === "LEARNER") return { ok: false, status: 403, error: "adult_observer_required" };
  if (role === "SERVICE") return { ok: true, observer: { role: "PLATFORM_ADMIN", userId: null } };
  if (role === "PLATFORM_ADMIN") {
    return { ok: true, observer: { role: "PLATFORM_ADMIN", userId: isUuid(claims.sub) ? claims.sub : null } };
  }
  if (role !== "PARENT" && role !== "TEACHER" && role !== "THERAPIST") {
    return { ok: false, status: 403, error: "observer_role_not_allowed" };
  }
  // Owner / guardian seat for a parent; tenant + live relationship for staff.
  // A lookup that cannot decide throws AuthorizationUnavailableError → 503.
  const allowed = await canAccessLearner(db, claims, learner);
  if (!allowed) return { ok: false, status: 403, error: "observer_relationship_required" };
  return { ok: true, observer: { role, userId: isUuid(claims.sub) ? claims.sub : null } };
}

async function loadLearner(db: any, learnerId: string) {
  const [learner] = await db
    .select({
      id: learners.id,
      tenantId: learners.tenantId,
      parentId: learners.parentId,
      userId: learners.userId,
      schoolId: learners.schoolId,
      gradeLevel: learners.gradeLevel,
      curriculumAlignment: learners.curriculumAlignment,
    })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  return learner ?? null;
}

const observationItemSchema = {
  type: "object",
  required: ["skillId", "level"],
  properties: {
    skillId: { type: "string", minLength: 1, maxLength: 160 },
    level: { type: "string", enum: [...PREK_OBSERVATION_LEVELS] },
    cue: { type: "string", maxLength: 200 },
    note: { type: "string", maxLength: 280 },
    activityRef: { type: "string", maxLength: 128 },
    sessionRef: { type: "string", maxLength: 128 },
    observedAt: { type: "string", maxLength: 40 },
    idempotencyKey: { type: "string", maxLength: 200 },
  },
  additionalProperties: false,
} as const;

const errorBodySchema = {
  type: "object",
  properties: { error: { type: "string" } },
  additionalProperties: true,
} as const;

const statusMapSchema = {
  type: "object",
  additionalProperties: { type: "string", enum: [...PREK_SUBJECT_STATUSES] },
} as const;

export async function registerPrekObservationRoutes(app: FastifyInstance): Promise<void> {
  const db = (app as any).db;

  // ── POST /api/assessment/prek/observations ─────────────────────────────
  app.post(
    PREK_OBSERVATIONS_PATH,
    {
      schema: {
        tags: ["PreK Observation"],
        summary: "Record adult-assisted PreK observation evidence on the four-state ladder",
        security: [{ bearerAuth: [] }],
        headers: {
          type: "object",
          properties: { "idempotency-key": { type: "string", maxLength: 200 } },
        },
        body: {
          type: "object",
          required: ["learnerId", "observations"],
          properties: {
            learnerId: { type: "string", format: "uuid" },
            source: { type: "string", enum: [...ADULT_SOURCES] },
            sessionRef: { type: "string", maxLength: 128 },
            observations: {
              type: "array",
              minItems: 1,
              maxItems: PREK_OBSERVATIONS_BATCH_MAX,
              items: observationItemSchema,
            },
          },
          additionalProperties: false,
        },
        response: {
          201: {
            type: "object",
            properties: {
              learnerId: { type: "string" },
              source: { type: "string" },
              recorded: { type: "integer" },
              deduped: { type: "boolean" },
              dedupedCount: { type: "integer" },
              statuses: statusMapSchema,
              alignmentUpdated: { type: "boolean" },
            },
          },
          200: {
            type: "object",
            properties: {
              learnerId: { type: "string" },
              source: { type: "string" },
              recorded: { type: "integer" },
              deduped: { type: "boolean" },
              dedupedCount: { type: "integer" },
              statuses: statusMapSchema,
              alignmentUpdated: { type: "boolean" },
            },
          },
          400: errorBodySchema,
          401: errorBodySchema,
          403: errorBodySchema,
          404: errorBodySchema,
          409: errorBodySchema,
          503: errorBodySchema,
        },
      },
    },
    async (req, reply) => {
      const claims = await authenticate(req, reply);
      if (!claims) return;
      const body = req.body as {
        learnerId: string;
        source?: PrekObservationSource;
        sessionRef?: string;
        observations: PrekObservationInput[];
      };
      const rawKey = (req.headers as Record<string, unknown>)["idempotency-key"];
      let batchKey: string;
      if (rawKey === undefined) batchKey = `prek-obs:${randomUUID()}`;
      else if (typeof rawKey === "string" && IDEMPOTENCY_KEY_RE.test(rawKey)) batchKey = rawKey;
      else return reply.code(400).send({ error: "idempotency_key_invalid" });

      const learner = await loadLearner(db, body.learnerId);
      if (!learner) return reply.code(404).send({ error: "learner_not_found" });
      const decision = await resolveObserver(db, claims, learner);
      if (!decision.ok) return reply.code(decision.status).send({ error: decision.error });

      const source: PrekObservationSource = body.source ?? "adult_observation";
      const now = new Date();
      const validated = validatePrekObservations(body.observations, {
        batchKey,
        now,
        defaultSessionRef: body.sessionRef ?? null,
      });
      if (!validated.ok) return reply.code(400).send({ error: "observations_invalid", details: validated.errors });

      let result;
      try {
        result = await recordPrekObservations(db, {
          tenantId: learner.tenantId,
          learnerId: learner.id,
          observer: decision.observer,
          source,
          observations: validated.resolved,
          now,
        });
      } catch (err) {
        if (err instanceof PrekIdempotencyConflictError) {
          return reply.code(409).send({ error: "idempotency_key_conflict", idempotencyKey: err.idempotencyKey });
        }
        throw err;
      }

      if (result.recorded > 0) {
        await emitAssessmentAudit({
          db,
          request: req as any,
          eventType: "PREK_OBSERVATIONS_RECORDED",
          tenantId: learner.tenantId,
          learnerId: learner.id,
          resourceType: "prek_observation_evidence",
          details: {
            source,
            observerRole: decision.observer.role,
            recorded: result.recorded,
            deduped: result.deduped,
            subjects: Object.keys(result.statuses),
          },
        });
      }

      const replay = result.recorded === 0;
      return reply.code(replay ? 200 : 201).send({
        learnerId: learner.id,
        source,
        recorded: result.recorded,
        deduped: replay,
        dedupedCount: result.deduped,
        statuses: result.statuses,
        alignmentUpdated: result.alignmentUpdated,
      });
    },
  );

  // ── GET /api/assessment/prek/observations?learnerId= ───────────────────
  app.get(
    PREK_OBSERVATIONS_PATH,
    {
      schema: {
        tags: ["PreK Observation"],
        summary: "Per-subject and per-skill PreK observation summary with the derived status and next protocols",
        security: [{ bearerAuth: [] }],
        querystring: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string", format: "uuid" } },
          additionalProperties: false,
        },
        response: {
          200: {
            type: "object",
            properties: {
              learnerId: { type: "string" },
              evidenceCount: { type: "integer" },
              statuses: statusMapSchema,
              subjects: { type: "array", items: { type: "object", additionalProperties: true } },
              nextSteps: { type: "array", items: { type: "object", additionalProperties: true } },
              unobservedCount: { type: "object", additionalProperties: { type: "integer" } },
              ladder: { type: "array", items: { type: "string" } },
              thresholds: { type: "object", additionalProperties: true },
            },
          },
          401: errorBodySchema,
          403: errorBodySchema,
          404: errorBodySchema,
          503: errorBodySchema,
        },
      },
    },
    async (req, reply) => {
      const claims = await authenticate(req, reply);
      if (!claims) return;
      const { learnerId } = req.query as { learnerId: string };
      const learner = await loadLearner(db, learnerId);
      if (!learner) return reply.code(404).send({ error: "learner_not_found" });
      const decision = await resolveObserver(db, claims, learner);
      if (!decision.ok) return reply.code(decision.status).send({ error: decision.error });

      const rows = await loadPrekObservations(db, learner.id);
      const summary = summarizePrekObservations(rows);
      const derivations = derivePrekStatuses(
        rows.map((r) => ({
          skillId: r.skillId,
          subject: r.subject,
          level: r.level as any,
          observedAt: r.observedAt,
          sessionRef: r.sessionRef,
          source: r.source,
        })),
      );
      const next = prekNextSteps(derivations);
      const anyDerivation = Object.values(derivations)[0];
      return reply.code(200).send({
        learnerId: learner.id,
        evidenceCount: summary.evidenceCount,
        statuses: summary.statuses,
        subjects: summary.subjects,
        nextSteps: next.steps,
        unobservedCount: next.unobservedCount,
        ladder: [...PREK_OBSERVATION_LEVELS],
        thresholds: anyDerivation?.thresholds ?? null,
      });
    },
  );

  // ── POST /api/assessment/internal/prek-observations (service token only) ─
  app.post(
    PREK_OBSERVATIONS_INTERNAL_PATH,
    {
      schema: {
        tags: ["PreK Observation"],
        summary: "Internal intake for learning-svc first-lesson probe observations (x-service-token only)",
        body: {
          type: "object",
          required: ["tenantId", "learnerId", "source", "sessionRef", "observations"],
          properties: {
            tenantId: { type: "string", format: "uuid" },
            learnerId: { type: "string", format: "uuid" },
            source: { type: "string", enum: [...PREK_OBSERVATION_SOURCES] },
            sessionRef: { type: "string", minLength: 1, maxLength: 128 },
            observations: {
              type: "array",
              minItems: 1,
              maxItems: PREK_OBSERVATIONS_BATCH_MAX,
              items: observationItemSchema,
            },
          },
          additionalProperties: true,
        },
        response: {
          200: {
            type: "object",
            properties: {
              learnerId: { type: "string" },
              recorded: { type: "integer" },
              deduped: { type: "boolean" },
              dedupedCount: { type: "integer" },
              statuses: statusMapSchema,
            },
          },
          400: errorBodySchema,
          401: errorBodySchema,
          404: errorBodySchema,
          409: errorBodySchema,
        },
      },
    },
    async (req, reply) => {
      // x-service-token ONLY — no JWT path for this internal surface.
      if (!serviceTokenPresented(req)) return reply.code(401).send({ error: "service token required" });
      const body = req.body as {
        tenantId: string;
        learnerId: string;
        source: PrekObservationSource;
        sessionRef: string;
        observations: PrekObservationInput[];
      };
      const learner = await loadLearner(db, body.learnerId);
      if (!learner || learner.tenantId !== body.tenantId) return reply.code(404).send({ error: "learner_not_found" });

      const now = new Date();
      const validated = validatePrekObservations(body.observations, {
        batchKey: `prek-probe:${body.sessionRef}`,
        now,
        defaultSessionRef: body.sessionRef,
      });
      if (!validated.ok) return reply.code(400).send({ error: "observations_invalid", details: validated.errors });

      let result;
      try {
        result = await recordPrekObservations(db, {
          tenantId: learner.tenantId,
          learnerId: learner.id,
          observer: { role: "system_probe", userId: null },
          source: body.source,
          observations: validated.resolved,
          now,
        });
      } catch (err) {
        if (err instanceof PrekIdempotencyConflictError) {
          return reply.code(409).send({ error: "idempotency_key_conflict", idempotencyKey: err.idempotencyKey });
        }
        throw err;
      }
      return reply.code(200).send({
        learnerId: learner.id,
        recorded: result.recorded,
        deduped: result.recorded === 0,
        dedupedCount: result.deduped,
        statuses: result.statuses,
      });
    },
  );
}
