import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import {
  initialStepState,
  nextStep,
} from "../services/homework-step-engine.js";
import {
  adaptHomeworkForProfile,
  type HomeworkProfile,
} from "../services/homework-profile-adapter.js";
import { observeFocus, type FocusSignals } from "../services/focus-monitor.js";
import { recommendSelfRegulationPrompt } from "../services/self-regulation-recommender.js";
import { emitHomeworkAudit } from "../lib/audit.js";
import { requireLearnerAccess } from "../lib/learner-access.js";
import {
  findOpenCompanionSession,
  listHomeworkSessionStates,
  loadHomeworkSessionState,
  persistHomeworkSessionStart,
  persistCompletedHomeworkSession,
  persistHomeworkSessionState,
  type HomeworkSessionRecord,
} from "../lib/session-store.js";
import {
  defaultHomeworkEventPublisher,
  summarizeCompletedSession,
  type HomeworkEventPublisher,
} from "../lib/homework-events.js";
import {
  answerSchema,
  createHomeworkSessionSchema,
  focusCheckSchema,
  recentHomeworkSessionsSchema,
  sessionOnlySchema,
} from "./schemas.js";
import { homeworkRouteLog } from "../lib/route-log.js";
import {
  applyHomeworkHelperGate,
  homeworkHelperGateFor,
  isServiceCaller,
  type HomeworkHelperGate,
  type HomeworkHelperUsageView,
} from "../lib/homework-helper.js";

const SESSIONS = new Map<string, HomeworkSessionRecord>();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Classroom Sync (ADR 0044): resolve + authorize an external classwork item
 * as this learner's companion-session source. Requires a live (non-tombstoned)
 * learner assignment row — an item another learner was assigned is a 404,
 * never a leak. Returns the provenance block persisted on the session.
 *
 * D04: the two failure shapes are DIFFERENT states for the learner —
 * "not_found" (never theirs / never existed → 404) vs "unavailable" (it WAS
 * their assignment, the source withdrew or excluded it → 422, so the client
 * can say "not your fault" and honestly offer general practice instead).
 */
type SourceResolution =
  | { ok: true; context: NonNullable<HomeworkSessionRecord["sourceContext"]> }
  | { ok: false; reason: "not_found" | "unavailable" };

async function resolveSourceContext(
  db: any,
  learnerId: string,
  sourceItemId: string,
): Promise<SourceResolution> {
  const {
    externalClassworkItems,
    externalContentAlignments,
    externalCourses,
    externalLearnerAssignments,
  } = await import("@aivo/db");
  const { and, eq, isNull } = await import("drizzle-orm");
  const [assignment] = await db
    .select()
    .from(externalLearnerAssignments)
    .where(
      and(
        eq(externalLearnerAssignments.classworkItemId, sourceItemId),
        eq(externalLearnerAssignments.learnerId, learnerId),
        isNull(externalLearnerAssignments.deletedAt),
      ),
    )
    .limit(1);
  if (!assignment) return { ok: false, reason: "not_found" };
  const [row] = await db
    .select({
      item: externalClassworkItems,
      course: externalCourses,
      alignment: externalContentAlignments,
    })
    .from(externalClassworkItems)
    .innerJoin(externalCourses, eq(externalClassworkItems.externalCourseId, externalCourses.id))
    .leftJoin(externalContentAlignments, eq(externalContentAlignments.classworkItemId, externalClassworkItems.id))
    .where(eq(externalClassworkItems.id, sourceItemId))
    .limit(1);
  if (!row) return { ok: false, reason: "not_found" };
  // R09: one eligibility policy at the session-creation boundary, matching
  // the feed. A withdrawn/unpublished item, tombstoned course, or a
  // future-dated availability window is not practicable — a bookmark or a
  // direct session launch must not out-see the eligible feed.
  if (row.item.deletedAt || row.course.deletedAt) return { ok: false, reason: "unavailable" };
  if (String(row.item.sourceState) === "DELETED" || String(row.item.sourceState) === "DRAFT") {
    return { ok: false, reason: "unavailable" };
  }
  if (row.item.availableAt && new Date(row.item.availableAt).getTime() > Date.now()) {
    return { ok: false, reason: "unavailable" };
  }
  // Eligibility follows the alignment's machine state (2026-09 automatic
  // model); rows without one (pre-0270) fall back to the legacy review
  // decision. Excluded/withdrawn/superseded items are not practicable —
  // they must not fall through to supplemental practice by default.
  const reviewStatus = String(row.alignment?.reviewStatus ?? "");
  const machineState =
    row.alignment?.machineState != null
      ? String(row.alignment.machineState)
      : reviewStatus === "APPROVED" || reviewStatus === "EDITED"
        ? "ALIGNED"
        : reviewStatus === "REJECTED" || reviewStatus === "IGNORED"
          ? "EXCLUDED"
          : "UNRESOLVED";
  if (machineState === "EXCLUDED" || machineState === "UNAVAILABLE" || machineState === "SUPERSEDED") {
    return { ok: false, reason: "unavailable" };
  }
  const authoritative = machineState === "ALIGNED";
  return {
    ok: true,
    context: {
      itemId: String(row.item.id),
      provider: String(row.item.provider),
      connectionId: String(row.item.connectionId),
      externalCourseId: String(row.course.externalId),
      externalItemId: String(row.item.externalId),
      title: String(row.item.title),
      description: row.item.description ? String(row.item.description) : null,
      courseName: row.course.name ? String(row.course.name) : null,
      itemKind: String(row.item.itemKind),
      alternateUrl: row.item.alternateUrl ? String(row.item.alternateUrl) : null,
      dueAt: assignment.dueAt
        ? new Date(assignment.dueAt).toISOString()
        : row.item.dueAt
          ? new Date(row.item.dueAt).toISOString()
          : null,
      sourceUpdatedAt: row.item.sourceUpdatedAt ? new Date(row.item.sourceUpdatedAt).toISOString() : null,
      contentFingerprint: row.item.contentFingerprint ? String(row.item.contentFingerprint) : null,
      alignmentId: row.alignment ? String(row.alignment.id) : null,
      // R08: the alignment's validated subject — what the tutor start should
      // route on, never topic text.
      subject: row.alignment?.subject ? String(row.alignment.subject) : null,
      curriculumVersionId: row.alignment?.curriculumVersionId ? String(row.alignment.curriculumVersionId) : null,
      unitId: row.alignment?.unitId ? String(row.alignment.unitId) : null,
      objectiveIds: Array.isArray(row.alignment?.objectiveIds) ? row.alignment.objectiveIds.map(String) : [],
      standardIds: Array.isArray(row.alignment?.standardIds) ? row.alignment.standardIds.map(String) : [],
      reviewStatus: row.alignment ? String(row.alignment.reviewStatus) : null,
      mode: authoritative ? "authoritative" : "supplemental",
      selectionReason: authoritative ? "approved_external_item" : "supplemental_external_item",
    },
  };
}

/** Companion start = the feed entry moves to SELECTED (AIVO-side state only). */
async function markQueueEntrySelected(db: any, learnerId: string, itemId: string): Promise<void> {
  const { learnerInstructionalQueue } = await import("@aivo/db");
  const { and, eq, inArray } = await import("drizzle-orm");
  await db
    .update(learnerInstructionalQueue)
    .set({ state: "SELECTED", selectedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(learnerInstructionalQueue.learnerId, learnerId),
        eq(learnerInstructionalQueue.itemKey, itemId),
        // R09: a SUPERSEDED (or already COMPLETED) entry stays that way — a
        // bookmark/race must not resurrect a withdrawn feed row.
        inArray(learnerInstructionalQueue.state, ["ACTIVE", "SELECTED"]),
      ),
    );
}

async function requireSession(
  id: string,
  db: any | null | undefined,
): Promise<HomeworkSessionRecord> {
  const session = SESSIONS.get(id) ?? (await loadHomeworkSessionState(db, id));
  if (!session) {
    const error = new Error(`Homework session not found: ${id}`);
    (error as Error & { status?: number }).status = 404;
    throw error;
  }
  SESSIONS.set(id, session);
  return session;
}

function parseRationalValue(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, "");
  if (/^[+-]?\d+(?:\.\d+)?$/.test(cleaned)) {
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  const frac = cleaned.match(/^([+-]?\d+)\s*\/\s*([+-]?\d+)$/);
  if (frac) {
    const num = Number(frac[1]);
    const den = Number(frac[2]);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return num / den;
    }
  }
  return null;
}

function answersEquivalent(learnerAnswer: string, expectedAnswer: string): boolean {
  const normA = learnerAnswer.trim().replace(/\s+/g, " ").toLowerCase();
  const normB = expectedAnswer.trim().replace(/\s+/g, " ").toLowerCase();
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  const numA = parseRationalValue(normA);
  const numB = parseRationalValue(normB);
  if (numA !== null && numB !== null) {
    return Math.abs(numA - numB) < 1e-9;
  }
  return false;
}

export function registerHomeworkSessionRoutes(
  app: FastifyInstance,
  db: any | null | undefined = null,
  // Pluggable event publisher (mirrors how uploads.ts injects its OCR provider).
  // Defaults to the network-free in-memory publisher; prod injects a NATS-backed
  // one that publishes to aivo.events.homework.session.completed.
  eventPublisher: HomeworkEventPublisher = defaultHomeworkEventPublisher,
  // Homework Helper gate: the learner's plan and monthly allowance. The real
  // gate over `db` unless a caller injects one (hermetic tests).
  helperGate: HomeworkHelperGate = homeworkHelperGateFor(db),
): void {
  app.post<{
    Body: {
      learnerId: string;
      // tenantId is read from the authenticated caller, NOT trusted from the
      // body. Kept here only so existing clients can keep sending it without a
      // 400 — it is ignored.
      tenantId?: string;
      subject: string;
      topic?: string;
      profile?: HomeworkProfile;
      /**
       * Classroom Sync (ADR 0044): external classwork item row id to start
       * an AIVO companion session for. The learner must actually be
       * assigned the item; its provenance is persisted as sourceContext.
       */
      sourceItemId?: string;
      /** IX04: the tutor this homework help runs with (LMS activity `tutor:<slug>`). */
      tutorSlug?: string;
      /** IX04: the LMS assignment this session was started from (provenance). */
      lmsAssignmentId?: string;
    };
  }>("/api/homework-sessions", { schema: createHomeworkSessionSchema }, async (request, reply) => {
    const body = request.body;
    if (!body?.learnerId || !body?.subject) {
      return reply.code(400).send({ error: "learnerId, subject are required" });
    }
    // Caller must own (or teach/care for) this learner; tenantId comes from
    // the resolved learner row so a body.tenantId spoof is irrelevant.
    const ownership = await requireLearnerAccess(db, request, reply, body.learnerId);
    if (!ownership) return;

    // Companion mode: resolve + authorize the external source item BEFORE
    // creating anything, so a bad reference fails clean.
    let sourceContext: HomeworkSessionRecord["sourceContext"];
    if (body.sourceItemId) {
      if (!db) return reply.code(503).send({ error: "Companion sessions require a database" });
      const resolved = await resolveSourceContext(db, ownership.learnerId, body.sourceItemId);
      if (!resolved.ok) {
        // D04: a withdrawn/excluded source is 422 source_unavailable — a
        // different learner-facing state than "not yours" (404); the client
        // says so calmly and offers honestly-labeled general practice.
        if (resolved.reason === "unavailable") {
          return reply.code(422).send({ error: "source_unavailable" });
        }
        return reply.code(404).send({ error: "Classwork item not found for this learner" });
      }
      sourceContext = resolved.context;
    }

    // Homework Helper gate (read-only): a learner whose plan has no Homework
    // Helper, or whose month is used, is told so before anything is created.
    const gated = !isServiceCaller(request);
    const helperScope = { db, learnerId: ownership.learnerId, tenantId: ownership.tenantId };
    if (gated && !applyHomeworkHelperGate(reply, await helperGate.check(helperScope))) return;
    const helperSurface = sourceContext ? ("companion_classwork" as const) : ("tutor_homework" as const);

    // B09: one canonical companion session per (learner, source item) — a
    // second tap/retry resumes the open session instead of orphaning the
    // first and double-reserving usage.
    if (sourceContext && db) {
      const existing = await findOpenCompanionSession(
        db,
        ownership.learnerId,
        sourceContext.itemId,
      ).catch(() => null);
      if (existing) {
        // Resuming is help too: reopen the meter before handing it back.
        const resumedHelper = gated
          ? applyHomeworkHelperGate(
              reply,
              await helperGate.open({ ...helperScope, homeworkSessionId: existing.id, surface: helperSurface }),
              { sessionId: existing.id },
            )
          : { usage: undefined, exhausted: false };
        if (!resumedHelper) return;
        SESSIONS.set(existing.id, existing);
        return reply.code(200).send({
          ...existing,
          resumed: true,
          ...(resumedHelper.usage ? { homeworkHelper: resumedHelper.usage } : {}),
        });
      }
    }

    // B09: a companion session must be prepared from the item's ACTUAL
    // authorized text — empty problem arrays were persisted as ready
    // homework before. Unsupported material (no extractable text, e.g. the
    // content lives in an attachment) is a specific recoverable state, not
    // an empty workspace and not an unrelated photo-upload screen.
    // HW-1 step 3: rows are written in the shape every homework reader
    // understands — `number` + `original` (the web problem list and
    // tutor-svc read adapted/problem_text/original/text) — and keep `id` +
    // `prompt` for backwards compatibility. `adapted` is absent until the
    // single homework path adapts companion work (HW-2).
    let companionProblems: Array<{
      id: string;
      number: number;
      original: string;
      prompt: string;
      subject?: string;
    }> = [];
    if (sourceContext) {
      const { splitIntoProblems } = await import("../services/homework-ocr.js");
      companionProblems = splitIntoProblems(sourceContext.description ?? "")
        .filter((problem) => problem.prompt.trim().length >= 3)
        .map((problem, index) => ({
          id: problem.id,
          number: index + 1,
          original: problem.prompt,
          prompt: problem.prompt,
          ...(sourceContext!.subject ? { subject: sourceContext!.subject } : {}),
        }));
      if (companionProblems.length === 0) {
        return reply.code(422).send({
          error: "preparation_unavailable",
          reason: "no_extractable_content",
          message:
            "This assignment's content is not text Aivo can prepare practice from. Open it in your class app, or add a photo of the work to practice with Aivo.",
          title: sourceContext.title,
          alternateUrl: sourceContext.alternateUrl,
        });
      }
    }

    const adaptation = body.profile
      ? adaptHomeworkForProfile(body.subject, body.topic, body.profile)
      : undefined;

    // Persist to homework_assignments + homework_sessions when a DB
    // client is available so the practice session survives restart
    // and is queryable by sibling services. When no DB is wired (tests
    // / local dev), we use a fresh UUID and accept the in-memory-only
    // limitation. The server boot refuses production startup without
    // a database, so this path is only ever reached in test/dev.
    const persisted = await persistHomeworkSessionStart(db, request, {
      learnerId: ownership.learnerId,
      subject: body.subject,
      topic: body.topic,
      // R08: only a validated source alignment supplies a detected subject;
      // topic text never does, and absent detection stays null so the tutor
      // start falls back to the assignment's own subject.
      detectedSubject: sourceContext?.subject ? sourceContext.subject.toUpperCase() : null,
      extractedProblems: companionProblems,
      adaptedProblems: companionProblems,
    });
    if (!persisted && process.env.NODE_ENV === "production") {
      throw new Error("homework-svc failed to create a durable session");
    }
    const sessionId = persisted?.sessionId ?? randomUUID();

    const session: HomeworkSessionRecord = {
      id: sessionId,
      assignmentId: persisted?.assignmentId,
      learnerId: ownership.learnerId,
      tenantId: ownership.tenantId,
      subject: body.subject,
      topic: sourceContext ? sourceContext.title : body.topic,
      profile: body.profile,
      adaptation,
      stepState: initialStepState(),
      sourceContext,
      ...(typeof body.tutorSlug === "string" && /^[a-z0-9-]{1,64}$/.test(body.tutorSlug)
        ? { tutorSlug: body.tutorSlug }
        : {}),
      ...(typeof body.lmsAssignmentId === "string" && UUID_RE.test(body.lmsAssignmentId)
        ? { lmsAssignmentId: body.lmsAssignmentId }
        : {}),
      events: [],
      // B09: companion sessions carry the prepared problems; tutor-led
      // freeform practice still builds its set as the learner works.
      problems: companionProblems.map((problem) => ({ ...problem })),
    };
    SESSIONS.set(session.id, session);
    await persistHomeworkSessionState(db, session);
    // Open the Homework Helper meter for the new session. If it cannot be
    // opened the session is kept (a retry resumes it and opens the meter
    // then) and the learner is not served unmetered.
    const startedHelper = gated
      ? applyHomeworkHelperGate(
          reply,
          await helperGate.open({ ...helperScope, homeworkSessionId: session.id, surface: helperSurface }),
          { sessionId: session.id },
        )
      : { usage: undefined, exhausted: false };
    if (!startedHelper) return;
    if (sourceContext) {
      await markQueueEntrySelected(db, ownership.learnerId, sourceContext.itemId).catch(() => undefined);
    }
    await emitHomeworkAudit({
      request,
      eventType: "HOMEWORK_SESSION_STARTED",
      tenantId: ownership.tenantId,
      learnerId: ownership.learnerId,
      resourceId: session.id,
      details: {
        subject: body.subject,
        topic: body.topic,
        persisted: persisted !== undefined,
        ...(sourceContext
          ? {
              sourceItemId: sourceContext.itemId,
              sourceProvider: sourceContext.provider,
              sourceMode: sourceContext.mode,
            }
          : {}),
      },
    });
    return reply.code(201).send({
      ...session,
      ...(startedHelper.usage ? { homeworkHelper: startedHelper.usage } : {}),
    });
  });

  // HW-14: this advances one step on ANY authorized POST, with no learner
  // input. It serves the companion flow only. The live helper's steps
  // (tutor-svc lib/homework-step-plan.ts) complete only on the learner's own
  // attempt.
  app.post<{ Params: { id: string } }>(
    "/api/homework-sessions/:id/step",
    { schema: sessionOnlySchema },
    async (request, reply) => {
      try {
        const session = await requireSession(request.params.id, db);
        // Session ID possession is not authorization: the caller must be
        // allowed to act for the session's learner (same rule as /answer).
        const ownership = await requireLearnerAccess(db, request, reply, session.learnerId);
        if (!ownership) return;
        const wasComplete = session.stepState.currentStep === "complete";
        // Advancing a live session is active help: charge the interval since
        // the last action. A finished session is not charged again.
        if (!wasComplete && !isServiceCaller(request)) {
          const turn = applyHomeworkHelperGate(
            reply,
            await helperGate.chargeTurn({
              db,
              learnerId: ownership.learnerId,
              tenantId: ownership.tenantId,
              homeworkSessionId: session.id,
              surface: session.sourceContext ? "companion_classwork" : "tutor_homework",
            }),
            { sessionId: session.id },
          );
          if (!turn) return;
        }
        const next = nextStep(session.stepState);
        const stepEvent = { at: new Date().toISOString(), eventType: "step_advance" };
        if (!wasComplete && next.currentStep === "complete") {
          // IX04: stepping INTO `complete` finishes the session — its LMS
          // completion event commits with it (idempotent per session). The
          // cached record only reads complete once that transaction commits,
          // so a rolled-back completion is retried, never skipped.
          const completed = { ...session, stepState: next, events: [...session.events, stepEvent] };
          await persistCompletedHomeworkSession(db, completed, ownership);
          Object.assign(session, completed);
        } else {
          session.stepState = next;
          session.events.push(stepEvent);
          await persistHomeworkSessionState(db, session);
        }
        return reply.send({ stepState: session.stepState });
      } catch (error) {
        if ((error as { status?: number }).status === 404) {
          return reply.code(404).send({ error: "Not found" });
        }
        throw error;
      }
    },
  );

  // BH05 / B5 / HW13: Record learner work against a SERVED problem in this session.
  // Arbitrary client problemIds are rejected (422 unknown_problem), completed
  // sessions reject mutation (409 session_already_completed), and caller-supplied
  // `correct` / `skill` / `subject` fields never receive authoritative trust.
  app.post<{
    Params: { id: string };
    Body: {
      problemId: string;
      response?: string;
      prompt?: string;
      skill?: string;
      subject?: string;
      correct?: boolean;
    };
  }>("/api/homework-sessions/:id/answer", { schema: answerSchema }, async (request, reply) => {
    const body = request.body;
    const hasResponse = typeof body?.response === "string" && body.response.trim().length > 0;
    const hasAdvisoryCorrect = typeof body?.correct === "boolean";
    if (!body || typeof body.problemId !== "string" || (!hasResponse && !hasAdvisoryCorrect)) {
      return reply.code(400).send({ error: "problemId and either response or correct are required" });
    }
    let session: HomeworkSessionRecord;
    try {
      session = await requireSession(request.params.id, db);
    } catch (error) {
      if ((error as { status?: number }).status === 404) return reply.code(404).send({ error: "Not found" });
      throw error;
    }
    const ownership = await requireLearnerAccess(db, request, reply, session.learnerId);
    if (!ownership) return;

    if (session.stepState.currentStep === "complete") {
      return reply.code(409).send({
        error: "session_already_completed",
        code: "session_already_completed",
        message: "Completed homework sessions cannot accept new answers.",
      });
    }

    // An answer is active help: charge the interval since the last action
    // before it is checked. The answer that spends the last second of the
    // month is still checked; the next one is refused with the reset date.
    let answerHelper: { usage: HomeworkHelperUsageView | undefined; exhausted: boolean } = {
      usage: undefined,
      exhausted: false,
    };
    if (!isServiceCaller(request)) {
      const turn = applyHomeworkHelperGate(
        reply,
        await helperGate.chargeTurn({
          db,
          learnerId: ownership.learnerId,
          tenantId: ownership.tenantId,
          homeworkSessionId: session.id,
          surface: session.sourceContext ? "companion_classwork" : "tutor_homework",
        }),
        { sessionId: session.id },
      );
      if (!turn) return;
      answerHelper = turn;
    }

    const existing = session.problems.find((p) => p.id === body.problemId);
    if (!existing) {
      return reply.code(422).send({
        error: "unknown_problem",
        code: "unknown_problem",
        message: "Problem ID does not belong to this homework session.",
      });
    }

    existing.attempted = true;
    if (hasResponse) {
      const cleanResponse = body.response!.trim();
      existing.response = cleanResponse;
      if (typeof existing.expectedAnswer === "string" && existing.expectedAnswer.trim().length > 0) {
        const isMatch = answersEquivalent(cleanResponse, existing.expectedAnswer);
        existing.correct = isMatch;
        existing.serverVerified = true;
        existing.evidenceRole = existing.independentEvidenceEligible ? "independent_target" : "practice_only";
      } else {
        existing.correct = undefined;
        existing.serverVerified = false;
        existing.evidenceRole = "participation_only";
      }
    } else {
      // Legacy caller boolean: recorded strictly as advisory self-report, never verified correctness.
      existing.selfReportedCorrect = body.correct;
      existing.correct = undefined;
      existing.serverVerified = false;
      existing.evidenceRole = "participation_only";
    }

    session.events.push({ at: new Date().toISOString(), eventType: "answer_recorded" });
    await persistHomeworkSessionState(db, session);
    await emitHomeworkAudit({
      request,
      eventType: "HOMEWORK_ANSWER_RECORDED",
      tenantId: ownership.tenantId,
      learnerId: ownership.learnerId,
      resourceId: session.id,
      details: {
        problemId: existing.id,
        serverVerified: Boolean(existing.serverVerified),
        evidenceRole: existing.evidenceRole ?? "participation_only",
        skill: existing.skill ?? null,
      },
    });
    const problemsAttempted = session.problems.filter((p) => p.attempted).length;
    const problemsCorrect = session.problems.filter((p) => p.serverVerified === true && p.correct === true).length;
    return reply.send({
      recorded: true,
      serverVerified: Boolean(existing.serverVerified),
      correct: existing.serverVerified ? Boolean(existing.correct) : null,
      evidenceRole: existing.evidenceRole ?? "participation_only",
      problemsAttempted,
      problemsCorrect,
      // The monthly Homework Helper balance after this answer. `exhausted`
      // means this was the last action of the month: show `resetsAt`.
      ...(answerHelper.usage
        ? { homeworkHelper: { ...answerHelper.usage, exhausted: answerHelper.exhausted } }
        : {}),
    });
  });

  app.post<{
    Params: { id: string };
    Body: { signals: FocusSignals };
  }>("/api/homework-sessions/:id/focus-check", { schema: focusCheckSchema }, async (request, reply) => {
    try {
      const session = await requireSession(request.params.id, db);
      // Focus observations read the session's adaptation profile — that is
      // learner data, so the caller must be authorized for this learner.
      const ownership = await requireLearnerAccess(db, request, reply, session.learnerId);
      if (!ownership) return;
      if (session.stepState.currentStep !== "complete" && !isServiceCaller(request)) {
        const turn = applyHomeworkHelperGate(
          reply,
          await helperGate.chargeTurn({
            db,
            learnerId: ownership.learnerId,
            tenantId: ownership.tenantId,
            homeworkSessionId: session.id,
            surface: session.sourceContext ? "companion_classwork" : "tutor_homework",
          }),
          { sessionId: session.id },
        );
        if (!turn) return;
      }
      const observation = observeFocus(request.body?.signals ?? {});
      const regulation = recommendSelfRegulationPrompt(
        observation,
        session.adaptation?.uiAdjustments ?? {},
      );
      return reply.send({ observation, regulation });
    } catch (error) {
      if ((error as { status?: number }).status === 404) {
        return reply.code(404).send({ error: "Not found" });
      }
      throw error;
    }
  });

  app.post<{ Params: { id: string } }>(
    "/api/homework-sessions/:id/complete",
    { schema: sessionOnlySchema },
    async (request, reply) => {
      try {
        const session = await requireSession(request.params.id, db);
        // Completing a session emits that learner's mastery outcomes — an
        // unauthorized caller must not be able to trigger (or replay) them.
        const ownership = await requireLearnerAccess(db, request, reply, session.learnerId);
        if (!ownership) return;
        // Idempotent completion: a retry/double-click must not publish the
        // mastery event a second time.
        if (session.stepState.currentStep === "complete") {
          return reply.send({ stepState: session.stepState });
        }
        // Close the Homework Helper meter (charges the tail). Completion is
        // never blocked by the meter: the learner's work is being saved.
        if (!isServiceCaller(request)) {
          await helperGate.close({
            db,
            learnerId: ownership.learnerId,
            tenantId: ownership.tenantId,
            homeworkSessionId: session.id,
          });
        }
        // IX04: the completion write and the completion-only LMS event
        // (transactional outbox → integration-svc) commit together. The
        // cached record only reads complete once that transaction commits,
        // so a rolled-back completion is retried, never short-circuited by
        // the idempotency check above.
        const completed: HomeworkSessionRecord = {
          ...session,
          stepState: { currentStep: "complete", history: [...session.stepState.history] },
          events: [...session.events, { at: new Date().toISOString(), eventType: "session_complete" }],
        };
        await persistCompletedHomeworkSession(db, completed, ownership);
        Object.assign(session, completed);

        // Emit homework.session.completed (subject aivo.events.homework.session.completed).
        //
        // CONSUMER TRUTH (verified 2026-07): neither brain-svc nor engagement-svc
        // consumes this event. The ONLY subscriber is the web BFF's durable
        // "homework-mastery-writeback" consumer
        // (apps/web/src/server/services/homework/homeworkEvents.ts), which folds
        // masteryUpdates into the WEB-LOCAL brain_states and grants XP — and it
        // only receives this publish when the NATS bridge is configured
        // (HOMEWORK_EVENTS_NATS_URL; the default publisher is in-memory).
        //
        // The homework surface the web and mobile apps actually use
        // (HomeworkSessionClient, HomeworkSession) completes via tutor-svc
        // `/api/tutors/homework/session/:id/complete`. That route writes NO
        // mastery (HW-10: homework completion is participation evidence only;
        // see tutor-svc routes/homework.ts) and does not depend on this event.
        // This publish is the seam for event-driven consumers (the companion
        // flow, legacy); keep the payload contract
        // (HomeworkSessionCompletedPayload) stable for them.
        // Best-effort: a publish failure must NEVER fail the completion response.
        try {
          const summary = summarizeCompletedSession(session);
          await eventPublisher.publishSessionCompleted(summary);
        } catch (publishError) {
          homeworkRouteLog.logger.warn(
            { sessionId: session.id, err: publishError },
            "homework-svc failed to publish homework.session.completed; session still completed",
          );
        }

        return reply.send({ stepState: session.stepState });
      } catch (error) {
        if ((error as { status?: number }).status === 404) {
          return reply.code(404).send({ error: "Not found" });
        }
        throw error;
      }
    },
  );

  app.get<{ Params: { learnerId: string } }>(
    "/api/homework-sessions/learner/:learnerId/recent",
    { schema: recentHomeworkSessionsSchema },
    async (request, reply) => {
      const ownership = await requireLearnerAccess(db, request, reply, request.params.learnerId);
      if (!ownership) return;
      const sessions = db
        ? await listHomeworkSessionStates(db, ownership.learnerId)
        : Array.from(SESSIONS.values()).filter((s) => s.learnerId === ownership.learnerId);
      return { sessions };
    },
  );
}

export function clearHomeworkSessionsForTest(): void {
  SESSIONS.clear();
}

export function getHomeworkSessionForTest(id: string): HomeworkSessionRecord | undefined {
  return SESSIONS.get(id);
}

export function setProblemsForTest(
  id: string,
  problems: HomeworkSessionRecord["problems"],
): void {
  const session = SESSIONS.get(id);
  if (!session) throw new Error(`Homework session not found: ${id}`);
  session.problems = problems;
}

/** Seed a session directly into the in-memory store (tests only). */
export function createSessionForTest(record: HomeworkSessionRecord): void {
  SESSIONS.set(record.id, record);
}
