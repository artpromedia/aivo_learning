import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { FastifyInstance } from "fastify";
import {
  users,
  sessions,
  tenants,
  learners,
  sensoryProfiles,
  schools,
  classrooms,
  classroomEnrollments,
  staffAssignments,
  districtSettings,
  districtAdminInvites,
  districtActivityLog,
  iepRecords,
  iepEvaluations,
  iepProfiles,
  interventions,
  lessonSessions,
  seatRequests,
  seatPools,
  subscriptions,
  tokenUsage,
  tutorSessions,
  curriculumUploads,
  iepDocuments,
  ncesDistricts,
  appendAudit,
  adminAuditLog,
  verifyAuditChainRange,
  adaptiveEventOutbox,
  runAdminOperation,
  OperationConflictError,
  resolvePrincipalDisplayNames,
  toOperationReceiptWire,
} from "@aivo/db";
import { Permission, verifyJWT } from "@aivo/security";
import { eq, and, sql, ilike, or, count, desc, asc, isNull, isNotNull, gte, gt, lte, between, inArray, ne } from "drizzle-orm";
import { ALREADY_REVOKED, inviteStateAfterMiss, markInviteRevokedOrThrow, runInviteRevoke } from "../lib/invite-revoke.js";
import {
  failClosedRead,
  listReadMeta,
  personLabel,
  isDormant,
  STAFF_DORMANT_THRESHOLD_DAYS,
  encodeKeysetCursor,
  decodeKeysetCursor,
  encodeNameCursor,
  decodeNameCursor,
} from "../lib/read-state.js";
import {
  IDENTITY_SOURCE,
  INVITE_EMAIL_EVENT,
} from "../lib/staff-invite-operations.js";
import { districtOperationActors, idempotencyKeyFrom, replayWithFlag } from "../lib/district-operations.js";
import {
  loadReleaseTarget,
  parseReleaseBody,
  releasedLearnerDenial,
  runLearnerRelease,
} from "../lib/learner-release.js";
import { notFullyReleasedParent } from "../lib/released-family.js";
import { presentLearner } from "../lib/learner-grade.js";
import crypto from "crypto";
import { requireDistrictAdmin } from "../hooks/require-district-admin.js";
import { requireStepUp } from "./step-up.js";
import {
  delegatedAdminRbacV2Enabled,
  requestHasPermission,
  requestPermissionForScope,
} from "../lib/permissions.js";
import { enforceInviteRateLimit } from "../lib/invite-rate-limit.js";
import { assertLegacyIepWritesAllowed, IepCanonicalCutoverError } from "../lib/iep-cutover.js";
import { aggregateMastery, MASTERY_WINDOW_DAYS } from "../lib/mastery.js";
import { parseLogoDataUrl } from "../lib/branding-validation.js";
import {
  buildDistrictSettings,
  isPerLearnerDrilldownEnabled,
  isSponsorOrgTenantType,
  PER_LEARNER_DRILLDOWN_KEY,
} from "../lib/district-settings.js";
import { parseJurisdictionInput } from "../lib/whole-learner-jurisdiction.js";
import { evaluateBrandPalette } from "@aivo/brand";
import {
  getDistrictStatsSchema,
  getDistrictTenantSchema,
  getDistrictSchoolsSchema,
  districtSchoolsSchema,
  getDistrictSchoolsByIdSchema,
  updateDistrictSchoolsByIdSchema,
  getDistrictLearnersSchema,
  getDistrictLearnersByIdSchema,
  getDistrictStaffSchema,
  districtStaffSchema,
  getDistrictStaffByIdSchema,
  updateDistrictStaffByIdSchema,
  deleteDistrictStaffByIdSchema,
  getDistrictFamiliesSchema,
  getDistrictClassroomsSchema,
  districtClassroomsSchema,
  getDistrictUsageSchema,
  getDistrictSettingsSchema,
  updateDistrictSettingsSchema,
  getDistrictSsoSchema,
  testDistrictSsoOidcSchema,
  updateDistrictSsoSchema,
  getDistrictActivitySchema,
  getDistrictAnalyticsCohortsSchema,
  getDistrictAnalyticsEngagementSchema,
  getDistrictAnalyticsMasterySchema,
  getDistrictIepSummarySchema,
  getDistrictIepEvaluationsInProgressSchema,
  getDistrictIepLearnersSchema,
  getDistrictInterventionsSchema,
  districtIepSchema,
  districtInterventionsSchema,
  districtSettingsBrandingLogoSchema,
  districtSeatsRequestSchema,
  getDistrictRosterCsvSchema,
  getDistrictActivityExportSchema,
  getDistrictActivityVerifySchema,
  getDistrictSeatsRequestsSchema,
} from "./schemas.js";
import { identityRouteLog } from "../lib/route-log.js";
void verifyJWT; // kept for potential token introspection helpers

const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`identity-svc: ${name} must be set in production`);
  return devDefault;
}
const ASSESSMENT_SVC_URL = requireUrl("ASSESSMENT_SVC_URL", "http://localhost:3012");
const COMMS_SVC_URL = requireUrl("COMMS_SVC_URL", "http://localhost:3003");
// The public dev key in local development only, never in production or staging (X9).
const DEV_INTERNAL_KEY = internalSenderSecret("INTERNAL_SERVICE_KEY", {
  NODE_ENV: process.env.NODE_ENV,
  ENV: process.env.ENV,
});

// Inc 41 (DIST-INVITE-001). District staff onboarding is invitation-based:
// the admin issues a single-use, expiring invite; the invitee sets their own
// password via /accept-invite. 72h matches the existing teacher-invite TTL
// in services/identity-svc/src/routes/school.ts so the two flows behave the
// same from the recipient's perspective.
const STAFF_INVITE_TTL_HOURS = 72;

function hashStaffInviteToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function safePage(val: any): number {
  const n = parseInt(val || "1", 10);
  return Number.isNaN(n) || n < 1 ? 1 : n;
}
function safePageSize(val: any, def = 20): number {
  const n = parseInt(val || String(def), 10);
  return Number.isNaN(n) || n < 1 ? def : Math.min(n, 100);
}

async function logActivity(
  db: any,
  tenantId: string,
  action: string,
  actorId: string,
  actorName: string,
  resourceType: string,
  resourceId?: string,
  details?: any,
) {
  // Sprint 4: chain district activity through appendAudit so the verifier
  // can walk every row.
  await appendAudit(db, "district_activity_log", districtActivityLog, {
    tenantId,
    action,
    actorId,
    actorName: actorName ?? null,
    onBehalfOfId: null,
    resourceType,
    resourceId: resourceId ?? null,
    details: details ?? null,
  });
}

/**
 * Scope-aware RBAC v2 gate (natural scope: this district / req.tenantId).
 * Flag OFF → legacy coarse role gating via requireDistrictAdmin, unchanged.
 * Flag ON → static role matrix ∪ ACTIVE delegated grants covering district
 * scope. A grant pinned to a single school never satisfies these checks.
 */
async function hasDistrictPermission(req: any, permission: Permission): Promise<boolean> {
  if (!delegatedAdminRbacV2Enabled()) return true;
  const db = (req.server as any)?.db;
  return requestPermissionForScope(req, db, permission, {
    scopeType: "district",
    scopeId: req.tenantId,
  });
}

/**
 * Round 2 / R: a learner of this tenant who has NOT been released from the
 * district. Every district read of learners filters on this — a released
 * learner disappears from lists, counts and aggregates.
 */
function districtLearner(tid: string) {
  return and(eq(learners.tenantId, tid), isNull(learners.districtReleasedAt));
}

/** A by-id district learner miss: the typed `learner_released` denial when
 *  the learner was released from this district, else 404. */
async function sendDistrictLearnerMiss(db: any, req: any, reply: any, learnerId: unknown) {
  const target =
    typeof learnerId === "string" ? await loadReleaseTarget(db, { tenantId: req.tenantId }, learnerId) : null;
  const denial = releasedLearnerDenial(target);
  if (denial) return reply.status(403).send(denial);
  return reply.status(404).send({ error: "Learner not found in your district", code: "learner_not_found" });
}

async function ensureDistrictPermission(req: any, reply: any, permission: Permission): Promise<boolean> {
  if (await hasDistrictPermission(req, permission)) return true;
  reply.status(403).send({ error: "Forbidden", code: "permission_denied" });
  return false;
}

/**
 * Sensitive-read audit for the district read endpoints (Inc 39a / Phase
 * 5 hardening, identity-svc mirror of admin-svc's auditDistrictRead
 * from Inc 38). The Phase 2 endpoints (families, classrooms, usage,
 * settings) return personally-identifying district data — parent names,
 * teacher ids, quota usage, branding configuration — so each fetch is
 * a sensitive read that should leave a hash-chained `admin_audit_log`
 * row. Best-effort: a failed audit write must NOT block the read.
 * Details record what was in scope (counts, optional filters) without
 * copying per-row identifiers into the audit row.
 */
async function auditDistrictRead(
  db: any,
  action:
    | "district_families_view"
    | "district_classrooms_view"
    | "district_usage_view"
    | "district_settings_view"
    // Inc 40a: extend to the remaining Phase 2 reads.
    | "district_staff_view"
    | "district_learners_view"
    | "district_schools_view"
    | "district_activity_view",
  req: any,
  resource: { type: string; id: string },
  details: Record<string, unknown>,
): Promise<void> {
  try {
    const actor = req.user as {
      sub: string;
      role: string;
      email?: string;
      impersonatedBy?: string;
    };
    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      action,
      actorId: actor.impersonatedBy || actor.sub,
      actorEmail: actor.email || "",
      actorRole: actor.role,
      onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
      resourceType: resource.type,
      resourceId: resource.id,
      details,
      ipAddress: null,
      userAgent: null,
      tenantId: req.tenantId ?? null,
    });
  } catch {
    /* best-effort — read continues even when audit write fails */
  }
}

// Platform-governed rollout keys (D-29): only AIVO operators change these, through
// PATCH /api/admin/tenants/:tenantId/flags/:flagKey (flags.manage, hash-chained audit).

/** Postgres foreign_key_violation (23503), as drizzle or the driver reports it. */
function isForeignKeyViolation(err: unknown): boolean {
  const e = err as { code?: unknown; cause?: { code?: unknown } } | null;
  return e?.code === "23503" || e?.cause?.code === "23503";
}

export const PLATFORM_GOVERNED_OVERRIDE_KEYS = [
  "classroomSync",
  "classroomSyncSubmissions",
  "classroomSyncFocus",
  "classroomSyncNotifications",
  "classroomSyncCalendars",
  "lti13",
  "districtReadinessCenter",
  "teacherWillTeachPreview",
  "iepCanonicalCutover",
  "householdDiscountPolicy",
] as const;

// Retired override keys (whole-learner district policy, design §6): the old
// single-admin `featureOverrides.wholeLearnerSensitiveContent = {approved:true}`
// switch is replaced by the versioned, two-person district policy
// (`/api/district/whole-learner/policy`). A write that names a retired key is
// refused (403 platform_governed_flag) and the key is stripped from every
// write, so a stored value disappears on the next settings save; readers
// ignore it from now on (the learning-svc resolver cut-over reads the policy
// table instead).
export const RETIRED_OVERRIDE_KEYS = ["wholeLearnerSensitiveContent"] as const;

function sameOverrideValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  return typeof a === "object" && a !== null && typeof b === "object" && b !== null && JSON.stringify(a) === JSON.stringify(b);
}

export async function registerDistrictRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  app.get(
    "/api/district/stats",
    { schema: getDistrictStatsSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.DistrictRead))) return;
      const tid = req.tenantId;
      const [userCount] = await db
        .select({ count: count() })
        .from(users)
        .where(eq(users.tenantId, tid));
      const [learnerCount] = await db
        .select({ count: count() })
        .from(learners)
        .where(districtLearner(tid));

      const staffRoles = ["TEACHER", "THERAPIST", "CAREGIVER"];
      const [staffCount] = await db
        .select({ count: count() })
        .from(users)
        .where(
          and(
            eq(users.tenantId, tid),
            sql`${users.role} = ANY(ARRAY['TEACHER','THERAPIST','CAREGIVER']::user_role[])`,
          ),
        );

      const [parentCount] = await db
        .select({ count: count() })
        .from(users)
        .where(and(eq(users.tenantId, tid), eq(users.role, "PARENT"), notFullyReleasedParent(tid)));

      const [schoolCount] = await db
        .select({ count: count() })
        .from(schools)
        .where(eq(schools.tenantId, tid));

      const roleCounts = await db
        .select({
          role: users.role,
          count: count(),
        })
        .from(users)
        .where(eq(users.tenantId, tid))
        .groupBy(users.role);

      const flCounts = await db
        .select({
          level: learners.functioningLevel,
          count: count(),
        })
        .from(learners)
        .where(districtLearner(tid))
        .groupBy(learners.functioningLevel);

      const [iepCount] = await db
        .select({ count: count() })
        .from(iepRecords)
        .innerJoin(learners, eq(iepRecords.learnerId, learners.id))
        .where(and(districtLearner(tid), eq(iepRecords.status, "active")));

      // C7 (G4): totalStaff counts deactivated accounts too (kept for
      // existing readers); activeStaff is the KPI that excludes them.
      const [activeStaffCount] = await db
        .select({ count: count() })
        .from(users)
        .where(
          and(
            eq(users.tenantId, tid),
            isNull(users.deactivatedAt),
            sql`${users.role} = ANY(ARRAY['TEACHER','THERAPIST','CAREGIVER']::user_role[])`,
          ),
        );
      const readAt = new Date().toISOString();

      return {
        readAt,
        sourceAsOf: readAt,
        activeStaff: Number(activeStaffCount.count),
        totalUsers: userCount.count,
        totalLearners: learnerCount.count,
        totalStaff: staffCount.count,
        totalParents: parentCount.count,
        totalSchools: schoolCount.count,
        activeIeps: iepCount.count,
        roleCounts,
        functioningLevelCounts: flCounts,
      };
    },
  );

  app.get(
    "/api/district/tenant",
    { schema: getDistrictTenantSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.DistrictRead))) return;
      const [tenant] = await db.select().from(tenants).where(eq(tenants.id, req.tenantId)).limit(1);
      if (!tenant) return { error: "Tenant not found" };

      const [settings] = await db
        .select()
        .from(districtSettings)
        .where(eq(districtSettings.tenantId, req.tenantId))
        .limit(1);
      return { ...tenant, districtSettings: settings || null };
    },
  );

  app.get(
    "/api/district/setup",
    { preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.DistrictRead))) return;
      const tid = req.tenantId;
      const [[tenant], [settings], [schoolCount], [staffCount], [learnerCount], [pendingInvites]] =
        await Promise.all([
          db.select().from(tenants).where(eq(tenants.id, tid)).limit(1),
          db.select().from(districtSettings).where(eq(districtSettings.tenantId, tid)).limit(1),
          db.select({ count: count() }).from(schools).where(eq(schools.tenantId, tid)),
          db
            .select({ count: count() })
            .from(users)
            .where(
              and(
                eq(users.tenantId, tid),
                isNull(users.deactivatedAt),
                sql`${users.role} = ANY(ARRAY['DISTRICT_ADMIN','SCHOOL_ADMIN','SPED_LEAD','TEACHER','THERAPIST','CAREGIVER','COUNSELOR','PARAPROFESSIONAL','CASE_MANAGER']::user_role[])`,
              ),
            ),
          db.select({ count: count() }).from(learners).where(districtLearner(tid)),
          db
            .select({ count: count() })
            .from(districtAdminInvites)
            .where(
              and(
                eq(districtAdminInvites.tenantId, tid),
                isNull(districtAdminInvites.acceptedAt),
                isNull(districtAdminInvites.revokedAt),
                gt(districtAdminInvites.expiresAt, new Date()),
              ),
            ),
        ]);
      if (!tenant) return reply.status(404).send({ error: "Tenant not found" });

      const tenantSettings = (tenant.settings || {}) as Record<string, unknown>;
      const branding = (settings?.branding || {}) as Record<string, unknown>;
      const ssoConfig = (settings?.ssoConfig || {}) as Record<string, unknown>;
      const schoolsReady = Number(schoolCount?.count || 0) > 0;
      const staffReady =
        Number(staffCount?.count || 0) > 1 || Number(pendingInvites?.count || 0) > 0;
      const brandingReady = Boolean(
        branding.displayName || branding.primaryColor || branding.supportEmail || branding.logoUrl,
      );
      const ssoReviewed = Boolean(
        ssoConfig.enabled || ssoConfig.reviewedAt || tenantSettings.ssoReviewedAt,
      );
      const rosteringReady = Boolean(
        Number(learnerCount?.count || 0) > 0 || tenantSettings.rosteringConfiguredAt,
      );
      const dataAgreementReady = Boolean(
        tenantSettings.dpaAcceptedAt || tenantSettings.dataAgreementSignedAt,
      );
      const seatsReady = Boolean(
        Number(tenant.seatLimit ?? 0) > 0 || tenantSettings.seatsProvisionedAt,
      );
      const learnerCredentialsReady = Boolean(
        ssoConfig.enabled || tenantSettings.learnerBadgesEnabled !== false,
      );

      return {
        district: { id: tenant.id, name: tenant.name },
        setupComplete: tenantSettings.setupComplete === true,
        canComplete: schoolsReady,
        counts: {
          schools: Number(schoolCount?.count || 0),
          staff: Number(staffCount?.count || 0),
          learners: Number(learnerCount?.count || 0),
          pendingInvites: Number(pendingInvites?.count || 0),
        },
        checklist: {
          schools: schoolsReady,
          staff: staffReady,
          branding: brandingReady,
          sso: ssoReviewed,
          rostering: rosteringReady,
          dataAgreement: dataAgreementReady,
          seats: seatsReady,
          learnerCredentials: learnerCredentialsReady,
        },
      };
    },
  );

  app.patch(
    "/api/district/settings/complete",
    { preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.SchoolWrite))) return;
      const tid = req.tenantId;
      const [[tenant], [schoolCount]] = await Promise.all([
        db.select().from(tenants).where(eq(tenants.id, tid)).limit(1),
        db.select({ count: count() }).from(schools).where(eq(schools.tenantId, tid)),
      ]);
      if (!tenant) return reply.status(404).send({ error: "Tenant not found" });
      if (((tenant.settings || {}) as Record<string, unknown>).setupComplete === true) {
        return { success: true, setupComplete: true };
      }
      if (Number(schoolCount?.count || 0) < 1) {
        return reply
          .status(409)
          .send({ error: "Add at least one school before completing district setup." });
      }

      const settings = { ...((tenant.settings || {}) as Record<string, unknown>), setupComplete: true };
      await db
        .update(tenants)
        .set({ settings, updatedAt: new Date() })
        .where(eq(tenants.id, tid));
      await logActivity(
        db,
        tid,
        "district.setup_completed",
        req.user.sub,
        req.user.name || req.user.email,
        "tenant",
        tid,
        { schools: Number(schoolCount.count) },
      );
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        tenantId: tid,
        action: "district.setup_completed",
        actorId: req.user.sub,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        onBehalfOfId: null,
        resourceType: "tenant",
        resourceId: tid,
        details: { schools: Number(schoolCount.count) },
        ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
        userAgent: req.headers["user-agent"] || null,
      });
      identityRouteLog.logger.info({ tenantId: tid, action: "district.setup_completed" }, "district setup completed");
      return { success: true, setupComplete: true };
    },
  );

  app.get(
    "/api/district/schools",
    { schema: getDistrictSchoolsSchema, preHandler: requireDistrictAdmin },
    failClosedRead("district.schools", async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.SchoolRead))) return;
      const tid = req.tenantId;
      const { search } = req.query as any;
      const readAt = new Date();

      let query = db.select().from(schools).where(eq(schools.tenantId, tid));
      if (search) {
        query = db
          .select()
          .from(schools)
          .where(and(eq(schools.tenantId, tid), ilike(schools.name, `%${search}%`)));
      }
      const allSchools = await query.orderBy(asc(schools.name));

      const enriched = await Promise.all(
        allSchools.map(async (s: any) => {
          const [lCount] = await db
            .select({ count: count() })
            .from(learners)
            .where(and(eq(learners.schoolId, s.id), districtLearner(tid)));
          const [sCount] = await db
            .select({ count: count() })
            .from(staffAssignments)
            .innerJoin(users, eq(staffAssignments.userId, users.id))
            .where(
              and(
                eq(staffAssignments.schoolId, s.id),
                isNull(staffAssignments.removedAt),
                eq(users.tenantId, tid),
              ),
            );
          return { ...s, learnerCount: lCount.count, staffCount: sCount.count };
        }),
      );

      // Sensitive-read audit (Inc 40a). Schools roster includes admin
      // names + addresses; count-only audit details.
      await auditDistrictRead(db, "district_schools_view", req, {
        type: "district",
        id: req.tenantId,
      }, {
        schools: enriched.length,
      });

      // C1: a district with no schools at all has not done its setup step
      // (the setup checklist's `schools` item) — that is not_configured,
      // not an empty result. A search that matches nothing is `empty`.
      const meta = listReadMeta(enriched.length, {
        filtered: Boolean(search),
        notConfiguredReason: !search && enriched.length === 0 ? "no_schools" : null,
        readAt,
      });
      // learnerCount/staffCount are live SQL counts: sourceAsOf = readAt.
      return { schools: enriched, ...meta, sourceAsOf: meta.readAt };
    }),
  );

  app.post(
    "/api/district/schools",
    { schema: districtSchoolsSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.SchoolCreate))) return;
      const tid = req.tenantId;
      const {
        name,
        address,
        city,
        state,
        zip,
        phone,
        principalName,
        principalEmail,
        enrollmentCapacity,
        gradeLevels,
      } = req.body as any;
      if (!name) return reply.status(400).send({ error: "School name is required" });

      const [school] = await db
        .insert(schools)
        .values({
          tenantId: tid,
          name,
          address,
          city,
          state,
          zip,
          phone,
          principalName,
          principalEmail,
          enrollmentCapacity,
          gradeLevels: gradeLevels || [],
        })
        .returning();

      await logActivity(
        db,
        tid,
        "school.created",
        req.user.sub,
        req.user.name || req.user.email,
        "school",
        school.id,
        { name },
      );
      return { school };
    },
  );

  app.get(
    "/api/district/schools/:id",
    { schema: getDistrictSchoolsByIdSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.SchoolRead))) return;
      const { id } = req.params as { id: string };
      const [school] = await db
        .select()
        .from(schools)
        .where(and(eq(schools.id, id), eq(schools.tenantId, req.tenantId)))
        .limit(1);
      if (!school) return reply.status(404).send({ error: "School not found" });

      const schoolLearners = await db
        .select({
          id: learners.id,
          name: learners.name,
          gradeLevel: learners.gradeLevel,
          functioningLevel: learners.functioningLevel,
          createdAt: learners.createdAt,
        })
        .from(learners)
        .where(and(eq(learners.schoolId, id), districtLearner(req.tenantId)))
        .orderBy(asc(learners.name));

      const staffList = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          roleAtSchool: staffAssignments.roleAtSchool,
          assignedAt: staffAssignments.assignedAt,
        })
        .from(staffAssignments)
        .innerJoin(users, eq(staffAssignments.userId, users.id))
        .where(
          and(
            eq(staffAssignments.schoolId, id),
            isNull(staffAssignments.removedAt),
            eq(users.tenantId, req.tenantId),
          ),
        );

      const schoolClassrooms = await db
        .select()
        .from(classrooms)
        .where(eq(classrooms.schoolId, id))
        .orderBy(asc(classrooms.name));

      const [lCount] = await db
        .select({ count: count() })
        .from(learners)
        .where(and(eq(learners.schoolId, id), districtLearner(req.tenantId)));

      return {
        school,
        learners: schoolLearners,
        staff: staffList,
        classrooms: schoolClassrooms,
        learnerCount: lCount.count,
      };
    },
  );

  app.put(
    "/api/district/schools/:id",
    { schema: updateDistrictSchoolsByIdSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.SchoolWrite))) return;
      const { id } = req.params as { id: string };
      const [existing] = await db
        .select()
        .from(schools)
        .where(and(eq(schools.id, id), eq(schools.tenantId, req.tenantId)))
        .limit(1);
      if (!existing) return reply.status(404).send({ error: "School not found" });

      const body = req.body as any;
      const updates: any = {};
      for (const key of [
        "name",
        "address",
        "city",
        "state",
        "zip",
        "phone",
        "principalName",
        "principalEmail",
        "enrollmentCapacity",
        "gradeLevels",
        "status",
      ]) {
        if (body[key] !== undefined) updates[key] = body[key];
      }
      updates.updatedAt = new Date();

      const [updated] = await db.update(schools).set(updates).where(eq(schools.id, id)).returning();
      await logActivity(
        db,
        req.tenantId,
        "school.updated",
        req.user.sub,
        req.user.name || req.user.email,
        "school",
        id,
        updates,
      );
      return { school: updated };
    },
  );

  app.get(
    "/api/district/learners",
    { schema: getDistrictLearnersSchema, preHandler: requireDistrictAdmin },
    failClosedRead("district.learners", async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.LearnerRead))) return;
      const tid = req.tenantId;
      const readAt = new Date();
      const {
        page: pageStr,
        pageSize: pageSizeStr,
        search,
        school: schoolId,
        grade,
        fl,
        cursor,
      } = req.query as any;
      const page = safePage(pageStr);
      const pageSize = safePageSize(pageSizeStr);
      // C1/C7: keyset cursor over (name, id). When present it replaces the
      // page offset; `page` keeps working for existing callers.
      let after: { name: string; id: string } | null = null;
      if (cursor !== undefined && cursor !== "") {
        after = decodeNameCursor(String(cursor));
        if (!after) return reply.status(422).send({ error: "validation", code: "invalid_cursor" });
      }

      const conditions: any[] = [districtLearner(tid)];
      if (search) conditions.push(ilike(learners.name, `%${search}%`));
      if (schoolId) conditions.push(eq(learners.schoolId, schoolId));
      if (grade) conditions.push(eq(learners.gradeLevel, grade));
      if (fl) conditions.push(eq(learners.functioningLevel, fl));

      const where = conditions.length === 1 ? conditions[0] : and(...conditions);
      const pageWhere = after
        ? and(where, sql`(${learners.name}, ${learners.id}) > (${after.name}, ${after.id}::uuid)`)
        : where;

      const [totalRow] = await db.select({ count: count() }).from(learners).where(where);
      const probe = await db
        .select({
          id: learners.id,
          name: learners.name,
          gradeLevel: learners.gradeLevel,
          functioningLevel: learners.functioningLevel,
          schoolId: learners.schoolId,
          curriculumFramework: learners.curriculumFramework,
          createdAt: learners.createdAt,
          parentId: learners.parentId,
          userId: learners.userId,
        })
        .from(learners)
        .where(pageWhere)
        .orderBy(asc(learners.name), asc(learners.id))
        .limit(pageSize + 1)
        .offset(after ? 0 : (page - 1) * pageSize);
      const hasMore = probe.length > pageSize;
      const rows = hasMore ? probe.slice(0, pageSize) : probe;

      const enriched = await Promise.all(
        rows.map(async (l: any) => {
          const [parent] = await db
            .select({ id: users.id, name: users.name, email: users.email })
            .from(users)
            .where(and(eq(users.id, l.parentId), eq(users.tenantId, tid)))
            .limit(1);
          const [school] = l.schoolId
            ? await db
                .select({ id: schools.id, name: schools.name })
                .from(schools)
                .where(and(eq(schools.id, l.schoolId), eq(schools.tenantId, tid)))
                .limit(1)
            : [null];
          return { ...l, parent: parent || null, school: school || null };
        }),
      );

      // Sensitive-read audit (Inc 40a). Learners list exposes name,
      // grade, parent linkage. Audit row records the page slice +
      // search filter so a paginated exfil pattern is recoverable.
      await auditDistrictRead(db, "district_learners_view", req, {
        type: "district",
        id: req.tenantId,
      }, {
        page,
        pageSize,
        total: Number(totalRow.count),
        rowsReturned: enriched.length,
        filterSearch: typeof (req.query as any)?.search === "string" && (req.query as any).search ? true : false,
        filterSchool: (req.query as any)?.school ?? null,
        filterGrade: (req.query as any)?.grade ?? null,
      });

      const total = Number(totalRow.count);
      const last = rows[rows.length - 1];
      return {
        learners: enriched,
        total,
        page,
        pageSize,
        nextCursor: hasMore && last ? encodeNameCursor({ name: last.name, id: last.id }) : null,
        ...listReadMeta(total, {
          filtered: Boolean(search || schoolId || grade || fl),
          readAt,
        }),
      };
    }),
  );

  // C7: district grade-options. The learner grade filter was derived from
  // whatever page the console happened to load; this answers the tenant's
  // full set of distinct grade levels (with learner counts) so the filter
  // offers every grade that exists. Optional `school` narrows to one campus
  // of this tenant. Learners with no recorded grade are counted separately
  // (`ungradedCount`), never invented as an option.
  app.get(
    "/api/district/learners/grade-options",
    { preHandler: requireDistrictAdmin },
    failClosedRead("district.learners.grade_options", async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.LearnerRead))) return;
      const tid = req.tenantId;
      const readAt = new Date();
      const { school: schoolId } = (req.query || {}) as { school?: string };
      if (schoolId) {
        const [school] = await db
          .select({ id: schools.id })
          .from(schools)
          .where(and(eq(schools.id, schoolId), eq(schools.tenantId, tid)))
          .limit(1);
        if (!school) {
          return reply.status(404).send({ error: "School not found", code: "school_not_found" });
        }
      }
      const conds: any[] = [districtLearner(tid)];
      if (schoolId) conds.push(eq(learners.schoolId, schoolId));
      const rows: Array<{ grade: string | null; count: number }> = await db
        .select({ grade: learners.gradeLevel, count: count() })
        .from(learners)
        .where(and(...conds))
        .groupBy(learners.gradeLevel);
      let ungradedCount = 0;
      const options: Array<{ value: string; learnerCount: number }> = [];
      for (const r of rows) {
        const v = typeof r.grade === "string" ? r.grade.trim() : "";
        if (!v) ungradedCount += Number(r.count);
        else options.push({ value: v, learnerCount: Number(r.count) });
      }
      options.sort((a, b) => a.value.localeCompare(b.value, "en", { numeric: true }));
      const meta = listReadMeta(options.length, { filtered: Boolean(schoolId), readAt });
      return { options, ungradedCount, ...meta, sourceAsOf: meta.readAt };
    }),
  );

  app.get(
    "/api/district/learners/:id",
    { schema: getDistrictLearnersByIdSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.LearnerRead))) return;
      const [[settingsRow], [tenantRow]] = await Promise.all([
        db
          .select({ featureOverrides: districtSettings.featureOverrides })
          .from(districtSettings)
          .where(eq(districtSettings.tenantId, req.tenantId))
          .limit(1),
        db
          .select({ type: tenants.type })
          .from(tenants)
          .where(eq(tenants.id, req.tenantId))
          .limit(1),
      ]);
      const callerRole = String(req.user?.role ?? "").toUpperCase();
      const isSponsorContext =
        isSponsorOrgTenantType(tenantRow?.type) ||
        callerRole === "FOUNDATION_ADMIN" ||
        callerRole === "NONPROFIT_ADMIN";

      if (!isSponsorContext && !isPerLearnerDrilldownEnabled(settingsRow?.featureOverrides)) {
        return reply.status(403).send({ error: "per_learner_drilldown_disabled" });
      }
      const { id } = req.params as { id: string };
      const [learner] = await db
        .select()
        .from(learners)
        .where(and(eq(learners.id, id), districtLearner(req.tenantId)))
        .limit(1);
      if (!learner) return sendDistrictLearnerMiss(db, req, reply, id);

      if (isSponsorContext) {
        // J1.4: Sponsor organizations are aggregate-only by default. Child-level
        // visibility requires explicit per-family consent, is audited, and NEVER
        // includes IEP records, sensory profiles, or clinical interventions.
        const consent = (learner.supportPreferences as any)?.sponsorDataConsent;
        if (consent?.granted !== true) {
          return reply.status(403).send({
            error: "sponsor_family_consent_required",
            detail:
              "Sponsor organizations are aggregate-only unless the learner's family has granted explicit per-family sharing consent.",
          });
        }
        await auditDistrictRead(
          db,
          "district_learners_view",
          req,
          { type: "learner", id: learner.id },
          {
            sponsorConsentedView: true,
            consentUpdatedAt: consent.updatedAt ?? null,
            privacyMode: "consented_summary",
          },
        );
        return {
          learner: presentLearner(learner, { includeDateOfBirth: false }),
          parent: null,
          school: null,
          sensoryProfile: null,
          ieps: [],
          interventions: [],
          privacyNotice: "consented_non_clinical_summary",
        };
      }

      const [parent] = await db
        .select({ id: users.id, name: users.name, email: users.email })
        .from(users)
        .where(and(eq(users.id, learner.parentId), eq(users.tenantId, req.tenantId)))
        .limit(1);
      const [school] = learner.schoolId
        ? await db
            .select()
            .from(schools)
            .where(and(eq(schools.id, learner.schoolId), eq(schools.tenantId, req.tenantId)))
            .limit(1)
        : [null];

      const [sensory] = await db
        .select()
        .from(sensoryProfiles)
        .where(eq(sensoryProfiles.learnerId, id))
        .limit(1);

      const ieps = await db
        .select()
        .from(iepRecords)
        .where(eq(iepRecords.learnerId, id))
        .orderBy(desc(iepRecords.createdAt));
      const learnerInterventions = await db
        .select()
        .from(interventions)
        .where(eq(interventions.learnerId, id))
        .orderBy(desc(interventions.createdAt));

      return {
        // District admins get the age band and placement fields; the date of
        // birth stays with the learner's guardians.
        learner: presentLearner(learner, { includeDateOfBirth: false }),
        parent: parent || null,
        school: school || null,
        sensoryProfile: sensory || null,
        ieps,
        interventions: learnerInterventions,
      };
    },
  );

  // Round 2 / R: release a learner who left the district or graduated. Any
  // learner of this district (a learner of another tenant is a typed 404).
  // Step-up `access:revoke` (operation key learner.district.release); one
  // transaction ends every school/district relationship and writes the
  // ledger, audit and receipt, and enqueues the billing (seat + coverage)
  // and guardian-notice deliveries. See ../lib/learner-release.ts.
  app.post(
    "/api/district/learners/:id/release",
    { preHandler: [requireDistrictAdmin, requireStepUp("access:revoke")] },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.UserManage))) return;
      const parsed = parseReleaseBody(req.body);
      if (!parsed.ok) return reply.status(422).send(parsed.body);
      const { id } = req.params as { id: string };
      const target = await loadReleaseTarget(db, { tenantId: req.tenantId }, id);
      if (!target) {
        return reply.status(404).send({ error: "Learner not found in your district", code: "learner_not_found" });
      }
      const out = await runLearnerRelease(
        {
          db,
          tenantId: req.tenantId,
          schoolId: null,
          user: req.user,
          actors: districtOperationActors(req.user),
          idempotencyKey: idempotencyKeyFrom(req),
          capability: "district.learner.release",
          route: "identity.district.learner.release",
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) ?? null,
        },
        target,
        parsed.value,
      );
      if (out.status === 200 && !(out.body as any)?.operation?.replayed) {
        // District activity feed (the release itself, its audit row and its
        // receipt already committed): a feed-append failure must not turn a
        // committed release into an error response.
        await logActivity(
          db,
          req.tenantId,
          "learner.released",
          req.user.sub,
          req.user.name || req.user.email,
          "learner",
          target.id,
          { reason: parsed.value.reason },
        ).catch((err: unknown) => identityRouteLog.logger.warn({ err: String(err) }, "district activity append failed"));
      }
      return reply.status(out.status).send(out.body);
    },
  );

  app.get(
    "/api/district/staff",
    { schema: getDistrictStaffSchema, preHandler: requireDistrictAdmin },
    failClosedRead("district.staff", async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.StaffRead))) return;
      const tid = req.tenantId;
      const readAt = new Date();
      const {
        page: pageStr,
        pageSize: pageSizeStr,
        search,
        role,
        school: schoolId,
        status,
        cursor,
      } = req.query as any;
      const page = safePage(pageStr);
      const pageSize = safePageSize(pageSizeStr);
      // C7: `status` = active (default, the legacy behaviour) | deactivated | all.
      const statusFilter = status === undefined || status === "" ? "active" : String(status);
      if (!["active", "deactivated", "all"].includes(statusFilter)) {
        return reply.status(422).send({ error: "validation", code: "invalid_status" });
      }
      let after: { name: string; id: string } | null = null;
      if (cursor !== undefined && cursor !== "") {
        after = decodeNameCursor(String(cursor));
        if (!after) return reply.status(422).send({ error: "validation", code: "invalid_cursor" });
      }

      // Staff = every non-platform-admin user in the district tenant. We
      // include SCHOOL_ADMIN and SPED_LEAD as of Inc 30 so the
      // /admin/district/admins picker (Inc 28-29) can resolve existing
      // principals for multi-school assignment — they ARE district staff
      // and were the only gap. PARENT/CAREGIVER aren't staff per se but
      // CAREGIVER was already in the list and we don't churn it now.
      const base: any[] = [
        eq(users.tenantId, tid),
        sql`${users.role} = ANY(ARRAY['TEACHER','THERAPIST','CAREGIVER','DISTRICT_ADMIN','SCHOOL_ADMIN','SPED_LEAD','INTERVENER','SCHOOL_NURSE']::user_role[])`,
      ];
      if (search)
        base.push(or(ilike(users.name, `%${search}%`), ilike(users.email, `%${search}%`)));
      if (role) base.push(eq(users.role, role));
      // The school filter now runs in SQL (it used to filter the returned
      // page in memory, so `total` and later pages ignored it).
      if (schoolId) {
        base.push(
          sql`EXISTS (SELECT 1 FROM ${staffAssignments} sa JOIN ${schools} s ON s.id = sa.school_id
                WHERE sa.user_id = ${users.id} AND sa.removed_at IS NULL
                  AND sa.school_id = ${schoolId} AND s.tenant_id = ${tid})`,
        );
      }
      const statusCond =
        statusFilter === "active"
          ? isNull(users.deactivatedAt)
          : statusFilter === "deactivated"
            ? isNotNull(users.deactivatedAt)
            : null;
      const where = and(...base, ...(statusCond ? [statusCond] : []));
      const pageWhere = after
        ? and(where, sql`(${users.name}, ${users.id}) > (${after.name}, ${after.id}::uuid)`)
        : where;

      const [[totalRow], [activeRow], probe] = await Promise.all([
        db.select({ count: count() }).from(users).where(where),
        db
          .select({ count: count() })
          .from(users)
          .where(and(...base, isNull(users.deactivatedAt))),
        db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            role: users.role,
            schoolId: users.schoolId,
            createdAt: users.createdAt,
            lastLoginAt: users.lastLoginAt,
            deactivatedAt: users.deactivatedAt,
            mfaEnabled: users.mfaEnabled,
          })
          .from(users)
          .where(pageWhere)
          .orderBy(asc(users.name), asc(users.id))
          .limit(pageSize + 1)
          .offset(after ? 0 : (page - 1) * pageSize),
      ]);
      const hasMore = probe.length > pageSize;
      const rows = hasMore ? probe.slice(0, pageSize) : probe;

      // Assignments for the whole page in one query (was one per row).
      const ids = rows.map((u: any) => u.id);
      const assignmentRows: Array<{ userId: string; schoolId: string; roleAtSchool: string; schoolName: string }> =
        ids.length === 0
          ? []
          : await db
              .select({
                userId: staffAssignments.userId,
                schoolId: staffAssignments.schoolId,
                roleAtSchool: staffAssignments.roleAtSchool,
                schoolName: schools.name,
              })
              .from(staffAssignments)
              .innerJoin(schools, eq(staffAssignments.schoolId, schools.id))
              .where(
                and(
                  inArray(staffAssignments.userId, ids),
                  isNull(staffAssignments.removedAt),
                  eq(schools.tenantId, tid),
                ),
              );
      const byUser = new Map<string, Array<{ schoolId: string; roleAtSchool: string; schoolName: string }>>();
      for (const a of assignmentRows) {
        const list = byUser.get(a.userId) ?? [];
        list.push({ schoolId: a.schoolId, roleAtSchool: a.roleAtSchool, schoolName: a.schoolName });
        byUser.set(a.userId, list);
      }

      const now = new Date();
      const result = rows.map((u: any) => {
        const { mfaEnabled, deactivatedAt, ...rest } = u;
        // C7: lastActiveAt is the last sign-in (users.last_login_at) — the
        // only per-user activity timestamp identity-svc records for
        // customer staff (token refreshes reuse the session row and leave
        // no time). `dormant` applies the threshold echoed in `dormancy`.
        const lastActiveAt = u.lastLoginAt ?? null;
        return {
          ...rest,
          ...(statusFilter === "active" ? {} : { deactivatedAt: deactivatedAt ?? null }),
          schoolAssignments: byUser.get(u.id) ?? [],
          mfaEnrolled: mfaEnabled === true,
          lastActiveAt,
          dormant: deactivatedAt ? false : isDormant(lastActiveAt, u.createdAt, now),
        };
      });

      // Sensitive-read audit (Inc 40a). Staff list exposes name +
      // email + role + school assignments. Audit row records the page
      // slice + filters so a paginated exfil pattern is recoverable.
      await auditDistrictRead(db, "district_staff_view", req, {
        type: "district",
        id: req.tenantId,
      }, {
        page,
        pageSize,
        total: Number(totalRow.count),
        rowsReturned: result.length,
        filterSearch: typeof (req.query as any)?.search === "string" && (req.query as any).search ? true : false,
        filterRole: (req.query as any)?.role ?? null,
        filterSchool: (req.query as any)?.school ?? null,
        filterStatus: statusFilter,
      });

      const total = Number(totalRow.count);
      const last = rows[rows.length - 1];
      return {
        staff: result,
        total,
        page,
        pageSize,
        // C7 (G4): active staff matching the same filters, whatever `status` is.
        activeTotal: Number(activeRow.count),
        status: statusFilter,
        dormancy: { thresholdDays: STAFF_DORMANT_THRESHOLD_DAYS, basis: "last_sign_in_or_created" },
        nextCursor: hasMore && last ? encodeNameCursor({ name: last.name, id: last.id }) : null,
        ...listReadMeta(total, {
          filtered: Boolean(search || role || schoolId || statusFilter !== "active"),
          readAt,
        }),
      };
    }),
  );

  // Inc 41 (DIST-INVITE-001). District staff onboarding moved from a
  // server-minted temp password (mailed to the recipient) to a
  // token-hashed, single-use, expiring invitation. Acceptance lives at
  // `POST /api/auth/accept-invite` where the invitee sets their own
  // password and the user row is created in one go — the admin never
  // sees or handles credentials. Mirrors the school teacher invite flow
  // in services/identity-svc/src/routes/school.ts (Sprint 1). Replaces
  // the legacy POST that wrote argon2.hash(tempPassword) +
  // mustChangePassword=true into users.
  app.post(
    "/api/district/staff",
    { schema: districtStaffSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.TeacherCreate))) return;
      const tid = req.tenantId;
      const { name, email, role, schoolId: assignSchoolId } = req.body as any;
      if (!name || !email || !role)
        return reply.status(400).send({ error: "Name, email, and role are required" });

      const lowerEmail = String(email).trim().toLowerCase();
      const displayName = String(name).trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lowerEmail))
        return reply.status(400).send({ error: "A valid email is required" });
      if (!displayName)
        return reply.status(400).send({ error: "Name is required" });

      // District admins provision school staff: teachers/therapists/caregivers,
      // school-leadership roles (school admin, SPED lead), and support roles
      // (counselor, paraprofessional, case manager). §24 + J2.2.
      const allowedRoles = [
        "TEACHER",
        "THERAPIST",
        "CAREGIVER",
        "SCHOOL_ADMIN",
        "SPED_LEAD",
        "COUNSELOR",
        "PARAPROFESSIONAL",
        "CASE_MANAGER",
        "INTERVENER",
        "SCHOOL_NURSE",
      ];
      if (!allowedRoles.includes(role))
        return reply
          .status(400)
          .send({ error: `Invalid role. Allowed: ${allowedRoles.join(", ")}` });

      // Durable per-inviter throttle (shared with the other district-invite
      // create/resend endpoints) — counted BEFORE any side effect so a
      // limited request writes no invite row and sends no email.
      if (!(await enforceInviteRateLimit(db, reply, req.user.sub, tid))) return;

      // Reject if a user already exists in this tenant for the email —
      // the invite flow MUST NOT silently overwrite an existing identity.
      const [existing] = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.tenantId, tid), eq(users.email, lowerEmail)))
        .limit(1);
      if (existing) return reply.status(409).send({ error: "Email already in use" });

      // Reject if there's already an OPEN invite for this email in this tenant.
      const [openInvite] = await db
        .select({ id: districtAdminInvites.id })
        .from(districtAdminInvites)
        .where(
          and(
            eq(districtAdminInvites.tenantId, tid),
            eq(districtAdminInvites.email, lowerEmail),
            isNull(districtAdminInvites.acceptedAt),
            isNull(districtAdminInvites.revokedAt),
            gt(districtAdminInvites.expiresAt, new Date()),
          ),
        )
        .limit(1);
      if (openInvite)
        return reply
          .status(409)
          .send({ error: "An invite is already pending for this email." });

      // J2.3: Validate schoolId strictly against this tenant — never silently
      // drop a bogus or cross-tenant schoolId to null.
      let resolvedSchoolId: string | null = null;
      let schoolName: string | undefined;
      if (assignSchoolId) {
        const [schoolExists] = await db
          .select({ id: schools.id, name: schools.name })
          .from(schools)
          .where(and(eq(schools.id, assignSchoolId), eq(schools.tenantId, tid)))
          .limit(1);
        if (!schoolExists) {
          return reply.status(400).send({
            error: "Invalid schoolId for this district",
            code: "invalid_school_id",
          });
        }
        resolvedSchoolId = schoolExists.id;
        schoolName = schoolExists.name;
      }

      const rawToken = crypto.randomBytes(32).toString("base64url");
      const tokenHash = hashStaffInviteToken(rawToken);
      const expiresAt = new Date(Date.now() + STAFF_INVITE_TTL_HOURS * 3600 * 1000);

      const names = await resolvePrincipalDisplayNames(db, [req.user.sub, req.user.impersonatedBy]);
      const op = await runAdminOperation<any>(db, {
        ...districtOperationActors(req.user),
        tenantId: tid,
        schoolId: resolvedSchoolId,
        capability: "district.staff.invite",
        resourceType: "district_admin_invite",
        resourceIdOf: (row: any) => row.id,
        resourceNameOf: () => displayName,
        sourceService: IDENTITY_SOURCE,
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) ?? null,
        mutate: async (tx: any) => {
          const [row] = await tx
            .insert(districtAdminInvites)
            .values({
              tenantId: tid,
              email: lowerEmail,
              name: displayName,
              role,
              schoolId: resolvedSchoolId,
              invitedBy: req.user.sub,
              tokenHash,
              expiresAt,
            })
            .returning();
          return row;
        },
        audit: {
          action: "staff.invited",
          details: { email: lowerEmail, name: displayName, role, schoolId: resolvedSchoolId },
        },
        receipt: () => ({ actionLabel: `Invite ${String(role).toLowerCase().replace(/_/g, " ")}` }),
      });
      if (op.replayed) return reply.status(op.status).send(op.body);
      const invite = op.result;
      const receipt = toOperationReceiptWire(op.receipt, names);

      // J2.3: Per-role invite URL and comms template payload so therapists,
      // SPED leads, counselors, case managers, and paraprofessionals receive
      // role-specific copy & landing instead of the generic teacher template.
      const internalKey = process.env.INTERNAL_SERVICE_KEY || DEV_INTERNAL_KEY;
      const roleSlug = String(role).toLowerCase();
      const inviteUrl = `${process.env.WEB_BASE_URL || "https://app.aivolearning.com"}/accept-invite?token=${rawToken}&role=${encodeURIComponent(roleSlug)}`;
      const ROLE_COMMS_PATH: Record<string, string> = {
        SCHOOL_ADMIN: "/api/comms/internal/school-admin-invite",
        SPED_LEAD: "/api/comms/internal/staff-invite",
        THERAPIST: "/api/comms/internal/staff-invite",
        COUNSELOR: "/api/comms/internal/staff-invite",
        PARAPROFESSIONAL: "/api/comms/internal/staff-invite",
        CASE_MANAGER: "/api/comms/internal/staff-invite",
        INTERVENER: "/api/comms/internal/teacher-invite",
        SCHOOL_NURSE: "/api/comms/internal/teacher-invite",
        CAREGIVER: "/api/comms/internal/staff-invite",
        TEACHER: "/api/comms/internal/teacher-invite",
      };
      const commsPath = ROLE_COMMS_PATH[role] ?? "/api/comms/internal/staff-invite";
      let emailDelivery: { status: "sent" | "failed"; reason?: string } = { status: "sent" };
      try {
        const res = await fetch(`${COMMS_SVC_URL}${commsPath}`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-internal-key": internalKey },
          body: JSON.stringify({
            to: lowerEmail,
            name: displayName,
            role,
            schoolName,
            inviteUrl,
          }),
        });
        if (!res.ok) {
          emailDelivery = { status: "failed", reason: `comms_svc_${res.status}` };
          identityRouteLog.logger.warn({ status: res.status, commsPath }, "staff invite email rejected by comms-svc");
        }
      } catch (err) {
        emailDelivery = { status: "failed", reason: "comms_svc_unreachable" };
        identityRouteLog.logger.warn({ err: String(err) }, "staff invite email enqueue failed");
      }
      if (emailDelivery.status === "failed") {
        // Durable record so an admin can find + resend failed invites (and so
        // this isn't a silent drop the way the old fire-and-forget was).
        try {
          await appendAudit(db, "admin_audit_log", adminAuditLog, {
            tenantId: tid,
            action: "staff.invite_email_failed",
            actorId: req.user.sub,
            actorEmail: req.user.email,
            actorRole: req.user.role,
            onBehalfOfId: null,
            resourceType: "district_admin_invite",
            resourceId: invite.id,
            details: { email: lowerEmail, role, reason: emailDelivery.reason },
            ipAddress: req.ip ?? null,
            userAgent: (req.headers["user-agent"] as string) ?? null,
          });
        } catch (err) {
          identityRouteLog.logger.warn({ err: String(err) }, "staff invite email-failure audit append failed");
        }
      }

      // The hash-chained `staff.invited` admin_audit_log row was written
      // inside the operation above (transactional, no longer best-effort).
      // The cosmetic district_activity_log row below feeds the UI.
      await logActivity(
        db,
        tid,
        "staff.invited",
        req.user.sub,
        req.user.name || req.user.email,
        "district_admin_invite",
        invite.id,
        { name: displayName, email: lowerEmail, role, schoolId: resolvedSchoolId },
      );

      // Return the INVITE — not a user row, no tempPassword. The user
      // doesn't exist until acceptance.
      return {
        invite: {
          id: invite.id,
          email: lowerEmail,
          name: displayName,
          role,
          schoolId: resolvedSchoolId,
          expiresAt,
        },
        emailDelivery,
        operation: op.operation,
        receipt,
      };
    },
  );

  // List pending district-staff invites
  // for the caller's tenant. Driven by the district staff page so the
  // admin can see invites mid-flight and revoke if needed. Mirrors the
  // school-side endpoint that also reads from districtAdminInvites.
  app.get(
    "/api/district/staff/invites",
    { preHandler: requireDistrictAdmin },
    failClosedRead("district.staff.invites", async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.StaffRead))) return;
      const tid = req.tenantId;
      const readAt = new Date();
      const pendingInvites = await db
        .select({
          id: districtAdminInvites.id,
          email: districtAdminInvites.email,
          name: districtAdminInvites.name,
          role: districtAdminInvites.role,
          schoolId: districtAdminInvites.schoolId,
          expiresAt: districtAdminInvites.expiresAt,
          createdAt: districtAdminInvites.createdAt,
        })
        .from(districtAdminInvites)
        .where(
          and(
            eq(districtAdminInvites.tenantId, tid),
            sql`${districtAdminInvites.role} = ANY(ARRAY['TEACHER','THERAPIST','CAREGIVER','INTERVENER','SCHOOL_NURSE']::varchar[])`,
            isNull(districtAdminInvites.acceptedAt),
            isNull(districtAdminInvites.revokedAt),
          ),
        )
        .orderBy(districtAdminInvites.createdAt);

      // Best-effort sensitive-read audit — the list exposes email + name
      // and is paginated implicitly (open invites only). Counts only.
      await auditDistrictRead(
        db,
        "district_staff_view",
        req,
        { type: "district", id: tid },
        { invitesReturned: pendingInvites.length, mode: "pending_staff_invites" },
      );

      // C1: an explicit count, never a client-defaulted 0.
      return {
        pendingInvites,
        count: pendingInvites.length,
        ...listReadMeta(pendingInvites.length, { readAt }),
      };
    }),
  );

  // Revoke a pending district-staff invite. Honours invite-state semantics:
  //   - not found in this tenant → 404 (code invite_not_found)
  //   - already accepted        → 400 (code invite_already_accepted)
  //   - already revoked         → idempotent 200 with alreadyRevoked (no new receipt)
  // C2: the revoke, its hash-chained audit row and the operation receipt
  // commit together; not-yet-delivered invite emails are canceled in the
  // same transaction (same rule as the school-side revoke).
  app.delete(
    "/api/district/staff/invites/:id",
    { preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.UserManage))) return;
      const tid = req.tenantId;
      const { id } = req.params as { id: string };

      const [invite] = await db
        .select()
        .from(districtAdminInvites)
        .where(
          and(
            eq(districtAdminInvites.id, id),
            eq(districtAdminInvites.tenantId, tid),
            sql`${districtAdminInvites.role} = ANY(ARRAY['TEACHER','THERAPIST','CAREGIVER','INTERVENER','SCHOOL_NURSE']::varchar[])`,
          ),
        )
        .limit(1);
      if (!invite) return reply.status(404).send({ error: "Invite not found", code: "invite_not_found" });
      if (invite.acceptedAt)
        return reply
          .status(400)
          .send({ error: "Cannot revoke an accepted invite", code: "invite_already_accepted" });
      if (invite.revokedAt) return ALREADY_REVOKED;

      const names = await resolvePrincipalDisplayNames(db, [req.user.sub, req.user.impersonatedBy]);
      const run = await runInviteRevoke(() => runAdminOperation<{ canceledEmails: number }>(db, {
        ...districtOperationActors(req.user),
        tenantId: tid,
        schoolId: invite.schoolId ?? null,
        capability: "district.staff.invite.revoke",
        resourceType: "district_admin_invite",
        resourceId: id,
        resourceNameOf: () => invite.email,
        sourceService: IDENTITY_SOURCE,
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) ?? null,
        mutate: async (tx: any) => {
          // Only a pending invite: a concurrent revoke rolls this one back
          // before its audit row and receipt (lib/invite-revoke.ts).
          await markInviteRevokedOrThrow(tx, id);
          const canceled = await tx
            .update(adaptiveEventOutbox)
            .set({ status: "dead_letter", lastError: "invite revoked before delivery" })
            .where(
              and(
                eq(adaptiveEventOutbox.eventType, INVITE_EMAIL_EVENT),
                sql`${adaptiveEventOutbox.payload} ->> 'inviteId' = ${id}`,
                inArray(adaptiveEventOutbox.status, ["pending", "failed"]),
              ),
            )
            .returning({ id: adaptiveEventOutbox.id });
          return { canceledEmails: canceled.length };
        },
        audit: (r) => ({
          action: "staff.invite_revoked",
          details: {
            email: invite.email,
            role: invite.role,
            schoolId: invite.schoolId ?? null,
            canceledEmails: r.canceledEmails,
          },
        }),
        receipt: () => ({ actionLabel: "Revoke staff invite" }),
      }));
      if (run.missed) {
        if ((await inviteStateAfterMiss(db, id)) === "accepted")
          return reply
            .status(400)
            .send({ error: "Cannot revoke an accepted invite", code: "invite_already_accepted" });
        return ALREADY_REVOKED;
      }
      const op = run.value;
      if (op.replayed) return reply.status(op.status).send(op.body);

      await logActivity(
        db,
        tid,
        "staff.invite_revoked",
        req.user.sub,
        req.user.name || req.user.email,
        "district_admin_invite",
        id,
        { email: invite.email, role: invite.role, schoolId: invite.schoolId ?? null },
      );

      return { success: true, operation: op.operation, receipt: toOperationReceiptWire(op.receipt, names) };
    },
  );

  app.get(
    "/api/district/staff/:id",
    { schema: getDistrictStaffByIdSchema, preHandler: requireDistrictAdmin },
    failClosedRead("district.staff.detail", async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.StaffRead))) return;
      const { id } = req.params as { id: string };
      const readAt = new Date();
      const [user] = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          schoolId: users.schoolId,
          createdAt: users.createdAt,
          lastLoginAt: users.lastLoginAt,
          deactivatedAt: users.deactivatedAt,
          mfaEnabled: users.mfaEnabled,
        })
        .from(users)
        .where(and(eq(users.id, id), eq(users.tenantId, req.tenantId)))
        .limit(1);
      if (!user) return reply.status(404).send({ error: "Staff member not found", code: "staff_not_found" });

      const assignments = await db
        .select({
          schoolId: staffAssignments.schoolId,
          roleAtSchool: staffAssignments.roleAtSchool,
          schoolName: schools.name,
          assignedAt: staffAssignments.assignedAt,
        })
        .from(staffAssignments)
        .innerJoin(schools, eq(staffAssignments.schoolId, schools.id))
        .where(
          and(
            eq(staffAssignments.userId, id),
            isNull(staffAssignments.removedAt),
            eq(schools.tenantId, req.tenantId),
          ),
        );

      const { mfaEnabled, ...rest } = user;
      const lastActiveAt = user.lastLoginAt ?? null;
      return {
        user: {
          ...rest,
          mfaEnrolled: mfaEnabled === true,
          lastActiveAt,
          dormant: user.deactivatedAt ? false : isDormant(lastActiveAt, user.createdAt, readAt),
        },
        schoolAssignments: assignments,
        dormancy: { thresholdDays: STAFF_DORMANT_THRESHOLD_DAYS, basis: "last_sign_in_or_created" },
        readAt: readAt.toISOString(),
      };
    }),
  );

  app.put(
    "/api/district/staff/:id",
    { schema: updateDistrictStaffByIdSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.UserManage))) return;
      const { id } = req.params as { id: string };
      const [existing] = await db
        .select()
        .from(users)
        .where(and(eq(users.id, id), eq(users.tenantId, req.tenantId)))
        .limit(1);
      if (!existing) return reply.status(404).send({ error: "Staff member not found", code: "staff_not_found" });

      const body = req.body as any;
      const updates: any = {};
      if (body.name) updates.name = body.name;
      if (body.schoolId !== undefined) {
        // A primary school must be a campus of THIS district (it used to be
        // written unchecked).
        if (body.schoolId !== null) {
          const [school] = await db
            .select({ id: schools.id })
            .from(schools)
            .where(and(eq(schools.id, String(body.schoolId)), eq(schools.tenantId, req.tenantId)))
            .limit(1);
          if (!school) {
            return reply
              .status(422)
              .send({ error: "School is not in your district", code: "school_not_in_tenant" });
          }
        }
        updates.schoolId = body.schoolId;
      }
      updates.updatedAt = new Date();

      // C2: the update, its audit row and the operation receipt commit together.
      const names = await resolvePrincipalDisplayNames(db, [req.user.sub, req.user.impersonatedBy]);
      const op = await runAdminOperation<any>(db, {
        ...districtOperationActors(req.user),
        tenantId: req.tenantId,
        schoolId: updates.schoolId ?? existing.schoolId ?? null,
        capability: "district.staff.update",
        resourceType: "user",
        resourceId: id,
        resourceNameOf: (u: any) => u.name,
        sourceService: IDENTITY_SOURCE,
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) ?? null,
        mutate: async (tx: any) => {
          const [row] = await tx.update(users).set(updates).where(eq(users.id, id)).returning();
          return row;
        },
        audit: {
          action: "staff.updated",
          details: {
            changed: Object.keys(updates).filter((k) => k !== "updatedAt"),
            from: { name: existing.name, schoolId: existing.schoolId ?? null },
            to: { name: updates.name ?? existing.name, schoolId: updates.schoolId ?? existing.schoolId ?? null },
          },
        },
        receipt: () => ({ actionLabel: "Update staff member" }),
      });
      if (op.replayed) return reply.status(op.status).send(op.body);
      const updated = op.result;
      await logActivity(
        db,
        req.tenantId,
        "staff.updated",
        req.user.sub,
        req.user.name || req.user.email,
        "user",
        id,
        updates,
      );
      return {
        user: { id: updated.id, name: updated.name, email: updated.email, role: updated.role },
        operation: op.operation,
        receipt: toOperationReceiptWire(op.receipt, names),
      };
    },
  );

  // C7/C3: staff deactivation (ends a staff member's access). Server-side
  // step-up in the dedicated `access:revoke` scope, enforced by the same
  // requireStepUp machinery (and the same ADMIN_ENTERPRISE_STEP_UP_AUTH
  // rollout flag) as every other identity-svc step-up route. The
  // deactivation, the revocation of the person's refresh sessions, the
  // audit row and the operation receipt commit in one transaction.
  const DEACTIVATABLE_STAFF_ROLES = ["TEACHER", "THERAPIST", "CAREGIVER", "SCHOOL_ADMIN", "SPED_LEAD"];
  async function deactivateDistrictStaff(req: any, reply: any) {
    if (!(await ensureDistrictPermission(req, reply, Permission.UserManage))) return;
    const { id } = req.params as { id: string };
    const reason =
      typeof (req.body as any)?.reason === "string" ? String((req.body as any).reason).slice(0, 500) : null;
    const [existing] = await db
      .select()
      .from(users)
      .where(and(eq(users.id, id), eq(users.tenantId, req.tenantId)))
      .limit(1);
    if (!existing) return reply.status(404).send({ error: "Staff member not found", code: "staff_not_found" });
    if (existing.id === req.user.sub) {
      return reply.status(403).send({ error: "You cannot deactivate yourself", code: "self_action" });
    }
    if (existing.role === "DISTRICT_ADMIN") {
      return reply.status(403).send({
        error: "Cannot deactivate a district admin here; use the district admins console",
        code: "district_admin_protected",
      });
    }
    if (!DEACTIVATABLE_STAFF_ROLES.includes(existing.role)) {
      return reply.status(404).send({ error: "Staff member not found", code: "staff_not_found" });
    }
    if (existing.deactivatedAt) {
      return reply.status(409).send({
        error: "Staff member is already deactivated",
        code: "already_deactivated",
        deactivatedAt: existing.deactivatedAt,
      });
    }

    const names = await resolvePrincipalDisplayNames(db, [req.user.sub, req.user.impersonatedBy]);
    const deactivatedAt = new Date();
    const op = await runAdminOperation<{ sessionsRevoked: number }>(db, {
      ...districtOperationActors(req.user),
      tenantId: req.tenantId,
      schoolId: existing.schoolId ?? null,
      capability: "district.staff.deactivate",
      resourceType: "user",
      resourceId: id,
      resourceNameOf: () => existing.name,
      sourceService: IDENTITY_SOURCE,
      reason,
      requestedAt: deactivatedAt,
      ipAddress: req.ip ?? null,
      userAgent: (req.headers["user-agent"] as string) ?? null,
      mutate: async (tx: any) => {
        const [row] = await tx
          .update(users)
          .set({ deactivatedAt, updatedAt: deactivatedAt })
          .where(and(eq(users.id, id), isNull(users.deactivatedAt)))
          .returning({ id: users.id });
        if (!row) throw new OperationConflictError("Staff member is already deactivated", { code: "already_deactivated" });
        const revoked = await tx.delete(sessions).where(eq(sessions.userId, id)).returning({ id: sessions.id });
        return { sessionsRevoked: revoked.length };
      },
      audit: (r) => ({
        action: "staff.deactivated",
        details: { name: existing.name, role: existing.role, reason, sessionsRevoked: r.sessionsRevoked },
      }),
      receipt: () => ({ actionLabel: "Deactivate staff member" }),
      idempotency: {
        route: "identity.district.staff.deactivate",
        key: idempotencyKeyFrom(req),
        response: (r, operation, receipt) => ({
          status: 200,
          body: {
            success: true,
            user: { id, deactivatedAt: deactivatedAt.toISOString() },
            sessionsRevoked: r.sessionsRevoked,
            operation,
            receipt: toOperationReceiptWire(receipt, names),
          },
        }),
      },
    }).catch((err: unknown) => {
      if (err instanceof OperationConflictError) return { conflict: err } as const;
      throw err;
    });
    if ("conflict" in op) {
      return reply.status(409).send({ error: op.conflict.message, code: "already_deactivated" });
    }
    if (op.replayed) return reply.status(op.status).send(replayWithFlag(op.body));

    await logActivity(
      db,
      req.tenantId,
      "staff.deactivated",
      req.user.sub,
      req.user.name || req.user.email,
      "user",
      id,
      { name: existing.name },
    );
    return {
      success: true,
      user: { id, deactivatedAt: deactivatedAt.toISOString() },
      sessionsRevoked: op.result.sessionsRevoked,
      operation: op.operation,
      receipt: toOperationReceiptWire(op.receipt, names),
    };
  }

  app.post(
    "/api/district/staff/:id/deactivate",
    { preHandler: [requireDistrictAdmin, requireStepUp("access:revoke")] },
    deactivateDistrictStaff,
  );

  // Legacy DELETE: same implementation, and now the SAME step-up — leaving
  // it unguarded would let a client bypass the step-up on the POST. No
  // deployed client calls it; its `{ success: true }` field is kept.
  app.delete(
    "/api/district/staff/:id",
    { schema: deleteDistrictStaffByIdSchema, preHandler: [requireDistrictAdmin, requireStepUp("access:revoke")] },
    deactivateDistrictStaff,
  );

  app.get(
    "/api/district/families",
    { schema: getDistrictFamiliesSchema, preHandler: requireDistrictAdmin },
    failClosedRead("district.families", async (req: any) => {
      const tid = req.tenantId;
      const readAt = new Date();
      const { search } = req.query as any;

      const conditions: any[] = [
        eq(users.tenantId, tid),
        eq(users.role, "PARENT"),
        isNull(users.deactivatedAt),
      ];
      if (search)
        conditions.push(or(ilike(users.name, `%${search}%`), ilike(users.email, `%${search}%`)));
      // Round 2 / R: a parent whose children in this district are ALL
      // released is no longer one of the district's families. A parent with
      // at least one enrolled child stays (released children are not
      // listed); a parent with no linked child yet stays.
      conditions.push(notFullyReleasedParent(tid));

      const parents = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          createdAt: users.createdAt,
          lastLoginAt: users.lastLoginAt,
        })
        .from(users)
        .where(and(...conditions))
        .orderBy(asc(users.name));

      // Children for every family in one query (was one query per family).
      const parentIds = parents.map((p: any) => p.id);
      const kidRows: Array<{ id: string; name: string; parentId: string }> =
        parentIds.length === 0
          ? []
          : await db
              .select({ id: learners.id, name: learners.name, parentId: learners.parentId })
              .from(learners)
              .where(and(inArray(learners.parentId, parentIds), districtLearner(tid)));
      const kidsByParent = new Map<string, Array<{ id: string; name: string }>>();
      for (const k of kidRows) {
        const list = kidsByParent.get(k.parentId) ?? [];
        list.push({ id: k.id, name: k.name });
        kidsByParent.set(k.parentId, list);
      }
      const enriched = parents.map((p: any) => {
        const kids = kidsByParent.get(p.id) ?? [];
        return { ...p, learners: kids, learnerCount: kids.length };
      });

      // Sensitive-read audit (Inc 39a). Family rows include parent
      // names + emails + their children's names — count-only audit
      // details, never the rows themselves.
      await auditDistrictRead(db, "district_families_view", req, {
        type: "district",
        id: tid,
      }, {
        filterSearch: typeof search === "string" && search ? true : false,
        families: enriched.length,
        learnersInScope: enriched.reduce(
          (sum: number, f: { learnerCount?: number }) => sum + (f.learnerCount ?? 0),
          0,
        ),
      });

      // C7: explicit `total` (the list is unpaged, so total = rows returned
      // for the same filter).
      return {
        families: enriched,
        total: enriched.length,
        ...listReadMeta(enriched.length, { filtered: Boolean(search), readAt }),
      };
    }),
  );

  app.get(
    "/api/district/classrooms",
    { schema: getDistrictClassroomsSchema, preHandler: requireDistrictAdmin },
    failClosedRead("district.classrooms", async (req: any, reply: any) => {
      const tid = req.tenantId;
      const readAt = new Date();
      const { schoolId } = req.query as any;

      const [{ value: schoolCount }] = await db
        .select({ value: count() })
        .from(schools)
        .where(eq(schools.tenantId, tid));

      let rows: any[];
      if (schoolId) {
        const [school] = await db
          .select()
          .from(schools)
          .where(and(eq(schools.id, schoolId), eq(schools.tenantId, tid)))
          .limit(1);
        // A school outside this district used to answer `{ classrooms: [] }`,
        // which read as "this school has no classrooms". It is a typed 404.
        if (!school) {
          return reply.status(404).send({ error: "School not found", code: "school_not_found" });
        }
        rows = await db
          .select()
          .from(classrooms)
          .where(eq(classrooms.schoolId, schoolId))
          .orderBy(asc(classrooms.name));
      } else {
        rows = await db
          .select({
            id: classrooms.id,
            name: classrooms.name,
            gradeLevel: classrooms.gradeLevel,
            subject: classrooms.subject,
            teacherId: classrooms.teacherId,
            capacity: classrooms.capacity,
            schoolId: classrooms.schoolId,
            schoolName: schools.name,
            createdAt: classrooms.createdAt,
          })
          .from(classrooms)
          .innerJoin(schools, eq(classrooms.schoolId, schools.id))
          .where(eq(schools.tenantId, tid))
          .orderBy(asc(classrooms.name));
      }

      // C7 (G1): the teacher as `{ id, displayName }` — displayName is the
      // person's name or email (tenant-scoped lookup), or null; never the id.
      const teacherIds = [...new Set(rows.map((r) => r.teacherId).filter(Boolean))] as string[];
      const teacherNames = new Map<string, string | null>();
      if (teacherIds.length > 0) {
        const tRows = await db
          .select({ id: users.id, name: users.name, email: users.email })
          .from(users)
          .where(and(inArray(users.id, teacherIds), eq(users.tenantId, tid)));
        for (const t of tRows) teacherNames.set(t.id, personLabel(t.name, t.id) ?? personLabel(t.email, t.id));
      }
      const withTeacher = rows.map((r) => ({
        ...r,
        teacher: r.teacherId ? { id: r.teacherId, displayName: teacherNames.get(r.teacherId) ?? null } : null,
      }));

      // Sensitive-read audit (Inc 39a).
      await auditDistrictRead(db, "district_classrooms_view", req, {
        type: "district",
        id: req.tenantId,
      }, {
        schoolFilter: schoolId ?? null,
        classrooms: withTeacher.length,
      });

      // C1: classrooms belong to schools — with no school in the district
      // the list is not_configured, not empty.
      return {
        classrooms: withTeacher,
        total: withTeacher.length,
        // `capacity` is classrooms.capacity (an admin-entered seat limit);
        // null on a row means no limit was entered for that classroom.
        capacitySource: "classrooms.capacity",
        ...listReadMeta(withTeacher.length, {
          filtered: Boolean(schoolId),
          notConfiguredReason: Number(schoolCount) === 0 ? "no_schools" : null,
          readAt,
        }),
      };
    }),
  );

  app.post(
    "/api/district/classrooms",
    { schema: districtClassroomsSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      const { schoolId, name, gradeLevel, subject, teacherId, capacity, learnerIds } = req.body as any;
      if (!schoolId || !name)
        return reply.status(400).send({ error: "School and name are required" });

      const [school] = await db
        .select()
        .from(schools)
        .where(and(eq(schools.id, schoolId), eq(schools.tenantId, req.tenantId)))
        .limit(1);
      if (!school) return reply.status(404).send({ error: "School not found in your district" });

      const { validateClassroomTeacher, syncClassroomTeacherLinks } = await import("@aivo/db");
      if (teacherId) {
        const teacherCheck = await validateClassroomTeacher(db, req.tenantId, String(teacherId));
        if (!teacherCheck.ok) {
          return reply.status(400).send({
            error: "Invalid teacherId for this district",
            code: "invalid_teacher_id",
            reason: teacherCheck.reason,
          });
        }
      }

      const rosterLearners = Array.isArray(learnerIds)
        ? learnerIds.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)
        : [];

      const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const createAndSync = async (tx: any) => {
        const [created] = await tx
          .insert(classrooms)
          .values({ schoolId, tenantId: school.tenantId, name, gradeLevel, subject, teacherId: teacherId ?? null, capacity })
          .returning();
        if (rosterLearners.length > 0) {
          const validUuidCandidates = [...new Set(rosterLearners.filter((id: string) => UUID_RE.test(id)))];
          if (validUuidCandidates.length > 0) {
            const tenantLearners = await tx
              .select({ id: learners.id })
              .from(learners)
              .where(and(eq(learners.tenantId, school.tenantId), inArray(learners.id, validUuidCandidates)));
            if (tenantLearners.length > 0) {
              await tx
                .insert(classroomEnrollments)
                .values(tenantLearners.map((l: { id: string }) => ({ classroomId: created.id, learnerId: l.id })))
                .onConflictDoNothing();
            }
          }
        }
        let rejected: Array<{ kind: "teacher" | "learner"; id: string; reason: string }> = [];
        if (teacherId && rosterLearners.length > 0) {
          rejected = (
            await syncClassroomTeacherLinks(tx, {
              tenantId: school.tenantId,
              actorUserId: req.user.sub,
              currentTeacherIds: [String(teacherId)],
              currentLearnerIds: rosterLearners,
              source: "district",
            })
          ).rejected;
        }
        return { created, rejected };
      };

      // D-26: the link sync rejects learner ids that are not in this tenant, so
      // a valid-format id that does not exist is reported, not linked. A learner
      // deleted between that check and the insert still trips the
      // learner_teachers / classroom_enrollments foreign key: answer that as a
      // typed 409 instead of a raw 500 (the transaction has rolled back).
      let createdAndSynced: Awaited<ReturnType<typeof createAndSync>>;
      try {
        createdAndSynced =
          typeof db.transaction === "function"
            ? await db.transaction(createAndSync)
            : await createAndSync(db);
      } catch (err) {
        if (isForeignKeyViolation(err)) {
          return reply.status(409).send({
            error: "A learner in this roster no longer exists. Refresh the roster and try again.",
            code: "roster_learner_not_found",
            retryable: true,
          });
        }
        throw err;
      }
      const { created: classroom, rejected: teacherLinkRejected } = createdAndSynced;
      // D-25: ids the link sync could not use are logged, recorded in the
      // activity log and returned, never dropped.
      if (teacherLinkRejected.length > 0) {
        identityRouteLog.logger.warn(
          { tenantId: req.tenantId, classroomId: classroom.id, rejected: teacherLinkRejected },
          "district classroom roster could not link some members",
        );
      }

      await logActivity(
        db,
        req.tenantId,
        "classroom.created",
        req.user.sub,
        req.user.name || req.user.email,
        "classroom",
        classroom.id,
        {
          name,
          schoolId,
          teacherId: teacherId ?? null,
          learnerCount: rosterLearners.length,
          ...(teacherLinkRejected.length ? { teacherLinkRejected } : {}),
        },
      );
      return { classroom, teacherLinkRejected };
    },
  );

  app.get(
    "/api/district/usage",
    { schema: getDistrictUsageSchema, preHandler: requireDistrictAdmin },
    failClosedRead("district.usage", async (req: any) => {
      const tid = req.tenantId;
      const readAt = new Date();
      const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tid)).limit(1);
      const limits = (tenant?.settings as any)?.subscription?.limits || {};

      const [userCount] = await db
        .select({ count: count() })
        .from(users)
        .where(and(eq(users.tenantId, tid), isNull(users.deactivatedAt)));
      const [learnerCount] = await db
        .select({ count: count() })
        .from(learners)
        .where(districtLearner(tid));
      const [teacherCount] = await db
        .select({ count: count() })
        .from(users)
        .where(
          and(eq(users.tenantId, tid), eq(users.role, "TEACHER"), isNull(users.deactivatedAt)),
        );
      const [schoolCount] = await db
        .select({ count: count() })
        .from(schools)
        .where(eq(schools.tenantId, tid));

      // Real monthly usage (Inc 42): AI calls = token_usage rows this calendar
      // month; tutor sessions = tutor_sessions started this month. Both are
      // tenant-scoped and windowed to the current UTC month so the "this month"
      // badge on the usage page reflects actual metered volume — no fake counts.
      const now = new Date();
      const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      const [aiCallCount] = await db
        .select({ count: count() })
        .from(tokenUsage)
        .where(and(eq(tokenUsage.tenantId, tid), gte(tokenUsage.createdAt, monthStart)));
      const [tutorSessionCount] = await db
        .select({ count: count() })
        .from(tutorSessions)
        .where(and(eq(tutorSessions.tenantId, tid), gte(tutorSessions.startedAt, monthStart)));

      // Real storage = byte-length of the district's stored content across the
      // concrete tenant-attributable document stores: curriculum uploads
      // (raw_text) + IEP documents (file_url + parsed_data). This is the actual
      // content the district has accumulated — not a fabricated figure. There is
      // no object-store accounting table yet, so this measures stored text/JSON.
      const [curriculumStorage] = await db
        .select({ bytes: sql<number>`COALESCE(SUM(char_length(COALESCE(${curriculumUploads.rawText}, ''))), 0)` })
        .from(curriculumUploads)
        .where(eq(curriculumUploads.tenantId, tid));
      const [iepStorage] = await db
        .select({
          bytes: sql<number>`COALESCE(SUM(char_length(COALESCE(${iepDocuments.fileUrl}, '')) + char_length(COALESCE(${iepDocuments.parsedData}::text, ''))), 0)`,
        })
        .from(iepDocuments)
        .innerJoin(learners, eq(iepDocuments.learnerId, learners.id))
        .where(districtLearner(tid));
      const storageBytes = Number(curriculumStorage?.bytes ?? 0) + Number(iepStorage?.bytes ?? 0);
      // Round to one decimal MB so small tenants see a real (non-zero) figure.
      const storageUsedMb = Math.round((storageBytes / (1024 * 1024)) * 10) / 10;

      // Sensitive-read audit (Inc 39a). Usage exposes subscription
      // plan + per-quota counts that surface district size to the
      // viewer; counts only, no per-row data.
      await auditDistrictRead(db, "district_usage_view", req, {
        type: "district",
        id: tid,
      }, {
        users: userCount.count,
        learners: learnerCount.count,
        teachers: teacherCount.count,
        schools: schoolCount.count,
        aiCalls: aiCallCount.count,
        tutorSessions: tutorSessionCount.count,
        storageMb: storageUsedMb,
        plan: (tenant?.settings as any)?.subscription?.plan || "Enterprise",
      });

      const [seatPoolRow] = await db
        .select()
        .from(seatPools)
        .where(eq(seatPools.tenantId, tid))
        .limit(1);
      const authoritativeLearnerLimit = seatPoolRow
        ? Number(seatPoolRow.total)
        : Number(tenant?.seatLimit ?? limits.learners ?? 0) || 200;
      const authoritativeLearnerUsed = seatPoolRow
        ? Math.max(Number(seatPoolRow.used ?? 0), Number(learnerCount.count))
        : Number(learnerCount.count);
      const learnerLimitSource = seatPoolRow
        ? "seat_pool"
        : tenant?.seatLimit != null
          ? "tenant_display"
          : limits.learners
            ? "configured"
            : "default";

      return {
        users: { used: userCount.count, limit: limits.users || 500 },
        learners: { used: authoritativeLearnerUsed, limit: authoritativeLearnerLimit },
        seats: seatPoolRow
          ? {
              total: Number(seatPoolRow.total),
              allocated: Number(seatPoolRow.allocated ?? 0),
              used: authoritativeLearnerUsed,
              remaining: Math.max(0, Number(seatPoolRow.total) - authoritativeLearnerUsed),
              source: "seat_pool",
            }
          : null,
        teachers: { used: teacherCount.count, limit: limits.teachers || 50 },
        schools: { used: schoolCount.count, limit: limits.schools || 10 },
        aiCalls: { used: Number(aiCallCount.count), limit: limits.aiCalls || 10000, period: "monthly" },
        tutorSessions: { used: Number(tutorSessionCount.count), limit: limits.tutorSessions || 5000, period: "monthly" },
        // Real stored-content size (curriculum uploads + IEP documents),
        // tenant-scoped, in MB — computed from actual rows, not fabricated.
        storage: { usedMb: storageUsedMb, limitMb: limits.storageMb || 10240 },
        plan: seatPoolRow?.planId || (tenant?.settings as any)?.subscription?.plan || "Enterprise",
        // C5 (additive): every count above is a live SQL aggregate, so the
        // source is as fresh as the read. `limitsSource` names which limits
        // were configured on the tenant and which are the built-in defaults
        // (a defaulted limit is not a contracted one).
        readAt: readAt.toISOString(),
        sourceAsOf: readAt.toISOString(),
        monthWindowStart: monthStart.toISOString(),
        limitsSource: {
          ...Object.fromEntries(
            ["users", "teachers", "schools", "aiCalls", "tutorSessions", "storageMb"].map((k) => [
              k,
              limits[k] ? "configured" : "default",
            ]),
          ),
          learners: learnerLimitSource,
        },
        planSource: seatPoolRow?.planId
          ? "seat_pool"
          : (tenant?.settings as any)?.subscription?.plan
            ? "configured"
            : "default",
      };
    }),
  );

  app.get(
    "/api/district/settings",
    { schema: getDistrictSettingsSchema, preHandler: requireDistrictAdmin },
    async (req: any) => {
      // Aggregate the full district-settings picture from REAL rows: the tenant
      // (profile / org-system / license tier), the district_settings jsonb row
      // (notifications / SSO / branding / feature overrides), the seat pool, and
      // the active subscription. The pure assembler turns these into the
      // section-per-concern view the settings console renders — and surfaces
      // "platform default" where a district hasn't overridden a policy.
      const [[settings], [tenant], [seatPool], [subscription]] = await Promise.all([
        db.select().from(districtSettings).where(eq(districtSettings.tenantId, req.tenantId)).limit(1),
        db.select().from(tenants).where(eq(tenants.id, req.tenantId)).limit(1),
        db.select().from(seatPools).where(eq(seatPools.tenantId, req.tenantId)).limit(1),
        db
          .select()
          .from(subscriptions)
          .where(eq(subscriptions.tenantId, req.tenantId))
          .orderBy(desc(subscriptions.createdAt))
          .limit(1),
      ]);

      // Sensitive-read audit (Inc 39a). Settings include SSO config
      // and branding — sensitive enough that read access should be
      // logged. Details record which sections are configured (count
      // of top-level keys) without copying the values themselves.
      const settingsForAudit = settings || {
        notificationPrefs: {},
        ssoConfig: {},
        branding: {},
        featureOverrides: {},
      };
      await auditDistrictRead(db, "district_settings_view", req, {
        type: "district",
        id: req.tenantId,
      }, {
        notificationPrefsKeys: Object.keys(settingsForAudit.notificationPrefs ?? {}).length,
        ssoConfigKeys: Object.keys(settingsForAudit.ssoConfig ?? {}).length,
        brandingKeys: Object.keys(settingsForAudit.branding ?? {}).length,
        featureOverridesKeys: Object.keys(settingsForAudit.featureOverrides ?? {}).length,
      });

      return buildDistrictSettings({
        tenant: tenant
          ? {
              name: tenant.name,
              type: tenant.type,
              status: tenant.status,
              licensingTier: tenant.licensingTier,
              seatLimit: tenant.seatLimit,
              settings: tenant.settings as Record<string, unknown> | null,
              createdAt: tenant.createdAt,
            }
          : null,
        settingsRow: settings ?? null,
        seatPool: seatPool ? { total: seatPool.total, allocated: seatPool.allocated, used: seatPool.used } : null,
        subscription: subscription
          ? { plan: subscription.plan, status: subscription.status, currentPeriodEnd: subscription.currentPeriodEnd }
          : null,
      });
    },
  );

  app.put(
    "/api/district/settings",
    { schema: updateDistrictSettingsSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      const tid = req.tenantId;
      const body = req.body as any;
      const updates: any = { updatedAt: new Date() };
      if (body.notificationPrefs !== undefined) updates.notificationPrefs = body.notificationPrefs;
      // SSO config writes MUST go through `/api/district/sso` so the IdP cert
      // and SP private key are encrypted via @aivo/sso. Reject ssoConfig
      // payloads on this generic endpoint to prevent bypassing encryption.
      if (body.ssoConfig !== undefined) {
        return reply.status(400).send({
          error: "ssoConfig must be updated via PUT /api/district/sso (encryption required).",
        });
      }
      if (body.branding !== undefined) {
        const v = validateBrandingPatch(body.branding);
        if (!v.ok) return reply.status(400).send({ error: v.error });
        // Preserve any existing logo on the row when caller only sends
        // primaryColor/displayName/supportEmail; logo is owned by the
        // dedicated `/branding/logo` endpoint above. We MUST strip
        // logo-related fields here — otherwise a district admin could
        // bypass the PNG/SVG/size validation in the logo upload route by
        // PUTting an arbitrary `logoUrl` (e.g. an external tracker) which
        // every parent/learner client in that tenant would then load.
        const [prior] = await db
          .select()
          .from(districtSettings)
          .where(eq(districtSettings.tenantId, tid))
          .limit(1);
        const priorBranding = (prior?.branding as any) || {};
        const incoming = { ...body.branding };
        // Explicit null clears the logo (reset to AIVO default) — only
        // SETTING a logo must go through the validated upload route.
        const clearLogo = incoming.logoUrl === null;
        delete incoming.logoUrl;
        delete incoming.logoMime;
        delete incoming.logoBytes;
        updates.branding = { ...priorBranding, ...incoming };
        if (clearLogo) {
          updates.branding.logoUrl = null;
          updates.branding.logoMime = null;
          updates.branding.logoBytes = null;
        }
      }
      if (body.featureOverrides !== undefined) {
        // IX03 / D-29: a district admin cannot switch classroom sync (or any
        // of its stages) on or off for itself — that is a per-tenant rollout
        // decision with its own approvals and evidence. Setting a governed
        // key to anything other than its stored value (absent ≠ false) is
        // refused before anything is written; a body that omits or echoes
        // them carries the stored values through, so a settings save from
        // the district console never deletes an operator's override.
        const incoming =
          body.featureOverrides && typeof body.featureOverrides === "object" && !Array.isArray(body.featureOverrides)
            ? (body.featureOverrides as Record<string, unknown>)
            : {};
        const [stored] = await db
          .select({ featureOverrides: districtSettings.featureOverrides })
          .from(districtSettings)
          .where(eq(districtSettings.tenantId, tid))
          .limit(1);
        const prior = (stored?.featureOverrides || {}) as Record<string, unknown>;
        const changed = PLATFORM_GOVERNED_OVERRIDE_KEYS.filter(
          (key) => Object.prototype.hasOwnProperty.call(incoming, key) && !sameOverrideValue(incoming[key], prior[key]),
        );
        if (changed.length > 0) {
          return reply.status(403).send({
            error: "platform_governed_flag",
            keys: changed,
            detail: "Classroom sync enablement is set by AIVO operators.",
          });
        }
        // Retired keys: the old single-admin sensitive-content switch is no
        // longer a settings write at all — naming it is refused, and it is
        // stripped from what gets stored either way.
        const retired = RETIRED_OVERRIDE_KEYS.filter((key) => Object.prototype.hasOwnProperty.call(incoming, key));
        if (retired.length > 0) {
          return reply.status(403).send({
            error: "platform_governed_flag",
            keys: retired,
            detail:
              "Sensitive health & SEL content is configured under the district's whole-learner policy (two-person approval), not a feature override.",
          });
        }
        // J1.4: Sponsor organizations (B2B_FOUNDATION, B2B_NONPROFIT) cannot
        // self-enable per-learner drill-down; child-level visibility requires
        // explicit per-family consent.
        if (
          Object.prototype.hasOwnProperty.call(incoming, PER_LEARNER_DRILLDOWN_KEY) &&
          isPerLearnerDrilldownEnabled({ [PER_LEARNER_DRILLDOWN_KEY]: incoming[PER_LEARNER_DRILLDOWN_KEY] })
        ) {
          const [tenantTypeRow] = await db
            .select({ type: tenants.type })
            .from(tenants)
            .where(eq(tenants.id, tid))
            .limit(1);
          const callerRole = String(req.user?.role ?? "").toUpperCase();
          if (
            isSponsorOrgTenantType(tenantTypeRow?.type) ||
            callerRole === "FOUNDATION_ADMIN" ||
            callerRole === "NONPROFIT_ADMIN"
          ) {
            return reply.status(403).send({
              error: "sponsor_drilldown_forbidden",
              keys: [PER_LEARNER_DRILLDOWN_KEY],
              detail:
                "Sponsor organizations are aggregate-only by default. Per-learner visibility requires explicit per-family consent.",
            });
          }
        }
        const next: Record<string, unknown> = { ...incoming };
        for (const key of PLATFORM_GOVERNED_OVERRIDE_KEYS) {
          if (Object.prototype.hasOwnProperty.call(prior, key)) next[key] = prior[key];
          else delete next[key];
        }
        for (const key of RETIRED_OVERRIDE_KEYS) delete next[key];
        updates.featureOverrides = next;
      }
      // Wave C (G5): recommendation-approval delegation. Strictly-shaped:
      // exactly the two boolean switches, normalized so a truthy string can
      // never widen approval rights. recommendation-svc reads this row on
      // every teacher/caregiver decision.
      if (body.approvalPolicy !== undefined) {
        const ap = body.approvalPolicy;
        if (ap === null || typeof ap !== "object" || Array.isArray(ap)) {
          return reply.status(400).send({
            error: "approvalPolicy must be an object { teacherApproval, caregiverApproval }.",
          });
        }
        const unknownKeys = Object.keys(ap).filter(
          (k) => k !== "teacherApproval" && k !== "caregiverApproval",
        );
        if (unknownKeys.length > 0) {
          return reply
            .status(400)
            .send({ error: `approvalPolicy has unknown keys: ${unknownKeys.join(", ")}` });
        }
        updates.approvalPolicy = {
          teacherApproval: ap.teacherApproval === true,
          caregiverApproval: ap.caregiverApproval === true,
        };
      }
      // Whole-learner district policy (design §4.2, plan §4): the district's
      // legal jurisdiction. An unknown jurisdiction serves no sensitive
      // health/SEL content, and the value decides which legal packs apply, so
      // this section alone needs step-up (config:update), a durable
      // operation receipt, and — for a US district naming its NCES id — the
      // NCES record's state must equal the subdivision (422
      // policy.jurisdiction_mismatch), which also marks the row verified.
      // Typed policy.* errors use the nested envelope the web transport reads.
      let jurisdictionSet: { country: string; subdivision: string | null; ncesId: string | null; verified: boolean } | null = null;
      if (body.jurisdiction !== undefined) {
        await requireStepUp("config:update")(req, reply);
        if (reply.sent) return;
        if (req.user.impersonatedBy) {
          return reply.status(403).send({
            error: { code: "policy.impersonation_not_allowed", message: "An impersonated session cannot set the district's jurisdiction" },
          });
        }
        const parsed = parseJurisdictionInput(body.jurisdiction);
        if (!parsed.ok) {
          return reply.status(400).send({ error: { code: parsed.code, message: parsed.detail, detail: parsed.detail } });
        }
        const { country, subdivision, ncesId } = parsed.value;
        let verified = false;
        if (ncesId) {
          const [nces] = await db
            .select({ ncesId: ncesDistricts.ncesId, state: ncesDistricts.state })
            .from(ncesDistricts)
            .where(eq(ncesDistricts.ncesId, ncesId))
            .limit(1);
          if (!nces) {
            return reply.status(422).send({
              error: { code: "policy.jurisdiction_mismatch", message: `NCES district ${ncesId} is not on record`, ncesId, reason: "nces_not_found" },
            });
          }
          if (String(nces.state).toUpperCase() !== subdivision) {
            return reply.status(422).send({
              error: {
                code: "policy.jurisdiction_mismatch",
                message: `NCES district ${ncesId} is in ${String(nces.state).toUpperCase()}, not ${subdivision}`,
                ncesId,
                ncesState: String(nces.state).toUpperCase(),
                subdivision,
                reason: "state_mismatch",
              },
            });
          }
          verified = true;
        }
        const setAt = new Date();
        updates.jurisdictionCountry = country;
        updates.jurisdictionSubdivision = subdivision;
        updates.jurisdictionNcesId = ncesId;
        updates.jurisdictionVerifiedAt = verified ? setAt : null;
        updates.jurisdictionSetBy = req.user.sub;
        updates.jurisdictionSetAt = setAt;
        jurisdictionSet = { country, subdivision, ncesId, verified };
      }

      const upsertSettings = async (tx: any) => {
        const [existing] = await tx
          .select()
          .from(districtSettings)
          .where(eq(districtSettings.tenantId, tid))
          .limit(1);
        if (existing) {
          const [row] = await tx
            .update(districtSettings)
            .set(updates)
            .where(eq(districtSettings.tenantId, tid))
            .returning();
          return row;
        }
        const [row] = await tx
          .insert(districtSettings)
          .values({ tenantId: tid, ...updates })
          .returning();
        return row;
      };

      let result: any;
      let operationExtras: Record<string, unknown> = {};
      if (jurisdictionSet) {
        const names = await resolvePrincipalDisplayNames(db, [req.user.sub]);
        const op = await runAdminOperation<any>(db, {
          ...districtOperationActors(req.user),
          tenantId: tid,
          capability: "district.settings.jurisdiction.set",
          resourceType: "district_settings",
          resourceId: tid,
          resourceNameOf: () => "District jurisdiction",
          sourceService: IDENTITY_SOURCE,
          requestedAt: updates.jurisdictionSetAt,
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) ?? null,
          mutate: upsertSettings,
          audit: () => ({
            action: "district.settings.jurisdiction_set",
            details: {
              country: jurisdictionSet!.country,
              subdivision: jurisdictionSet!.subdivision,
              ncesId: jurisdictionSet!.ncesId,
              verified: jurisdictionSet!.verified,
              fields: Object.keys(updates),
            },
          }),
          receipt: () => ({ actionLabel: "Set district jurisdiction", resourceName: "District jurisdiction" }),
          idempotency: {
            route: "identity.district.settings.jurisdiction.set",
            key: idempotencyKeyFrom(req),
            response: (row, operation, receipt) => ({
              status: 200,
              body: { ...row, operation, receipt: toOperationReceiptWire(receipt, names) },
            }),
          },
        });
        if (op.replayed) return reply.status(op.status).send(replayWithFlag(op.body));
        result = op.result;
        operationExtras = { operation: op.operation, receipt: toOperationReceiptWire(op.receipt, names) };
      } else {
        result = await upsertSettings(db);
      }
      await logActivity(
        db,
        tid,
        jurisdictionSet ? "settings.jurisdiction_set" : "settings.updated",
        req.user.sub,
        req.user.name || req.user.email,
        "settings",
        tid,
        {
          fields: Object.keys(updates),
          ...(jurisdictionSet ? { jurisdiction: `${jurisdictionSet.country}${jurisdictionSet.subdivision ? `-${jurisdictionSet.subdivision}` : ""}`, verified: jurisdictionSet.verified } : {}),
        },
      );
      return { ...result, ...operationExtras };
    },
  );

  // Sprint 6: dedicated SSO config GET/PUT that handles encryption of the
  // IdP cert + SP private key. Reading the config never returns plaintext
  // — the UI gets `*Set: true` markers instead so it can render "stored,
  // paste a new value to replace" placeholders.
  app.get(
    "/api/district/sso",
    { schema: getDistrictSsoSchema, preHandler: requireDistrictAdmin },
    async (req: any) => {
      const [settings] = await db
        .select()
        .from(districtSettings)
        .where(eq(districtSettings.tenantId, req.tenantId))
        .limit(1);
      const stored = (settings?.ssoConfig || {}) as any;
      const { idpCertEnvelope, spPrivateKeyEnvelope, oidc, ...safe } = stored;
      // Sprint B1 — never return the encrypted secret envelope (even
      // ciphertext stays server-side); the UI gets a *Set marker.
      const { clientSecretEnvelope, ...oidcSafe } = (oidc || {}) as any;
      return {
        config: {
          ...safe,
          idpCertSet: !!idpCertEnvelope,
          spPrivateKeySet: !!spPrivateKeyEnvelope,
          oidc: oidc
            ? { ...oidcSafe, clientSecretSet: !!clientSecretEnvelope }
            : undefined,
        },
      };
    },
  );

  // Sprint B1 — dry-run an OIDC issuer before enabling it: performs LIVE
  // discovery and reports the resolved endpoints (or the exact failure).
  app.post(
    "/api/district/sso/oidc/test",
    { schema: testDistrictSsoOidcSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      const tid = req.tenantId;
      const body = (req.body || {}) as { issuer?: string; discoveryUrl?: string };
      if (!body.issuer && !body.discoveryUrl) {
        return reply.status(400).send({ error: "issuer or discoveryUrl is required" });
      }
      const { discoverOidc } = await import("../services/oidc-rp.js");
      try {
        const doc = await discoverOidc({
          issuer: body.issuer || "",
          discoveryUrl: body.discoveryUrl,
          clientId: "dry-run",
          enabled: true,
        } as any);
        await appendAudit(db, "admin_audit_log", adminAuditLog, {
          tenantId: tid,
          action: "sso.oidc_discovery_test",
          actorId: req.user.sub,
          actorEmail: req.user.email,
          actorRole: req.user.role,
          onBehalfOfId: null,
          resourceType: "sso_config",
          resourceId: tid,
          details: {
            ok: true,
            issuer: doc.issuer,
            discoveryUrl: body.discoveryUrl || null,
            requestedIssuer: body.issuer || null,
          },
          ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
          userAgent: req.headers["user-agent"] || null,
        });
        await logActivity(
          db,
          tid,
          "sso.oidc_discovery_test",
          req.user.sub,
          req.user.name || req.user.email,
          "sso_config",
          tid,
          { ok: true, issuer: doc.issuer },
        );
        return {
          ok: true,
          issuer: doc.issuer,
          authorizationEndpoint: doc.authorization_endpoint,
          tokenEndpoint: doc.token_endpoint,
          jwksUri: doc.jwks_uri,
        };
      } catch (err: any) {
        const detail = String(err?.message ?? err);
        await appendAudit(db, "admin_audit_log", adminAuditLog, {
          tenantId: tid,
          action: "sso.oidc_discovery_test",
          actorId: req.user.sub,
          actorEmail: req.user.email,
          actorRole: req.user.role,
          onBehalfOfId: null,
          resourceType: "sso_config",
          resourceId: tid,
          details: {
            ok: false,
            error: detail,
            discoveryUrl: body.discoveryUrl || null,
            requestedIssuer: body.issuer || null,
          },
          ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
          userAgent: req.headers["user-agent"] || null,
        });
        await logActivity(
          db,
          tid,
          "sso.oidc_discovery_test",
          req.user.sub,
          req.user.name || req.user.email,
          "sso_config",
          tid,
          { ok: false, error: detail },
        );
        return reply.status(422).send({ ok: false, error: detail });
      }
    },
  );

  app.put(
    "/api/district/sso",
    { schema: updateDistrictSsoSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      const tid = req.tenantId;
      const body = req.body as any;
      const { encryptSsoConfig, IDP_PRESETS } = await import("@aivo/sso");

      const [existing] = await db
        .select()
        .from(districtSettings)
        .where(eq(districtSettings.tenantId, tid))
        .limit(1);
      const prior = (existing?.ssoConfig || {}) as any;

      // Apply preset defaults first, then overlay the user's input so they
      // can still customize.
      const preset = IDP_PRESETS[body.preset as string] || {};
      const merged: any = {
        enabled: !!body.enabled,
        idpLabel: body.idpLabel || preset.idpLabel,
        emailDomains: Array.isArray(body.emailDomains) ? body.emailDomains : [],
        requireSso: !!body.requireSso,
        entryPoint: body.entryPoint || prior.entryPoint,
        logoutUrl: body.logoutUrl || prior.logoutUrl,
        issuer: body.issuer || prior.issuer,
        identifierFormat:
          body.identifierFormat || preset.identifierFormat || prior.identifierFormat,
        emailAttribute: body.emailAttribute || preset.emailAttribute || prior.emailAttribute,
        nameAttribute: body.nameAttribute || preset.nameAttribute || prior.nameAttribute,
        roleAttribute: body.roleAttribute || preset.roleAttribute || prior.roleAttribute,
        defaultRole: body.defaultRole || prior.defaultRole || "TEACHER",
        roleMap: body.roleMap || prior.roleMap || {},
      };
      // Only re-encrypt cert/key if the user actually supplied new plaintext.
      const decryptedInput: any = { ...merged };
      if (typeof body.idpCert === "string" && body.idpCert.trim()) {
        decryptedInput.idpCert = body.idpCert.trim();
      }
      if (typeof body.spPrivateKey === "string" && body.spPrivateKey.trim()) {
        decryptedInput.spPrivateKey = body.spPrivateKey.trim();
      }
      const encrypted = encryptSsoConfig(decryptedInput);
      // Preserve existing envelopes when the user didn't supply replacements.
      if (!encrypted.idpCertEnvelope && prior.idpCertEnvelope)
        encrypted.idpCertEnvelope = prior.idpCertEnvelope;
      if (!encrypted.spPrivateKeyEnvelope && prior.spPrivateKeyEnvelope)
        encrypted.spPrivateKeyEnvelope = prior.spPrivateKeyEnvelope;

      if (encrypted.enabled && !encrypted.entryPoint) {
        return reply.status(400).send({ error: "entryPoint is required to enable SSO" });
      }
      if (encrypted.enabled && !encrypted.idpCertEnvelope) {
        return reply
          .status(400)
          .send({ error: "IdP signing certificate is required to enable SSO" });
      }

      // ── Sprint B1: OIDC relying-party section ─────────────────────────
      // Lives under sso_config.oidc; consumed by routes/oidc-rp.ts. The
      // client secret is encrypted at rest like the SAML cert/key; an
      // omitted secret preserves the stored envelope.
      const priorOidc = (prior.oidc || {}) as any;
      let nextOidc: any = priorOidc;
      if (body.oidc !== undefined) {
        const o = body.oidc || {};
        const { encryptOidcRpConfig } = await import("../services/oidc-rp.js");
        nextOidc = encryptOidcRpConfig({
          enabled: !!o.enabled,
          idpLabel: o.idpLabel ?? priorOidc.idpLabel,
          issuer: o.issuer ?? priorOidc.issuer,
          discoveryUrl: o.discoveryUrl ?? priorOidc.discoveryUrl,
          clientId: o.clientId ?? priorOidc.clientId,
          scopes: Array.isArray(o.scopes) ? o.scopes : priorOidc.scopes,
          emailClaim: o.emailClaim ?? priorOidc.emailClaim,
          nameClaim: o.nameClaim ?? priorOidc.nameClaim,
          roleClaim: o.roleClaim ?? priorOidc.roleClaim,
          roleMap: o.roleMap ?? priorOidc.roleMap,
          defaultRole: o.defaultRole ?? priorOidc.defaultRole,
          emailDomains: Array.isArray(o.emailDomains)
            ? o.emailDomains
            : priorOidc.emailDomains,
          clientSecret: typeof o.clientSecret === "string" ? o.clientSecret : undefined,
        });
        if (!nextOidc.clientSecretEnvelope && priorOidc.clientSecretEnvelope) {
          nextOidc.clientSecretEnvelope = priorOidc.clientSecretEnvelope;
        }
        if (nextOidc.enabled && (!nextOidc.issuer || !nextOidc.clientId)) {
          return reply
            .status(400)
            .send({ error: "issuer and clientId are required to enable OIDC SSO" });
        }
      }
      if (nextOidc && Object.keys(nextOidc).length > 0) {
        (encrypted as any).oidc = nextOidc;
      }

      // Packet A7: routes/org-sso.ts owns sso_config.org (verified domains,
      // enforcement state, mappings, break-glass). This PUT rebuilds the
      // config from named fields, so carry the org sub-object forward —
      // dropping it would silently disable an enforced tenant (fail-open).
      if (prior.org !== undefined) {
        (encrypted as any).org = prior.org;
      }

      const updates: any = { ssoConfig: encrypted, updatedAt: new Date() };
      let result;
      if (existing) {
        [result] = await db
          .update(districtSettings)
          .set(updates)
          .where(eq(districtSettings.tenantId, tid))
          .returning();
      } else {
        [result] = await db
          .insert(districtSettings)
          .values({ tenantId: tid, ...updates })
          .returning();
      }
      await logActivity(
        db,
        tid,
        "sso.updated",
        req.user.sub,
        req.user.name || req.user.email,
        "sso_config",
        tid,
        { enabled: encrypted.enabled, requireSso: encrypted.requireSso },
      );
      const { idpCertEnvelope: _a, spPrivateKeyEnvelope: _b, ...safe } = encrypted;
      void _a;
      void _b;
      return {
        ok: true,
        config: {
          ...safe,
          idpCertSet: !!encrypted.idpCertEnvelope,
          spPrivateKeySet: !!encrypted.spPrivateKeyEnvelope,
        },
      };
    },
  );

  app.get(
    "/api/district/activity",
    { schema: getDistrictActivitySchema, preHandler: requireDistrictAdmin },
    failClosedRead("district.activity", async (req: any, reply: any) => {
      const readAt = new Date();
      const {
        page: pageStr,
        pageSize: pageSizeStr,
        limit: limitStr,
        action,
        resourceType,
        actorId,
        q,
        from,
        to,
        cursor,
      } = req.query as any;
      const page = safePage(pageStr);
      // `limit` is the cursor-style alias of `pageSize` (1–100).
      const pageSize = safePageSize(limitStr ?? pageSizeStr, 30);

      // Typed validation for the C7 filters (the legacy ones keep their
      // lenient behaviour: an unparsable from/to is ignored, as before).
      const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (actorId !== undefined && actorId !== "" && !UUID_RE.test(String(actorId))) {
        return reply.status(422).send({ error: "validation", code: "invalid_actor_id" });
      }
      let after: { createdAt: Date; id: string } | null = null;
      if (cursor !== undefined && cursor !== "") {
        after = decodeKeysetCursor(String(cursor));
        if (!after) return reply.status(422).send({ error: "validation", code: "invalid_cursor" });
      }

      const conditions: any[] = [eq(districtActivityLog.tenantId, req.tenantId)];
      if (action) conditions.push(eq(districtActivityLog.action, action));
      if (resourceType) conditions.push(eq(districtActivityLog.resourceType, resourceType));
      if (actorId) conditions.push(eq(districtActivityLog.actorId, actorId));
      // Sprint B4 — free-text + date-range filters for the district audit
      // table (same query the export honors, so preview === download).
      if (q) {
        const needle = `%${q}%`;
        conditions.push(
          or(
            ilike(districtActivityLog.action, needle),
            ilike(districtActivityLog.actorName, needle),
            ilike(districtActivityLog.resourceType, needle),
            sql`${districtActivityLog.details}::text ILIKE ${needle}`,
          ),
        );
      }
      if (from) {
        const d = new Date(from);
        if (!isNaN(d.getTime())) conditions.push(gte(districtActivityLog.createdAt, d));
      }
      if (to) {
        const d = new Date(to);
        if (!isNaN(d.getTime())) conditions.push(lte(districtActivityLog.createdAt, d));
      }

      const where = conditions.length === 1 ? conditions[0] : and(...conditions);
      // Keyset (created_at, id), newest first, compared at millisecond
      // precision so a JS-Date cursor can neither skip nor repeat rows
      // whose stored value carries microseconds (same rule as B2).
      const createdMs = sql`date_trunc('milliseconds', ${districtActivityLog.createdAt})`;
      const pageWhere = after
        ? and(
            where,
            sql`(${createdMs} < (${after.createdAt.toISOString()}::timestamptz AT TIME ZONE 'UTC')
              OR (${createdMs} = (${after.createdAt.toISOString()}::timestamptz AT TIME ZONE 'UTC')
                  AND ${districtActivityLog.id} < ${after.id}::uuid))`,
          )
        : where;

      const [totalRow] = await db.select({ count: count() }).from(districtActivityLog).where(where);
      const probe = await db
        .select()
        .from(districtActivityLog)
        .where(pageWhere)
        .orderBy(sql`${createdMs} DESC`, desc(districtActivityLog.id))
        .limit(pageSize + 1)
        .offset(after ? 0 : (page - 1) * pageSize);
      const hasMore = probe.length > pageSize;
      const rows = hasMore ? probe.slice(0, pageSize) : probe;

      // C7: the actor as `{ id, displayName }`. The stored actorName is used
      // only when it is a real label; otherwise users.name/email; otherwise
      // null — never the id.
      const actorIds = [...new Set(rows.map((r: any) => r.actorId).filter(Boolean))] as string[];
      const actorNames = await resolvePrincipalDisplayNames(db, actorIds);
      const activities = rows.map((r: any) => ({
        ...r,
        actor: r.actorId
          ? {
              id: r.actorId,
              displayName: personLabel(r.actorName, r.actorId) ?? actorNames.get(r.actorId) ?? null,
            }
          : null,
      }));

      // Sensitive-read audit (Inc 40a). Activity log exposes actor
      // names and resource ids. Counts + filter values only.
      await auditDistrictRead(db, "district_activity_view", req, {
        type: "district",
        id: req.tenantId,
      }, {
        page,
        pageSize,
        total: Number(totalRow.count),
        rowsReturned: (rows as unknown[]).length,
        filterQ: typeof (req.query as any)?.q === "string" && (req.query as any).q ? true : false,
      });

      const total = Number(totalRow.count);
      const last = rows[rows.length - 1] as any;
      return {
        activities,
        total,
        page,
        pageSize,
        nextCursor: hasMore && last ? encodeKeysetCursor({ createdAt: last.createdAt, id: last.id }) : null,
        filters: {
          q: q || null,
          action: action || null,
          resourceType: resourceType || null,
          actorId: actorId || null,
          from: from || null,
          to: to || null,
        },
        ...listReadMeta(total, {
          filtered: Boolean(q || action || resourceType || actorId || from || to),
          readAt,
        }),
      };
    }),
  );

  // C7: activity filter options — the distinct actions and resource types
  // this district's activity log actually contains, so the console's
  // filters never offer a value with no rows or miss one that exists.
  app.get(
    "/api/district/activity/facets",
    { preHandler: requireDistrictAdmin },
    failClosedRead("district.activity.facets", async (req: any) => {
      const readAt = new Date();
      const tid = req.tenantId;
      const [actions, resourceTypes] = await Promise.all([
        db
          .select({ value: districtActivityLog.action, count: count() })
          .from(districtActivityLog)
          .where(eq(districtActivityLog.tenantId, tid))
          .groupBy(districtActivityLog.action)
          .orderBy(asc(districtActivityLog.action)),
        db
          .select({ value: districtActivityLog.resourceType, count: count() })
          .from(districtActivityLog)
          .where(and(eq(districtActivityLog.tenantId, tid), isNotNull(districtActivityLog.resourceType)))
          .groupBy(districtActivityLog.resourceType)
          .orderBy(asc(districtActivityLog.resourceType)),
      ]);
      const toOpts = (rs: Array<{ value: string | null; count: number }>) =>
        rs.filter((r) => r.value).map((r) => ({ value: r.value as string, count: Number(r.count) }));
      const a = toOpts(actions);
      return {
        actions: a,
        resourceTypes: toOpts(resourceTypes),
        ...listReadMeta(a.length, { readAt }),
        sourceAsOf: readAt.toISOString(),
      };
    }),
  );

  app.get(
    "/api/district/analytics/cohorts",
    { schema: getDistrictAnalyticsCohortsSchema, preHandler: requireDistrictAdmin },
    async (req: any) => {
      const tid = req.tenantId;
      const flCounts = await db
        .select({
          level: learners.functioningLevel,
          count: count(),
        })
        .from(learners)
        .where(districtLearner(tid))
        .groupBy(learners.functioningLevel);

      const [totalRow] = await db
        .select({ count: count() })
        .from(learners)
        .where(districtLearner(tid));
      const total = Number(totalRow.count) || 1;

      const [tenantRow] = await db
        .select({ type: tenants.type })
        .from(tenants)
        .where(eq(tenants.id, tid))
        .limit(1);
      const callerRole = String(req.user?.role ?? "").toUpperCase();
      const isSponsor =
        isSponsorOrgTenantType(tenantRow?.type) ||
        callerRole === "FOUNDATION_ADMIN" ||
        callerRole === "NONPROFIT_ADMIN";

      const MIN_COHORT_CELL_SIZE = 5;
      const totalCount = Number(totalRow.count);
      const suppressTotal = isSponsor && totalCount > 0 && totalCount < MIN_COHORT_CELL_SIZE;
      return {
        cohorts: flCounts.map((c: any) => {
          const n = Number(c.count);
          const smallCell = n > 0 && n < MIN_COHORT_CELL_SIZE;
          const suppressed = isSponsor && smallCell;
          return {
            level: c.level,
            count: suppressed ? null : n,
            pct: suppressed ? null : Math.round((n / total) * 100),
            smallCell,
            suppressed,
            suppressionReason: smallCell ? "below_min_cell_size" : null,
          };
        }),
        total: suppressTotal ? null : totalCount,
        suppressed: suppressTotal,
        minCellSize: MIN_COHORT_CELL_SIZE,
        metricDefinition: {
          version: "district-cohorts.v2",
          unit: "learners",
          denominator: "district_active_learners",
          minCellSize: MIN_COHORT_CELL_SIZE,
        },
      };
    },
  );

  app.get(
    "/api/district/analytics/engagement",
    { schema: getDistrictAnalyticsEngagementSchema, preHandler: requireDistrictAdmin },
    async (req: any) => {
      const tid = req.tenantId;
      // Real engagement over a 30-day window from lesson sessions (tenant-scoped).
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const [learnerCount] = await db
        .select({ count: count() })
        .from(learners)
        .where(districtLearner(tid));
      const sessionRows = await db
        .select({
          learnerId: lessonSessions.learnerId,
          status: lessonSessions.status,
          durationSeconds: lessonSessions.durationSeconds,
        })
        .from(lessonSessions)
        .where(and(eq(lessonSessions.tenantId, tid), gte(lessonSessions.startedAt, since)));

      const active = new Set<string>();
      let completed = 0;
      let total = 0;
      let durSum = 0;
      let durCount = 0;
      for (const s of sessionRows as Array<{
        learnerId: string;
        status: string | null;
        durationSeconds: number | null;
      }>) {
        active.add(s.learnerId);
        total += 1;
        if (s.status === "COMPLETED") completed += 1;
        if (s.durationSeconds && s.durationSeconds > 0) {
          durSum += s.durationSeconds;
          durCount += 1;
        }
      }

      return {
        totalLearners: learnerCount.count,
        activeLearners: active.size,
        avgSessionDuration: durCount > 0 ? Math.round(durSum / durCount) : 0,
        completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
        windowDays: 30,
      };
    },
  );

  app.get(
    "/api/district/analytics/mastery",
    { schema: getDistrictAnalyticsMasterySchema, preHandler: requireDistrictAdmin },
    async (req: any) => {
      const tid = req.tenantId;
      // Real mastery roll-up over completed sessions that recorded post-session
      // mastery in the last MASTERY_WINDOW_DAYS, joined to learner grade/school.
      const since = new Date(Date.now() - MASTERY_WINDOW_DAYS * 24 * 60 * 60 * 1000);
      const rows = await db
        .select({
          learnerId: lessonSessions.learnerId,
          subject: lessonSessions.subject,
          masteryAfter: lessonSessions.masteryAfter,
          gradeLevel: learners.gradeLevel,
          schoolId: learners.schoolId,
          schoolName: schools.name,
        })
        .from(lessonSessions)
        .innerJoin(learners, eq(lessonSessions.learnerId, learners.id))
        .leftJoin(schools, eq(learners.schoolId, schools.id))
        .where(
          and(
            eq(lessonSessions.tenantId, tid),
            eq(lessonSessions.status, "COMPLETED"),
            gte(lessonSessions.completedAt, since),
          ),
        );

      const rollup = aggregateMastery(rows as any);
      return {
        bySubject: rollup.bySubject,
        byGrade: rollup.byGrade,
        bySchool: rollup.bySchool,
        windowDays: MASTERY_WINDOW_DAYS,
        totalSessions: rollup.totalSessions,
        totalLearners: rollup.totalLearners ?? 0,
        metricDefinition: {
          version: "district-mastery.v2",
          primaryWeighting: "session_weighted",
          includesLearnerWeighted: true,
          unit: "percent_0_100",
          windowDays: MASTERY_WINDOW_DAYS,
        },
      };
    },
  );

  app.get(
    "/api/district/iep/summary",
    { schema: getDistrictIepSummarySchema, preHandler: requireDistrictAdmin },
    async (req: any) => {
      const tid = req.tenantId;
      const [activeCount] = await db
        .select({ count: count() })
        .from(iepRecords)
        .innerJoin(learners, eq(iepRecords.learnerId, learners.id))
        .where(and(districtLearner(tid), eq(iepRecords.status, "active")));

      const today = new Date().toISOString().split("T")[0];
      const thirtyDays = new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0];

      const [dueCount] = await db
        .select({ count: count() })
        .from(iepRecords)
        .innerJoin(learners, eq(iepRecords.learnerId, learners.id))
        .where(
          and(
            districtLearner(tid),
            eq(iepRecords.status, "active"),
            sql`${iepRecords.reviewDate} <= ${thirtyDays}`,
            sql`${iepRecords.reviewDate} >= ${today}`,
          ),
        );

      const [overdueCount] = await db
        .select({ count: count() })
        .from(iepRecords)
        .innerJoin(learners, eq(iepRecords.learnerId, learners.id))
        .where(
          and(
            districtLearner(tid),
            eq(iepRecords.status, "active"),
            sql`${iepRecords.reviewDate} < ${today}`,
          ),
        );

      const [evalInProgressCount] = await db
        .select({ count: count() })
        .from(iepEvaluations)
        .innerJoin(learners, eq(iepEvaluations.learnerId, learners.id))
        .where(
          and(
            districtLearner(tid),
            or(eq(iepEvaluations.status, "draft"), eq(iepEvaluations.status, "submitted")),
          ),
        );

      // Authored IEP drafts (Phase B) — counts both `draft` and `in_review`
      // lifecycle states because both are still being prepared by the team.
      const [draftCount] = await db
        .select({ count: count() })
        .from(iepProfiles)
        .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
        .where(
          and(
            districtLearner(tid),
            eq(iepProfiles.source, "authored"),
            or(
              eq(iepProfiles.lifecycleState, "draft"),
              eq(iepProfiles.lifecycleState, "in_review"),
            ),
          ),
        );

      // Phase C — IEPs sitting in `in_review` are awaiting one or more
      // signatures and surface as a separate tile so case managers know
      // when to nudge signers.
      const [awaitingSignatures] = await db
        .select({ count: count() })
        .from(iepProfiles)
        .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
        .where(
          and(
            districtLearner(tid),
            eq(iepProfiles.source, "authored"),
            eq(iepProfiles.lifecycleState, "in_review"),
          ),
        );

      // Finalised this calendar month — uses updatedAt as the finalisation
      // timestamp because lifecycle flips to `finalised` when the last
      // required signer signs.
      const monthStart = new Date();
      monthStart.setUTCDate(1);
      monthStart.setUTCHours(0, 0, 0, 0);
      const [finalisedThisMonth] = await db
        .select({ count: count() })
        .from(iepProfiles)
        .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
        .where(
          and(
            districtLearner(tid),
            eq(iepProfiles.source, "authored"),
            eq(iepProfiles.lifecycleState, "finalised"),
            sql`${iepProfiles.updatedAt} >= ${monthStart.toISOString()}`,
          ),
        );

      // Phase D — count of recent parent-visible items (notes/sent reports/
      // proposed amendments) across the tenant's finalised IEPs in the last
      // 14 days. Backed by an internal endpoint on assessment-svc so the
      // counter respects the same visibility rules as the parent timeline.
      let unreadParentUpdates = 0;
      try {
        const INTERNAL_KEY = process.env.INTERNAL_SERVICE_KEY || DEV_INTERNAL_KEY;
        const r = await fetch(
          `${ASSESSMENT_SVC_URL}/api/iep/internal/unread-parent-updates?tenantId=${tid}`,
          {
            headers: { "x-internal-key": INTERNAL_KEY },
          },
        );
        if (r.ok) {
          const j = (await r.json()) as { count?: number };
          unreadParentUpdates = Number(j.count || 0);
        }
      } catch {
        /* best-effort */
      }

      return {
        active: activeCount.count,
        // Phase D contract field — number of active IEPs whose annual
        // review date falls within the next 30 days. `dueForReview` is
        // kept for back-compat with the existing district IEP page.
        reviewsDueIn30Days: dueCount.count,
        dueForReview: dueCount.count,
        overdue: overdueCount.count,
        evaluationsInProgress: evalInProgressCount?.count ?? 0,
        drafts: draftCount?.count ?? 0,
        awaitingSignatures: awaitingSignatures?.count ?? 0,
        finalisedThisMonth: finalisedThisMonth?.count ?? 0,
        unreadParentUpdates,
      };
    },
  );

  app.get(
    "/api/district/iep/evaluations-in-progress",
    { schema: getDistrictIepEvaluationsInProgressSchema, preHandler: requireDistrictAdmin },
    async (req: any) => {
      const tid = req.tenantId;
      const rows = await db
        .select({
          id: iepEvaluations.id,
          status: iepEvaluations.status,
          createdAt: iepEvaluations.createdAt,
          submittedAt: iepEvaluations.submittedAt,
          learnerId: learners.id,
          learnerName: learners.name,
          gradeLevel: learners.gradeLevel,
        })
        .from(iepEvaluations)
        .innerJoin(learners, eq(iepEvaluations.learnerId, learners.id))
        .where(
          and(
            districtLearner(tid),
            or(eq(iepEvaluations.status, "draft"), eq(iepEvaluations.status, "submitted")),
          ),
        )
        .orderBy(desc(iepEvaluations.updatedAt))
        .limit(10);
      return { evaluations: rows };
    },
  );

  app.get(
    "/api/district/iep/learners",
    { schema: getDistrictIepLearnersSchema, preHandler: requireDistrictAdmin },
    async (req: any) => {
      const tid = req.tenantId;
      const rows = await db
        .select({
          iepId: iepRecords.id,
          status: iepRecords.status,
          startDate: iepRecords.startDate,
          reviewDate: iepRecords.reviewDate,
          disabilityCategory: iepRecords.disabilityCategory,
          placement: iepRecords.placement,
          goals: iepRecords.goals,
          learnerId: learners.id,
          learnerName: learners.name,
          gradeLevel: learners.gradeLevel,
          functioningLevel: learners.functioningLevel,
        })
        .from(iepRecords)
        .innerJoin(learners, eq(iepRecords.learnerId, learners.id))
        .where(districtLearner(tid))
        .orderBy(asc(iepRecords.reviewDate));

      return { iepLearners: rows };
    },
  );

  app.get(
    "/api/district/interventions",
    { schema: getDistrictInterventionsSchema, preHandler: requireDistrictAdmin },
    async (req: any) => {
      const tid = req.tenantId;
      const { status: filterStatus } = req.query as any;

      const conditions: any[] = [districtLearner(tid)];
      if (filterStatus) conditions.push(eq(interventions.status, filterStatus));

      const rows = await db
        .select({
          id: interventions.id,
          type: interventions.type,
          tier: interventions.tier,
          description: interventions.description,
          startDate: interventions.startDate,
          endDate: interventions.endDate,
          status: interventions.status,
          progressNotes: interventions.progressNotes,
          createdAt: interventions.createdAt,
          learnerId: learners.id,
          learnerName: learners.name,
        })
        .from(interventions)
        .innerJoin(learners, eq(interventions.learnerId, learners.id))
        .where(conditions.length === 1 ? conditions[0] : and(...conditions))
        .orderBy(desc(interventions.createdAt));

      return { interventions: rows };
    },
  );

  app.post(
    "/api/district/iep",
    { schema: districtIepSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      // FIRST LINE (docs/iep-platform/DATA_MIGRATION_PLAN.md §Pipeline step
      // 7): once this tenant has cut over, identity-svc's legacy iep_records
      // writer is retired in favor of the canonical migration/import
      // framework — before any read, validation, or insert below runs.
      try {
        await assertLegacyIepWritesAllowed(db, req.tenantId, "POST /api/iep/migration/runs");
      } catch (err) {
        if (err instanceof IepCanonicalCutoverError) {
          return reply.status(410).send({
            error: "iep-legacy-write-retired",
            canonical: err.canonical,
            detail: "This tenant has cut over to the canonical IEP service.",
          });
        }
        throw err;
      }
      const body = req.body as any;
      if (!body.learnerId || !body.startDate || !body.reviewDate) {
        return reply
          .status(400)
          .send({ error: "learnerId, startDate, and reviewDate are required" });
      }
      const [learner] = await db
        .select()
        .from(learners)
        .where(and(eq(learners.id, body.learnerId), districtLearner(req.tenantId)))
        .limit(1);
      if (!learner) return sendDistrictLearnerMiss(db, req, reply, body.learnerId);

      const [iep] = await db
        .insert(iepRecords)
        .values({
          learnerId: body.learnerId,
          startDate: body.startDate,
          reviewDate: body.reviewDate,
          expiryDate: body.expiryDate,
          caseManagerId: body.caseManagerId,
          disabilityCategory: body.disabilityCategory,
          placement: body.placement,
          accommodations: body.accommodations || [],
          goals: body.goals || [],
          services: body.services || [],
        })
        .returning();

      await logActivity(
        db,
        req.tenantId,
        "iep.created",
        req.user.sub,
        req.user.name || req.user.email,
        "iep",
        iep.id,
        { learnerName: learner.name },
      );
      return { iep };
    },
  );

  app.post(
    "/api/district/interventions",
    { schema: districtInterventionsSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      const body = req.body as any;
      if (!body.learnerId || !body.type || !body.startDate) {
        return reply.status(400).send({ error: "learnerId, type, and startDate are required" });
      }
      const [learner] = await db
        .select()
        .from(learners)
        .where(and(eq(learners.id, body.learnerId), districtLearner(req.tenantId)))
        .limit(1);
      if (!learner) return sendDistrictLearnerMiss(db, req, reply, body.learnerId);

      const [intervention] = await db
        .insert(interventions)
        .values({
          learnerId: body.learnerId,
          type: body.type,
          tier: body.tier || 2,
          description: body.description,
          startDate: body.startDate,
          assignedBy: req.user.sub,
        })
        .returning();

      await logActivity(
        db,
        req.tenantId,
        "intervention.created",
        req.user.sub,
        req.user.name || req.user.email,
        "intervention",
        intervention.id,
        { learnerName: learner.name },
      );
      return { intervention };
    },
  );

  // ────────────────────────────────────────────────────────────────────
  // Sprint 9 — branding + seat self-service + activity export
  // ────────────────────────────────────────────────────────────────────

  // Logo upload. We accept a base64 data URL in JSON instead of multipart
  // because we deliberately don't pull in @fastify/multipart for one
  // small endpoint, and because logos are stored inline (no S3) anyway.
  // Validation enforces PNG/SVG, ≤200KB, and ≥512×128 pixels.
  app.post(
    "/api/district/settings/branding/logo",
    { schema: districtSettingsBrandingLogoSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      const { dataUrl } = (req.body || {}) as { dataUrl?: string };
      if (!dataUrl) return reply.status(400).send({ error: "dataUrl is required" });
      const check = parseLogoDataUrl(dataUrl);
      if (!check.ok) return reply.status(400).send({ error: check.error });

      const tid = req.tenantId;
      const [existing] = await db
        .select()
        .from(districtSettings)
        .where(eq(districtSettings.tenantId, tid))
        .limit(1);
      const branding = {
        ...((existing?.branding as any) || {}),
        logoUrl: dataUrl,
        logoMime: check.mime,
        logoBytes: check.bytes,
      };
      const updates: any = { branding, updatedAt: new Date() };
      let result;
      if (existing) {
        [result] = await db
          .update(districtSettings)
          .set(updates)
          .where(eq(districtSettings.tenantId, tid))
          .returning();
      } else {
        [result] = await db
          .insert(districtSettings)
          .values({ tenantId: tid, ...updates })
          .returning();
      }
      await logActivity(
        db,
        tid,
        "branding.logo.updated",
        req.user.sub,
        req.user.name || req.user.email,
        "settings",
        tid,
        { mime: check.mime, bytes: check.bytes, width: check.width, height: check.height },
      );
      return { ok: true, branding: result.branding };
    },
  );

  // Seat self-service — district admin asks billing for more seats. The
  // request row is the source of truth; comms-svc just notifies billing.
  app.post(
    "/api/district/seats/request",
    { schema: districtSeatsRequestSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      const body = (req.body || {}) as { requestedSeats?: number; justification?: string };
      const requested = Number(body.requestedSeats);
      if (!Number.isInteger(requested) || requested < 1 || requested > 100000) {
        return reply
          .status(400)
          .send({ error: "requestedSeats must be an integer between 1 and 100000" });
      }
      const tid = req.tenantId;
      const [[tenant], [poolRow]] = await Promise.all([
        db.select().from(tenants).where(eq(tenants.id, tid)).limit(1),
        db.select().from(seatPools).where(eq(seatPools.tenantId, tid)).limit(1),
      ]);
      const limits = (tenant?.settings as any)?.subscription?.limits || {};
      // J1.1: Compare against the authoritative seat_pools.total (never staff limits.users).
      const currentSeats = poolRow
        ? Number(poolRow.total ?? 0)
        : Number(tenant?.seatLimit ?? limits.learners ?? 0);
      if (requested <= currentSeats) {
        return reply.status(400).send({
          error: `Requested seats (${requested}) must exceed current pool capacity (${currentSeats})`,
        });
      }
      const [row] = await db
        .insert(seatRequests)
        .values({
          tenantId: tid,
          requestedBy: req.user.sub,
          currentSeats,
          requestedSeats: requested,
          justification: (body.justification || "").slice(0, 2000) || null,
        })
        .returning();

      await logActivity(
        db,
        tid,
        "seats.requested",
        req.user.sub,
        req.user.name || req.user.email,
        "seat_request",
        row.id,
        { currentSeats, requestedSeats: requested },
      );

      // Best-effort billing notification — never block the request on a
      // downstream comms outage. Calls the dedicated billing-alert
      // internal endpoint with the shared internal key.
      const internalKey = process.env.INTERNAL_SERVICE_KEY || DEV_INTERNAL_KEY;
      try {
        const r = await fetch(`${COMMS_SVC_URL}/api/comms/internal/billing-alert`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-internal-key": internalKey },
          body: JSON.stringify({
            kind: "seat_request",
            tenantId: tid,
            tenantName: tenant?.name,
            currentSeats,
            requestedSeats: requested,
            requesterEmail: req.user.email,
            justification: body.justification,
            requestId: row.id,
          }),
          signal: AbortSignal.timeout(2500),
        });
        if (!r.ok)
          identityRouteLog.logger.warn(
            { status: r.status, requestId: row.id },
            "seat-request billing-alert non-2xx",
          );
      } catch (e) {
        identityRouteLog.logger.warn({ e, requestId: row.id }, "seat-request billing-alert failed");
      }

      return { ok: true, request: row };
    },
  );

  // Roster CSV — current seat usage vs contracted limits, suitable for
  // download from the usage dashboard.
  app.get(
    "/api/district/roster.csv",
    { schema: getDistrictRosterCsvSchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      const tid = req.tenantId;
      const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tid)).limit(1);
      const limits = (tenant?.settings as any)?.subscription?.limits || {};

      const [userCount] = await db
        .select({ count: count() })
        .from(users)
        .where(and(eq(users.tenantId, tid), isNull(users.deactivatedAt)));
      const [learnerCount] = await db
        .select({ count: count() })
        .from(learners)
        .where(districtLearner(tid));
      const [teacherCount] = await db
        .select({ count: count() })
        .from(users)
        .where(
          and(
            eq(users.tenantId, tid),
            eq(users.role, "TEACHER" as any),
            isNull(users.deactivatedAt),
          ),
        );
      const [schoolCount] = await db
        .select({ count: count() })
        .from(schools)
        .where(eq(schools.tenantId, tid));

      const rows: Array<[string, number | string, number | string]> = [
        ["resource", "used", "contracted"],
        ["users", userCount.count, limits.users ?? ""],
        ["learners", learnerCount.count, limits.learners ?? ""],
        ["teachers", teacherCount.count, limits.teachers ?? ""],
        ["schools", schoolCount.count, limits.schools ?? ""],
      ];
      const csv = rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
      reply.header("content-type", "text/csv; charset=utf-8");
      reply.header("content-disposition", `attachment; filename="roster-${tid}.csv"`);
      return csv;
    },
  );

  // Activity export — gated by step-up `data:export` and writes a
  // DATA_EXPORT row to admin_audit_log so the platform team can prove
  // who pulled which slice of activity history. Supports `csv` or
  // `json` (NDJSON) formats and an optional date range.
  const exportStepUp = requireStepUp("data:export");
  app.get(
    "/api/district/activity/export",
    { schema: getDistrictActivityExportSchema, preHandler: exportStepUp },
    async (req: any, reply: any) => {
      const tid = req.tenantId;
      const { from, to, format, action } = (req.query as any) || {};
      const fmt: "csv" | "json" = format === "json" ? "json" : "csv";
      const conds: any[] = [eq(districtActivityLog.tenantId, tid)];
      if (action) conds.push(eq(districtActivityLog.action, action));
      let fromDate: Date | undefined;
      let toDate: Date | undefined;
      if (from) {
        const d = new Date(from);
        if (!isNaN(d.getTime())) {
          fromDate = d;
          conds.push(gte(districtActivityLog.createdAt, d));
        }
      }
      if (to) {
        const d = new Date(to);
        if (!isNaN(d.getTime())) {
          toDate = d;
          conds.push(lte(districtActivityLog.createdAt, d));
        }
      }
      void between;

      const where = conds.length === 1 ? conds[0] : and(...conds);
      const rows = await db
        .select()
        .from(districtActivityLog)
        .where(where)
        .orderBy(asc(districtActivityLog.createdAt))
        .limit(50000);

      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        tenantId: tid,
        action: "DATA_EXPORT",
        actorId: req.user.sub,
        actorEmail: req.user.email || "unknown",
        actorRole: req.user.role || "DISTRICT_ADMIN",
        onBehalfOfId: null,
        resourceType: "district_activity_log",
        resourceId: tid,
        details: {
          rows: rows.length,
          format: fmt,
          from: fromDate?.toISOString() || null,
          to: toDate?.toISOString() || null,
        },
        ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
        userAgent: req.headers["user-agent"] || null,
      });
      await logActivity(
        db,
        tid,
        "activity.exported",
        req.user.sub,
        req.user.name || req.user.email,
        "district_activity_log",
        tid,
        { rows: rows.length, format: fmt },
      );

      if (fmt === "json") {
        reply.header("content-type", "application/x-ndjson; charset=utf-8");
        reply.header("content-disposition", `attachment; filename="activity-${tid}.ndjson"`);
        return rows.map((r: any) => JSON.stringify(r)).join("\n") + "\n";
      }
      const headers = [
        "createdAt",
        "action",
        "actorId",
        "actorName",
        "resourceType",
        "resourceId",
        "details",
      ];
      const lines = [headers.join(",")];
      for (const r of rows as any[]) {
        lines.push(
          [
            r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
            r.action,
            r.actorId,
            r.actorName ?? "",
            r.resourceType,
            r.resourceId ?? "",
            r.details ? JSON.stringify(r.details) : "",
          ]
            .map(csvCell)
            .join(","),
        );
      }
      reply.header("content-type", "text/csv; charset=utf-8");
      reply.header("content-disposition", `attachment; filename="activity-${tid}.csv"`);
      return lines.join("\n") + "\n";
    },
  );

  // Sprint B4 — district-facing hash-chain verification. Recomputes the
  // district_activity_log chain over the requested date range server-side
  // and returns ONLY integrity metadata (the chain is global across
  // tenants, so row contents never leave the server — a district learns
  // whether the ledger its rows live in is intact, not other tenants'
  // data). The slice is anchored against the stored hash of the row
  // immediately preceding the range.
  app.get(
    "/api/district/activity/verify",
    { schema: getDistrictActivityVerifySchema, preHandler: requireDistrictAdmin },
    async (req: any, reply: any) => {
      const { from, to } = (req.query as any) || {};
      let fromDate: Date | undefined;
      let toDate: Date | undefined;
      if (from) {
        const d = new Date(from);
        if (isNaN(d.getTime())) return reply.status(400).send({ error: "Invalid from date" });
        fromDate = d;
      }
      if (to) {
        const d = new Date(to);
        if (isNaN(d.getTime())) return reply.status(400).send({ error: "Invalid to date" });
        toDate = d;
      }
      const result = await verifyAuditChainRange(db, "district_activity_log", {
        from: fromDate,
        to: toDate,
      });
      return {
        intact: result.intact,
        checkedRows: result.checkedRows,
        skippedLegacyRows: result.skippedLegacyRows,
        firstSeq: result.firstSeq,
        lastSeq: result.lastSeq,
        brokenAtSeq: result.brokenAtSeq,
        anchored: result.anchored,
        from: fromDate?.toISOString() ?? null,
        to: toDate?.toISOString() ?? null,
      };
    },
  );

  // Seat-request list (so the dashboard can show pending requests).
  app.get(
    "/api/district/seats/requests",
    { schema: getDistrictSeatsRequestsSchema, preHandler: requireDistrictAdmin },
    async (req: any) => {
      const rows = await db
        .select()
        .from(seatRequests)
        .where(eq(seatRequests.tenantId, req.tenantId))
        .orderBy(desc(seatRequests.createdAt))
        .limit(50);
      return { requests: rows };
    },
  );
}

function csvCell(v: any): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// PUT /api/district/settings is defined above; palette validation lives
// in `validateBrandingPatch` so the handler and tests share it. Sprint B6:
// primary/secondary go through @aivo/brand's contrast guard — checked
// against the REAL text/surface tokens in both themes, with the specific
// per-check failure messages surfaced to the caller.
export function validateBrandingPatch(branding: any): { ok: boolean; error?: string } {
  if (!branding || typeof branding !== "object") return { ok: true };
  const verdict = evaluateBrandPalette({
    primaryColor: typeof branding.primaryColor === "string" ? branding.primaryColor : null,
    secondaryColor: typeof branding.secondaryColor === "string" ? branding.secondaryColor : null,
  });
  if (!verdict.ok) {
    return { ok: false, error: verdict.failures.map((f) => f.message).join("; ") };
  }
  if (branding.supportEmail !== undefined && typeof branding.supportEmail === "string") {
    if (branding.supportEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(branding.supportEmail)) {
      return { ok: false, error: "supportEmail must be a valid email address" };
    }
  }
  if (
    branding.supportUrl !== undefined &&
    typeof branding.supportUrl === "string" &&
    branding.supportUrl
  ) {
    let parsed: URL;
    try {
      parsed = new URL(branding.supportUrl);
    } catch {
      return { ok: false, error: "supportUrl must be an absolute http(s) URL" };
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { ok: false, error: "supportUrl must use http(s) — no custom schemes" };
    }
    if (branding.supportUrl.length > 512) {
      return { ok: false, error: "supportUrl must be 512 characters or fewer" };
    }
  }
  if (branding.displayName !== undefined && typeof branding.displayName === "string") {
    if (branding.displayName.length > 120) {
      return { ok: false, error: "displayName must be 120 characters or fewer" };
    }
  }
  return { ok: true };
}
