/**
 * E1 — Help me help my child (co-learning). Contracts: co-learning/v1,
 * co-learning-cues/v1, co-learning-debrief/v1
 * (@aivo/aivo-intelligence-contracts learning-experience.ts).
 *
 * One adult joins ONE learner's live lesson-shell session, explicitly and
 * visibly: either the child asks (a short-lived single-use code the adult
 * types on their own phone) or an adult offers and the child accepts. The
 * joining adult is ALWAYS the verified caller — never a body field — and the
 * relationship is re-resolved on every adult call, so a revoked link closes
 * the adult view and a reconnect can never land on a different child.
 *
 * Answer-bearing coaching cues are served only to the joined adult's token
 * (`/coach`); learner responses never carry them. Recorded adult help is a
 * per-item effect the lesson-shell answer route reads (services/co-learning/
 * practice.ts): assisted / exposed / unconfirmed items are guided practice,
 * and any attempt while the adult is actively coaching is guided — the child
 * shows independence on a FRESH item after the adult hands back.
 *
 * Disabling the coLearningCoach flag refuses new sessions, joins and
 * acceptances only; existing sessions can still be read, ended, exported and
 * erased, and their item effects keep applying to evidence.
 *
 * Discovery release (owner decision: no learning before discovery is
 * complete): starting co-learning on a lesson (create, by the learner or an
 * adult) and the learner accepting an adult's offer answer a managed learner
 * whose discovery is not approved 409 { error: "discovery_review_required",
 * state: "missing_brain" }. Everything else acts on a session those two
 * routes made, and reads, end, export and erasure stay open.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import {
  coLearningEvents,
  coLearningFollowups,
  coLearningSessions,
  learnerParents,
  learnerSkillMemory,
  learners,
  lessonSessions,
  notificationTasks,
  resolveLearnerAccess,
  tutorOutcomeRecords,
  users,
  type LearnerRelationship,
} from "@aivo/db";
import {
  CO_LEARNING_ADULT_ACTIONS,
  CO_LEARNING_FOLLOWUP_STATUSES,
  CO_LEARNING_HELP_GIVEN,
  CO_LEARNING_INVITE_POLICY,
  CO_LEARNING_MODES,
  CO_LEARNING_OBSERVATIONS,
  LEARNING_EXPERIENCE_CONTRACTS,
  coLearningHelpEffect,
  coLearningTransition,
  maxItemEffect,
  type CoLearningAdultAction,
  type CoLearningAdultRelationship,
  type CoLearningDebrief,
  type CoLearningFollowUp,
  type CoLearningFollowUpStatus,
  type CoLearningHelpGiven,
  type CoLearningItemEffect,
  type CoLearningLearnerView,
  type CoLearningObservation,
  type CoLearningStatus,
} from "@aivo/aivo-intelligence-contracts";
import type { Lesson, LessonShellState } from "@aivo/lesson-shell";
import {
  CLIENT_KEY_RE,
  UUID_RE,
  callerOf,
  emitExperienceEvent,
  experienceEnabledForTenant,
  featureDisabled,
  isAdultCaller,
  newShortCode,
  normalizeShortCode,
  refuse,
  requireLearnerRelationshipAccess,
  sha256Hex,
  stableDigest,
  timeRoute,
  type Caller,
} from "../lib/learning-experience.js";
import { holdUntilDiscoveryReleased } from "../services/discovery-release.js";
import { emitLessonAudit, type LessonRunAuditEventType } from "../lib/audit.js";
import { CO_LEARNING_GENERIC_CUE_SET, buildCoachView, itemRootOf } from "../services/co-learning/cues.js";
import { effectiveReviewStatus } from "../services/content-review/status.js";
import { buildDebrief, type DebriefEvent } from "../services/co-learning/debrief.js";
import { offscreenTemplateByKey, offscreenTemplateFor } from "../services/co-learning/offscreen-templates.js";
import {
  defaultHumanSupportOpener,
  humanSupportConfigured,
  type HumanSupportOpener,
} from "../services/co-learning/support.js";

const ADULT_RELATIONSHIPS: readonly LearnerRelationship[] = ["guardian", "caregiver", "teacher", "therapist"];
const LIVE_STATUSES: readonly CoLearningStatus[] = ["invited", "active", "handed_back", "paused"];
const JOINED_STATUSES: readonly CoLearningStatus[] = ["active", "handed_back", "paused"];
const LESSON_NOT_LIVE = new Set(["COMPLETED", "ABANDONED"]);
/** An adult with no heartbeat for this long is shown as "not here right now". */
const ADULT_PRESENCE_SECONDS = 120;
const CONTRACT = LEARNING_EXPERIENCE_CONTRACTS.coLearning;

type SessionRow = typeof coLearningSessions.$inferSelect;
type LessonShellData = {
  lesson: Lesson;
  state: LessonShellState;
  concept?: { conceptId: string } | null;
  tutorSlug?: string;
};

export interface CoLearningDeps {
  openHumanSupport?: HumanSupportOpener;
  supportConfigured?: () => boolean;
  now?: () => Date;
}

function adultRelationshipOf(relationships: readonly LearnerRelationship[]): CoLearningAdultRelationship | null {
  for (const r of ADULT_RELATIONSHIPS) if (relationships.includes(r)) return r as CoLearningAdultRelationship;
  return null;
}

function rowsOf(result: any): any[] {
  return Array.isArray(result) ? result : (result?.rows ?? []);
}

export function registerCoLearningRoutes(app: FastifyInstance, db: any, deps: CoLearningDeps = {}): void {
  const now = deps.now ?? (() => new Date());
  const openHumanSupport = deps.openHumanSupport ?? defaultHumanSupportOpener;
  const supportConfigured = deps.supportConfigured ?? humanSupportConfigured;

  const audit = (
    request: FastifyRequest,
    eventType: LessonRunAuditEventType,
    session: { tenantId: string; learnerId: string; id: string; lessonSessionId?: string },
    details: Record<string, unknown> = {},
  ) =>
    emitLessonAudit({
      db,
      request,
      eventType,
      tenantId: session.tenantId,
      learnerId: session.learnerId,
      sessionId: session.lessonSessionId ?? null,
      resourceType: "co_learning_session",
      resourceId: session.id,
      details,
    });

  async function loadSession(id: string): Promise<SessionRow | null> {
    if (!UUID_RE.test(id)) return null;
    const [row] = await db.select().from(coLearningSessions).where(eq(coLearningSessions.id, id)).limit(1);
    return row ?? null;
  }

  /** Foreign-tenant / unknown sessions are indistinguishable (404). */
  function hiddenFrom(caller: Caller, session: SessionRow | null): boolean {
    return !session || (!caller.isService && caller.tenantId !== session.tenantId);
  }

  /** Lazy invite expiry (no cron): an expired invite becomes `expired` on read. */
  async function expireIfLapsed(session: SessionRow): Promise<SessionRow> {
    if (session.status !== "invited" || !session.inviteExpiresAt || session.inviteExpiresAt.getTime() > now().getTime()) return session;
    const [updated] = await db
      .update(coLearningSessions)
      .set({ status: "expired", inviteCodeHash: null, version: sql`${coLearningSessions.version} + 1`, updatedAt: now() })
      .where(and(eq(coLearningSessions.id, session.id), eq(coLearningSessions.status, "invited")))
      .returning();
    if (updated) {
      await db
        .insert(coLearningEvents)
        .values({
          tenantId: session.tenantId,
          learnerId: session.learnerId,
          coLearningSessionId: session.id,
          lessonSessionId: session.lessonSessionId,
          kind: "expired",
          actorKind: "system",
          clientEventId: "system:expired",
          requestDigest: "system",
        })
        .onConflictDoNothing();
      return updated;
    }
    return (await loadSession(session.id)) ?? session;
  }

  async function lessonShellFor(lessonSessionId: string): Promise<{ row: any; shell: LessonShellData | null }> {
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, lessonSessionId)).limit(1);
    const shell = (row?.sessionData as { lessonShell?: LessonShellData } | null)?.lessonShell ?? null;
    return { row: row ?? null, shell };
  }

  /**
   * What the lesson is about, for the adult confirming which child and which
   * lesson they are joining: title, subject and goal only — never step
   * content or answers (those stay on the coach view).
   */
  async function lessonSummaryFor(lessonSessionId: string) {
    const { row, shell } = await lessonShellFor(lessonSessionId);
    if (!shell?.lesson) return null;
    return {
      title: shell.lesson.title,
      subject: row?.subject ? String(row.subject).toLowerCase() : null,
      goal: { objective: shell.lesson.objective, whyItMatters: shell.lesson.why ?? null },
    };
  }

  async function itemEffectFor(lessonSessionId: string, stepId: string | null): Promise<CoLearningItemEffect> {
    if (!stepId) return "none";
    const rows = await db
      .select({ effect: coLearningEvents.itemEffect })
      .from(coLearningEvents)
      .where(and(eq(coLearningEvents.lessonSessionId, lessonSessionId), eq(coLearningEvents.itemRootId, itemRootOf(stepId))));
    let effect: CoLearningItemEffect = "none";
    for (const r of rows) effect = maxItemEffect(effect, r.effect as CoLearningItemEffect);
    return effect;
  }

  async function adultDisplayName(userId: string | null): Promise<string | null> {
    if (!userId) return null;
    const [u] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
    const first = String(u?.name ?? "").trim().split(/\s+/)[0];
    return first || null;
  }

  function adultPresent(session: SessionRow): boolean {
    if (!JOINED_STATUSES.includes(session.status as CoLearningStatus) || !session.adultUserId) return false;
    const seen = session.adultLastSeenAt ?? session.joinedAt;
    return Boolean(seen && now().getTime() - seen.getTime() <= ADULT_PRESENCE_SECONDS * 1000);
  }

  async function learnerView(session: SessionRow, code: string | null): Promise<CoLearningLearnerView & Record<string, unknown>> {
    const status = session.status as CoLearningStatus;
    const present = adultPresent(session);
    let nextActions: CoLearningLearnerView["nextActions"];
    if (status === "invited") {
      nextActions = session.initiatedBy === "adult" ? ["accept_adult", "decline_adult"] : ["keep_going_with_tutor", "take_a_break"];
    } else if (status === "expired" || status === "cancelled") {
      nextActions = ["keep_going_with_tutor", "take_a_break", "try_again_later"];
    } else if (status === "paused") {
      nextActions = ["take_a_break", "keep_going_with_tutor"];
    } else if ((status === "active" || status === "handed_back") && !present) {
      nextActions = ["keep_going_with_tutor", "take_a_break", "try_again_later"];
    } else {
      nextActions = ["keep_going_with_tutor"];
    }
    return {
      contract: CONTRACT,
      sessionId: session.id,
      status,
      version: session.version,
      mode: session.mode as CoLearningLearnerView["mode"],
      initiatedBy: session.initiatedBy,
      adultPresent: present,
      adultDisplayName: JOINED_STATUSES.includes(status) || (status === "invited" && session.initiatedBy === "adult")
        ? await adultDisplayName(session.adultUserId ?? session.invitedAdultUserId)
        : null,
      invite: code && session.inviteExpiresAt ? { code, expiresAt: session.inviteExpiresAt.toISOString() } : null,
      inviteExpiresAt: status === "invited" && session.inviteExpiresAt ? session.inviteExpiresAt.toISOString() : null,
      nextActions,
    };
  }

  function adultStatusView(session: SessionRow) {
    return {
      contract: CONTRACT,
      sessionId: session.id,
      learnerId: session.learnerId,
      lessonSessionId: session.lessonSessionId,
      status: session.status,
      version: session.version,
      mode: session.mode,
      initiatedBy: session.initiatedBy,
      joinedByMe: false,
      joinedAt: session.joinedAt?.toISOString() ?? null,
      handedBackAt: session.handedBackAt?.toISOString() ?? null,
      inviteExpiresAt: session.status === "invited" && session.inviteExpiresAt ? session.inviteExpiresAt.toISOString() : null,
      endedAt: session.endedAt?.toISOString() ?? null,
      debriefAvailable: Boolean(session.debrief),
    };
  }

  /**
   * The joined adult, re-authorized now. A revoked relationship ends the
   * live session (`adult_relationship_ended`) and closes the adult view.
   */
  async function requireJoinedAdult(
    request: FastifyRequest,
    reply: FastifyReply,
    sessionId: string,
  ): Promise<{ session: SessionRow; caller: Caller; relationship: CoLearningAdultRelationship } | null> {
    const caller = callerOf(request);
    if (!caller) {
      refuse(reply, 401, "authentication_required", "sign in to continue");
      return null;
    }
    const session = await loadSession(sessionId);
    if (hiddenFrom(caller, session)) {
      refuse(reply, 404, "co_learning_not_found", "co-learning session not found");
      return null;
    }
    if (!isAdultCaller(caller)) {
      refuse(reply, 403, "adult_token_required", "this view is for the adult who joined");
      return null;
    }
    if (session!.adultUserId !== caller.sub) {
      refuse(reply, 403, "adult_not_invited", "only the adult who joined can use this view");
      return null;
    }
    const decision = await resolveLearnerAccess(db, {
      actorId: caller.sub,
      actorRole: caller.role.toLowerCase(),
      actorTenantId: caller.tenantId ?? undefined,
      learnerId: session!.learnerId,
    });
    const relationship = decision.allow ? adultRelationshipOf(decision.relationships) : null;
    if (!relationship) {
      if (LIVE_STATUSES.includes(session!.status as CoLearningStatus)) {
        await db
          .update(coLearningSessions)
          .set({ status: "ended", endedAt: now(), endReason: "adult_relationship_ended", version: sql`${coLearningSessions.version} + 1`, updatedAt: now() })
          .where(and(eq(coLearningSessions.id, session!.id), inArray(coLearningSessions.status, [...LIVE_STATUSES])));
      }
      refuse(reply, 403, "adult_relationship_required", "you no longer have an active relationship with this learner");
      return null;
    }
    return { session: session!, caller, relationship };
  }

  async function guardianUserIds(learner: { parentId: string }, learnerId: string): Promise<string[]> {
    const seats = await db
      .select({ userId: learnerParents.userId })
      .from(learnerParents)
      .where(and(eq(learnerParents.learnerId, learnerId), inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"]), isNotNull(learnerParents.userId)));
    return [...new Set<string>([learner.parentId, ...seats.map((s: { userId: string }) => s.userId)].filter(Boolean))];
  }

  // ── 1. create (child asks / adult offers) ────────────────────────────────
  app.post<{ Body: { clientRequestId?: string; lessonSessionId?: string; mode?: string } }>(
    "/api/learning/co-learning/sessions",
    async (request, reply) => {
      const done = timeRoute("co_learning", "create");
      try {
        if (!(await experienceEnabledForTenant(db, request, "coLearningCoach"))) return featureDisabled(reply, "co_learning");
        const body = request.body ?? {};
        const clientRequestId = String(body.clientRequestId ?? "");
        const lessonSessionId = String(body.lessonSessionId ?? "");
        const mode = String(body.mode ?? "paired_device");
        if (!CLIENT_KEY_RE.test(clientRequestId)) return refuse(reply, 400, "invalid_client_request_id", "clientRequestId is required");
        if (!UUID_RE.test(lessonSessionId)) return refuse(reply, 400, "invalid_lesson_session_id", "lessonSessionId must be a uuid");
        if (!(CO_LEARNING_MODES as readonly string[]).includes(mode)) return refuse(reply, 400, "invalid_mode", "mode must be paired_device or shared_device");
        const caller = callerOf(request);
        if (!caller) return refuse(reply, 401, "authentication_required", "sign in to continue");

        const { row: lesson, shell } = await lessonShellFor(lessonSessionId);
        if (!lesson || (!caller.isService && caller.tenantId !== lesson.tenantId)) return refuse(reply, 404, "lesson_session_not_found", "lesson session not found");
        const isLearner = caller.role === "LEARNER";
        const scope = await requireLearnerRelationshipAccess(db, request, reply, lesson.learnerId, isLearner ? ["self"] : ADULT_RELATIONSHIPS);
        if (!scope) return;
        // Discovery release, before the replay and any session row.
        if (await holdUntilDiscoveryReleased(db, reply, scope.tenantId, scope.learnerId)) return;
        if (LESSON_NOT_LIVE.has(lesson.status) || !shell) {
          return refuse(reply, 409, "lesson_session_not_live", "co-learning joins a lesson that is still in progress", { recovery: { action: "start_lesson" } });
        }
        const adultRelationship = isLearner ? null : adultRelationshipOf(scope.relationships);
        const digest = stableDigest({ lessonSessionId, mode, initiatedBy: isLearner ? "learner" : "adult", by: caller.sub });

        const result = await db.transaction(async (tx: any) => {
          // Serialize creation per lesson session.
          await tx.select({ id: lessonSessions.id }).from(lessonSessions).where(eq(lessonSessions.id, lessonSessionId)).for("update");
          const [live] = await tx
            .select()
            .from(coLearningSessions)
            .where(and(eq(coLearningSessions.lessonSessionId, lessonSessionId), inArray(coLearningSessions.status, [...LIVE_STATUSES])))
            .limit(1);
          if (live) {
            const [prior] = await tx
              .select()
              .from(coLearningEvents)
              .where(and(eq(coLearningEvents.coLearningSessionId, live.id), eq(coLearningEvents.clientEventId, clientRequestId)))
              .limit(1);
            if (!prior) return { conflict: "already_live" as const, live };
            if (prior.requestDigest !== digest) return { conflict: "key" as const, live };
            // Replay: a child-initiated invite rotates its code (only the hash is stored).
            if (live.status === "invited" && live.initiatedBy === "learner") {
              const code = newShortCode(CO_LEARNING_INVITE_POLICY.codeLength);
              const [rotated] = await tx
                .update(coLearningSessions)
                .set({ inviteCodeHash: sha256Hex(code), inviteAttempts: 0, inviteExpiresAt: new Date(now().getTime() + CO_LEARNING_INVITE_POLICY.ttlSeconds * 1000), version: sql`${coLearningSessions.version} + 1`, updatedAt: now() })
                .where(eq(coLearningSessions.id, live.id))
                .returning();
              return { replayed: true, session: rotated as SessionRow, code };
            }
            return { replayed: true, session: live as SessionRow, code: null };
          }
          const code = isLearner ? newShortCode(CO_LEARNING_INVITE_POLICY.codeLength) : null;
          const [created] = await tx
            .insert(coLearningSessions)
            .values({
              tenantId: scope.tenantId,
              learnerId: scope.learnerId,
              lessonSessionId,
              status: "invited",
              mode,
              initiatedBy: isLearner ? "learner" : "adult",
              createdByUserId: caller.sub,
              invitedAdultUserId: isLearner ? null : caller.sub,
              adultRelationship,
              inviteCodeHash: code ? sha256Hex(code) : null,
              inviteExpiresAt: new Date(now().getTime() + CO_LEARNING_INVITE_POLICY.ttlSeconds * 1000),
            })
            .returning();
          await tx.insert(coLearningEvents).values({
            tenantId: scope.tenantId,
            learnerId: scope.learnerId,
            coLearningSessionId: created.id,
            lessonSessionId,
            kind: "invited",
            actorKind: isLearner ? "learner" : "adult",
            actorUserId: caller.sub,
            clientEventId: clientRequestId,
            requestDigest: digest,
          });
          if (isLearner) {
            const audience = await guardianUserIds(scope.learner, scope.learnerId);
            if (audience.length) {
              await tx
                .insert(notificationTasks)
                .values(
                  audience.map((userId) => ({
                    tenantId: scope.tenantId,
                    learnerId: scope.learnerId,
                    audienceUserId: userId,
                    audienceRole: "parent",
                    kind: "co_learning_help_requested",
                    title: "Your child asked for help",
                    body: "Your child would like you to join their lesson. Open AIVO to join with the code on their screen.",
                    deepLink: { path: `/parent/learners/${scope.learnerId}/co-learning`, learnerId: scope.learnerId, coLearningSessionId: created.id },
                    priority: "high",
                    dedupeKey: `co-learning:${created.id}:invite:${userId}`,
                    expiresAt: created.inviteExpiresAt,
                  })),
                )
                .onConflictDoNothing();
            }
          }
          await emitExperienceEvent(tx, {
            feature: "co_learning",
            event: "requested",
            tenantId: scope.tenantId,
            aggregateType: "co_learning_session",
            aggregateId: created.id,
            transitionKey: "invited",
            contract: CONTRACT,
            categories: { initiatedBy: created.initiatedBy, mode },
          });
          return { created: true, session: created as SessionRow, code };
        });

        if ("conflict" in result) {
          return result.conflict === "key"
            ? refuse(reply, 409, "idempotency_key_conflict", "this request id was already used for a different request")
            : refuse(reply, 409, "co_learning_already_live", "this lesson already has a co-learning session", { existingSessionId: result.live.id });
        }
        await audit(request, "CO_LEARNING_REQUESTED", { ...result.session }, { initiatedBy: result.session.initiatedBy, mode, replayed: Boolean(result.replayed) });
        const view = isLearner ? await learnerView(result.session, result.code) : { ...adultStatusView(result.session), lesson: await lessonSummaryFor(result.session.lessonSessionId) };
        return reply.code(result.replayed ? 200 : 201).send({ ...view, replayed: Boolean(result.replayed) });
      } finally {
        done();
      }
    },
  );

  // ── 1b. learner re-shows a code (rotates it; the old one stops working) ──
  app.post<{ Params: { id: string } }>("/api/learning/co-learning/sessions/:id/invite-code", async (request, reply) => {
    if (!(await experienceEnabledForTenant(db, request, "coLearningCoach"))) return featureDisabled(reply, "co_learning");
    const caller = callerOf(request);
    if (!caller) return refuse(reply, 401, "authentication_required", "sign in to continue");
    const session = await loadSession(request.params.id);
    if (hiddenFrom(caller, session)) return refuse(reply, 404, "co_learning_not_found", "co-learning session not found");
    const scope = await requireLearnerRelationshipAccess(db, request, reply, session!.learnerId, ["self"]);
    if (!scope) return;
    if (session!.status !== "invited" || session!.initiatedBy !== "learner") return refuse(reply, 409, "illegal_transition", "only a waiting help request has a code");
    const code = newShortCode(CO_LEARNING_INVITE_POLICY.codeLength);
    const [rotated] = await db
      .update(coLearningSessions)
      .set({ inviteCodeHash: sha256Hex(code), inviteAttempts: 0, inviteExpiresAt: new Date(now().getTime() + CO_LEARNING_INVITE_POLICY.ttlSeconds * 1000), version: sql`${coLearningSessions.version} + 1`, updatedAt: now() })
      .where(and(eq(coLearningSessions.id, session!.id), eq(coLearningSessions.status, "invited")))
      .returning();
    if (!rotated) return refuse(reply, 409, "illegal_transition", "the help request is no longer waiting");
    return learnerView(rotated, code);
  });

  // ── 2. adult joins with the code the child shows ─────────────────────────
  app.post<{ Body: { code?: string } }>("/api/learning/co-learning/join", async (request, reply) => {
    const done = timeRoute("co_learning", "join");
    try {
      if (!(await experienceEnabledForTenant(db, request, "coLearningCoach"))) return featureDisabled(reply, "co_learning");
      const caller = callerOf(request);
      if (!caller) return refuse(reply, 401, "authentication_required", "sign in to continue");
      if (!isAdultCaller(caller)) return refuse(reply, 403, "adult_token_required", "an adult account joins with the code");
      const code = normalizeShortCode(request.body?.code);
      if (!code) return refuse(reply, 400, "invite_invalid", "enter the code shown on your child's screen");
      const [session] = await db.select().from(coLearningSessions).where(eq(coLearningSessions.inviteCodeHash, sha256Hex(code))).limit(1);
      if (!session || session.tenantId !== caller.tenantId || session.status !== "invited") {
        return refuse(reply, 404, "invite_invalid", "that code is not valid", { recovery: { action: "ask_child_to_show_code_again" } });
      }
      if (session.inviteAttempts >= CO_LEARNING_INVITE_POLICY.maxRedeemAttemptsPerCode) {
        return refuse(reply, 429, "invite_attempts_exhausted", "too many attempts with this code", { retryable: false, recovery: { action: "ask_child_to_show_code_again" } });
      }
      if (!session.inviteExpiresAt || session.inviteExpiresAt.getTime() <= now().getTime()) {
        await expireIfLapsed(session);
        await audit(request, "CO_LEARNING_JOIN_REFUSED", session, { reason: "invite_expired" });
        return refuse(reply, 410, "invite_expired", "that code has expired", { recovery: { action: "ask_child_to_show_code_again" } });
      }
      const countFailure = async (reason: string) => {
        await db
          .update(coLearningSessions)
          .set({ inviteAttempts: sql`${coLearningSessions.inviteAttempts} + 1`, updatedAt: now() })
          .where(eq(coLearningSessions.id, session.id));
        await audit(request, "CO_LEARNING_JOIN_REFUSED", session, { reason });
      };
      if (session.invitedAdultUserId && session.invitedAdultUserId !== caller.sub) {
        await countFailure("adult_not_invited");
        return refuse(reply, 403, "adult_not_invited", "this help request is for another adult");
      }
      const decision = await resolveLearnerAccess(db, {
        actorId: caller.sub,
        actorRole: caller.role.toLowerCase(),
        actorTenantId: caller.tenantId ?? undefined,
        learnerId: session.learnerId,
      });
      const relationship = decision.allow ? adultRelationshipOf(decision.relationships) : null;
      if (!relationship) {
        await countFailure("adult_relationship_required");
        return refuse(reply, 403, "adult_relationship_required", "your account is not linked to this learner");
      }
      const joined = await db.transaction(async (tx: any) => {
        const [locked] = await tx.select().from(coLearningSessions).where(eq(coLearningSessions.id, session.id)).for("update");
        if (!locked || locked.status !== "invited" || locked.inviteCodeHash !== sha256Hex(code)) return null;
        const [updated] = await tx
          .update(coLearningSessions)
          .set({
            status: coLearningTransition("invited", "join")!,
            adultUserId: caller.sub,
            adultRelationship: relationship,
            inviteCodeHash: null,
            joinedAt: now(),
            adultLastSeenAt: now(),
            version: sql`${coLearningSessions.version} + 1`,
            updatedAt: now(),
          })
          .where(eq(coLearningSessions.id, session.id))
          .returning();
        await tx.insert(coLearningEvents).values({
          tenantId: session.tenantId,
          learnerId: session.learnerId,
          coLearningSessionId: session.id,
          lessonSessionId: session.lessonSessionId,
          kind: "joined",
          actorKind: "adult",
          actorUserId: caller.sub,
          clientEventId: `join:${caller.sub}`,
          requestDigest: "join",
        }).onConflictDoNothing();
        await emitExperienceEvent(tx, {
          feature: "co_learning",
          event: "joined",
          tenantId: session.tenantId,
          aggregateType: "co_learning_session",
          aggregateId: session.id,
          transitionKey: "joined",
          contract: CONTRACT,
          categories: { mode: session.mode, initiatedBy: session.initiatedBy, relationship },
        });
        return updated as SessionRow;
      });
      if (!joined) return refuse(reply, 404, "invite_invalid", "that code was already used", { recovery: { action: "ask_child_to_show_code_again" } });
      await audit(request, "CO_LEARNING_JOINED", joined, { relationship, mode: joined.mode });
      return { ...adultStatusView(joined), joinedByMe: true, lesson: await lessonSummaryFor(joined.lessonSessionId) };
    } finally {
      done();
    }
  });

  // ── 3. learner accepts / declines an adult's offer ───────────────────────
  for (const decision of ["accept", "decline"] as const) {
    app.post<{ Params: { id: string } }>(`/api/learning/co-learning/sessions/:id/${decision}`, async (request, reply) => {
      if (decision === "accept" && !(await experienceEnabledForTenant(db, request, "coLearningCoach"))) return featureDisabled(reply, "co_learning");
      const caller = callerOf(request);
      if (!caller) return refuse(reply, 401, "authentication_required", "sign in to continue");
      let session = await loadSession(request.params.id);
      if (hiddenFrom(caller, session)) return refuse(reply, 404, "co_learning_not_found", "co-learning session not found");
      const scope = await requireLearnerRelationshipAccess(db, request, reply, session!.learnerId, ["self"]);
      if (!scope) return;
      // Discovery release: accepting coaching on a lesson is held; declining is not.
      if (decision === "accept" && (await holdUntilDiscoveryReleased(db, reply, scope.tenantId, scope.learnerId))) return;
      session = await expireIfLapsed(session!);
      if (session.initiatedBy !== "adult") return refuse(reply, 409, "illegal_transition", "only an adult's offer to join is accepted here");
      if (session.status === (decision === "accept" ? "active" : "cancelled")) return learnerView(session, null); // replay
      if (session.status !== "invited") {
        return refuse(reply, session.status === "expired" ? 410 : 409, session.status === "expired" ? "invite_expired" : "illegal_transition", "this offer is no longer waiting");
      }
      let relationship: CoLearningAdultRelationship | null = null;
      if (decision === "accept") {
        // The offering adult must STILL hold the relationship at acceptance.
        const [adult] = await db.select({ role: users.role }).from(users).where(eq(users.id, session.invitedAdultUserId!)).limit(1);
        const adultDecision = adult
          ? await resolveLearnerAccess(db, { actorId: session.invitedAdultUserId!, actorRole: String(adult.role).toLowerCase(), actorTenantId: session.tenantId, learnerId: session.learnerId })
          : null;
        relationship = adultDecision?.allow ? adultRelationshipOf(adultDecision.relationships) : null;
        if (!relationship) {
          await db
            .update(coLearningSessions)
            .set({ status: "cancelled", inviteCodeHash: null, endReason: "adult_relationship_ended", version: sql`${coLearningSessions.version} + 1`, updatedAt: now() })
            .where(and(eq(coLearningSessions.id, session.id), eq(coLearningSessions.status, "invited")));
          return refuse(reply, 409, "adult_relationship_required", "that adult can no longer join", { recovery: { action: "keep_going_with_tutor" } });
        }
      }
      const updated = await db.transaction(async (tx: any) => {
        const [row] = await tx
          .update(coLearningSessions)
          .set(
            decision === "accept"
              ? { status: "active", adultUserId: session!.invitedAdultUserId, adultRelationship: relationship, learnerAcceptedAt: now(), joinedAt: now(), adultLastSeenAt: now(), version: sql`${coLearningSessions.version} + 1`, updatedAt: now() }
              : { status: "cancelled", endReason: "declined_by_learner", version: sql`${coLearningSessions.version} + 1`, updatedAt: now() },
          )
          .where(and(eq(coLearningSessions.id, session!.id), eq(coLearningSessions.status, "invited")))
          .returning();
        if (!row) return null;
        await tx.insert(coLearningEvents).values({
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          coLearningSessionId: row.id,
          lessonSessionId: row.lessonSessionId,
          kind: decision === "accept" ? "accepted" : "declined",
          actorKind: "learner",
          actorUserId: caller.sub,
          clientEventId: `learner:${decision}`,
          requestDigest: decision,
        }).onConflictDoNothing();
        if (decision === "accept") {
          await emitExperienceEvent(tx, {
            feature: "co_learning",
            event: "joined",
            tenantId: row.tenantId,
            aggregateType: "co_learning_session",
            aggregateId: row.id,
            transitionKey: "joined",
            contract: CONTRACT,
            categories: { mode: row.mode, initiatedBy: row.initiatedBy, relationship },
          });
        }
        return row as SessionRow;
      });
      if (!updated) return refuse(reply, 409, "illegal_transition", "this offer is no longer waiting");
      if (decision === "accept") await audit(request, "CO_LEARNING_ACCEPTED", updated, { relationship });
      return learnerView(updated, null);
    });
  }

  // ── 4. status (learner-safe or adult status; never cues) ─────────────────
  app.get<{ Params: { id: string } }>("/api/learning/co-learning/sessions/:id", async (request, reply) => {
    const caller = callerOf(request);
    if (!caller) return refuse(reply, 401, "authentication_required", "sign in to continue");
    let session = await loadSession(request.params.id);
    if (hiddenFrom(caller, session)) return refuse(reply, 404, "co_learning_not_found", "co-learning session not found");
    const isLearner = caller.role === "LEARNER";
    const scope = await requireLearnerRelationshipAccess(db, request, reply, session!.learnerId, isLearner ? ["self"] : ADULT_RELATIONSHIPS);
    if (!scope) return;
    session = await expireIfLapsed(session!);
    if (isLearner) return learnerView(session, null);
    return { ...adultStatusView(session), joinedByMe: session.adultUserId === caller.sub, lesson: await lessonSummaryFor(session.lessonSessionId) };
  });

  // ── 5. adult-only coaching view ──────────────────────────────────────────
  app.get<{ Params: { id: string } }>("/api/learning/co-learning/sessions/:id/coach", async (request, reply) => {
    const done = timeRoute("co_learning", "coach");
    try {
      const joined = await requireJoinedAdult(request, reply, request.params.id);
      if (!joined) return;
      const { session, relationship } = joined;
      if (!JOINED_STATUSES.includes(session.status as CoLearningStatus)) return refuse(reply, 409, "illegal_transition", "coaching is only available while co-learning is live");
      const { row, shell } = await lessonShellFor(session.lessonSessionId);
      if (!shell) return refuse(reply, 409, "lesson_session_not_live", "the lesson is not available");
      const step = shell.lesson.steps[shell.state.stepIndex] ?? null;
      const view = buildCoachView({
        sessionId: session.id,
        status: session.status as CoLearningStatus,
        version: session.version,
        lessonSessionId: session.lessonSessionId,
        lessonShell: shell,
        contentSource: row?.contentSource ?? null,
        languages: { instruction: (shell as any).languages?.instructionLanguage ?? null, ui: (shell as any).languages?.uiLocale ?? null },
        adultRole: relationship,
        itemEffect: await itemEffectFor(session.lessonSessionId, step?.id ?? null),
        supportConfigured: supportConfigured(),
        genericCueSetReviewed: (await effectiveReviewStatus(db, "co_learning_cue_set", CO_LEARNING_GENERIC_CUE_SET.key)) === "reviewed",
      });
      // The adult now holds this item's answer and we cannot confirm it was
      // not shared: record the item as `unconfirmed` (idempotent per item)
      // BEFORE the answer-bearing content leaves the server, so the child's
      // attempt on it can never count as a fresh independent check — even
      // after a hand-back or a break (answer-bearing content is withheld then).
      if (step && (view.cue?.answerBearing || view.lookFor?.answerBearing)) {
        const root = itemRootOf(step.id);
        await db
          .insert(coLearningEvents)
          .values({
            tenantId: session.tenantId,
            learnerId: session.learnerId,
            coLearningSessionId: session.id,
            lessonSessionId: session.lessonSessionId,
            kind: "cues_viewed",
            actorKind: "adult",
            actorUserId: joined.caller.sub,
            stepId: step.id,
            itemRootId: root,
            helpGiven: [],
            itemEffect: "unconfirmed",
            clientEventId: `cues:${root}`,
            requestDigest: stableDigest({ cues: root }),
          })
          .onConflictDoNothing();
        view.itemEffect = maxItemEffect(view.itemEffect, "unconfirmed");
        view.freshCheckRequired = true;
      }
      await db.update(coLearningSessions).set({ adultLastSeenAt: now() }).where(eq(coLearningSessions.id, session.id));
      await audit(request, "CO_LEARNING_CUES_READ", session, { stepId: step?.id ?? null, answerBearingServed: view.freshCheckRequired && !view.answerBearingWithheld });
      reply.header("cache-control", "private, no-store");
      return view;
    } finally {
      done();
    }
  });

  async function recordEvent(
    tx: any,
    session: SessionRow,
    input: {
      kind: string;
      action?: CoLearningAdultAction | null;
      actorUserId: string;
      stepId: string | null;
      helpGiven: CoLearningHelpGiven[];
      itemEffect: CoLearningItemEffect;
      observation?: CoLearningObservation | null;
      note?: string | null;
      clientEventId: string;
      digest: string;
    },
  ) {
    await tx.insert(coLearningEvents).values({
      tenantId: session.tenantId,
      learnerId: session.learnerId,
      coLearningSessionId: session.id,
      lessonSessionId: session.lessonSessionId,
      kind: input.kind,
      action: input.action ?? null,
      actorKind: "adult",
      actorUserId: input.actorUserId,
      stepId: input.stepId,
      itemRootId: input.stepId ? itemRootOf(input.stepId) : null,
      helpGiven: input.helpGiven,
      itemEffect: input.itemEffect,
      observation: input.observation ?? null,
      note: input.note ?? null,
      clientEventId: input.clientEventId,
      requestDigest: input.digest,
    });
  }

  async function priorEvent(tx: any, sessionId: string, clientEventId: string) {
    const [prior] = await tx
      .select()
      .from(coLearningEvents)
      .where(and(eq(coLearningEvents.coLearningSessionId, sessionId), eq(coLearningEvents.clientEventId, clientEventId)))
      .limit(1);
    return prior ?? null;
  }

  function parseHelp(raw: unknown): CoLearningHelpGiven[] | null {
    if (raw === undefined) return [];
    if (!Array.isArray(raw) || raw.length > 9) return null;
    const out: CoLearningHelpGiven[] = [];
    for (const h of raw) {
      if (!(CO_LEARNING_HELP_GIVEN as readonly unknown[]).includes(h)) return null;
      if (!out.includes(h as CoLearningHelpGiven)) out.push(h as CoLearningHelpGiven);
    }
    return out;
  }

  const ACTION_DEFAULT_HELP: Partial<Record<CoLearningAdultAction, CoLearningHelpGiven>> = {
    wait: "waited",
    ask_question: "asked_question",
    offer_hint: "gave_hint",
    demonstrate_example: "showed_similar_example",
  };
  const ACTION_EVENT: Partial<Record<CoLearningAdultAction, "hand_back" | "resume_coaching" | "pause">> = {
    hand_back: "hand_back",
    resume_coaching: "resume_coaching",
    take_break: "pause",
  };

  // ── 6. adult actions ─────────────────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: { clientEventId?: string; action?: string; stepId?: string; helpGiven?: unknown; expectedVersion?: number } }>(
    "/api/learning/co-learning/sessions/:id/actions",
    async (request, reply) => {
      const done = timeRoute("co_learning", "action");
      try {
        const body = request.body ?? {};
        const clientEventId = String(body.clientEventId ?? "");
        const action = body.action as CoLearningAdultAction;
        if (!CLIENT_KEY_RE.test(clientEventId)) return refuse(reply, 400, "invalid_client_event_id", "clientEventId is required");
        if (!(CO_LEARNING_ADULT_ACTIONS as readonly string[]).includes(action)) return refuse(reply, 400, "invalid_action", "unknown action");
        let help = parseHelp(body.helpGiven);
        if (!help) return refuse(reply, 400, "invalid_help_given", "helpGiven must use the listed options");
        if (body.stepId !== undefined && (typeof body.stepId !== "string" || body.stepId.length > 128)) return refuse(reply, 400, "invalid_step_id", "stepId is invalid");
        if (body.expectedVersion !== undefined && !Number.isInteger(body.expectedVersion)) return refuse(reply, 400, "invalid_expected_version", "expectedVersion must be an integer");
        const joined = await requireJoinedAdult(request, reply, request.params.id);
        if (!joined) return;
        const { caller } = joined;
        const { row: lessonRow, shell } = await lessonShellFor(joined.session.lessonSessionId);
        const subjectKey = lessonRow?.subject ? String(lessonRow.subject).toLowerCase() : null;
        const currentStepId = shell?.lesson.steps[shell.state.stepIndex]?.id ?? null;
        const stepId = (body.stepId as string | undefined) ?? currentStepId;
        if (!help.length && ACTION_DEFAULT_HELP[action]) help = [ACTION_DEFAULT_HELP[action]!];
        // Help the adult reports is ALWAYS evaluated, whatever the action: a
        // hand-back / break / support request that carries "showed_answer"
        // still exposes the item (it must never re-credit as independent).
        const itemEffect = coLearningHelpEffect(help);
        const digest = stableDigest({ action, stepId, help, expectedVersion: body.expectedVersion ?? null });

        const outcome = await db.transaction(async (tx: any) => {
          const [locked] = await tx.select().from(coLearningSessions).where(eq(coLearningSessions.id, joined.session.id)).for("update");
          const prior = await priorEvent(tx, locked.id, clientEventId);
          if (prior) return prior.requestDigest === digest ? { replayed: true, session: locked as SessionRow } : { error: "key" as const };
          if (body.expectedVersion !== undefined && body.expectedVersion !== locked.version) return { error: "stale" as const, currentVersion: locked.version };
          const status = locked.status as CoLearningStatus;
          let next: CoLearningStatus = status;
          const event = ACTION_EVENT[action] ?? (action === "resume_coaching" ? "resume_coaching" : null);
          if (event) {
            const to = coLearningTransition(status, event) ?? (action === "resume_coaching" ? coLearningTransition(status, "resume") : null);
            if (!to) return { error: "illegal" as const, currentVersion: locked.version };
            next = to;
          } else if (action === "request_human_support") {
            if (!JOINED_STATUSES.includes(status)) return { error: "illegal" as const, currentVersion: locked.version };
          } else if (status !== "active") {
            return { error: "illegal" as const, currentVersion: locked.version };
          }
          await recordEvent(tx, locked, {
            kind: action === "request_human_support" ? "support_requested" : "action",
            action,
            actorUserId: caller.sub,
            stepId,
            helpGiven: help!,
            itemEffect,
            clientEventId,
            digest,
          });
          let updated = locked as SessionRow;
          if (next !== status || itemEffect !== "none") {
            const [row] = await tx
              .update(coLearningSessions)
              .set({
                status: next,
                ...(next === "handed_back" ? { handedBackAt: now() } : {}),
                adultLastSeenAt: now(),
                version: sql`${coLearningSessions.version} + 1`,
                updatedAt: now(),
              })
              .where(eq(coLearningSessions.id, locked.id))
              .returning();
            updated = row as SessionRow;
          }
          if (next === "handed_back" && status !== "handed_back") {
            await emitExperienceEvent(tx, {
              feature: "co_learning",
              event: "handed_back",
              tenantId: locked.tenantId,
              aggregateType: "co_learning_session",
              aggregateId: locked.id,
              transitionKey: `handed_back:${clientEventId}`,
              contract: CONTRACT,
            });
          }
          if (action === "request_human_support") {
            await emitExperienceEvent(tx, {
              feature: "co_learning",
              event: "support_requested",
              tenantId: locked.tenantId,
              aggregateType: "co_learning_session",
              aggregateId: locked.id,
              transitionKey: clientEventId,
              contract: CONTRACT,
            });
          }
          return { session: updated };
        });
        if ("error" in outcome) {
          if (outcome.error === "key") return refuse(reply, 409, "idempotency_key_conflict", "this event id was already used for a different action");
          if (outcome.error === "stale") return refuse(reply, 409, "stale_version", "the session changed; re-read it", { currentVersion: outcome.currentVersion, retryable: true });
          return refuse(reply, 409, "illegal_transition", "that action is not available right now", { currentVersion: outcome.currentVersion });
        }
        await audit(request, "CO_LEARNING_ACTION_RECORDED", outcome.session, { action, itemEffect, replayed: Boolean((outcome as { replayed?: boolean }).replayed) });
        let supportRequest: Record<string, unknown> | undefined;
        if (action === "request_human_support") {
          const [learnerRow] = await db.select({ schoolId: learners.schoolId }).from(learners).where(eq(learners.id, joined.session.learnerId)).limit(1);
          const result = await openHumanSupport({
            tenantId: joined.session.tenantId,
            learnerId: joined.session.learnerId,
            schoolId: learnerRow?.schoolId ?? null,
            subjectKey,
            skillId: shell?.lesson.skillCode ?? null,
            coLearningSessionId: joined.session.id,
          }).catch(() => ({ status: "unavailable" as const, reason: "support_service_error" }));
          supportRequest =
            result.status === "unavailable"
              ? { status: "unavailable", reason: result.reason, nextActions: ["keep_going_with_tutor", "take_a_break", "try_again_later"] }
              : { status: result.status, caseId: result.caseId };
        }
        return {
          ...adultStatusView(outcome.session),
          joinedByMe: true,
          itemEffect,
          freshCheckRequired: itemEffect === "exposed" || itemEffect === "unconfirmed",
          replayed: Boolean((outcome as { replayed?: boolean }).replayed),
          ...(supportRequest ? { supportRequest } : {}),
        };
      } finally {
        done();
      }
    },
  );

  // ── 7. adult observations (adult input, never validated evidence) ───────
  app.post<{ Params: { id: string }; Body: { clientEventId?: string; stepId?: string; observation?: string; helpGiven?: unknown; note?: string } }>(
    "/api/learning/co-learning/sessions/:id/observations",
    async (request, reply) => {
      const body = request.body ?? {};
      const clientEventId = String(body.clientEventId ?? "");
      if (!CLIENT_KEY_RE.test(clientEventId)) return refuse(reply, 400, "invalid_client_event_id", "clientEventId is required");
      if (!(CO_LEARNING_OBSERVATIONS as readonly unknown[]).includes(body.observation)) return refuse(reply, 400, "invalid_observation", "observation must use the listed options");
      const help = parseHelp(body.helpGiven);
      if (!help) return refuse(reply, 400, "invalid_help_given", "helpGiven must use the listed options");
      if (body.note !== undefined && (typeof body.note !== "string" || body.note.length > 280)) return refuse(reply, 400, "invalid_note", "note must be at most 280 characters");
      if (body.stepId !== undefined && (typeof body.stepId !== "string" || body.stepId.length > 128)) return refuse(reply, 400, "invalid_step_id", "stepId is invalid");
      const joined = await requireJoinedAdult(request, reply, request.params.id);
      if (!joined) return;
      if (!JOINED_STATUSES.includes(joined.session.status as CoLearningStatus) && joined.session.status !== "ended") {
        return refuse(reply, 409, "illegal_transition", "observations are recorded during or right after co-learning");
      }
      const stepId = (body.stepId as string | undefined) ?? null;
      const itemEffect = coLearningHelpEffect(help);
      const digest = stableDigest({ stepId, observation: body.observation, help, note: body.note ?? null });
      const outcome = await db.transaction(async (tx: any) => {
        const prior = await priorEvent(tx, joined.session.id, clientEventId);
        if (prior) return prior.requestDigest === digest ? { replayed: true } : { error: "key" as const };
        await recordEvent(tx, joined.session, {
          kind: "observation",
          actorUserId: joined.caller.sub,
          stepId,
          helpGiven: help,
          itemEffect,
          observation: body.observation as CoLearningObservation,
          note: body.note ?? null,
          clientEventId,
          digest,
        });
        return { replayed: false };
      });
      if ("error" in outcome) return refuse(reply, 409, "idempotency_key_conflict", "this event id was already used for a different observation");
      await audit(request, "CO_LEARNING_ACTION_RECORDED", joined.session, { kind: "observation", itemEffect, replayed: outcome.replayed });
      return reply.code(outcome.replayed ? 200 : 201).send({
        recorded: true,
        replayed: outcome.replayed,
        itemEffect,
        evidenceStatus: "adult_observation_not_validated",
      });
    },
  );

  // ── 8. heartbeat / reconnect (same session, re-authorized) ───────────────
  app.post<{ Params: { id: string } }>("/api/learning/co-learning/sessions/:id/heartbeat", async (request, reply) => {
    const joined = await requireJoinedAdult(request, reply, request.params.id);
    if (!joined) return;
    if (!JOINED_STATUSES.includes(joined.session.status as CoLearningStatus)) return { ...adultStatusView(joined.session), joinedByMe: true };
    const [row] = await db
      .update(coLearningSessions)
      .set({ adultLastSeenAt: now() })
      .where(eq(coLearningSessions.id, joined.session.id))
      .returning();
    return { ...adultStatusView(row as SessionRow), joinedByMe: true };
  });

  async function nextReviewAt(session: SessionRow, skillCode: string | null): Promise<Date | null> {
    if (skillCode) {
      const [mem] = await db
        .select({ at: learnerSkillMemory.nextReviewAt })
        .from(learnerSkillMemory)
        .where(and(eq(learnerSkillMemory.learnerId, session.learnerId), eq(learnerSkillMemory.skillId, skillCode)))
        .limit(1);
      if (mem?.at) return mem.at;
    }
    if (session.tutorSessionId) {
      const [rec] = await db
        .select({ at: tutorOutcomeRecords.nextReviewAt })
        .from(tutorOutcomeRecords)
        .where(eq(tutorOutcomeRecords.sessionId, session.tutorSessionId))
        .orderBy(desc(tutorOutcomeRecords.createdAt))
        .limit(1);
      if (rec?.at) return rec.at;
    }
    return null;
  }

  /** Human-review status of a follow-up template (draft until a review matches its digest). */
  async function followUpReview(templateKey: string): Promise<"reviewed" | "draft_pending_review"> {
    const t = offscreenTemplateByKey(templateKey);
    if (t?.reviewStatus === "reviewed") return "reviewed";
    return effectiveReviewStatus(db, "co_learning_followup", templateKey);
  }

  function followUpWire(row: typeof coLearningFollowups.$inferSelect, reviewStatus: "reviewed" | "draft_pending_review"): CoLearningFollowUp {
    const t = offscreenTemplateByKey(row.templateKey);
    return {
      id: row.id,
      templateKey: row.templateKey,
      title: t?.title ?? row.templateKey,
      steps: t?.steps ?? [],
      materials: t?.materials ?? [],
      minutes: t?.minutes ?? 5,
      optional: true,
      status: row.status as CoLearningFollowUpStatus,
      objectiveRef: row.objectiveRef,
      reviewStatus,
      observation: (row.observation as CoLearningObservation | null) ?? null,
      evidenceStatus: row.evidenceStatus as CoLearningFollowUp["evidenceStatus"],
    };
  }

  // ── 9. end + debrief ─────────────────────────────────────────────────────
  app.post<{ Params: { id: string } }>("/api/learning/co-learning/sessions/:id/end", async (request, reply) => {
    const caller = callerOf(request);
    if (!caller) return refuse(reply, 401, "authentication_required", "sign in to continue");
    let session = await loadSession(request.params.id);
    if (hiddenFrom(caller, session)) return refuse(reply, 404, "co_learning_not_found", "co-learning session not found");
    if (caller.role === "LEARNER") {
      const scope = await requireLearnerRelationshipAccess(db, request, reply, session!.learnerId, ["self"]);
      if (!scope) return;
    } else {
      const joined = await requireJoinedAdult(request, reply, session!.id);
      if (!joined) return;
      session = joined.session;
    }
    session = await expireIfLapsed(session!);
    // The debrief is ADULT data (help given, observations): a learner who ends
    // (or re-ends) the session gets the learner-safe view, never the debrief.
    if (session.status === "ended" && session.debrief)
      return caller.role === "LEARNER" ? { ...learnerView(session, null), replayed: true } : { debrief: session.debrief, replayed: true, ...adultStatusView(session) };
    if (session.status === "invited") {
      const [row] = await db
        .update(coLearningSessions)
        .set({ status: "cancelled", inviteCodeHash: null, endReason: caller.role === "LEARNER" ? "cancelled_by_learner" : "cancelled_by_adult", version: sql`${coLearningSessions.version} + 1`, updatedAt: now() })
        .where(and(eq(coLearningSessions.id, session.id), eq(coLearningSessions.status, "invited")))
        .returning();
      const cancelled = (row ?? session) as SessionRow;
      return caller.role === "LEARNER" ? learnerView(cancelled, null) : { ...adultStatusView(cancelled), debrief: null };
    }
    if (!JOINED_STATUSES.includes(session.status as CoLearningStatus)) return refuse(reply, 409, "illegal_transition", "this co-learning session is already closed");
    const { row: lessonRow, shell } = await lessonShellFor(session.lessonSessionId);
    if (!shell) return refuse(reply, 409, "lesson_session_not_live", "the lesson is not available");
    const events = (await db.select().from(coLearningEvents).where(eq(coLearningEvents.coLearningSessionId, session.id)).orderBy(coLearningEvents.createdAt)) as Array<
      typeof coLearningEvents.$inferSelect
    >;
    const template = offscreenTemplateFor(lessonRow?.subject ?? null);
    const templateReview = await followUpReview(template.key);
    const review = await nextReviewAt(session, shell.lesson.skillCode ?? null);

    const result = await db.transaction(async (tx: any) => {
      const [locked] = await tx.select().from(coLearningSessions).where(eq(coLearningSessions.id, session!.id)).for("update");
      if (locked.status === "ended" && locked.debrief) return { replayed: true, session: locked as SessionRow };
      if (!JOINED_STATUSES.includes(locked.status)) return { error: "illegal" as const };
      const [followRow] = await tx
        .insert(coLearningFollowups)
        .values({
          tenantId: locked.tenantId,
          learnerId: locked.learnerId,
          coLearningSessionId: locked.id,
          templateKey: template.key,
          templateVersion: template.version,
          objectiveRef: shell.lesson.skillCode ?? null,
          status: "suggested",
        })
        .onConflictDoNothing()
        .returning();
      const follow =
        followRow ??
        (await tx.select().from(coLearningFollowups).where(and(eq(coLearningFollowups.coLearningSessionId, locked.id), eq(coLearningFollowups.templateKey, template.key))).limit(1))[0];
      const debrief: CoLearningDebrief = buildDebrief({
        sessionId: locked.id,
        lesson: shell.lesson,
        state: shell.state,
        windowStart: locked.joinedAt ?? locked.createdAt,
        events: events.map(
          (e): DebriefEvent => ({
            kind: e.kind,
            stepId: e.stepId,
            itemRootId: e.itemRootId,
            itemEffect: e.itemEffect as CoLearningItemEffect,
            helpGiven: (e.helpGiven as CoLearningHelpGiven[]) ?? [],
            observation: (e.observation as CoLearningObservation | null) ?? null,
            createdAt: e.createdAt,
          }),
        ),
        followUp: follow ? followUpWire(follow, templateReview) : null,
        nextReviewAt: review,
      });
      const [row] = await tx
        .update(coLearningSessions)
        .set({
          status: coLearningTransition(locked.status, "end")!,
          endedAt: now(),
          endReason: caller.role === "LEARNER" ? "ended_by_learner" : "ended_by_adult",
          debrief,
          version: sql`${coLearningSessions.version} + 1`,
          updatedAt: now(),
        })
        .where(eq(coLearningSessions.id, locked.id))
        .returning();
      await tx.insert(coLearningEvents).values({
        tenantId: locked.tenantId,
        learnerId: locked.learnerId,
        coLearningSessionId: locked.id,
        lessonSessionId: locked.lessonSessionId,
        kind: "ended",
        actorKind: caller.role === "LEARNER" ? "learner" : "adult",
        actorUserId: caller.sub,
        clientEventId: "system:ended",
        requestDigest: "end",
      }).onConflictDoNothing();
      await emitExperienceEvent(tx, {
        feature: "co_learning",
        event: "ended",
        tenantId: locked.tenantId,
        aggregateType: "co_learning_session",
        aggregateId: locked.id,
        transitionKey: "ended",
        contract: CONTRACT,
        categories: {
          endedBy: caller.role === "LEARNER" ? "learner" : "adult",
          demonstratedIndependently: debrief.demonstrated.filter((d) => d.independent).length,
          neededSupport: debrief.neededSupport.length,
          followUpOffered: Boolean(debrief.followUp),
        },
      });
      return { session: row as SessionRow };
    });
    if ("error" in result) return refuse(reply, 409, "illegal_transition", "this co-learning session is already closed");
    await audit(request, "CO_LEARNING_ENDED", result.session, { endedBy: caller.role === "LEARNER" ? "learner" : "adult", replayed: Boolean(result.replayed) });
    if (caller.role === "LEARNER") return { ...learnerView(result.session, null), replayed: Boolean(result.replayed) };
    return { ...adultStatusView(result.session), debrief: result.session.debrief, replayed: Boolean(result.replayed) };
  });

  app.get<{ Params: { id: string } }>("/api/learning/co-learning/sessions/:id/debrief", async (request, reply) => {
    const joined = await requireJoinedAdult(request, reply, request.params.id);
    if (!joined) return;
    if (!joined.session.debrief) return refuse(reply, 409, "illegal_transition", "the debrief is ready when co-learning ends");
    const follow = await db.select().from(coLearningFollowups).where(eq(coLearningFollowups.coLearningSessionId, joined.session.id));
    reply.header("cache-control", "private, no-store");
    const debrief = joined.session.debrief as CoLearningDebrief;
    // The follow-up's live status (it may have been done since the debrief was written).
    return { ...debrief, followUp: follow[0] ? followUpWire(follow[0], await followUpReview(follow[0].templateKey)) : debrief.followUp };
  });

  // ── 10. offscreen follow-up ──────────────────────────────────────────────
  const FOLLOWUP_TRANSITIONS: Record<string, readonly CoLearningFollowUpStatus[]> = {
    suggested: ["accepted", "done", "skipped"],
    accepted: ["done", "skipped"],
    done: [],
    skipped: [],
    expired: [],
  };
  app.post<{ Params: { followupId: string }; Body: { status?: string; observation?: string; expectedVersion?: number } }>(
    "/api/learning/co-learning/followups/:followupId",
    async (request, reply) => {
      const body = request.body ?? {};
      if (!UUID_RE.test(request.params.followupId)) return refuse(reply, 404, "co_learning_not_found", "follow-up not found");
      if (!(CO_LEARNING_FOLLOWUP_STATUSES as readonly unknown[]).includes(body.status)) return refuse(reply, 400, "invalid_status", "unknown follow-up status");
      if (body.observation !== undefined && !(CO_LEARNING_OBSERVATIONS as readonly unknown[]).includes(body.observation)) return refuse(reply, 400, "invalid_observation", "observation must use the listed options");
      if (body.observation !== undefined && body.status !== "done") return refuse(reply, 400, "invalid_observation", "an observation is recorded when the follow-up is done");
      if (!Number.isInteger(body.expectedVersion)) return refuse(reply, 400, "invalid_expected_version", "expectedVersion is required");
      const [follow] = await db.select().from(coLearningFollowups).where(eq(coLearningFollowups.id, request.params.followupId)).limit(1);
      if (!follow) return refuse(reply, 404, "co_learning_not_found", "follow-up not found");
      const joined = await requireJoinedAdult(request, reply, follow.coLearningSessionId);
      if (!joined) return;
      if (follow.status === body.status && follow.version === body.expectedVersion! + 1) return { ...followUpWire(follow, await followUpReview(follow.templateKey)), replayed: true };
      if (follow.version !== body.expectedVersion) return refuse(reply, 409, "stale_version", "the follow-up changed; re-read it", { currentVersion: follow.version, retryable: true });
      if (!FOLLOWUP_TRANSITIONS[follow.status]?.includes(body.status as CoLearningFollowUpStatus)) return refuse(reply, 409, "illegal_transition", "that follow-up change is not allowed");
      const observation = (body.observation as CoLearningObservation | undefined) ?? null;
      const [row] = await db
        .update(coLearningFollowups)
        .set({
          status: body.status,
          ...(observation
            ? { observation, observedByUserId: joined.caller.sub, observedAt: now(), evidenceStatus: "recorded_supported_observation" }
            : {}),
          version: sql`${coLearningFollowups.version} + 1`,
          updatedAt: now(),
        })
        .where(and(eq(coLearningFollowups.id, follow.id), eq(coLearningFollowups.version, follow.version)))
        .returning();
      if (!row) return refuse(reply, 409, "stale_version", "the follow-up changed; re-read it", { retryable: true });
      if (observation) {
        await db
          .insert(coLearningEvents)
          .values({
            tenantId: follow.tenantId,
            learnerId: follow.learnerId,
            coLearningSessionId: follow.coLearningSessionId,
            lessonSessionId: joined.session.lessonSessionId,
            kind: "followup",
            actorKind: "adult",
            actorUserId: joined.caller.sub,
            observation,
            itemEffect: "none",
            clientEventId: `followup:${follow.id}`,
            requestDigest: stableDigest({ observation }),
          })
          .onConflictDoNothing();
      }
      await audit(request, "CO_LEARNING_ACTION_RECORDED", joined.session, { kind: "followup", status: body.status, observed: Boolean(observation) });
      return followUpWire(row, await followUpReview(row.templateKey));
    },
  );

  // ── 11. adult entry from the parent/teacher home ─────────────────────────
  app.get<{ Params: { learnerId: string } }>("/api/learning/co-learning/learners/:learnerId/live", async (request, reply) => {
    const scope = await requireLearnerRelationshipAccess(db, request, reply, request.params.learnerId, ADULT_RELATIONSHIPS);
    if (!scope) return;
    const lessons = await db
      .select({
        id: lessonSessions.id,
        status: lessonSessions.status,
        subject: lessonSessions.subject,
        startedAt: lessonSessions.startedAt,
        sessionData: lessonSessions.sessionData,
      })
      .from(lessonSessions)
      .where(
        and(
          eq(lessonSessions.learnerId, scope.learnerId),
          eq(lessonSessions.tenantId, scope.tenantId),
          inArray(lessonSessions.status, ["STARTED", "CONTENT_READY", "IN_PROGRESS"]),
          sql`${lessonSessions.sessionData} ? 'lessonShell'`,
        ),
      )
      .orderBy(desc(lessonSessions.startedAt))
      .limit(5);
    const live = await db
      .select()
      .from(coLearningSessions)
      .where(
        and(
          eq(coLearningSessions.learnerId, scope.learnerId),
          eq(coLearningSessions.tenantId, scope.tenantId),
          or(inArray(coLearningSessions.status, [...LIVE_STATUSES]))!,
        ),
      );
    const caller = scope.caller;
    const fresh = await Promise.all((live as SessionRow[]).map((s) => expireIfLapsed(s)));
    return {
      contract: CONTRACT,
      learnerId: scope.learnerId,
      relationship: adultRelationshipOf(scope.relationships),
      lessons: lessons.map((l: any) => {
        const shell = (l.sessionData as { lessonShell?: LessonShellData } | null)?.lessonShell;
        return {
          lessonSessionId: l.id,
          status: l.status,
          subject: l.subject,
          tutorSlug: shell?.tutorSlug ?? null,
          objective: shell?.lesson?.objective ?? null,
          startedAt: l.startedAt?.toISOString?.() ?? null,
        };
      }),
      coLearning: fresh
        .filter((s) => LIVE_STATUSES.includes(s.status as CoLearningStatus))
        .map((s) => ({ ...adultStatusView(s), joinedByMe: s.adultUserId === caller.sub })),
    };
  });
}
