import type { TenantRole } from "./tenant-context.js";

/**
 * Sponsor-org admins (nonprofit_admin / foundation_admin) administer a
 * sponsoring tenant with the same operational reach as a district admin:
 * they run rosters, view org-level analytics, and manage the tenant's seat
 * hierarchy for the learners they fund. Every district-admin allow-list
 * below therefore mirrors these roles so service helpers stop treating
 * sponsor admins as unknown (and thus denied) roles.
 */
export const SPONSOR_ADMIN_ROLES: readonly TenantRole[] = [
  "nonprofit_admin",
  "foundation_admin",
];

const READ_LEARNER_PROFILE_ROLES = new Set<TenantRole>([
  "learner",
  "parent",
  "teacher",
  "school_admin",
  "district_admin",
  ...SPONSOR_ADMIN_ROLES,
  "platform_admin",
  "service",
]);

const MUTATE_LEARNER_PROFILE_ROLES = new Set<TenantRole>(["parent", "service"]);

const APPROVE_PROFILE_RECOMMENDATION_ROLES = new Set<TenantRole>(["parent"]);

/**
 * Wave C (G5) — per-tenant recommendation-approval delegation.
 *
 * Parents are ALWAYS authoritative. Districts may additionally delegate
 * approval to teachers (instructional types) and caregivers (regulation/
 * sensory types) via `district_settings.approval_policy`. B2C tenants have
 * no district_settings row, so they are parent-only by construction.
 * IEP-affecting recommendations are NEVER delegable.
 */
export interface RecommendationApprovalPolicy {
  teacherApproval: boolean;
  caregiverApproval: boolean;
}

export const DEFAULT_RECOMMENDATION_APPROVAL_POLICY: RecommendationApprovalPolicy = {
  teacherApproval: false,
  caregiverApproval: false,
};

/** Instructional types a district may delegate to teachers. */
export const TEACHER_APPROVABLE_RECOMMENDATION_TYPES: ReadonlySet<string> = new Set([
  "delivery_level_change",
  "tutor_strategy_change",
  "preferred_surface_change",
  "mastery_adjustment",
]);

/** Regulation/sensory types a district may delegate to caregivers. */
export const CAREGIVER_APPROVABLE_RECOMMENDATION_TYPES: ReadonlySet<string> = new Set([
  "self_regulation_support_add",
  "sensory_setting_change",
]);

export interface RecommendationApprovalContext {
  /** Recommendation type being decided (e.g. "delivery_level_change"). */
  recType?: string;
  /** IEP-affecting recommendations are parent-only, always. */
  affectsIep?: boolean;
  /** The tenant's delegation policy; defaults to parent-only. */
  policy?: RecommendationApprovalPolicy;
}

const VIEW_DISTRICT_ANALYTICS_ROLES = new Set<TenantRole>([
  "school_admin",
  "district_admin",
  ...SPONSOR_ADMIN_ROLES,
  "platform_admin",
]);

const VIEW_AGGREGATE_BUT_NOT_PRIVATE_NOTES = new Set<TenantRole>([
  "school_admin",
  "district_admin",
  ...SPONSOR_ADMIN_ROLES,
]);

const SUBMIT_TEACHER_OBSERVATION_ROLES = new Set<TenantRole>(["teacher"]);

const MUTATE_BRAIN_GOVERNANCE_FIELDS = new Set<TenantRole>(["parent", "service"]);

export function canReadLearnerProfile(role: TenantRole | undefined): boolean {
  if (!role) return false;
  return READ_LEARNER_PROFILE_ROLES.has(role);
}

export function canMutateLearnerProfile(role: TenantRole | undefined): boolean {
  if (!role) return false;
  return MUTATE_LEARNER_PROFILE_ROLES.has(role);
}

export function canApproveProfileRecommendation(
  role: TenantRole | undefined,
  ctx: RecommendationApprovalContext = {},
): boolean {
  if (!role) return false;
  // Parents are always authoritative — no policy can remove that.
  if (APPROVE_PROFILE_RECOMMENDATION_ROLES.has(role)) return true;
  // Everything below is delegation; IEP-affecting decisions never delegate.
  if (ctx.affectsIep) return false;
  const policy = ctx.policy ?? DEFAULT_RECOMMENDATION_APPROVAL_POLICY;
  if (role === "teacher") {
    return (
      policy.teacherApproval &&
      ctx.recType !== undefined &&
      TEACHER_APPROVABLE_RECOMMENDATION_TYPES.has(ctx.recType)
    );
  }
  if (role === "caregiver") {
    return (
      policy.caregiverApproval &&
      ctx.recType !== undefined &&
      CAREGIVER_APPROVABLE_RECOMMENDATION_TYPES.has(ctx.recType)
    );
  }
  return false;
}

/**
 * Typed approval refusals (E1). `canApproveProfileRecommendation` answers
 * yes/no; adult surfaces also need to say WHY a decision was refused, and
 * the three "no" answers mean different things to the person reading them:
 *
 *   - approval_role_not_allowed — this role can never decide this type
 *     (school/district admins, learners, therapists; a teacher on a
 *     regulation/sensory type; a caregiver on an instructional type). No
 *     district setting changes that.
 *   - iep_process_required — the type is delegable to this role, but the
 *     row affects the IEP: IEP-affecting decisions stay with the parent and
 *     the IEP process, under every district policy.
 *   - delegation_not_enabled — this role COULD decide this type if the
 *     district delegated it (district_settings.approval_policy), and it has
 *     not.
 *
 * Contract: returns null exactly when canApproveProfileRecommendation
 * returns true (a parity test pins this over the whole matrix).
 */
export type ProfileRecommendationApprovalRefusalCode =
  | "approval_role_not_allowed"
  | "delegation_not_enabled"
  | "iep_process_required";

export interface ProfileRecommendationApprovalRefusal {
  code: ProfileRecommendationApprovalRefusalCode;
  /** Short, adult-readable sentence the UI may show as-is. */
  reason: string;
}

export function explainProfileRecommendationApprovalRefusal(
  role: TenantRole | undefined,
  ctx: RecommendationApprovalContext = {},
): ProfileRecommendationApprovalRefusal | null {
  if (canApproveProfileRecommendation(role, ctx)) return null;
  const delegableSet =
    role === "teacher"
      ? TEACHER_APPROVABLE_RECOMMENDATION_TYPES
      : role === "caregiver"
        ? CAREGIVER_APPROVABLE_RECOMMENDATION_TYPES
        : null;
  if (!delegableSet || ctx.recType === undefined || !delegableSet.has(ctx.recType)) {
    return {
      code: "approval_role_not_allowed",
      reason:
        `The ${role ?? "current"} role cannot decide ` +
        `${ctx.recType ? `this kind of recommendation (${ctx.recType})` : "recommendations"}; ` +
        "a parent or guardian decides it.",
    };
  }
  if (ctx.affectsIep) {
    return {
      code: "iep_process_required",
      reason:
        "This recommendation affects the learner's IEP, so it is decided by the parent " +
        "through the IEP process and cannot be delegated.",
    };
  }
  return {
    code: "delegation_not_enabled",
    reason:
      `Your district has not delegated ${ctx.recType} decisions to the ${role} role; ` +
      "a parent or guardian decides it unless the district enables delegation.",
  };
}

export function canViewDistrictAnalytics(role: TenantRole | undefined): boolean {
  if (!role) return false;
  return VIEW_DISTRICT_ANALYTICS_ROLES.has(role);
}

export function canReadParentPrivateNotes(role: TenantRole | undefined): boolean {
  if (!role) return false;
  if (role === "parent" || role === "platform_admin") {
    return true;
  }
  return !VIEW_AGGREGATE_BUT_NOT_PRIVATE_NOTES.has(role);
}

export function canSubmitTeacherObservation(role: TenantRole | undefined): boolean {
  if (!role) return false;
  return SUBMIT_TEACHER_OBSERVATION_ROLES.has(role);
}

export function canMutateBrainGovernanceFields(role: TenantRole | undefined): boolean {
  if (!role) return false;
  return MUTATE_BRAIN_GOVERNANCE_FIELDS.has(role);
}

// ---- Sprint 08 district-mode helpers ----------------------------------

const MANAGE_DISTRICT_HIERARCHY_ROLES = new Set<TenantRole>([
  "district_admin",
  ...SPONSOR_ADMIN_ROLES,
  "platform_admin",
]);

const MANAGE_SCHOOL_ROSTER_ROLES = new Set<TenantRole>([
  "school_admin",
  "district_admin",
  ...SPONSOR_ADMIN_ROLES,
  "platform_admin",
]);

const VIEW_CLASS_LEARNERS_ROLES = new Set<TenantRole>([
  "teacher",
  "school_admin",
  "district_admin",
  ...SPONSOR_ADMIN_ROLES,
  "platform_admin",
]);

const RUN_SIS_IMPORT_ROLES = new Set<TenantRole>([
  "district_admin",
  ...SPONSOR_ADMIN_ROLES,
  "platform_admin",
  "service",
]);

const ACCEPT_DPA_ROLES = new Set<TenantRole>(["district_admin", ...SPONSOR_ADMIN_ROLES]);

const EXPORT_DISTRICT_COMPLIANCE_ROLES = new Set<TenantRole>([
  "district_admin",
  ...SPONSOR_ADMIN_ROLES,
  "platform_admin",
]);

export function canManageDistrictHierarchy(role: TenantRole | undefined): boolean {
  if (!role) return false;
  return MANAGE_DISTRICT_HIERARCHY_ROLES.has(role);
}

export function canManageSchoolRoster(role: TenantRole | undefined): boolean {
  if (!role) return false;
  return MANAGE_SCHOOL_ROSTER_ROLES.has(role);
}

export function canViewClassLearners(role: TenantRole | undefined): boolean {
  if (!role) return false;
  return VIEW_CLASS_LEARNERS_ROLES.has(role);
}

export function canRunSisImport(role: TenantRole | undefined): boolean {
  if (!role) return false;
  return RUN_SIS_IMPORT_ROLES.has(role);
}

export function canAcceptDpa(role: TenantRole | undefined): boolean {
  if (!role) return false;
  return ACCEPT_DPA_ROLES.has(role);
}

export function canExportDistrictCompliance(role: TenantRole | undefined): boolean {
  if (!role) return false;
  return EXPORT_DISTRICT_COMPLIANCE_ROLES.has(role);
}
