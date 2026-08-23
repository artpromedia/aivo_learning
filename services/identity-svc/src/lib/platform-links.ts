/**
 * The one supported door into the platform control plane
 * (apps/platform-admin at admin.aivolearning.com).
 *
 * Referenced wherever identity-svc must point a verified platform-plane
 * identity at the right surface instead of serving it on a customer rail:
 * staff invitations (routes/staff.ts) and the public Clerk exchange's
 * `platform_surface_required` refusal (routes/clerk-exchange.ts). The URL is
 * only ever disclosed to an authenticated platform account or an invited
 * staff mailbox — never on an unauthenticated path (§4 admin separation).
 */
export function platformAdminLoginUrl(): string {
  return process.env.WEB_ADMIN_LOGIN_URL || "https://admin.aivolearning.com/login";
}
