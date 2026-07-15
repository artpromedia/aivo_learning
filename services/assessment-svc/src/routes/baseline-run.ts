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
import { learners, learnerProfiles, adaptiveBaselineSessions, brainProfileChanges } from "@aivo/db";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { verifyJWT } from "@aivo/security";
import { eq } from "drizzle-orm";
import { emitAssessmentAudit } from "../lib/audit.js";
import { canAccessLearner } from "../lib/learner-access.js";
import { applyBaselineDeliveryLevel } from "../services/curriculum-alignment.js";
import { buildBaselineDecisionRecord } from "../services/baseline-decision-provenance.js";
import { buildBaselineSnapshot } from "../services/baseline-bank-provider.js";

/** Versioned identifier for the baseline placement rule, recorded in provenance. */
const BASELINE_RULE_VERSION = "adaptive-baseline-1.0.0";
import {
  startServerSession,
  submitServerResponse,
  finalizeServerSession,
  serializeServerSession,
  hydrateServerSession,
  type SerializedServerSession,
} from "../services/baseline-session.js";
import {
  composeAdaptiveProfileRow,
  writeAdaptiveProfile,
  readLatestAdaptiveProfile,
} from "../services/adaptive-profile-writer.js";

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
  // adaptiveBaselineV2 kill-switch. The k8s configmap sets the flag TRUE in
  // staging/production (this is the production onboarding baseline); turning
  // it off answers 503 feature_disabled here, and the web onboarding client
  // already routes 503/unconfigured to the legacy local baseline — so the
  // disabled workflow is the tested legacy path, not an outage.
  app.addHook("onRequest", async (request, reply) => {
    if (!request.url.startsWith("/api/baseline/")) return;
    if (resolveEnterpriseFlags(process.env).adaptiveBaselineV2) return;
    return reply
      .code(503)
      .send({ error: "feature_disabled", feature: "adaptiveBaselineV2" });
  });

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
      if (!(await canAccessLearner(db, user, learner))) return reply.status(403).send({ error: "Access denied" });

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
            // Marker that this answers a supported-retest serving; must match
            // the session's phase (the server rejects a mismatch).
            supported: { type: "boolean" },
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
        supported?: boolean;
      };

      const learner = await loadLearner(db, learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (!(await canAccessLearner(db, user, learner))) return reply.status(403).send({ error: "Access denied" });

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
          supported: body.supported,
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
        // Dynamic-assessment phase AFTER this answer; when it flips to
        // "supported_retest" the item above carries its support prompt.
        phase: outcome.phase,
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
      if (!(await canAccessLearner(db, user, learner))) return reply.status(403).send({ error: "Access denied" });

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
      const { result, subjectThetas, retestSummaries, subjectItemCounts, supportedRetest } = final;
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

      // Canonical multidimensional profile (Correction Initiative §2): a new
      // append-only revision of learner_adaptive_profiles with per-subject
      // DomainPlacements — independent level from θ, supported level from
      // the teach-prompt-retest pass, target grade ALWAYS the enrolled band.
      // Best effort: a failure here must not fail the baseline finalize.
      let adaptiveProfileVersion: number | null = null;
      try {
        const composed = composeAdaptiveProfileRow({
          learnerId: learner.id,
          tenantId: learner.tenantId,
          enrolledGradeRaw: learner.gradeLevel ?? null,
          result,
          subjectThetas,
          retestSummaries,
          subjectItemCounts,
          readingDifficulty: session.run.state.readingDifficulty,
          now: new Date().toISOString(),
        });
        if (composed) {
          const written = await writeAdaptiveProfile(db, composed);
          adaptiveProfileVersion = written.profileVersion;
        } else {
          req.log?.warn?.(
            { learner_grade: learner.gradeLevel ?? null },
            "adaptive_profile_skipped_unresolvable_grade",
          );
        }
      } catch (err: any) {
        req.log?.warn?.({ err_message: err?.message }, "adaptive_profile_write_failed");
      }

      // Downstream consumption: turn the placement into the learner's actual
      // delivery level (lesson difficulty/pacing — read by learning-svc via
      // the brain context) and record an auditable provenance entry. Best
      // effort: a failure here must not fail the baseline finalize.
      try {
        const applied = await applyBaselineDeliveryLevel(db, req.log, {
          learnerId: learner.id,
          theta: result.finalTheta,
          subjectThetas: hasSubjectThetas ? subjectThetas : null,
        });
        const patch = (applied as { patch?: { deliveryLevel?: string; gradeBand?: string } } | null)?.patch ?? null;
        const decision = buildBaselineDecisionRecord({
          learnerId: learner.id,
          tenantId: learner.tenantId ?? null,
          theta: result.finalTheta,
          subjectThetas: hasSubjectThetas ? subjectThetas : null,
          itemsAdministered: result.itemsAdministered,
          frustrationRate: result.profile.frustrationRate,
          modalityFit: result.profile.modalityFit,
          deliveryLevel: patch?.deliveryLevel ?? null,
          gradeBand: patch?.gradeBand ?? null,
          ruleVersion: BASELINE_RULE_VERSION,
          effectiveAt: new Date().toISOString(),
        });
        await db.insert(brainProfileChanges).values({
          id: `baseline-${row.id}-${Date.now()}`,
          tenantId: learner.tenantId ?? "",
          learnerId: learner.id,
          brainProfileId: "baseline-pending",
          revision: 1,
          kind: decision.kind,
          fields: decision.fields,
          summary: decision.summary,
          source: decision.source,
          requiresAck: decision.requiresAck,
          createdAt: decision.effectiveAt,
        });
      } catch (err: any) {
        req.log?.warn?.({ err_message: err?.message }, "baseline_personalization_provenance_failed");
      }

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
        dynamicAssessment: {
          retestedItems: supportedRetest.length,
          bySubject: retestSummaries,
        },
        adaptiveProfileVersion,
      });
    },
  );

  // ===================================================================
  // GET /api/baseline/:learnerId/adaptive-profile
  // ===================================================================
  // Latest revision of the canonical multidimensional profile — the row
  // the finalize step appends and the adaptive planner reads.
  app.get(
    "/api/baseline/:learnerId/adaptive-profile",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };

      const learner = await loadLearner(db, learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (!(await canAccessLearner(db, user, learner))) return reply.status(403).send({ error: "Access denied" });

      const row = await readLatestAdaptiveProfile(db, {
        learnerId: learner.id,
        tenantId: learner.tenantId,
      });
      if (!row) return reply.status(404).send({ error: "No adaptive profile yet" });
      return reply.send({ profile: row });
    },
  );
}
