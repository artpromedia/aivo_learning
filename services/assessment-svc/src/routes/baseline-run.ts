/**
 * Server-authoritative adaptive baseline run-loop (the wiring the audit's §6
 * requires). Unlike the legacy `/api/assessments/adaptive-baseline/*` handlers
 * — which accepted the item `bank` from the client and returned full items —
 * these endpoints:
 *
 *   - load the item pool from the SERVER (`@aivo/item-bank` via
 *     `buildBaselineSnapshot`); the client never sends a bank;
 *   - persist an immutable bank snapshot ref on the session and re-verify it
 *     on every request (`verifySnapshot`);
 *   - return ONLY render-safe items (no difficulty / discrimination / skill or
 *     subject tags / answer key);
 *   - score each response server-side against the held key — the client sends a
 *     raw choice, never a `correct` flag;
 *   - reject unknown / stale / unserved / duplicate responses and cross-learner
 *     access.
 *
 *   POST /api/baseline/:learnerId/start
 *   POST /api/baseline/:learnerId/respond
 *   POST /api/baseline/:learnerId/finalize
 */
import { FastifyInstance } from "fastify";
import { learners, learnerProfiles, adaptiveBaselineSessions } from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { eq } from "drizzle-orm";
import { emitAssessmentAudit } from "../lib/audit.js";
import { buildBaselineSnapshot } from "../services/baseline-bank-provider.js";
import {
  startServerSession,
  submitServerResponse,
  finalizeServerSession,
  serializeServerSession,
  hydrateServerSession,
  type SerializedServerSession,
} from "../services/baseline-session.js";

async function authenticate(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Unauthorized" });
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

async function loadLearner(db: any, learnerId: string) {
  let [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
  if (!learner) {
    [learner] = await db.select().from(learners).where(eq(learners.userId, learnerId)).limit(1);
  }
  return learner ?? null;
}

function checkAccess(user: any, learner: any): boolean {
  if (user.role === "LEARNER" && user.sub !== learner.userId) return false;
  if (user.role === "PARENT" && learner.parentId !== user.sub) return false;
  return true;
}

/** Bank-build params persisted alongside the session so respond/finalize
 *  rebuild the IDENTICAL snapshot the session started on. */
interface BankParams {
  gradeBand: string | null;
  countPerSubject: number;
}
interface PersistedState extends SerializedServerSession {
  bankParams: BankParams;
}

export async function registerBaselineRunRoutes(app: FastifyInstance) {
  // ===================================================================
  // POST /api/baseline/:learnerId/start
  // ===================================================================
  app.post(
    "/api/baseline/:learnerId/start",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        body: {
          type: "object",
          properties: {
            priorTheta: { type: "number" },
            readingDifficulty: { type: "boolean" },
            gradeBand: { type: "string" },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const body = (req.body ?? {}) as { priorTheta?: number; readingDifficulty?: boolean; gradeBand?: string };

      const learner = await loadLearner(db, learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (!checkAccess(user, learner)) return reply.status(403).send({ error: "Access denied" });

      const bankParams: BankParams = {
        gradeBand: body.gradeBand ?? learner.gradeLevel ?? null,
        countPerSubject: 6,
      };
      const snapshot = buildBaselineSnapshot({ learnerId: learner.id, ...bankParams });
      const { session, item, done } = startServerSession({
        snapshot,
        priorTheta: body.priorTheta,
        readingDifficulty: body.readingDifficulty,
      });

      const state: PersistedState = { ...serializeServerSession(session), bankParams };
      const [row] = await db
        .insert(adaptiveBaselineSessions)
        .values({
          tenantId: learner.tenantId,
          learnerId: learner.id,
          status: done ? "completed" : "in_progress",
          state,
        })
        .returning();

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "BASELINE_ASSESSMENT_STARTED",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: row.id,
        details: { bankId: snapshot.bankId, bankVersion: snapshot.bankVersion, itemPoolSnapshotHash: snapshot.itemPoolSnapshotHash },
      });

      return reply.send({
        sessionId: row.id,
        bank: { bankId: snapshot.bankId, bankVersion: snapshot.bankVersion },
        item, // render-safe only
        done,
      });
    },
  );

  // ===================================================================
  // POST /api/baseline/:learnerId/respond
  // ===================================================================
  app.post(
    "/api/baseline/:learnerId/respond",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        body: {
          type: "object",
          required: ["sessionId", "servedActivityId", "response"],
          properties: {
            sessionId: { type: "string" },
            servedActivityId: { type: "string" },
            // Raw learner response (choice token / object). NEVER a correctness flag.
            response: {},
            responseTimeMs: { type: "number" },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as {
        sessionId: string;
        servedActivityId: string;
        response: unknown;
        responseTimeMs?: number;
      };

      const learner = await loadLearner(db, learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (!checkAccess(user, learner)) return reply.status(403).send({ error: "Access denied" });

      const [row] = await db
        .select()
        .from(adaptiveBaselineSessions)
        .where(eq(adaptiveBaselineSessions.id, body.sessionId))
        .limit(1);
      if (!row) return reply.status(404).send({ error: "Session not found" });
      // Cross-learner session access is denied.
      if (row.learnerId !== learner.id) {
        return reply.status(403).send({ error: "Session does not belong to learner" });
      }
      if (row.status === "completed") {
        return reply.status(409).send({ error: "Session already completed" });
      }

      const persisted = row.state as PersistedState;
      const session = hydrateServerSession(persisted);
      const snapshot = buildBaselineSnapshot({ learnerId: learner.id, ...persisted.bankParams });

      let outcome;
      try {
        outcome = submitServerResponse({
          session,
          snapshot,
          servedActivityId: body.servedActivityId,
          response: body.response,
          responseTimeMs: body.responseTimeMs,
        });
      } catch (err: any) {
        // Snapshot drift / render-safety violation — fail closed.
        req.log?.error?.({ err_message: err?.message }, "baseline_respond_failed");
        return reply.status(409).send({ error: "bank_integrity_error" });
      }
      if (!outcome.ok) {
        return reply.status(409).send({ error: "response_rejected", reason: outcome.reason });
      }

      const nextState: PersistedState = {
        ...serializeServerSession(outcome.session),
        bankParams: persisted.bankParams,
      };
      await db
        .update(adaptiveBaselineSessions)
        .set({
          state: nextState,
          status: outcome.done ? "completed" : "in_progress",
          completedAt: outcome.done ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(eq(adaptiveBaselineSessions.id, row.id));

      // Audit the sensitive write (§18). Metadata only — no response content
      // or correctness is recorded in the trail.
      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "BASELINE_ASSESSMENT_PROGRESS",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: row.id,
        details: { itemsAnswered: outcome.itemsAnswered, done: outcome.done },
      });

      return reply.send({
        item: outcome.item, // render-safe only (null when done)
        done: outcome.done,
        itemsAnswered: outcome.itemsAnswered,
      });
    },
  );

  // ===================================================================
  // POST /api/baseline/:learnerId/finalize
  // ===================================================================
  app.post(
    "/api/baseline/:learnerId/finalize",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        body: {
          type: "object",
          required: ["sessionId"],
          properties: { sessionId: { type: "string" } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as { sessionId: string };

      const learner = await loadLearner(db, learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (!checkAccess(user, learner)) return reply.status(403).send({ error: "Access denied" });

      const [row] = await db
        .select()
        .from(adaptiveBaselineSessions)
        .where(eq(adaptiveBaselineSessions.id, body.sessionId))
        .limit(1);
      if (!row) return reply.status(404).send({ error: "Session not found" });
      if (row.learnerId !== learner.id) {
        return reply.status(403).send({ error: "Session does not belong to learner" });
      }

      const persisted = row.state as PersistedState;
      const session = hydrateServerSession(persisted);
      const snapshot = buildBaselineSnapshot({ learnerId: learner.id, ...persisted.bankParams });

      let final;
      try {
        final = finalizeServerSession({ session, snapshot });
      } catch (err: any) {
        req.log?.error?.({ err_message: err?.message }, "baseline_finalize_failed");
        return reply.status(409).send({ error: "bank_integrity_error" });
      }
      const { result, subjectThetas } = final;
      const hasSubjectThetas = Object.keys(subjectThetas).length > 0;

      // Persist the multidimensional learner profile (idempotent upsert by learner).
      await db
        .insert(learnerProfiles)
        .values({
          tenantId: learner.tenantId,
          learnerId: learner.id,
          thetaPlacement: result.finalTheta,
          subjectThetas: hasSubjectThetas ? subjectThetas : null,
          modalityFit: result.profile.modalityFit,
          processingSpeedMs: result.profile.processingSpeedMs,
          frustrationRate: result.profile.frustrationRate,
          attentionRunLength: result.profile.attentionRunLength,
          frustrationTolerance: result.profile.frustrationTolerance,
          itemsAdministered: result.itemsAdministered,
          baselineCompletedAt: new Date(),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: learnerProfiles.learnerId,
          set: {
            thetaPlacement: result.finalTheta,
            subjectThetas: hasSubjectThetas ? subjectThetas : null,
            modalityFit: result.profile.modalityFit,
            processingSpeedMs: result.profile.processingSpeedMs,
            frustrationRate: result.profile.frustrationRate,
            attentionRunLength: result.profile.attentionRunLength,
            frustrationTolerance: result.profile.frustrationTolerance,
            itemsAdministered: result.itemsAdministered,
            baselineCompletedAt: new Date(),
            rebaselineRequestedAt: null,
            updatedAt: new Date(),
          },
        });

      await db
        .update(adaptiveBaselineSessions)
        .set({ status: "completed", completedAt: new Date(), updatedAt: new Date() })
        .where(eq(adaptiveBaselineSessions.id, row.id));

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "BASELINE_ASSESSMENT_COMPLETED",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: row.id,
        details: {
          thetaPlacement: result.finalTheta,
          itemsAdministered: result.itemsAdministered,
          subjects: Object.keys(subjectThetas),
        },
      });

      return reply.send({
        learnerId: learner.id,
        thetaPlacement: result.finalTheta,
        subjectThetas: hasSubjectThetas ? subjectThetas : null,
        profile: result.profile,
        itemsAdministered: result.itemsAdministered,
      });
    },
  );
}
