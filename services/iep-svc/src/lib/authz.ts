/**
 * iep-svc authorization: the scope resolver every route calls before it
 * touches a `sped_*` row.
 *
 * Deny-by-default. Tenant ALWAYS comes from the verified JWT
 * (`AuthClaims.tenantId`), never from a request param — a caller cannot
 * widen scope by editing a URL. Every child-level (learner-scoped) denial
 * returns a generic 403 with no content hints (never "learner not found"
 * vs "not authorized" — that distinction itself leaks existence).
 *
 * Relationship-derived authority, layered on top of the platform-wide
 * `resolveLearnerAccess` (guardian / self / ACCEPTED teacher / ACCEPTED
 * therapist / sped_lead / school_admin / district_admin with audited
 * drilldown / platform_admin with audited drilldown) with two IEP-specific
 * relationships this service alone can resolve:
 *   - case_manager / team_member — an ACTIVE, unexpired `sped_team_memberships`
 *     row (family roles on the roster — parent_guardian / eligible_student —
 *     do NOT become staff `team_member`s; they keep their guardian/self
 *     relationship from the base resolver)
 *   - service_provider           — a `sped_service_prescriptions.provider_id`
 *     assignment whose owning VERSION is the plan's ACTIVE version and whose
 *     start/end window contains today (a former, future, expired, or
 *     superseded assignment grants nothing — red-team P0-03)
 *
 * PLATFORM_ADMIN and DISTRICT_ADMIN get operational AGGREGATES only; a
 * child-level (single-learner) read is refused without an explicit, audited
 * `supportReason` drilldown grant (the same convention `resolveLearnerAccess`
 * enforces platform-wide).
 *
 * ACTION-LEVEL authority (who may CREATE a plan, AUTHOR a section, ACTIVATE
 * a version, ACKNOWLEDGE a responsibility, ...) lives in `lib/iep-actions.ts`
 * (`assertIepAction`) — the relationship predicates below are its inputs,
 * and `requireStaffOnLearner` is retained ONLY for genuinely safe staff
 * reads (red-team P0-01).
 */
import { and, eq, isNull } from "drizzle-orm";
import {
  resolveLearnerAccess,
  schoolAdminAssignments,
  schools,
  spedIepVersions,
  spedServicePrescriptions,
  spedTeamMemberships,
  type Database,
  type LearnerAccessDecision,
  type LearnerAccessInput,
} from "@aivo/db";
import { Permission, hasEffectivePermission } from "@aivo/security";
import { canDecideConsent } from "../domain/consent.js";

/** Verified claims — the ONLY source of actor identity/tenant/role. */
export interface AuthClaims {
  sub: string;
  tenantId?: string;
  role?: string;
  /**
   * Explicit permission bag, when the token carries one (delegated-admin
   * grants, wave 3's compliance-pack legal-review gate). `undefined` falls
   * back to the role's static baseline per `@aivo/security`
   * `effectivePermissions` — see `requireComplianceAuthority`.
   */
  permissions?: string[];
}

export type IepRelationship =
  | "self"
  | "guardian"
  | "teacher"
  | "therapist"
  | "case_manager"
  | "team_member"
  | "service_provider"
  | "sped_lead"
  | "school_admin"
  | "district_admin"
  | "platform_support";

/** Staff relationships — everything a `requireStaffOnLearner` call accepts. */
export const STAFF_RELATIONSHIPS: ReadonlySet<IepRelationship> = new Set([
  "teacher",
  "therapist",
  "case_manager",
  "team_member",
  "service_provider",
  "sped_lead",
  "school_admin",
  "district_admin",
  "platform_support",
]);

/**
 * Roster roles that describe the FAMILY side of the team. A guardian or the
 * eligible student rostered on `sped_team_memberships` keeps the guardian /
 * self relationship the base resolver already grants — they never acquire
 * a staff `team_member` relationship (and with it staff-only actions) just
 * by being listed on the roster.
 */
const FAMILY_TEAM_ROLES: ReadonlySet<string> = new Set(["parent_guardian", "eligible_student"]);

export type AuthzDenyReason =
  | "unauthenticated"
  | "invalid_input"
  | "cross_tenant_denied"
  | "learner_not_found"
  | "no_active_relationship"
  | "admin_requires_reason"
  | "not_staff";

/**
 * One ACTIVE, unexpired `sped_team_memberships` row the actor holds on the
 * learner — surfaced so `lib/iep-actions.ts` can honour NAMED capabilities
 * (`canApprove` → notice issuance / progress release / recommendation
 * decisions) beyond the bare relationship.
 */
export interface TeamMembershipGrant {
  planId: string;
  role: string;
  canReview: boolean;
  canApprove: boolean;
  canConsent: boolean;
  signatureRequired: boolean;
  advisory: boolean;
}

export interface AuthzDecision {
  allow: boolean;
  relationship?: IepRelationship;
  relationships: IepRelationship[];
  reason: "granted" | "granted_support_access" | AuthzDenyReason;
  /** Present only on allow — callers use it for scoping (never for authz). */
  learnerId?: string;
  tenantId?: string;
  /**
   * The learner's AUTHORITATIVE scope chain, straight from the resolver's
   * own `learners` read. Routes use this — never a client-supplied
   * districtId/schoolId — when stamping scope on a new canonical row.
   */
  learner?: { id: string; tenantId: string; schoolId: string | null; districtId: string | null };
  /** Active team memberships (see `TeamMembershipGrant`); empty when none. */
  teamMemberships?: TeamMembershipGrant[];
  /**
   * Prescription ids behind a `service_provider` relationship — only CURRENT
   * assignments (active version, inside the effective window) appear here.
   */
  activePrescriptionIds?: string[];
}

function deny(reason: AuthzDenyReason): AuthzDecision {
  return { allow: false, relationships: [], reason };
}

/**
 * `resolveLearnerAccess` predates this service's UPPER_SNAKE role
 * convention and matches its own lowercase strings. Bridging here (rather
 * than changing the shared resolver) keeps this the ONE place that knows
 * both conventions.
 */
function lowerRole(role: string | undefined): string | undefined {
  return role?.toLowerCase();
}

const RELATIONSHIP_MAP: Record<string, IepRelationship> = {
  self: "self",
  guardian: "guardian",
  teacher: "teacher",
  therapist: "therapist",
  sped_lead: "sped_lead",
  school_admin: "school_admin",
  district_admin: "district_admin",
  sponsor_admin: "district_admin",
  platform_support: "platform_support",
};

export interface ResolveIepAccessOptions {
  /** Injectable for tests / to stub the platform-wide resolver. */
  resolveLearnerAccess?: (db: Database, input: LearnerAccessInput) => Promise<LearnerAccessDecision>;
  /** Audited need-to-know reason for PLATFORM_ADMIN/DISTRICT_ADMIN child-level reads. */
  supportReason?: string;
  /** Narrow the case_manager/service_provider lookups to one plan. */
  planId?: string;
  /** Injectable clock (tests) — provider windows and membership expiry are evaluated against it. */
  now?: Date;
}

/** `YYYY-MM-DD` in UTC — the comparison key for `date` columns. */
function isoDateUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Resolve every IEP-relevant relationship an actor holds with one learner.
 * Layers `sped_team_memberships` (case manager / named team member) and
 * `sped_service_prescriptions.provider_id` (assigned service provider, on
 * the ACTIVE version and inside its effective window) on top of the
 * platform-wide relationship resolver.
 */
export async function resolveIepLearnerAccess(
  db: Database,
  claims: AuthClaims,
  learnerId: string,
  opts: ResolveIepAccessOptions = {},
): Promise<AuthzDecision> {
  if (!claims.sub) return deny("unauthenticated");
  const resolver = opts.resolveLearnerAccess ?? resolveLearnerAccess;
  const now = opts.now ?? new Date();

  const base = await resolver(db, {
    actorId: claims.sub,
    actorRole: lowerRole(claims.role),
    actorTenantId: claims.tenantId,
    learnerId,
    supportReason: opts.supportReason,
  });

  const relationships = new Set<IepRelationship>();
  for (const r of base.relationships) {
    const mapped = RELATIONSHIP_MAP[r];
    if (mapped) relationships.add(mapped);
  }

  // Cross-tenant / not-found / invalid-input short-circuits from the base
  // resolver are hard denials — the IEP-specific lookups below are ALWAYS
  // tenant-scoped by claims.tenantId, so they cannot rescue a cross-tenant
  // or unknown-learner request.
  const hardDeny =
    base.reason === "cross_tenant_denied" ||
    base.reason === "learner_not_found" ||
    base.reason === "invalid_input";
  if (hardDeny) {
    return deny(base.reason as AuthzDenyReason);
  }

  const teamMemberships: TeamMembershipGrant[] = [];
  const activePrescriptionIds: string[] = [];

  // Round 2 / R: a learner released from the district (left / graduated) is
  // no longer the school's. The release revokes school IEP team memberships;
  // this also stops a CURRENT service prescription (a legal record that the
  // release does not rewrite) from granting a provider staff authority. The
  // family's own relationships come from the base resolver and are kept.
  const releasedFromDistrict = Boolean(base.learner?.districtReleasedAt);

  if (claims.tenantId && !releasedFromDistrict) {
    const teamRows = await db
      .select({
        role: spedTeamMemberships.role,
        planId: spedTeamMemberships.planId,
        canReview: spedTeamMemberships.canReview,
        canApprove: spedTeamMemberships.canApprove,
        canConsent: spedTeamMemberships.canConsent,
        signatureRequired: spedTeamMemberships.signatureRequired,
        advisory: spedTeamMemberships.advisory,
        expiresAt: spedTeamMemberships.expiresAt,
      })
      .from(spedTeamMemberships)
      .where(
        and(
          eq(spedTeamMemberships.tenantId, claims.tenantId),
          eq(spedTeamMemberships.learnerId, learnerId),
          eq(spedTeamMemberships.personId, claims.sub),
          eq(spedTeamMemberships.state, "active"),
          ...(opts.planId ? [eq(spedTeamMemberships.planId, opts.planId)] : []),
        ),
      );
    for (const row of teamRows) {
      // An `expires_at` in the past is an inactive membership even if the
      // state column has not been swept yet — expiry is evaluated live.
      if (row.expiresAt && new Date(row.expiresAt).getTime() <= now.getTime()) continue;
      if (FAMILY_TEAM_ROLES.has(row.role)) continue;
      teamMemberships.push({
        planId: row.planId,
        role: row.role,
        canReview: !!row.canReview,
        canApprove: !!row.canApprove,
        canConsent: !!row.canConsent,
        signatureRequired: !!row.signatureRequired,
        advisory: !!row.advisory,
      });
      relationships.add(row.role === "case_manager" ? "case_manager" : "team_member");
    }

    // Provider authority is CURRENT-assignment only (red-team P0-03): the
    // prescription must belong to a version that is the plan's ACTIVE legal
    // document, and today must fall inside the prescription's own
    // start/end window. Superseded, voided, draft, future and expired
    // assignments grant nothing.
    const today = isoDateUtc(now);
    const serviceRows = await db
      .select({
        id: spedServicePrescriptions.id,
        planId: spedServicePrescriptions.planId,
        startDate: spedServicePrescriptions.startDate,
        endDate: spedServicePrescriptions.endDate,
        versionState: spedIepVersions.state,
      })
      .from(spedServicePrescriptions)
      .innerJoin(spedIepVersions, eq(spedServicePrescriptions.versionId, spedIepVersions.id))
      .where(
        and(
          eq(spedServicePrescriptions.tenantId, claims.tenantId),
          eq(spedServicePrescriptions.learnerId, learnerId),
          eq(spedServicePrescriptions.providerId, claims.sub),
          ...(opts.planId ? [eq(spedServicePrescriptions.planId, opts.planId)] : []),
        ),
      );
    for (const row of serviceRows) {
      if (row.versionState !== "active") continue;
      const start = String(row.startDate);
      const end = row.endDate ? String(row.endDate) : null;
      if (start > today) continue;
      if (end && end < today) continue;
      activePrescriptionIds.push(row.id);
    }
    if (activePrescriptionIds.length > 0) relationships.add("service_provider");
  }

  if (relationships.size === 0) {
    return deny(
      base.reason === "admin_requires_reason" ? "admin_requires_reason" : "no_active_relationship",
    );
  }

  const precedence: IepRelationship[] = [
    "guardian",
    "self",
    "case_manager",
    "team_member",
    "service_provider",
    "therapist",
    "teacher",
    "sped_lead",
    "school_admin",
    "district_admin",
    "platform_support",
  ];
  const relationshipList = [...relationships];
  const relationship = precedence.find((r) => relationships.has(r)) ?? relationshipList[0];

  return {
    allow: true,
    relationship,
    relationships: relationshipList,
    reason: base.reason === "granted_support_access" ? "granted_support_access" : "granted",
    learnerId,
    tenantId: claims.tenantId,
    learner: base.learner
      ? {
          id: base.learner.id,
          tenantId: base.learner.tenantId,
          schoolId: base.learner.schoolId,
          districtId: base.learner.districtId,
        }
      : undefined,
    teamMemberships,
    activePrescriptionIds,
  };
}

/**
 * Any staff relationship (not a bare guardian/self read). `purpose` is a
 * short audit label (e.g. "iep_plan_read") — it never changes the decision,
 * it rides along for `src/lib/audit.ts` callers.
 *
 * READ-ONLY gate. Mutations go through `assertIepAction`
 * (`lib/iep-actions.ts`), which narrows authority per action — a classroom
 * teacher's roster relationship reads the plan; it never authors it.
 */
export async function requireStaffOnLearner(
  db: Database,
  claims: AuthClaims,
  learnerId: string,
  _purpose: string,
  opts: ResolveIepAccessOptions = {},
): Promise<AuthzDecision> {
  const decision = await resolveIepLearnerAccess(db, claims, learnerId, opts);
  if (!decision.allow) return decision;
  const staffRelationships = decision.relationships.filter((r) => STAFF_RELATIONSHIPS.has(r));
  if (staffRelationships.length === 0) return deny("not_staff");
  return { ...decision, relationships: staffRelationships, relationship: staffRelationships[0] };
}

/** Guardian (or the eligible learner themself) — the family-portal read path. */
export async function requireGuardianOnLearner(
  db: Database,
  claims: AuthClaims,
  learnerId: string,
  opts: ResolveIepAccessOptions = {},
): Promise<AuthzDecision> {
  const decision = await resolveIepLearnerAccess(db, claims, learnerId, opts);
  if (!decision.allow) return decision;
  const familyRelationships = decision.relationships.filter((r) => r === "guardian" || r === "self");
  if (familyRelationships.length === 0) return deny("no_active_relationship");
  return { ...decision, relationships: familyRelationships, relationship: familyRelationships[0] };
}

/**
 * Consent DECISION authority — grant/decline/revocation. Narrower than
 * `requireGuardianOnLearner` (which also grants a bare `self` a VIEW path):
 * before rights transfer only `guardian` qualifies to decide; after rights
 * transfer (`sped_iep_plans.rightsTransferredAt` set — 34 C.F.R. §300.520)
 * only the eligible student's `self` relationship qualifies, and a bare
 * guardian relationship no longer does. Callers resolve `rightsTransferred`
 * from the consent's plan (`routes/consents.ts`) and pass it through;
 * `domain/consent.ts` `canDecideConsent` is the single source of the
 * eligibility rule this wraps with the DB-backed relationship resolution.
 */
export async function requireConsentDecisionAuthority(
  db: Database,
  claims: AuthClaims,
  learnerId: string,
  rightsTransferred: boolean,
  opts: ResolveIepAccessOptions = {},
): Promise<AuthzDecision> {
  const decision = await resolveIepLearnerAccess(db, claims, learnerId, opts);
  if (!decision.allow) return decision;
  if (!canDecideConsent(decision.relationships, rightsTransferred)) {
    return deny("no_active_relationship");
  }
  const relationship = rightsTransferred ? "self" : "guardian";
  return { ...decision, relationships: [relationship], relationship };
}

/**
 * Legal-review compliance authority (wave 3 pack-approval gate). A pure
 * claims check — no learner/plan is involved, matching
 * `requireDistrictScope` below. REQUIRES BOTH the DISTRICT_ADMIN role AND
 * the `compliance:manage` permission in the caller's EFFECTIVE permission
 * set (`@aivo/security` `hasEffectivePermission` — role baseline unless the
 * token carries an explicit bag, e.g. a delegated-admin grant); a bare
 * DISTRICT_ADMIN role claim is NOT sufficient on its own. PLATFORM_ADMIN's
 * wildcard permission also qualifies. Service tokens and agent actors NEVER
 * qualify — this checks a verified JWT's `sub`/`role`/`permissions` only,
 * and the route layer must not call it for an `x-service-token` caller.
 */
export function requireComplianceAuthority(claims: AuthClaims): AuthzDecision {
  if (!claims.sub || claims.sub === "service") return deny("unauthenticated");
  const role = (claims.role ?? "").toUpperCase();
  if (role !== "DISTRICT_ADMIN" && role !== "PLATFORM_ADMIN") return deny("no_active_relationship");
  if (!hasEffectivePermission(claims.role, claims.permissions, Permission.ComplianceManage)) {
    return deny("no_active_relationship");
  }
  return {
    allow: true,
    relationship: role === "PLATFORM_ADMIN" ? "platform_support" : "district_admin",
    relationships: [role === "PLATFORM_ADMIN" ? "platform_support" : "district_admin"],
    reason: "granted",
    tenantId: claims.tenantId,
  };
}

/**
 * Named IEP-team authority on a specific plan (case manager, an active
 * `sped_team_memberships` row for the plan, or a CURRENT service-provider
 * assignment) — used to gate team-authority actions (approve/consent-
 * adjacent reads) beyond a bare staff relationship.
 */
export async function requireTeamMembership(
  db: Database,
  claims: AuthClaims,
  learnerId: string,
  planId: string,
  opts: ResolveIepAccessOptions = {},
): Promise<AuthzDecision> {
  const decision = await resolveIepLearnerAccess(db, claims, learnerId, { ...opts, planId });
  if (!decision.allow) return decision;
  const teamRelationships = decision.relationships.filter(
    (r) => r === "case_manager" || r === "team_member" || r === "service_provider",
  );
  if (teamRelationships.length === 0) return deny("not_staff");
  return { ...decision, relationships: teamRelationships, relationship: teamRelationships[0] };
}

/**
 * District-scoped operational access (aggregates; child-level rows still
 * require a `supportReason` drilldown per learner). No learner is involved
 * — this is a pure claims/role check, tenant ALWAYS from the JWT.
 */
export function requireDistrictScope(claims: AuthClaims, districtId: string): AuthzDecision {
  if (!claims.sub) return deny("unauthenticated");
  if (!districtId) return deny("invalid_input");
  const role = (claims.role ?? "").toUpperCase();
  // J1.4: sponsor-org admins (FOUNDATION_ADMIN, NONPROFIT_ADMIN) never hold
  // IEP scope — sponsors are aggregate-only and cannot read IEP records.
  const allowed = role === "DISTRICT_ADMIN";
  const platform = role === "PLATFORM_ADMIN";
  if (!allowed && !platform) return deny("no_active_relationship");
  return {
    allow: true,
    relationship: platform ? "platform_support" : "district_admin",
    relationships: [platform ? "platform_support" : "district_admin"],
    reason: "granted",
    tenantId: claims.tenantId,
  };
}

export type SchoolScopeSensitivity = "aggregate" | "identified";

/**
 * THE school-scope resolver (red-team P0-04). Every `/schools/:schoolId/…`
 * route — aggregate queue counts included — authorizes through this one
 * DB-backed check; there is deliberately no role-only variant left.
 *
 *   - SPED_LEAD / SCHOOL_ADMIN: must hold their OWN active
 *     `school_admin_assignments` row for `schoolId` in the caller's tenant
 *     (the SAME table `resolveLearnerAccess` checks per-learner). A bare
 *     role claim, or an assignment on a different campus of the same
 *     tenant, is denied — a URL edit cannot cross campuses.
 *   - DISTRICT_ADMIN / PLATFORM_ADMIN: the school must belong to the
 *     caller's tenant (platform: any tenant). `aggregate` reads (counts)
 *     are allowed on tenant authority alone; `identified` reads (rows with
 *     learner names) additionally require an explicit `supportReason`,
 *     matching the `admin_requires_reason` convention every other admin
 *     drilldown in this service follows. Callers audit
 *     `reason === "granted_support_access"` as a drilldown.
 *
 * Denials are generic (`no_active_relationship`) whether the school does
 * not exist, belongs to another tenant, or is simply not assigned — the
 * HTTP layer returns the same 403 for all of them.
 */
export async function requireDurableSchoolScope(
  db: Database,
  claims: AuthClaims,
  schoolId: string,
  opts: { sensitivity: SchoolScopeSensitivity; supportReason?: string },
): Promise<AuthzDecision> {
  if (!claims.sub) return deny("unauthenticated");
  if (!schoolId) return deny("invalid_input");
  const role = (claims.role ?? "").toUpperCase();

  if (role === "SPED_LEAD" || role === "SCHOOL_ADMIN") {
    if (!claims.tenantId) return deny("unauthenticated");
    const [assignment] = await db
      .select({ id: schoolAdminAssignments.id })
      .from(schoolAdminAssignments)
      .where(
        and(
          eq(schoolAdminAssignments.userId, claims.sub),
          eq(schoolAdminAssignments.schoolId, schoolId),
          eq(schoolAdminAssignments.tenantId, claims.tenantId),
          isNull(schoolAdminAssignments.removedAt),
        ),
      )
      .limit(1);
    if (!assignment) return deny("no_active_relationship");
    const relationship: IepRelationship = role === "SPED_LEAD" ? "sped_lead" : "school_admin";
    return { allow: true, relationship, relationships: [relationship], reason: "granted", tenantId: claims.tenantId };
  }

  // J1.4: sponsor-org roles (FOUNDATION_ADMIN, NONPROFIT_ADMIN) are excluded
  // from IEP school scope — sponsors are aggregate-only and never read IEPs.
  if (role === "DISTRICT_ADMIN" || role === "PLATFORM_ADMIN") {
    const platform = role === "PLATFORM_ADMIN";
    if (!platform && !claims.tenantId) return deny("unauthenticated");
    const [school] = await db
      .select({ id: schools.id, tenantId: schools.tenantId })
      .from(schools)
      .where(eq(schools.id, schoolId))
      .limit(1);
    if (!school) return deny("no_active_relationship");
    if (!platform && school.tenantId !== claims.tenantId) return deny("no_active_relationship");
    const relationship: IepRelationship = platform ? "platform_support" : "district_admin";
    if (opts.sensitivity === "identified") {
      if (!opts.supportReason || opts.supportReason.trim().length === 0) return deny("admin_requires_reason");
      return { allow: true, relationship, relationships: [relationship], reason: "granted_support_access", tenantId: claims.tenantId };
    }
    return { allow: true, relationship, relationships: [relationship], reason: "granted", tenantId: claims.tenantId };
  }

  return deny("no_active_relationship");
}

/**
 * School-scoped authority for a route that enumerates IDENTIFIED rows across
 * a WHOLE school (a case-manager caseload roster with names). Thin alias
 * over `requireDurableSchoolScope(..., { sensitivity: "identified" })` kept
 * for call-site readability.
 */
export async function requireSchoolCaseloadScope(
  db: Database,
  claims: AuthClaims,
  schoolId: string,
  opts: { supportReason?: string } = {},
): Promise<AuthzDecision> {
  return requireDurableSchoolScope(db, claims, schoolId, { sensitivity: "identified", supportReason: opts.supportReason });
}
