import type { Role } from "@/lib/contracts/types";

export const ADULT_ROLES = ["parent", "caregiver", "teacher", "therapist"] as const;
export type AdultRole = (typeof ADULT_ROLES)[number];

export function isAdminRole(role: Role): boolean {
  return role === "platform_admin"
    || role === "district_admin"
    || role === "sponsor_admin"
    || role === "school_admin"
    || role === "sped_lead";
}

/** A school-scoped admin role — pinned to one or more assigned schools. */
export function isSchoolScopedAdminRole(role: Role): boolean {
  return role === "school_admin" || role === "sped_lead";
}

/** Landing route for a signed-in role. */
export function roleHome(role: Role): string {
  switch (role) {
    case "parent":
      return "/parent/home";
    case "caregiver":
      return "/caregiver";
    case "teacher":
      return "/teacher";
    case "paraprofessional":
      return "/teacher/students";
    case "therapist":
      return "/therapist";
    case "counselor":
    case "case_manager":
      return "/staff/me/caseload";
    case "community_facilitator":
      return "/facilitator";
    case "learner":
      return "/learner";
    case "platform_admin":
      // Platform operators are never served by this customer app: /admin
      // refuses platform roles (§4), so sending them there produced an
      // /admin → /signin redirect loop. Their home here is the control-plane
      // handoff interstitial; the real dashboard lives on the isolated
      // platform surface (admin.aivolearning.com). Must stay a same-site
      // path — ~30 call sites feed this into redirect()/router.replace and
      // the same-site validators.
      return "/platform-handoff";
    case "sponsor_admin":
      return "/admin/sponsor";
    case "district_admin":
    case "school_admin":
    case "sped_lead":
      return "/admin";
  }
}

/** Settings/account route for a signed-in role. */
export function roleSettings(role: Role): string {
  if (isAdminRole(role)) return "/admin/settings";
  if (role === "community_facilitator") return "/facilitator";
  if (role === "paraprofessional") return "/teacher/students";
  if (role === "counselor" || role === "case_manager") return "/staff/me/caseload";
  return `/${role}/settings`;
}

/**
 * Identity-svc roles that districts can invite/provision (D15 S1) but that
 * do not map to a web workspace yet. Must stay in sync with
 * `DISTRICT_PROVISIONABLE_ROLES` minus `mapIdentityRoleStrict` (tested in
 * `s1-provisionable-roles.test.ts`).
 */
export const UNMAPPED_PROVISIONABLE_ROLES = ["INTERVENER", "SCHOOL_NURSE"] as const;

export function isUnmappedProvisionableRole(rawRole: string | null | undefined): boolean {
  if (!rawRole) return false;
  return (UNMAPPED_PROVISIONABLE_ROLES as readonly string[]).includes(rawRole.trim().toUpperCase());
}

/**
 * True when the layout/page at `roleHome(role)` currently admits `role` (D15 S1 + Choice 7).
 * Under D15 Choice 7, `case_manager` and `counselor` land on the `(staff)` case
 * workspace (`/staff/me/caseload`, which already admits them), `/therapist` stays
 * `therapist`-only, and `paraprofessional` is admitted only at `/teacher/students`.
 */
export function roleHomeAdmitsRole(role: Role): boolean {
  switch (role) {
    case "parent":
    case "caregiver":
    case "teacher":
    case "paraprofessional":
    case "therapist":
    case "counselor":
    case "case_manager":
    case "community_facilitator":
    case "learner":
    case "platform_admin":
    case "sponsor_admin":
    case "district_admin":
    case "school_admin":
    case "sped_lead":
      return true;
  }
}

/** Catalogue key naming the workspace area at `roleHome(role)` for refusal copy. */
export function roleDeniedAreaKey(role: Role): string {
  switch (role) {
    case "paraprofessional":
    case "teacher":
      return "auth.roles.teacher";
    case "counselor":
    case "case_manager":
    case "therapist":
      return "auth.roles.therapist";
    case "parent":
      return "auth.roles.parent";
    case "caregiver":
      return "auth.roles.caregiver";
    case "community_facilitator":
      return "auth.roles.community_facilitator";
    case "learner":
      return "auth.roles.learner";
    default:
      return "auth.denied.workspaceArea";
  }
}

/** i18n key (in messages/en.json) for a role's display label. */
export function roleLabelKey(role: Role): string {
  switch (role) {
    case "parent":
    case "caregiver":
    case "teacher":
    case "therapist":
    case "community_facilitator":
    case "learner":
      return `auth.roles.${role}`;
    case "paraprofessional":
      return "auth.roles.teacher";
    case "counselor":
    case "case_manager":
      return "auth.roles.therapist";
    case "sped_lead":
      return "auth.admin.spedBadge";
    default:
      return "auth.admin.badge";
  }
}
