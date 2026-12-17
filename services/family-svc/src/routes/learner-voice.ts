/**
 * E5 — My learning, my voice (contract learner-voice/v1; migration 0329).
 *
 * Learner-owned goals, optional reflections, a revisioned support card,
 * previewed audience shares, and review items for conflicts with authorized
 * requirements. Extends the existing learner-choice owners instead of adding
 * a second profile: interest controls, accessibility preferences and
 * accommodation change requests stay where they are; this file routes into
 * them and never edits accommodations, curriculum or mastery.
 *
 *   Learner (LEARNER token; the learner id comes from the token, never a body)
 *     GET   /api/family/learner/voice
 *     POST  /api/family/learner/voice/goals
 *     PATCH /api/family/learner/voice/goals/:id
 *     POST  /api/family/learner/voice/reflections
 *     GET   /api/family/learner/voice/support-card
 *     POST  /api/family/learner/voice/support-card/revisions
 *     POST  /api/family/learner/voice/shares/preview
 *     POST  /api/family/learner/voice/shares
 *     POST  /api/family/learner/voice/shares/:id/revoke
 *   Adults (relationship re-checked on every call through resolveLearnerAccess)
 *     GET   /api/family/learners/:learnerId/voice/shared
 *     POST  /api/family/learners/:learnerId/voice/shares/:id/acknowledge
 *     GET   /api/family/learners/:learnerId/voice/support-card/shared-view
 *     POST  /api/family/learners/:learnerId/voice/goals            (adult-assisted)
 *     POST  /api/family/learners/:learnerId/voice/reflections      (adult-assisted)
 *     POST  /api/family/learners/:learnerId/voice/support-card/revisions (adult-assisted)
 *     GET   /api/family/learners/:learnerId/voice/review-items
 *     POST  /api/family/learners/:learnerId/voice/review-items/:id/resolve
 *
 * Statements and reflections are expressions, never measured evidence;
 * skipping a reflection changes nothing else. learnerVoice=OFF refuses NEW
 * goals/reflections/card revisions/shares only — reads, revisions of status,
 * revocation and acknowledgement keep working so disabling strands nothing.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  learnerGoals,
  learnerReflections,
  learnerSupportCardRevisions,
  learnerVoiceReviewItems,
  learnerVoiceShares,
  learners,
  notificationTasks,
  resolveLearnerAccess,
  type LearnerRelationship,
} from "@aivo/db";
import { LEARNING_EXPERIENCE_CONTRACTS, type VoiceContributorKind } from "@aivo/aivo-intelligence-contracts";
import { authenticateRequest, isUuid, resolveLearnerRowId, type AuthUser } from "../auth.js";
import { emitFamilyAudit, type FamilyAuditEventType } from "../lib/audit.js";
import { isFamilyFlagKilled, isFamilyTenantFlagEnabled } from "../lib/tenant-flags.js";
import {
  GOAL_TRANSITIONS,
  VoiceInputError,
  isUuidLike,
  parseGoalInput,
  parseGoalPatch,
  parseReflectionInput,
  parseShareInput,
  parseSupportCardInput,
  unmatchedInheritedScribed,
  type ShareAudience,
} from "../services/learner-voice/validation.js";
import {
  adultInvolvementPolicy,
  assertReflectionRefs,
  authorizedObjectives,
  detectGoalSchoolTeamConflicts,
  learnerFacingReviewStatus,
  loadShareSubject,
  ownsProject,
  parseStructuredConflictDetail,
  relationshipsForAudience,
  resolveAudience,
  routeConflict,
  routeSchoolTeamConflict,
  stableDigest,
  supportCardConflicts,
  supportCardProjection,
  weeklyCapacity,
  withLiveOwnerStatus,
  workloadFit,
  type VoiceSubject,
} from "../services/learner-voice/store.js";
import * as S from "./learner-voice-schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

const CONTRACT = LEARNING_EXPERIENCE_CONTRACTS.learnerVoice;
const ADULT_VOICE_RELATIONSHIPS: readonly LearnerRelationship[] = ["guardian", "caregiver", "teacher", "therapist"];

function voiceError(
  reply: FastifyReply,
  status: number,
  code: string,
  message: string,
  extra: { retryable?: boolean; currentVersion?: number; recovery?: Record<string, unknown>; [k: string]: unknown } = {},
) {
  const { retryable, currentVersion, recovery, ...rest } = extra;
  return reply.code(status).send({
    error: {
      code,
      message,
      retryable: retryable ?? status >= 500,
      ...(currentVersion !== undefined ? { currentVersion } : {}),
      ...(recovery ? { recovery } : {}),
    },
    ...rest,
  });
}

function sendInputError(reply: FastifyReply, err: unknown) {
  if (err instanceof VoiceInputError) {
    const status = err.code === "reference_not_found" ? 404 : 400;
    return voiceError(reply, status, err.code, err.message, { fields: [err.field] });
  }
  throw err;
}

async function voiceEnabled(db: any, tenantId: string | null | undefined): Promise<boolean> {
  if (isFamilyFlagKilled("learnerVoice")) return false;
  return isFamilyTenantFlagEnabled(db, tenantId, "learnerVoice");
}

function featureDisabled(reply: FastifyReply) {
  return voiceError(reply, 503, "feature_disabled", "My learning, my voice is not turned on here yet", {
    recovery: { action: "continue_existing_learning" },
  });
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : (v ?? null));

async function loadLearner(db: any, learnerId: string) {
  const [row] = await db
    .select({ id: learners.id, tenantId: learners.tenantId, parentId: learners.parentId, dateOfBirth: learners.dateOfBirth })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  return row ?? null;
}

/** The signed-in learner, from the token alone. */
async function learnerSelf(db: any, request: FastifyRequest, reply: FastifyReply): Promise<{ claims: AuthUser; subject: VoiceSubject } | null> {
  const claims = await authenticateRequest(request, reply);
  if (!claims) return null;
  if (claims.role !== "LEARNER") {
    voiceError(reply, 403, "learner_token_required", "this is the learner's own space");
    return null;
  }
  const learnerId = await resolveLearnerRowId(db, claims);
  const learner = learnerId ? await loadLearner(db, learnerId) : null;
  if (!learner || learner.tenantId !== claims.tenantId) {
    voiceError(reply, 404, "learner_not_found", "learner not found");
    return null;
  }
  return {
    claims,
    subject: {
      learnerId: learner.id,
      tenantId: learner.tenantId,
      parentId: learner.parentId ?? null,
      dateOfBirth: learner.dateOfBirth ?? null,
      actorUserId: claims.sub,
      actorRole: "LEARNER",
      contributorKind: "learner",
    },
  };
}

/**
 * Adult-side gate: an authenticated non-learner caller in the learner's own
 * tenant (resolveLearnerAccess denies cross-tenant first) with a live
 * relationship from `allowed`; cross-tenant/unknown → 404, wrong relationship
 * → 403. Sends the refusal itself and returns null when denied.
 */
async function requireAdultVoiceAccess(
  db: any,
  request: FastifyRequest,
  reply: FastifyReply,
  learnerId: string,
  allowed: readonly LearnerRelationship[],
): Promise<{ claims: AuthUser; subject: VoiceSubject; relationship: LearnerRelationship; relationships: LearnerRelationship[] } | null> {
  const claims = await authenticateRequest(request, reply);
  if (!claims) return null;
  if (!isUuid(learnerId)) {
    voiceError(reply, 400, "invalid_learner_id", "learnerId must be a uuid");
    return null;
  }
  if (claims.role === "LEARNER") {
    voiceError(reply, 403, "relationship_required", "learners use their own voice space");
    return null;
  }
  let decision: Awaited<ReturnType<typeof resolveLearnerAccess>>;
  try {
    decision = await resolveLearnerAccess(db, {
      actorId: claims.sub,
      actorRole: String(claims.role).toLowerCase(),
      actorTenantId: claims.tenantId,
      learnerId,
    });
  } catch (err) {
    // B07: the access decision could not be made. Say so (typed, retryable)
    // instead of an untyped 500 that clients render as an empty inbox.
    familyRouteLog.logger.error({ err: (err as Error)?.message }, "learner-voice access check unavailable");
    voiceError(reply, 503, "authorization_unavailable", "access could not be checked right now", { retryable: true });
    return null;
  }
  if (!decision.allow || !decision.learner) {
    const hidden = decision.reason === "learner_not_found" || decision.reason === "cross_tenant_denied";
    voiceError(reply, hidden ? 404 : 403, hidden ? "learner_not_found" : "relationship_required", hidden ? "learner not found" : "no active relationship with this learner");
    return null;
  }
  const relationship = allowed.find((r) => decision.relationships.includes(r));
  if (!relationship) {
    voiceError(reply, 403, "relationship_required", "this relationship cannot use this route");
    return null;
  }
  const learner = await loadLearner(db, learnerId);
  return {
    claims,
    relationship,
    relationships: decision.relationships,
    subject: {
      learnerId,
      tenantId: decision.learner.tenantId,
      parentId: decision.learner.parentId ?? null,
      dateOfBirth: learner?.dateOfBirth ?? null,
      actorUserId: claims.sub,
      actorRole: String(claims.role),
      contributorKind: "adult_assisted",
    },
  };
}

async function audit(db: any, request: FastifyRequest, claims: AuthUser, subject: VoiceSubject, eventType: FamilyAuditEventType, resourceId: string | null, details: Record<string, unknown>) {
  await emitFamilyAudit({
    db,
    request,
    eventType,
    tenantId: subject.tenantId,
    learnerId: subject.learnerId,
    resourceId,
    actor: { userId: claims.sub, role: claims.role },
    // Ids and outcome categories only: never anything the learner expressed.
    details: { contributorKind: subject.contributorKind, ...details },
  });
}

function goalView(row: any) {
  return {
    id: row.id,
    statement: row.statement,
    nextStep: row.nextStep ?? null,
    objectiveRefs: row.objectiveRefs ?? [],
    projectId: row.projectId ?? null,
    status: row.status,
    minutesPerWeek: row.minutesPerWeek ?? null,
    workloadFit: row.workloadFit,
    contributorKind: row.contributorKind,
    version: row.version,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

function reflectionView(row: any) {
  return {
    id: row.id,
    goalId: row.goalId ?? null,
    projectId: row.projectId ?? null,
    portfolioEntryId: row.portfolioEntryId ?? null,
    lessonSessionId: row.lessonSessionId ?? null,
    artifactRevisionId: row.artifactRevisionId ?? null,
    responses: row.responses ?? {},
    skipped: row.skipped,
    contributorKind: row.contributorKind,
    createdAt: iso(row.createdAt),
    // Honest framing: a reflection is the learner's voice, never learning evidence.
    evidenceNote: "reflections_are_not_learning_evidence",
  };
}

/**
 * B14: one typed review state per share, so a client never has to combine
 * `status` and `ackStatus` itself. `pending_review` = active and no adult has
 * acknowledged it yet; `routed_for_review` = an adult sent it on to a
 * reviewer; `acknowledged`; `revoked`. Pure; exported for tests.
 */
export type ShareReviewState = "pending_review" | "acknowledged" | "routed_for_review" | "revoked";
export function shareReviewState(row: { status?: string | null; ackStatus?: string | null }): ShareReviewState {
  if (row.status === "revoked") return "revoked";
  if (row.ackStatus === "acknowledged") return "acknowledged";
  if (row.ackStatus === "routed_for_review") return "routed_for_review";
  return "pending_review";
}

/**
 * B14: the typed availability of each learner expression mode for a
 * contributor. Voice has no audio shares — a `speech_transcript` expression
 * is text the DEVICE transcribed, so the one capability the server can name
 * is the microphone permission the device must grant (`requires_permission`,
 * never a silent fall back to typing labelled as speech). `adult_scribed` is
 * recorded only by an adult helping the learner: for a learner token it is
 * `unavailable` with the reason, not hidden. Pure; exported for tests.
 */
export type ExpressionModeState = "available" | "requires_permission" | "unavailable";
export interface ExpressionModeStatus {
  mode: "text" | "speech_transcript" | "picture" | "selection" | "aac_symbols" | "adult_scribed";
  state: ExpressionModeState;
  reason: string | null;
  source: "contract" | "device";
  retryable: boolean;
  permission?: "microphone";
}
export function expressionModeStates(contributorKind: VoiceContributorKind): ExpressionModeStatus[] {
  const available = (mode: ExpressionModeStatus["mode"]): ExpressionModeStatus => ({ mode, state: "available", reason: null, source: "contract", retryable: false });
  return [
    available("text"),
    { mode: "speech_transcript", state: "requires_permission", reason: "microphone_permission", source: "device", retryable: false, permission: "microphone" },
    available("picture"),
    available("selection"),
    available("aac_symbols"),
    contributorKind === "adult_assisted"
      ? available("adult_scribed")
      : { mode: "adult_scribed", state: "unavailable", reason: "adult_assisted_only", source: "contract", retryable: false },
  ];
}

function shareView(row: any, opts: { forLearner: boolean }) {
  return {
    id: row.id,
    subjectKind: row.subjectKind,
    subjectId: row.subjectId,
    audience: row.audience,
    ...(opts.forLearner ? { audienceCount: Array.isArray(row.audienceUserIds) ? row.audienceUserIds.length : 0 } : {}),
    preview: row.preview,
    status: row.status,
    ackStatus: row.ackStatus,
    // B14: additive typed state (pending_review | acknowledged | routed_for_review | revoked).
    reviewState: shareReviewState(row),
    acknowledgedAt: iso(row.acknowledgedAt),
    createdByKind: row.createdByKind,
    createdAt: iso(row.createdAt),
    revokedAt: iso(row.revokedAt),
  };
}

/**
 * C1 (mobile ParentSupportRequests): the adult inbox reads `preview[field]`
 * for a support card's four lists, so an absent or non-array field used to
 * read as "the learner shared nothing". The adult read now guarantees
 * `preview` is an object, every list field of its kind is an array, and
 * `previewErrors` (always present, `[]` when whole) names any field the
 * stored projection did not carry (`missing`) or carried in the wrong shape
 * (`malformed`) — a broken field is never shown as an empty one.
 */
export const PREVIEW_LIST_FIELDS: Record<string, readonly string[]> = {
  support_card: ["strengths", "preferences", "usefulSupports", "requests"],
  goal: ["objectiveRefs"],
  reflection: [],
};

export type PreviewFieldError = { field: string; code: "missing" | "malformed" | "preview_unreadable" };

export function normalizeSharePreview(
  subjectKind: string,
  raw: unknown,
): { preview: Record<string, unknown>; previewErrors: PreviewFieldError[] } {
  const listFields = PREVIEW_LIST_FIELDS[subjectKind] ?? [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    const preview: Record<string, unknown> = {};
    for (const field of listFields) preview[field] = [];
    return { preview, previewErrors: [{ field: "*", code: "preview_unreadable" }] };
  }
  const preview: Record<string, unknown> = { ...(raw as Record<string, unknown>) };
  const previewErrors: PreviewFieldError[] = [];
  for (const field of listFields) {
    const value = preview[field];
    if (Array.isArray(value)) continue;
    previewErrors.push({ field, code: value === undefined || value === null ? "missing" : "malformed" });
    preview[field] = [];
  }
  return { preview, previewErrors };
}

function reviewItemView(row: any, opts: { forLearner: boolean }) {
  const base = {
    id: row.id,
    conflictKind: row.conflictKind,
    requestKey: row.requestKey ?? null,
    status: row.status,
    createdAt: iso(row.createdAt),
  };
  if (opts.forLearner) return { ...base, learnerStatus: learnerFacingReviewStatus(row.status) };
  const conflictMetadata = parseStructuredConflictDetail(row.detail);
  return {
    ...base,
    detail: row.detail ?? null,
    routedTo: conflictMetadata ? "school_team_review" : row.routedTo,
    ...(conflictMetadata ? { conflictMetadata } : {}),
    routedRefId: row.routedRefId ?? null,
    ownerStatus: row.ownerStatus ?? "unknown",
    resolution: row.resolution ?? null,
    resolvedAt: iso(row.resolvedAt),
  };
}

const goalDigest = (g: { statement: unknown; objectiveRefs: string[]; projectId: string | null; nextStep: unknown; minutesPerWeek: number | null }) =>
  stableDigest({ statement: g.statement, objectiveRefs: [...g.objectiveRefs].sort(), projectId: g.projectId, nextStep: g.nextStep ?? null, minutesPerWeek: g.minutesPerWeek });

export async function registerLearnerVoiceRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  // B07: learner-voice rows (support cards, shares, the adult inbox) are
  // per-account and per-learner. Mark every voice route private + no-store so
  // no browser or intermediary cache can serve one account's rows to another.
  // Registered on the root app, so it is scoped by URL to this module's routes.
  app.addHook("onRoute", (route) => {
    if (!route.url.includes("/voice")) return;
    const noStore = async (_request: FastifyRequest, reply: FastifyReply) => {
      reply.header("cache-control", "private, no-store");
    };
    const existing = route.onRequest;
    route.onRequest = existing ? [...(Array.isArray(existing) ? existing : [existing]), noStore] : [noStore];
  });

  // ── shared handlers (learner self + adult-assisted) ─────────────────────

  async function createGoal(request: FastifyRequest, reply: FastifyReply, claims: AuthUser, subject: VoiceSubject) {
    if (!(await voiceEnabled(db, subject.tenantId))) return featureDisabled(reply);
    let input;
    try {
      input = parseGoalInput(request.body, subject.contributorKind);
    } catch (err) {
      return sendInputError(reply, err);
    }
    const digest = goalDigest(input);
    const replay = async () => {
      const [existing] = await db
        .select()
        .from(learnerGoals)
        .where(and(eq(learnerGoals.tenantId, subject.tenantId), eq(learnerGoals.learnerId, subject.learnerId), eq(learnerGoals.clientRequestId, input.clientRequestId)))
        .limit(1);
      if (!existing) return null;
      const existingDigest = goalDigest({
        statement: existing.statement,
        objectiveRefs: ((existing.objectiveRefs as Array<{ ref: string }>) ?? []).map((o) => o.ref),
        projectId: existing.projectId ?? null,
        nextStep: existing.nextStep ?? null,
        minutesPerWeek: existing.minutesPerWeek ?? null,
      });
      if (existingDigest !== digest) return voiceError(reply, 409, "idempotency_key_conflict", "this request key was already used for a different goal");
      return reply.code(200).send({ contract: CONTRACT, replayed: true, goal: goalView(existing) });
    };
    const replayed = await replay();
    if (replayed) return replayed;

    if (input.projectId && !(await ownsProject(db, subject.learnerId, subject.tenantId, input.projectId)))
      return voiceError(reply, 404, "reference_not_found", "that project is not this learner's", { fields: ["projectId"] });
    const authorized = await authorizedObjectives(db, subject.learnerId, subject.tenantId);
    const unauthorized = input.objectiveRefs.filter((r) => !authorized.has(r));
    if (unauthorized.length)
      return voiceError(reply, 422, "objective_not_authorized", "a goal can only link objectives already in this learner's plan", {
        fields: unauthorized.map((r) => `objectiveRefs:${r}`),
        recovery: { action: "choose_from_plan", available: [...authorized.values()].map((o) => ({ ref: o.ref, label: o.label, source: o.source })) },
      });
    const capacity = await weeklyCapacity(db, subject.learnerId, subject.tenantId, null);
    const fit = workloadFit(capacity, input.minutesPerWeek);
    if (fit === "exceeds_capacity" && input.onWorkloadConflict === "refuse")
      return voiceError(reply, 409, "workload_conflict", "that is more time than this learner's week has", {
        capacity,
        options: ["reduce_minutes", "save_without_time", "ask_adult"],
      });
    try {
      const result = await db.transaction(async (tx: any) => {
        const schoolTeamConflicts = await detectGoalSchoolTeamConflicts(tx, subject, {
          statement: input.statement,
          nextStep: input.nextStep,
          objectiveRefs: input.objectiveRefs,
        });
        const status =
          fit === "exceeds_capacity" || schoolTeamConflicts.length > 0 ? "paused" : "active";
        const [goal] = await tx
          .insert(learnerGoals)
          .values({
            tenantId: subject.tenantId,
            learnerId: subject.learnerId,
            statement: input.statement,
            contributorKind: subject.contributorKind,
            contributorUserId: subject.actorUserId,
            objectiveRefs: input.objectiveRefs.map((ref) => {
              const o = authorized.get(ref)!;
              return { ref, label: o.label, source: o.source, sourceId: o.sourceId };
            }),
            projectId: input.projectId,
            nextStep: input.nextStep,
            status,
            minutesPerWeek: input.minutesPerWeek,
            workloadFit: fit,
            clientRequestId: input.clientRequestId,
          })
          .returning();
        const reviewItems =
          fit === "exceeds_capacity"
            ? [await routeConflict(tx, subject, { requestKey: null, kind: "exceeds_workload_capacity", detail: `requested:${input.minutesPerWeek};capacity:${capacity.weeklyMinutes}` }, { goalId: goal.id })]
            : [];
        for (const stc of schoolTeamConflicts) {
          reviewItems.push(await routeSchoolTeamConflict(tx, subject, stc, { goalId: goal.id }));
        }
        return { goal, reviewItems, hasSchoolTeamConflict: schoolTeamConflicts.length > 0 };
      });
      await audit(db, request, claims, subject, "LEARNER_GOAL_CREATED", result.goal.id, {
        workloadFit: fit,
        objectiveCount: input.objectiveRefs.length,
        hasProject: !!input.projectId,
        routedToSchoolTeamReview: result.hasSchoolTeamConflict,
      });
      return reply.code(201).send({
        contract: CONTRACT,
        goal: goalView(result.goal),
        workload: { fit, capacity },
        ...(result.hasSchoolTeamConflict ? { routedTo: "school_team_review", autoApplied: false } : {}),
        reviewItems: result.reviewItems.map((r: any) => ({
          id: r.id,
          conflictKind: r.conflictKind,
          routedTo: r.routedTo,
          ...(r.conflictMetadata ? { conflictMetadata: r.conflictMetadata } : {}),
          learnerMessage: r.learnerMessage,
        })),
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        const again = await replay();
        if (again) return again;
      }
      throw err;
    }
  }

  async function createReflection(request: FastifyRequest, reply: FastifyReply, claims: AuthUser, subject: VoiceSubject) {
    if (!(await voiceEnabled(db, subject.tenantId))) return featureDisabled(reply);
    let input;
    try {
      input = parseReflectionInput(request.body, subject.contributorKind);
      await assertReflectionRefs(db, subject, input);
    } catch (err) {
      return sendInputError(reply, err);
    }
    const digestOf = (r: { responses: unknown; skipped: boolean; goalId: unknown; projectId: unknown; portfolioEntryId: unknown; lessonSessionId: unknown; artifactRevisionId: unknown }) =>
      stableDigest({ responses: r.responses ?? {}, skipped: r.skipped, refs: [r.goalId ?? null, r.projectId ?? null, r.portfolioEntryId ?? null, r.lessonSessionId ?? null, r.artifactRevisionId ?? null] });
    const replay = async () => {
      const [existing] = await db
        .select()
        .from(learnerReflections)
        .where(and(eq(learnerReflections.tenantId, subject.tenantId), eq(learnerReflections.learnerId, subject.learnerId), eq(learnerReflections.clientRequestId, input.clientRequestId)))
        .limit(1);
      if (!existing) return null;
      if (digestOf(existing) !== digestOf(input)) return voiceError(reply, 409, "idempotency_key_conflict", "this request key was already used for a different reflection");
      return reply.code(200).send({ contract: CONTRACT, replayed: true, reflection: reflectionView(existing) });
    };
    const replayed = await replay();
    if (replayed) return replayed;
    try {
      const [row] = await db
        .insert(learnerReflections)
        .values({
          tenantId: subject.tenantId,
          learnerId: subject.learnerId,
          goalId: input.goalId,
          projectId: input.projectId,
          portfolioEntryId: input.portfolioEntryId,
          lessonSessionId: input.lessonSessionId,
          artifactRevisionId: input.artifactRevisionId,
          responses: input.responses,
          skipped: input.skipped,
          contributorKind: subject.contributorKind,
          contributorUserId: subject.actorUserId,
          clientRequestId: input.clientRequestId,
        })
        .returning();
      await audit(db, request, claims, subject, "LEARNER_REFLECTION_RECORDED", row.id, {
        skipped: input.skipped,
        prompts: Object.keys(input.responses),
        modes: [...new Set(Object.values(input.responses).map((r) => r!.mode))],
      });
      return reply.code(201).send({ contract: CONTRACT, reflection: reflectionView(row) });
    } catch (err) {
      if (isUniqueViolation(err)) {
        const again = await replay();
        if (again) return again;
      }
      throw err;
    }
  }

  async function createSupportCardRevision(request: FastifyRequest, reply: FastifyReply, claims: AuthUser, subject: VoiceSubject) {
    if (!(await voiceEnabled(db, subject.tenantId))) return featureDisabled(reply);
    let input;
    try {
      input = parseSupportCardInput(request.body, subject.contributorKind);
    } catch (err) {
      return sendInputError(reply, err);
    }
    const contentDigest = (c: { strengths: unknown; preferences: unknown; usefulSupports: unknown; requests: unknown }) =>
      stableDigest({ strengths: c.strengths, preferences: c.preferences, usefulSupports: c.usefulSupports, requests: c.requests });
    const outcome = await db
      .transaction(async (tx: any) => {
        const [existing] = await tx
          .select()
          .from(learnerSupportCardRevisions)
          .where(
            and(
              eq(learnerSupportCardRevisions.tenantId, subject.tenantId),
              eq(learnerSupportCardRevisions.learnerId, subject.learnerId),
              eq(learnerSupportCardRevisions.clientRequestId, input.clientRequestId),
            ),
          )
          .limit(1);
        if (existing) return contentDigest(existing) === contentDigest(input) ? { replay: existing } : { keyConflict: true };
        const [current] = await tx
          .select()
          .from(learnerSupportCardRevisions)
          .where(
            and(
              eq(learnerSupportCardRevisions.tenantId, subject.tenantId),
              eq(learnerSupportCardRevisions.learnerId, subject.learnerId),
              eq(learnerSupportCardRevisions.isCurrent, true),
            ),
          )
          .for("update")
          .limit(1);
        const currentRevision = current?.revision ?? 0;
        if (currentRevision !== input.expectedRevision) return { stale: currentRevision };
        // A learner may keep an adult's scribed words unchanged, never author them.
        const forged = unmatchedInheritedScribed(input.inheritedScribed, current);
        if (forged) return { forged };
        if (current) await tx.update(learnerSupportCardRevisions).set({ isCurrent: false }).where(eq(learnerSupportCardRevisions.id, current.id));
        const [row] = await tx
          .insert(learnerSupportCardRevisions)
          .values({
            tenantId: subject.tenantId,
            learnerId: subject.learnerId,
            revision: currentRevision + 1,
            strengths: input.strengths,
            preferences: input.preferences,
            usefulSupports: input.usefulSupports,
            requests: input.requests,
            contributorKind: subject.contributorKind,
            contributorUserId: subject.actorUserId,
            isCurrent: true,
            clientRequestId: input.clientRequestId,
          })
          .returning();
        const conflicts = await supportCardConflicts(tx, subject, input, row.id);
        return { row, conflicts };
      })
      .catch(async (err: unknown) => {
        // Two first revisions racing collide on the revision number: the loser re-reads.
        if (isUniqueViolation(err)) {
          const [current] = await db
            .select({ revision: learnerSupportCardRevisions.revision })
            .from(learnerSupportCardRevisions)
            .where(and(eq(learnerSupportCardRevisions.tenantId, subject.tenantId), eq(learnerSupportCardRevisions.learnerId, subject.learnerId), eq(learnerSupportCardRevisions.isCurrent, true)))
            .limit(1);
          return { stale: current?.revision ?? 0 };
        }
        throw err;
      });
    if (outcome.forged)
      return sendInputError(
        reply,
        new VoiceInputError("invalid_mode", outcome.forged.field, "adult_scribed is recorded by an adult helping the learner"),
      );
    if (outcome.keyConflict) return voiceError(reply, 409, "idempotency_key_conflict", "this request key was already used for a different card");
    if (outcome.stale !== undefined)
      return voiceError(reply, 409, "stale_version", "the support card changed since you opened it", { currentVersion: outcome.stale, retryable: true });
    if (outcome.replay) return reply.code(200).send({ contract: CONTRACT, replayed: true, card: supportCardProjection(outcome.replay), revisionId: outcome.replay.id, conflicts: [] });
    await audit(db, request, claims, subject, "LEARNER_SUPPORT_CARD_REVISED", outcome.row.id, {
      revision: outcome.row.revision,
      requestKeys: input.requests.map((r) => r.requestKey),
      conflicts: outcome.conflicts.map((c: any) => c.conflictKind),
    });
    return reply.code(201).send({
      contract: CONTRACT,
      revisionId: outcome.row.id,
      card: supportCardProjection(outcome.row),
      // The authoritative plan is unchanged; each conflict is a real review item.
      conflicts: outcome.conflicts.map((c: any) => ({
        reviewItemId: c.id,
        conflictKind: c.conflictKind,
        requestKey: c.requestKey,
        routedTo: c.routedTo,
        ...(c.conflictMetadata ? { conflictMetadata: c.conflictMetadata } : {}),
        learnerMessage: c.learnerMessage,
      })),
      authoritativeSupportsChanged: false,
    });
  }

  // ── learner self ─────────────────────────────────────────────────────────

  app.get("/api/family/learner/voice", { schema: S.learnerVoiceOverviewSchema }, async (request, reply) => {
    const self = await learnerSelf(db, request, reply);
    if (!self) return;
    const { subject } = self;
    const goals = await db
      .select()
      .from(learnerGoals)
      .where(and(eq(learnerGoals.tenantId, subject.tenantId), eq(learnerGoals.learnerId, subject.learnerId)))
      .orderBy(desc(learnerGoals.updatedAt))
      .limit(50);
    const [card] = await db
      .select()
      .from(learnerSupportCardRevisions)
      .where(and(eq(learnerSupportCardRevisions.tenantId, subject.tenantId), eq(learnerSupportCardRevisions.learnerId, subject.learnerId), eq(learnerSupportCardRevisions.isCurrent, true)))
      .limit(1);
    const shares = await db
      .select()
      .from(learnerVoiceShares)
      .where(and(eq(learnerVoiceShares.tenantId, subject.tenantId), eq(learnerVoiceShares.learnerId, subject.learnerId)))
      .orderBy(desc(learnerVoiceShares.createdAt))
      .limit(50);
    const items = await db
      .select()
      .from(learnerVoiceReviewItems)
      .where(and(eq(learnerVoiceReviewItems.tenantId, subject.tenantId), eq(learnerVoiceReviewItems.learnerId, subject.learnerId)))
      .orderBy(desc(learnerVoiceReviewItems.createdAt))
      .limit(50);
    const live = [];
    for (const item of items) live.push(await withLiveOwnerStatus(db, item));
    return {
      contract: CONTRACT,
      enabled: await voiceEnabled(db, subject.tenantId),
      goals: goals.map(goalView),
      supportCard: card ? { revisionId: card.id, ...supportCardProjection(card) } : null,
      // B14: the card's current revision beside the card, so a client that
      // only reads the overview still holds the version a save must echo.
      supportCardRevision: card?.revision ?? 0,
      shares: shares.map((s: any) => shareView(s, { forLearner: true })),
      reviewItems: live.map((i) => reviewItemView(i, { forLearner: true })),
      policy: adultInvolvementPolicy(subject),
      // B14: typed expression-mode availability for this contributor.
      expressionModes: expressionModeStates(subject.contributorKind),
    };
  });

  app.post("/api/family/learner/voice/goals", { schema: S.createLearnerGoalSchema }, async (request, reply) => {
    const self = await learnerSelf(db, request, reply);
    if (!self) return;
    return createGoal(request, reply, self.claims, self.subject);
  });

  app.patch<{ Params: { id: string } }>("/api/family/learner/voice/goals/:id", { schema: S.updateLearnerGoalSchema }, async (request, reply) => {
    const self = await learnerSelf(db, request, reply);
    if (!self) return;
    const { subject, claims } = self;
    if (!isUuidLike(request.params.id)) return voiceError(reply, 400, "invalid_shape", "goal id must be a uuid");
    let patch;
    try {
      patch = parseGoalPatch(request.body, subject.contributorKind);
    } catch (err) {
      return sendInputError(reply, err);
    }
    if ((patch.statement || patch.nextStep !== undefined) && !(await voiceEnabled(db, subject.tenantId))) {
      return featureDisabled(reply);
    }
    const [goal] = await db
      .select()
      .from(learnerGoals)
      .where(and(eq(learnerGoals.id, request.params.id), eq(learnerGoals.tenantId, subject.tenantId), eq(learnerGoals.learnerId, subject.learnerId)))
      .limit(1);
    if (!goal) return voiceError(reply, 404, "goal_not_found", "goal not found");
    if (goal.version !== patch.expectedVersion)
      return voiceError(reply, 409, "stale_version", "this goal changed since you opened it", { currentVersion: goal.version, retryable: true });
    if (goal.status === "withdrawn") return voiceError(reply, 409, "illegal_transition", "a withdrawn goal cannot change");
    let nextStatus = patch.status ?? goal.status;
    if (patch.status && patch.status !== goal.status && !GOAL_TRANSITIONS[goal.status]!.includes(patch.status))
      return voiceError(reply, 409, "illegal_transition", `a ${goal.status} goal cannot become ${patch.status}`);
    if (nextStatus === "active" && goal.status !== "active") {
      const openGoalReviews = await db
        .select()
        .from(learnerVoiceReviewItems)
        .where(
          and(
            eq(learnerVoiceReviewItems.tenantId, subject.tenantId),
            eq(learnerVoiceReviewItems.learnerId, subject.learnerId),
            eq(learnerVoiceReviewItems.goalId, goal.id),
            eq(learnerVoiceReviewItems.status, "open"),
          ),
        )
        .limit(10);
      const pendingSchoolTeam = openGoalReviews.find((r: any) => parseStructuredConflictDetail(r.detail) !== null);
      if (pendingSchoolTeam) {
        return voiceError(
          reply,
          409,
          "school_team_review_required",
          "your school team needs to review this goal before it starts",
          {
            routedTo: "school_team_review",
            conflictMetadata: parseStructuredConflictDetail(pendingSchoolTeam.detail),
          },
        );
      }
    }
    let fit = goal.workloadFit;
    if (nextStatus === "active" && goal.status !== "active") {
      const capacity = await weeklyCapacity(db, subject.learnerId, subject.tenantId, goal.id);
      fit = workloadFit(capacity, goal.minutesPerWeek ?? null);
      if (fit === "exceeds_capacity")
        return voiceError(reply, 409, "workload_conflict", "restarting this goal needs more time than this week has", {
          capacity,
          options: ["reduce_minutes", "save_without_time", "ask_adult"],
        });
    }
    const txOutcome = await db.transaction(async (tx: any) => {
      const reviewItems = [];
      if (patch.statement || patch.nextStep !== undefined) {
        const schoolTeamConflicts = await detectGoalSchoolTeamConflicts(tx, subject, {
          statement: (patch.statement ?? goal.statement) as any,
          nextStep: (patch.nextStep !== undefined ? patch.nextStep : goal.nextStep) as any,
          objectiveRefs: ((goal.objectiveRefs as Array<{ ref: string }>) ?? []).map((o) => o.ref),
        });
        if (schoolTeamConflicts.length > 0 && nextStatus === "active") {
          nextStatus = "paused";
        }
        for (const stc of schoolTeamConflicts) {
          reviewItems.push(await routeSchoolTeamConflict(tx, subject, stc, { goalId: goal.id }));
        }
      }
      const [updated] = await tx
        .update(learnerGoals)
        .set({
          status: nextStatus,
          ...(patch.statement ? { statement: patch.statement } : {}),
          ...(patch.nextStep !== undefined ? { nextStep: patch.nextStep } : {}),
          workloadFit: fit,
          version: sql`${learnerGoals.version} + 1`,
          updatedAt: new Date(),
        })
        .where(and(eq(learnerGoals.id, goal.id), eq(learnerGoals.version, patch.expectedVersion)))
        .returning();
      return { updated, reviewItems };
    });
    if (!txOutcome.updated) return voiceError(reply, 409, "stale_version", "this goal changed since you opened it", { retryable: true });
    await audit(db, request, claims, subject, "LEARNER_GOAL_UPDATED", goal.id, {
      from: goal.status,
      to: nextStatus,
      revisedWords: !!patch.statement,
      routedToSchoolTeamReview: txOutcome.reviewItems.length > 0,
    });
    return {
      contract: CONTRACT,
      goal: goalView(txOutcome.updated),
      ...(txOutcome.reviewItems.length > 0
        ? {
            routedTo: "school_team_review",
            autoApplied: false,
            reviewItems: txOutcome.reviewItems.map((r: any) => ({
              id: r.id,
              conflictKind: r.conflictKind,
              routedTo: r.routedTo,
              ...(r.conflictMetadata ? { conflictMetadata: r.conflictMetadata } : {}),
              learnerMessage: r.learnerMessage,
            })),
          }
        : {}),
    };
  });

  app.post("/api/family/learner/voice/reflections", { schema: S.createLearnerReflectionSchema }, async (request, reply) => {
    const self = await learnerSelf(db, request, reply);
    if (!self) return;
    return createReflection(request, reply, self.claims, self.subject);
  });

  app.get("/api/family/learner/voice/support-card", { schema: S.getLearnerSupportCardSchema }, async (request, reply) => {
    const self = await learnerSelf(db, request, reply);
    if (!self) return;
    const { subject } = self;
    const [card] = await db
      .select()
      .from(learnerSupportCardRevisions)
      .where(and(eq(learnerSupportCardRevisions.tenantId, subject.tenantId), eq(learnerSupportCardRevisions.learnerId, subject.learnerId), eq(learnerSupportCardRevisions.isCurrent, true)))
      .limit(1);
    return { contract: CONTRACT, card: card ? { revisionId: card.id, ...supportCardProjection(card) } : null, currentRevision: card?.revision ?? 0 };
  });

  app.post("/api/family/learner/voice/support-card/revisions", { schema: S.createSupportCardRevisionSchema }, async (request, reply) => {
    const self = await learnerSelf(db, request, reply);
    if (!self) return;
    return createSupportCardRevision(request, reply, self.claims, self.subject);
  });

  async function buildPreview(subject: VoiceSubject, input: { subjectKind: any; subjectId: string; audience: ShareAudience }) {
    const preview = await loadShareSubject(db, subject, input.subjectKind, input.subjectId);
    if (!preview) return null;
    const audience = await resolveAudience(db, { id: subject.learnerId, parentId: subject.parentId }, input.audience);
    const policy = adultInvolvementPolicy(subject);
    const guardiansAlsoNotified = policy.required && input.audience !== "guardians";
    const digest = stableDigest({ subjectKind: input.subjectKind, subjectId: input.subjectId, audience: input.audience, preview, audienceUserIds: audience.map((a) => a.userId) });
    return {
      preview,
      audience,
      digest,
      policyNotice: guardiansAlsoNotified
        ? { required: true, basis: policy.basis, notice: "A grown-up who looks after you will also be told that you shared this.", guardiansAlsoNotified: true }
        : { required: false, basis: policy.basis, notice: null, guardiansAlsoNotified: false },
    };
  }

  app.post("/api/family/learner/voice/shares/preview", { schema: S.previewLearnerVoiceShareSchema }, async (request, reply) => {
    const self = await learnerSelf(db, request, reply);
    if (!self) return;
    let input;
    try {
      input = parseShareInput(request.body, false);
    } catch (err) {
      return sendInputError(reply, err);
    }
    const built = await buildPreview(self.subject, input);
    if (!built) return voiceError(reply, 404, "reference_not_found", "there is nothing to share there", { fields: ["subjectId"] });
    return {
      contract: CONTRACT,
      subjectKind: input.subjectKind,
      subjectId: input.subjectId,
      audienceKind: input.audience,
      preview: built.preview,
      audience: built.audience.map((a) => ({ userId: a.userId, displayName: a.displayName, relationship: a.relationship })),
      audienceAvailable: built.audience.length > 0,
      policyNotice: built.policyNotice,
      previewDigest: built.digest,
    };
  });

  app.post("/api/family/learner/voice/shares", { schema: S.createLearnerVoiceShareSchema }, async (request, reply) => {
    const self = await learnerSelf(db, request, reply);
    if (!self) return;
    const { subject, claims } = self;
    if (!(await voiceEnabled(db, subject.tenantId))) return featureDisabled(reply);
    let input;
    try {
      input = parseShareInput(request.body, true);
    } catch (err) {
      return sendInputError(reply, err);
    }
    const [existing] = await db
      .select()
      .from(learnerVoiceShares)
      .where(and(eq(learnerVoiceShares.tenantId, subject.tenantId), eq(learnerVoiceShares.learnerId, subject.learnerId), eq(learnerVoiceShares.clientRequestId, input.clientRequestId!)))
      .limit(1);
    if (existing) {
      if (existing.subjectKind !== input.subjectKind || existing.subjectId !== input.subjectId || existing.audience !== input.audience)
        return voiceError(reply, 409, "idempotency_key_conflict", "this request key was already used for a different share");
      return reply.code(200).send({ contract: CONTRACT, replayed: true, share: shareView(existing, { forLearner: true }) });
    }
    const built = await buildPreview(subject, input);
    if (!built) return voiceError(reply, 404, "reference_not_found", "there is nothing to share there", { fields: ["subjectId"] });
    if (input.previewDigest && input.previewDigest !== built.digest)
      return voiceError(reply, 409, "stale_version", "what you previewed has changed — look again before sharing", {
        retryable: true,
        recovery: { action: "preview_again" },
        // B14: what the server would share now, so the client can tell a
        // changed card from a changed audience without a blind re-preview.
        currentDigest: built.digest,
        audienceAvailable: built.audience.length > 0,
      });
    if (!built.audience.length)
      return voiceError(reply, 409, "audience_unavailable", "nobody in that group can see this right now", { recovery: { action: "choose_another_audience" } });
    const share = await db.transaction(async (tx: any) => {
      const [row] = await tx
        .insert(learnerVoiceShares)
        .values({
          tenantId: subject.tenantId,
          learnerId: subject.learnerId,
          subjectKind: input.subjectKind,
          subjectId: input.subjectId,
          audience: input.audience,
          audienceUserIds: built.audience.map((a) => a.userId),
          // Pinned: the exact projection the learner previewed.
          preview: built.preview,
          status: "active",
          ackStatus: "pending",
          createdByKind: subject.contributorKind,
          createdByUserId: subject.actorUserId,
          clientRequestId: input.clientRequestId!,
        })
        .returning();
      const recipients = [...built.audience];
      if (built.policyNotice.guardiansAlsoNotified) {
        for (const g of await resolveAudience(tx, { id: subject.learnerId, parentId: subject.parentId }, "guardians"))
          if (!recipients.some((r) => r.userId === g.userId)) recipients.push(g);
      }
      if (recipients.length)
        await tx
          .insert(notificationTasks)
          .values(
            recipients.map((m) => ({
              tenantId: subject.tenantId,
              learnerId: subject.learnerId,
              audienceUserId: m.userId,
              audienceRole: m.role,
              kind: "learner_voice_shared",
              // Generic copy: the learner's own words stay behind the authorized read.
              title: "A learner shared something with you",
              body: "Your learner chose to share something about how they learn. Open it to read and acknowledge.",
              deepLink: { learnerId: subject.learnerId, path: `/learners/${subject.learnerId}/voice/shared/${row.id}` },
              dedupeKey: `learner-voice-share:${row.id}:${m.userId}`,
            })),
          )
          .onConflictDoNothing();
      return row;
    });
    await audit(db, request, claims, subject, "LEARNER_VOICE_SHARED", share.id, {
      subjectKind: input.subjectKind,
      audience: input.audience,
      audienceSize: built.audience.length,
      guardiansAlsoNotified: built.policyNotice.guardiansAlsoNotified,
    });
    return reply.code(201).send({ contract: CONTRACT, share: shareView(share, { forLearner: true }), policyNotice: built.policyNotice });
  });

  app.post<{ Params: { id: string } }>("/api/family/learner/voice/shares/:id/revoke", { schema: S.revokeLearnerVoiceShareSchema }, async (request, reply) => {
    const self = await learnerSelf(db, request, reply);
    if (!self) return;
    const { subject, claims } = self;
    if (!isUuidLike(request.params.id)) return voiceError(reply, 400, "invalid_shape", "share id must be a uuid");
    const [share] = await db
      .select()
      .from(learnerVoiceShares)
      .where(and(eq(learnerVoiceShares.id, request.params.id), eq(learnerVoiceShares.tenantId, subject.tenantId), eq(learnerVoiceShares.learnerId, subject.learnerId)))
      .limit(1);
    if (!share) return voiceError(reply, 404, "share_not_found", "share not found");
    if (share.status === "revoked") return { contract: CONTRACT, share: shareView(share, { forLearner: true }), alreadyRevoked: true };
    const [updated] = await db
      .update(learnerVoiceShares)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(and(eq(learnerVoiceShares.id, share.id), eq(learnerVoiceShares.status, "active")))
      .returning();
    await audit(db, request, claims, subject, "LEARNER_VOICE_SHARE_REVOKED", share.id, { subjectKind: share.subjectKind, audience: share.audience });
    return { contract: CONTRACT, share: shareView(updated ?? { ...share, status: "revoked" }, { forLearner: true }), alreadyRevoked: false };
  });

  // ── adults ───────────────────────────────────────────────────────────────

  /** A share is visible to `userId` only if it was in the audience AND the live relationship still matches. */
  async function visibleShares(subject: VoiceSubject, userId: string, relationships: LearnerRelationship[]) {
    const rows = await db
      .select()
      .from(learnerVoiceShares)
      .where(
        and(
          eq(learnerVoiceShares.tenantId, subject.tenantId),
          eq(learnerVoiceShares.learnerId, subject.learnerId),
          eq(learnerVoiceShares.status, "active"),
          sql`${learnerVoiceShares.audienceUserIds} @> ${JSON.stringify([userId])}::jsonb`,
        ),
      )
      .orderBy(desc(learnerVoiceShares.createdAt))
      .limit(100);
    return rows.filter((r: any) => relationshipsForAudience(r.audience).some((rel) => relationships.includes(rel)));
  }

  app.get<{ Params: { learnerId: string } }>("/api/family/learners/:learnerId/voice/shared", { schema: S.adultSharedVoiceSchema }, async (request, reply) => {
    const adult = await requireAdultVoiceAccess(db, request, reply, request.params.learnerId, ADULT_VOICE_RELATIONSHIPS);
    if (!adult) return;
    let shares: any[];
    try {
      shares = await visibleShares(adult.subject, adult.claims.sub, adult.relationships);
      await audit(db, request, adult.claims, adult.subject, "LEARNER_VOICE_SHARED_READ", null, { relationship: adult.relationship, count: shares.length });
    } catch (err) {
      // C1: a failed read is a typed 503, never an empty inbox.
      familyRouteLog.logger.error({ err: (err as Error)?.message }, "learner-voice shared read unavailable");
      return voiceError(reply, 503, "temporarily_unavailable", "shared requests could not be read right now", { retryable: true });
    }
    return {
      contract: CONTRACT,
      // Additive (C1): explicit list state and read time.
      state: shares.length === 0 ? "empty" : "ok",
      readAt: new Date().toISOString(),
      shares: shares.map((s: any) => ({
        ...shareView(s, { forLearner: false }),
        ...normalizeSharePreview(String(s.subjectKind), s.preview),
      })),
    };
  });

  app.post<{ Params: { learnerId: string; id: string }; Body: { status?: string } }>(
    "/api/family/learners/:learnerId/voice/shares/:id/acknowledge",
    { schema: S.acknowledgeLearnerVoiceShareSchema },
    async (request, reply) => {
      const adult = await requireAdultVoiceAccess(db, request, reply, request.params.learnerId, ADULT_VOICE_RELATIONSHIPS);
      if (!adult) return;
      const status = (request.body as { status?: string } | undefined)?.status;
      if (status !== "acknowledged" && status !== "routed_for_review")
        return voiceError(reply, 400, "invalid_shape", "status must be acknowledged or routed_for_review");
      const share = (await visibleShares(adult.subject, adult.claims.sub, adult.relationships)).find((s: any) => s.id === request.params.id);
      if (!share) return voiceError(reply, 404, "share_not_found", "share not found");
      if (share.ackStatus === status) return { contract: CONTRACT, share: shareView(share, { forLearner: false }), replayed: true };
      if (share.ackStatus === "routed_for_review" && status === "acknowledged")
        return voiceError(reply, 409, "illegal_transition", "this share is already with a reviewer");
      const result = await db.transaction(async (tx: any) => {
        const [updated] = await tx
          .update(learnerVoiceShares)
          .set({ ackStatus: status, acknowledgedByUserId: adult.claims.sub, acknowledgedAt: new Date() })
          .where(and(eq(learnerVoiceShares.id, share.id), eq(learnerVoiceShares.status, "active"), eq(learnerVoiceShares.ackStatus, share.ackStatus)))
          .returning();
        const reviewItem =
          updated && status === "routed_for_review"
            ? await routeConflict(
                tx,
                adult.subject,
                { requestKey: null, kind: "conflicts_with_curriculum_authority", detail: `routed_by_${adult.relationship}` },
                // A guardian routes to the teachers; anyone else routes to the guardians.
                { shareId: share.id, routeToTeachers: adult.relationship === "guardian" },
              )
            : null;
        return { updated, reviewItem };
      });
      if (!result.updated) return voiceError(reply, 409, "stale_version", "someone else answered this share just now", { retryable: true });
      await audit(db, request, adult.claims, adult.subject, "LEARNER_VOICE_SHARE_ACKNOWLEDGED", share.id, { status, relationship: adult.relationship });
      return {
        contract: CONTRACT,
        share: shareView(result.updated, { forLearner: false }),
        reviewItem: result.reviewItem ? { id: result.reviewItem.id, routedTo: result.reviewItem.routedTo, conflictKind: result.reviewItem.conflictKind } : null,
      };
    },
  );

  app.get<{ Params: { learnerId: string } }>(
    "/api/family/learners/:learnerId/voice/support-card/shared-view",
    { schema: S.adultSupportCardViewSchema },
    async (request, reply) => {
      const adult = await requireAdultVoiceAccess(db, request, reply, request.params.learnerId, ADULT_VOICE_RELATIONSHIPS);
      if (!adult) return;
      const card = (await visibleShares(adult.subject, adult.claims.sub, adult.relationships)).find((s: any) => s.subjectKind === "support_card");
      if (card) await audit(db, request, adult.claims, adult.subject, "LEARNER_VOICE_SHARED_READ", card.id, { relationship: adult.relationship, view: "support_card" });
      return {
        contract: CONTRACT,
        // Empty state when the learner has not shared a card with this adult.
        card: card ? { shareId: card.id, sharedAt: iso(card.createdAt), ackStatus: card.ackStatus, ...card.preview } : null,
      };
    },
  );

  app.post<{ Params: { learnerId: string } }>("/api/family/learners/:learnerId/voice/goals", { schema: S.adultAssistedGoalSchema }, async (request, reply) => {
    const adult = await requireAdultVoiceAccess(db, request, reply, request.params.learnerId, ADULT_VOICE_RELATIONSHIPS);
    if (!adult) return;
    return createGoal(request, reply, adult.claims, adult.subject);
  });

  app.post<{ Params: { learnerId: string } }>("/api/family/learners/:learnerId/voice/reflections", { schema: S.adultAssistedReflectionSchema }, async (request, reply) => {
    const adult = await requireAdultVoiceAccess(db, request, reply, request.params.learnerId, ADULT_VOICE_RELATIONSHIPS);
    if (!adult) return;
    return createReflection(request, reply, adult.claims, adult.subject);
  });

  app.post<{ Params: { learnerId: string } }>(
    "/api/family/learners/:learnerId/voice/support-card/revisions",
    { schema: S.adultAssistedSupportCardSchema },
    async (request, reply) => {
      const adult = await requireAdultVoiceAccess(db, request, reply, request.params.learnerId, ADULT_VOICE_RELATIONSHIPS);
      if (!adult) return;
      return createSupportCardRevision(request, reply, adult.claims, adult.subject);
    },
  );

  app.get<{ Params: { learnerId: string } }>("/api/family/learners/:learnerId/voice/review-items", { schema: S.adultReviewItemsSchema }, async (request, reply) => {
    const adult = await requireAdultVoiceAccess(db, request, reply, request.params.learnerId, ["guardian", "teacher"]);
    if (!adult) return;
    const items = await db
      .select()
      .from(learnerVoiceReviewItems)
      .where(and(eq(learnerVoiceReviewItems.tenantId, adult.subject.tenantId), eq(learnerVoiceReviewItems.learnerId, adult.subject.learnerId)))
      .orderBy(desc(learnerVoiceReviewItems.createdAt))
      .limit(100);
    const out = [];
    for (const item of items) out.push(reviewItemView(await withLiveOwnerStatus(db, item), { forLearner: false }));
    return { contract: CONTRACT, reviewItems: out };
  });

  app.post<{ Params: { learnerId: string; id: string } }>(
    "/api/family/learners/:learnerId/voice/review-items/:id/resolve",
    { schema: S.resolveReviewItemSchema },
    async (request, reply) => {
      const adult = await requireAdultVoiceAccess(db, request, reply, request.params.learnerId, ["guardian", "teacher"]);
      if (!adult) return;
      const body = (request.body ?? {}) as { resolution?: string };
      if (body.resolution !== "resolved" && body.resolution !== "declined")
        return voiceError(reply, 400, "invalid_shape", "resolution must be resolved or declined");
      if (!isUuidLike(request.params.id)) return voiceError(reply, 400, "invalid_shape", "review item id must be a uuid");
      const [item] = await db
        .select()
        .from(learnerVoiceReviewItems)
        .where(and(eq(learnerVoiceReviewItems.id, request.params.id), eq(learnerVoiceReviewItems.tenantId, adult.subject.tenantId), eq(learnerVoiceReviewItems.learnerId, adult.subject.learnerId)))
        .limit(1);
      if (!item) return voiceError(reply, 404, "review_item_not_found", "review item not found");
      if (item.routedTo === "accommodation_change_request")
        return voiceError(reply, 409, "decided_by_owner", "this is decided through the accommodation request", {
          recovery: { action: "open_accommodation_request", requestId: item.routedRefId },
        });
      const owner = item.routedTo === "guardian_review_task" ? "guardian" : "teacher";
      if (adult.relationship !== owner && !adult.relationships.includes(owner))
        return voiceError(reply, 403, "relationship_required", "this review belongs to another adult");
      if (item.status !== "open") return { contract: CONTRACT, reviewItem: reviewItemView({ ...item, ownerStatus: "completed" }, { forLearner: false }), replayed: true };
      const [updated] = await db
        .update(learnerVoiceReviewItems)
        .set({ status: body.resolution, resolvedByUserId: adult.claims.sub, resolvedAt: new Date(), resolution: `adult_${body.resolution}` })
        .where(and(eq(learnerVoiceReviewItems.id, item.id), eq(learnerVoiceReviewItems.status, "open")))
        .returning();
      if (item.routedRefId)
        await db
          .update(notificationTasks)
          .set({ status: "completed", completedAt: new Date(), updatedAt: new Date() })
          .where(sql`${notificationTasks.dedupeKey} LIKE ${item.routedRefId + ":%"} AND ${notificationTasks.status} IN ('pending','delivered')`);
      await audit(db, request, adult.claims, adult.subject, "LEARNER_VOICE_REVIEW_RESOLVED", item.id, { resolution: body.resolution, conflictKind: item.conflictKind });
      return { contract: CONTRACT, reviewItem: reviewItemView({ ...(updated ?? item), ownerStatus: "completed" }, { forLearner: false }), accommodationsChanged: false };
    },
  );

}
