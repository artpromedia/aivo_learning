/**
 * Whether identity-svc serves the whole-learner policy and consent routes
 * (SEC-4). While false, the district console, its nav entry and the parent
 * consent sections are hidden on web and mobile rather than shown as "not
 * live". The backend PR that ships the routes flips this, so screens and
 * routes land together.
 */
export const WHOLE_LEARNER_POLICY_API_SHIPPED: boolean = false;

export const WHOLE_LEARNER_POLICY_ADMIN_ROUTE = "/admin/district/whole-learner-content";

/**
 * True for the district console route while the capability is unshipped. The
 * middleware answers it with a real 404: `notFound()` in the page alone would
 * stream a 200 under `app/admin/loading.tsx`.
 */
export function isUnshippedWholeLearnerRoute(pathname: string): boolean {
  if (WHOLE_LEARNER_POLICY_API_SHIPPED) return false;
  return pathname === WHOLE_LEARNER_POLICY_ADMIN_ROUTE || pathname.startsWith(`${WHOLE_LEARNER_POLICY_ADMIN_ROUTE}/`);
}
