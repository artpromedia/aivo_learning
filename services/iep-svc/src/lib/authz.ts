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
 *   - case_manager / team_member — an ACTIVE `sped_team_memberships` row
 *   - service_provider           — a `sped_service_prescriptions.provider_id`
 *     assignment on the learner's IEP
 *
 * PLATFORM_ADMIN and DISTRICT_ADMIN get operational AGGREGATES only; a
 * child-level (single-learner) read is refused without an explicit, audited
 * `supportReason` drilldown grant (the same convention `resolveLearnerAccess`
 * enforces platform-wide).
 */
import { and, eq, isNull } from "drizzle-orm";
import {
  resolveLearnerAccess,
  schoolAdminAssignments,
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
const STAFF_RELATIONSHIPS: ReadonlySet<IepRelationship> = new Set([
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

export type AuthzDenyReason =
  | "unauthenticated"
  | "invalid_input"
  | "cross_tenant_denied"
  | "learner_not_found"
  | "no_active_relationship"
  | "admin_requires_reason"
  | "not_staff";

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
}

/**
 * Resolve every IEP-relevant relationship an actor holds with one learner.
 * Layers `sped_team_memberships` (case manager / named team member) and
 * `sped_service_prescriptions.provider_id` (assigned service provider) on
 * top of the platform-wide relationship resolver.
 */
export async function resolveIepLearnerAccess(
  db: Database,
  claims: AuthClaims,
  learnerId: string,
  opts: ResolveIepAccessOptions = {},
): Promise<AuthzDecision> {
  if (!claims.sub) return deny("unauthenticated");
  const resolver = opts.resolveLearnerAccess ?? resolveLearnerAccess;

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

  if (claims.tenantId) {
    const teamRows = await db
      .select({ role: spedTeamMemberships.role, planId: spedTeamMemberships.planId })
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
      relationships.add(row.role === "case_manager" ? "case_manager" : "team_member");
    }

    const serviceRows = await db
      .select({ id: spedServicePrescriptions.id })
      .from(spedServicePrescriptions)
      .where(
        and(
          eq(spedServicePrescriptions.tenantId, claims.tenantId),
          eq(spedServicePrescriptions.learnerId, learnerId),
          eq(spedServicePrescriptions.providerId, claims.sub),
        ),
      )
      .limit(1);
    if (serviceRows.length > 0) relationships.add("service_provider");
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
  };
}

/**
 * Any staff relationship (not a bare guardian/self read). `purpose` is a
 * short audit label (e.g. "iep_plan_read") — it never changes the decision,
 * it rides along for `src/lib/audit.ts` callers.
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
 * `requireDistrictScope`/`requireSchoolScope` above. REQUIRES BOTH the
 * DISTRICT_ADMIN role AND the `compliance:manage` permission in the
 * caller's EFFECTIVE permission set (`@aivo/security`
 * `hasEffectivePermission` — role baseline unless the token carries an
 * explicit bag, e.g. a delegated-admin grant); a bare DISTRICT_ADMIN role
 * claim is NOT sufficient on its own. PLATFORM_ADMIN's wildcard permission
 * also qualifies. Service tokens and agent actors NEVER qualify — this
 * checks a verified JWT's `sub`/`role`/`permissions` only, and the route
 * layer must not call it for an `x-service-token` caller.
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
 * `sped_team_memberships` row for the plan, or a service-provider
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
  const allowed = role === "DISTRICT_ADMIN" || role === "NONPROFIT_ADMIN" || role === "FOUNDATION_ADMIN";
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

/**
 * School-scoped operational access for SPED_LEAD / SCHOOL_ADMIN. Verifying
 * the actor's assignment actually covers `schoolId` is the caller's job via
 * `resolveIepLearnerAccess` per-learner (this helper only gates the ROLE —
 * a route listing a whole school's plans should authorize per learner row,
 * not trust a bare role claim).
 */
export function requireSchoolScope(claims: AuthClaims, schoolId: string): AuthzDecision {
  if (!claims.sub) return deny("unauthenticated");
  if (!schoolId) return deny("invalid_input");
  const role = (claims.role ?? "").toUpperCase();
  if (role === "SPED_LEAD" || role === "SCHOOL_ADMIN") {
    return {
      allow: true,
      relationship: role === "SPED_LEAD" ? "sped_lead" : "school_admin",
      relationships: [role === "SPED_LEAD" ? "sped_lead" : "school_admin"],
      reason: "granted",
      tenantId: claims.tenantId,
    };
  }
  if (role === "DISTRICT_ADMIN" || role === "PLATFORM_ADMIN") {
    return {
      allow: true,
      relationship: role === "PLATFORM_ADMIN" ? "platform_support" : "district_admin",
      relationships: [role === "PLATFORM_ADMIN" ? "platform_support" : "district_admin"],
      reason: "granted",
      tenantId: claims.tenantId,
    };
  }
  return deny("no_active_relationship");
}

/**
 * School-scoped authority for a route that enumerates IDENTIFIED rows across
 * a WHOLE school (a case-manager caseload roster with names) rather than one
 * learner or an aggregate count. Unlike `requireSchoolScope` above — a bare
 * ROLE gate, by design (see its own doc comment: a route listing a whole
 * school's plans must authorize itself, not trust the role alone) — this
 * verifies the actor's OWN active `school_admin_assignments` row for
 * `schoolId` (the SAME table `resolveLearnerAccess` checks per-learner), so
 * a SPED_LEAD/SCHOOL_ADMIN token cannot enumerate a school they hold no
 * assignment on.
 *
 * DISTRICT_ADMIN/PLATFORM_ADMIN instead require an explicit `supportReason`
 * — the same "admin_requires_reason" convention `resolveLearnerAccess`
 * enforces for a single-learner drilldown — because a whole-school roster of
 * names is materially more sensitive than the queue counts
 * `requireSchoolScope` gates unconditionally. Callers audit this as a
 * drilldown whenever `reason === "granted_support_access"`, matching every
 * other admin-drilldown read in this service.
 */
export async function requireSchoolCaseloadScope(
  db: Database,
  claims: AuthClaims,
  schoolId: string,
  opts: { supportReason?: string } = {},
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

  if (role === "DISTRICT_ADMIN" || role === "PLATFORM_ADMIN") {
    if (!opts.supportReason || opts.supportReason.trim().length === 0) {
      return deny("admin_requires_reason");
    }
    const relationship: IepRelationship = role === "PLATFORM_ADMIN" ? "platform_support" : "district_admin";
    return { allow: true, relationship, relationships: [relationship], reason: "granted_support_access", tenantId: claims.tenantId };
  }

  return deny("no_active_relationship");
}
