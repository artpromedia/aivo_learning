/**
 * aivo.lesson.v1 studio routes (content discriminator LESSON_STUDIO_V1,
 * order LS-3): the documents of `@aivo/lesson-studio`, and nothing else.
 *
 *   POST /api/learning/lesson-studio/prepare           → aivo.lesson-sequence.v1
 *   POST /api/learning/lesson-studio/delivery          → aivo.lesson-delivery.v1
 *   POST /api/learning/lesson-studio/work              → aivo.lesson-work.v1 (load)
 *   PUT  /api/learning/lesson-studio/work              → aivo.lesson-work.v1 (save)
 *   POST /api/learning/lesson-studio/check             → aivo.lesson-check.v1
 *   POST /api/learning/lesson-studio/journey           → aivo.lesson-journey.v1 (load)
 *   POST /api/learning/lesson-studio/journey/advance   → aivo.lesson-journey.v1 (advance)
 *
 * plus one service-only route that authorizes a studio assignment for a
 * learner (the "internal prepare": the host-authored objective, criteria,
 * key, plan and resource map), which no learner client calls.
 *
 * Every learner route authenticates and authorizes the learner exactly as
 * the lesson-shell routes do (`checkLearnerAccess`, "write" for a change),
 * re-reads the consent gate (an approved brain state, a governing profile
 * whose authority is not withdrawn) and, on prepare, the entitlement and
 * weekly usage (`resolveSessionAccess`). Every refusal is one of the
 * fourteen `aivo.lesson-error.v1` codes with its status, except the
 * platform's discovery release hold: a managed learner whose discovery is
 * not approved (`discovery_brain_gate`) is answered, on every learner route
 * right after authorization and before any generation, replay, work, check
 * or journey, 409 { error: "discovery_review_required",
 * state: "missing_brain" } — the lesson shell's and the homework helper's
 * body, not a lesson-error document. A generation, a
 * step key or an assignment that belongs to another learner or tenant is
 * answered exactly like one that does not exist (`generation_not_found`).
 */
import { createHash } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, eq, isNotNull } from "drizzle-orm";
import { learners, lessonStudioAssignments, lessonStudioGenerations } from "@aivo/db";
import { ALL_TUTOR_KEYS, getSubjectsForTutor, type TutorKey } from "@aivo/billing-entitlements";
import { resolveSessionAccess } from "@aivo/entitlement-runtime";
import {
  STUDIO_RESPONSE_MODES,
  lessonSequenceDocumentSchema,
  type LessonEnvelope,
  type LessonErrorCode,
} from "@aivo/lesson-studio";
import { checkLearnerAccess } from "../lib/tenant.js";
import { resolveSelfLearner } from "../lib/learning-experience.js";
import { emitLessonAudit } from "../lib/audit.js";
import { learningRouteLog } from "../lib/route-log.js";
import { recordLessonServingRefusal } from "../lib/metrics.js";
import { lessonServingDecision } from "../services/lesson-script-mode.js";
import { lessonSequenceDocument } from "../services/generated-studio-wire.js";
import { prepareStudioExplainer } from "../services/lesson-studio-explainer.js";
import { readDiscoveryRelease, type DiscoveryRelease } from "../services/discovery-release.js";
import type { StoredGeneratedLesson } from "../services/generated-studio-v1/index.js";
import {
  STUDIO_HOST_KEY_CONTRACT,
  STUDIO_TOOLS_ALL,
  ensureStudioAssignmentForOccurrence,
  occurrencePinOf,
  resolveStudioPlan,
  studioConstraintsKeptByZero,
  studioStepOccurrences,
  type ResolvedStudioPlan,
  type StudioAssignmentRow,
  type StudioHostKey,
  type StudioModelConstraint,
  type StudioPlanRecord,
  type StudioRubric,
} from "../services/lesson-studio-plan.js";
import {
  DISCOVERY_REVIEW_REQUIRED,
  lessonStudioErrorReply,
  lessonStudioGenerationService,
  refusalForRuntimeError,
  rubricDefinition,
  studioServingReceipt,
  studioServingRefusal,
  type LessonStudioRefusal,
} from "../services/lesson-studio-generation.js";
import { registerLessonStudioWorkRoutes } from "./lesson-studio-work.js";
import { isFreshStudioFailure, fillStudioReserve, serveStudioReserve, studioReserveForIepOutage, type IepOutageStudioReserve, type ServedStudioReserve } from "../services/lesson-studio-reserve.js";
import { backgroundRefillEnabled, enqueueReserveWork, lessonFreshDeadlineMs, readyTutorsFor, reserveProfileRevision } from "../services/lesson-reserve.js";
import { recordReserveClaimed, recordReserveEmpty } from "../lib/metrics.js";
import { gateServedStudioLesson, studioEnvelopeGateMeasured, unifiedEnvelopeGatesEnabled } from "../services/served-lesson-gate.js";
import { shuffleStudioDelivery } from "../services/studio-choice-shuffle.js";
import { choiceShuffleEnabled } from "./lesson-shell.js";
import { getTutorShell } from "@aivo/lesson-shell";

const LOOSE = { type: "object", additionalProperties: true } as const;
const RESPONSES = { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE, 409: LOOSE, 422: LOOSE, 503: LOOSE };
export const LESSON_STUDIO_BASE = "/api/learning/lesson-studio" as const;

/* --------------------------------- Shared --------------------------------- */

export function sendRefusal(reply: FastifyReply, refusal: LessonStudioRefusal): FastifyReply {
  const { status, body } = lessonStudioErrorReply(refusal);
  return reply.code(status).send(body);
}

export interface AuthorizedStudioLearner {
  tenantId: string;
  learnerId: string;
  /** The caller acts as the learner (a learner token), not as an adult or a service. */
  callerIsLearner: boolean;
  callerIsService: boolean;
}

/**
 * The lesson-shell authorization, in this contract's words: no valid caller
 * is `unauthorized`; a learner the caller may not act for is
 * `generation_not_found`, the same answer as a learner that does not exist.
 */
export async function authorizeStudioLearner(request: FastifyRequest, db: any, learnerId: string, action: "read" | "write"): Promise<AuthorizedStudioLearner | LessonStudioRefusal> {
  const check = await checkLearnerAccess(request, db, learnerId, action);
  if (!check.ok) {
    if (check.status === 401) return { code: "unauthorized" };
    if (check.unavailable) return { code: "lesson_generation_unavailable", reason: "access_check_unavailable" };
    return { code: "generation_not_found" };
  }
  // Discovery release, as lesson-shell prepare: a managed learner whose
  // discovery is not approved is served no studio lesson (no generation,
  // replay, work, check or journey). A gate that cannot be read serves
  // nothing either (the contract's retryable 503).
  let release: DiscoveryRelease;
  try {
    release = await readDiscoveryRelease(db, check.access.tenantId, learnerId);
  } catch {
    return { code: "lesson_generation_unavailable", reason: "discovery_release_unavailable" };
  }
  if (release.managed && !release.active_revision_id) return { code: DISCOVERY_REVIEW_REQUIRED };
  const role = String((request as { auth?: { role?: string } }).auth?.role ?? "").toUpperCase();
  return {
    tenantId: check.access.tenantId,
    learnerId,
    callerIsLearner: check.access.relationship === "self" || role === "LEARNER",
    callerIsService: check.access.relationship === "service",
  };
}

export const isRefusal = (value: unknown): value is LessonStudioRefusal =>
  !!value && typeof value === "object" && "code" in value && !("tenantId" in value) && !("plan" in value && "ok" in value);

/** The step aliases a stored lesson uses that the assignment's resource map no longer authorizes. */
export function unboundAssets(stored: StoredGeneratedLesson, resolved: ResolvedStudioPlan, occurrences: readonly string[]): { asset: "visual" | "audio" | "instrument"; occurrenceId?: string } | null {
  const assets = resolved.plan.assets ?? {};
  for (const [index, step] of stored.lesson.steps.entries()) {
    const occurrenceId = occurrences[index];
    if (step.imageAsset && !Object.hasOwn(assets.images ?? {}, step.imageAsset)) return { asset: "visual", ...(occurrenceId ? { occurrenceId } : {}) };
    if (step.audioAsset && !Object.hasOwn(assets.audio ?? {}, step.audioAsset)) return { asset: "audio", ...(occurrenceId ? { occurrenceId } : {}) };
    if (step.instrumentRef && !Object.hasOwn(assets.instruments ?? {}, step.instrumentRef)) return { asset: "instrument", ...(occurrenceId ? { occurrenceId } : {}) };
  }
  return null;
}

/**
 * The plan to reopen an accepted generation with: today's plan, with the
 * resource map the generation was accepted under. The aliases the lesson
 * uses must still be authorized (checked first); an alias added since does
 * not disturb the stored generation's binding.
 */
/** Thrown inside prepare's generation step under an IEP outage: the reserve path, never a generation. */
const IEP_OUTAGE_RESERVE_ONLY = new Error("iep_outage_reserve_only");

export function pinnedPlan(resolved: ResolvedStudioPlan, generation: { generationId: string; provenance: unknown }): ResolvedStudioPlan {
  const planAssets = (generation.provenance as { planAssets?: ResolvedStudioPlan["plan"]["assets"] } | null)?.planAssets;
  return {
    ...resolved,
    plan: { ...resolved.plan, request: { ...resolved.plan.request, expectedGenerationId: generation.generationId }, ...(planAssets ? { assets: planAssets } : {}) },
  };
}

export { occurrencePinOf } from "../services/lesson-studio-plan.js";

export async function resolveForAssignment(db: any, assignment: StudioAssignmentRow, options: { expectedGenerationId?: string } = {}): Promise<ResolvedStudioPlan | LessonStudioRefusal> {
  const resolved = await resolveStudioPlan(db, assignment, options);
  if (!resolved.ok) {
    return { code: resolved.code, reason: resolved.reason, ...(resolved.permitted ? { extra: { permitted: resolved.permitted } } : {}) };
  }
  resolved.plan.request.occurrenceId = occurrencePinOf(assignment);
  return resolved;
}

/* ------------------------- Internal assignment body ----------------------- */

const PIN = { type: "string", minLength: 1, maxLength: 200, pattern: "^[A-Za-z0-9][A-Za-z0-9._:-]*$" } as const;
const TOOLS = { type: "string", enum: [...STUDIO_TOOLS_ALL] } as const;
const MODES = { type: "array", minItems: 1, maxItems: STUDIO_RESPONSE_MODES.length, uniqueItems: true, items: { type: "string", enum: [...STUDIO_RESPONSE_MODES] } } as const;
const text = (max: number) => ({ type: "string", minLength: 1, maxLength: max, pattern: "\\S" }) as const;
const RESOURCE_STATUS = { type: "string", enum: ["ready", "pending", "withdrawn"] } as const;
const strict = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", additionalProperties: false, required, properties }) as const;

/** The internal prepare's body: the host-authored assignment. */
const ASSIGNMENT_BODY = strict(
  {
    learnerId: { type: "string", format: "uuid" },
    assignmentId: PIN,
    occurrenceId: PIN,
    taskOccurrenceId: { type: "string", format: "uuid" },
    tutorSlug: { type: "string", minLength: 1, maxLength: 64 },
    objective: strict(
      { id: PIN, version: PIN, text: text(900), graphSkillId: { type: ["string", "null"], maxLength: 128 }, standardCodes: { type: "array", maxItems: 12, items: { type: "string", minLength: 1, maxLength: 64 } } },
      ["id", "version", "text"],
    ),
    rubric: strict(
      {
        id: PIN,
        version: PIN,
        criteria: { type: "array", minItems: 1, maxItems: 12, items: strict({ id: PIN, text: text(450), tools: { type: "array", minItems: 1, maxItems: 7, uniqueItems: true, items: TOOLS } }, ["id", "text"]) },
        definition: strict({ formId: { type: "string", minLength: 1, maxLength: 200 }, version: { type: "integer", minimum: 1 } }, ["formId", "version"]),
        allowedModes: MODES,
      },
      ["id", "version", "allowedModes"],
    ),
    scoring: {
      type: ["object", "null"],
      additionalProperties: false,
      required: ["contract"],
      properties: {
        contract: { type: "string", enum: [STUDIO_HOST_KEY_CONTRACT] },
        quantities: { type: "array", maxItems: 16, items: strict({ referent: { type: "array", minItems: 1, maxItems: 8, items: { type: "string", minLength: 1, maxLength: 80 } }, value: { type: "number" }, unit: { type: "string", maxLength: 40 } }, ["referent", "value"]) },
        choices: strict({ correct: { type: "array", minItems: 1, maxItems: 10, items: { type: "string", minLength: 1, maxLength: 200 } } }, ["correct"]),
        sequence: { type: "array", minItems: 2, maxItems: 10, items: { type: "string", minLength: 1, maxLength: 200 } },
        disclosures: { type: "array", maxItems: 16, items: { type: "string", minLength: 1, maxLength: 200 } },
        utterances: { type: "array", minItems: 1, maxItems: 8, items: { type: "string", minLength: 1, maxLength: 200 } },
        constraints: {
          type: "array",
          minItems: 1,
          maxItems: 8,
          items: strict(
            {
              terms: { type: "array", minItems: 1, maxItems: 6, items: strict({ referent: { type: "array", minItems: 1, maxItems: 8, items: { type: "string", minLength: 1, maxLength: 80 } }, coefficient: { type: "integer", minimum: -100, maximum: 100, not: { const: 0 } } }, ["referent", "coefficient"]) },
              op: { type: "string", enum: ["eq", "le", "ge"] },
              value: { type: "integer", minimum: -10000, maximum: 10000 },
            },
            ["terms", "op", "value"],
          ),
        },
        // LS2: the subject-native checker for a compose step (`@aivo/scoring` subject-checker/1).
        subject: {
          oneOf: [
            strict({ kind: { const: "math_equivalence" }, accept: { type: "array", minItems: 1, maxItems: 16, items: { type: "string", minLength: 1, maxLength: 200 } }, operands: { type: "array", maxItems: 4, items: { type: "string", minLength: 1, maxLength: 80 } }, operation: { type: "string", enum: ["add", "subtract", "multiply", "divide"] }, simplest: { type: "boolean" }, variables: { type: "array", maxItems: 4, items: { type: "string", pattern: "^[a-z]$" } } }, ["kind", "accept"]),
            strict({ kind: { const: "science_cer" }, claimTerms: { type: "array", minItems: 1, maxItems: 16, items: { type: "string", minLength: 1, maxLength: 200 } }, evidence: { type: "array", minItems: 1, maxItems: 16, items: { type: ["string", "number"] } }, conceptTerms: { type: "array", minItems: 1, maxItems: 16, items: { type: "string", minLength: 1, maxLength: 200 } } }, ["kind", "claimTerms", "evidence", "conceptTerms"]),
            strict({ kind: { const: "ela_evidence" }, passage: { type: "string", minLength: 1, maxLength: 4000 }, claimTerms: { type: "array", maxItems: 16, items: { type: "string", minLength: 1, maxLength: 200 } }, minQuoteWords: { type: "integer", minimum: 2, maximum: 20 } }, ["kind", "passage"]),
            strict({ kind: { const: "code_output" }, expected: { type: "string", minLength: 1, maxLength: 2000 }, caseSensitive: { type: "boolean" } }, ["kind", "expected"]),
            strict({ kind: { const: "rhythm_pattern" }, target: { type: "array", minItems: 2, maxItems: 32, items: { type: "integer", enum: [0, 1] } } }, ["kind", "target"]),
            strict({ kind: { const: "language_acceptance" }, accept: { type: "array", minItems: 1, maxItems: 16, items: { type: "string", minLength: 1, maxLength: 200 } }, locale: { type: "string", maxLength: 35 } }, ["kind", "accept"]),
          ],
        },
      },
    },
    plan: strict(
      {
        subject: text(160),
        subjectSlug: { type: "string", pattern: "^[a-z][a-z0-9_-]{0,63}$" },
        targetGrade: { type: ["string", "null"], maxLength: 12 },
        stepCount: { type: "integer", minimum: 1, maximum: 8 },
        allowedTools: { type: "array", minItems: 1, maxItems: 7, uniqueItems: true, items: TOOLS },
        maxChoices: { type: "integer", minimum: 1, maximum: 12 },
        language: text(80),
        audienceBand: text(160),
        priorEvidence: text(650),
        supports: { type: "array", maxItems: 12, items: text(260) },
        sourceMaterials: { type: "array", maxItems: 8, items: strict({ label: text(160), text: { type: "string", minLength: 1, maxLength: 4000 } }, ["label", "text"]) },
        resources: strict({
          images: { type: "object", additionalProperties: strict({ status: RESOURCE_STATUS, uri: { type: "string", minLength: 1, maxLength: 2048 }, alt: { type: "string", minLength: 1, maxLength: 512 }, width: { type: "number", exclusiveMinimum: 0 }, height: { type: "number", exclusiveMinimum: 0 } }, ["status", "uri", "alt", "width", "height"]) },
          audio: {
            type: "object",
            additionalProperties: strict(
              { status: RESOURCE_STATUS, clips: { type: "array", minItems: 1, maxItems: 8, items: strict({ label: { type: "string", minLength: 1, maxLength: 512 }, text: { type: "string", minLength: 1, maxLength: 4000 }, uri: { type: "string", minLength: 1, maxLength: 2048 }, language: { type: "string", minLength: 1, maxLength: 80 } }, ["label"]) } },
              ["status", "clips"],
            ),
          },
          instruments: { type: "object", additionalProperties: strict({ status: RESOURCE_STATUS, instrument: { type: "object" } }, ["status", "instrument"]) },
        }),
        practiceStepIndexes: { type: "array", maxItems: 8, uniqueItems: true, items: { type: "integer", minimum: 0, maximum: 7 } },
      },
      ["subject", "subjectSlug", "stepCount", "allowedTools"],
    ),
  },
  ["learnerId", "assignmentId", "occurrenceId", "tutorSlug", "objective", "rubric", "plan"],
);

interface AssignmentBody {
  learnerId: string;
  assignmentId: string;
  occurrenceId: string;
  taskOccurrenceId?: string;
  tutorSlug: string;
  objective: { id: string; version: string; text: string; graphSkillId?: string | null; standardCodes?: string[] };
  rubric: { id: string; version: string; criteria?: Array<{ id: string; text: string; tools?: string[] }>; definition?: { formId: string; version: number }; allowedModes: string[] };
  scoring?: Record<string, unknown> | null;
  plan: StudioPlanRecord;
}

/** The learner's prepare body. */
const PREPARE_BODY = strict(
  {
    learnerId: { type: "string", format: "uuid" },
    assignmentId: PIN,
    occurrenceId: PIN,
    taskOccurrenceId: { type: "string", format: "uuid" },
    /** The generation the client already holds, when it holds one. */
    expectedGenerationId: { type: "string", minLength: 1, maxLength: 512 },
    /** Modes the learner asks to work in. Must be within the approved plan; it never widens it. */
    requestedInputModes: MODES,
  },
  ["learnerId"],
);

interface PrepareBody {
  learnerId: string;
  assignmentId?: string;
  occurrenceId?: string;
  taskOccurrenceId?: string;
  expectedGenerationId?: string;
  requestedInputModes?: string[];
}

const isTutorKey = (value: string): value is TutorKey => (ALL_TUTOR_KEYS as readonly string[]).includes(value);

/* ---------------------------------- Routes -------------------------------- */

export function registerLessonStudioRoutes(app: FastifyInstance, db: any): void {
  // ---- today-lesson-studio-source/v1: the Today composer's read ------------
  // GET /api/learning/lesson-studio/today-source
  // The signed-in LEARNER's own Today task occurrences whose assigned lesson
  // the served Studio opens: the ACTIVE studio assignments launched from a
  // Today occurrence. The learner comes from the verified token — there is
  // no learner id to supply — and the response carries join keys only, never
  // assignment content. Read-only; Today degrades to the stage without it.
  app.get(`${LESSON_STUDIO_BASE}/today-source`, {
    schema: {
      tags: ["LessonStudio"],
      operationId: "getLessonStudioTodaySource",
      summary: "Read the signed-in learner's Today occurrences served by the Lesson Studio",
      response: { 200: LOOSE, 401: LOOSE, 403: LOOSE },
    },
  }, async (request, reply) => {
    const self = await resolveSelfLearner(db, request, reply);
    if (!self) return;
    // STU-01: Today attaches the studio target only where prepare would serve it. When a fresh studio lesson
    // cannot be served for this tenant, only an assignment that already holds its generation (a reopen) opens.
    const canServeFresh = studioServingRefusal(lessonServingDecision(), process.env, { tenantId: self.tenantId }) === null;
    const rows: Array<{ taskOccurrenceId: string | null }> = await db
      .select({ taskOccurrenceId: lessonStudioAssignments.taskOccurrenceId })
      .from(lessonStudioAssignments)
      .where(and(
        eq(lessonStudioAssignments.tenantId, self.tenantId),
        eq(lessonStudioAssignments.learnerId, self.learnerId),
        eq(lessonStudioAssignments.status, "active"),
        isNotNull(lessonStudioAssignments.taskOccurrenceId),
        ...(canServeFresh ? [] : [isNotNull(lessonStudioAssignments.authorizedGenerationId)]),
      ))
      .limit(50);
    return {
      version: "today-lesson-studio-source/v1",
      learnerId: self.learnerId,
      asOf: new Date().toISOString(),
      taskOccurrenceIds: [...new Set(rows.map((row) => row.taskOccurrenceId).filter((id): id is string => id !== null))],
    };
  });

  // ---- Internal: authorize a studio assignment (service callers only) -----
  app.post(`${LESSON_STUDIO_BASE}/internal/assignments`, {
    attachValidation: true,
    schema: { tags: ["LessonStudio"], operationId: "authorizeLessonStudioAssignment", summary: "Authorize an aivo.lesson.v1 studio assignment for a learner (service only)", body: ASSIGNMENT_BODY, response: RESPONSES },
  }, async (request, reply) => {
    if ((request as { auth?: { role?: string } }).auth?.role !== "service") return sendRefusal(reply, { code: "unauthorized" });
    if (request.validationError) return sendRefusal(reply, { code: "invalid_request", reason: "assignment_body_invalid" });
    const body = request.body as AssignmentBody;
    if (!isTutorKey(body.tutorSlug)) return sendRefusal(reply, { code: "invalid_request", reason: "unknown_tutor" });
    const [learner] = await db.select({ id: learners.id, tenantId: learners.tenantId }).from(learners).where(eq(learners.id, body.learnerId)).limit(1);
    if (!learner) return sendRefusal(reply, { code: "generation_not_found" });
    if (body.plan.practiceStepIndexes?.some((i: number) => i >= body.plan.stepCount)) return sendRefusal(reply, { code: "invalid_request", reason: "plan_invalid" });
    // A model key the empty model already keeps would credit a learner who built nothing.
    const constraints = (body.scoring as { constraints?: StudioModelConstraint[] } | null | undefined)?.constraints;
    if (constraints?.length && studioConstraintsKeptByZero(constraints)) return sendRefusal(reply, { code: "invalid_request", reason: "host_key_constraints_trivial" });

    // The rubric: a registered constructed-response definition, or the host's own criteria.
    let rubric: Record<string, unknown>;
    if (body.rubric.definition) {
      const definition = rubricDefinition({ ...body.rubric, source: "registered_definition", criteria: [] } as never);
      if (!definition) return sendRefusal(reply, { code: "lesson_generation_unavailable", reason: "definition_not_registered" });
      rubric = {
        id: body.rubric.id,
        version: body.rubric.version,
        source: "registered_definition",
        criteria: body.rubric.criteria ?? definition.criteria.map((criterion) => ({ id: criterion.id, text: criterion.statement.slice(0, 450) })),
        allowedModes: body.rubric.allowedModes,
        definition: body.rubric.definition,
      };
    } else if (body.rubric.criteria?.length) {
      rubric = { id: body.rubric.id, version: body.rubric.version, source: "host_authored", criteria: body.rubric.criteria, allowedModes: body.rubric.allowedModes };
    } else {
      return sendRefusal(reply, { code: "lesson_generation_unavailable", reason: "rubric_missing" });
    }

    const content = { objective: { ...body.objective, graphSkillId: body.objective.graphSkillId ?? null, standardCodes: body.objective.standardCodes ?? [] }, rubric, scoring: body.scoring ?? null, plan: body.plan as StudioPlanRecord };
    const result = await db.transaction(async (tx: any) => {
      const [existing] = await tx
        .select()
        .from(lessonStudioAssignments)
        .where(and(eq(lessonStudioAssignments.tenantId, learner.tenantId), eq(lessonStudioAssignments.learnerId, learner.id), eq(lessonStudioAssignments.assignmentId, body.assignmentId), eq(lessonStudioAssignments.occurrenceId, body.occurrenceId)))
        .for("update");
      if (!existing) {
        const [row] = await tx
          .insert(lessonStudioAssignments)
          .values({
            tenantId: learner.tenantId,
            learnerId: learner.id,
            assignmentId: body.assignmentId,
            occurrenceId: body.occurrenceId,
            taskOccurrenceId: body.taskOccurrenceId ?? null,
            tutorSlug: body.tutorSlug,
            ...content,
            stepOccurrences: [],
            createdBy: String((request.headers["x-internal-service"] as string | undefined) ?? "service").slice(0, 64),
          })
          .returning();
        const [bound] = await tx.update(lessonStudioAssignments).set({ stepOccurrences: studioStepOccurrences(row.id, body.plan.stepCount) }).where(eq(lessonStudioAssignments.id, row.id)).returning();
        return { row: bound, outcome: "created" as const };
      }
      const same = JSON.stringify([existing.objective, existing.rubric, existing.scoring ?? null, existing.plan]) === JSON.stringify([content.objective, content.rubric, content.scoring, content.plan]);
      if (same) return { row: existing, outcome: "unchanged" as const };
      // A re-authorization: a new approval version (a new occurrence pin, so a fresh generation); the accepted one is superseded.
      const superseded = Array.isArray(existing.supersededGenerations) ? [...(existing.supersededGenerations as unknown[])] : [];
      if (existing.authorizedGenerationId) superseded.push({ generationId: existing.authorizedGenerationId, approvalVersion: existing.approvalVersion, lessonSessionId: existing.lessonSessionId, supersededAt: new Date().toISOString() });
      const [row] = await tx
        .update(lessonStudioAssignments)
        .set({
          ...content,
          approvalVersion: existing.approvalVersion + 1,
          stepOccurrences: studioStepOccurrences(existing.id, body.plan.stepCount),
          authorizedGenerationId: null,
          lessonSessionId: null,
          profileRevisionPin: null,
          supersededGenerations: superseded,
          taskOccurrenceId: body.taskOccurrenceId ?? existing.taskOccurrenceId,
          updatedAt: new Date(),
        })
        .where(eq(lessonStudioAssignments.id, existing.id))
        .returning();
      return { row, outcome: "reauthorized" as const };
    });
    if (result.outcome !== "unchanged") {
      // The authorization state change is the auditable event (who may get
      // which generated lesson); an idempotent replay changes nothing.
      await emitLessonAudit({
        db,
        request,
        eventType: "LESSON_STUDIO_ASSIGNMENT_AUTHORIZED",
        tenantId: learner.tenantId,
        learnerId: learner.id,
        resourceType: "lesson_studio_assignment",
        resourceId: result.row.id,
        details: {
          assignmentId: result.row.assignmentId,
          occurrenceId: result.row.occurrenceId,
          approvalVersion: result.row.approvalVersion,
          outcome: result.outcome,
          tutorSlug: result.row.tutorSlug,
          createdBy: result.row.createdBy,
        },
      });
    }
    return { assignmentId: result.row.assignmentId, occurrenceId: result.row.occurrenceId, approvalVersion: result.row.approvalVersion, outcome: result.outcome };
  });

  // ---- Prepare / open: the sequence document -------------------------------
  app.post(`${LESSON_STUDIO_BASE}/prepare`, {
    attachValidation: true,
    schema: { tags: ["LessonStudio"], operationId: "prepareLessonStudioSequence", summary: "Open (generating once) the aivo.lesson.v1 sequence of an authorized studio assignment", body: PREPARE_BODY, response: RESPONSES },
  }, async (request, reply) => {
    const body = request.body as PrepareBody;
    if (request.validationError || Boolean(body.taskOccurrenceId) === Boolean(body.assignmentId && body.occurrenceId)) {
      return sendRefusal(reply, { code: "invalid_request", reason: "prepare_body_invalid" });
    }
    const who = await authorizeStudioLearner(request, db, body.learnerId, "write");
    if (isRefusal(who)) return sendRefusal(reply, who);
    const scope = and(eq(lessonStudioAssignments.tenantId, who.tenantId), eq(lessonStudioAssignments.learnerId, who.learnerId));
    let [assignment] = (await db
      .select()
      .from(lessonStudioAssignments)
      .where(
        body.taskOccurrenceId
          ? and(scope, eq(lessonStudioAssignments.taskOccurrenceId, body.taskOccurrenceId))
          : and(scope, eq(lessonStudioAssignments.assignmentId, body.assignmentId!), eq(lessonStudioAssignments.occurrenceId, body.occurrenceId!)),
      )
      .limit(1)) as StudioAssignmentRow[];
    if (!assignment && body.taskOccurrenceId) {
      // STU-01: never create a studio assignment the studio could not serve.
      const unservable = studioServingRefusal(lessonServingDecision(), process.env, { tenantId: who.tenantId });
      if (unservable) return sendRefusal(reply, unservable);
      try {
        const materialized = await ensureStudioAssignmentForOccurrence(db, {
          tenantId: who.tenantId,
          learnerId: who.learnerId,
          taskOccurrenceId: body.taskOccurrenceId,
          createdBy: "prepare_planner",
        });
        if (materialized) assignment = materialized.assignment;
      } catch {
        /* occurrence table optional in unit tests */
      }
    }
    if (!assignment || assignment.status !== "active") return sendRefusal(reply, { code: "generation_not_found" });

    const decision = lessonServingDecision();
    const refuse = (refusal: LessonStudioRefusal) => {
      recordLessonServingRefusal({ code: refusal.code, reason: refusal.reason ?? refusal.code, tutorSlug: assignment.tutorSlug });
      learningRouteLog.logger.info(
        {
          event: "lesson_serving_refused",
          format: "LESSON_STUDIO_V1",
          code: refusal.code,
          reason: refusal.reason ?? null,
          receipt: studioServingReceipt({ decision, tenantId: who.tenantId, tutorSlug: assignment.tutorSlug, refusal: { code: refusal.code, reason: refusal.reason ?? refusal.code } }),
        },
        "lesson studio prepare refused",
      );
      return sendRefusal(reply, refusal);
    };

    // Entitlement and weekly usage: the same policy as lesson-shell prepare.
    const allowUngated = String(process.env.AIVO_ALLOW_UNGATED_TUTORS ?? "").toLowerCase() === "true";
    if (!who.callerIsService && !allowUngated) {
      const subjectId = getSubjectsForTutor(assignment.tutorSlug as TutorKey)[0] ?? null;
      if (subjectId) {
        const { access } = await resolveSessionAccess(db, { learnerId: who.learnerId, tenantId: who.tenantId, tutorKey: assignment.tutorSlug as TutorKey, subjectId, requestedAt: new Date() });
        if (!access.allowed) return refuse({ code: "lesson_generation_unavailable", reason: access.denialReason === "quota_exhausted" ? "weekly_limit_reached" : "subscription_needed" });
      }
    }

    const resolvedOrRefusal = await resolveForAssignment(db, assignment);
    // S8 / WS4.2: the IEP could not be read. Only a reserve lesson built under
    // the last known-good IEP context may be served; otherwise the refusal stands.
    let iepOutage: (IepOutageStudioReserve & { refusal: LessonStudioRefusal }) | null = null;
    if (isRefusal(resolvedOrRefusal)) {
      if (resolvedOrRefusal.reason !== "iep_temporarily_unavailable" || assignment.authorizedGenerationId) return refuse(resolvedOrRefusal);
      const eligible = await studioReserveForIepOutage(db, { assignment }).catch(() => null);
      if (!eligible) {
        learningRouteLog.logger.warn(
          { event: "lesson_studio.iep_outage_no_eligible_reserve", assignmentId: assignment.assignmentId },
          "IEP unreadable and no reserve lesson built under the known-good IEP context; refused",
        );
        return refuse(resolvedOrRefusal);
      }
      iepOutage = { ...eligible, refusal: resolvedOrRefusal };
    }
    const resolved = iepOutage ? iepOutage.resolved : (resolvedOrRefusal as Exclude<typeof resolvedOrRefusal, LessonStudioRefusal>);
    if (body.requestedInputModes?.some((mode) => !(resolved.plan.presentation.inputModes as readonly string[]).includes(mode))) {
      return refuse({ code: "response_mode_not_permitted", reason: "requested_mode_outside_plan", extra: { permitted: [...resolved.plan.presentation.inputModes] } });
    }

    const superseded = (Array.isArray(assignment.supersededGenerations) ? assignment.supersededGenerations : []) as Array<{ generationId: string }>;
    if (body.expectedGenerationId && body.expectedGenerationId !== assignment.authorizedGenerationId) {
      if (superseded.some((s) => s.generationId === body.expectedGenerationId) && assignment.authorizedGenerationId) {
        return refuse({ code: "stale_generation", reason: "superseded", extra: { current: { generationId: assignment.authorizedGenerationId } } });
      }
      if (!superseded.some((s) => s.generationId === body.expectedGenerationId)) return refuse({ code: "generation_not_found" });
    }

    const service = lessonStudioGenerationService();
    let runPlan = resolved;
    const reopen = Boolean(assignment.authorizedGenerationId) && assignment.profileRevisionPin === resolved.plan.request.profileRevision;
    if (reopen) {
      const [generation] = await db.select().from(lessonStudioGenerations).where(and(eq(lessonStudioGenerations.generationId, assignment.authorizedGenerationId!), eq(lessonStudioGenerations.tenantId, who.tenantId))).limit(1);
      // A pinned resume never generates: a missing record is not found (the runtime's resume_missing).
      if (!generation) return refuse({ code: "generation_not_found", reason: "resume_missing" });
      const missing = unboundAssets(generation.record as StoredGeneratedLesson, resolved, assignment.stepOccurrences as string[]);
      if (missing) return refuse({ code: "asset_unavailable", reason: "alias_unbound", extra: missing });
      runPlan = pinnedPlan(resolved, generation);
    } else {
      // A fresh generation (none yet, or the approved profile / access plan changed since): the serving gate first.
      const gate = studioServingRefusal(decision, process.env, { tenantId: who.tenantId });
      if (gate) return refuse(gate);
    }

    let result;
    let reserveServed: ServedStudioReserve | null = null;
    const deadlineMs = lessonFreshDeadlineMs();
    const idempotencyKeyRaw = request.headers["idempotency-key"];
    const requestKey = typeof idempotencyKeyRaw === "string" && idempotencyKeyRaw.trim() ? idempotencyKeyRaw.trim().slice(0, 200) : null;
    try {
      // Generated-lesson reserve: a fresh generation has a deadline; a reopen never generates and has none.
      // Under an IEP outage nothing is generated: only the eligible reserve lesson.
      if (iepOutage) throw IEP_OUTAGE_RESERVE_ONLY;
      result = await service.run({ db, assignment, resolved: runPlan, decision, ...(reopen ? {} : { signal: AbortSignal.timeout(deadlineMs) }) });
    } catch (err) {
      if (reopen || (err !== IEP_OUTAGE_RESERVE_ONLY && !isFreshStudioFailure(err))) return refuse(refusalForRuntimeError(err));
      // The fresh lesson could not be produced in time: the reserve lesson
      // made ahead for THIS occurrence, published exactly as a fresh one.
      try {
        reserveServed = await serveStudioReserve(db, {
          assignment,
          resolved,
          decision,
          requestKey,
          ...(iepOutage ? { learnerContextDigest: iepOutage.learnerContextDigest, accept: iepOutage.accept } : {}),
        });
      } catch (claimErr) {
        learningRouteLog.logger.warn({ event: "lesson_reserve.claim_failed", format: "LESSON_STUDIO_V1", err: claimErr }, "studio reserve claim failed");
        reserveServed = null;
      }
      if (!reserveServed) {
        recordReserveEmpty({ tutorSlug: assignment.tutorSlug, format: "lesson_studio_v1" });
        learningRouteLog.logger.info({ event: "lesson_reserve_empty", format: "LESSON_STUDIO_V1", tutorSlug: assignment.tutorSlug }, "no matching studio reserve lesson was ready");
        if (iepOutage) {
          learningRouteLog.logger.warn(
            { event: "lesson_studio.iep_outage_no_eligible_reserve", assignmentId: assignment.assignmentId },
            "IEP unreadable and the eligible reserve lesson could not be claimed; refused",
          );
          return refuse(iepOutage.refusal);
        }
        const refusal = refusalForRuntimeError(err);
        if (refusal.code === "lesson_generation_unavailable") {
          const readyTutors = await readyTutorsFor(db, {
            tenantId: who.tenantId,
            learnerId: who.learnerId,
            profileRevision: reserveProfileRevision({
              approvedRevisionId: resolved.server.profileRevisionId,
              brain: { id: resolved.server.brainStateId, version: resolved.server.brainVersion },
              confirmedSupports: resolved.server.confirmedSupports,
            }),
            excludeTutorSlug: assignment.tutorSlug,
            subjectOf: (slug) => (isTutorKey(slug) ? getTutorShell(slug)?.subject ?? null : null),
          });
          if (readyTutors.length) return refuse({ ...refusal, extra: { ...(refusal.extra ?? {}), readyTutors } });
        }
        return refuse(refusal);
      }
      const [bound] = (await db.select().from(lessonStudioAssignments).where(eq(lessonStudioAssignments.id, assignment.id)).limit(1)) as StudioAssignmentRow[];
      runPlan = pinnedPlan(resolved, reserveServed.publication.row);
      try {
        result = await service.run({ db, assignment: bound ?? assignment, resolved: runPlan, decision });
      } catch (reopenErr) {
        return refuse(refusalForRuntimeError(reopenErr));
      }
      recordReserveClaimed({ tutorSlug: assignment.tutorSlug, format: "lesson_studio_v1", cause: err instanceof Error && /cancelled/.test(err.message) ? "fresh_deadline" : "fresh_failed" });
      learningRouteLog.logger.info(
        { event: "lesson_reserve_claimed", format: "LESSON_STUDIO_V1", tutorSlug: assignment.tutorSlug, reserveItemId: reserveServed.item.id, generationId: reserveServed.item.generationId },
        "a studio reserve lesson was served because a fresh lesson could not be produced in time",
      );
      await emitLessonAudit({
        db,
        request,
        eventType: "LESSON_RESERVE_CLAIMED",
        tenantId: who.tenantId,
        learnerId: who.learnerId,
        sessionId: reserveServed.publication.lessonSessionId,
        resourceType: "lesson_reserve_item",
        resourceId: reserveServed.item.id,
        details: { tutorSlug: assignment.tutorSlug, generationId: reserveServed.item.generationId, planDay: reserveServed.item.planDay, format: "LESSON_STUDIO_V1", metering: "learner_at_claim" },
      });
    }
    // Refill the studio reserve in the background after a claim or a fresh publication.
    if (!reopen && backgroundRefillEnabled()) {
      enqueueReserveWork(() => fillStudioReserve(db, { tenantId: who.tenantId, learnerId: who.learnerId, trigger: reserveServed ? "claim" : "fresh_serve" }, { resolve: resolveForAssignment }));
    }
    const baseDocument = lessonSequenceDocument({
      plan: runPlan.plan,
      compiled: result.compiled,
      stored: { generationId: result.stored.generationId, contentSha256: result.stored.contentSha256 },
      evidence: result.evidence,
    });
    let envelope: LessonEnvelope | undefined;
    const enforceEnvelopeGate = unifiedEnvelopeGatesEnabled();
    if (enforceEnvelopeGate || studioEnvelopeGateMeasured()) {
      const gate = await gateServedStudioLesson(db, {
        tenantId: who.tenantId,
        learnerId: who.learnerId,
        envelopeId: `lesson-studio:${result.stored.generationId}`,
        // The envelope is of what the learner is served: the shuffled choice order.
        deliveries: choiceShuffleEnabled()
          ? result.compiled.steps.map((step) => shuffleStudioDelivery(step, { learnerId: who.learnerId, attempt: result.stored.generationId }))
          : result.compiled.steps,
        studioInput: {
          plan: runPlan.plan,
          lesson: result.stored.lesson,
          publicContext: undefined,
          criteria: (assignment.rubric as StudioRubric).criteria,
          hostKey: (assignment.scoring as StudioHostKey | null) ?? null,
          definitionValues: null,
          goalStatements: runPlan.goalStatements,
          siblings: [],
          practiceStepIndexes: (assignment.plan as { practiceStepIndexes?: number[] } | null)?.practiceStepIndexes ?? [],
        },
        targetObjective: baseDocument.sequence.title,
        studioAudience: runPlan.context?.audienceBand,
        targetGrade: String(runPlan.plan.grade),
        deliveryLevel: runPlan.server.readingLevel,
        locale: runPlan.server.locale,
        learnerContextDigest:
          runPlan.server.learnerContextFingerprint ??
          createHash("sha256").update(`${who.learnerId}:${runPlan.plan.request.profileRevision}`).digest("hex"),
        requiredAccommodations: runPlan.requiredAccommodations,
        contentModel: result.stored.modelVersion ?? null,
      });
      if (!gate.ok && !enforceEnvelopeGate) {
        learningRouteLog.logger.warn(
          { event: "lesson_studio_prepare_envelope_gate_measured", outcome: "failed", generationId: result.stored.generationId, failedGates: gate.failedGates },
          "studio prepare failed the envelope gate (measure-only; served)",
        );
      } else if (!gate.ok) {
        learningRouteLog.logger.warn(
          {
            event: "lesson_studio_prepare_envelope_gate_failed",
            generationId: result.stored.generationId,
            failedGates: gate.failedGates,
          },
          "studio prepare failed the unified envelope gate; refusing to serve",
        );
        return reply.code(503).send({
          error: "lesson_gate_failed",
          code: "lesson_gate_failed",
          retryable: true,
          failedGates: gate.failedGates,
        });
      }
      if (enforceEnvelopeGate) envelope = gate.envelope ?? undefined;
    }
    // An adult-only provenance receipt rides with a reserve serve; the lesson renders as normal.
    const document = reserveServed
      ? {
          ...baseDocument,
          ...(envelope ? { envelope } : {}),
          serveState: "reserve" as const,
          servingReceipt: {
            origin: "reserve_generation" as const,
            reserveItemId: reserveServed.item.id,
            generationId: result.stored.generationId,
            contentSha256: result.stored.contentSha256,
            contentGeneratedAt: reserveServed.item.createdAt.toISOString(),
          },
        }
      : { ...baseDocument, ...(envelope ? { envelope } : {}) };
    learningRouteLog.logger.info(
      {
        event: "lesson_serving_decided",
        format: "LESSON_STUDIO_V1",
        outcome: reopen ? "reopened" : reserveServed ? "reserve" : result.published ? "published" : "joined",
        generationId: result.stored.generationId,
        receipt: studioServingReceipt({ decision, tenantId: who.tenantId, tutorSlug: assignment.tutorSlug, served: { promptVersion: result.calls.at(-1)?.promptVersion ?? null, generationId: result.stored.generationId } }),
      },
      "lesson studio sequence served",
    );
    await emitLessonAudit({
      db,
      request,
      eventType: "LESSON_STUDIO_SEQUENCE_SERVED",
      tenantId: who.tenantId,
      learnerId: who.learnerId,
      sessionId: assignment.lessonSessionId ?? null,
      resourceType: "lesson_studio_generation",
      resourceId: result.stored.generationId,
      details: {
        assignmentId: assignment.assignmentId,
        occurrenceId: assignment.occurrenceId,
        approvalVersion: assignment.approvalVersion,
        tutorSlug: assignment.tutorSlug,
        outcome: reopen ? "reopened" : result.published ? "published" : "joined",
      },
    });
    try {
      const explainer = await prepareStudioExplainer(db, {
        tenantId: who.tenantId,
        learnerId: who.learnerId,
        tutorSlug: assignment.tutorSlug as TutorKey,
        generation: result,
        resolved: runPlan,
        log: learningRouteLog.logger,
      });
      return reply.send(lessonSequenceDocumentSchema.parse({ ...document, ...explainer }));
    } catch (err) {
      learningRouteLog.logger.warn({ event: "lesson_studio.explainer_unavailable", err }, "Studio lesson served without an explainer");
      return reply.send(lessonSequenceDocumentSchema.parse(document));
    }
  });

  registerLessonStudioWorkRoutes(app, db);
}

export type { LessonErrorCode };
