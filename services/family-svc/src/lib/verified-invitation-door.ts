/**
 * Verified-invitation door for the direct accept
 * (POST /api/access/invitations/:id/accept).
 *
 * A tenant's `authProvider` says which sign-in its accounts use. Once a
 * tenant is on `clerk`, password sign-in is retired there, and a grant on one
 * of its learners must come from a session established through the verified
 * sign-in. Sessions minted by the verified sign-in carry "clerk" in `amr`.
 *
 * `dual` and `legacy` tenants keep both doors open, so nothing changes for
 * them: web, the shared API client and the mobile apps still accept with a
 * password session there.
 */
export const VERIFIED_INVITATION_REQUIRED_CODE = "verified_invitation_required";

export function requiresVerifiedInvitation(
  tenantDoor: string | null | undefined,
  amr: readonly string[] | null | undefined,
): boolean {
  if (tenantDoor !== "clerk") return false;
  return !(Array.isArray(amr) && amr.includes("clerk"));
}
