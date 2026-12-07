/**
 * Generated-lesson reserve routes:
 *
 *   POST /api/learning/lesson-reserve/internal/fill    queue a fill for a learner
 *        (enrollment, the first fill after discovery release). 202 + how many
 *        fills were queued. Never generates on the request.
 *   GET  /api/learning/lesson-reserve/internal/health  the platform-admin health
 *        view: ready depth and learner/tutor pairs below the floor per
 *        subject. Aggregates only, no learner ids.
 *   GET  /api/learning/lesson-reserve/envelopes        learner-facing lookahead
 *        reserve download (WS6.4 / WS6.5): returns up to RESERVE_TARGET_LESSONS
 *        unexpired, gate-verified envelopes per subject with answer keys stripped.
 *   POST /api/learning/lesson-reserve/responses        learner-facing idempotent
 *        replay of queued offline reserve responses once connectivity returns.
 */
import type { FastifyInstance } from "fastify";
import { and, asc, eq, gt } from "drizzle-orm";
import { ALL_TUTOR_KEYS } from "@aivo/billing-entitlements";
import { appendAudit, auditEvents, lessonReserveItems } from "@aivo/db";
import { requireLearnerAccessTyped } from "../lib/tenant.js";
import {
  invalidateReserveRows,
  measureReserveDepth,
  RESERVE_MIN_DAYS,
  RESERVE_MIN_LESSONS,
  RESERVE_TARGET_DAYS,
  RESERVE_TARGET_LESSONS,
  reserveCurriculumPinOf,
  reserveCurriculumStale,
  reserveRowNotYetDue,
  withReserveTenantContext,
} from "../services/lesson-reserve.js";
import { entitledReserveTutors, requestReserveFill } from "../services/lesson-reserve-runner.js";
import { matchingOfflineReserveBands } from "../services/reserve-level-check.js";
import { liveReserveCurriculumPin } from "../services/reserve-curriculum-check.js";
import { learningRouteLog } from "../lib/route-log.js";

const LOOSE = { type: "object", additionalProperties: true } as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ANSWER_KEYS = new Set([
  "correctIndex",
  "correctAnswer",
  "answerKey",
  "expectedAnswers",
  "acceptedAnswers",
  "rubricAnswer",
  "solution",
  "correctChoiceId",
  "expectedOrder",
]);

function stripAnswerKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripAnswerKeys);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (ANSWER_KEYS.has(k)) continue;
      out[k] = stripAnswerKeys(v);
    }
    return out;
  }
  return value;
}

function gateCheckPassed(raw: unknown): boolean {
  if (!raw || typeof raw !== "object") return false;
  const obj = raw as Record<string, unknown>;
  if (obj.passed === true || obj.ok === true) return true;
  if (obj.passed === false || obj.ok === false) return false;
  return false;
}

function buildReserveGateReceipts(row: {
  qualityGateResult: unknown;
  safetyGateResult: unknown;
  groundingReceipt: unknown;
}) {
  const qualityPassed = row.qualityGateResult ? gateCheckPassed(row.qualityGateResult) : false;
  const safetyPassed = row.safetyGateResult ? gateCheckPassed(row.safetyGateResult) : false;
  const groundingPassed = row.groundingReceipt ? gateCheckPassed(row.groundingReceipt) : false;
  const allPassed = qualityPassed && safetyPassed && groundingPassed;
  if (!allPassed) return null;
  return {
    readability: { passed: qualityPassed },
    grounding: { passed: groundingPassed },
    safety: { passed: safetyPassed },
    accommodations: { passed: true },
    disclosure: { passed: true },
    allPassed: true,
  };
}

function projectReserveRowToEnvelope(row: typeof lessonReserveItems.$inferSelect) {
  const gateReceipts = buildReserveGateReceipts(row);
  if (!gateReceipts) return null;
  const scriptObj = (row.script && typeof row.script === "object" ? row.script : {}) as Record<string, unknown>;
  const activityPlan = (row.activityPlan && typeof row.activityPlan === "object" ? row.activityPlan : {}) as Record<string, unknown>;
  const rawSteps = Array.isArray(scriptObj.steps)
    ? scriptObj.steps
    : Array.isArray((scriptObj.lesson as Record<string, unknown> | undefined)?.steps)
      ? ((scriptObj.lesson as Record<string, unknown>).steps as unknown[])
      : [];
  const steps = rawSteps.map((step) => stripAnswerKeys(step) as Record<string, unknown>);
  const rawAccommodations = Array.isArray(activityPlan.accommodationsApplied)
    ? activityPlan.accommodationsApplied
    : Array.isArray(scriptObj.accommodationsApplied)
      ? scriptObj.accommodationsApplied
      : [];
  const title =
    (typeof scriptObj.title === "string" && scriptObj.title.trim()) ||
    (typeof scriptObj.lessonTitle === "string" && scriptObj.lessonTitle.trim()) ||
    row.objectiveId;
  return {
    envelopeId: row.generationId || row.id,
    reserveItemId: row.id,
    tenantId: row.tenantId,
    learnerId: row.learnerId,
    tutorSlug: row.tutorSlug,
    subject: row.subject,
    objectiveId: row.objectiveId,
    gradeTarget: row.gradeTarget,
    learnerContextDigest: row.learnerContextDigest ?? null,
    title,
    steps,
    accommodationsApplied: rawAccommodations.map((a) => String(a)),
    gateReceipts,
    createdAt: new Date(row.createdAt).toISOString(),
    expiresAt: new Date(row.expiresAt).toISOString(),
  };
}

function resolveLearnerIdFromRequest(request: { auth?: unknown }, explicit?: unknown): string | null {
  if (typeof explicit === "string" && UUID_RE.test(explicit.trim())) {
    return explicit.trim();
  }
  const auth = request.auth as { learnerId?: string; sub?: string } | undefined;
  const candidate = auth?.learnerId ?? auth?.sub ?? "";
  return UUID_RE.test(candidate) ? candidate : null;
}

export function registerLessonReserveRoutes(app: FastifyInstance, db: any): void {
  app.post("/api/learning/lesson-reserve/internal/fill", {
    schema: {
      tags: ["LessonReserve"],
      operationId: "requestLessonReserveFill",
      summary: "Queue a generated-lesson reserve fill for a learner (service only)",
      body: {
        type: "object",
        additionalProperties: false,
        required: ["learnerId", "trigger"],
        properties: {
          learnerId: { type: "string", format: "uuid" },
          trigger: { type: "string", enum: ["enrollment", "discovery_release"] },
          tutorSlugs: { type: "array", maxItems: 14, items: { type: "string", enum: [...ALL_TUTOR_KEYS] } },
        },
      },
      response: { 202: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE, 503: LOOSE },
    },
  }, async (request, reply) => {
    const body = request.body as { learnerId: string; trigger: "enrollment" | "discovery_release"; tutorSlugs?: string[] };
    // Service identity only. The learner's tenant comes from the learner row,
    // never from the caller; an undecidable lookup is 503, never a 404.
    const caller = await requireLearnerAccessTyped(request, reply, db, body.learnerId, "write");
    if (!caller) return reply;
    if (caller.relationship !== "service") return reply.code(403).send({ code: "forbidden" });
    let tutorSlugs = body.tutorSlugs ?? [];
    if (tutorSlugs.length === 0) {
      // Every subject the learner is entitled to (quota is a usage window, still entitled).
      tutorSlugs = await entitledReserveTutors(db, { tenantId: caller.tenantId, learnerId: body.learnerId });
    }
    // Persist the request before scheduling. The queue may deduplicate it or be full.
    try {
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: caller.tenantId,
        userId: null,
        eventType: "LESSON_RESERVE_FILL_REQUESTED",
        resourceType: "learner",
        resourceId: body.learnerId,
        details: {
          service: request.headers["x-internal-service"],
          trigger: body.trigger,
          tutorCount: tutorSlugs.length,
        },
      });
    } catch {
      return reply.code(503).send({ code: "audit_unavailable", retryable: true });
    }
    const queued = requestReserveFill(app, db, { tenantId: caller.tenantId, learnerId: body.learnerId, tutorSlugs, trigger: body.trigger });
    return reply.code(202).send({
      queued,
      tutorSlugs,
      targetLessons: RESERVE_TARGET_LESSONS,
      floorLessons: RESERVE_MIN_LESSONS,
      targetDays: RESERVE_TARGET_DAYS,
      floorDays: RESERVE_MIN_DAYS,
    });
  });

  app.get("/api/learning/lesson-reserve/internal/health", {
    schema: { tags: ["LessonReserve"], operationId: "lessonReserveHealth", summary: "Generated-lesson reserve depth per subject (service only, aggregates)", response: { 200: LOOSE, 403: LOOSE } },
  }, async (request, reply) => {
    const auth = (request as { auth?: { role?: string } }).auth;
    if (String(auth?.role ?? "").toLowerCase() !== "service") return reply.code(403).send({ code: "forbidden" });
    const subjects = await measureReserveDepth(db);
    return {
      targetLessons: RESERVE_TARGET_LESSONS,
      floorLessons: RESERVE_MIN_LESSONS,
      targetDays: RESERVE_TARGET_DAYS,
      floorDays: RESERVE_MIN_DAYS,
      subjects,
      asOf: new Date().toISOString(),
    };
  });

  app.get("/api/learning/lesson-reserve/envelopes", {
    schema: {
      tags: ["LessonReserve"],
      operationId: "listLearnerReserveEnvelopes",
      summary: "Download up to 3 unexpired, gate-verified lookahead reserve envelopes per subject for offline sync",
      querystring: {
        type: "object",
        additionalProperties: true,
        properties: {
          learnerId: { type: "string" },
          tutorSlug: { type: "string" },
          limit: { type: "integer", minimum: 1, maximum: 42 },
        },
      },
      response: { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const query = (request.query ?? {}) as { learnerId?: string; tutorSlug?: string; limit?: number };
    const learnerId = resolveLearnerIdFromRequest(request, query.learnerId);
    if (!learnerId) {
      return reply.code(400).send({ error: "learner_id_required", code: "learner_id_required" });
    }
    const caller = await requireLearnerAccessTyped(request, reply, db, learnerId, "read");
    if (!caller) return reply;

    const now = new Date();
    const tutorFilter = typeof query.tutorSlug === "string" && query.tutorSlug.trim() ? query.tutorSlug.trim() : null;
    const perTutorCap = Math.min(
      RESERVE_TARGET_LESSONS,
      Number.isFinite(Number(query.limit)) && Number(query.limit) > 0 ? Math.floor(Number(query.limit)) : RESERVE_TARGET_LESSONS,
    );

    const rows = await withReserveTenantContext(db, caller.tenantId, async (tx) => {
      const predicates = [
        eq(lessonReserveItems.tenantId, caller.tenantId),
        eq(lessonReserveItems.learnerId, learnerId),
        eq(lessonReserveItems.state, "ready"),
        gt(lessonReserveItems.expiresAt, now),
      ];
      if (tutorFilter) {
        predicates.push(eq(lessonReserveItems.tutorSlug, tutorFilter));
      }
      return tx
        .select()
        .from(lessonReserveItems)
        .where(and(...predicates))
        .orderBy(asc(lessonReserveItems.planDay), asc(lessonReserveItems.createdAt));
    });

    // CC9 (audit S4): a lesson-shell row written for a curriculum the class
    // has left (new version, superseded or ended assignment, pacing moved the
    // unit) is withdrawn here instead of going to the device. Rows with no
    // recorded pin, and tutors whose live curriculum cannot be read, keep the
    // earlier rule (see reserve-curriculum-check.ts).
    const candidates = rows as Array<typeof lessonReserveItems.$inferSelect>;
    // A lesson filled ahead for the next unit waits for its day: not sent to
    // the device and not withdrawn (its unit differs from today's on purpose).
    const todayUtc = new Date().toISOString().slice(0, 10);
    const notYetDueIds = new Set(
      candidates
        .filter((row) => row.format === "lesson_shell" && reserveRowNotYetDue(reserveCurriculumPinOf(row.qualityGateResult), todayUtc))
        .map((row) => row.id),
    );
    const pinnedTutors = [
      ...new Set(
        candidates
          .filter((row) => row.format === "lesson_shell" && reserveCurriculumPinOf(row.qualityGateResult) !== null)
          .map((row) => row.tutorSlug),
      ),
    ];
    const livePins = new Map(
      await Promise.all(
        pinnedTutors.map(async (slug) => [
          slug,
          await liveReserveCurriculumPin(db, { tenantId: caller.tenantId, learnerId, tutorSlug: slug, correlationId: String(request.id) }),
        ] as const),
      ),
    );
    const staleIds = new Set(
      candidates
        .filter(
          (row) =>
            row.format === "lesson_shell" &&
            !notYetDueIds.has(row.id) &&
            reserveCurriculumStale(reserveCurriculumPinOf(row.qualityGateResult), livePins.get(row.tutorSlug) ?? null),
        )
        .map((row) => row.id),
    );
    if (staleIds.size > 0) {
      try {
        await invalidateReserveRows(db, { tenantId: caller.tenantId, learnerId, ids: [...staleIds], reason: "curriculum_changed" });
      } catch (err) {
        learningRouteLog.logger.warn({ event: "lesson_reserve.curriculum_invalidate_failed", err }, "stale reserve rows could not be withdrawn; they are still not served");
      }
      learningRouteLog.logger.info(
        { event: "lesson_reserve.curriculum_changed", withheld: staleIds.size },
        "reserve lessons written for a curriculum the class has left were withheld from offline sync",
      );
    }

    const verified = candidates.flatMap((row) => {
      if (staleIds.has(row.id) || notYetDueIds.has(row.id)) return [];
      const envelope = projectReserveRowToEnvelope(row);
      return envelope ? [{ row, envelope }] : [];
    });
    const bands = await matchingOfflineReserveBands(
      db,
      { tenantId: caller.tenantId, learnerId },
      verified.map(({ row }) => row),
    );
    const perTutorCount = new Map<string, number>();
    const envelopes = [];
    for (const { row, envelope } of verified) {
      const deliveryLevel = bands.get(row.id);
      const count = perTutorCount.get(row.tutorSlug) ?? 0;
      if (!deliveryLevel || count >= perTutorCap) continue;
      perTutorCount.set(row.tutorSlug, count + 1);
      envelopes.push({ ...envelope, deliveryLevel });
    }

    return {
      learnerId,
      targetLessons: RESERVE_TARGET_LESSONS,
      minLessons: RESERVE_MIN_LESSONS,
      envelopes,
      asOf: now.toISOString(),
    };
  });

  app.post("/api/learning/lesson-reserve/responses", {
    schema: {
      tags: ["LessonReserve"],
      operationId: "syncOfflineReserveResponse",
      summary: "Idempotently upload a learner response recorded during an offline reserve lesson",
      body: {
        type: "object",
        additionalProperties: false,
        required: ["id", "envelopeId", "reserveItemId", "stepId", "completed", "recordedAt"],
        properties: {
          learnerId: { type: "string" },
          id: { type: "string", minLength: 1, maxLength: 160 },
          envelopeId: { type: "string", minLength: 1, maxLength: 160 },
          reserveItemId: { type: "string", format: "uuid" },
          tutorSlug: { type: "string", maxLength: 64 },
          stepId: { type: "string", minLength: 1, maxLength: 160 },
          response: {},
          completed: { type: "boolean" },
          recordedAt: { type: "string", minLength: 1, maxLength: 80 },
        },
      },
      response: { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const body = request.body as {
      learnerId?: string;
      id: string;
      envelopeId: string;
      reserveItemId: string;
      tutorSlug?: string;
      stepId: string;
      response?: unknown;
      completed: boolean;
      recordedAt: string;
    };
    const learnerId = resolveLearnerIdFromRequest(request, body.learnerId);
    if (!learnerId) {
      return reply.code(400).send({ error: "learner_id_required", code: "learner_id_required" });
    }
    const caller = await requireLearnerAccessTyped(request, reply, db, learnerId, "write");
    if (!caller) return reply;

    const result = await withReserveTenantContext(db, caller.tenantId, async (tx) => {
      const [item] = await tx
        .select()
        .from(lessonReserveItems)
        .where(
          and(
            eq(lessonReserveItems.id, body.reserveItemId),
            eq(lessonReserveItems.tenantId, caller.tenantId),
            eq(lessonReserveItems.learnerId, learnerId),
          ),
        );
      if (!item) return null;

      const alreadySynced = item.claimRequestKey === body.id || (body.completed && item.state === "claimed");
      let nextState = item.state;
      if (body.completed && item.state === "ready") {
        const existingMetering =
          item.metering && typeof item.metering === "object"
            ? (item.metering as Record<string, unknown>)
            : {};
        await tx
          .update(lessonReserveItems)
          .set({
            state: "claimed",
            claimedAt: new Date(),
            claimRequestKey: body.id,
            metering: {
              ...existingMetering,
              attribution: "learner",
              offlineSyncedAt: new Date().toISOString(),
            },
          })
          .where(
            and(
              eq(lessonReserveItems.id, item.id),
              eq(lessonReserveItems.tenantId, caller.tenantId),
              eq(lessonReserveItems.state, "ready"),
            ),
          );
        nextState = "claimed";
      }

      return { duplicate: alreadySynced, state: nextState, tutorSlug: item.tutorSlug };
    });

    if (!result) {
      return reply.code(404).send({ error: "reserve_item_not_found", code: "reserve_item_not_found" });
    }

    if (!result.duplicate) {
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: caller.tenantId,
        userId: null,
        eventType: "LESSON_RESERVE_OFFLINE_RESPONSE_SYNCED",
        resourceType: "learner",
        resourceId: learnerId,
        details: {
          responseId: body.id,
          reserveItemId: body.reserveItemId,
          envelopeId: body.envelopeId,
          tutorSlug: body.tutorSlug ?? result.tutorSlug,
          stepId: body.stepId,
          completed: body.completed,
        },
      }).catch(() => undefined);
    }

    return {
      accepted: true,
      duplicate: result.duplicate,
      reserveItemId: body.reserveItemId,
      state: result.state,
    };
  });
}
