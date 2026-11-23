import type { Role } from "@/lib/contracts/types";
import type { NavGroup } from "@/components/shell/nav-config";
import { SCHOOL_CONSOLE_ROLES } from "@/lib/admin/access";

/**
 * Who may open the learner IEP workspace (`/learners/:learnerId/iep/**`).
 *
 * The workspace used to sit under the `(staff)` route group, whose layout
 * admits teacher / therapist / parent only — so the school SPED workspace's
 * own learner links (`/admin/school/:schoolId/sped` → `/learners/:id/iep`)
 * dead-ended in RoleDenied for the SPED lead and the principal, the two
 * roles that workspace exists for. Both backends already authorize them:
 * iep-svc treats `sped_lead` and `school_admin` as staff relationships on a
 * learner in their school (lib/authz.ts), and the web RBAC grants `sped_lead`
 * IEP read/write and `school_admin` the full set. This list is the UX gate
 * only; every read and action is still authorized server-side (learner
 * relationship, campus scope, assertIepAction).
 *
 * district_admin is deliberately absent: iep-svc refuses a district admin a
 * child-level IEP read without an audited support reason.
 */
export const IEP_WORKSPACE_ROLES: readonly Role[] = ["teacher", "therapist", "parent", ...SCHOOL_CONSOLE_ROLES];

/** School-console roles navigate with the admin shell; product roles with their own. */
export function iepWorkspaceNavGroup(role: Role): NavGroup {
  return SCHOOL_CONSOLE_ROLES.includes(role) ? "admin" : (role as NavGroup);
}

/**
 * Where "Back to caseload" returns, per role. School-console roles go back to
 * the school SPED workspace (`/admin/school/sped` resolves the campus from the
 * session and redirects to the canonical `/admin/school/:schoolId/sped`).
 */
const BACK: Partial<Record<Role, string>> = {
  teacher: "/teacher/iep",
  therapist: "/therapist/clients",
  parent: "/parent/learners",
  school_admin: "/admin/school/sped",
  sped_lead: "/admin/school/sped",
};

export function iepWorkspaceBackHref(role: Role | undefined, learnerId?: string): string {
  if (role === "parent" && learnerId) {
    return `/parent/learners/${encodeURIComponent(learnerId)}/iep`;
  }
  return (role && BACK[role]) ?? "/teacher/iep";
}
