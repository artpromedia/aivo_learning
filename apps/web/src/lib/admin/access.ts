import type { Role } from "@/lib/contracts/types";

/**
 * Who may reach the customer enterprise-admin consoles.
 *
 * These lists exist as data rather than as literals scattered across four
 * `layout.tsx` files because the rule they encode is a boundary, and a boundary
 * that is restated in four places is a boundary that drifts. It already had:
 * `admin/district/layout.tsx` and `admin/school/layout.tsx` each carried
 * `platform_admin` in their allow-list, so a control-plane role could browse a
 * customer console as an ordinary administrator.
 *
 * The rule, stated once (design docs 01 §boundary, 03, packet A2):
 *
 *   The customer app serves ORGANIZATION administrators. A platform operator
 *   who needs to see what a customer sees uses the audited impersonation
 *   workflow — time-boxed, tied to a support case, announced to the customer by
 *   ImpersonationBanner, and attributed on every receipt as acting-for. That
 *   session arrives here holding the customer role being impersonated, so it
 *   passes these gates the same way the customer's own staff does, and it is
 *   distinguishable in every log afterwards. Ordinary access was neither.
 *
 * Sponsor organizations (nonprofit, foundation) administer the same consoles
 * over the same routes: identity mapping resolves NONPROFIT_ADMIN and
 * FOUNDATION_ADMIN to `district_admin` (see lib/auth/identity.ts), and only the
 * terminology differs (`org.term.*`). There is no separate role here to add.
 */

/** Every role this app's admin area serves. */
export const ADMIN_ROLES: readonly Role[] = ["district_admin", "sponsor_admin", "school_admin", "sped_lead"] as const;

/** District console (`/admin/district/*`). */
export const DISTRICT_CONSOLE_ROLES: readonly Role[] = ["district_admin"] as const;

/**
 * Sponsor console (`/admin/sponsor/*`, D14 B2.1).
 * `district_admin` remains temporarily until the owner sees the D4.3
 * read-only query confirming zero district tenants hold sponsor vouchers.
 */
export const SPONSOR_CONSOLE_ROLES: readonly Role[] = ["sponsor_admin", "district_admin"] as const;

/**
 * School / program console (`/admin/school/*`). SPED leads share the route but
 * not the nav: principal-only consoles are ABSENT from a SPED lead's
 * navigation, and a deep link into one renders a permission-denied explanation
 * rather than a silent redirect (doc 02, journey SPL-06).
 */
export const SCHOOL_CONSOLE_ROLES: readonly Role[] = ["school_admin", "sped_lead"] as const;

/** Shared account/settings surface (`/admin/settings`). */
export const ADMIN_SETTINGS_ROLES: readonly Role[] = ADMIN_ROLES;

/**
 * Roles that must never appear in any list above. Named explicitly so the
 * boundary test asserts a rule instead of re-listing today's answer, and so a
 * future role addition has to state which side of the wall it is on.
 */
export const PLATFORM_ROLES_NEVER_ALLOWED: readonly Role[] = ["platform_admin"] as const;

export function isCustomerAdminRole(role: Role | null | undefined): boolean {
  return !!role && (ADMIN_ROLES as readonly string[]).includes(role);
}
