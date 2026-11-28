import { internalSenderSecret } from "@aivo/security/internal-service-token";
import {
  ACCOUNT_ROLE_FOR_INVITE,
  mayAutoAcceptInvite,
  type ExistingInvitee,
} from "../lib/invite-eligibility.js";
import { type FastifyInstance, type FastifyReply } from "fastify";
import { canonicalFamilyIep } from "../lib/canonical-family-iep.js";
import { familyIepAccessDenial } from "../lib/parent-iep-reports.js";
import { emailLogHash, matchesLegacyInternalSecret } from "@aivo/security";
import { desc, eq, and, inArray, isNull, sql } from "drizzle-orm";
import crypto from "node:crypto";
import {
  learnerParents,
  learnerTeachers,
  learnerCaregivers,
  learnerTherapists,
  teacherParentInvites,
  accessInvitations,
  learners,
  users,
  brainInsights,
  brainStates,
  iepGoals,
  therapyGoals,
  teacherAssessments,
  therapistAssessments,
  caregiverObservations,
  parentAssessments,
  contributionAcknowledgements, contributionSubmissionVersions,
  classrooms,
  classroomEnrollments,
  schools,
  tenants,
  subscriptions,
  effectiveLearnerPlanAssignments as learnerPlanAssignments,
  parentNotifications,
  enqueueAdaptiveEvent,
  withTenantContext,
  withoutTenantContext,
  type TenantTransaction,
} from "@aivo/db";
import {
  deriveContributionStatus,
  summariseVoices,
  type MemberInput,
  type ContributionSignal,
  type InviteStatus,
} from "../lib/contribution-status.js";
import { type AuthUser, authenticateRequest, isUuid, verifyParentOwnership } from "../auth.js";
import {
  authorizeLearnerRead,
  authorizeLearnerReadTiers,
  listCareTeamLearnerIds,
  sendLearnerReadDenied,
  type LearnerReadDecision,
  CLINICAL_PROFILE_READ,
  IEP_GOALS_READ,
  IEP_PROFILE_READ,
  INSIGHT_CONTRIBUTE,
  LEARNER_DETAIL_READ,
  OBSERVATIONS_READ,
  PROGRESS_READ,
  THERAPY_GOALS_READ,
} from "../lib/learner-read-access.js";
import { listTeacherLearnerIds, resolveTeacherLink } from "../lib/policy.js";
import { mirrorRelationshipLifecycle, toLifecycleRole } from "../lib/relationship-outbox.js";
import { reconcileCoParentMembership } from "../lib/co-parent-membership.js";
import { acceptAccessInvitation } from "./access-grants.js";
import {
  handleSeatDenial,
  isLiveSeatConflict,
  loadTeamLearnerContext,
  removeTeamMember,
  resendTeamInvitation,
  type TeamInvitationResend,
} from "./learner-team.js";
import { emitFamilyAudit, emitChildProfileDisclosure } from "../lib/audit.js";
import {
  withSeatReservation,
  resolveEntitlementForLearner,
  ensurePrimaryParentSeat,
  SeatLimitError,
} from "../lib/collaboration-seats.js";
import {
  isCollaborationRole,
  toCollaborationLimitError,
  type CollaborationRole,
} from "@aivo/billing-entitlements";
import {
  getCollaborationByLearnerIdContributionsSchema,
  collaborationContributionOptOutSchema,
  getCollaborationByLearnerIdMembersSchema,
  collaborationByLearnerIdInviteTeacherSchema,
  collaborationByLearnerIdInviteCaregiverSchema,
  collaborationByLearnerIdInviteTherapistSchema,
  deleteCollaborationByLearnerIdMemberByMemberIdSchema,
  collaborationByLearnerIdInsightSchema,
  getCollaborationByLearnerIdBrainTeacherSchema,
  getCollaborationByLearnerIdBrainCaregiverSchema,
  getCollaborationByLearnerIdBrainTherapistSchema,
  getCollaborationConnectedLearnersSchema,
  collaborationAcceptInviteSchema,
  collaborationDeclineInviteSchema,
  getCollaborationPendingInvitesSchema,
  collaborationInviteParentSchema,
  collaborationInviteParentResendSchema,
  collaborationInviteParentRevokeSchema,
  getCollaborationInviteParentByTeacherSchema,
  getTeacherRosterSchema,
  enrollLearnerSchema,
  collaborationInviteResendSchema,
  collaborationInviteRevokeSchema,
} from "./schemas.js";

const unavailableIep = {
  error: "IEP data is temporarily unavailable",
  code: "iep_read_unavailable",
  retryable: true,
};

function denyCollaborationBrainRead(
  reply: FastifyReply,
  decision: Extract<LearnerReadDecision, { allow: false }>,
) {
  if (decision.reason === "authorization_unavailable") return reply.code(503).send(unavailableIep);
  return sendLearnerReadDenied(reply, decision);
}

/** Keep unrelated progress and therapy fields available on a confirmed plan denial. */
async function collaborationIep(
  db: Parameters<typeof canonicalFamilyIep>[0],
  claims: AuthUser,
  learnerId: string,
  via: string,
) {
  const withheld = Symbol("IEP entitlement denied");
  try {
    return await canonicalFamilyIep(db, claims, learnerId, "profile", async () => {
      const denial = await familyIepAccessDenial(db, claims, learnerId, via);
      if (denial?.retryable) throw new Error("IEP entitlement unavailable");
      if (denial) throw withheld;
    });
  } catch (error) {
    if (error === withheld) return "withheld" as const;
    return "unavailable" as const;
  }
}

const INVITE_TTL_HOURS = 72;

/**
 * The typed refusal for a caller whose account email is not verified. Same
 * code as the access-invitation accept (access-grants.ts), which web and
 * native already map to their "Verify your email first" state.
 */
const EMAIL_UNVERIFIED_CODE = "policy.denied_email_unverified";

function hashInviteToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

// Sprint 5 (invite-flows): per-user invite rate limiting. Protects against
// invite spam (e.g. a compromised account blasting addresses). Two fixed
// windows per inviter (10/hour, 50/day) plus per-tenant ceilings (30/hour,
// 200/day) across all 4 invite kinds (teacher, caregiver, therapist,
// teacher_parent). The buckets are DURABLE — they live in Postgres
// (`invite_rate_limits`) and are mutated by a single atomic upsert, so the
// limits hold across replicas and restarts. See ../lib/invite-rate-limit.ts;
// re-exported here so existing tests/imports keep working.
export {
  checkInviteRateLimit,
  resetInviteRateLimitsForTest,
} from "../lib/invite-rate-limit.js";
import { checkInviteRateLimit } from "../lib/invite-rate-limit.js";
import { familyRouteLog } from "../lib/route-log.js";
import { callInternalService } from "@aivo/security";
import { createCounter } from "@aivo/observability";

/**
 * D-13: a teacher-enrolled learner in a contracted (district or sponsor)
 * tenant must hold a contract seat, or they resolve to the Free plan. The
 * seat is assigned by billing-svc, which owns the seat pool. It runs after the
 * enrollment commits (billing-svc must see the learner row). An outcome
 * without a seat is never silent: it is counted, logged and returned to the
 * enrolling teacher.
 */
const teacherEnrollSeatUnassigned = createCounter("family_teacher_enroll_seat_unassigned_total", ["reason"]);

type TeacherEnrollSeat =
  | { assigned: true; contractId?: string }
  | { assigned: false; reason: string };

async function assignTeacherEnrolledSeat(input: {
  tenantId: string;
  learnerId: string;
  schoolId: string | null;
  accountOwnerId: string | null;
  assignedBy: string;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}): Promise<TeacherEnrollSeat> {
  const env = input.env ?? process.env;
  const base = (env.BILLING_SVC_URL || "").trim().replace(/\/$/, "");
  let seat: TeacherEnrollSeat;
  if (!base) {
    seat = { assigned: false, reason: "seat_service_unconfigured" };
  } else {
    const result = await callInternalService<{ contractId?: string; seat?: { contractId?: string } }>({
      serviceName: "family-svc",
      audience: "billing-svc",
      method: "POST",
      url: `${base}/api/billing/internal/seats/${input.tenantId}/assign`,
      tenantId: input.tenantId,
      idempotencyKey: `teacher-enroll-seat:${input.learnerId}`,
      body: {
        learnerId: input.learnerId,
        learnerTenantId: input.tenantId,
        accountOwnerId: input.accountOwnerId,
        schoolId: input.schoolId,
        assignedBy: input.assignedBy,
      },
      fetchImpl: input.fetchImpl,
    });
    if (result.ok) {
      const data = (result.data ?? {}) as { contractId?: string; seat?: { contractId?: string } };
      seat = { assigned: true, contractId: data.contractId ?? data.seat?.contractId };
    } else {
      const excerpt = result.bodyExcerpt ?? "";
      const code = /"code"\s*:\s*"([a-z_]+)"/.exec(excerpt)?.[1];
      seat = { assigned: false, reason: code ?? (result.status ? `seat_service_http_${result.status}` : "seat_service_unavailable") };
    }
  }
  if (!seat.assigned) {
    // seat_pool_not_found is expected for a tenant without a contract
    // (a family or homeschool teacher); it is still counted and logged.
    teacherEnrollSeatUnassigned.increment(1, { reason: seat.reason });
    const level = seat.reason === "seat_pool_not_found" ? "info" : "warn";
    familyRouteLog.logger[level]({ learnerId: input.learnerId, tenantId: input.tenantId, reason: seat.reason }, "teacher-enrolled learner has no contract seat");
  }
  return seat;
}

const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`family-svc: ${name} must be set in production`);
  return devDefault;
}
const COMMS_URL = requireUrl("COMMS_SVC_URL", "http://localhost:3010");
const APP_URL = requireUrl("APP_URL", "http://localhost:5000");
const INTERNAL_KEY = internalSenderSecret("INTERNAL_SERVICE_KEY");

// Best-effort dispatch of a "you're invited" email when a parent adds a
// caregiver / co-parent / teacher / therapist. Failures are logged but
// never block the invite write — the invitee can still self-discover the
// invite by signing up with the same email.
async function sendTeamInviteEmail(
  app: FastifyInstance,
  payload: { to: string; inviterName: string; learnerName: string; role: string; token?: string },
) {
  try {
    // Carry the single-use token so the accept link resolves to exactly this
    // invite. Older links (no token) still work via verified-email matching.
    const acceptUrl = payload.token
      ? `${APP_URL}/accept-invite?token=${encodeURIComponent(payload.token)}&email=${encodeURIComponent(payload.to)}`
      : `${APP_URL}/accept-invite?email=${encodeURIComponent(payload.to)}`;
    const res = await fetch(`${COMMS_URL}/api/comms/internal/team-invite`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-key": INTERNAL_KEY },
      body: JSON.stringify({ ...payload, acceptUrl }),
    });
    if (!res.ok) {
      familyRouteLog.logger.warn(
        { toHash: emailLogHash(payload.to), role: payload.role, status: res.status },
        "team-invite email dispatch returned non-2xx",
      );
    }
  } catch (err: any) {
    familyRouteLog.logger.warn({ toHash: emailLogHash(payload.to), err: err?.message }, "team-invite email dispatch failed");
  }
}

// Sprint 3 (invite-flows): dispatch a teacher→parent invite email via
// comms-svc. Best-effort; the invite row is already persisted so the
// teacher can resend if delivery fails.
async function sendTeacherParentInviteEmail(
  app: FastifyInstance,
  payload: {
    to: string;
    teacherName: string;
    schoolName: string;
    childName: string;
    notes?: string | null;
    token: string;
  },
): Promise<"sent" | "failed"> {
  try {
    const acceptUrl = `${APP_URL}/accept-invite?token=${encodeURIComponent(payload.token)}&email=${encodeURIComponent(payload.to)}`;
    const res = await fetch(`${COMMS_URL}/api/comms/internal/teacher-invite-parent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-key": INTERNAL_KEY },
      body: JSON.stringify({
        to: payload.to,
        teacherName: payload.teacherName,
        schoolName: payload.schoolName,
        childName: payload.childName,
        notes: payload.notes ?? undefined,
        acceptUrl,
      }),
    });
    if (!res.ok) {
      familyRouteLog.logger.warn(
        { toHash: emailLogHash(payload.to), status: res.status },
        "teacher-invite-parent email dispatch returned non-2xx",
      );
      return "failed";
    }
    return "sent";
  } catch (err: any) {
    familyRouteLog.logger.warn(
      { toHash: emailLogHash(payload.to), err: err?.message },
      "teacher-invite-parent email dispatch failed",
    );
    return "failed";
  }
}

// Phase 2 (invite-flows): when an invitee accepts or declines, drop a
// notification into the inviting parent's inbox so they see the outcome
// without polling the care-team page. Best-effort — never blocks the
// response. parent_notifications is not RLS-scoped, so the cross-tenant
// write (invitee tenant → parent tenant) is intentional and safe here.
async function notifyParentOfInviteResponse(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  app: FastifyInstance,
  args: { parentId: string; learnerId: string; outcome: "accepted" | "declined"; role: string },
) {
  if (!args.parentId) return;
  try {
    await db.insert(parentNotifications).values({
      parentId: args.parentId,
      learnerId: args.learnerId,
      type: args.outcome === "accepted" ? "team_invite_accepted" : "team_invite_declined",
      title:
        args.outcome === "accepted"
          ? `Your invited ${args.role} joined the care team`
          : `Your invited ${args.role} declined the invitation`,
      actionUrl: `/parent/learners/${args.learnerId}/team`,
      urgency: "normal",
    } as any);
  } catch (err: any) {
    familyRouteLog.logger.warn(
      { err: err?.message, parentId: args.parentId },
      "parent invite-response notification failed",
    );
  }
}

// Look up the inviter's name and the learner's name so the invite email
// can be personalised. Returns sane fallbacks if either lookup misses.
async function loadInviteContext(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  tenantId: string,
  inviterId: string,
  learnerId: string,
): Promise<{ inviterName: string; learnerName: string }> {
  try {
    // Sprint 14 (RLS): inviter is the learner's parent, so both rows live
    // in the caller's tenant — a plain tenant context covers the reads.
    return await withTenantContext(db, tenantId, async (tx) => {
      const [inviter] = await tx
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, inviterId))
        .limit(1);
      const [learner] = await tx
        .select({ name: learners.name })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      return {
        inviterName: inviter?.name || "A parent",
        learnerName: learner?.name || "their child",
      };
    });
  } catch {
    return { inviterName: "A parent", learnerName: "their child" };
  }
}

// If the invitee already has a registered account we can link the invite
// to their user id and mark it ACCEPTED immediately, so the learner shows
// up in their dashboard without an extra accept-invite hop. Returns
// null when no matching user exists (the normal pending-invite path).
async function findExistingUser(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  emailLower: string,
): Promise<ExistingInvitee | null> {
  try {
    // Sprint 14 (RLS): looking up an invitee's account by email is
    // cross-tenant BY DESIGN (a family can invite a school-tenant
    // teacher). On the app_runtime role the users policy hides foreign
    // rows, so this returns null and the invite simply follows the
    // standard pending flow instead of auto-accepting — graceful, and
    // recorded loudly via withoutTenantContext until a platform
    // email-lookup policy ships (docs/security/rls-rollout.md).
    return await withoutTenantContext(
      db,
      "invite auto-accept: cross-tenant user lookup by email",
      async (tx) => {
        const [u] = await tx
          .select({ id: users.id, role: users.role, emailVerified: users.emailVerified })
          .from(users)
          .where(eq(users.email, emailLower))
          .limit(1);
        return u ?? null;
      },
    );
  } catch {
    return null;
  }
}

interface LearnerId {
  learnerId: string;
}

interface MemberParams extends LearnerId {
  memberId: string;
}

interface MemberTypeQuery {
  memberType?: string;
}

interface InviteTeacherBody {
  email: string;
  name?: string;
}

interface InviteCaregiverBody {
  email: string;
  relationship?: string;
}

interface InviteTherapistBody {
  email: string;
  specialty?: string;
  credentials?: string;
}

interface InsightBody {
  insightText: string;
  domain?: string;
  source?: string;
}

export async function registerCollaborationRoutes(app: FastifyInstance) {
  /**
   * Sprint 14 (RLS): run a read/write batch in the caller's tenant
   * context, with app.user_id set so the learners_collaboration_read
   * policy also surfaces cross-tenant learners linked to this user via
   * an ACCEPTED team membership. Platform-staff tokens carry no tenant
   * uuid — their access runs explicitly unscoped (zero RLS rows on
   * app_runtime; unchanged on owner-role deployments).
   */
  const scoped = <T>(claims: AuthUser, fn: (tx: TenantTransaction) => Promise<T>): Promise<T> =>
    isUuid(claims.tenantId)
      ? withTenantContext(db, claims.tenantId, fn, {
          userId: isUuid(claims.sub) ? claims.sub : undefined,
        })
      : withoutTenantContext(db, `platform-scoped caller (${claims.role})`, fn);

  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  // SEC (invite hardening): a caller may only view/accept invitations for an
  // email they have VERIFIED control of. Registration mints a usable token
  // before the address is verified, so this gate is what stops an attacker
  // registering as the invited address and claiming the invite. Reads the
  // caller's own user row in their tenant context; fails closed.
  const callerEmailVerified = async (claims: AuthUser): Promise<boolean> => {
    if (!isUuid(claims.sub)) return false;
    return scoped(claims, async (tx) => {
      const [u] = await tx
        .select({ v: users.emailVerified })
        .from(users)
        .where(eq(users.id, claims.sub))
        .limit(1);
      return u?.v === true;
    }).catch(() => false);
  };

  // Phase 1 (BIZ-1): a B2C family must hold a paid entitlement to bring a
  // teacher/caregiver/therapist onto a learner's team (the parent-led flow
  // is: subscribe, then invite). B2B tenants are entitled via their
  // district/school contract — never gated here. Reads in tenant context.
  //
  // RT-07: the CANONICAL per-learner plan assignment is checked FIRST — a
  // learner paid through household billing has a learner_plan_assignments
  // row and may have no tenant-level subscription at all, and this gate must
  // agree with the seat resolver (collaboration-seats) about who is paid.
  // The tenant-subscription check remains as the narrow legacy fallback for
  // pre-household rows (it must never be broadened — one tenant subscription
  // does not make every child paid; the per-learner seat resolver still
  // enforces the per-learner limits after this coarse gate).
  const b2cTenantEntitledToInvite = async (
    claims: AuthUser,
    learnerId?: string,
  ): Promise<boolean> => {
    if (!isUuid(claims.tenantId)) return false;
    return scoped(claims, async (tx) => {
      const [t] = await tx
        .select({ type: tenants.type })
        .from(tenants)
        .where(eq(tenants.id, claims.tenantId))
        .limit(1);
      if (!t) return false;
      if (t.type !== "B2C_FAMILY") return true; // contract-entitled
      if (learnerId && isUuid(learnerId)) {
        const assignments = await tx
          .select({ planId: learnerPlanAssignments.planId, status: learnerPlanAssignments.status })
          .from(learnerPlanAssignments)
          .where(eq(learnerPlanAssignments.learnerId, learnerId));
        const live = assignments.some(
          (a) =>
            ["active", "trialing", "grace", "past_due"].includes(a.status) && a.planId !== "free",
        );
        if (live) return true;
      }
      const subs = await tx
        .select({ stripeStatus: subscriptions.stripeStatus, status: subscriptions.status })
        .from(subscriptions)
        .where(eq(subscriptions.tenantId, claims.tenantId));
      return subs.some((s) => {
        const ss = (s.stripeStatus || "").toLowerCase();
        // trialing/active are always entitled; past_due keeps grace access.
        if (ss) return ss === "trialing" || ss === "active" || ss === "past_due";
        return s.status === "ACTIVE"; // legacy pre-Stripe rows
      });
    }).catch(() => false);
  };

  app.get(
    "/api/family/collaboration/:learnerId/members",
    { schema: getCollaborationByLearnerIdMembersSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;
      const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      if (!isParent && claims.role !== "PLATFORM_ADMIN") {
        return reply.code(403).send({ error: "Access denied", code: "parent_owner_required" });
      }

      const teachers = await db
        .select()
        .from(learnerTeachers)
        .where(eq(learnerTeachers.learnerId, learnerId));
      const caregivers = await db
        .select()
        .from(learnerCaregivers)
        .where(eq(learnerCaregivers.learnerId, learnerId));
      const therapists = await db
        .select()
        .from(learnerTherapists)
        .where(eq(learnerTherapists.learnerId, learnerId));
      // Co-parent/guardian seats. Projected explicitly (never a raw spread):
      // learner_parents carries the single-use invite tokenHash, which must
      // not leave the service. isPrimary lets clients hide the viewer's own
      // seat from the teammate list.
      const parents = await db
        .select({
          id: learnerParents.id,
          parentEmail: learnerParents.parentEmail,
          userId: learnerParents.userId,
          isPrimary: learnerParents.isPrimary,
          status: learnerParents.status,
          source: learnerParents.source,
          invitedAt: learnerParents.invitedAt,
          acceptedAt: learnerParents.acceptedAt,
          expiresAt: learnerParents.expiresAt,
        })
        .from(learnerParents)
        .where(eq(learnerParents.learnerId, learnerId));

      // Seat usage now comes from the CANONICAL resolver (same limits the
      // /team/* routes enforce) instead of hardcoded caps — so the legacy
      // members view and the new team surface can never disagree.
      const seatFor = async (role: CollaborationRole) => {
        const { entitlement } = await scoped(claims, (tx) =>
          resolveEntitlementForLearner(tx, learnerId, { role }),
        );
        return {
          used:
            entitlement.activeCount +
            entitlement.pendingReservedCount +
            entitlement.suspendedCount,
          max: entitlement.limit,
        };
      };
      return {
        teachers: teachers.map((t) => ({ ...t, memberType: "teacher" })),
        caregivers: caregivers.map((c) => ({ ...c, memberType: "caregiver" })),
        therapists: therapists.map((t) => ({ ...t, memberType: "therapist" })),
        parents: parents.map((p) => ({ ...p, memberType: "parent" })),
        seats: {
          teacher: await seatFor("teacher"),
          caregiver: await seatFor("caregiver"),
          therapist: await seatFor("therapist"),
          parent: await seatFor("parent"),
        },
      };
    },
  );

  // ─── Sprint C-08: contribution-status hub feed ──────────────────────
  //
  // Single source (web + mobile) of where each invited teammate stands:
  // invited → accepted → contributed. Reads the per-role invite tables
  // (learner_parents co-parent seats included) and the contribution signals
  // (teacher_assessments / therapist_assessments / caregiver_observations /
  // parent_assessments) from the shared @aivo/db schema — family-svc has
  // access to those tables, so the status is composed HERE rather than in the
  // web BFF (the UI contract is identical either way; see Sprint C-08
  // Checkpoint). Derivation is a pure helper (lib/contribution-status) so the
  // per-role rules are unit-tested without a DB.
  //
  // Authz: parent-of-learner (verifyParentOwnership) or PLATFORM_ADMIN get the
  // full projection; an authorized non-parent care-team member (the
  // OBSERVATIONS_READ authority set) gets the REDACTED projection — same shape,
  // no submitted values. A caller with no relationship gets the 403 body
  // (regression test in collaboration.test.ts).
  app.get(
    "/api/family/collaboration/:learnerId/contributions",
    { schema: getCollaborationByLearnerIdContributionsSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;
      // WS3 redacted-hub read: the parent sees values; an authorized
      // non-parent care-team member (teacher relationship / progress-scoped
      // caregiver or therapist grant — the OBSERVATIONS_READ authority set)
      // gets the same projection with sharedWithViewer:false and no values.
      // No relationship at all still gets the single 403 body.
      const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      if (!isParent && claims.role !== "PLATFORM_ADMIN") {
        const decision = await authorizeLearnerRead(db, claims, learnerId, OBSERVATIONS_READ);
        if (!decision.allow) {
          return reply.code(403).send({ error: "Access denied", code: "parent_owner_required" });
        }
      }

      // The primary parent's seat is materialized on demand (idempotent) so
      // the owner always shows in the hub — a learner created before the
      // seat ledger existed has no learner_parents row yet.
      await scoped(claims, (tx) => ensurePrimaryParentSeat(tx, learnerId)).catch(() => undefined);
      const [teachers, caregivers, therapists, parentSeats] = await Promise.all([
        db.select().from(learnerTeachers).where(eq(learnerTeachers.learnerId, learnerId)),
        db.select().from(learnerCaregivers).where(eq(learnerCaregivers.learnerId, learnerId)),
        db.select().from(learnerTherapists).where(eq(learnerTherapists.learnerId, learnerId)),
        db.select().from(learnerParents).where(eq(learnerParents.learnerId, learnerId)),
      ]);
      // The hub tracks every parent seat INCLUDING the primary: the owner's
      // own submission is a contribution with versions, touched fields and
      // informant conflicts like any teammate's. isPrimary stays on the wire
      // so clients can label (or fold) the viewer's own row.
      const coParents = parentSeats;

      // Resolve display names for accepted members (the invitee's account
      // name once they have one); pending invites show the email.
      const memberUserIds = [
        ...teachers.map((t) => t.teacherUserId),
        ...caregivers.map((c) => c.caregiverUserId),
        ...therapists.map((t) => t.therapistUserId),
        ...coParents.map((p) => p.userId),
      ].filter((id): id is string => !!id);
      const nameById = new Map<string, string>();
      if (memberUserIds.length > 0) {
        const userRows = await db
          .select({ id: users.id, name: users.name })
          .from(users)
          .where(inArray(users.id, Array.from(new Set(memberUserIds))));
        for (const u of userRows) if (u.name) nameById.set(u.id, u.name);
      }

      const members: MemberInput[] = [
        ...teachers.map((t) => ({
          id: t.id,
          kind: "teacher" as const,
          email: t.teacherEmail,
          displayName: t.teacherUserId ? (nameById.get(t.teacherUserId) ?? null) : null,
          status: t.status as InviteStatus,
          acceptedAt: t.acceptedAt,
          memberUserId: t.teacherUserId,
        })),
        ...caregivers.map((c) => ({
          id: c.id,
          kind: "caregiver" as const,
          email: c.caregiverEmail,
          displayName: c.caregiverUserId ? (nameById.get(c.caregiverUserId) ?? null) : null,
          status: c.status as InviteStatus,
          acceptedAt: c.acceptedAt,
          memberUserId: c.caregiverUserId,
        })),
        ...therapists.map((t) => ({
          id: t.id,
          kind: "therapist" as const,
          email: t.therapistEmail,
          displayName: t.therapistUserId ? (nameById.get(t.therapistUserId) ?? null) : null,
          status: t.status as InviteStatus,
          acceptedAt: t.acceptedAt,
          memberUserId: t.therapistUserId,
        })),
        ...coParents.map((p) => ({
          id: p.id,
          kind: "parent" as const,
          email: p.parentEmail ?? "",
          displayName: p.userId ? (nameById.get(p.userId) ?? null) : null,
          // The materialized primary seat is ACTIVE (not ACCEPTED); both are
          // live member statuses on the wire.
          status: p.status as InviteStatus,
          acceptedAt: p.acceptedAt,
          memberUserId: p.userId,
          isPrimary: p.isPrimary === true,
        })),
      ];

      // Contribution signals: only COMPLETED assessment rows count; any
      // observation counts. Each carries its author (submittedBy) so the
      // derivation credits the right member. Parent submissions live in
      // parent_assessments — a co-parent's completion credits their seat.
      const [teacherRows, therapistRows, observationRows, parentAssessmentRows] = await Promise.all([
        db
          .select({ id: teacherAssessments.id, submittedBy: teacherAssessments.submittedBy, completedAt: teacherAssessments.completedAt, gradeLevel: teacherAssessments.gradeLevel, subjectArea: teacherAssessments.subjectArea })
          .from(teacherAssessments)
          .where(eq(teacherAssessments.learnerId, learnerId)),
        db
          .select({ id: therapistAssessments.id, submittedBy: therapistAssessments.submittedBy, completedAt: therapistAssessments.completedAt, therapyDiscipline: therapistAssessments.therapyDiscipline })
          .from(therapistAssessments)
          .where(eq(therapistAssessments.learnerId, learnerId)),
        db
          .select({ id: caregiverObservations.id, submittedBy: caregiverObservations.submittedBy, date: caregiverObservations.date })
          .from(caregiverObservations)
          .where(eq(caregiverObservations.learnerId, learnerId)),
        db
          .select({ id: parentAssessments.id, submittedBy: parentAssessments.submittedBy, completedAt: parentAssessments.completedAt, communicationMode: parentAssessments.communicationMode, deviceInteraction: parentAssessments.deviceInteraction, responseMethod: parentAssessments.responseMethod, attentionSpan: parentAssessments.attentionSpan })
          .from(parentAssessments)
          .where(eq(parentAssessments.learnerId, learnerId)),
      ]);

      // WS3 — retained versions: metadata per source row (snapshot bodies stay
      // server-side). Grouped by (sourceKind, sourceId), newest first.
      const versionRows = await db
        .select({
          sourceKind: contributionSubmissionVersions.sourceKind,
          sourceId: contributionSubmissionVersions.sourceId,
          submittedBy: contributionSubmissionVersions.submittedBy,
          version: contributionSubmissionVersions.version,
          touchedFields: contributionSubmissionVersions.touchedFields,
          createdAt: contributionSubmissionVersions.createdAt,
        })
        .from(contributionSubmissionVersions)
        .where(eq(contributionSubmissionVersions.learnerId, learnerId))
        .orderBy(desc(contributionSubmissionVersions.createdAt), desc(contributionSubmissionVersions.version));
      const versionsBySource = new Map<string, { version: number; createdAt: string; touchedFields: string[] }[]>();
      for (const v of versionRows) {
        const key = `${v.sourceKind}:${v.sourceId}`;
        const list = versionsBySource.get(key) ?? [];
        list.push({ version: v.version, createdAt: (v.createdAt as Date).toISOString(), touchedFields: v.touchedFields ?? [] });
        versionsBySource.set(key, list);
      }
      // Versions are attributed to the SUBMITTER, not the invite row: a
      // member's history is every version row they authored, regardless of
      // which source row it landed on (source ids differ per instrument).
      const versionsBySubmitter = new Map<string, { version: number; createdAt: string; touchedFields: string[] }[]>();
      for (const v of versionRows) {
        if (!v.submittedBy) continue;
        const kind = v.sourceKind === "parent_assessment" ? "parent"
          : v.sourceKind === "teacher_assessment" ? "teacher"
          : v.sourceKind === "therapist_assessment" ? "therapist"
          : v.sourceKind === "caregiver_observation" ? "caregiver" : null;
        if (!kind) continue;
        const key = `${kind}:${v.submittedBy}`;
        const list = versionsBySubmitter.get(key) ?? [];
        list.push({ version: v.version, createdAt: (v.createdAt as Date).toISOString(), touchedFields: v.touchedFields ?? [] });
        versionsBySubmitter.set(key, list);
      }
      // Per-instrument fixed-field conflict comparison across ≥2 submitters.

      type InformantConflict = { field: string; submitters: { submittedBy: string | null; sharedWithViewer: boolean; value?: unknown }[] };
      const latestBySubmitter = <T extends { submittedBy: string | null; completedAt?: Date | null }>(rows: T[]): T[] => {
        const done = rows.filter((r) => r.completedAt !== undefined ? !!r.completedAt : true);
        const by = new Map<string, T>();
        for (const r of done) {
          const k = r.submittedBy ?? "__anon__";
          const prev = by.get(k);
          const at = (r.completedAt as Date | null)?.getTime() ?? 0;
          if (!prev || at >= ((prev.completedAt as Date | null)?.getTime() ?? 0)) by.set(k, r);
        }
        return [...by.values()];
      };
      const canViewValues = isParent || claims.role === "PLATFORM_ADMIN";
      const conflictsFor = <T extends { submittedBy: string | null }>(latest: T[], fields: (keyof T)[]): InformantConflict[] | null => {
        if (latest.length < 2) return null;
        const out: InformantConflict[] = [];
        for (const field of fields) {
          const vals = new Set(latest.map((r) => JSON.stringify(r[field] ?? null)));
          if (vals.size > 1) {
            out.push({
              field: String(field),
              submitters: latest.map((r) => canViewValues
                ? { submittedBy: r.submittedBy, sharedWithViewer: true, value: r[field] ?? null }
                : { submittedBy: r.submittedBy, sharedWithViewer: false }),
            });
          }
        }
        return out;
      };
      const conflictsByKind = new Map<string, InformantConflict[] | null>([
        ["parent", conflictsFor(latestBySubmitter(parentAssessmentRows), ["communicationMode", "deviceInteraction", "responseMethod", "attentionSpan"])],
        ["teacher", conflictsFor(latestBySubmitter(teacherRows), ["gradeLevel", "subjectArea"])],
        ["therapist", conflictsFor(latestBySubmitter(therapistRows), ["therapyDiscipline"])],
      ]);
      const memberVersionMeta = (m: { memberUserId?: string | null; kind: string }) => {
        const vs = m.memberUserId ? (versionsBySubmitter.get(`${m.kind}:${m.memberUserId}`) ?? []) : [];
        return { touchedFields: vs.length > 0 ? vs[0]!.touchedFields : null, versions: vs };
      };

      const signals: ContributionSignal[] = [
        ...teacherRows
          .filter((r) => r.completedAt)
          .map((r) => ({ kind: "teacher" as const, contributorUserId: r.submittedBy, at: r.completedAt as Date })),
        ...therapistRows
          .filter((r) => r.completedAt)
          .map((r) => ({ kind: "therapist" as const, contributorUserId: r.submittedBy, at: r.completedAt as Date })),
        ...observationRows.map((r) => ({
          kind: "caregiver" as const,
          contributorUserId: r.submittedBy,
          at: (r.date as Date) ?? new Date(),
        })),
        ...parentAssessmentRows
          .filter((r) => r.completedAt)
          .map((r) => ({ kind: "parent" as const, contributorUserId: r.submittedBy, at: r.completedAt as Date })),
      ];

      // Sprint C-16 — most-recent acknowledgement per contributor email (rides
      // this endpoint, not a parallel one). Reads the shared
      // contribution_acknowledgements table (@aivo/db); family-svc has access.
      const ackRows = await db
        .select({
          contributorEmail: contributionAcknowledgements.contributorEmail,
          acknowledgedAt: contributionAcknowledgements.acknowledgedAt,
        })
        .from(contributionAcknowledgements)
        .where(eq(contributionAcknowledgements.learnerId, learnerId));
      const acknowledgedAtByEmail = new Map<string, string>();
      for (const r of ackRows) {
        const key = (r.contributorEmail ?? "").trim().toLowerCase();
        if (!key) continue;
        const prev = acknowledgedAtByEmail.get(key);
        // Keep the latest acknowledgement (TEXT ISO sorts chronologically).
        if (!prev || r.acknowledgedAt > prev) acknowledgedAtByEmail.set(key, r.acknowledgedAt);
      }

      const statuses = deriveContributionStatus(members, signals, acknowledgedAtByEmail);
      const enriched = statuses.map((s) => {
        const member = members.find((m) => m.id === s.id);
        return {
          ...s,
          ...memberVersionMeta(member ?? { kind: s.kind }),
          informantConflicts: conflictsByKind.get(s.kind) ?? null,
        };
      });
      const voices = summariseVoices(statuses);
      return { members: enriched, voices };
    },
  );

  // Sprint C-08 — contribution-nudge opt-out. Sets the per-member flag the
  // reminder job honors so the recipient stops getting nudges. Internal-key
  // auth: the web BFF's unsubscribe page calls this server-side on the
  // recipient's behalf (the invite id from the unsubscribe link is the intent
  // token). Idempotent and only ever turns reminders OFF.
  app.post(
    "/api/family/collaboration/invites/:kind/:id/contribution-opt-out",
    { schema: collaborationContributionOptOutSchema },
    async (request, reply) => {
      if (!matchesLegacyInternalSecret(request.headers["x-internal-key"], INTERNAL_KEY)) {
        return reply.code(401).send({ error: "Unauthorized" });
      }
      const { kind, id } = request.params as { kind: string; id: string };
      if (kind !== "teacher" && kind !== "caregiver" && kind !== "therapist") {
        return reply.code(400).send({ error: "kind must be teacher | caregiver | therapist" });
      }
      const table =
        kind === "teacher"
          ? learnerTeachers
          : kind === "caregiver"
            ? learnerCaregivers
            : learnerTherapists;
      const [row] = await db.select().from(table).where(eq(table.id, id)).limit(1);
      if (!row) return reply.code(404).send({ error: "Invite not found" });
      await db
        .update(table)
        .set({ contributionNudgeOptOut: true, updatedAt: new Date() } as any)
        .where(eq(table.id, id));
      await emitFamilyAudit({
        db,
        request,
        eventType: "COLLABORATION_INVITE_CONTRIBUTION_OPT_OUT",
        tenantId: row.tenantId ?? null,
        learnerId: row.learnerId,
        resourceId: row.id,
        details: { kind },
        actor: { userId: null, role: "service" },
      });
      return { success: true };
    },
  );

  app.post(
    "/api/family/collaboration/:learnerId/invite/teacher",
    { schema: collaborationByLearnerIdInviteTeacherSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;
      const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      if (!isParent) return reply.code(403).send({ error: "Only parents can invite team members", code: "parent_owner_required" });

      if (!(await b2cTenantEntitledToInvite(claims, learnerId))) {
        return reply
          .code(402)
          .send({ error: "An active AIVO subscription is required to invite team members." });
      }

      const rl = await checkInviteRateLimit(db, claims.sub, claims.tenantId);
      if (!rl.ok) {
        return reply
          .code(429)
          .header("Retry-After", Math.ceil(rl.retryAfterMs / 1000))
          .send({
            error: `Invite rate limit exceeded (${rl.window}). Try again later.`,
          });
      }

      const body = request.body as InviteTeacherBody;
      if (!body.email) return reply.code(400).send({ error: "Email is required" });
      const normalizedEmail = body.email.trim().toLowerCase();

      // Only active invites (PENDING/ACCEPTED) occupy a seat or count as a
      // duplicate — a REVOKED/DECLINED/EXPIRED row frees the slot and lets the
      // parent re-invite (a fresh row preserves the prior one as history).
      const existing = await db
        .select()
        .from(learnerTeachers)
        .where(
          and(
            eq(learnerTeachers.learnerId, learnerId),
            sql`lower(${learnerTeachers.teacherEmail}) = ${normalizedEmail}`,
            inArray(learnerTeachers.status, ["PENDING", "ACCEPTED"]),
          ),
        );
      if (existing.length > 0) return reply.code(409).send({ error: "Teacher already invited" });

      const learnerRows = await scoped(claims, (tx) =>
        tx.select().from(learners).where(eq(learners.id, learnerId)),
      );
      if (learnerRows.length === 0) return reply.code(404).send({ error: "Learner not found" });
      const tenantId = learnerRows[0].tenantId;

      // Seated at once only for an account that verified this address AND
      // already holds the invited role; any other existing account gets the
      // ordinary single-use invitation (lib/invite-eligibility.ts).
      const foundUser = await findExistingUser(db, normalizedEmail);
      const autoAccept = mayAutoAcceptInvite(foundUser, "teacher");
      const existingUser = autoAccept ? foundUser : null;
      // A pending invite carries a single-use token (hash stored, raw emailed)
      // and a TTL; an auto-accepted invite (existing user) needs neither.
      const rawToken = autoAccept ? null : crypto.randomBytes(32).toString("base64url");
      const expiresAt = autoAccept ? null : new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);

      // Canonical, transactional seat enforcement (replaces the legacy hardcoded
      // cap). The advisory lock + entitlement check + insert commit together, so
      // this route now enforces the SAME plan-based limit as /team/* routes.
      let record;
      try {
        record = await withSeatReservation(
          db,
          tenantId,
          learnerId,
          "teacher",
          async ({ tx, planCtx }) => {
            const [r] = await tx
              .insert(learnerTeachers)
              .values({
                tenantId,
                learnerId,
                teacherEmail: normalizedEmail,
                teacherUserId: existingUser?.id ?? null,
                invitedBy: claims.sub,
                status: autoAccept ? "ACCEPTED" : "PENDING",
                acceptedAt: autoAccept ? new Date() : null,
                source: "parent_invited",
                countsTowardPlan: true,
                planIdAtCreation: planCtx.planId,
                enterpriseContractId: planCtx.enterpriseContractId,
                tokenHash: rawToken ? hashInviteToken(rawToken) : null,
                expiresAt,
              })
              .returning();
            return r;
          },
          { source: "family_invitation", action: "invite", userId: claims.sub },
        );
      } catch (e) {
        if (e instanceof SeatLimitError) {
          const err = toCollaborationLimitError(e.entitlement);
          return reply.code(400).send({
            error: "Teacher seat limit reached for this learner's plan. Upgrade for more.",
            ...err,
            entitlement: e.entitlement,
          });
        }
        // The live-seat index refused the row the read above did not see
        // (a concurrent invite, or a seat this route's read does not count):
        // the same answer as the read gives.
        if (isLiveSeatConflict(e)) return reply.code(409).send({ error: "Teacher already invited" });
        throw e;
      }

      const ctx = await loadInviteContext(db, claims.tenantId, claims.sub, learnerId);
      await emitFamilyAudit({
        db,
        request,
        eventType: "CAREGIVER_INVITED",
        tenantId,
        learnerId,
        resourceId: record.id,
        details: { role: "teacher", autoAccept },
      });
      void sendTeamInviteEmail(app, {
        to: normalizedEmail,
        role: "teacher",
        token: rawToken ?? undefined,
        ...ctx,
      });

      return reply.code(201).send(record);
    },
  );

  app.post(
    "/api/family/collaboration/:learnerId/invite/caregiver",
    { schema: collaborationByLearnerIdInviteCaregiverSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;
      const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      if (!isParent) return reply.code(403).send({ error: "Only parents can invite team members", code: "parent_owner_required" });

      if (!(await b2cTenantEntitledToInvite(claims, learnerId))) {
        return reply
          .code(402)
          .send({ error: "An active AIVO subscription is required to invite team members." });
      }

      const rl = await checkInviteRateLimit(db, claims.sub, claims.tenantId);
      if (!rl.ok) {
        return reply
          .code(429)
          .header("Retry-After", Math.ceil(rl.retryAfterMs / 1000))
          .send({
            error: `Invite rate limit exceeded (${rl.window}). Try again later.`,
          });
      }

      const body = request.body as InviteCaregiverBody;
      if (!body.email) return reply.code(400).send({ error: "Email is required" });
      const normalizedEmail = body.email.trim().toLowerCase();

      // Only active invites (PENDING/ACCEPTED) occupy a seat / count as a dup.
      const existing = await db
        .select()
        .from(learnerCaregivers)
        .where(
          and(
            eq(learnerCaregivers.learnerId, learnerId),
            sql`lower(${learnerCaregivers.caregiverEmail}) = ${normalizedEmail}`,
            inArray(learnerCaregivers.status, ["PENDING", "ACCEPTED"]),
          ),
        );
      if (existing.length > 0) return reply.code(409).send({ error: "Caregiver already invited" });

      const learnerRows = await scoped(claims, (tx) =>
        tx.select().from(learners).where(eq(learners.id, learnerId)),
      );
      if (learnerRows.length === 0) return reply.code(404).send({ error: "Learner not found" });
      const tenantId = learnerRows[0].tenantId;

      // Seated at once only for an account that verified this address AND
      // already holds the invited role; any other existing account gets the
      // ordinary single-use invitation (lib/invite-eligibility.ts).
      const foundUser = await findExistingUser(db, normalizedEmail);
      const autoAccept = mayAutoAcceptInvite(foundUser, "caregiver");
      const existingUser = autoAccept ? foundUser : null;
      const rawToken = autoAccept ? null : crypto.randomBytes(32).toString("base64url");
      const expiresAt = autoAccept ? null : new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);

      // Canonical, transactional seat enforcement (replaces the legacy cap).
      let record;
      try {
        record = await withSeatReservation(
          db,
          tenantId,
          learnerId,
          "caregiver",
          async ({ tx, planCtx }) => {
            const [r] = await tx
              .insert(learnerCaregivers)
              .values({
                tenantId,
                learnerId,
                caregiverEmail: normalizedEmail,
                caregiverUserId: existingUser?.id ?? null,
                invitedBy: claims.sub,
                relationship: body.relationship || null,
                status: autoAccept ? "ACCEPTED" : "PENDING",
                acceptedAt: autoAccept ? new Date() : null,
                source: "parent_invited",
                countsTowardPlan: true,
                planIdAtCreation: planCtx.planId,
                enterpriseContractId: planCtx.enterpriseContractId,
                tokenHash: rawToken ? hashInviteToken(rawToken) : null,
                expiresAt,
              })
              .returning();
            return r;
          },
          { source: "family_invitation", action: "invite", userId: claims.sub },
        );
      } catch (e) {
        if (e instanceof SeatLimitError) {
          const err = toCollaborationLimitError(e.entitlement);
          return reply.code(400).send({
            error: "Caregiver seat limit reached for this learner's plan. Upgrade for more.",
            ...err,
            entitlement: e.entitlement,
          });
        }
        // As for the teacher invite above.
        if (isLiveSeatConflict(e)) return reply.code(409).send({ error: "Caregiver already invited" });
        throw e;
      }

      const ctx = await loadInviteContext(db, claims.tenantId, claims.sub, learnerId);
      await emitFamilyAudit({
        db,
        request,
        eventType: "CAREGIVER_INVITED",
        tenantId,
        learnerId,
        resourceId: record.id,
        details: { role: "caregiver", autoAccept },
      });
      void sendTeamInviteEmail(app, {
        to: normalizedEmail,
        role: body.relationship || "co-parent / caregiver",
        token: rawToken ?? undefined,
        ...ctx,
      });

      return reply.code(201).send(record);
    },
  );

  app.post(
    "/api/family/collaboration/:learnerId/invite/therapist",
    { schema: collaborationByLearnerIdInviteTherapistSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;
      const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      if (!isParent) return reply.code(403).send({ error: "Only parents can invite team members", code: "parent_owner_required" });

      if (!(await b2cTenantEntitledToInvite(claims, learnerId))) {
        return reply
          .code(402)
          .send({ error: "An active AIVO subscription is required to invite team members." });
      }

      const rl = await checkInviteRateLimit(db, claims.sub, claims.tenantId);
      if (!rl.ok) {
        return reply
          .code(429)
          .header("Retry-After", Math.ceil(rl.retryAfterMs / 1000))
          .send({
            error: `Invite rate limit exceeded (${rl.window}). Try again later.`,
          });
      }

      const body = request.body as InviteTherapistBody;
      if (!body.email) return reply.code(400).send({ error: "Email is required" });
      const normalizedEmail = body.email.trim().toLowerCase();

      // Only active invites (PENDING/ACCEPTED) occupy a seat / count as a dup.
      const existing = await db
        .select()
        .from(learnerTherapists)
        .where(
          and(
            eq(learnerTherapists.learnerId, learnerId),
            sql`lower(${learnerTherapists.therapistEmail}) = ${normalizedEmail}`,
            inArray(learnerTherapists.status, ["PENDING", "ACCEPTED"]),
          ),
        );
      if (existing.length > 0) return reply.code(409).send({ error: "Therapist already invited" });

      const learnerRows = await scoped(claims, (tx) =>
        tx.select().from(learners).where(eq(learners.id, learnerId)),
      );
      if (learnerRows.length === 0) return reply.code(404).send({ error: "Learner not found" });
      const tenantId = learnerRows[0].tenantId;

      // Seated at once only for an account that verified this address AND
      // already holds the invited role; any other existing account gets the
      // ordinary single-use invitation (lib/invite-eligibility.ts).
      const foundUser = await findExistingUser(db, normalizedEmail);
      const autoAccept = mayAutoAcceptInvite(foundUser, "therapist");
      const existingUser = autoAccept ? foundUser : null;
      const rawToken = autoAccept ? null : crypto.randomBytes(32).toString("base64url");
      const expiresAt = autoAccept ? null : new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);

      // Canonical, transactional seat enforcement (replaces the legacy cap).
      let record;
      try {
        record = await withSeatReservation(
          db,
          tenantId,
          learnerId,
          "therapist",
          async ({ tx, planCtx }) => {
            const [r] = await tx
              .insert(learnerTherapists)
              .values({
                tenantId,
                learnerId,
                therapistEmail: normalizedEmail,
                therapistUserId: existingUser?.id ?? null,
                invitedBy: claims.sub,
                specialty: body.specialty || null,
                credentials: body.credentials || null,
                status: autoAccept ? "ACCEPTED" : "PENDING",
                acceptedAt: autoAccept ? new Date() : null,
                source: "parent_invited",
                countsTowardPlan: true,
                planIdAtCreation: planCtx.planId,
                enterpriseContractId: planCtx.enterpriseContractId,
                tokenHash: rawToken ? hashInviteToken(rawToken) : null,
                expiresAt,
              })
              .returning();
            return r;
          },
          { source: "family_invitation", action: "invite", userId: claims.sub },
        );
      } catch (e) {
        if (e instanceof SeatLimitError) {
          const err = toCollaborationLimitError(e.entitlement);
          return reply.code(400).send({
            error: "Therapist seat limit reached for this learner's plan. Upgrade for more.",
            ...err,
            entitlement: e.entitlement,
          });
        }
        throw e;
      }

      const ctx = await loadInviteContext(db, claims.tenantId, claims.sub, learnerId);
      await emitFamilyAudit({
        db,
        request,
        eventType: "CAREGIVER_INVITED",
        tenantId,
        learnerId,
        resourceId: record.id,
        details: { role: "therapist", autoAccept },
      });
      void sendTeamInviteEmail(app, {
        to: normalizedEmail,
        role: body.specialty || "therapist",
        token: rawToken ?? undefined,
        ...ctx,
      });

      return reply.code(201).send(record);
    },
  );

  app.delete(
    "/api/family/collaboration/:learnerId/member/:memberId",
    { schema: deleteCollaborationByLearnerIdMemberByMemberIdSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId, memberId } = request.params as MemberParams;
      const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      if (!isParent) return reply.code(403).send({ error: "Only parents can remove team members", code: "parent_owner_required" });

      const { memberType } = request.query as MemberTypeQuery;

      // Every role the Team page lists. It sends the row's role as memberType,
      // and "parent" (an invited co-parent or guardian) used to be refused
      // here, so Remove on that row could never succeed.
      if (!memberType || !isCollaborationRole(memberType)) {
        return reply
          .code(400)
          .send({ error: "memberType query param required (teacher|caregiver|therapist|parent)" });
      }
      // One removal for both routes: this one calls the function behind the
      // current DELETE /api/learners/:learnerId/team/members/:memberId, so the
      // row is revoked (not deleted), baseline readiness receives the revoke
      // event, and the audit row and realtime event are the same. This route
      // once deleted the row and did none of that. A member id that matches no
      // row of this type still answers "removed", as the delete did.
      const lctx = await loadTeamLearnerContext(db, claims, learnerId);
      if (lctx && isUuid(memberId)) {
        const outcome = await removeTeamMember(db, request, claims, {
          tenantId: lctx.tenantId,
          learnerId,
          memberId,
          role: memberType,
        });
        // The members list includes the primary parent's own seat.
        if (outcome.code === 403) {
          return reply
            .code(403)
            .send({ error: "The primary parent cannot be removed via team management" });
        }
      }
      return { status: "removed" };
    },
  );

  app.post(
    "/api/family/collaboration/:learnerId/insight",
    { schema: collaborationByLearnerIdInsightSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;

      // Track which relationship authorized the insight so the brain
      // builder (Sprint 4) can weight a perspective by its author's role.
      // Audit A01 (C01 fix round 3, F8): the contributor set is the
      // canonical, tombstone-aware decision (INSIGHT_CONTRIBUTE), not the
      // union of ACCEPTED legacy links — a relationship the parent ended
      // cannot keep authoring insights it can no longer read.
      const decision = await authorizeLearnerRead(db, claims, learnerId, INSIGHT_CONTRIBUTE);
      if (!decision.allow) return sendLearnerReadDenied(reply, decision);
      const authorRole =
        decision.via === "owner" || decision.via === "self"
          ? "parent"
          : decision.via === "teacher"
            ? "teacher"
            : decision.via === "caseload"
              ? "therapist"
              : decision.via === "grant"
                ? claims.role === "TEACHER"
                  ? "teacher"
                  : claims.role === "THERAPIST"
                    ? "therapist"
                    : "caregiver"
                : (claims.role?.toLowerCase() ?? "collaborator");

      const body = request.body as InsightBody;
      if (!body.insightText) return reply.code(400).send({ error: "insightText is required" });

      // Stamp the tenant from the learner row so the insight is tenant-scoped
      // (Sprint 2) — the learner already passed the ownership/member check.
      const [learnerRow] = await scoped(claims, (tx) =>
        tx.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId)).limit(1),
      );

      const [record] = await db
        .insert(brainInsights)
        .values({
          learnerId,
          tenantId: learnerRow?.tenantId ?? null,
          source: body.source || authorRole,
          sourceUserId: claims.sub,
          authorRole,
          insightText: body.insightText,
          domain: body.domain || null,
        })
        .returning();

      await emitFamilyAudit({
        db,
        request,
        eventType: "TEACHER_INSIGHT_SUBMITTED",
        tenantId: learnerRow?.tenantId ?? null,
        learnerId,
        resourceId: record.id,
        details: { authorRole, domain: body.domain || null },
      });

      return reply.code(201).send(record);
    },
  );

  app.get(
    "/api/family/collaboration/:learnerId/brain/teacher",
    { schema: getCollaborationByLearnerIdBrainTeacherSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;

      // Audit A01 (C01 fix round 3, F2): the teacher-scoped brain view carries
      // the active accommodations (support metadata) beside mastery, so it is
      // the IEP-profile read — decided canonically (owner / co-parent, the
      // tombstone-aware teacher relationship, an active caseload, or a
      // clinical-category grant), never on an ACCEPTED legacy link alone.
      const decision = await authorizeLearnerRead(db, claims, learnerId, IEP_PROFILE_READ);
      if (!decision.allow) return denyCollaborationBrainRead(reply, decision);
      const isParent = decision.via === "owner" || decision.via === "self";

      const brain = await db.select().from(brainStates).where(eq(brainStates.learnerId, learnerId));
      if (brain.length === 0) return { brainState: null };

      const canonical = await collaborationIep(db, claims, learnerId, decision.via);
      if (canonical === "unavailable") return reply.code(503).send(unavailableIep);
      const state = brain[0];
      // ADR 0042 §5 — a teacher (not the parent) reading a child's profile is a
      // FERPA cross-role disclosure. Record it (append-only, queryable).
      if (!isParent) {
        await emitChildProfileDisclosure({
          db,
          request,
          tenantId: claims.tenantId || null,
          learnerId,
          readerUserId: claims.sub,
          readerRole: claims.role,
          surface: "family-svc:GET /api/family/collaboration/{learnerId}/brain/teacher",
          dataClass: "brain_state_teacher_scoped",
        });
      }
      return {
        brainState: {
          masteryLevels: state.masteryLevels,
          ...(canonical === "withheld" ? {} : {
            activeAccommodations: canonical ? canonical.profile?.accommodations ?? [] : state.activeAccommodations,
          }),
          curriculumAlignment: state.curriculumAlignment,
          activeTutors: state.activeTutors,
          version: state.version,
        },
        ...(canonical === "withheld" ? { withheld: ["activeAccommodations"] } : {}),
        readOnly: true,
      };
    },
  );

  app.get(
    "/api/family/collaboration/:learnerId/brain/caregiver",
    { schema: getCollaborationByLearnerIdBrainCaregiverSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;

      // Audit A01 (C01 fix round 3, F2): a progress summary decided
      // canonically (PROGRESS_READ — permission-carrying, tombstone- and
      // expiry-aware); the accommodation COUNT is support metadata and rides
      // only on the clinical policy — omitted (named in `withheld`) otherwise.
      const tiered = await authorizeLearnerReadTiers(db, claims, learnerId, PROGRESS_READ, {
        accommodations: CLINICAL_PROFILE_READ,
      });
      if (!tiered.allow) return denyCollaborationBrainRead(reply, tiered.decision);
      const isParent = tiered.decision.via === "owner" || tiered.decision.via === "self";

      const brain = await db.select().from(brainStates).where(eq(brainStates.learnerId, learnerId));
      if (brain.length === 0) return { summary: null };

      const canonical = tiered.extras.accommodations
        ? await collaborationIep(db, claims, learnerId, tiered.decision.via)
        : "withheld";
      if (canonical === "unavailable") return reply.code(503).send(unavailableIep);
      // ADR 0042 §5 — a caregiver (not the parent) reading a child's profile
      // summary is a FERPA cross-role disclosure.
      if (!isParent) {
        await emitChildProfileDisclosure({
          db,
          request,
          tenantId: claims.tenantId || null,
          learnerId,
          readerUserId: claims.sub,
          readerRole: claims.role,
          surface: "family-svc:GET /api/family/collaboration/{learnerId}/brain/caregiver",
          dataClass: "brain_summary_caregiver_scoped",
        });
      }

      const state = brain[0];
      const mastery = (state.masteryLevels as Record<string, unknown>) || {};
      const subjects = Object.keys(mastery);
      const avgMastery =
        subjects.length > 0
          ? Math.round(
              subjects.reduce((sum, s) => {
                const val = mastery[s];
                return sum + (typeof val === "number" ? val : 0);
              }, 0) / subjects.length,
            )
          : 0;

      return {
        summary: {
          overallMastery: avgMastery,
          subjectCount: subjects.length,
          ...(canonical === "withheld" ? {} : {
            activeAccommodationCount: canonical
              ? canonical.profile?.accommodations.length ?? 0
              : ((state.activeAccommodations as unknown[]) || []).length,
          }),
          activeTutorCount: ((state.activeTutors as unknown[]) || []).length,
        },
        ...(canonical === "withheld" ? { withheld: ["activeAccommodationCount"] } : {}),
        readOnly: true,
      };
    },
  );

  app.get(
    "/api/family/collaboration/:learnerId/brain/therapist",
    { schema: getCollaborationByLearnerIdBrainTherapistSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;

      // Audit A01 (C01 fix round 3, F1 — blocking): this view is the CLINICAL
      // brain state (functioning-level / sensory / disability signals / IEP
      // profile). It used to be served on an ACCEPTED learner_therapists row
      // alone — no canonical grant, tombstone, expiry, permission key,
      // sensitivity category or caseload — so a revoked / expired /
      // zero-permission therapist read it while the canonical /brain read
      // denied them, and the district caseload clinician was refused. Now the
      // same decision as /api/family/learners/:id/brain (CLINICAL_PROFILE_READ:
      // owner / co-parent, active caseload, clinical-category grant), with the
      // IEP goals tiered on IEP_GOALS_READ and the therapy goals on
      // THERAPY_GOALS_READ — omitted (named in `withheld`), never a
      // placeholder, when the reader's authority does not cover them.
      const tiered = await authorizeLearnerReadTiers(db, claims, learnerId, CLINICAL_PROFILE_READ, {
        iepGoals: IEP_GOALS_READ,
        therapyGoals: THERAPY_GOALS_READ,
      });
      if (!tiered.allow) return denyCollaborationBrainRead(reply, tiered.decision);
      const isParent = tiered.decision.via === "owner" || tiered.decision.via === "self";

      const brain = await db.select().from(brainStates).where(eq(brainStates.learnerId, learnerId));
      const canonical = await collaborationIep(db, claims, learnerId, tiered.decision.via);
      if (canonical === "unavailable") return reply.code(503).send(unavailableIep);
      let goals = null;
      if (tiered.extras.iepGoals && canonical !== "withheld") {
        goals = canonical
          ? canonical.goals.map((goal) => ({
              id: goal.id,
              learnerId: goal.learnerId,
              iepProfileId: goal.iepProfileId,
              goalText: goal.goalText,
              domain: goal.domain,
              baseline: goal.baseline,
              targetCriteria: goal.targetCriteria,
              currentProgress: goal.currentProgress,
              status: goal.status,
              createdAt: goal.createdAt,
              updatedAt: goal.updatedAt,
            }))
          : await db.select().from(iepGoals).where(eq(iepGoals.learnerId, learnerId));
      }
      const tGoals = tiered.extras.therapyGoals
        ? await db.select().from(therapyGoals).where(eq(therapyGoals.learnerId, learnerId))
        : null;
      const withheld = [
        ...(canonical === "withheld" ? ["iepProfile", "activeAccommodations"] : []),
        ...(goals ? [] : ["iepGoals"]),
        ...(tiered.extras.therapyGoals ? [] : ["therapyGoals"]),
      ];

      // ADR 0042 §5 — a therapist (not the parent) reading a child's profile is
      // a FERPA cross-role disclosure. This view exposes disabilitySignals + IEP
      // + therapy goals (HIPAA-scoped), so the record matters most here.
      if (!isParent) {
        await emitChildProfileDisclosure({
          db,
          request,
          tenantId: claims.tenantId || null,
          learnerId,
          readerUserId: claims.sub,
          readerRole: claims.role,
          surface: "family-svc:GET /api/family/collaboration/{learnerId}/brain/therapist",
          dataClass: "brain_clinical_therapist_scoped",
        });
      }

      const state = brain[0] || null;
      let profile: unknown = state?.iepProfile;
      if (canonical && canonical !== "withheld") {
        profile = canonical.profile
          ? {
              source: canonical.profile.source,
              accommodations: canonical.profile.accommodations,
              ...(goals ? { goals: goals.map((goal) => goal.goalText) } : {}),
            }
          : null;
      } else if (!goals && profile && typeof profile === "object" && !Array.isArray(profile)) {
        // The legacy snapshot can embed goals even when the separate goal tier is withheld.
        const { goals: _goals, ...permitted } = profile as Record<string, unknown>;
        profile = permitted;
      }

      return {
        brainState: state
          ? {
              functioningLevelProfile: state.functioningLevelProfile,
              ...(canonical === "withheld" ? {} : {
                iepProfile: profile,
                activeAccommodations: canonical ? canonical.profile?.accommodations ?? [] : state.activeAccommodations,
              }),
              sensoryProfile: state.sensoryProfile,
              disabilitySignals: state.disabilitySignals,
              version: state.version,
            }
          : null,
        ...(goals ? { iepGoals: goals } : {}),
        ...(tGoals ? { therapyGoals: tGoals } : {}),
        ...(withheld.length ? { withheld } : {}),
        hipaaScoped: true,
        readOnly: true,
      };
    },
  );

  app.get(
    "/api/family/collaboration/connected-learners",
    { schema: getCollaborationConnectedLearnersSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      // Audit A01 (C01 fix round 3, F4): the caller's connected learners are
      // the CANONICAL care-team decision (listCareTeamLearnerIds over the
      // resolver's own grant facts — canonical grants with permissions,
      // legacy links at the catalogue defaults, active caseloads, minus the
      // revoked / expired / suspended tombstones), not the union of ACCEPTED
      // legacy links. The functioning level is clinical and is projected only
      // when the reader also holds the clinical policy for that learner;
      // otherwise it is omitted (never a placeholder). A lookup failure is a
      // closed read, never an empty list.
      const access = await listCareTeamLearnerIds(db, claims, LEARNER_DETAIL_READ, {
        functioningLevel: CLINICAL_PROFILE_READ,
      });
      if (!access.ok) return sendLearnerReadDenied(reply, { allow: false, reason: access.reason });
      const learnerIds = new Set<string>(access.learnerIds);

      if (learnerIds.size === 0) return [];

      interface ConnectedLearnerDto {
        id: string;
        name: string;
        functioningLevel?: string | null;
        gradeLevel: string | null;
        withheld?: string[];
      }

      const results: ConnectedLearnerDto[] = [];
      const learnerRowsById = await scoped(claims, (tx) =>
        tx.select().from(learners).where(inArray(learners.id, Array.from(learnerIds))),
      );
      for (const lid of learnerIds) {
        const learner = learnerRowsById.find((l) => l.id === lid);
        if (learner) {
          const clinical = access.extras.get(lid)?.functioningLevel === true;
          results.push({
            id: learner.id,
            name: learner.name,
            ...(clinical ? { functioningLevel: learner.functioningLevel } : { withheld: ["functioningLevel"] }),
            gradeLevel: learner.gradeLevel,
          });
        }
      }

      return results;
    },
  );

  // This recipient-only lookup deliberately does not resolve a learner,
  // classroom, school, teacher, membership, or source of roster evidence.
  // The opaque token is matched exactly and is never included in a response.
  app.post(
    "/api/family/collaboration/guardian-request-status",
    {
      onRequest: async (_request, reply) => {
        reply.header("Cache-Control", "private, no-store");
      },
      schema: {
        body: {
          type: "object",
          required: ["token"],
          additionalProperties: false,
          properties: { token: { type: "string", minLength: 1, maxLength: 256 } },
        },
        response: {
          200: {
            type: "object",
            additionalProperties: false,
            required: ["requestId", "revision", "requestStatus", "recipientVerified", "roster"],
            properties: {
              requestId: { type: "string" },
              revision: { type: "string" },
              requestStatus: { type: "string", enum: ["pending", "declined", "withdrawn", "expired", "consumed"] },
              recipientVerified: { type: "boolean", enum: [true] },
              roster: { type: "string", enum: ["unavailable"] },
            },
          },
          401: {
            type: "object",
            required: ["error"],
            additionalProperties: true,
            properties: { error: { type: "string" } },
          },
          403: {
            type: "object",
            required: ["error"],
            additionalProperties: true,
            properties: { error: { type: "string" }, code: { type: "string" } },
          },
          404: {
            type: "object",
            required: ["error"],
            additionalProperties: false,
            properties: { error: { type: "string" } },
          },
        },
      },
    },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const notFound = () => reply.code(404).send({ error: "Guardian request unavailable" });
      const token = (request.body as { token?: unknown } | null)?.token;
      if (typeof token !== "string" || !token.length || token.length > 256 || !isUuid(claims.sub)) return notFound();

      const [account] = await scoped(claims, (tx) => tx
        .select({ email: users.email, verified: users.emailVerified })
        .from(users)
        .where(eq(users.id, claims.sub))
        .limit(1));
      if (!account || account.verified !== true) {
        return reply.code(403).send({ error: "Verify your email address first.", code: EMAIL_UNVERIFIED_CODE });
      }
      const address = account.email?.trim().toLowerCase();
      if (!address || address !== (claims.email || "").trim().toLowerCase()) return notFound();

      const digest = hashInviteToken(token);
      // Like the existing recipient invite lookup, this can match a request
      // sent by a school to a parent whose account belongs to a family tenant.
      const [record] = await db
        .select({
          id: teacherParentInvites.id,
          status: teacherParentInvites.status,
          expiresAt: teacherParentInvites.expiresAt,
          revokedAt: teacherParentInvites.revokedAt,
          acceptedUserId: teacherParentInvites.acceptedUserId,
        })
        .from(teacherParentInvites)
        .where(and(eq(teacherParentInvites.tokenHash, digest), eq(teacherParentInvites.parentEmail, address)))
        .limit(1);
      if (!record || (record.acceptedUserId !== null && record.acceptedUserId !== claims.sub)) return notFound();

      let status: "pending" | "declined" | "withdrawn" | "expired" | "consumed";
      if (record.status === "ACCEPTED" && record.acceptedUserId !== claims.sub) return notFound();
      if (record.revokedAt || record.status === "REVOKED" || record.status === "CANCELLED") status = "withdrawn";
      else if (record.status === "ACCEPTED") status = "consumed";
      else if (record.status === "DECLINED") status = "declined";
      else if (record.status === "EXPIRED") status = "expired";
      else if (record.status === "PENDING" && Number.isFinite(record.expiresAt?.getTime())) {
        status = record.expiresAt.getTime() <= Date.now() ? "expired" : "pending";
      } else return notFound();

      const revision = crypto.createHash("sha256")
        .update(JSON.stringify(["guardian-request-status-v1", record.id, digest, status, record.expiresAt]))
        .digest("hex");
      return reply.send({
        requestId: record.id,
        revision,
        requestStatus: status,
        recipientVerified: true,
        roster: "unavailable",
      });
    },
  );

  app.post(
    "/api/family/collaboration/accept-invite",
    { schema: collaborationAcceptInviteSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const userEmail = (claims.email || "").trim().toLowerCase();
      if (!userEmail) return reply.code(400).send({ error: "User email not found in token" });

      // SEC: only a caller who has VERIFIED control of this email may accept
      // invitations addressed to it (see callerEmailVerified). The code is the
      // one the access-invitation accept sends for the same condition: without
      // it a client can only read this 403 as a revoked invitation, and the
      // web told an invitee who just had to verify their email that the
      // invitation was no longer available.
      if (!(await callerEmailVerified(claims))) {
        return reply.code(403).send({
          error: "Verify your email address before accepting invitations.",
          code: EMAIL_UNVERIFIED_CODE,
        });
      }

      // Optional single-use token from the emailed accept link. When present we
      // accept ONLY the invite that token addresses; absent, we fall back to
      // claiming every still-valid PENDING invite for this verified address.
      const acceptBody = (request.body ?? {}) as { token?: string; role?: string; learnerId?: string };
      const rawToken = (acceptBody.token || "").trim();
      const tokenHash = rawToken ? hashInviteToken(rawToken) : null;
      // Optional explicit scope from an in-app pending-invites list: accept
      // only the invitation for this (role, learner). A token link is already
      // exact; this narrows the email-wide fallback so a client presenting ONE
      // invitation never silently claims the caller's other pending invites.
      const scopeRole = (acceptBody.role || "").trim().toLowerCase();
      const scopeLearnerId = (acceptBody.learnerId || "").trim();
      const inScope = (role: string, learnerId: string) =>
        (!scopeRole || scopeRole === role) && (!scopeLearnerId || scopeLearnerId === learnerId);

      // A recorded parentId (including one provisioned during enrollment)
      // does not establish a current verified SIS guardian identity. Until
      // an authoritative roster matcher can bind this exact parent, this
      // handler cannot confirm the first guardian or add an inverse teacher
      // seat. Ordinary team and permission invitations keep their own paths.
      if (tokenHash || (scopeRole === "teacher_parent" && scopeLearnerId)) {
        const [contact] = await db
          .select({ expiresAt: teacherParentInvites.expiresAt })
          .from(teacherParentInvites)
          .where(and(
            eq(teacherParentInvites.parentEmail, userEmail),
            eq(teacherParentInvites.status, "PENDING"),
            ...(tokenHash ? [eq(teacherParentInvites.tokenHash, tokenHash)] : []),
            ...(scopeRole === "teacher_parent" && scopeLearnerId ? [eq(teacherParentInvites.learnerId, scopeLearnerId)] : []),
          ))
          .limit(1);
        if (contact && contact.expiresAt > new Date()) {
          return reply.header("Cache-Control", "private, no-store").code(409).send({
            error: "A matching verified district guardian record and personal confirmation are required.",
            code: "guardian_roster_source_required",
          });
        }
      }

      const accepted: { role: string; learnerId: string }[] = [];
      const now = new Date();
      // A null expiry means a legacy invite (pre-TTL) — treat as non-expiring.
      const notExpired = (expiresAt: Date | null) => !expiresAt || expiresAt > now;

      // The PENDING reads below take no lock, so the inviting parent can
      // cancel or remove an invitation (or a second accept can claim it)
      // between a read and the write that follows. Every write here therefore
      // names PENDING again and reports whether it changed the row; when it
      // did not, nothing else is done for that invitation. It is not mirrored
      // to readiness and not reported as accepted: the caller gets the answer
      // an accept gets when no invitation is pending. The writes used to match
      // on the id alone, which put ACCEPTED (or EXPIRED) over a cancel or a
      // removal that had already committed.
      const noLongerPending = (role: string, relationshipId: string) => {
        familyRouteLog.logger.info(
          { relationshipId, role },
          "collaboration accept-invite: invitation no longer pending, left as it is",
        );
      };

      // The account must hold the role the invitation is for. Every access
      // rule downstream is keyed on the account role AND the relationship, so
      // a PARENT account bound to a teacher invitation would show the teacher
      // as accepted while that account can never submit the teacher
      // instrument: readiness would wait on an adult who cannot act. Such an
      // invitation stays PENDING (the inviter can revoke or reissue it; the
      // right account can still accept it) and is reported, typed, in
      // `notAccepted` so the client can say which account is needed.
      const callerRole = String(claims.role ?? "").toUpperCase();
      const notAccepted: {
        role: string;
        learnerId: string;
        reason: "account_role_mismatch";
        requiredAccountRole: string;
      }[] = [];
      const holdsInvitedRole = (inviteRole: string, learnerId: string): boolean => {
        const required = ACCOUNT_ROLE_FOR_INVITE[inviteRole];
        if (!required || callerRole === required) return true;
        notAccepted.push({
          role: inviteRole,
          learnerId,
          reason: "account_role_mismatch",
          requiredAccountRole: required,
        });
        return false;
      };

      const pendingTeacher = await db
        .select()
        .from(learnerTeachers)
        .where(
          and(
            eq(learnerTeachers.teacherEmail, userEmail),
            eq(learnerTeachers.status, "PENDING"),
            ...(tokenHash ? [eq(learnerTeachers.tokenHash, tokenHash)] : []),
          ),
        );
      for (const row of pendingTeacher) {
        if (!inScope("teacher", row.learnerId)) continue;
        if (!notExpired(row.expiresAt)) {
          // Status write + durable readiness mirror in ONE tx (ADR 0014 D4).
          await db.transaction(async (tx) => {
            const swept = await tx
              .update(learnerTeachers)
              .set({ status: "EXPIRED", updatedAt: now })
              .where(and(eq(learnerTeachers.id, row.id), eq(learnerTeachers.status, "PENDING")))
              .returning({ id: learnerTeachers.id });
            if (swept.length === 0) return noLongerPending("teacher", row.id);
            await mirrorRelationshipLifecycle(tx, {
              tenantId: row.tenantId,
              learnerId: row.learnerId,
              relationshipId: row.id,
              role: "teacher",
              userId: row.teacherUserId,
              kind: "expired",
              reason: "invite_expired",
            });
          });
          continue;
        }
        if (!holdsInvitedRole("teacher", row.learnerId)) continue;
        const claimed = await db.transaction(async (tx) => {
          const won = await tx
            .update(learnerTeachers)
            .set({
              teacherUserId: claims.sub,
              status: "ACCEPTED",
              acceptedAt: now,
            })
            .where(and(eq(learnerTeachers.id, row.id), eq(learnerTeachers.status, "PENDING")))
            .returning({ id: learnerTeachers.id });
          if (won.length === 0) return false;
          await mirrorRelationshipLifecycle(tx, {
            tenantId: row.tenantId,
            learnerId: row.learnerId,
            relationshipId: row.id,
            role: "teacher",
            userId: claims.sub,
            kind: "accepted",
          });
          return true;
        });
        if (!claimed) {
          noLongerPending("teacher", row.id);
          continue;
        }
        accepted.push({ role: "teacher", learnerId: row.learnerId });
        void notifyParentOfInviteResponse(db, app, {
          parentId: row.invitedBy,
          learnerId: row.learnerId,
          outcome: "accepted",
          role: "teacher",
        });
      }

      const pendingCaregiver = await db
        .select()
        .from(learnerCaregivers)
        .where(
          and(
            eq(learnerCaregivers.caregiverEmail, userEmail),
            eq(learnerCaregivers.status, "PENDING"),
            ...(tokenHash ? [eq(learnerCaregivers.tokenHash, tokenHash)] : []),
          ),
        );
      for (const row of pendingCaregiver) {
        if (!inScope("caregiver", row.learnerId)) continue;
        if (!notExpired(row.expiresAt)) {
          await db.transaction(async (tx) => {
            const swept = await tx
              .update(learnerCaregivers)
              .set({ status: "EXPIRED", updatedAt: now })
              .where(and(eq(learnerCaregivers.id, row.id), eq(learnerCaregivers.status, "PENDING")))
              .returning({ id: learnerCaregivers.id });
            if (swept.length === 0) return noLongerPending("caregiver", row.id);
            await mirrorRelationshipLifecycle(tx, {
              tenantId: row.tenantId,
              learnerId: row.learnerId,
              relationshipId: row.id,
              role: "caregiver",
              userId: row.caregiverUserId,
              kind: "expired",
              reason: "invite_expired",
            });
          });
          continue;
        }
        if (!holdsInvitedRole("caregiver", row.learnerId)) continue;
        const claimed = await db.transaction(async (tx) => {
          const won = await tx
            .update(learnerCaregivers)
            .set({
              caregiverUserId: claims.sub,
              status: "ACCEPTED",
              acceptedAt: now,
            })
            .where(and(eq(learnerCaregivers.id, row.id), eq(learnerCaregivers.status, "PENDING")))
            .returning({ id: learnerCaregivers.id });
          if (won.length === 0) return false;
          await mirrorRelationshipLifecycle(tx, {
            tenantId: row.tenantId,
            learnerId: row.learnerId,
            relationshipId: row.id,
            role: "caregiver",
            userId: claims.sub,
            kind: "accepted",
          });
          return true;
        });
        if (!claimed) {
          noLongerPending("caregiver", row.id);
          continue;
        }
        accepted.push({ role: "caregiver", learnerId: row.learnerId });
        void notifyParentOfInviteResponse(db, app, {
          parentId: row.invitedBy,
          learnerId: row.learnerId,
          outcome: "accepted",
          role: "caregiver",
        });
      }

      const pendingTherapist = await db
        .select()
        .from(learnerTherapists)
        .where(
          and(
            eq(learnerTherapists.therapistEmail, userEmail),
            eq(learnerTherapists.status, "PENDING"),
            ...(tokenHash ? [eq(learnerTherapists.tokenHash, tokenHash)] : []),
          ),
        );
      for (const row of pendingTherapist) {
        if (!inScope("therapist", row.learnerId)) continue;
        if (!notExpired(row.expiresAt)) {
          await db.transaction(async (tx) => {
            const swept = await tx
              .update(learnerTherapists)
              .set({ status: "EXPIRED", updatedAt: now })
              .where(and(eq(learnerTherapists.id, row.id), eq(learnerTherapists.status, "PENDING")))
              .returning({ id: learnerTherapists.id });
            if (swept.length === 0) return noLongerPending("therapist", row.id);
            await mirrorRelationshipLifecycle(tx, {
              tenantId: row.tenantId,
              learnerId: row.learnerId,
              relationshipId: row.id,
              role: "therapist",
              userId: row.therapistUserId,
              kind: "expired",
              reason: "invite_expired",
            });
          });
          continue;
        }
        if (!holdsInvitedRole("therapist", row.learnerId)) continue;
        const claimed = await db.transaction(async (tx) => {
          const won = await tx
            .update(learnerTherapists)
            .set({
              therapistUserId: claims.sub,
              status: "ACCEPTED",
              acceptedAt: now,
            })
            .where(and(eq(learnerTherapists.id, row.id), eq(learnerTherapists.status, "PENDING")))
            .returning({ id: learnerTherapists.id });
          if (won.length === 0) return false;
          await mirrorRelationshipLifecycle(tx, {
            tenantId: row.tenantId,
            learnerId: row.learnerId,
            relationshipId: row.id,
            role: "therapist",
            userId: claims.sub,
            kind: "accepted",
          });
          return true;
        });
        if (!claimed) {
          noLongerPending("therapist", row.id);
          continue;
        }
        accepted.push({ role: "therapist", learnerId: row.learnerId });
        void notifyParentOfInviteResponse(db, app, {
          parentId: row.invitedBy,
          learnerId: row.learnerId,
          outcome: "accepted",
          role: "therapist",
        });
      }

      // Canonical parent seats (spec §19): an invited co-parent / guardian is
      // a PENDING learner_parents row from /team/parents/invite, claimed here
      // exactly like the three legacy role tables — verified email + optional
      // single-use token, expiry sweep, then the seat binds to the caller.
      const pendingParent = await db
        .select()
        .from(learnerParents)
        .where(
          and(
            eq(learnerParents.parentEmail, userEmail),
            eq(learnerParents.status, "PENDING"),
            ...(tokenHash ? [eq(learnerParents.tokenHash, tokenHash)] : []),
          ),
        );
      for (const row of pendingParent) {
        if (!inScope("parent", row.learnerId)) continue;
        if (!notExpired(row.expiresAt)) {
          // Status write + durable readiness mirror in ONE tx (ADR 0014 D4).
          await db.transaction(async (tx) => {
            const swept = await tx
              .update(learnerParents)
              .set({ status: "EXPIRED", updatedAt: now })
              .where(and(eq(learnerParents.id, row.id), eq(learnerParents.status, "PENDING")))
              .returning({ id: learnerParents.id });
            if (swept.length === 0) return noLongerPending("parent", row.id);
            await mirrorRelationshipLifecycle(tx, {
              tenantId: row.tenantId,
              learnerId: row.learnerId,
              relationshipId: row.id,
              role: "parent",
              userId: row.userId,
              kind: "expired",
              reason: "invite_expired",
            });
          });
          continue;
        }
        if (!holdsInvitedRole("parent", row.learnerId)) continue;
        // uniq_learner_parents_user_active forbids a second active seat for
        // the same user, so a caller who already holds one (e.g. the primary
        // parent invited at their own address) releases the duplicate invite
        // instead of claiming it — idempotent success, mirroring the /team
        // cancel path (which also does not mirror a lifecycle event).
        const [existingSeat] = await db
          .select({ id: learnerParents.id })
          .from(learnerParents)
          .where(
            and(
              eq(learnerParents.learnerId, row.learnerId),
              eq(learnerParents.userId, claims.sub),
              inArray(learnerParents.status, ["PENDING", "ACCEPTED", "ACTIVE", "SUSPENDED"]),
            ),
          )
          .limit(1);
        if (existingSeat) {
          await db.transaction(async (tx) => {
            await tx
              .update(learnerParents)
              .set({ status: "CANCELLED", updatedAt: now })
              .where(and(eq(learnerParents.id, row.id), eq(learnerParents.status, "PENDING")));
            // Self-heal: a co-parent whose seat predates the membership grant
            // picks it up on any re-accept.
            await reconcileCoParentMembership(tx, {
              userId: claims.sub,
              tenantId: row.tenantId,
              actorId: row.invitedBy,
            });
          });
          accepted.push({ role: "parent", learnerId: row.learnerId });
          continue;
        }
        let claimed = false;
        try {
          claimed = await db.transaction(async (tx) => {
            const won = await tx
              .update(learnerParents)
              .set({
                userId: claims.sub,
                status: "ACCEPTED",
                acceptedAt: now,
              })
              .where(and(eq(learnerParents.id, row.id), eq(learnerParents.status, "PENDING")))
              .returning({ id: learnerParents.id });
            // No seat, so no membership either: a cancelled or removed
            // co-parent invitation grants nothing in the family tenant.
            if (won.length === 0) return false;
            await mirrorRelationshipLifecycle(tx, {
              tenantId: row.tenantId,
              learnerId: row.learnerId,
              relationshipId: row.id,
              role: "parent",
              userId: claims.sub,
              kind: "accepted",
            });
            // A co-parent homed in their own tenant needs a PARENT membership
            // in the family tenant to act on this seat (same tx as the seat).
            await reconcileCoParentMembership(tx, {
              userId: claims.sub,
              tenantId: row.tenantId,
              actorId: row.invitedBy,
            });
            return true;
          });
        } catch (err: any) {
          // A concurrent accept won the seat between the pre-check and this
          // write — same duplicate, same graceful release.
          if (String(err?.code) === "23505" || String(err?.cause?.code) === "23505") {
            await db.transaction(async (tx) => {
              await tx
                .update(learnerParents)
                .set({ status: "CANCELLED", updatedAt: now })
                .where(and(eq(learnerParents.id, row.id), eq(learnerParents.status, "PENDING")));
              await reconcileCoParentMembership(tx, {
                userId: claims.sub,
                tenantId: row.tenantId,
                actorId: row.invitedBy,
              });
            });
            accepted.push({ role: "parent", learnerId: row.learnerId });
            continue;
          }
          throw err;
        }
        if (!claimed) {
          noLongerPending("parent", row.id);
          continue;
        }
        accepted.push({ role: "parent", learnerId: row.learnerId });
        void notifyParentOfInviteResponse(db, app, {
          parentId: row.invitedBy ?? "",
          learnerId: row.learnerId,
          outcome: "accepted",
          role: "parent",
        });
      }

      // A school guardian contact request is not an invitation to grant
      // profile access. Never include it in email-wide bulk acceptance.
      // The matched-request preflight above is the only pending F2 path here.

      // Access-grant invitations (caregiver / therapist permission grants from
      // the parent Team & access screen). The emailed deep link lands on the
      // same /accept-invite page as every other family-svc invite, so this
      // handler claims them too: the caller's email is VERIFIED (gate above),
      // and with a token we claim only the invitation that token addresses.
      const pendingAccess = await db
        .select()
        .from(accessInvitations)
        .where(
          and(
            eq(accessInvitations.recipientEmail, userEmail),
            eq(accessInvitations.status, "PENDING"),
            ...(tokenHash ? [eq(accessInvitations.tokenHash, tokenHash)] : []),
          ),
        );
      for (const row of pendingAccess) {
        if (!inScope(row.relationship, row.learnerId)) continue;
        // Pre-bound to a different account → not this caller's invitation.
        if (row.recipientUserId && row.recipientUserId !== claims.sub) continue;
        if (!notExpired(row.expiresAt)) {
          await db.transaction(async (tx) => {
            const swept = await tx
              .update(accessInvitations)
              .set({ status: "EXPIRED", updatedAt: now })
              .where(and(eq(accessInvitations.id, row.id), eq(accessInvitations.status, "PENDING")))
              .returning({ id: accessInvitations.id });
            if (swept.length === 0) return noLongerPending(row.relationship, row.id);
            await mirrorRelationshipLifecycle(tx, {
              tenantId: row.tenantId,
              learnerId: row.learnerId,
              relationshipId: row.id,
              role: toLifecycleRole(row.relationship),
              userId: row.recipientUserId,
              kind: "expired",
              reason: "invite_expired",
            });
          });
          continue;
        }
        // acceptAccessInvitation mirrors the "accepted" transition inside its
        // own transaction (shared with the /api/access accept endpoint) and
        // re-validates the invitation under a row lock there: the PENDING
        // read above is unlocked, so a replay or a concurrent accept (e.g. the
        // /api/access endpoint racing this handler on the same token) is
        // reported as a typed conflict instead of a uniqueness 500.
        const result = await acceptAccessInvitation(db, row, claims.sub);
        if (!result.ok) {
          // Consumed, expired, or already granted between the read and the
          // claim — not this caller's success, and not a failure of the
          // request either: leave it and keep claiming the rest.
          familyRouteLog.logger.info(
            { invitationId: row.id, reason: result.reason },
            "collaboration accept-invite: access invitation no longer claimable",
          );
          continue;
        }
        const { grant } = result;
        accepted.push({ role: row.relationship, learnerId: row.learnerId });
        await emitFamilyAudit({
          db,
          request,
          eventType: "ACCESS_INVITATION_ACCEPTED",
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          resourceId: row.id,
          actor: { userId: claims.sub, role: claims.role },
          details: { grantId: grant.id, relationship: row.relationship, via: "collaboration_accept_invite" },
        });
        void notifyParentOfInviteResponse(db, app, {
          parentId: row.invitedBy,
          learnerId: row.learnerId,
          outcome: "accepted",
          role: row.relationship.includes("therapist") ? "therapist" : "caregiver",
        });
      }

      if (accepted.length > 0) {
        await emitFamilyAudit({
          db,
          request,
          eventType: "TEAM_INVITE_ACCEPTED",
          tenantId: claims.tenantId || null,
          learnerId: accepted[0].learnerId,
          // This route authenticates through `authenticateRequest`, which does
          // not populate `request.auth`, so the actor is passed explicitly:
          // an acceptance with no recorded actor is not an audit record.
          actor: { userId: claims.sub, role: claims.role },
          details: { accepted },
        });
      }
      if (notAccepted.length > 0) {
        await emitFamilyAudit({
          db,
          request,
          eventType: "TEAM_INVITE_ACCEPT_REFUSED",
          tenantId: claims.tenantId || null,
          learnerId: notAccepted[0].learnerId,
          actor: { userId: claims.sub, role: claims.role },
          details: { notAccepted },
        });
      }
      return { accepted, count: accepted.length, notAccepted };
    },
  );

  // Decline an invitation — symmetric to accept-invite. Only a caller who has
  // VERIFIED the invited address may decline it; with a token we decline just
  // that invite, otherwise every pending invite for the address. Lets a parent
  // see a definitive "declined" instead of a stuck "pending".
  app.post(
    "/api/family/collaboration/decline-invite",
    { schema: collaborationDeclineInviteSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const userEmail = (claims.email || "").trim().toLowerCase();
      if (!userEmail) return reply.code(400).send({ error: "User email not found in token" });
      if (!(await callerEmailVerified(claims))) {
        return reply.code(403).send({
          error: "Verify your email address before responding to invitations.",
          code: EMAIL_UNVERIFIED_CODE,
        });
      }

      const declineBody = (request.body ?? {}) as { token?: string; role?: string; learnerId?: string };
      const rawToken = (declineBody.token || "").trim();
      const tokenHash = rawToken ? hashInviteToken(rawToken) : null;
      // Optional (role, learner) scope — symmetric to accept-invite: declining
      // one presented invitation must never decline the caller's others.
      const scopeRole = (declineBody.role || "").trim().toLowerCase();
      const scopeLearnerId = (declineBody.learnerId || "").trim();
      const inScope = (role: string, learnerId: string) =>
        (!scopeRole || scopeRole === role) && (!scopeLearnerId || scopeLearnerId === learnerId);
      const declined: { role: string; learnerId: string }[] = [];
      const now = new Date();

      const pendingTeacher = await db
        .select()
        .from(learnerTeachers)
        .where(
          and(
            eq(learnerTeachers.teacherEmail, userEmail),
            eq(learnerTeachers.status, "PENDING"),
            ...(tokenHash ? [eq(learnerTeachers.tokenHash, tokenHash)] : []),
          ),
        );
      for (const row of pendingTeacher) {
        if (!inScope("teacher", row.learnerId)) continue;
        // Status write + durable readiness mirror in ONE tx (ADR 0014 D4).
        await db.transaction(async (tx) => {
          await tx
            .update(learnerTeachers)
            .set({ status: "DECLINED", updatedAt: now })
            .where(eq(learnerTeachers.id, row.id));
          await mirrorRelationshipLifecycle(tx, {
            tenantId: row.tenantId,
            learnerId: row.learnerId,
            relationshipId: row.id,
            role: "teacher",
            userId: claims.sub,
            kind: "declined",
            reason: "invite_declined",
          });
        });
        declined.push({ role: "teacher", learnerId: row.learnerId });
        void notifyParentOfInviteResponse(db, app, {
          parentId: row.invitedBy,
          learnerId: row.learnerId,
          outcome: "declined",
          role: "teacher",
        });
      }

      const pendingCaregiver = await db
        .select()
        .from(learnerCaregivers)
        .where(
          and(
            eq(learnerCaregivers.caregiverEmail, userEmail),
            eq(learnerCaregivers.status, "PENDING"),
            ...(tokenHash ? [eq(learnerCaregivers.tokenHash, tokenHash)] : []),
          ),
        );
      for (const row of pendingCaregiver) {
        if (!inScope("caregiver", row.learnerId)) continue;
        await db.transaction(async (tx) => {
          await tx
            .update(learnerCaregivers)
            .set({ status: "DECLINED", updatedAt: now })
            .where(eq(learnerCaregivers.id, row.id));
          await mirrorRelationshipLifecycle(tx, {
            tenantId: row.tenantId,
            learnerId: row.learnerId,
            relationshipId: row.id,
            role: "caregiver",
            userId: claims.sub,
            kind: "declined",
            reason: "invite_declined",
          });
        });
        declined.push({ role: "caregiver", learnerId: row.learnerId });
        void notifyParentOfInviteResponse(db, app, {
          parentId: row.invitedBy,
          learnerId: row.learnerId,
          outcome: "declined",
          role: "caregiver",
        });
      }

      const pendingTherapist = await db
        .select()
        .from(learnerTherapists)
        .where(
          and(
            eq(learnerTherapists.therapistEmail, userEmail),
            eq(learnerTherapists.status, "PENDING"),
            ...(tokenHash ? [eq(learnerTherapists.tokenHash, tokenHash)] : []),
          ),
        );
      for (const row of pendingTherapist) {
        if (!inScope("therapist", row.learnerId)) continue;
        await db.transaction(async (tx) => {
          await tx
            .update(learnerTherapists)
            .set({ status: "DECLINED", updatedAt: now })
            .where(eq(learnerTherapists.id, row.id));
          await mirrorRelationshipLifecycle(tx, {
            tenantId: row.tenantId,
            learnerId: row.learnerId,
            relationshipId: row.id,
            role: "therapist",
            userId: claims.sub,
            kind: "declined",
            reason: "invite_declined",
          });
        });
        declined.push({ role: "therapist", learnerId: row.learnerId });
        void notifyParentOfInviteResponse(db, app, {
          parentId: row.invitedBy,
          learnerId: row.learnerId,
          outcome: "declined",
          role: "therapist",
        });
      }

      // Canonical parent seats — symmetric to accept-invite: a declined
      // co-parent invite releases the reserved parent seat.
      const pendingParent = await db
        .select()
        .from(learnerParents)
        .where(
          and(
            eq(learnerParents.parentEmail, userEmail),
            eq(learnerParents.status, "PENDING"),
            ...(tokenHash ? [eq(learnerParents.tokenHash, tokenHash)] : []),
          ),
        );
      for (const row of pendingParent) {
        if (!inScope("parent", row.learnerId)) continue;
        await db.transaction(async (tx) => {
          await tx
            .update(learnerParents)
            .set({ status: "DECLINED", updatedAt: now })
            .where(eq(learnerParents.id, row.id));
          await mirrorRelationshipLifecycle(tx, {
            tenantId: row.tenantId,
            learnerId: row.learnerId,
            relationshipId: row.id,
            role: "parent",
            userId: claims.sub,
            kind: "declined",
            reason: "invite_declined",
          });
        });
        declined.push({ role: "parent", learnerId: row.learnerId });
        void notifyParentOfInviteResponse(db, app, {
          parentId: row.invitedBy ?? "",
          learnerId: row.learnerId,
          outcome: "declined",
          role: "parent",
        });
      }

      // teacher → parent invites: only the targeted parent may decline.
      const pendingTeacherParent = await db
        .select()
        .from(teacherParentInvites)
        .where(
          and(
            eq(teacherParentInvites.parentEmail, userEmail),
            eq(teacherParentInvites.status, "PENDING"),
            ...(tokenHash ? [eq(teacherParentInvites.tokenHash, tokenHash)] : []),
          ),
        );
      for (const row of pendingTeacherParent) {
        if (!inScope("teacher_parent", row.learnerId)) continue;
        await db
          .update(teacherParentInvites)
          .set({ status: "DECLINED" })
          .where(eq(teacherParentInvites.id, row.id));
        declined.push({ role: "teacher_parent", learnerId: row.learnerId });
      }

      // Access-grant invitations (parent Team & access screen) — the accept
      // path claims these, so decline must too: previously a decline via the
      // emailed deep link silently no-op'd and the invitation stayed PENDING
      // while the UI told the invitee it was declined.
      const pendingAccess = await db
        .select()
        .from(accessInvitations)
        .where(
          and(
            eq(accessInvitations.recipientEmail, userEmail),
            eq(accessInvitations.status, "PENDING"),
            ...(tokenHash ? [eq(accessInvitations.tokenHash, tokenHash)] : []),
          ),
        );
      for (const row of pendingAccess) {
        if (!inScope(row.relationship, row.learnerId)) continue;
        // Pre-bound to a different account → not this caller's invitation.
        if (row.recipientUserId && row.recipientUserId !== claims.sub) continue;
        await db.transaction(async (tx) => {
          await tx
            .update(accessInvitations)
            .set({ status: "DECLINED", updatedAt: now })
            .where(eq(accessInvitations.id, row.id));
          await mirrorRelationshipLifecycle(tx, {
            tenantId: row.tenantId,
            learnerId: row.learnerId,
            relationshipId: row.id,
            role: toLifecycleRole(row.relationship),
            userId: claims.sub,
            kind: "declined",
            reason: "invite_declined",
          });
        });
        declined.push({ role: row.relationship, learnerId: row.learnerId });
        await emitFamilyAudit({
          db,
          request,
          eventType: "ACCESS_INVITATION_DECLINED",
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          resourceId: row.id,
          actor: { userId: claims.sub, role: claims.role },
          details: { relationship: row.relationship, via: "collaboration_decline_invite" },
        });
        void notifyParentOfInviteResponse(db, app, {
          parentId: row.invitedBy,
          learnerId: row.learnerId,
          outcome: "declined",
          role: row.relationship.includes("therapist") ? "therapist" : "caregiver",
        });
      }

      if (declined.length > 0) {
        await emitFamilyAudit({
          db,
          request,
          eventType: "TEAM_INVITE_DECLINED",
          tenantId: claims.tenantId || null,
          learnerId: declined[0].learnerId,
          details: { declined },
        });
      }
      return { declined, count: declined.length };
    },
  );

  app.get(
    "/api/family/collaboration/pending-invites",
    { schema: getCollaborationPendingInvitesSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const userEmail = (claims.email || "").trim().toLowerCase();
      if (!userEmail) return reply.code(400).send({ error: "User email not found in token" });

      // Same verified-email gate as accept-invite: don't reveal pending
      // invitations to an unverified caller.
      if (!(await callerEmailVerified(claims))) {
        return reply.code(403).send({
          error: "Verify your email address before viewing invitations.",
          code: EMAIL_UNVERIFIED_CODE,
        });
      }

      const now = new Date();
      // Expired-but-still-PENDING rows are not real pending invites.
      const fresh = <T extends { expiresAt: Date | null }>(rows: T[]) =>
        rows.filter((r) => !r.expiresAt || r.expiresAt > now);

      const teachers = await db
        .select()
        .from(learnerTeachers)
        .where(
          and(eq(learnerTeachers.teacherEmail, userEmail), eq(learnerTeachers.status, "PENDING")),
        );
      const caregivers = await db
        .select()
        .from(learnerCaregivers)
        .where(
          and(
            eq(learnerCaregivers.caregiverEmail, userEmail),
            eq(learnerCaregivers.status, "PENDING"),
          ),
        );
      const therapists = await db
        .select()
        .from(learnerTherapists)
        .where(
          and(
            eq(learnerTherapists.therapistEmail, userEmail),
            eq(learnerTherapists.status, "PENDING"),
          ),
        );
      // Canonical parent seats: pending co-parent / guardian invitations.
      const parents = await db
        .select()
        .from(learnerParents)
        .where(
          and(eq(learnerParents.parentEmail, userEmail), eq(learnerParents.status, "PENDING")),
        );

      const pendingInvites = [
        ...fresh(teachers).map((t) => ({
          role: "teacher",
          learnerId: t.learnerId,
          invitedAt: t.createdAt,
        })),
        ...fresh(caregivers).map((c) => ({
          role: "caregiver",
          learnerId: c.learnerId,
          invitedAt: c.createdAt,
        })),
        ...fresh(therapists).map((t) => ({
          role: "therapist",
          learnerId: t.learnerId,
          invitedAt: t.createdAt,
        })),
        ...fresh(parents).map((p) => ({
          role: "parent",
          learnerId: p.learnerId,
          invitedAt: p.createdAt,
        })),
      ];

      return { invites: pendingInvites };
    },
  );

  // ─── Sprint 5 (invite-flows): unified resend / revoke ───────────────
  //
  // The dedicated invite-parent/:id/{resend,revoke} endpoints from Sprint 3
  // remain for backwards compatibility, but these generic endpoints work
  // across all four kinds so the UI doesn't have to pick a URL based on
  // the invite type.
  app.post(
    "/api/family/collaboration/invites/:kind/:id/resend",
    { schema: collaborationInviteResendSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { kind, id } = request.params as { kind: string; id: string };

      const rl = await checkInviteRateLimit(db, claims.sub, claims.tenantId);
      if (!rl.ok) {
        return reply
          .code(429)
          .header("Retry-After", Math.ceil(rl.retryAfterMs / 1000))
          .send({
            error: `Invite rate limit exceeded (${rl.window}). Try again later.`,
          });
      }

      // Every role the Team page lists. It sends the row's role as the kind,
      // and "parent" (an invited co-parent or guardian) used to be refused
      // here, so Remind on that row could never succeed.
      if (isCollaborationRole(kind)) {
        const table =
          kind === "teacher"
            ? learnerTeachers
            : kind === "caregiver"
              ? learnerCaregivers
              : kind === "therapist"
                ? learnerTherapists
                : learnerParents;

        const [row] = isUuid(id)
          ? await db
              .select({ learnerId: table.learnerId, status: table.status })
              .from(table)
              .where(eq(table.id, id))
              .limit(1)
          : [];
        if (!row) return reply.code(404).send({ error: "Invite not found" });

        const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, row.learnerId);
        if (!isParent) {
          return reply.code(403).send({ error: "Not authorized to resend this invite", code: "parent_owner_required" });
        }
        if (row.status === "ACCEPTED")
          return reply.code(400).send({ error: "Invite already accepted" });
        if (row.status === "REVOKED") return reply.code(400).send({ error: "Invite was revoked" });

        const lctx = await loadTeamLearnerContext(db, claims, row.learnerId);
        if (!lctx) return reply.code(404).send({ error: "Invite not found" });

        // The same resend as the current route (a fresh single-use token, the
        // TTL restarted, the email sent and its outcome awaited), plus this
        // route's own contract: an invitation whose link lapsed is reopened,
        // under the seat limit.
        const ctx = await loadInviteContext(db, claims.tenantId, claims.sub, row.learnerId);
        let outcome: TeamInvitationResend;
        try {
          outcome = await resendTeamInvitation(db, app, request, claims, {
            tenantId: lctx.tenantId,
            learnerId: row.learnerId,
            inviteId: id,
            role: kind,
            reopenLapsed: true,
            ...ctx,
          });
        } catch (e) {
          if (e instanceof SeatLimitError) {
            return handleSeatDenial(reply, db, app, request, {
              tenantId: lctx.tenantId,
              learnerId: row.learnerId,
              requestedBy: claims.sub,
              parentId: lctx.parentId,
              role: kind,
              entitlement: e.entitlement,
            });
          }
          throw e;
        }
        if (outcome.code === 404) return reply.code(404).send({ error: "Invite not found" });
        // A member who holds a seat (the primary parent's own row included)
        // is not an invitation and is never turned back into one.
        if (outcome.code === 409) {
          return reply.code(400).send({ error: "Only a pending or lapsed invitation can be resent" });
        }
        // `success` says the invitation was reissued, as it always has.
        // `emailDelivery` says what happened to the email: this route used to
        // send it without waiting and answered the same when nothing went out,
        // so the page showed "Reminded" for a reminder that was never sent.
        return { success: true, emailDelivery: outcome.emailDelivery };
      }

      if (kind === "teacher_parent") {
        const [row] = await db
          .select()
          .from(teacherParentInvites)
          .where(eq(teacherParentInvites.id, id))
          .limit(1);
        if (!row) return reply.code(404).send({ error: "Invite not found" });
        if (
          row.teacherUserId !== claims.sub &&
          !["SCHOOL_ADMIN", "DISTRICT_ADMIN", "PLATFORM_ADMIN"].includes(claims.role)
        ) {
          return reply.code(403).send({ error: "Not authorized to resend this invite" });
        }
        if (row.status === "ACCEPTED")
          return reply.code(400).send({ error: "Invite already accepted" });
        if (row.status === "REVOKED") return reply.code(400).send({ error: "Invite was revoked" });

        const rawToken = crypto.randomBytes(32).toString("base64url");
        const tokenHash = hashInviteToken(rawToken);
        const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);
        await db
          .update(teacherParentInvites)
          .set({ tokenHash, expiresAt, status: "PENDING" })
          .where(eq(teacherParentInvites.id, id));

        const { learner, teacher, schoolName } = await scoped(claims, async (tx) => {
          const [l] = await tx
            .select({ name: learners.name, schoolId: learners.schoolId })
            .from(learners)
            .where(eq(learners.id, row.learnerId))
            .limit(1);
          const [t] = await tx
            .select({ name: users.name })
            .from(users)
            .where(eq(users.id, row.teacherUserId))
            .limit(1);
          let sn: string | undefined;
          if (l?.schoolId) {
            const [sc] = await tx
              .select({ name: schools.name })
              .from(schools)
              .where(eq(schools.id, l.schoolId))
              .limit(1);
            sn = sc?.name;
          }
          return { learner: l, teacher: t, schoolName: sn };
        });
        void sendTeacherParentInviteEmail(app, {
          to: row.parentEmail,
          teacherName: teacher?.name || "Your child's teacher",
          schoolName: schoolName || "the school",
          childName: learner?.name || "your child",
          notes: row.notes,
          token: rawToken,
        });
        return { success: true, expiresAt };
      }

      return reply
        .code(400)
        .send({ error: "kind must be teacher | caregiver | therapist | parent | teacher_parent" });
    },
  );

  app.delete(
    "/api/family/collaboration/invites/:kind/:id",
    { schema: collaborationInviteRevokeSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { kind, id } = request.params as { kind: string; id: string };

      if (kind === "teacher" || kind === "caregiver" || kind === "therapist") {
        const table =
          kind === "teacher"
            ? learnerTeachers
            : kind === "caregiver"
              ? learnerCaregivers
              : learnerTherapists;
        const [row] = await db.select().from(table).where(eq(table.id, id)).limit(1);
        if (!row) return reply.code(404).send({ error: "Invite not found" });
        const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, row.learnerId);
        if (!isParent) {
          return reply.code(403).send({ error: "Not authorized to revoke this invite", code: "parent_owner_required" });
        }
        if (row.status === "ACCEPTED")
          return reply.code(400).send({ error: "Cannot revoke an accepted invite" });
        // Status write + durable readiness mirror in ONE tx (ADR 0014 D4).
        await db.transaction(async (tx) => {
          await tx
            .update(table)
            .set({ status: "REVOKED", updatedAt: new Date() } as any)
            .where(eq(table.id, id));
          await mirrorRelationshipLifecycle(tx, {
            tenantId: (row as any).tenantId,
            learnerId: row.learnerId,
            relationshipId: row.id,
            role: toLifecycleRole(kind),
            userId: (row as any)[
              kind === "teacher"
                ? "teacherUserId"
                : kind === "caregiver"
                  ? "caregiverUserId"
                  : "therapistUserId"
            ],
            kind: "revoked",
            reason: "invite_revoked",
          });
        });
        return { success: true };
      }

      if (kind === "teacher_parent") {
        const [row] = await db
          .select()
          .from(teacherParentInvites)
          .where(eq(teacherParentInvites.id, id))
          .limit(1);
        if (!row) return reply.code(404).send({ error: "Invite not found" });
        if (
          row.teacherUserId !== claims.sub &&
          !["SCHOOL_ADMIN", "DISTRICT_ADMIN", "PLATFORM_ADMIN"].includes(claims.role)
        ) {
          return reply.code(403).send({ error: "Not authorized to revoke this invite" });
        }
        if (row.status === "ACCEPTED")
          return reply.code(400).send({ error: "Cannot revoke an accepted invite" });
        await db
          .update(teacherParentInvites)
          .set({ status: "REVOKED", revokedAt: new Date() })
          .where(eq(teacherParentInvites.id, id));
        return { success: true };
      }

      return reply
        .code(400)
        .send({ error: "kind must be teacher | caregiver | therapist | teacher_parent" });
    },
  );

  // ─── Sprint 3 (invite-flows): teacher → parent invites ──────────────

  // POST /api/family/collaboration/invite-parent
  // Auth: TEACHER (the teacher inviting their student's parent). The
  // teacher must run a classroom that has the learner enrolled OR
  // already have a learner_teachers link to that learner. SCHOOL_ADMIN
  // and DISTRICT_ADMIN can also issue invites on behalf of staff in
  // their scope.
  app.post(
    "/api/family/collaboration/invite-parent",
    { schema: collaborationInviteParentSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const role = claims.role;
      const isStaff = role === "TEACHER" || role === "SCHOOL_ADMIN" || role === "DISTRICT_ADMIN";
      if (!isStaff && role !== "PLATFORM_ADMIN") {
        return reply.code(403).send({ error: "Only teachers and school staff can invite parents" });
      }

      const body = (request.body || {}) as {
        learnerId?: string;
        parentEmail?: string;
        notes?: string;
        teacherUserId?: string;
      };
      if (!body.learnerId || !body.parentEmail) {
        return reply.code(400).send({ error: "learnerId and parentEmail are required" });
      }
      const parentEmail = body.parentEmail.trim().toLowerCase();
      const learnerId = body.learnerId;

      // When an admin invites on behalf of a teacher they must pass the
      // teacher's user id; for a teacher caller it's their own sub.
      const teacherUserId = role === "TEACHER" ? claims.sub : body.teacherUserId || claims.sub;
      if (!teacherUserId) {
        return reply.code(400).send({ error: "teacherUserId required" });
      }

      const rl = await checkInviteRateLimit(db, claims.sub, claims.tenantId);
      if (!rl.ok) {
        return reply
          .code(429)
          .header("Retry-After", Math.ceil(rl.retryAfterMs / 1000))
          .send({
            error: `Invite rate limit exceeded (${rl.window}). Try again later.`,
          });
      }

      const [learner] = await scoped(claims, (tx) =>
        tx
          .select({
            id: learners.id,
            name: learners.name,
            tenantId: learners.tenantId,
            parentId: learners.parentId,
            schoolId: learners.schoolId,
          })
          .from(learners)
          .where(eq(learners.id, learnerId))
          .limit(1),
      );
      if (!learner) return reply.code(404).send({ error: "Learner not found" });

      // Authorize. TEACHER must be linked to the learner via a classroom
      // they teach OR an accepted learner_teachers row (checked below).
      // SCHOOL_ADMIN / DISTRICT_ADMIN are scoped to their own tenant: they
      // may act on any learner in that tenant but never across tenants.
      // PLATFORM_ADMIN is global and bypasses the scope check.
      if (role === "SCHOOL_ADMIN" || role === "DISTRICT_ADMIN") {
        if (!claims.tenantId || learner.tenantId !== claims.tenantId) {
          return reply.code(403).send({ error: "Learner is outside your administrative scope" });
        }
      }

      let classroomId: string | null = null;
      if (role === "TEACHER") {
        const [enrolledClassroom] = await scoped(claims, (tx) =>
          tx
            .select({ id: classrooms.id })
            .from(classrooms)
            .innerJoin(
              classroomEnrollments,
              and(
                eq(classroomEnrollments.classroomId, classrooms.id),
                eq(classroomEnrollments.learnerId, learnerId),
                isNull(classroomEnrollments.removedAt),
              ),
            )
            .where(eq(classrooms.teacherId, teacherUserId))
            .limit(1),
        );
        if (enrolledClassroom) {
          classroomId = enrolledClassroom.id;
        } else {
          // C01 fix round 4 (F5): the invited-teacher track is the CANONICAL
          // teacher decision — a REVOKED / EXPIRED / SUSPENDED canonical
          // teacher grant tombstones the stale ACCEPTED learner_teachers row,
          // so an ended relationship cannot invite parents onto the learner;
          // a lookup failure fails closed.
          let link: Awaited<ReturnType<typeof resolveTeacherLink>>;
          try {
            link = await resolveTeacherLink(db, { sub: teacherUserId, tenantId: String(learner.tenantId) }, learnerId);
          } catch {
            return sendLearnerReadDenied(reply, { allow: false, reason: "authorization_unavailable" });
          }
          if (!link.allow) {
            return reply.code(403).send({ error: "Teacher is not assigned to this learner", code: link.reason });
          }
        }
      }

      // Reject duplicates: outstanding invite or the parent already owns
      // the learner.
      const [openInvite] = await db
        .select({ id: teacherParentInvites.id })
        .from(teacherParentInvites)
        .where(
          and(
            eq(teacherParentInvites.learnerId, learnerId),
            eq(teacherParentInvites.parentEmail, parentEmail),
            eq(teacherParentInvites.status, "PENDING"),
          ),
        )
        .limit(1);
      if (openInvite) {
        return reply
          .code(409)
          .send({ error: "An invite is already pending for this parent and learner" });
      }

      const rawToken = crypto.randomBytes(32).toString("base64url");
      const tokenHash = hashInviteToken(rawToken);
      const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);

      // Best-effort child name split for the email body.
      const parts = (learner.name || "").trim().split(/\s+/);
      const childFirstName = parts[0] || learner.name || null;
      const childLastName = parts.length > 1 ? parts.slice(1).join(" ") : null;

      const [invite] = await db
        .insert(teacherParentInvites)
        .values({
          tenantId: learner.tenantId,
          teacherUserId,
          classroomId,
          learnerId,
          parentEmail,
          childFirstName,
          childLastName,
          notes: body.notes ?? null,
          tokenHash,
          expiresAt,
        } as any)
        .returning();

      // Resolve teacher + school names for the email.
      const { teacher, schoolName } = await scoped(claims, async (tx) => {
        const [t] = await tx
          .select({ name: users.name })
          .from(users)
          .where(eq(users.id, teacherUserId))
          .limit(1);
        let sn: string | undefined;
        if (learner.schoolId) {
          const [school] = await tx
            .select({ name: schools.name })
            .from(schools)
            .where(eq(schools.id, learner.schoolId))
            .limit(1);
          sn = school?.name;
        }
        return { teacher: t, schoolName: sn };
      });

      // Awaited so the teacher sees the REAL delivery outcome instead of a
      // toast that presumes the email went out.
      const emailDelivery = await sendTeacherParentInviteEmail(app, {
        to: parentEmail,
        teacherName: teacher?.name || "Your child's teacher",
        schoolName: schoolName || "the school",
        childName: learner.name || "your child",
        notes: body.notes ?? null,
        token: rawToken,
      });

      // Creation was previously the only unaudited invite path (resend/revoke
      // already emit).
      await emitFamilyAudit({
        db,
        request,
        eventType: "TEACHER_PARENT_INVITE_CREATED",
        tenantId: learner.tenantId ?? null,
        learnerId,
        resourceId: invite.id,
        actor: { userId: teacherUserId, role: claims.role },
        details: { parentEmail, emailDelivery },
      });

      return reply.code(201).send({
        invite: {
          id: invite.id,
          learnerId: invite.learnerId,
          parentEmail: invite.parentEmail,
          status: invite.status,
          expiresAt: invite.expiresAt,
          classroomId: invite.classroomId,
        },
        emailDelivery: { status: emailDelivery },
      });
    },
  );

  // POST /api/family/collaboration/invite-parent/:id/resend
  // Rotates the token and resends the email. Returns 400 if accepted or
  // revoked.
  app.post(
    "/api/family/collaboration/invite-parent/:id/resend",
    { schema: collaborationInviteParentResendSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { id } = request.params as { id: string };

      const [invite] = await db
        .select()
        .from(teacherParentInvites)
        .where(eq(teacherParentInvites.id, id))
        .limit(1);
      if (!invite) return reply.code(404).send({ error: "Invite not found" });

      // Only the inviting teacher (or an admin) can resend.
      if (
        invite.teacherUserId !== claims.sub &&
        !["SCHOOL_ADMIN", "DISTRICT_ADMIN", "PLATFORM_ADMIN"].includes(claims.role)
      ) {
        return reply.code(403).send({ error: "Not authorized to resend this invite" });
      }
      if (invite.status === "ACCEPTED")
        return reply.code(400).send({ error: "Invite already accepted" });
      if (invite.status === "REVOKED") return reply.code(400).send({ error: "Invite was revoked" });

      const rawToken = crypto.randomBytes(32).toString("base64url");
      const tokenHash = hashInviteToken(rawToken);
      const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);
      await db
        .update(teacherParentInvites)
        .set({ tokenHash, expiresAt, status: "PENDING" })
        .where(eq(teacherParentInvites.id, id));

      const { learner, teacher, schoolName } = await scoped(claims, async (tx) => {
        const [l] = await tx
          .select({ name: learners.name, schoolId: learners.schoolId })
          .from(learners)
          .where(eq(learners.id, invite.learnerId))
          .limit(1);
        const [t] = await tx
          .select({ name: users.name })
          .from(users)
          .where(eq(users.id, invite.teacherUserId))
          .limit(1);
        let sn: string | undefined;
        if (l?.schoolId) {
          const [sc] = await tx
            .select({ name: schools.name })
            .from(schools)
            .where(eq(schools.id, l.schoolId))
            .limit(1);
          sn = sc?.name;
        }
        return { learner: l, teacher: t, schoolName: sn };
      });

      void sendTeacherParentInviteEmail(app, {
        to: invite.parentEmail,
        teacherName: teacher?.name || "Your child's teacher",
        schoolName: schoolName || "the school",
        childName: learner?.name || "your child",
        notes: invite.notes,
        token: rawToken,
      });

      await emitFamilyAudit({
        db,
        request,
        eventType: "TEAM_INVITE_RESENT",
        tenantId: claims.tenantId || null,
        learnerId: invite.learnerId,
        resourceId: id,
        details: { kind: "teacher_parent" },
      });

      return { success: true, expiresAt };
    },
  );

  // DELETE /api/family/collaboration/invite-parent/:id  — revoke.
  app.delete(
    "/api/family/collaboration/invite-parent/:id",
    { schema: collaborationInviteParentRevokeSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { id } = request.params as { id: string };

      const [invite] = await db
        .select()
        .from(teacherParentInvites)
        .where(eq(teacherParentInvites.id, id))
        .limit(1);
      if (!invite) return reply.code(404).send({ error: "Invite not found" });
      if (
        invite.teacherUserId !== claims.sub &&
        !["SCHOOL_ADMIN", "DISTRICT_ADMIN", "PLATFORM_ADMIN"].includes(claims.role)
      ) {
        return reply.code(403).send({ error: "Not authorized to revoke this invite" });
      }
      if (invite.status === "ACCEPTED")
        return reply.code(400).send({ error: "Cannot revoke an accepted invite" });

      await db
        .update(teacherParentInvites)
        .set({ status: "REVOKED", revokedAt: new Date() })
        .where(eq(teacherParentInvites.id, id));
      await emitFamilyAudit({
        db,
        request,
        eventType: "TEAM_INVITE_REVOKED",
        tenantId: claims.tenantId || null,
        learnerId: invite.learnerId,
        resourceId: id,
        details: { kind: "teacher_parent" },
      });
      return { success: true };
    },
  );

  // GET /api/family/collaboration/invite-parent — list the calling
  // teacher's outgoing invites (PENDING + ACCEPTED + REVOKED).
  app.get(
    "/api/family/collaboration/invite-parent",
    { schema: getCollaborationInviteParentByTeacherSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      if (claims.role !== "TEACHER" && claims.role !== "PLATFORM_ADMIN") {
        return reply.code(403).send({ error: "Teacher access required" });
      }
      const rows = await db
        .select({
          id: teacherParentInvites.id,
          learnerId: teacherParentInvites.learnerId,
          parentEmail: teacherParentInvites.parentEmail,
          status: teacherParentInvites.status,
          expiresAt: teacherParentInvites.expiresAt,
          createdAt: teacherParentInvites.createdAt,
          acceptedAt: teacherParentInvites.acceptedAt,
          classroomId: teacherParentInvites.classroomId,
        })
        .from(teacherParentInvites)
        .where(eq(teacherParentInvites.teacherUserId, claims.sub))
        .orderBy(sql`${teacherParentInvites.createdAt} desc`);
      return { invites: rows };
    },
  );

  // ─── Sprint 4 (invite-flows): unified teacher roster ────────────────

  // GET /api/teacher/roster
  // Merges the two paths a teacher reaches a learner through:
  //   1. classroom_enrollments (district roster)
  //   2. learner_teachers ACCEPTED rows (parent invite path)
  // Deduplicated by learnerId. When a learner appears in both, source is
  // "both" and the classroom_name + classroom_id are surfaced.
  app.get("/api/teacher/roster", { schema: getTeacherRosterSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (claims.role !== "TEACHER" && claims.role !== "PLATFORM_ADMIN") {
      return reply.code(403).send({ error: "Teacher access required" });
    }
    const teacherUserId = claims.sub;

    // Parent-invite path — the CANONICAL teacher decision (audit A01 / C01
    // fix round 3, F3), decided FIRST: `listTeacherLearnerIds` applies the same
    // revoked / expired / suspended tombstones as every per-learner teacher
    // read, so a relationship the parent ended never puts the learner (name,
    // grade, parent e-mail) back on this screen. A lookup failure is a closed
    // read: the classroom half is never served as the whole roster.
    let liveInvited: Set<string>;
    try {
      liveInvited = new Set<string>(await listTeacherLearnerIds(db, claims));
    } catch {
      return sendLearnerReadDenied(reply, { allow: false, reason: "authorization_unavailable" });
    }

    // Classroom path.
    const classroomRows = await scoped(claims, (tx) =>
      tx
        .select({
          learnerId: classroomEnrollments.learnerId,
          classroomId: classrooms.id,
          classroomName: classrooms.name,
          gradeLevel: classrooms.gradeLevel,
          subject: classrooms.subject,
          schoolId: classrooms.schoolId,
        })
        .from(classroomEnrollments)
        .innerJoin(classrooms, eq(classroomEnrollments.classroomId, classrooms.id))
        .where(and(eq(classrooms.teacherId, teacherUserId), isNull(classroomEnrollments.removedAt))),
    );

    // The legacy row only supplies the classroom hint for a LIVE relationship.
    const legacyRows = liveInvited.size
      ? await db
          .select({
            learnerId: learnerTeachers.learnerId,
            classroomId: learnerTeachers.classroomId,
          })
          .from(learnerTeachers)
          .where(
            and(
              eq(learnerTeachers.teacherUserId, teacherUserId),
              eq(learnerTeachers.status, "ACCEPTED"),
              inArray(learnerTeachers.learnerId, Array.from(liveInvited)),
            ),
          )
      : [];
    const classroomHint = new Map<string, string | null>();
    for (const r of legacyRows) {
      if (!classroomHint.get(r.learnerId)) classroomHint.set(r.learnerId, r.classroomId ?? null);
    }
    const inviteRows = Array.from(liveInvited, (learnerId) => ({
      learnerId,
      classroomId: classroomHint.get(learnerId) ?? null,
    }));
    // The functioning level is a CLINICAL field. No teacher relationship
    // carries the clinical policy (/detail withholds it from every teacher),
    // so the roster projects it only for PLATFORM_ADMIN's full authority.
    const projectFunctioningLevel = claims.role === "PLATFORM_ADMIN";

    const merged = new Map<
      string,
      {
        learnerId: string;
        source: "classroom" | "parent_invite" | "both";
        classroomId: string | null;
        classroomName: string | null;
      }
    >();
    for (const r of classroomRows) {
      merged.set(r.learnerId, {
        learnerId: r.learnerId,
        source: "classroom",
        classroomId: r.classroomId,
        classroomName: r.classroomName,
      });
    }
    for (const r of inviteRows) {
      const existing = merged.get(r.learnerId);
      if (existing) {
        existing.source = "both";
        if (!existing.classroomId && r.classroomId) {
          existing.classroomId = r.classroomId;
        }
      } else {
        merged.set(r.learnerId, {
          learnerId: r.learnerId,
          source: "parent_invite",
          classroomId: r.classroomId,
          classroomName: null,
        });
      }
    }

    if (merged.size === 0) return [];

    // Hydrate learner + parent display info in one query.
    const learnerIds = Array.from(merged.keys());
    // Cross-tenant parent rows (B2C families linked by invite) are not
    // user-policy-visible on app_runtime — their display fields fall back
    // to null below, which the roster UI already tolerates.
    const { learnerRows, parentRows } = await scoped(claims, async (tx) => {
      const lr = await tx
        .select({
          id: learners.id,
          tenantId: learners.tenantId,
          name: learners.name,
          gradeLevel: learners.gradeLevel,
          functioningLevel: learners.functioningLevel,
          parentId: learners.parentId,
        })
        .from(learners)
        .where(inArray(learners.id, learnerIds));
      const parentIds = Array.from(new Set(lr.map((l) => l.parentId).filter(Boolean)));
      const pr =
        parentIds.length > 0
          ? await tx
              .select({ id: users.id, name: users.name, email: users.email })
              .from(users)
              .where(inArray(users.id, parentIds as string[]))
          : [];
      return { learnerRows: lr, parentRows: pr };
    });
    const parentById = new Map(parentRows.map((p) => [p.id, p]));

    return learnerRows.map((l) => {
      const m = merged.get(l.id)!;
      const parent = parentById.get(l.parentId);
      return {
        learnerId: l.id,
        learnerTenantId: l.tenantId,
        learnerName: l.name,
        gradeLevel: l.gradeLevel,
        ...(projectFunctioningLevel ? { functioningLevel: l.functioningLevel } : { withheld: ["functioningLevel"] }),
        source: m.source,
        classroomId: m.classroomId,
        classroomName: m.classroomName,
        parentName: parent?.name ?? null,
        parentEmail: parent?.email ?? null,
      };
    });
  });

  // ─── Sprint 6 (invite-flows): Track 1 — teacher enrolls a learner ────
  //
  // POST /api/teacher/enroll
  // The district-track counterpart to invite-parent: a teacher adds a NEW
  // student to their class and invites the parent in one action. Because
  // `learners.parent_id` is NOT NULL, we materialise a PENDING parent user
  // from `parentEmail` (reconciled when the parent accepts) so the FK holds
  // before the parent is on the platform. The learner is enrolled in the
  // teacher's classroom, so it appears in GET /api/teacher/roster with
  // source "classroom"; the parent receives the standard accept-link email.
  app.post("/api/teacher/enroll", { schema: enrollLearnerSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const role = claims.role;
    if (
      role !== "TEACHER" &&
      role !== "SCHOOL_ADMIN" &&
      role !== "DISTRICT_ADMIN" &&
      role !== "PLATFORM_ADMIN"
    ) {
      return reply.code(403).send({ error: "Only teachers and school staff can enroll learners" });
    }
    if (!isUuid(claims.tenantId)) {
      return reply.code(400).send({ error: "A tenant-scoped teacher is required to enroll" });
    }
    const body = (request.body || {}) as {
      learnerName?: string;
      gradeLevel?: string;
      parentEmail?: string;
      teacherUserId?: string;
    };
    const teacherUserId = role === "TEACHER" ? claims.sub : body.teacherUserId || claims.sub;
    const learnerName = (body.learnerName || "").trim();
    const parentEmail = (body.parentEmail || "").trim().toLowerCase();
    const gradeLevel = body.gradeLevel?.trim() || null;
    if (!learnerName || !parentEmail) {
      return reply.code(400).send({ error: "learnerName and parentEmail are required" });
    }

    const rl = await checkInviteRateLimit(db, claims.sub, claims.tenantId);
    if (!rl.ok) {
      return reply
        .code(429)
        .header("Retry-After", Math.ceil(rl.retryAfterMs / 1000))
        .send({ error: `Invite rate limit exceeded (${rl.window}). Try again later.` });
    }

    const created = await scoped(claims, async (tx) => {
      // 1. Resolve the teacher's school (assigned → any in tenant → create one).
      const [teacherRow] = await tx
        .select({ schoolId: users.schoolId, name: users.name })
        .from(users)
        .where(eq(users.id, teacherUserId))
        .limit(1);
      let school: { id: string; tenantId: string } | undefined;
      if (teacherRow?.schoolId) {
        [school] = await tx
          .select({ id: schools.id, tenantId: schools.tenantId })
          .from(schools)
          .where(eq(schools.id, teacherRow.schoolId))
          .limit(1);
      }
      if (!school) {
        [school] = await tx
          .select({ id: schools.id, tenantId: schools.tenantId })
          .from(schools)
          .where(eq(schools.tenantId, claims.tenantId))
          .limit(1);
      }
      if (!school) {
        [school] = await tx
          .insert(schools)
          .values({ tenantId: claims.tenantId, name: "My School" } as any)
          .returning({ id: schools.id, tenantId: schools.tenantId });
      }
      if (!school) throw new Error("Unable to resolve a school for the teacher");
      const schoolId = school.id;
      // 2. Find-or-create the teacher's classroom.
      let [classroom] = await tx
        .select({ id: classrooms.id })
        .from(classrooms)
        .where(eq(classrooms.teacherId, teacherUserId))
        .limit(1);
      if (!classroom) {
        [classroom] = await tx
          .insert(classrooms)
          .values({
            schoolId: school.id,
            tenantId: school.tenantId,
            name: "My Class",
            teacherId: teacherUserId,
            gradeLevel,
          })
          .returning({ id: classrooms.id });
      }
      // 3. Find-or-create the PENDING parent user keyed by email.
      let [parentUser] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, parentEmail))
        .limit(1);
      if (!parentUser) {
        [parentUser] = await tx
          .insert(users)
          .values({
            tenantId: claims.tenantId,
            email: parentEmail,
            name: parentEmail,
            role: "PARENT",
            emailVerified: false,
          } as any)
          .returning({ id: users.id });
      }
      // 4. Create the learner's user record + the learner.
      const [learnerUser] = await tx
        .insert(users)
        .values({ tenantId: claims.tenantId, name: learnerName, role: "LEARNER" } as any)
        .returning({ id: users.id });
      const [learner] = await tx
        .insert(learners)
        .values({
          tenantId: claims.tenantId,
          userId: learnerUser.id,
          parentId: parentUser.id,
          name: learnerName,
          gradeLevel,
          schoolId,
        } as any)
        .returning({ id: learners.id, name: learners.name, gradeLevel: learners.gradeLevel });
      // 5. Enroll into the teacher's classroom → roster source "classroom".
      await tx
        .insert(classroomEnrollments)
        .values({ classroomId: classroom.id, learnerId: learner.id } as any);
      // BX08 item 1: joining a classroom (re)generates the learner's pacing
      // plan in brain-svc — outbox row in the SAME tx as the enrollment.
      await enqueueAdaptiveEvent(tx as any, {
        tenantId: isUuid(claims.tenantId) ? claims.tenantId : null,
        learnerId: learner.id,
        eventType: "pacing.refresh.requested",
        aggregateType: "classroom_enrollment",
        aggregateId: classroom.id,
        payload: {
          tenantId: isUuid(claims.tenantId) ? claims.tenantId : null,
          reason: "classroom_joined",
          learnerIds: [learner.id],
        },
        sourceService: "family-svc",
        audience: "brain-svc",
        targetPath: "/api/brain/pacing/internal/pacing-refresh",
        idempotencyKey: `pacing-refresh|classroom_joined|${learner.id}|${classroom.id}`,
      });
      return { learner, classroomId: classroom.id, teacherName: teacherRow?.name, schoolId };
    });

    // 6. Issue the parent invite (token + email), mirroring invite-parent.
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = hashInviteToken(rawToken);
    const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);
    const parts = learnerName.split(/\s+/);
    const [invite] = await db
      .insert(teacherParentInvites)
      .values({
        tenantId: claims.tenantId,
        teacherUserId,
        classroomId: created.classroomId,
        learnerId: created.learner.id,
        parentEmail,
        childFirstName: parts[0] || learnerName,
        childLastName: parts.length > 1 ? parts.slice(1).join(" ") : null,
        tokenHash,
        expiresAt,
      } as any)
      .returning();

    let schoolName: string | undefined;
    if (created.schoolId) {
      const [sc] = await scoped(claims, (tx) =>
        tx.select({ name: schools.name }).from(schools).where(eq(schools.id, created.schoolId!)).limit(1),
      );
      schoolName = sc?.name;
    }
    void sendTeacherParentInviteEmail(app, {
      to: parentEmail,
      teacherName: created.teacherName || "Your child's teacher",
      schoolName: schoolName || "the school",
      childName: learnerName,
      notes: null,
      token: rawToken,
    });

    const seat = await assignTeacherEnrolledSeat({
      tenantId: claims.tenantId,
      learnerId: created.learner.id,
      schoolId: created.schoolId ?? null,
      accountOwnerId: null,
      assignedBy: claims.sub,
    });

    await emitFamilyAudit({
      db,
      request,
      eventType: "LEARNER_ENROLLED",
      tenantId: claims.tenantId,
      learnerId: created.learner.id,
      resourceId: created.classroomId,
      details: { via: "teacher_enroll", parentEmail, inviteId: invite.id, seat },
      actor: { userId: claims.sub, role: claims.role },
    });

    return reply.code(201).send({
      seat,
      learner: {
        id: created.learner.id,
        name: created.learner.name,
        gradeLevel: created.learner.gradeLevel,
      },
      classroomId: created.classroomId,
      invite: { id: invite.id, parentEmail: invite.parentEmail, status: invite.status },
    });
  });
}
