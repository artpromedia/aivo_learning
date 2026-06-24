import type { Role } from "@/lib/contracts/types";

export const ADULT_ROLES = ["parent", "caregiver", "teacher", "therapist"] as const;
export type AdultRole = (typeof ADULT_ROLES)[number];

export function isAdminRole(role: Role): boolean {
  return role === "platform_admin" || role === "district_admin" || role === "school_admin";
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
    case "therapist":
      return "/therapist";
    case "learner":
      return "/learner";
    case "platform_admin":
    case "district_admin":
    case "school_admin":
      return "/admin";
  }
}

/** Settings/account route for a signed-in role. */
export function roleSettings(role: Role): string {
  if (isAdminRole(role)) return "/admin/settings";
  return `/${role}/settings`;
}

/** i18n key (in messages/en.json) for a role's display label. */
export function roleLabelKey(role: Role): string {
  switch (role) {
    case "parent":
    case "caregiver":
    case "teacher":
    case "therapist":
    case "learner":
      return `auth.roles.${role}`;
    default:
      return "auth.admin.badge";
  }
}
