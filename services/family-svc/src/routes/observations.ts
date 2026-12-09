import { FastifyInstance } from "fastify";
import { and, eq, desc } from "drizzle-orm";
import { caregiverObservations, roleTaskRequests, recordSubmissionInsertVersion, nextSubmissionVersion, recordSubmissionVersion } from "@aivo/db";
import type { CaregiverObservationCreatedPayload, ContributorRole } from "@aivo/events";
import { EVENTS } from "@aivo/events";
import { authenticateRequest, verifyLearnerAccess, isUuid } from "../auth.js";
import { OBSERVATIONS_READ, OBSERVATION_REQUEST_RECEIVE, OBSERVATION_CONTRIBUTE, sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { getObservationsSchema, observationsSchema, updateObservationSchema } from "./schemas.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { getRealtimeBus } from "../realtime/bus.js";
import { familyRouteLog } from "../lib/route-log.js";

/** Author-only edit window for caregiver observations (Sprint C-10). */
const EDIT_WINDOW_MS = 15 * 60 * 1000;

function contributorRoleFromClaims(role: string | undefined): ContributorRole {
  switch ((role ?? "").toUpperCase()) {
    case "TEACHER":
      return "teacher";
    case "THERAPIST":
      return "therapist";
    case "PARENT":
    case "GUARDIAN":
      return "parent";
    default:
      return "caregiver";
  }
}

/*
 * RBAC (therapist/teacher observation access): authorization for these routes
 * is the CANONICAL `verifyLearnerAccess` in ../auth.js — the union of parent
 * ownership, PLATFORM_ADMIN, the learner themself, ACCEPTED
 * teacher/caregiver/therapist care-team links, ACCEPTED access grants, and
 * active district caseload assignments.
 *
 * A route-local copy of that helper used to live here and only knew about
 * parents + ACCEPTED caregivers — a shadow of the real resolver. The result:
 * therapists (and teachers) with a perfectly valid ACCEPTED relationship were
 * 403'd out of the notes surface their apps are built on (mobile
 * TherapistNotes → api.listObservations/createObservation → these routes),
 * while the role even ships a `contributorRole` tag of "therapist"/"teacher"
 * on the very rows they could never write. Never re-introduce a route-local
 * authorization helper here — narrower-than-canonical shadows drift silently.
 */

export async function registerObservationRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  app.get("/api/family/observations", { schema: getObservationsSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const { learnerId } = request.query as { learnerId?: string };
    if (!learnerId) {
      return reply.status(400).send({ error: "learnerId required" });
    }

    // C01: per-action read — a grant must carry a progress/dashboard action
    // (a zero-permission, expired or revoked link reads nothing). The denial
    // carries the policy reason (uniform body, no learner field).
    const readDecision = await verifyLearnerAccess(db, claims, learnerId, OBSERVATIONS_READ);
    if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);

    const obs = await db
      .select()
      .from(caregiverObservations)
      .where(eq(caregiverObservations.learnerId, learnerId))
      .orderBy(desc(caregiverObservations.date))
      .limit(50);

    return { observations: obs };
  });

  app.post("/api/family/observations", { schema: observationsSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const body = request.body as {
      learnerId: string;
      category?: string;
      notes: string;
      mood?: string;
      date?: string;
      taskRequestId?: string;
    };

    if (body.taskRequestId !== undefined && !isUuid(body.taskRequestId)) {
      return reply.status(400).send({ error: "Invalid task request" });
    }
    if (!body.learnerId || typeof body.notes !== "string" || !body.notes.trim()) {
      return reply.status(400).send({ error: "learnerId and notes required" });
    }

    // Observations are the one write surface whose contributor set IS the
    // canonical read union — any accepted care-team member (parent, teacher,
    // caregiver, therapist, granted user, district caseload) may submit an
    // observation, and the row is tagged with their contributorRole below.
    // Stricter role-specific writes (goals, IEP contributions) keep their own
    // checks in their own route files.
    // C01: the contributor set is declared EXPLICITLY (OBSERVATION_CONTRIBUTE),
    // never inherited from a read policy.
    const writeDecision = await verifyLearnerAccess(db, claims, body.learnerId, OBSERVATION_CONTRIBUTE);
    if (!writeDecision.allow) return sendLearnerReadDenied(reply, writeDecision);

    const tenantId = claims.tenantId || claims.sub;

    // A requested observation is a single contribution. Reserve its evidence
    // in the same transaction as version one, without completing the task.
    // Independent requests for identical notes remain independent.
    const result = await db.transaction(async (tx) => {
      if (body.taskRequestId) {
        const [task] = await tx.select().from(roleTaskRequests).where(and(
          eq(roleTaskRequests.id, body.taskRequestId),
          eq(roleTaskRequests.tenantId, tenantId),
          eq(roleTaskRequests.recipientUserId, claims.sub),
          eq(roleTaskRequests.learnerId, body.learnerId),
          eq(roleTaskRequests.kind, "observation_requested"),
        )).for("update");
        if (!task) return { type: "missing" } as const;
        // Recheck after acquiring the lock, including on an idempotent retry.
        // Use this transaction's connection: concurrent retries may occupy
        // every other pool slot while waiting for this row lock.
        const access = await verifyLearnerAccess(tx as unknown as typeof db, claims, body.learnerId, OBSERVATION_REQUEST_RECEIVE);
        if (!access.allow) return { type: "denied", access } as const;
        if (task.status === "WITHDRAWN") return { type: "conflict" } as const;
        if (task.completionEvidenceId && task.completionEvidenceKind === "observation") {
          const [saved] = await tx.select().from(caregiverObservations).where(and(
            eq(caregiverObservations.id, task.completionEvidenceId),
            eq(caregiverObservations.submittedBy, claims.sub),
            eq(caregiverObservations.tenantId, tenantId),
            eq(caregiverObservations.learnerId, body.learnerId),
          ));
          if (!saved || saved.notes !== body.notes || saved.category !== (body.category || "General") ||
              saved.mood !== (body.mood || null) || (body.date && saved.date.getTime() !== Date.parse(body.date))) {
            return { type: "conflict" } as const;
          }
          return { type: "replay", obs: saved } as const;
        }
        if (task.completionEvidenceKind || task.completionEvidenceId ||
            (task.status !== "REQUESTED" && task.status !== "EXPIRED")) return { type: "conflict" } as const;
      }
      const [o] = await tx
        .insert(caregiverObservations)
        .values({
          tenantId,
          learnerId: body.learnerId,
          submittedBy: claims.sub,
          category: body.category || "General",
          notes: body.notes,
          mood: body.mood || null,
          date: body.date ? new Date(body.date) : new Date(),
          // This column is timestamp-without-zone. Drizzle serializes Date in
          // UTC, matching the task's absolute creation time on non-UTC servers.
          ...(body.taskRequestId ? { createdAt: new Date() } : {}),
        })
        .returning();
      await recordSubmissionInsertVersion(tx, {
        tenantId,
        learnerId: body.learnerId,
        sourceKind: "caregiver_observation",
        sourceId: o.id,
        submittedBy: claims.sub,
        snapshot: o as unknown as Record<string, unknown>,
        touchedFields: ["category", "notes", ...(body.mood !== undefined ? ["mood"] : []), ...(body.date ? ["date"] : [])],
      });
      if (body.taskRequestId) {
        await tx.update(roleTaskRequests).set({
          completionEvidenceKind: "observation", completionEvidenceId: o.id, updatedAt: new Date(),
        }).where(eq(roleTaskRequests.id, body.taskRequestId));
      }
      return { type: "insert", obs: o } as const;
    });
    if (result.type === "missing") return reply.code(404).send({ error: "Request not found" });
    if (result.type === "denied") return sendLearnerReadDenied(reply, result.access);
    if (result.type === "conflict") return reply.code(409).send({ error: "observation_request_changed" });
    const { obs } = result;
    if (result.type === "replay") return obs;

    await emitFamilyAudit({
      db,
      request,
      eventType: "PARENT_OBSERVATION_SUBMITTED",
      tenantId,
      learnerId: body.learnerId,
      resourceId: obs.id,
      details: {
        category: obs.category,
        submittedBy: claims.sub,
        mood: body.mood ?? null,
      },
    });

    // Domain event consumed by recommendation-svc to derive learner signals
    // (observation-signal-transformer) → parent-approval recommendations.
    const event: CaregiverObservationCreatedPayload = {
      observationId: obs.id,
      learnerId: body.learnerId,
      contributorUserId: claims.sub,
      contributorRole: contributorRoleFromClaims(claims.role),
      category: obs.category,
      notes: body.notes,
      mood: body.mood ?? null,
      observedAt: (obs.date instanceof Date ? obs.date : new Date()).toISOString(),
    };
    try {
      const bus = await getRealtimeBus();
      await bus.publish(EVENTS.CAREGIVER_OBSERVATION_CREATED, event);
    } catch (err) {
      // Best-effort: a bus outage must not fail the observation write.
      familyRouteLog.logger.warn({ err }, "failed to publish caregiver.observation.created");
    }

    return obs;
  });

  // Author-only edit within a 15-minute window (Sprint C-10). The author may
  // correct an observation they just logged; after 15 minutes it is immutable.
  // Enforcement is server-side (Trust rule):
  //   - the editor MUST be the original author (`submittedBy`), else 403;
  //   - the edit MUST land within 15 min of creation, else 409;
  //   - the PRIOR field values are written to the audit detail before the
  //     overwrite, so a correction never erases history without a trace.
  app.patch(
    "/api/family/observations/:id",
    { schema: updateObservationSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { id } = request.params as { id: string };
      const body = request.body as {
        notes?: string;
        category?: string;
        mood?: string | null;
      };

      const [existing] = await db
        .select()
        .from(caregiverObservations)
        .where(eq(caregiverObservations.id, id))
        .limit(1);

      if (!existing) {
        return reply.status(404).send({ error: "Observation not found" });
      }

      // Ownership: only the author may edit. Platform admins are intentionally
      // NOT granted an edit bypass here — an observation is a first-person
      // record; an admin override would falsify authorship.
      if (existing.submittedBy !== claims.sub || existing.tenantId !== claims.tenantId) {
        return reply.status(403).send({ error: "Only the author may edit this observation" });
      }

      // A cached task response is not authority to amend a contribution
      // after caregiver coverage ends. Standalone notes keep their author rule.
      const [linked] = await db.select({ id: roleTaskRequests.id }).from(roleTaskRequests).where(and(
        eq(roleTaskRequests.tenantId, existing.tenantId),
        eq(roleTaskRequests.completionEvidenceKind, "observation"),
        eq(roleTaskRequests.completionEvidenceId, id),
      )).limit(1);
      if (linked) {
        const access = await verifyLearnerAccess(db, claims, existing.learnerId, OBSERVATION_REQUEST_RECEIVE);
        if (!access.allow) return sendLearnerReadDenied(reply, access);
      }

      // 15-minute window from creation.
      const createdMs = new Date(existing.createdAt as unknown as string).getTime();
      if (Date.now() - createdMs > EDIT_WINDOW_MS) {
        return reply.status(409).send({
          error: "The 15-minute window to edit this observation has passed.",
          code: "edit_window_expired",
        });
      }

      const nextNotes = typeof body.notes === "string" ? body.notes : existing.notes;
      if (!nextNotes || !nextNotes.trim()) {
        return reply.status(400).send({ error: "notes cannot be empty" });
      }
      const nextCategory =
        typeof body.category === "string" && body.category.trim()
          ? body.category
          : existing.category;
      const nextMood = body.mood === undefined ? existing.mood : body.mood || null;

      const [updated] = await db.transaction(async (tx) => {
        const version = await nextSubmissionVersion(tx, "caregiver_observation", "caregiver_observations", id);
        const [u] = await tx
          .update(caregiverObservations)
          .set({ notes: nextNotes, category: nextCategory, mood: nextMood })
          .where(eq(caregiverObservations.id, id))
          .returning();
        const touched: string[] = [];
        if (nextNotes !== existing.notes) touched.push("notes");
        if (nextCategory !== existing.category) touched.push("category");
        if (nextMood !== existing.mood) touched.push("mood");
        await recordSubmissionVersion(tx, {
          tenantId: existing.tenantId,
          learnerId: existing.learnerId,
          sourceKind: "caregiver_observation",
          sourceId: id,
          submittedBy: u.submittedBy,
          version,
          snapshot: u as unknown as Record<string, unknown>,
          touchedFields: touched,
        });
        return [u];
      });

      // Append-only history: the prior values live in the audit detail so the
      // edit is fully traceable (the table itself is overwrite-in-place).
      await emitFamilyAudit({
        db,
        request,
        eventType: "CAREGIVER_OBSERVATION_EDITED",
        tenantId: existing.tenantId,
        learnerId: existing.learnerId,
        resourceId: id,
        details: {
          previous: {
            notes: existing.notes,
            category: existing.category,
            mood: existing.mood,
          },
          editedBy: claims.sub,
        },
      });

      return updated;
    },
  );
}
