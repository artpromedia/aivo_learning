/**
 * aivo.lesson.v1 studio routes for one accepted generation: step delivery,
 * work load and save, check, journey load and advance (order LS-3). See
 * `lesson-studio.ts` for the authorization rules every route shares, and
 * `../services/lesson-studio-work.ts` for the work container, the scorer and
 * the verdict.
 *
 * Every route finds the step from the request's pins (the step request, or
 * the step key read back with `parseStudioStepKey`) and then authorizes it
 * against the service's own rows: the generation row, its assignment record,
 * the signed-in caller's access to that learner, and every pin. A step key
 * is a name, never a permission.
 */
import { shuffleStudioDelivery } from "../services/studio-choice-shuffle.js";
import { choiceShuffleEnabled } from "./lesson-shell.js";
import { createHash } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { and, asc, eq } from "drizzle-orm";
import { lessonSessions, lessonShellEvents, lessonStudioAssignments, lessonStudioGenerations, lessonStudioStepWork } from "@aivo/db";
import {
  LESSON_CHECK_CONTRACT,
  LESSON_JOURNEY_CONTRACT,
  LESSON_WORK_CONTRACT,
  STUDIO_WORK_MAX_BYTES,
  emptyStudioWork,
  learnerWorkInputModeFor,
  journeyStepStateFor,
  lessonCheckRequestSchema,
  lessonCheckResponseSchema,
  lessonDeliveryRequestSchema,
  lessonJourneyAdvanceRequestSchema,
  lessonJourneyDocumentSchema,
  lessonJourneyLoadRequestSchema,
  lessonWorkDocumentSchema,
  lessonWorkLoadRequestSchema,
  lessonWorkSaveRequestSchema,
  lessonWorkSaveResponseSchema,
  parseStudioStepKey,
  studioCheckStatusFor,
  type LessonJourneyDocument,
  type ServedLessonIdentity,
  type StudioEvidenceCeiling,
  type StudioSession,
} from "@aivo/lesson-studio";
import { enqueueLessonMisconception } from "../services/lesson-learner-history.js";
import { SUBJECT_CHECKER_VERSION } from "@aivo/scoring";
import { emitLessonAudit } from "../lib/audit.js";
import { learningRouteLog } from "../lib/route-log.js";
import { gateServedStudioLesson, studioEnvelopeGateMeasured, unifiedEnvelopeGatesEnabled } from "../services/served-lesson-gate.js";
import { lessonDeliveryDocument } from "../services/generated-studio-wire.js";
import type { CompiledLesson, StoredGeneratedLesson } from "../services/generated-studio-v1/index.js";
import type { ServedLessonDelivery } from "../services/generated-studio-v1/src/core/projectServedLesson.js";
import {
  lessonStudioGenerationService,
  refusalForRuntimeError,
  rubricDefinition,
  type LessonStudioRefusal,
  type StudioSessionData,
} from "../services/lesson-studio-generation.js";
import { studioLearnerKey, type ResolvedStudioPlan, type StudioAssignmentRow, type StudioHostKey, type StudioObjective, type StudioPlanRecord, type StudioRubric } from "../services/lesson-studio-plan.js";
import {
  STUDIO_ADULT_REVIEW_PENDING_REASONS,
  STUDIO_CHECK_EVENT,
  STUDIO_REVIEW_EVENT,
  adultReviewedAttempt,
  canonical,
  currentReceipt,
  draftReceipt,
  ledgerOf,
  sessionDigestOf,
  stepAdvanceable,
  studioTransferOffered,
  studioVerdict,
  submittedWork,
  workDigestOf,
  type StudioStepFacts,
  type StudioStepLedger,
} from "../services/lesson-studio-work.js";
import { advanceStudioJourney, journeyDocumentFor } from "./lesson-studio-journey.js";
import { LESSON_STUDIO_BASE, authorizeStudioLearner, isRefusal, occurrencePinOf, pinnedPlan, resolveForAssignment, sendRefusal, unboundAssets, type AuthorizedStudioLearner } from "./lesson-studio.js";

const LOOSE = { type: "object", additionalProperties: true } as const;
const RESPONSES = { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE, 409: LOOSE, 422: LOOSE, 503: LOOSE };

type GenerationRow = typeof lessonStudioGenerations.$inferSelect;

/* ------------------------------- Step context ----------------------------- */

export interface StudioStepContext {
  who: AuthorizedStudioLearner;
  assignment: StudioAssignmentRow;
  generation: GenerationRow;
  stored: StoredGeneratedLesson;
  occurrences: string[];
  stepIndex: number;
  evidence: StudioEvidenceCeiling[];
  lessonSessionId: string;
  /** Present when the route compiled the generation (every route but a work load). */
  resolved?: ResolvedStudioPlan;
  compiled?: CompiledLesson;
  delivery?: ServedLessonDelivery;
}

const notFound: LessonStudioRefusal = { code: "generation_not_found" };

/**
 * The step a request names, authorized. `compile` reopens the generation
 * through the runtime (pinned, lookup only) and checks the current profile
 * pin and resource map; a work load reads the saved work without either.
 */
export async function studioStepContext(
  request: FastifyRequest,
  db: any,
  identity: ServedLessonIdentity,
  options: { action: "read" | "write"; compile: boolean; studio?: { id: string; version: string } },
): Promise<StudioStepContext | LessonStudioRefusal> {
  const [generation] = (await db.select().from(lessonStudioGenerations).where(eq(lessonStudioGenerations.generationId, identity.generationId)).limit(1)) as GenerationRow[];
  if (!generation) return notFound;
  const [assignment] = (await db.select().from(lessonStudioAssignments).where(eq(lessonStudioAssignments.id, generation.assignmentRowId)).limit(1)) as StudioAssignmentRow[];
  if (!assignment || assignment.status !== "active") return notFound;
  const who = await authorizeStudioLearner(request, db, assignment.learnerId, options.action);
  if (isRefusal(who)) return who;
  if (who.tenantId !== assignment.tenantId || generation.tenantId !== assignment.tenantId || generation.learnerId !== assignment.learnerId) return notFound;

  // Every pin of the request against the generation's own scope.
  const stored = generation.record as StoredGeneratedLesson;
  const scope = JSON.parse(stored.scope) as string[];
  const [, learnerKey, assignmentId, , profileRevision, objectiveId, objectiveVersion, rubricId, rubricVersion] = scope;
  if (
    identity.learnerKey !== studioLearnerKey(assignment.tenantId, assignment.learnerId) ||
    identity.learnerKey !== learnerKey ||
    identity.assignmentId !== assignmentId ||
    identity.profileRevision !== profileRevision ||
    identity.objectiveId !== objectiveId ||
    identity.objectiveVersion !== objectiveVersion ||
    identity.rubricId !== rubricId ||
    identity.rubricVersion !== rubricVersion
  ) {
    return notFound;
  }
  const occurrences = (assignment.stepOccurrences as string[]).slice(0, stored.lesson.steps.length);
  const stepIndex = occurrences.indexOf(identity.occurrenceId);
  if (stepIndex < 0) return notFound;
  if (options.studio && (options.studio.id !== `generated-step-${stepIndex + 1}` || options.studio.version !== generation.generationId)) return notFound;

  // A generation this occurrence no longer serves.
  if (assignment.authorizedGenerationId !== generation.generationId) {
    return assignment.authorizedGenerationId
      ? { code: "stale_generation", reason: "superseded", extra: { current: { generationId: assignment.authorizedGenerationId } } }
      : { code: "generation_not_found", reason: "superseded" };
  }
  const evidence = ((generation.provenance as { evidence?: StudioEvidenceCeiling[] } | null)?.evidence ?? []) as StudioEvidenceCeiling[];
  const lessonSessionId = assignment.lessonSessionId;
  if (!lessonSessionId) return { code: "lesson_generation_withheld", reason: "stored_invalid" };
  const base: StudioStepContext = { who, assignment, generation, stored, occurrences, stepIndex, evidence, lessonSessionId };
  if (!options.compile) return base;

  const resolved = await resolveForAssignment(db, assignment);
  if (isRefusal(resolved)) return resolved;
  if (resolved.plan.request.profileRevision !== profileRevision) return { code: "profile_revision_changed", reason: "approved_profile_changed" };
  const missing = unboundAssets(stored, resolved, occurrences);
  if (missing) return { code: "asset_unavailable", reason: "alias_unbound", extra: missing };
  const pinned = pinnedPlan(resolved, generation);
  if (pinned.plan.request.occurrenceId !== occurrencePinOf(assignment)) return notFound;
  try {
    const result = await lessonStudioGenerationService().run({ db, assignment, resolved: pinned });
    const compiledStep = result.compiled.steps[stepIndex];
    if (!compiledStep) return notFound;
    const delivery = choiceShuffleEnabled()
      ? shuffleStudioDelivery(compiledStep, { learnerId: assignment.learnerId, attempt: generation.generationId })
      : compiledStep;
    const steps = [...result.compiled.steps];
    steps[stepIndex] = delivery;
    return { ...base, resolved: pinned, compiled: { ...result.compiled, steps }, delivery };
  } catch (err) {
    return refusalForRuntimeError(err);
  }
}

export function stepFacts(ctx: StudioStepContext): StudioStepFacts {
  return {
    delivery: ctx.delivery ?? ({ occurrenceId: ctx.occurrences[ctx.stepIndex]!, generationId: ctx.generation.generationId } as ServedLessonDelivery),
    stepIndex: ctx.stepIndex,
    evidence: ctx.evidence[ctx.stepIndex] ?? "review",
    lessonSessionId: ctx.lessonSessionId,
    planVersion: ctx.assignment.approvalVersion,
  };
}

export function identityFromKey(draftKey: string): { identity: ServedLessonIdentity; studio: { id: string; version: string } } | null {
  const parsed = parseStudioStepKey(draftKey);
  return parsed ? { identity: parsed.identity, studio: { id: parsed.studioId, version: parsed.studioVersion } } : null;
}

/** The session is the serialization point for saves, checks and advances. A shared
 * lock keeps a resume's ledger, saved bytes and attempt history on one revision. */
export async function sessionForStep(tx: any, ctx: StudioStepContext, mode: "share" | "update") {
  const [row] = await tx.select()
    .from(lessonSessions)
    .where(and(
      eq(lessonSessions.id, ctx.lessonSessionId),
      eq(lessonSessions.tenantId, ctx.assignment.tenantId),
      eq(lessonSessions.learnerId, ctx.assignment.learnerId),
    )).for(mode);
  const data = row?.sessionData as StudioSessionData | undefined;
  if (!data?.studio || data.studio.assignmentRowId !== ctx.assignment.id ||
      data.studio.generationId !== ctx.generation.generationId ||
      data.studio.stepOccurrences?.[ctx.stepIndex] !== ctx.occurrences[ctx.stepIndex]) return null;
  return { row, data };
}

/** The screens' `Attempt` records of a step, from its check events, first and last. */
async function attemptsOf(db: any, ctx: StudioStepContext): Promise<{ first?: StudioSession["first"]; last?: StudioSession["last"] }> {
  const events = await db
    .select({ payload: lessonShellEvents.payload })
    .from(lessonShellEvents)
    .where(and(eq(lessonShellEvents.lessonSessionId, ctx.lessonSessionId), eq(lessonShellEvents.tenantId, ctx.assignment.tenantId), eq(lessonShellEvents.learnerId, ctx.assignment.learnerId), eq(lessonShellEvents.eventType, STUDIO_CHECK_EVENT), eq(lessonShellEvents.stepId, ctx.occurrences[ctx.stepIndex]!)))
    .orderBy(asc(lessonShellEvents.createdAt));
  const attempts = events
    .map((e: { payload: any }) => e.payload)
    .filter((p: any) => p?.studioWork && p?.check)
    .map((p: any) => ({ work: p.studioWork, check: p.check, hintUsed: Boolean(p.hintUsed) }));
  return attempts.length ? { first: attempts[0], last: attempts.at(-1) } : {};
}

const invalidWork: LessonStudioRefusal = { code: "lesson_generation_withheld", reason: "stored_invalid" };

/** Never present an unmatched revision as an empty draft, or overwrite it on retry. */
async function storedSessionOf(tx: any, ctx: StudioStepContext, revision: number): Promise<StudioSession | null | undefined> {
  const key = and(
    eq(lessonStudioStepWork.lessonSessionId, ctx.lessonSessionId),
    eq(lessonStudioStepWork.stepOccurrenceId, ctx.occurrences[ctx.stepIndex]!),
  );
  if (revision === 0) {
    // The unique key also covers orphan rows. Do not claim or overwrite one.
    const [existing] = await tx.select({ id: lessonStudioStepWork.id }).from(lessonStudioStepWork).where(key).limit(1);
    return existing ? undefined : null;
  }
  const [row] = await tx.select({ session: lessonStudioStepWork.session }).from(lessonStudioStepWork).where(and(
    key,
    eq(lessonStudioStepWork.tenantId, ctx.assignment.tenantId),
    eq(lessonStudioStepWork.learnerId, ctx.assignment.learnerId),
    eq(lessonStudioStepWork.revision, revision),
  )).limit(1);
  return row?.session ?? undefined;
}

const permittedRefusal = (ctx: StudioStepContext): LessonStudioRefusal => ({ code: "response_mode_not_permitted", reason: "mode_outside_plan", extra: { permitted: [...(ctx.delivery?.presentation.inputModes ?? [])] } });

/* ---------------------------------- Routes -------------------------------- */

export function registerLessonStudioWorkRoutes(app: FastifyInstance, db: any): void {
  // ---- Step delivery: ServedLessonHost.resolve -----------------------------
  app.post(`${LESSON_STUDIO_BASE}/delivery`, {
    schema: { tags: ["LessonStudio"], operationId: "resolveLessonStudioStep", summary: "Resolve one step of an accepted aivo.lesson.v1 sequence (aivo.lesson-delivery.v1)", response: RESPONSES },
  }, async (request, reply) => {
    const parsed = lessonDeliveryRequestSchema.safeParse(request.body);
    if (!parsed.success) return sendRefusal(reply, { code: "invalid_request", reason: "delivery_body_invalid" });
    const { expectedGenerationId, ...pins } = parsed.data.request;
    const ctx = await studioStepContext(request, db, { ...pins, generationId: expectedGenerationId }, { action: "read", compile: true });
    if (isRefusal(ctx)) return sendRefusal(reply, ctx);
    // Defect #11: a studio-served step clears the same unified gate as a lesson-shell serve, or is refused.
    const enforceEnvelopeGate = unifiedEnvelopeGatesEnabled();
    if (enforceEnvelopeGate || studioEnvelopeGateMeasured()) {
      const resolved = ctx.resolved!;
      const gate = await gateServedStudioLesson(db, {
        tenantId: ctx.assignment.tenantId,
        learnerId: ctx.assignment.learnerId,
        envelopeId: `lesson-studio:${ctx.generation.generationId}`,
        deliveries: ctx.compiled!.steps,
        studioInput: {
          plan: resolved.plan,
          lesson: ctx.stored.lesson,
          publicContext: undefined,
          criteria: (ctx.assignment.rubric as StudioRubric).criteria,
          hostKey: (ctx.assignment.scoring as StudioHostKey | null) ?? null,
          definitionValues: null,
          goalStatements: resolved.goalStatements,
          siblings: [],
          practiceStepIndexes: (ctx.assignment.plan as { practiceStepIndexes?: number[] } | null)?.practiceStepIndexes ?? [],
        },
        targetObjective: ctx.delivery?.studio.goal ?? ctx.stored.lesson.title,
        studioAudience: resolved.context?.audienceBand,
        targetGrade: String(resolved.plan.grade),
        deliveryLevel: resolved.server.readingLevel,
        locale: resolved.server.locale,
        learnerContextDigest: createHash("sha256").update(`${ctx.assignment.learnerId}:${resolved.plan.request.profileRevision}`).digest("hex"),
        requiredAccommodations: resolved.requiredAccommodations,
        contentModel: ctx.generation.modelVersion ?? null,
      });
      if (!gate.ok && !enforceEnvelopeGate) {
        learningRouteLog.logger.warn({ event: "lesson_studio_envelope_gate_measured", outcome: "failed", generationId: ctx.generation.generationId, failedGates: gate.failedGates }, "studio delivery failed the envelope gate (measure-only; served)");
      } else if (!gate.ok) {
        learningRouteLog.logger.warn({ event: "lesson_studio_envelope_gate_failed", generationId: ctx.generation.generationId, failedGates: gate.failedGates }, "studio delivery failed the unified envelope gate; refusing to serve");
        return reply.code(503).send({ error: "lesson_gate_failed", code: "lesson_gate_failed", retryable: true, failedGates: gate.failedGates });
      }
    }
    return reply.send(
      lessonDeliveryDocument({ plan: ctx.resolved!.plan, compiled: ctx.compiled!, stored: { generationId: ctx.stored.generationId, contentSha256: ctx.stored.contentSha256 }, evidence: ctx.evidence }, ctx.stepIndex),
    );
  });

  // ---- Work load: StudioPorts.load -----------------------------------------
  app.post(`${LESSON_STUDIO_BASE}/work`, {
    schema: { tags: ["LessonStudio"], operationId: "loadLessonStudioWork", summary: "Load the saved work of one studio step (aivo.lesson-work.v1)", response: RESPONSES },
  }, async (request, reply) => {
    const parsed = lessonWorkLoadRequestSchema.safeParse(request.body);
    if (!parsed.success) return sendRefusal(reply, { code: "invalid_request", reason: "work_load_body_invalid" });
    const key = identityFromKey(parsed.data.draftKey);
    if (!key) return sendRefusal(reply, { code: "invalid_request", reason: "draft_key_invalid" });
    const ctx = await studioStepContext(request, db, key.identity, { action: "read", compile: false, studio: key.studio });
    if (isRefusal(ctx)) return sendRefusal(reply, ctx);
    const outcome = await db.transaction(async (tx: any) => {
      const locked = await sessionForStep(tx, ctx, "share");
      if (!locked) return { refusal: notFound };
      const ledger = ledgerOf(locked.data.studio.steps, ctx.occurrences[ctx.stepIndex]!);
      const stored = await storedSessionOf(tx, ctx, ledger.revision);
      if (stored === undefined) return { refusal: invalidWork };
      return { document: lessonWorkDocumentSchema.parse({
        contract: LESSON_WORK_CONTRACT,
        draftKey: parsed.data.draftKey,
        revision: ledger.revision,
        savedAt: stored ? ledger.savedAt : null,
        session: stored ? await servedSessionTx(tx, ctx, ledger, stored) : null,
        receipt: stored ? currentReceipt(stepFacts(ctx), ledger, new Date().toISOString()) : null,
      }) };
    });
    if ("refusal" in outcome) return sendRefusal(reply, outcome.refusal);
    return reply.send(outcome.document);
  });

  // ---- Work save: StudioPorts.save -----------------------------------------
  app.put(`${LESSON_STUDIO_BASE}/work`, {
    bodyLimit: STUDIO_WORK_MAX_BYTES + 4096,
    schema: { tags: ["LessonStudio"], operationId: "saveLessonStudioWork", summary: "Save the work of one studio step (aivo.lesson-work.v1); never scores", response: RESPONSES },
  }, async (request, reply) => {
    if (JSON.stringify(request.body ?? null).length > STUDIO_WORK_MAX_BYTES) return sendRefusal(reply, { code: "invalid_request", reason: "work_too_large" });
    const parsed = lessonWorkSaveRequestSchema.safeParse(request.body);
    if (!parsed.success) return sendRefusal(reply, { code: "invalid_request", reason: "work_save_body_invalid" });
    const body = parsed.data;
    const key = identityFromKey(body.draftKey);
    if (!key) return sendRefusal(reply, { code: "invalid_request", reason: "draft_key_invalid" });
    const ctx = await studioStepContext(request, db, key.identity, { action: "write", compile: true, studio: key.studio });
    if (isRefusal(ctx)) return sendRefusal(reply, ctx);
    if (body.inputMode && !ctx.delivery!.presentation.inputModes.includes(body.inputMode)) return sendRefusal(reply, permittedRefusal(ctx));
    const occurrenceId = ctx.occurrences[ctx.stepIndex]!;
    const facts = stepFacts(ctx);

    const outcome = await db.transaction(async (tx: any) => {
      const locked = await sessionForStep(tx, ctx, "update");
      if (!locked) return { refusal: notFound };
      const { row, data } = locked;
      const ledger = ledgerOf(data.studio.steps, occurrenceId);
      const stored = await storedSessionOf(tx, ctx, ledger.revision);
      if (stored === undefined) return { refusal: invalidWork };
      // The learner owns the work and the fresh task; the observer fields of an observe step are an adult's.
      const incoming: StudioSession = { ...body.session, hintUsed: body.session.hintUsed || ledger.hintUsed };
      if (ctx.delivery!.studio.tool === "observe" && ctx.who.callerIsLearner) {
        incoming.work = { ...incoming.work, support: stored?.work.support ?? "", observation: stored?.work.observation ?? "", description: stored?.work.description ?? "" };
      }
      const toStore: StudioSession = { work: incoming.work, hintUsed: incoming.hintUsed, transferOpen: incoming.transferOpen, transferText: incoming.transferText, ...(incoming.transferWork ? { transferWork: incoming.transferWork } : {}), transferSaved: incoming.transferSaved };
      const digest = sessionDigestOf(toStore);
      const now = new Date();
      if (body.baseRevision !== ledger.revision) {
        if (ledger.revision === body.baseRevision + 1 && ledger.sessionDigest === digest) {
          return { status: 200, body: { contract: LESSON_WORK_CONTRACT, draftKey: body.draftKey, saved: true, replayed: true, revision: ledger.revision, savedAt: ledger.savedAt, receipt: draftReceipt(facts, ledger, "draft", null, now.toISOString()) } };
        }
        const current = stored
          ? { revision: ledger.revision, savedAt: ledger.savedAt, session: await servedSessionTx(tx, ctx, ledger, stored) }
          : null;
        return { refusal: { code: "stale_work_revision" as const, reason: body.baseRevision < ledger.revision ? "newer_revision_saved" : "unknown_base_revision", extra: current ? { current, receipt: draftReceipt(facts, ledger, "conflict", "newer_revision_saved", now.toISOString()) } : {} } };
      }
      const next: StudioStepLedger = {
        ...ledger,
        revision: ledger.revision + 1,
        savedAt: now.toISOString(),
        sessionDigest: digest,
        workDigest: workDigestOf(facts, submittedWork(toStore.work), { ...(body.inputMode ? { inputMode: body.inputMode } : {}) }),
        hintUsed: toStore.hintUsed,
        ...(body.inputMode ? { inputMode: learnerWorkInputModeFor(body.inputMode) as StudioStepLedger["inputMode"] } : {}),
      };
      await tx
        .insert(lessonStudioStepWork)
        .values({ tenantId: ctx.assignment.tenantId, learnerId: ctx.assignment.learnerId, lessonSessionId: ctx.lessonSessionId, stepOccurrenceId: occurrenceId, revision: next.revision, session: toStore, updatedAt: now })
        .onConflictDoUpdate({ target: [lessonStudioStepWork.lessonSessionId, lessonStudioStepWork.stepOccurrenceId], set: { revision: next.revision, session: toStore, updatedAt: now } });
      const steps = { ...data.studio.steps, [occurrenceId]: next };
      await tx
        .update(lessonSessions)
        .set({ sessionData: { ...data, studio: { ...data.studio, steps, updatedAt: now.toISOString() } }, ...(row.status === "CONTENT_READY" ? { status: "IN_PROGRESS" } : {}) })
        .where(eq(lessonSessions.id, ctx.lessonSessionId));
      return { status: 200, body: { contract: LESSON_WORK_CONTRACT, draftKey: body.draftKey, saved: true, replayed: false, revision: next.revision, savedAt: next.savedAt, receipt: draftReceipt(facts, next, "draft", null, now.toISOString()) } };
    });
    if ("refusal" in outcome) return sendRefusal(reply, outcome.refusal as LessonStudioRefusal);
    const saved = outcome.body as { replayed: boolean; revision: number };
    if (!saved.replayed) {
      // Identifiers and the revision only — never the learner's work (the
      // SCRATCH_PAD_AUTOSAVED precedent for durable learner-work saves).
      await emitLessonAudit({
        db,
        request,
        eventType: "LESSON_STUDIO_WORK_SAVED",
        tenantId: ctx.assignment.tenantId,
        learnerId: ctx.assignment.learnerId,
        sessionId: ctx.lessonSessionId,
        resourceType: "lesson_studio_step_work",
        resourceId: occurrenceId,
        details: { generationId: ctx.generation.generationId, stepIndex: ctx.stepIndex, revision: saved.revision, ...(body.inputMode ? { inputMode: body.inputMode } : {}) },
      });
    }
    return reply.send(lessonWorkSaveResponseSchema.parse(outcome.body));
  });

  // ---- Check: StudioPorts.check --------------------------------------------
  app.post(`${LESSON_STUDIO_BASE}/check`, {
    schema: { tags: ["LessonStudio"], operationId: "checkLessonStudioWork", summary: "Check the saved work of one studio step (aivo.lesson-check.v1)", response: RESPONSES },
  }, async (request, reply) => {
    const parsed = lessonCheckRequestSchema.safeParse(request.body);
    if (!parsed.success) return sendRefusal(reply, { code: "invalid_request", reason: "check_body_invalid" });
    const body = parsed.data;
    const key = identityFromKey(body.draftKey);
    if (!key) return sendRefusal(reply, { code: "invalid_request", reason: "draft_key_invalid" });
    const ctx = await studioStepContext(request, db, key.identity, { action: "write", compile: true, studio: key.studio });
    if (isRefusal(ctx)) return sendRefusal(reply, ctx);
    if (body.inputMode && !ctx.delivery!.presentation.inputModes.includes(body.inputMode)) return sendRefusal(reply, permittedRefusal(ctx));
    const occurrenceId = ctx.occurrences[ctx.stepIndex]!;
    const facts = stepFacts(ctx);
    const requestDigest = canonical({ draftKey: body.draftKey, baseRevision: body.baseRevision, work: body.work, hintUsed: body.hintUsed, inputMode: body.inputMode ?? null });
    const clientEventId = `lsc:${ctx.stepIndex}:${body.attemptKey}`;

    const outcome = await db.transaction(async (tx: any) => {
      const locked = await sessionForStep(tx, ctx, "update");
      if (!locked) return { refusal: notFound };
      const { data } = locked;
      const [replay] = await tx
        .select({ payload: lessonShellEvents.payload })
        .from(lessonShellEvents)
        .where(and(eq(lessonShellEvents.lessonSessionId, ctx.lessonSessionId), eq(lessonShellEvents.tenantId, ctx.assignment.tenantId), eq(lessonShellEvents.learnerId, ctx.assignment.learnerId), eq(lessonShellEvents.clientEventId, clientEventId)))
        .limit(1);
      if (replay) {
        const payload = replay.payload as { requestDigest: string; response: Record<string, unknown> };
        if (payload.requestDigest !== requestDigest) return { refusal: { code: "invalid_request" as const, reason: "attempt_key_reused" } };
        return { body: { ...payload.response, replayed: true } };
      }
      const ledger = ledgerOf(data.studio.steps, occurrenceId);
      const stored = await storedSessionOf(tx, ctx, ledger.revision);
      if (stored === undefined) return { refusal: invalidWork };
      const storedWork = stored ? submittedWork(stored.work) : null;
      // The check reads the STORED revision; the body must be that work, at that revision.
      if (body.baseRevision !== ledger.revision || (storedWork ? canonical(storedWork) !== canonical(body.work) : canonical(body.work) !== canonical(submittedWork(emptyStudioWork())))) {
        const now = new Date().toISOString();
        if (!stored) return { refusal: { code: "stale_work_revision" as const, reason: "work_not_saved" } };
        return {
          refusal: {
            code: "stale_work_revision" as const,
            reason: "work_differs_from_saved",
            extra: { current: { revision: ledger.revision, savedAt: ledger.savedAt, session: await servedSessionTx(tx, ctx, ledger, stored) }, receipt: draftReceipt(facts, ledger, "conflict", "newer_revision_saved", now) },
          },
        };
      }
      const now = new Date().toISOString();
      const verdict = studioVerdict({
        step: facts,
        work: storedWork ?? body.work,
        ledger,
        attemptKey: body.attemptKey,
        hintUsed: body.hintUsed || ledger.hintUsed,
        ...(body.inputMode ? { inputMode: body.inputMode } : {}),
        callerIsLearner: ctx.who.callerIsLearner,
        key: (ctx.assignment.scoring as StudioHostKey | null) ?? null,
        definition: rubricDefinition(ctx.assignment.rubric as StudioRubric),
        rubricId: (ctx.assignment.rubric as StudioRubric).id,
        now,
      });
      const response = {
        contract: LESSON_CHECK_CONTRACT,
        draftKey: body.draftKey,
        check: verdict.check,
        workReceipt: verdict.receipt,
        transferOffered: studioTransferOffered(verdict.check.status),
        replayed: false,
        revision: ledger.revision,
      };
      if (!verdict.attempt) return { body: response };
      await tx.insert(lessonShellEvents).values({
        lessonSessionId: ctx.lessonSessionId,
        tenantId: ctx.assignment.tenantId,
        learnerId: ctx.assignment.learnerId,
        tutorSlug: ctx.assignment.tutorSlug,
        eventType: STUDIO_CHECK_EVENT,
        stepId: occurrenceId,
        clientEventId,
        payload: {
          format: "LESSON_STUDIO_V1",
          generationId: ctx.generation.generationId,
          stepIndex: ctx.stepIndex,
          requestDigest,
          revision: ledger.revision,
          workDigest: verdict.workDigest,
          work: verdict.envelope,
          studioWork: storedWork,
          check: verdict.check,
          hintUsed: body.hintUsed || ledger.hintUsed,
          scorer: verdict.scorer,
          response,
        },
      });
      if (ctx.who.callerIsLearner && verdict.scorer === SUBJECT_CHECKER_VERSION &&
          verdict.check.subject?.misconception && !body.hintUsed && !ledger.hintUsed && ledger.attempts === 0) {
        const objective = ctx.assignment.objective as StudioObjective;
        await enqueueLessonMisconception(tx, {
          tenantId: ctx.assignment.tenantId,
          learnerId: ctx.assignment.learnerId,
          subject: (ctx.assignment.plan as StudioPlanRecord).subject,
          sessionId: ctx.lessonSessionId,
          skillId: objective.graphSkillId ?? objective.id,
          code: verdict.check.subject.misconception,
          evidenceId: createHash("sha256").update(`${ctx.lessonSessionId}:${clientEventId}`).digest("hex"),
          observedAt: now,
          detectorVersion: SUBJECT_CHECKER_VERSION,
        });
      }
      const next: StudioStepLedger = {
        ...ledger,
        checked: { attemptKey: body.attemptKey, revision: ledger.revision, workDigest: verdict.workDigest, receipt: verdict.receipt, check: verdict.check, hintUsed: body.hintUsed || ledger.hintUsed, at: now },
        first: ledger.first ?? { attemptKey: body.attemptKey },
        attempts: ledger.attempts + 1,
      };
      await tx
        .update(lessonSessions)
        .set({ sessionData: { ...data, studio: { ...data.studio, steps: { ...data.studio.steps, [occurrenceId]: next }, updatedAt: now } } })
        .where(eq(lessonSessions.id, ctx.lessonSessionId));
      return { body: response };
    });
    if ("refusal" in outcome) return sendRefusal(reply, outcome.refusal as LessonStudioRefusal);
    const checked = outcome.body as { replayed: boolean; revision: number; check: { status?: string } };
    if (!checked.replayed) {
      // The attempt's identifiers and status category only — never the work
      // or the key (the ENTRY_CHECK_ATTEMPT_RECORDED precedent).
      await emitLessonAudit({
        db,
        request,
        eventType: "LESSON_STUDIO_WORK_CHECKED",
        tenantId: ctx.assignment.tenantId,
        learnerId: ctx.assignment.learnerId,
        sessionId: ctx.lessonSessionId,
        resourceType: "lesson_studio_step_work",
        resourceId: occurrenceId,
        details: { generationId: ctx.generation.generationId, stepIndex: ctx.stepIndex, attemptKey: body.attemptKey, revision: checked.revision, status: checked.check?.status ?? null, hintUsed: body.hintUsed || false },
      });
    }
    return reply.send(lessonCheckResponseSchema.parse(outcome.body));
  });

  // ---- S5 adult review: resolve work that waited for an adult --------------
  app.post(`${LESSON_STUDIO_BASE}/work/:workId/review`, {
    schema: { tags: ["LessonStudio"], operationId: "reviewLessonStudioWork", summary: "An authorized adult accepts or returns studio work pending review", response: RESPONSES },
  }, async (request, reply) => {
    const { workId } = request.params as { workId: string };
    const body = (request.body ?? {}) as { decision?: unknown; note?: unknown };
    const decision = body.decision === "accept" || body.decision === "revise" ? body.decision : null;
    const note = typeof body.note === "string" && body.note.trim() ? body.note.trim() : null;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workId) || !decision || (body.note !== undefined && body.note !== null && typeof body.note !== "string") || (note && note.length > 800)) {
      return sendRefusal(reply, { code: "invalid_request", reason: "review_body_invalid" });
    }
    if (decision === "revise" && !note) return sendRefusal(reply, { code: "invalid_request", reason: "review_note_required" });
    const [work] = (await db.select().from(lessonStudioStepWork).where(eq(lessonStudioStepWork.id, workId)).limit(1)) as Array<typeof lessonStudioStepWork.$inferSelect>;
    if (!work) return sendRefusal(reply, notFound);
    const who = await authorizeStudioLearner(request, db, work.learnerId, "write");
    if (isRefusal(who)) return sendRefusal(reply, who);
    if (who.tenantId !== work.tenantId) return sendRefusal(reply, notFound);
    // Only a teacher, parent or case manager with write access to this learner reviews; never the learner.
    if (who.callerIsLearner || who.callerIsService) return sendRefusal(reply, { code: "unauthorized", reason: "adult_reviewer_required" });

    const [assignment] = (await db.select({ tutorSlug: lessonStudioAssignments.tutorSlug }).from(lessonStudioAssignments).where(and(eq(lessonStudioAssignments.lessonSessionId, work.lessonSessionId), eq(lessonStudioAssignments.tenantId, work.tenantId), eq(lessonStudioAssignments.learnerId, work.learnerId))).limit(1)) as Array<{ tutorSlug: string }>;
    if (!assignment) return sendRefusal(reply, notFound);
    const outcome = await db.transaction(async (tx: any) => {
      const [row] = await tx.select({ sessionData: lessonSessions.sessionData }).from(lessonSessions)
        .where(and(eq(lessonSessions.id, work.lessonSessionId), eq(lessonSessions.tenantId, work.tenantId), eq(lessonSessions.learnerId, work.learnerId))).for("update");
      const data = row?.sessionData as StudioSessionData | undefined;
      if (!data?.studio) return { refusal: notFound };
      const ledger = ledgerOf(data.studio.steps, work.stepOccurrenceId);
      const checked = ledger.checked;
      const pending = checked && checked.workDigest === ledger.workDigest && (STUDIO_ADULT_REVIEW_PENDING_REASONS as readonly string[]).includes(checked.receipt.reasonCode ?? "");
      if (!checked || !pending) return { refusal: { code: "stale_work_revision" as const, reason: "no_review_pending" } };
      const now = new Date().toISOString();
      const reviewed = adultReviewedAttempt(checked, { decision, note, now });
      await tx.insert(lessonShellEvents).values({
        lessonSessionId: work.lessonSessionId,
        tenantId: work.tenantId,
        learnerId: work.learnerId,
        tutorSlug: assignment.tutorSlug,
        eventType: STUDIO_REVIEW_EVENT,
        stepId: work.stepOccurrenceId,
        clientEventId: `lsr:${work.id}:${checked.attemptKey}`,
        payload: { format: "LESSON_STUDIO_V1", workId: work.id, attemptKey: checked.attemptKey, revision: checked.revision, decision, fromReasonCode: checked.receipt.reasonCode, receipt: reviewed.receipt, check: reviewed.check },
      });
      await tx
        .update(lessonSessions)
        .set({ sessionData: { ...data, studio: { ...data.studio, steps: { ...data.studio.steps, [work.stepOccurrenceId]: { ...ledger, checked: reviewed } }, updatedAt: now } } })
        .where(eq(lessonSessions.id, work.lessonSessionId));
      return { body: { contract: LESSON_CHECK_CONTRACT, workId: work.id, decision, check: reviewed.check, workReceipt: reviewed.receipt, transferOffered: studioTransferOffered(reviewed.check.status), revision: checked.revision } };
    });
    if ("refusal" in outcome) return sendRefusal(reply, outcome.refusal as LessonStudioRefusal);
    await emitLessonAudit({
      db,
      request,
      eventType: "LESSON_STUDIO_WORK_REVIEWED",
      tenantId: work.tenantId,
      learnerId: work.learnerId,
      sessionId: work.lessonSessionId,
      resourceType: "lesson_studio_step_work",
      resourceId: work.stepOccurrenceId,
      details: { workId: work.id, decision, status: outcome.body.check.status },
    });
    return reply.send(outcome.body);
  });

  // ---- Journey load and advance: LessonJourneyHost -------------------------
  app.post(`${LESSON_STUDIO_BASE}/journey`, {
    schema: { tags: ["LessonStudio"], operationId: "loadLessonStudioJourney", summary: "Load the server's cursor for an accepted aivo.lesson.v1 sequence (aivo.lesson-journey.v1)", response: RESPONSES },
  }, async (request, reply) => {
    const parsed = lessonJourneyLoadRequestSchema.safeParse(request.body);
    if (!parsed.success) return sendRefusal(reply, { code: "invalid_request", reason: "journey_body_invalid" });
    const first = parsed.data.sequence.steps[0]!;
    const { expectedGenerationId, ...pins } = first;
    const ctx = await studioStepContext(request, db, { ...pins, generationId: expectedGenerationId }, { action: "read", compile: true });
    if (isRefusal(ctx)) return sendRefusal(reply, ctx);
    const sequenceMatches = JSON.stringify(parsed.data.sequence.steps) === JSON.stringify(ctx.compiled!.steps.map((step) => ({ ...pinsOf(step), expectedGenerationId: step.generationId })));
    if (!sequenceMatches) return sendRefusal(reply, { code: "generation_not_found", reason: "sequence_mismatch" });
    const session = await sessionForStep(db, ctx, "share");
    if (!session) return sendRefusal(reply, notFound);
    const document: LessonJourneyDocument = journeyDocumentFor(ctx, session.data, "loaded");
    return reply.send(lessonJourneyDocumentSchema.parse(document));
  });

  app.post(`${LESSON_STUDIO_BASE}/journey/advance`, {
    schema: { tags: ["LessonStudio"], operationId: "advanceLessonStudioJourney", summary: "Advance the server's cursor of an accepted aivo.lesson.v1 sequence (aivo.lesson-journey.v1)", response: RESPONSES },
  }, async (request, reply) => {
    const parsed = lessonJourneyAdvanceRequestSchema.safeParse(request.body);
    if (!parsed.success) return sendRefusal(reply, { code: "invalid_request", reason: "journey_body_invalid" });
    const advance = parsed.data.advance;
    const { expectedGenerationId, ...pins } = advance.step;
    const ctx = await studioStepContext(request, db, { ...pins, generationId: expectedGenerationId }, { action: "write", compile: true, studio: { id: advance.studioId, version: advance.studioVersion } });
    if (isRefusal(ctx)) return sendRefusal(reply, ctx);
    const sequenceMatches = JSON.stringify(advance.sequence.steps) === JSON.stringify(ctx.compiled!.steps.map((step) => ({ ...pinsOf(step), expectedGenerationId: step.generationId })));
    if (!sequenceMatches || advance.stepIndex !== ctx.stepIndex) return sendRefusal(reply, { code: "generation_not_found", reason: "sequence_mismatch" });
    const result = await advanceStudioJourney(db, ctx);
    if (isRefusal(result)) return sendRefusal(reply, result);
    await emitLessonAudit({
      db,
      request,
      eventType: "LESSON_STUDIO_JOURNEY_ADVANCED",
      tenantId: ctx.assignment.tenantId,
      learnerId: ctx.assignment.learnerId,
      sessionId: ctx.lessonSessionId,
      resourceType: "lesson_studio_journey",
      resourceId: ctx.occurrences[ctx.stepIndex] ?? null,
      details: { generationId: ctx.generation.generationId, stepIndex: ctx.stepIndex },
    });
    return reply.send(lessonJourneyDocumentSchema.parse(result));
  });
}

function pinsOf(step: ServedLessonDelivery) {
  return {
    learnerKey: step.learnerKey,
    assignmentId: step.assignmentId,
    occurrenceId: step.occurrenceId,
    profileRevision: step.profileRevision,
    objectiveId: step.objectiveId,
    objectiveVersion: step.objectiveVersion,
    rubricId: step.rubricId,
    rubricVersion: step.rubricVersion,
  };
}

/** Combine saved learner fields with the server-owned attempts and current check. */
async function servedSessionTx(tx: any, ctx: StudioStepContext, ledger: StudioStepLedger, stored: StudioSession): Promise<StudioSession> {
  const attempts = await attemptsOf(tx, ctx);
  const checkedNow = ledger.checked && ledger.checked.workDigest === ledger.workDigest ? ledger.checked.check : undefined;
  return { ...stored, ...(attempts.first ? { first: attempts.first } : {}), ...(attempts.last ? { last: attempts.last } : {}), ...(checkedNow ? { check: checkedNow } : {}) };
}

export { journeyStepStateFor, studioCheckStatusFor, stepAdvanceable };
