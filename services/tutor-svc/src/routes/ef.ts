/**
 * Executive-function partner routes.
 *
 * Strategic backdrop: ADHD is fundamentally an executive-function
 * challenge. The agent quietly carries the planning load —
 *   • visually breaks tasks down into 4-step micro-plans,
 *   • surfaces "you've been stuck three minutes — want to try this
 *     differently?" prompts,
 *   • remembers what worked yesterday morning vs. afternoon.
 * This module is the persistence + run-loop API behind those features.
 *
 *   POST   /api/ef/breakdown            { learnerId, taskId, title, modalities? }
 *          → creates / replaces a breakdown via @aivo/executive-function
 *   GET    /api/ef/breakdown/:learnerId/:taskId
 *          → { breakdown, completedStepIds, nextStepPrompt }
 *   POST   /api/ef/breakdown/:id/step/:stepId/complete
 *          → records completion (optional dwellMs)
 *   POST   /api/ef/session-outcome      { learnerId, sessionOutcome }
 *          → ledger row used by best-window queries + the parent dashboard
 *   GET    /api/ef/best-window/:learnerId
 *          → { bestWindow, stats[] } (≥2 obs in bucket required to endorse)
 *
 * Discovery release (owner decision: no learning before discovery is
 * complete): the breakdown (create and read: it serves the plan and the next
 * step prompt), step completion and the session outcome answer a managed
 * learner whose discovery is not approved 409
 * { error: "discovery_review_required", state: "missing_brain" } right after
 * authorization — no breakdown replaced, no step or outcome recorded. An
 * unreadable gate answers 503 discovery_release_unavailable. The best-window
 * read (the parent dashboard) stays open.
 */
import { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { eq, and, desc } from "drizzle-orm";
import { efTaskBreakdowns, efTaskStepProgress, efSessionOutcomes } from "@aivo/db";
import {
  breakDownTask,
  TimeOfDayMemory,
  nextStepPrompt,
  type TimeOfDay,
  type SessionOutcome,
  type TaskBreakdown,
  type MicroStep,
} from "@aivo/executive-function";
import { createLogger } from "@aivo/observability";
import { enforceRateLimitResilient } from "@aivo/rate-limit";
import { recordEfSessionOutcome } from "../lib/efOutcome.js";
import { loadAuthorizedLearner as sharedLoadAuthorizedLearner } from "../lib/scope.js";
import { emitTutorAudit } from "../lib/audit.js";
import { holdUntilDiscoveryReleased } from "../lib/discovery-release.js";

const logger = createLogger("tutor-svc.ef");

const VALID_TOD = new Set<TimeOfDay>([
  "early-morning",
  "morning",
  "midday",
  "afternoon",
  "evening",
]);

/**
 * Per-subject 60-req/min token bucket on write paths, backed by the shared
 * distributed limiter (@aivo/rate-limit → Postgres `rate_limits`). This holds
 * across replicas and emits a correct Retry-After header on a 429, unlike the
 * old in-process JS Map (which reset on restart, leaked one entry per subject
 * forever, and was bypassable by spreading requests across pods).
 */
const EF_RATE = { scope: "ef:write", burst: 60, windowSeconds: 60 } as const;

/** Returns true when the caller may proceed; a 429 (+headers) is already sent
 * to `reply` when the limit is exceeded. FAILS CLOSED: if the distributed
 * (Postgres) limiter is unavailable, the request is metered by a per-replica
 * in-process fallback bucket instead of being allowed through — no write ever
 * bypasses rate limiting. The degradation is logged (and surfaced via an
 * X-RateLimit-Degraded response header) so a limiter outage is observable. */
async function efRateLimit(
  db: { execute: (q: any) => Promise<unknown> },
  subject: string,
  reply: FastifyReply,
): Promise<boolean> {
  return enforceRateLimitResilient(db, { ...EF_RATE, subject }, reply, {
    onDegraded: (err) =>
      logger.error(
        { err },
        "ef distributed rate-limiter unavailable; failing closed to per-replica fallback bucket",
      ),
  });
}

async function loadAuthorizedLearner(
  db: any,
  req: FastifyRequest,
  reply: FastifyReply,
  learnerId: string,
) {
  return sharedLoadAuthorizedLearner(db, req, reply, learnerId);
}

export function registerEfRoutes(app: FastifyInstance, db: any): void {
  // ====================================================================
  // POST /api/ef/breakdown — create or replace a breakdown for a task.
  // ====================================================================
  app.post(
    "/api/ef/breakdown",
    {
      schema: {
        tags: ["Executive Function"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["learnerId", "taskId", "title"],
          properties: {
            learnerId: { type: "string" },
            taskId: { type: "string", maxLength: 128 },
            title: { type: "string", maxLength: 255 },
            modalities: {
              type: "array",
              maxItems: 4,
              items: {
                type: "string",
                enum: ["visual", "auditory", "kinesthetic", "reading"],
              },
            },
          },
        },
      },
    },
    async (req, reply) => {
      const auth = (req as any).auth;
      if (!auth?.sub) return reply.code(401).send({ error: "Unauthorized" });
      if (!(await efRateLimit(db, auth.sub, reply))) return;
      const body = req.body as {
        learnerId: string;
        taskId: string;
        title: string;
        modalities?: ("visual" | "auditory" | "kinesthetic" | "reading")[];
      };
      const learner = await loadAuthorizedLearner(db, req, reply, body.learnerId);
      if (!learner) return;
      // Discovery release, before the prior breakdown is replaced.
      if (await holdUntilDiscoveryReleased(db, reply, learner.id, learner.tenantId)) return;

      // The EF package's generic 4-step plan already attaches the
      // standard modality icons (read → reading, restate → auditory,
      // do → kinesthetic, check → visual). The optional `modalities`
      // input narrows the generic plan to just the modalities the
      // learner can use; if the entire generic plan is filtered out
      // we fall back to the unfiltered plan.
      const breakdown: TaskBreakdown = (() => {
        const base = breakDownTask({ taskId: body.taskId, title: body.title });
        if (!body.modalities || body.modalities.length === 0) return base;
        const allow = new Set(body.modalities);
        const narrowed = base.steps.filter((s) => !s.modality || allow.has(s.modality));
        if (narrowed.length === 0) return base;
        return {
          taskId: base.taskId,
          steps: narrowed,
          totalWeight: narrowed.reduce((a, s) => a + s.weight, 0),
        };
      })();

      // Replace any prior breakdown for this (learner, task) pair so
      // each task has at most one canonical plan.
      await db
        .delete(efTaskBreakdowns)
        .where(
          and(eq(efTaskBreakdowns.learnerId, learner.id), eq(efTaskBreakdowns.taskId, body.taskId)),
        );
      const [row] = await db
        .insert(efTaskBreakdowns)
        .values({
          tenantId: learner.tenantId,
          learnerId: learner.id,
          taskId: body.taskId,
          title: body.title,
          totalWeight: breakdown.totalWeight,
          steps: breakdown.steps,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      await emitTutorAudit({
        db,
        request: req,
        eventType: "TUTOR_EF_BREAKDOWN_REQUESTED",
        tenantId: learner.tenantId,
        learnerId: learner.id,
        sessionId: null,
        details: {
          taskId: body.taskId,
          title: body.title,
          stepCount: breakdown.steps.length,
        },
      });

      return reply.code(201).send({
        id: row.id,
        learnerId: learner.id,
        taskId: row.taskId,
        title: row.title,
        totalWeight: row.totalWeight,
        steps: row.steps,
      });
    },
  );

  // ====================================================================
  // GET /api/ef/breakdown/:learnerId/:taskId
  // ====================================================================
  app.get<{ Params: { learnerId: string; taskId: string } }>(
    "/api/ef/breakdown/:learnerId/:taskId",
    {
      schema: {
        tags: ["Executive Function"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId", "taskId"],
          properties: {
            learnerId: { type: "string" },
            taskId: { type: "string" },
          },
        },
      },
    },
    async (req, reply) => {
      const { learnerId, taskId } = req.params;
      const learner = await loadAuthorizedLearner(db, req, reply, learnerId);
      if (!learner) return;
      if (await holdUntilDiscoveryReleased(db, reply, learner.id, learner.tenantId)) return;

      const [row] = await db
        .select()
        .from(efTaskBreakdowns)
        .where(and(eq(efTaskBreakdowns.learnerId, learner.id), eq(efTaskBreakdowns.taskId, taskId)))
        .limit(1);
      if (!row) return reply.code(404).send({ error: "No breakdown" });

      const completed = await db
        .select()
        .from(efTaskStepProgress)
        .where(eq(efTaskStepProgress.breakdownId, row.id));
      const completedStepIds = completed.map((c: any) => c.stepId as string);

      const breakdown: TaskBreakdown = {
        taskId: row.taskId,
        steps: row.steps as MicroStep[],
        totalWeight: row.totalWeight,
      };
      const prompt = nextStepPrompt({
        breakdown,
        completedStepIds,
      });

      return reply.send({
        id: row.id,
        learnerId: learner.id,
        taskId: row.taskId,
        title: row.title,
        breakdown,
        completedStepIds,
        nextStepPrompt: prompt,
      });
    },
  );

  // ====================================================================
  // POST /api/ef/breakdown/:id/step/:stepId/complete
  // ====================================================================
  app.post<{ Params: { id: string; stepId: string } }>(
    "/api/ef/breakdown/:id/step/:stepId/complete",
    {
      schema: {
        tags: ["Executive Function"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["id", "stepId"],
          properties: {
            id: { type: "string" },
            stepId: { type: "string" },
          },
        },
        body: {
          type: "object",
          properties: { dwellMs: { type: "integer", minimum: 0, maximum: 86_400_000 } },
        },
      },
    },
    async (req, reply) => {
      const auth = (req as any).auth;
      if (!auth?.sub) return reply.code(401).send({ error: "Unauthorized" });
      if (!(await efRateLimit(db, auth.sub, reply))) return;
      const { id, stepId } = req.params;
      const body = (req.body ?? {}) as { dwellMs?: number };

      const [breakdown] = await db
        .select()
        .from(efTaskBreakdowns)
        .where(eq(efTaskBreakdowns.id, id))
        .limit(1);
      if (!breakdown) return reply.code(404).send({ error: "No breakdown" });
      const learner = await loadAuthorizedLearner(db, req, reply, breakdown.learnerId);
      if (!learner) return;
      if (await holdUntilDiscoveryReleased(db, reply, learner.id, learner.tenantId)) return;

      // Reject step IDs that aren't in the persisted plan — defends
      // against junk that would otherwise pollute completion analytics.
      const steps = breakdown.steps as MicroStep[];
      if (!steps.some((s) => s.id === stepId)) {
        return reply.code(400).send({ error: "Unknown step id" });
      }

      try {
        await db.insert(efTaskStepProgress).values({
          breakdownId: id,
          stepId,
          completedAt: new Date(),
          dwellMs: typeof body.dwellMs === "number" ? body.dwellMs : null,
        });
      } catch (err: any) {
        // Idempotent: a duplicate (breakdownId, stepId) is fine — the
        // unique index in 0027 enforces no double-credit.
        if (!String(err?.message ?? "").includes("duplicate")) {
          logger.error("ef step complete failed", { err: String(err?.message ?? err), id, stepId });
          return reply.code(500).send({ error: "Internal" });
        }
      }
      await emitTutorAudit({
        db,
        request: req,
        eventType: "TUTOR_EF_STEP_COMPLETED",
        tenantId: learner.tenantId,
        learnerId: learner.id,
        sessionId: null,
        details: { breakdownId: id, stepId, dwellMs: body.dwellMs ?? null },
      });
      return reply.code(204).send();
    },
  );

  // ====================================================================
  // POST /api/ef/session-outcome
  // ====================================================================
  app.post(
    "/api/ef/session-outcome",
    {
      schema: {
        tags: ["Executive Function"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["learnerId", "outcome"],
          properties: {
            learnerId: { type: "string" },
            outcome: {
              type: "object",
              required: ["accuracy"],
              properties: {
                startedAt: { type: "string" },
                localHour: { type: "integer", minimum: 0, maximum: 23 },
                subject: { type: "string", maxLength: 64 },
                modality: {
                  type: "string",
                  enum: ["visual", "auditory", "kinesthetic", "reading"],
                },
                accuracy: { type: "number", minimum: 0, maximum: 1 },
                frustrationRate: { type: "number", minimum: 0, maximum: 1 },
                attentionMinutes: { type: "integer", minimum: 0, maximum: 1440 },
              },
            },
          },
        },
      },
    },
    async (req, reply) => {
      const auth = (req as any).auth;
      if (!auth?.sub) return reply.code(401).send({ error: "Unauthorized" });
      if (!(await efRateLimit(db, auth.sub, reply))) return;
      const body = req.body as {
        learnerId: string;
        outcome: {
          startedAt?: string;
          localHour?: number;
          subject?: string;
          modality?: string;
          accuracy: number;
          frustrationRate?: number;
          attentionMinutes?: number;
        };
      };
      const learner = await loadAuthorizedLearner(db, req, reply, body.learnerId);
      if (!learner) return;
      if (await holdUntilDiscoveryReleased(db, reply, learner.id, learner.tenantId)) return;

      const startedAt = body.outcome.startedAt ? new Date(body.outcome.startedAt) : new Date();
      if (Number.isNaN(startedAt.getTime())) {
        return reply.code(400).send({ error: "Invalid startedAt" });
      }

      const { id, timeOfDay } = await recordEfSessionOutcome(db, {
        tenantId: learner.tenantId,
        learnerId: learner.id,
        startedAt,
        localHour: body.outcome.localHour,
        subject: body.outcome.subject ?? null,
        modality: body.outcome.modality ?? null,
        accuracy: body.outcome.accuracy,
        frustrationRate: body.outcome.frustrationRate ?? 0,
        attentionMinutes: body.outcome.attentionMinutes ?? 0,
      });
      await emitTutorAudit({
        db,
        request: req,
        eventType: "TUTOR_EF_SESSION_OUTCOME_RECORDED",
        tenantId: learner.tenantId,
        learnerId: learner.id,
        sessionId: null,
        details: {
          outcomeId: id,
          timeOfDay,
          accuracy: body.outcome.accuracy,
          subject: body.outcome.subject ?? null,
          modality: body.outcome.modality ?? null,
        },
      });
      return reply.code(201).send({ id, timeOfDay });
    },
  );

  // ====================================================================
  // GET /api/ef/best-window/:learnerId
  // ====================================================================
  app.get<{ Params: { learnerId: string } }>(
    "/api/ef/best-window/:learnerId",
    {
      schema: {
        tags: ["Executive Function"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
      },
    },
    async (req, reply) => {
      const { learnerId } = req.params;
      const learner = await loadAuthorizedLearner(db, req, reply, learnerId);
      if (!learner) return;

      const rows = await db
        .select()
        .from(efSessionOutcomes)
        .where(eq(efSessionOutcomes.learnerId, learner.id))
        .orderBy(desc(efSessionOutcomes.startedAt))
        .limit(500);

      const memory = TimeOfDayMemory.fromJSON(
        rows
          .filter((r: any) => VALID_TOD.has(r.timeOfDay))
          .map(
            (r: any): SessionOutcome => ({
              timeOfDay: r.timeOfDay,
              dayOfWeek:
                r.startedAt instanceof Date ? r.startedAt.getDay() : new Date(r.startedAt).getDay(),
              accuracy: r.accuracy,
              frustrationRate: r.frustrationRate,
              attentionMinutes: r.attentionMinutes,
            }),
          ),
      );

      return reply.send({
        learnerId: learner.id,
        bestWindow: memory.bestWindow(),
        stats: memory.stats(),
        n: rows.length,
      });
    },
  );
}
