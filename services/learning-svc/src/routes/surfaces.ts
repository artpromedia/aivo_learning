/**
 * Learner work surfaces (S5) — canonical owner of the math surface (B12).
 *
 * Before B12 this route served ONE fixed fraction task to every learner and
 * scored it with a single key (which the GET even returned as `answerLabel`),
 * while the web fallback resolved a different task per grade with its own
 * key. Now:
 *
 *   GET  /api/learning/surfaces/math/task?learnerId=&subject=math
 *        resolves the task through the learner's per-subject instructional
 *        level (the same governed @aivo/pedagogy resolver tutor-svc and the
 *        lesson shell use), opens an attempt and returns the PUBLIC task +
 *        taskVersion + instructionalLevel{band,source} + attemptId. No key.
 *   POST /api/learning/surfaces/math/launch
 *        allowlisted assignment launch {assignmentId, taskId, taskVersion}:
 *        the assignment must bind exactly that task version for this learner
 *        (409 assignment_task_mismatch on drift); creates the attempt.
 *   POST /api/learning/surfaces/math/attempts/:attemptId/answer
 *        binds the answer to task id/version/learner/attempt, scores
 *        server-side (equivalent rational forms, item precision), persists
 *        response + evidence, replays on Idempotency-Key, 409 on a stale
 *        task version. Never returns the key.
 *   PUT/GET /api/learning/surfaces/artifacts/:attemptId
 *        durable ink/ruler/drawing state with optimistic concurrency
 *        (If-Match / expectedVersion → 409 stale_version{currentVersion}),
 *        bounded size, reload states complete | incomplete | unreadable.
 *
 * The legacy learner-keyed GET/POST stay for ink / geometry / scratchpad
 * capture; the GET no longer carries a key and the POST refuses to score
 * `math` (409 math_requires_attempt) so no second scoring path exists.
 * Tenant/learner access is enforced by the shared learner-access helpers.
 *
 * Discovery release (owner decision: no learning before discovery is
 * complete): the task resolve, launch, answer, artifact save and both legacy
 * learner-keyed routes answer a managed learner whose discovery is not
 * approved 409 { error: "discovery_review_required", state: "missing_brain" }
 * right after authorization — no attempt, score, replay or saved work. The
 * artifact read and `/recent` (history) stay open.
 */
import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { createHash, randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { mathSurfaceArtifacts, mathSurfaceAttempts, surfaceSubmissions, teacherLessonAssignments } from "@aivo/db";
import { requireLearnerAccess, requireLearnerAccessTyped, type LearnerAccess } from "../lib/tenant.js";
import { emitLessonAudit } from "../lib/audit.js";
import {
  MATH_SURFACE_CATALOGUE_VERSION,
  MATH_SURFACE_SUBJECT,
  currentTaskForBand,
  currentTaskVersion,
  findKeyLeak,
  isAllowlistedTask,
  normalizeResponse,
  presentationRegisterForGrade,
  publicTask,
  scoreMathSurfaceResponse,
  taskBandForGrade,
  type MathSurfaceTaskPublic,
} from "../services/math-surface-catalogue.js";
import { resolveSurfaceInstructionalLevel, type SurfaceInstructionalLevel } from "../services/math-surface-level.js";
import {
  MATH_SURFACE_ARTIFACT_SCHEMA,
  parseIfMatch,
  readStoredArtifact,
  validateArtifact,
} from "../services/math-surface-artifact.js";
import { learningRouteLog } from "../lib/route-log.js";
import { holdUntilDiscoveryReleased } from "../services/discovery-release.js";

export const MATH_SURFACE_CONTRACT_VERSION = "math-surface/1";

const INPUT_METHODS = [
  { icon: "👆", label: "Touch" }, { icon: "⌨️", label: "Keyboard" }, { icon: "🔘", label: "Switch-scan" },
  { icon: "👁️", label: "Eye-gaze" }, { icon: "🗣️", label: "Voice / AAC" },
];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9._:-]{1,200}$/;

type WorkSurfaceKind = "ink" | "geometry" | "math" | "scratchpad";
interface SurfacePayload { strokes?: number; vertices?: number; area?: number; tickLabel?: string; expr?: string; chars?: number }

function describeSurface(surface: WorkSurfaceKind, p: SurfacePayload): string {
  switch (surface) {
    case "ink": return `Drew ${p.strokes ?? 0} stroke${(p.strokes ?? 0) === 1 ? "" : "s"}.`;
    case "geometry": return `Shape with ${p.vertices ?? 0} vertices${p.area != null ? `, area ${p.area} cm²` : ""}.`;
    case "math": return p.tickLabel ? `Selected ${p.tickLabel} on the number line.` : p.expr ? `Entered ${p.expr}.` : "No answer yet.";
    default: return "Scratch work saved — not scored.";
  }
}

function callerUserId(request: FastifyRequest): string | null {
  const auth = (request as { auth?: { sub?: unknown } }).auth;
  return typeof auth?.sub === "string" && auth.sub !== "service" ? auth.sub : null;
}

function hashBody(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

/** The learner-facing instructional-level block (no profile internals beyond provenance). */
function levelView(level: SurfaceInstructionalLevel) {
  return {
    subject: level.subject,
    band: level.band,
    source: level.source,
    presentationGrade: level.presentationGrade,
    presentationRegister: presentationRegisterForGrade(level.presentationGrade),
    governance: level.governance,
    measurementState: level.measurementState,
  };
}

/** The presentation block attached to a served task: band task + age-appropriate register. */
function presentationFor(task: MathSurfaceTaskPublic, level: { band: string | null; presentationGrade: string | null }) {
  return {
    instructionalBand: task.band,
    instructionalGrade: level.band,
    presentationGrade: level.presentationGrade,
    register: presentationRegisterForGrade(level.presentationGrade),
    inputMethods: INPUT_METHODS,
  };
}

async function createAttempt(
  db: any,
  args: {
    tenantId: string;
    learnerId: string;
    task: MathSurfaceTaskPublic;
    level: { band: string | null; source: string; presentationGrade: string | null };
    launchSource: "resolved" | "assignment";
    assignment?: { id: string; version: number } | null;
    createdByUserId: string | null;
  },
): Promise<string> {
  const id = randomUUID();
  await db.insert(mathSurfaceAttempts).values({
    id,
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    taskId: args.task.taskId,
    taskVersion: args.task.version,
    catalogueVersion: MATH_SURFACE_CATALOGUE_VERSION,
    launchSource: args.launchSource,
    instructionalBand: args.level.band ?? args.task.band,
    instructionalSource: args.level.source,
    presentationGrade: args.level.presentationGrade,
    assignmentId: args.assignment?.id ?? null,
    assignmentVersion: args.assignment?.version ?? null,
    status: "open",
    createdByUserId: args.createdByUserId,
  });
  return id;
}

/** Shared by the resolve route and the legacy GET: level → task → attempt → payload. */
async function resolveAndOpen(
  request: FastifyRequest,
  reply: FastifyReply,
  db: any,
  access: LearnerAccess,
  learnerId: string,
  subject: string,
): Promise<Record<string, unknown> | null> {
  const resolution = await resolveSurfaceInstructionalLevel(db, { tenantId: access.tenantId, learnerId, subject });
  if (resolution.status === "learner_not_found") {
    reply.code(404).send({ error: "not_found", code: "learner_not_found" });
    return null;
  }
  if (resolution.status === "temporarily_unavailable") {
    reply.code(503).send({ error: "profile_temporarily_unavailable", code: "profile_temporarily_unavailable", retryable: true });
    return null;
  }
  if (resolution.status === "authority_withdrawn") {
    reply.code(409).send({ error: "profile_authority_withdrawn", code: "profile_authority_withdrawn", retryable: false, reason: resolution.reason });
    return null;
  }
  const level = resolution.level;
  const band = taskBandForGrade(level.band);
  if (!band) {
    reply.code(409).send({
      error: "instructional_level_unresolved",
      code: "instructional_level_unresolved",
      retryable: false,
      instructionalLevel: levelView(level),
      recovery: { action: "complete_baseline_or_set_grade", owner: "guardian", message: "No measured math level or enrolled grade is on file for this learner." },
    });
    return null;
  }
  const task = currentTaskForBand(band);
  const attemptId = await createAttempt(db, {
    tenantId: access.tenantId,
    learnerId,
    task,
    level,
    launchSource: "resolved",
    createdByUserId: callerUserId(request),
  });
  await emitLessonAudit({
    db, request, eventType: "MATH_SURFACE_ATTEMPT_OPENED", tenantId: access.tenantId, learnerId,
    sessionId: attemptId, resourceType: "math_surface_attempt", resourceId: attemptId,
    details: { attemptId, taskId: task.taskId, taskVersion: task.version, band: level.band, source: level.source, governance: level.governance, launchSource: "resolved" },
  });
  const body = {
    contractVersion: MATH_SURFACE_CONTRACT_VERSION,
    catalogueVersion: MATH_SURFACE_CATALOGUE_VERSION,
    task,
    taskVersion: task.version,
    presentation: presentationFor(task, level),
    instructionalLevel: levelView(level),
    attemptId,
    launchSource: "resolved" as const,
  };
  // Defence in depth: the public projection carries no key-like field.
  const leak = findKeyLeak(body);
  if (leak) {
    learningRouteLog.logger.error({ leak }, "math surface payload carried a key-like field; refusing to serve");
    reply.code(500).send({ error: "surface_payload_invalid", code: "surface_payload_invalid" });
    return null;
  }
  return body;
}

export function registerSurfaceRoutes(app: FastifyInstance, db: any): void {
  /* ----------------------------- resolve --------------------------------- */
  app.get("/api/learning/surfaces/math/task", async (request, reply) => {
    const q = (request.query ?? {}) as { learnerId?: unknown; subject?: unknown };
    if (typeof q.learnerId !== "string" || q.learnerId.length === 0) {
      return reply.code(400).send({ error: "learnerId required", code: "learnerId_required" });
    }
    if (!UUID_RE.test(q.learnerId)) return reply.code(400).send({ error: "learnerId must be a uuid", code: "learnerId_invalid" });
    const subject = typeof q.subject === "string" && q.subject.length > 0 ? q.subject : MATH_SURFACE_SUBJECT;
    if (subject.toLowerCase() !== MATH_SURFACE_SUBJECT) {
      return reply.code(400).send({ error: "only the math surface is served here", code: "subject_unsupported", supported: [MATH_SURFACE_SUBJECT] });
    }
    // Opening an attempt is a learner-state write: platform support
    // (read-only) is refused; a learner reaches only their own task; adults
    // need a live relationship.
    const access = await requireLearnerAccessTyped(request, reply, db, q.learnerId, "write");
    if (!access) return;
    // Discovery release: no task, no attempt before discovery is complete.
    if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, q.learnerId)) return;
    const body = await resolveAndOpen(request, reply, db, access, q.learnerId, MATH_SURFACE_SUBJECT);
    if (!body) return;
    return body;
  });

  /* ------------------------------ launch --------------------------------- */
  app.post("/api/learning/surfaces/math/launch", async (request, reply) => {
    const body = (request.body ?? {}) as { learnerId?: unknown; assignmentId?: unknown; taskId?: unknown; taskVersion?: unknown };
    if (typeof body.learnerId !== "string" || !UUID_RE.test(body.learnerId)) {
      return reply.code(400).send({ error: "learnerId must be a uuid", code: "learnerId_invalid" });
    }
    if (typeof body.assignmentId !== "string" || !UUID_RE.test(body.assignmentId)) {
      return reply.code(400).send({ error: "assignmentId must be a uuid", code: "assignmentId_invalid" });
    }
    if (typeof body.taskId !== "string" || typeof body.taskVersion !== "number" || !Number.isInteger(body.taskVersion)) {
      return reply.code(400).send({ error: "taskId and integer taskVersion are required", code: "task_binding_invalid" });
    }
    if (!isAllowlistedTask(body.taskId, body.taskVersion)) {
      return reply.code(400).send({ error: "task is not in the served catalogue", code: "task_not_allowlisted", taskId: body.taskId, taskVersion: body.taskVersion });
    }
    const access = await requireLearnerAccessTyped(request, reply, db, body.learnerId, "write");
    if (!access) return;
    // Discovery release, before the assignment read and the attempt.
    if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, body.learnerId)) return;

    const [assignment] = await db
      .select()
      .from(teacherLessonAssignments)
      .where(and(eq(teacherLessonAssignments.id, body.assignmentId), eq(teacherLessonAssignments.tenantId, access.tenantId)));
    if (!assignment) return reply.code(404).send({ error: "assignment not found", code: "assignment_not_found" });
    const cohort = Array.isArray(assignment.learnerIds) ? (assignment.learnerIds as string[]) : [];
    if (!cohort.includes(body.learnerId)) return reply.code(404).send({ error: "assignment not found", code: "assignment_not_found" });
    if (assignment.status === "withdrawn") return reply.code(409).send({ error: "assignment withdrawn", code: "assignment_withdrawn" });
    if (assignment.status !== "active") return reply.code(404).send({ error: "assignment not found", code: "assignment_not_found" });

    // The binding lives on the versioned objective snapshot:
    //   objectiveSnapshot.surfaceTask = { taskId, taskVersion }
    // An assignment without a binding cannot launch the surface; one bound
    // to a different id/version is drift, refused rather than silently
    // re-bound to whatever the client sent.
    const snapshot = (assignment.objectiveSnapshot ?? {}) as Record<string, unknown>;
    const bound = snapshot.surfaceTask as { taskId?: unknown; taskVersion?: unknown } | undefined;
    if (!bound || typeof bound.taskId !== "string" || typeof bound.taskVersion !== "number") {
      return reply.code(409).send({
        error: "assignment does not bind a math surface task",
        code: "assignment_task_unbound",
        assignmentId: assignment.id,
        assignmentVersion: assignment.version,
      });
    }
    if (bound.taskId !== body.taskId || bound.taskVersion !== body.taskVersion) {
      return reply.code(409).send({
        error: "assignment binds a different task version",
        code: "assignment_task_mismatch",
        assignmentId: assignment.id,
        assignmentVersion: assignment.version,
        requested: { taskId: body.taskId, taskVersion: body.taskVersion },
        bound: { taskId: bound.taskId, taskVersion: bound.taskVersion },
      });
    }
    const task = publicTask(body.taskId, body.taskVersion)!;
    // Presentation still follows the learner (register), the TASK follows the assignment.
    const resolution = await resolveSurfaceInstructionalLevel(db, { tenantId: access.tenantId, learnerId: body.learnerId, subject: MATH_SURFACE_SUBJECT });
    if (resolution.status === "authority_withdrawn") {
      return reply.code(409).send({ error: "profile_authority_withdrawn", code: "profile_authority_withdrawn", retryable: false, reason: resolution.reason });
    }
    if (resolution.status === "learner_not_found") return reply.code(404).send({ error: "not_found", code: "learner_not_found" });
    const level =
      resolution.status === "resolved"
        ? resolution.level
        : // A temporarily unreadable profile does not block an allowlisted launch (the task is pinned by the assignment), but it is labelled.
          ({ subject: MATH_SURFACE_SUBJECT, band: null, source: "not_assessed", presentationGrade: null, governance: "degraded", measurementState: "unknown", governedProfileRevisionId: null, fingerprint: null } as SurfaceInstructionalLevel);
    const attemptId = await createAttempt(db, {
      tenantId: access.tenantId,
      learnerId: body.learnerId,
      task,
      level: { band: task.band, source: "assignment_binding", presentationGrade: level.presentationGrade },
      launchSource: "assignment",
      assignment: { id: assignment.id, version: assignment.version },
      createdByUserId: callerUserId(request),
    });
    await emitLessonAudit({
      db, request, eventType: "MATH_SURFACE_ATTEMPT_OPENED", tenantId: access.tenantId, learnerId: body.learnerId,
      sessionId: attemptId, resourceType: "math_surface_attempt", resourceId: attemptId,
      details: { attemptId, taskId: task.taskId, taskVersion: task.version, launchSource: "assignment", assignmentId: assignment.id, assignmentVersion: assignment.version },
    });
    const out = {
      contractVersion: MATH_SURFACE_CONTRACT_VERSION,
      catalogueVersion: MATH_SURFACE_CATALOGUE_VERSION,
      task,
      taskVersion: task.version,
      presentation: presentationFor(task, { band: task.band, presentationGrade: level.presentationGrade }),
      instructionalLevel: { ...levelView(level), band: task.band, source: "assignment_binding" },
      learnerLevel: levelView(level),
      attemptId,
      launchSource: "assignment" as const,
      assignment: { id: assignment.id, version: assignment.version },
    };
    if (findKeyLeak(out)) return reply.code(500).send({ error: "surface_payload_invalid", code: "surface_payload_invalid" });
    return reply.code(201).send(out);
  });

  /* ------------------------------ answer --------------------------------- */
  app.post("/api/learning/surfaces/math/attempts/:attemptId/answer", async (request, reply) => {
    const { attemptId } = request.params as { attemptId: string };
    if (!UUID_RE.test(attemptId)) return reply.code(404).send({ error: "attempt not found", code: "attempt_not_found" });
    const body = (request.body ?? {}) as { taskId?: unknown; taskVersion?: unknown; response?: unknown };
    const keyHeader = request.headers["idempotency-key"];
    const idempotencyKey = typeof keyHeader === "string" && keyHeader.trim().length > 0 ? keyHeader.trim() : null;
    if (idempotencyKey !== null && !IDEMPOTENCY_KEY_RE.test(idempotencyKey)) {
      return reply.code(400).send({ error: "Idempotency-Key is malformed", code: "idempotency_key_invalid" });
    }
    const response = normalizeResponse(body.response);
    if (!response) {
      return reply.code(400).send({ error: "response must carry tickLabel or expr", code: "response_malformed" });
    }

    const [attempt] = await db.select().from(mathSurfaceAttempts).where(eq(mathSurfaceAttempts.id, attemptId));
    if (!attempt) return reply.code(404).send({ error: "attempt not found", code: "attempt_not_found" });
    // The caller must hold write access to THIS attempt's learner; a denial
    // reads exactly like an unknown attempt (never an existence oracle).
    const access = await requireLearnerAccessTyped(request, reply, db, attempt.learnerId, "write");
    if (!access) return;
    if (access.tenantId !== attempt.tenantId) return reply.code(404).send({ error: "attempt not found", code: "attempt_not_found" });
    // Discovery release, before scoring, the idempotent replay and any write.
    if (await holdUntilDiscoveryReleased(db, reply, attempt.tenantId, attempt.learnerId)) return;

    // Binding: the answer names the task id/version the learner was shown.
    if (body.taskId !== undefined && body.taskId !== attempt.taskId) {
      return reply.code(409).send({ error: "answer names a different task", code: "task_mismatch", attemptTaskId: attempt.taskId });
    }
    const current = currentTaskVersion(attempt.taskId);
    if (current === null) {
      return reply.code(409).send({ error: "task retired from the catalogue", code: "task_retired", taskId: attempt.taskId });
    }
    if ((body.taskVersion !== undefined && body.taskVersion !== attempt.taskVersion) || attempt.taskVersion !== current) {
      return reply.code(409).send({
        error: "task version is stale",
        code: "stale_task_version",
        attemptTaskVersion: attempt.taskVersion,
        currentVersion: current,
        recovery: { action: "reopen_task", message: "Resolve the task again to get the current version." },
      });
    }

    const bodyHash = hashBody({ taskId: attempt.taskId, taskVersion: attempt.taskVersion, response });
    const scored = scoreMathSurfaceResponse(attempt.taskId, attempt.taskVersion, response);
    if (!scored) return reply.code(409).send({ error: "task retired from the catalogue", code: "task_retired", taskId: attempt.taskId });

    const outcome = await db.transaction(async (tx: any) => {
      const [locked] = await tx.select().from(mathSurfaceAttempts).where(eq(mathSurfaceAttempts.id, attemptId)).for("update");
      if (!locked) return { kind: "not_found" as const };
      if (locked.status === "answered") {
        if (idempotencyKey && locked.answerIdempotencyKey === idempotencyKey) {
          if (locked.answerBodyHash === bodyHash) return { kind: "replay" as const, row: locked };
          return { kind: "key_conflict" as const };
        }
        return { kind: "already_answered" as const, row: locked };
      }
      if (scored.verdict === "unreadable") return { kind: "unreadable" as const };
      const now = new Date();
      const [updated] = await tx
        .update(mathSurfaceAttempts)
        .set({
          status: "answered",
          response,
          verdict: scored.verdict,
          evidence: scored.evidence,
          scorerVersion: scored.evidence.scorerVersion,
          answerIdempotencyKey: idempotencyKey,
          answerBodyHash: bodyHash,
          answeredAt: now,
          updatedAt: now,
        })
        .where(and(eq(mathSurfaceAttempts.id, attemptId), eq(mathSurfaceAttempts.status, "open")))
        .returning();
      if (!updated) return { kind: "race" as const };
      // Legacy telemetry row (same store the /recent debug route reads).
      await tx.insert(surfaceSubmissions).values({
        id: randomUUID(),
        tenantId: locked.tenantId,
        learnerId: locked.learnerId,
        surface: "math",
        payload: { attemptId, taskId: locked.taskId, taskVersion: locked.taskVersion, ...response },
        description: describeSurface("math", response),
        correct: scored.verdict === "correct" ? 1 : 0,
      });
      return { kind: "scored" as const, row: updated };
    });

    if (outcome.kind === "not_found") return reply.code(404).send({ error: "attempt not found", code: "attempt_not_found" });
    if (outcome.kind === "key_conflict") {
      return reply.code(409).send({ error: "this Idempotency-Key was already used with a different answer", code: "idempotency_key_conflict" });
    }
    if (outcome.kind === "already_answered") {
      return reply.code(409).send({ error: "this attempt was already answered", code: "attempt_already_answered", verdict: outcome.row.verdict });
    }
    if (outcome.kind === "race") {
      return reply.code(409).send({ error: "this attempt was answered concurrently", code: "attempt_already_answered", retry: true });
    }
    if (outcome.kind === "unreadable") {
      return reply.code(200).send({
        contractVersion: MATH_SURFACE_CONTRACT_VERSION,
        attemptId,
        taskId: attempt.taskId,
        taskVersion: attempt.taskVersion,
        verdict: "unreadable",
        accepted: { form: scored.evidence.form, precision: scored.evidence.precision },
        description: describeSurface("math", response),
        deduped: false,
        retryable: true,
      });
    }
    const row = outcome.row;
    const deduped = outcome.kind === "replay";
    if (!deduped) {
      await emitLessonAudit({
        db, request, eventType: "MATH_SURFACE_ANSWERED", tenantId: row.tenantId, learnerId: row.learnerId,
        sessionId: attemptId, resourceType: "math_surface_attempt", resourceId: attemptId,
        details: { attemptId, taskId: row.taskId, taskVersion: row.taskVersion, verdict: row.verdict, form: (row.evidence as { form?: string } | null)?.form ?? null, deduped },
      });
    }
    const evidence = (row.evidence ?? {}) as { form?: string; precision?: number | null };
    const out = {
      contractVersion: MATH_SURFACE_CONTRACT_VERSION,
      attemptId,
      taskId: row.taskId,
      taskVersion: row.taskVersion,
      verdict: row.verdict as "correct" | "incorrect",
      accepted: { form: evidence.form ?? null, precision: evidence.precision ?? null },
      description: describeSurface("math", response),
      deduped,
    };
    return reply.code(deduped ? 200 : 201).send(out);
  });

  /* ----------------------------- artifacts ------------------------------- */
  app.put("/api/learning/surfaces/artifacts/:attemptId", async (request, reply) => {
    const { attemptId } = request.params as { attemptId: string };
    if (!UUID_RE.test(attemptId)) return reply.code(404).send({ error: "attempt not found", code: "attempt_not_found" });
    const body = (request.body ?? {}) as { expectedVersion?: unknown; artifact?: unknown };
    const ifMatch = parseIfMatch(request.headers["if-match"]);
    if (ifMatch === "invalid") return reply.code(400).send({ error: "If-Match must be an integer version", code: "if_match_invalid" });
    let expected: number | null = ifMatch;
    if (body.expectedVersion !== undefined) {
      if (!Number.isInteger(body.expectedVersion) || (body.expectedVersion as number) < 0) {
        return reply.code(400).send({ error: "expectedVersion must be a non-negative integer", code: "expected_version_invalid" });
      }
      if (expected !== null && expected !== body.expectedVersion) {
        return reply.code(400).send({ error: "If-Match and expectedVersion disagree", code: "expected_version_invalid" });
      }
      expected = body.expectedVersion as number;
    }
    const validation = validateArtifact(body.artifact);
    if (!validation.ok) {
      return reply.code(validation.code === "artifact_too_large" ? 413 : 400).send({ error: validation.detail, code: validation.code });
    }

    const [attempt] = await db.select().from(mathSurfaceAttempts).where(eq(mathSurfaceAttempts.id, attemptId));
    if (!attempt) return reply.code(404).send({ error: "attempt not found", code: "attempt_not_found" });
    const access = await requireLearnerAccessTyped(request, reply, db, attempt.learnerId, "write");
    if (!access) return;
    if (access.tenantId !== attempt.tenantId) return reply.code(404).send({ error: "attempt not found", code: "attempt_not_found" });
    // Discovery release: no work saved on a surface the learner may not use yet.
    if (await holdUntilDiscoveryReleased(db, reply, attempt.tenantId, attempt.learnerId)) return;

    const completion = validation.artifact.complete ? "complete" : "incomplete";
    const outcome = await db.transaction(async (tx: any) => {
      const [existing] = await tx.select().from(mathSurfaceArtifacts).where(eq(mathSurfaceArtifacts.attemptId, attemptId)).for("update");
      const currentVersion = existing ? (existing.version as number) : 0;
      // Optimistic concurrency: a write must name the version it read
      // (0 = "none yet"). An unconditional write over an existing artifact is
      // refused too — durability means never clobbering unseen work.
      if (expected === null ? existing !== undefined : expected !== currentVersion) {
        return { kind: "stale" as const, currentVersion };
      }
      const now = new Date();
      if (!existing) {
        await tx.insert(mathSurfaceArtifacts).values({
          attemptId,
          tenantId: attempt.tenantId,
          learnerId: attempt.learnerId,
          version: 1,
          schemaVersion: MATH_SURFACE_ARTIFACT_SCHEMA,
          completion,
          payload: validation.artifact,
          byteSize: validation.byteSize,
          savedByUserId: callerUserId(request),
          createdAt: now,
          updatedAt: now,
        });
        return { kind: "saved" as const, version: 1, savedAt: now };
      }
      const [updated] = await tx
        .update(mathSurfaceArtifacts)
        .set({
          version: currentVersion + 1,
          schemaVersion: MATH_SURFACE_ARTIFACT_SCHEMA,
          completion,
          payload: validation.artifact,
          byteSize: validation.byteSize,
          savedByUserId: callerUserId(request),
          updatedAt: now,
        })
        .where(and(eq(mathSurfaceArtifacts.attemptId, attemptId), eq(mathSurfaceArtifacts.version, currentVersion)))
        .returning({ version: mathSurfaceArtifacts.version });
      if (!updated) return { kind: "stale" as const, currentVersion };
      return { kind: "saved" as const, version: updated.version as number, savedAt: now };
    });
    if (outcome.kind === "stale") {
      return reply.code(409).send({
        error: "artifact version is stale",
        code: "stale_version",
        currentVersion: outcome.currentVersion,
        retryable: true,
        recovery: { action: "reload_artifact", message: "Reload the artifact and resend with its current version." },
      });
    }
    await emitLessonAudit({
      db, request, eventType: "MATH_SURFACE_ARTIFACT_SAVED", tenantId: attempt.tenantId, learnerId: attempt.learnerId,
      sessionId: attemptId, resourceType: "math_surface_attempt", resourceId: attemptId,
      details: { attemptId, artifactVersion: outcome.version, completion, byteSize: validation.byteSize, strokes: validation.artifact.strokes.length },
    });
    reply.header("etag", `"${outcome.version}"`);
    return reply.code(200).send({
      contractVersion: MATH_SURFACE_CONTRACT_VERSION,
      attemptId,
      artifactVersion: outcome.version,
      state: completion,
      byteSize: validation.byteSize,
      savedAt: outcome.savedAt.toISOString(),
    });
  });

  app.get("/api/learning/surfaces/artifacts/:attemptId", async (request, reply) => {
    const { attemptId } = request.params as { attemptId: string };
    if (!UUID_RE.test(attemptId)) return reply.code(404).send({ error: "attempt not found", code: "attempt_not_found" });
    const [attempt] = await db.select().from(mathSurfaceAttempts).where(eq(mathSurfaceAttempts.id, attemptId));
    if (!attempt) return reply.code(404).send({ error: "attempt not found", code: "attempt_not_found" });
    const access = await requireLearnerAccessTyped(request, reply, db, attempt.learnerId, "read");
    if (!access) return;
    if (access.tenantId !== attempt.tenantId) return reply.code(404).send({ error: "attempt not found", code: "attempt_not_found" });
    const [row] = await db.select().from(mathSurfaceArtifacts).where(eq(mathSurfaceArtifacts.attemptId, attemptId));
    if (!row) {
      return reply.code(404).send({ error: "no artifact saved for this attempt", code: "artifact_not_found", attemptId, currentVersion: 0 });
    }
    const read = readStoredArtifact(row.payload);
    reply.header("etag", `"${row.version}"`);
    return {
      contractVersion: MATH_SURFACE_CONTRACT_VERSION,
      attemptId,
      artifactVersion: row.version,
      state: read.state,
      artifact: read.artifact,
      ...(read.state === "unreadable" ? { unreadableReason: read.detail ?? "stored payload failed validation", storedSchemaVersion: row.schemaVersion } : {}),
      savedAt: (row.updatedAt as Date).toISOString(),
    };
  });

  /* ------------------------------ legacy --------------------------------- */
  // Learner-keyed GET: now the SAME per-subject resolution as /math/task (an
  // attempt is opened), with the input-method bar the old payload carried.
  // No `answerLabel` — the key never leaves the server.
  app.get("/api/learning/surfaces/:learnerId", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    if (!UUID_RE.test(learnerId)) return reply.code(404).send({ error: "not_found", code: "learner_not_found" });
    const access = await requireLearnerAccessTyped(request, reply, db, learnerId, "write");
    if (!access) return;
    if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, learnerId)) return;
    const body = await resolveAndOpen(request, reply, db, access, learnerId, MATH_SURFACE_SUBJECT);
    if (!body) return;
    const task = body.task as MathSurfaceTaskPublic;
    return { ...body, problem: task.problem, ticks: task.ticks, inputMethods: INPUT_METHODS };
  });

  app.post("/api/learning/surfaces/:learnerId", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
    if (!access) return;
    if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, learnerId)) return;
    const body = (request.body ?? {}) as { surface?: WorkSurfaceKind; payload?: SurfacePayload };
    const surface = (["ink", "geometry", "math", "scratchpad"] as const).includes(body.surface as WorkSurfaceKind) ? (body.surface as WorkSurfaceKind) : "scratchpad";
    if (surface === "math") {
      // One scoring path only: math answers are bound to an attempt.
      return reply.code(409).send({
        error: "math answers are scored through an attempt",
        code: "math_requires_attempt",
        recovery: { action: "resolve_task", route: "GET /api/learning/surfaces/math/task", then: "POST /api/learning/surfaces/math/attempts/:attemptId/answer" },
      });
    }
    const payload = body.payload ?? {};
    const description = describeSurface(surface, payload);
    const submissionId = randomUUID();
    await db.insert(surfaceSubmissions).values({ id: submissionId, tenantId: access.tenantId, learnerId, surface, payload, description, correct: -1 });
    await emitLessonAudit({
      db,
      request,
      eventType: "WORK_SURFACE_SUBMITTED",
      tenantId: access.tenantId,
      learnerId,
      sessionId: submissionId,
      details: { submissionId, surface, correct: -1 },
    });
    return { surface, description, correct: -1 };
  });

  // Recent submissions (debug/telemetry; same scope as the capture).
  app.get("/api/learning/surfaces/:learnerId/recent", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    return db.select().from(surfaceSubmissions)
      .where(and(eq(surfaceSubmissions.tenantId, access.tenantId), eq(surfaceSubmissions.learnerId, learnerId)))
      .orderBy(desc(surfaceSubmissions.createdAt)).limit(10);
  });
}
