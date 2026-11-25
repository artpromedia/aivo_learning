/**
 * D01 bounded entry check routes (design handoff §15/§16, briefs P2/P2b).
 *
 *   POST /api/learning/learners/:learnerId/entry-check
 *       offer a check for {domain, conceptId?}: the registered policy for
 *       that domain (+ concept) yields an 'offered' session; no policy, or a
 *       draft item bank the content policy does not allow, answers
 *       {status:'unavailable', reason}. A second offer returns the existing
 *       open session (partial unique index on open status per concept).
 *   GET  /api/learning/learners/:learnerId/entry-check/:sessionId
 *       session + attempt ledger + currentTask (the server-owned projection
 *       of the next task — answer keys never leave the server) + progress.
 *   PATCH .../entry-check/:sessionId/access-check
 *       {audio:'ok'|'failed'|'declined', calibratedLatencyMs?} — the SERVER
 *       decides taskSet (ok→auditory, failed/declined→visual) and
 *       accessBarriers (['audio_unavailable'] on failed/declined) and stores
 *       the measured latency for later scoring.
 *   POST .../entry-check/:sessionId/attempts
 *       timing  {attemptKey, taskId, tapOffsetsMs[], deviceLatencyMs?}
 *               — scored against the session's calibrated latency (attempt
 *               override allowed); missing calibration on an auditory
 *               timing task => inconclusive.
 *       choice  {attemptKey, taskId, choiceId} — scored against the
 *               server-side key by the POLICY's bank: valid +
 *               correct/incorrect; a concept check's "unsure" option is a
 *               valid response recorded as not-yet-known (score null),
 *               never a miss; missing or unknown choiceId => 400.
 *       {playbackFailed:true} => access_barrier. Idempotent on
 *       (session, attempt_key): a replay returns the stored row.
 *   POST .../entry-check/:sessionId/pause | /resume | /skip | /complete
 *       complete writes entry_check_evidence per construct — provisional
 *       when >=1 valid attempt on a qualified construct, not_assessed
 *       otherwise (pitch_discrimination is never served in v1).
 *
 * Every route is learner-scoped via requireLearnerAccess — the same helper
 * the lesson-shell pause/answer routes use.
 *
 * Discovery release (owner decision: no learning before discovery is
 * complete). The entry check is a concept-level check the lesson shell
 * consults before teaching a concept — not part of discovery (discovery is
 * assessment-svc's discovery player, and discovery's own deferrals serve an
 * entry LEVEL, not this check). So the offer, the session read (it serves
 * the next task), the access check, attempts, resume and complete answer a
 * managed learner whose discovery is not approved 409
 * { error: "discovery_review_required", state: "missing_brain" } right after
 * authorization — no session, task, attempt, score or evidence. Pause and
 * skip (stopping a check) stay open.
 */
import { FastifyInstance } from "fastify";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { entryCheckAttempts, entryCheckEvidence, entryCheckSessions } from "@aivo/db";
import { requireLearnerAccess } from "../lib/tenant.js";
import { holdUntilDiscoveryReleased } from "../services/discovery-release.js";
import { emitLessonAudit } from "../lib/audit.js";
import {
  entryCheckPolicyFor,
  scoreRhythmTiming,
  type EntryCheckPolicy,
  type EntryCheckTask,
} from "../services/entry-check/policy.js";
import { conceptCatalogEntry, draftContentDecision, resolveEffectiveConceptBundle } from "../services/concepts/registry.js";

const OPEN_STATUSES = ["offered", "access_setup", "active", "paused"] as const;

function publicSession(row: any) {
  return {
    id: row.id,
    learnerId: row.learnerId,
    domain: row.domain,
    conceptId: row.conceptId ?? null,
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

/** Client projection of a task — NEVER carries an answer key. */
function projectTask(task: EntryCheckTask | undefined) {
  if (!task) return null;
  if (task.kind === "timing") {
    return { taskId: task.taskId, kind: "timing", modality: task.modality, bpm: task.bpm, leadInBeats: task.leadInBeats, tapBeats: task.tapBeats };
  }
  if (task.kind === "concept_choice") {
    return { taskId: task.taskId, kind: "concept_choice", modality: task.modality, prompt: task.prompt, options: task.options, unsureOptionId: task.unsureOptionId };
  }
  return { taskId: task.taskId, kind: "choice", modality: task.modality, pulse: task.pulse, options: task.options };
}

/** The registered policy a session row was offered under. */
function policyForRow(row: any): EntryCheckPolicy | null {
  return entryCheckPolicyFor(row.domain, row.conceptId ?? null);
}

/** Progress + next-task block attached to every read/mutation response. */
async function progressFor(db: any, row: any) {
  const rowPolicy = policyForRow(row);
  const seq = row.taskSet && rowPolicy ? rowPolicy.bank.sequence(row.taskSet) : [];
  const attempts = await db
    .select({ taskId: entryCheckAttempts.taskId, result: entryCheckAttempts.result })
    .from(entryCheckAttempts)
    .where(eq(entryCheckAttempts.sessionId, row.id));
  const scored = new Set(attempts.filter((a: any) => a.result === "valid").map((a: any) => a.taskId)).size;
  const policy = rowPolicy;
  // A task stays CURRENT while its latest result is inconclusive and retries
  // remain: the opportunity advances only on a definitive result (valid or
  // access_barrier) or when the inconclusive retry budget is exhausted.
  const attemptCount = (taskId: string) => attempts.filter((a: any) => a.taskId === taskId).length;
  const resolved = (taskId: string) =>
    attempts.some((a: any) => a.taskId === taskId && a.result !== "inconclusive") ||
    (policy != null && attemptCount(taskId) > policy.maxInconclusiveRetriesPerOpportunity);
  const currentTask = seq.find((t) => !resolved(t.taskId)) ?? null;
  const retriesUsed = currentTask ? attemptCount(currentTask.taskId) : 0;
  // Progress is the RESOLVED-opportunity index, not the attempt-row count:
  // inconclusive retries stay inside the same opportunity, so "Activity n of
  // up to {bound}" counts opportunities, never attempt rows.
  const resolvedOpportunities = seq.filter((t) => resolved(t.taskId)).length;
  const position = Math.min(resolvedOpportunities + 1, row.bound);
  return {
    scoredCount: scored,
    bound: row.bound,
    position,
    resolvedOpportunities,
    attemptCount: attempts.length,
    inconclusiveRetriesLeft: currentTask && policy
      ? Math.max(0, policy.maxInconclusiveRetriesPerOpportunity + 1 - retriesUsed)
      : null,
    currentTask: projectTask(currentTask ?? undefined),
  };
}

async function sessionEnvelope(db: any, row: any) {
  const attempts = await db
    .select({
      taskId: entryCheckAttempts.taskId,
      constructId: entryCheckAttempts.constructId,
      modality: entryCheckAttempts.modality,
      result: entryCheckAttempts.result,
      retryIndex: entryCheckAttempts.retryIndex,
      createdAt: entryCheckAttempts.createdAt,
    })
    .from(entryCheckAttempts)
    .where(eq(entryCheckAttempts.sessionId, row.id));
  const evidence = await db
    .select()
    .from(entryCheckEvidence)
    .where(eq(entryCheckEvidence.sessionId, row.id));
  return { session: publicSession(row), attempts, evidence, ...(await progressFor(db, row)) };
}

export function registerEntryCheckRoutes(app: FastifyInstance, db: any) {
  const base = "/api/learning/learners/:learnerId/entry-check";

  app.post(base, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
    if (!access) return;
    // Discovery release, before the offer (and the replay of an open session).
    if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, learnerId)) return;
    const { domain, conceptId: rawConceptId } = (request.body ?? {}) as { domain: string; conceptId?: unknown };
    if (!domain) return reply.code(400).send({ error: "domain is required" });
    if (rawConceptId != null && typeof rawConceptId !== "string") {
      return reply.code(400).send({ error: "conceptId must be a string" });
    }
    const conceptId = typeof rawConceptId === "string" && rawConceptId ? rawConceptId : null;

    const policy = entryCheckPolicyFor(domain, conceptId);
    if (!policy) {
      return reply.send({
        status: "unavailable",
        reason: conceptId
          ? `no entry-check policy for concept '${conceptId}' in domain '${domain}'`
          : `no entry-check policy for domain '${domain}'`,
      });
    }
    // A draft item bank serves only where the content policy allows it
    // (fail closed): unreviewed items never reach a learner by default.
    let effectiveStatus = policy.contentReviewStatus;
    if (effectiveStatus !== "reviewed" && conceptId) {
      const cat = conceptCatalogEntry(conceptId);
      if (cat?.bundle) {
        const eff = await resolveEffectiveConceptBundle(db, cat.bundle);
        if (eff.reviewStatus === "reviewed") effectiveStatus = "reviewed";
      }
    }
    if (effectiveStatus !== "reviewed" && !draftContentDecision({ reviewStatus: effectiveStatus }).serve) {
      return reply.send({ status: "unavailable", reason: "content_pending_review", policyVersion: policy.version });
    }

    const openFor = and(
      eq(entryCheckSessions.tenantId, access.tenantId),
      eq(entryCheckSessions.learnerId, learnerId),
      eq(entryCheckSessions.domain, domain),
      conceptId ? eq(entryCheckSessions.conceptId, conceptId) : isNull(entryCheckSessions.conceptId),
      inArray(entryCheckSessions.status, [...OPEN_STATUSES]),
    );
    const [existing] = await db
      .select()
      .from(entryCheckSessions)
      .where(openFor)
      .limit(1);
    if (existing) {
      return reply.send({ session: publicSession(existing), ...(await progressFor(db, existing)) });
    }

    const auth = (request as any).auth;
    const [row] = await db
      .insert(entryCheckSessions)
      .values({
        tenantId: access.tenantId,
        learnerId,
        domain,
        conceptId,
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
        .where(openFor)
        .limit(1);
      return reply.send({ session: publicSession(again), ...(await progressFor(db, again)) });
    }
    return reply.code(201).send({ session: publicSession(row), ...(await progressFor(db, row)) });
  });

  const loadSession = async (request: any, reply: any, db: any, opts: { discoveryGate?: boolean } = {}) => {
    const { learnerId, sessionId } = request.params as { learnerId: string; sessionId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId, request.method === "GET" ? "read" : "write");
    if (!access) return null;
    if (opts.discoveryGate && (await holdUntilDiscoveryReleased(db, reply, access.tenantId, learnerId))) return null;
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
    const row = await loadSession(request, reply, db, { discoveryGate: true });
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
    // Durable evidence is an adult-facing fact once written (provisional
    // class + counts + stable id — never per-attempt correctness).
    const evidence = await db
      .select()
      .from(entryCheckEvidence)
      .where(eq(entryCheckEvidence.sessionId, row.id));
    return reply.send({ session: publicSession(row), attempts, evidence, ...(await progressFor(db, row)) });
  });

  app.patch(`${base}/:sessionId/access-check`, async (request, reply) => {
    const row = await loadSession(request, reply, db, { discoveryGate: true });
    if (!row) return;
    const { audio, calibratedLatencyMs } = request.body as { audio: string; calibratedLatencyMs?: number };
    if (!audio || !["ok", "failed", "declined"].includes(audio)) {
      return reply.code(400).send({ error: "audio must be 'ok', 'failed' or 'declined'" });
    }
    if (!["offered", "access_setup", "active", "paused"].includes(row.status)) {
      return reply.code(409).send({ error: `cannot run access check on a '${row.status}' session` });
    }
    // The SERVER decides the task set and barriers — the client only
    // reports the audio outcome and its measured latency.
    const taskSet = audio === "ok" ? "auditory" : "visual";
    const accessBarriers = audio === "ok" ? [] : ["audio_unavailable"];
    const [updated] = await db
      .update(entryCheckSessions)
      .set({
        taskSet,
        accessBarriers,
        calibratedLatencyMs: audio === "ok" ? calibratedLatencyMs ?? null : null,
        status: "active",
        updatedAt: new Date(),
      } as any)
      .where(eq(entryCheckSessions.id, row.id))
      .returning();
    await emitLessonAudit({ db, request, eventType: "ENTRY_CHECK_ACCESS_CHECK", tenantId: row.tenantId, learnerId: row.learnerId, sessionId: row.id, details: { audio, taskSet } });
    return reply.send({ session: publicSession(updated), ...(await progressFor(db, updated)) });
  });

  app.post(`${base}/:sessionId/attempts`, async (request, reply) => {
    const row = await loadSession(request, reply, db, { discoveryGate: true });
    if (!row) return;
    if (row.status !== "active") {
      return reply.code(409).send({ error: `cannot record an attempt on a '${row.status}' session` });
    }
    const body = request.body as {
      attemptKey: string;
      taskId: string;
      tapOffsetsMs?: number[];
      deviceLatencyMs?: number | null;
      choiceId?: string;
      playbackFailed?: boolean;
    };
    if (!body.attemptKey || !body.taskId) {
      return reply.code(400).send({ error: "attemptKey and taskId are required" });
    }
    const policy = policyForRow(row);
    if (!policy) return reply.code(409).send({ error: "session domain has no registered policy" });
    const seq = policy.bank.sequence(row.taskSet ?? "visual");
    const task = seq.find((t) => t.taskId === body.taskId);
    if (!task) return reply.code(422).send({ error: `task '${body.taskId}' is not in the ${policy.version} ${row.taskSet} sequence` });

    // Idempotency: the unique (session, attempt_key) row wins — a replay
    // returns the stored verdict and never double-counts.
    const [existing] = await db
      .select()
      .from(entryCheckAttempts)
      .where(and(eq(entryCheckAttempts.sessionId, row.id), eq(entryCheckAttempts.attemptKey, body.attemptKey)))
      .limit(1);
    if (existing) {
      return reply.send({ attempt: { attemptKey: existing.attemptKey, result: existing.result, retryIndex: existing.retryIndex }, replayed: true, ...(await progressFor(db, row)) });
    }

    // Retry cap per opportunity (retries = attempts already recorded on
    // this task): beyond the policy bound the opportunity is exhausted.
    const prior = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(entryCheckAttempts)
      .where(and(eq(entryCheckAttempts.sessionId, row.id), eq(entryCheckAttempts.taskId, body.taskId)));
    const retryIndex = prior[0]?.count ?? 0;
    if (retryIndex > policy.maxInconclusiveRetriesPerOpportunity) {
      return reply.code(409).send({ error: "opportunity exhausted", opportunityExhausted: true, ...(await progressFor(db, row)) });
    }

    let result: "valid" | "inconclusive" | "access_barrier";
    let scoreCorrect: boolean | null = null;
    let latencyUsed: number | null = null;
    if (body.playbackFailed) {
      result = "access_barrier";
    } else if (task.kind === "timing") {
      // Server applies the session's calibrated latency; an explicit
      // attempt override is honoured. Auditory timing without calibration
      // is inconclusive (spec).
      const latency = body.deviceLatencyMs ?? row.calibratedLatencyMs;
      latencyUsed = latency ?? null;
      if (task.modality === "auditory" && latency == null) {
        result = "inconclusive";
      } else {
        const scored = scoreRhythmTiming(body.tapOffsetsMs ?? [], latency ?? null);
        if (scored === null) result = "inconclusive";
        else {
          result = "valid";
          scoreCorrect = scored;
        }
      }
    } else {
      // Choice: scored against the POLICY's server-side key. Missing/unknown
      // choiceId is a client error, never a silent 'valid'; a concept
      // check's "not sure yet" is valid and recorded with no score.
      const scored = typeof body.choiceId === "string" ? policy.bank.scoreChoice(body.taskId, body.choiceId) : undefined;
      if (scored === undefined) {
        return reply.code(400).send({ error: "choiceId must be one of the task's option ids" });
      }
      result = "valid";
      scoreCorrect = scored;
    }

    const constructId = policy.bank.constructFor(body.taskId)!;
    const opportunityIndex = seq.indexOf(task);
    const [inserted] = await db
      .insert(entryCheckAttempts)
      .values({
        sessionId: row.id,
        attemptKey: body.attemptKey,
        opportunityIndex,
        constructId,
        taskId: body.taskId,
        modality: task.modality,
        result,
        scoreCorrect,
        deviceLatencyMs: latencyUsed,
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
      return reply.send({ attempt: { attemptKey: won.attemptKey, result: won.result, retryIndex: won.retryIndex }, replayed: true, ...(await progressFor(db, row)) });
    }

    const total = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(entryCheckAttempts)
      .where(eq(entryCheckAttempts.sessionId, row.id));
    const [updated] = await db
      .update(entryCheckSessions)
      .set({ position: total[0]?.count ?? 0, updatedAt: new Date() } as any)
      .where(eq(entryCheckSessions.id, row.id))
      .returning();

    await emitLessonAudit({ db, request, eventType: "ENTRY_CHECK_ATTEMPT_RECORDED", tenantId: row.tenantId, learnerId: row.learnerId, sessionId: row.id, details: { attemptKey: inserted.attemptKey, result: inserted.result, retryIndex: inserted.retryIndex } });
    const exhausted = result === "inconclusive" && retryIndex >= policy.maxInconclusiveRetriesPerOpportunity;
    return reply.code(201).send({
      attempt: { attemptKey: inserted.attemptKey, result: inserted.result, retryIndex: inserted.retryIndex },
      opportunityExhausted: exhausted,
      ...(await progressFor(db, updated)),
    });
  });

  // Session-state transitions — explicit handlers so every mutation's audit
  // event is visible to the audit-trail gate (a shared factory hid it).
  const transitionTo = async (request: any, reply: any, from: string[], to: string, eventType: "ENTRY_CHECK_PAUSED" | "ENTRY_CHECK_RESUMED" | "ENTRY_CHECK_SKIPPED") => {
    // Discovery release: a resume re-opens the check; pause and skip stop it.
    const row = await loadSession(request, reply, db, { discoveryGate: to === "active" });
    if (!row) return;
    if (!from.includes(row.status)) {
      return reply.code(409).send({ error: `cannot move a '${row.status}' session to '${to}'` });
    }
    const [updated] = await db
      .update(entryCheckSessions)
      .set({ status: to, updatedAt: new Date() } as any)
      .where(eq(entryCheckSessions.id, row.id))
      .returning();
    await emitLessonAudit({ db, request, eventType, tenantId: row.tenantId, learnerId: row.learnerId, sessionId: row.id, details: { from: row.status, to } });
    // Same envelope as GET: the client replaces state wholesale, so a
    // transition that omitted attempts would blank them out.
    return reply.send(await sessionEnvelope(db, updated));
  };

  app.post(`${base}/:sessionId/pause`, async (request, reply) => {
    return transitionTo(request, reply, ["active", "access_setup"], "paused", "ENTRY_CHECK_PAUSED");
  });
  app.post(`${base}/:sessionId/resume`, async (request, reply) => {
    return transitionTo(request, reply, ["paused"], "active", "ENTRY_CHECK_RESUMED");
  });
  app.post(`${base}/:sessionId/skip`, async (request, reply) => {
    return transitionTo(request, reply, [...OPEN_STATUSES], "skipped", "ENTRY_CHECK_SKIPPED");
  });

  app.post(`${base}/:sessionId/complete`, async (request, reply) => {
    const row = await loadSession(request, reply, db, { discoveryGate: true });
    if (!row) return;
    if (["completed", "unavailable"].includes(row.status)) {
      const evidence = await db
        .select()
        .from(entryCheckEvidence)
        .where(eq(entryCheckEvidence.sessionId, row.id));
      return reply.send({ session: publicSession(row), evidence, ...(await progressFor(db, row)) });
    }

    const policy = policyForRow(row);
    const attempts = await db
      .select()
      .from(entryCheckAttempts)
      .where(eq(entryCheckAttempts.sessionId, row.id));

    const audioFailed = (row.accessBarriers ?? []).includes("audio_unavailable");
    const evidenceRows = (policy?.constructs ?? []).map((c) => {
      const mine = attempts.filter((a: any) => a.constructId === c.constructId);
      const valid = mine.filter((a: any) => a.result === "valid");
      const correct = valid.filter((a: any) => a.scoreCorrect === true);
      const assessed = c.qualified && valid.length > 0;
      // Why a construct ended not_assessed — an honest reason, never a
      // fabricated measurement.
      const notAssessedReason = assessed
        ? null
        : !c.qualified
          ? audioFailed && c.constructId === "pitch_discrimination" ? "access_barrier" : "not_qualified"
          : mine.some((a: any) => a.result === "access_barrier") ? "access_barrier" : "no_valid_attempts";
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
    await emitLessonAudit({ db, request, eventType: "ENTRY_CHECK_COMPLETED", tenantId: row.tenantId, learnerId: row.learnerId, sessionId: row.id, details: { finalStatus, evidenceCount: evidence.length } });
    return reply.send({ session: publicSession(updated), evidence, ...(await progressFor(db, updated)) });
  });
}
