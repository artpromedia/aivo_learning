/**
 * D01 bounded entry check routes (design handoff §15/§16, Closure Pack D01).
 *
 *   POST /api/learning/learners/:learnerId/entry-check
 *       offer a check for {domain}: the registered policy yields an 'offered'
 *       session; a domain with no policy answers 200 {status:'unavailable',
 *       reason} — never a fabricated check. A second offer returns the
 *       existing open session (partial unique index on open status).
 *   GET  /api/learning/learners/:learnerId/entry-check/:sessionId
 *       session + attempt ledger. Carries NO correctness fields — scoring
 *       stays server-side until evidence is written at completion.
 *   POST .../entry-check/:sessionId/access-check
 *       records taskSet + accessBarriers and activates the check.
 *   POST .../entry-check/:sessionId/attempts
 *       append-only, idempotent on (session, attemptKey): a replay returns
 *       the stored row, never a second count. Rhythm timing is scored
 *       server-side (median |offset - latency| <= 120ms, >= 3 taps); a
 *       missing latency or <3 taps lands 'inconclusive'; playback failure is
 *       'access_barrier'. Retries per opportunity cap at the policy's
 *       maxInconclusiveRetriesPerOpportunity; exhausted means no more.
 *   POST .../entry-check/:sessionId/pause | /resume | /skip
 *   POST .../entry-check/:sessionId/complete
 *       writes entry_check_evidence per construct — provisional when >=1
 *       valid attempt, otherwise not_assessed — and never upgrades later.
 *       Idempotent: ON CONFLICT keeps the first write (a skipped session
 *       completing for evidence gets status 'skipped', not 'completed').
 *
 * Every route is learner-scoped via requireLearnerAccess — the same helper
 * the lesson-shell pause/answer routes use.
 */
import { FastifyInstance } from "fastify";
import { and, eq, inArray, sql } from "drizzle-orm";
import { entryCheckAttempts, entryCheckEvidence, entryCheckSessions } from "@aivo/db";
import { requireLearnerAccess } from "../lib/tenant.js";
import { entryCheckPolicyFor, scoreRhythmTiming } from "../services/entry-check/policy.js";

const OPEN_STATUSES = ["offered", "access_setup", "active", "paused"] as const;

function publicSession(row: any) {
  return {
    id: row.id,
    learnerId: row.learnerId,
    domain: row.domain,
    policyVersion: row.policyVersion,
    constructs: row.constructs,
    status: row.status,
    taskSet: row.taskSet,
    accessBarriers: row.accessBarriers,
    bound: row.bound,
    position: row.position,
    createdAt: row.createdAt,
    completedAt: row.completedAt,
  };
}

export function registerEntryCheckRoutes(app: FastifyInstance, db: any) {
  const base = "/api/learning/learners/:learnerId/entry-check";

  app.post(base, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    const { domain } = request.body as { domain: string };
    if (!domain) return reply.code(400).send({ error: "domain is required" });

    const policy = entryCheckPolicyFor(domain);
    if (!policy) {
      return reply.send({ status: "unavailable", reason: `no entry-check policy for domain '${domain}'` });
    }

    const [existing] = await db
      .select()
      .from(entryCheckSessions)
      .where(
        and(
          eq(entryCheckSessions.tenantId, access.tenantId),
          eq(entryCheckSessions.learnerId, learnerId),
          eq(entryCheckSessions.domain, domain),
          inArray(entryCheckSessions.status, [...OPEN_STATUSES]),
        ),
      )
      .limit(1);
    if (existing) return reply.send({ session: publicSession(existing) });

    const auth = (request as any).auth;
    const [row] = await db
      .insert(entryCheckSessions)
      .values({
        tenantId: access.tenantId,
        learnerId,
        domain,
        policyVersion: policy.version,
        constructs: policy.constructs.map((c) => c.constructId),
        status: "offered",
        bound: policy.bound,
        position: 0,
        createdByUserId: auth?.sub ?? learnerId,
      } as any)
      .onConflictDoNothing()
      .returning();
    if (!row) {
      const [again] = await db
        .select()
        .from(entryCheckSessions)
        .where(
          and(
            eq(entryCheckSessions.tenantId, access.tenantId),
            eq(entryCheckSessions.learnerId, learnerId),
            eq(entryCheckSessions.domain, domain),
            inArray(entryCheckSessions.status, [...OPEN_STATUSES]),
          ),
        )
        .limit(1);
      return reply.send({ session: publicSession(again) });
    }
    return reply.code(201).send({ session: publicSession(row) });
  });

  const loadSession = async (request: any, reply: any, db: any) => {
    const { learnerId, sessionId } = request.params as { learnerId: string; sessionId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return null;
    const [row] = await db
      .select()
      .from(entryCheckSessions)
      .where(and(eq(entryCheckSessions.id, sessionId), eq(entryCheckSessions.learnerId, learnerId)))
      .limit(1);
    if (!row) {
      reply.code(404).send({ error: "Entry check session not found" });
      return null;
    }
    return row;
  };

  app.get(`${base}/:sessionId`, async (request, reply) => {
    const row = await loadSession(request, reply, db);
    if (!row) return;
    const attempts = await db
      .select({
        attemptKey: entryCheckAttempts.attemptKey,
        opportunityIndex: entryCheckAttempts.opportunityIndex,
        constructId: entryCheckAttempts.constructId,
        taskId: entryCheckAttempts.taskId,
        modality: entryCheckAttempts.modality,
        result: entryCheckAttempts.result,
        retryIndex: entryCheckAttempts.retryIndex,
        createdAt: entryCheckAttempts.createdAt,
      })
      .from(entryCheckAttempts)
      .where(eq(entryCheckAttempts.sessionId, row.id));
    return reply.send({ session: publicSession(row), attempts });
  });

  app.post(`${base}/:sessionId/access-check`, async (request, reply) => {
    const row = await loadSession(request, reply, db);
    if (!row) return;
    const { taskSet, accessBarriers } = request.body as { taskSet: string; accessBarriers?: string[] };
    if (!taskSet || !["auditory", "visual"].includes(taskSet)) {
      return reply.code(400).send({ error: "taskSet must be 'auditory' or 'visual'" });
    }
    if (!["offered", "access_setup", "active", "paused"].includes(row.status)) {
      return reply.code(409).send({ error: `cannot run access check on a '${row.status}' session` });
    }
    const [updated] = await db
      .update(entryCheckSessions)
      .set({ taskSet, accessBarriers: accessBarriers ?? [], status: "active", updatedAt: new Date() } as any)
      .where(eq(entryCheckSessions.id, row.id))
      .returning();
    return reply.send({ session: publicSession(updated) });
  });

  app.post(`${base}/:sessionId/attempts`, async (request, reply) => {
    const row = await loadSession(request, reply, db);
    if (!row) return;
    if (row.status !== "active") {
      return reply.code(409).send({ error: `cannot record an attempt on a '${row.status}' session` });
    }
    const body = request.body as {
      attemptKey: string;
      taskId: string;
      modality: string;
      tapOffsetsMs?: number[];
      deviceLatencyMs?: number | null;
      playbackFailed?: boolean;
      retryIndex?: number;
    };
    if (!body.attemptKey || !body.taskId) {
      return reply.code(400).send({ error: "attemptKey and taskId are required" });
    }
    const policy = entryCheckPolicyFor(row.domain);
    if (!policy) return reply.code(409).send({ error: "session domain has no registered policy" });
    const construct = policy.constructs.find((c) => c.taskIds.includes(body.taskId));
    if (!construct) return reply.code(422).send({ error: `task '${body.taskId}' is not in the ${policy.version} package` });

    const opportunityIndex = policy.constructs.indexOf(construct) === -1
      ? 0
      : policy.constructs.flatMap((c) => c.taskIds).indexOf(body.taskId);

    // Idempotency: the unique (session, attempt_key) row wins — a replay
    // returns the stored verdict and never double-counts.
    const [existing] = await db
      .select()
      .from(entryCheckAttempts)
      .where(and(eq(entryCheckAttempts.sessionId, row.id), eq(entryCheckAttempts.attemptKey, body.attemptKey)))
      .limit(1);
    if (existing) {
      return reply.send({ attempt: { attemptKey: existing.attemptKey, result: existing.result, retryIndex: existing.retryIndex }, replayed: true });
    }

    // Retry cap per opportunity: inconclusive retries beyond the policy
    // bound exhaust the opportunity instead of stacking attempts.
    const prior = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(entryCheckAttempts)
      .where(and(eq(entryCheckAttempts.sessionId, row.id), eq(entryCheckAttempts.taskId, body.taskId)));
    const retryIndex = prior[0]?.count ?? 0;
    if (retryIndex > policy.maxInconclusiveRetriesPerOpportunity) {
      return reply.code(409).send({ error: "opportunity exhausted", opportunityExhausted: true });
    }

    let result: "valid" | "inconclusive" | "access_barrier";
    let scoreCorrect: boolean | null = null;
    if (body.playbackFailed) {
      result = "access_barrier";
    } else if (construct.constructId === "rhythm_timing") {
      const scored = scoreRhythmTiming(body.tapOffsetsMs ?? [], body.deviceLatencyMs ?? null);
      if (scored === null) result = "inconclusive";
      else {
        result = "valid";
        scoreCorrect = scored;
      }
    } else {
      // Visual choice / packaged non-timing tasks record what the client
      // presented; correctness is not decided by the client either — v1
      // treats a rendered choice as valid evidence of exposure.
      result = "valid";
    }

    const [inserted] = await db
      .insert(entryCheckAttempts)
      .values({
        sessionId: row.id,
        attemptKey: body.attemptKey,
        opportunityIndex,
        constructId: construct.constructId,
        taskId: body.taskId,
        modality: body.modality ?? construct.modality,
        result,
        scoreCorrect,
        deviceLatencyMs: body.deviceLatencyMs ?? null,
        retryIndex,
      } as any)
      .onConflictDoNothing()
      .returning();
    if (!inserted) {
      const [won] = await db
        .select()
        .from(entryCheckAttempts)
        .where(and(eq(entryCheckAttempts.sessionId, row.id), eq(entryCheckAttempts.attemptKey, body.attemptKey)))
        .limit(1);
      return reply.send({ attempt: { attemptKey: won.attemptKey, result: won.result, retryIndex: won.retryIndex }, replayed: true });
    }

    const total = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(entryCheckAttempts)
      .where(eq(entryCheckAttempts.sessionId, row.id));
    await db
      .update(entryCheckSessions)
      .set({ position: total[0]?.count ?? 0, updatedAt: new Date() } as any)
      .where(eq(entryCheckSessions.id, row.id));

    const exhausted = result === "inconclusive" && retryIndex >= policy.maxInconclusiveRetriesPerOpportunity;
    return reply.code(201).send({
      attempt: { attemptKey: inserted.attemptKey, result: inserted.result, retryIndex: inserted.retryIndex },
      opportunityExhausted: exhausted,
      position: total[0]?.count ?? 0,
    });
  });

  const transition = (from: string[], to: string) =>
    async (request: any, reply: any) => {
      const row = await loadSession(request, reply, db);
      if (!row) return;
      if (!from.includes(row.status)) {
        return reply.code(409).send({ error: `cannot move a '${row.status}' session to '${to}'` });
      }
      const [updated] = await db
        .update(entryCheckSessions)
        .set({ status: to, updatedAt: new Date() } as any)
        .where(eq(entryCheckSessions.id, row.id))
        .returning();
      return reply.send({ session: publicSession(updated) });
    };

  app.post(`${base}/:sessionId/pause`, transition(["active", "access_setup"], "paused"));
  app.post(`${base}/:sessionId/resume`, transition(["paused"], "active"));
  app.post(`${base}/:sessionId/skip`, transition([...OPEN_STATUSES], "skipped"));

  app.post(`${base}/:sessionId/complete`, async (request, reply) => {
    const row = await loadSession(request, reply, db);
    if (!row) return;
    if (["completed", "unavailable"].includes(row.status)) {
      const evidence = await db
        .select()
        .from(entryCheckEvidence)
        .where(eq(entryCheckEvidence.sessionId, row.id));
      return reply.send({ session: publicSession(row), evidence });
    }
    if (!["active", "paused", "skipped", "access_setup", "offered"].includes(row.status)) {
      return reply.code(409).send({ error: `cannot complete a '${row.status}' session` });
    }

    const policy = entryCheckPolicyFor(row.domain);
    const attempts = await db
      .select()
      .from(entryCheckAttempts)
      .where(eq(entryCheckAttempts.sessionId, row.id));

    const evidenceRows = (policy?.constructs ?? []).map((c) => {
      const mine = attempts.filter((a: any) => a.constructId === c.constructId);
      const valid = mine.filter((a: any) => a.result === "valid");
      const correct = valid.filter((a: any) => a.scoreCorrect === true);
      const assessed = c.qualified && valid.length > 0;
      return {
        sessionId: row.id,
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        domain: row.domain,
        constructId: c.constructId,
        evidenceClass: assessed ? "provisional" : "not_assessed",
        validCount: valid.length,
        correctCount: assessed ? correct.length : 0,
        policyVersion: row.policyVersion,
      };
    });
    if (evidenceRows.length > 0) {
      await db.insert(entryCheckEvidence).values(evidenceRows as any).onConflictDoNothing();
    }
    const finalStatus = row.status === "skipped" ? "skipped" : "completed";
    const [updated] = await db
      .update(entryCheckSessions)
      .set({ status: finalStatus, completedAt: new Date(), updatedAt: new Date() } as any)
      .where(eq(entryCheckSessions.id, row.id))
      .returning();
    const evidence = await db
      .select()
      .from(entryCheckEvidence)
      .where(eq(entryCheckEvidence.sessionId, row.id));
    return reply.send({ session: publicSession(updated), evidence });
  });
}
