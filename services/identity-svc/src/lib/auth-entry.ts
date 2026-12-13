/** Opt in per deployment cohort. Legacy credentials remain available for migration. */
export function authEntryV2(): boolean {
  return process.env.AIVO_AUTH_ENTRY_V2 === "true";
}

/**
 * Whether platform staff must sign in through workforce SSO (Okta). Only the
 * exact value "true" turns it on; unset or any other value leaves it off.
 *
 * Independent of AIVO_AUTH_ENTRY_V2, which drives customer account entry and
 * stays on in production. While this is off, the platform password doors
 * (admin-login and its MFA completion doors, all internal-key gated so only
 * the platform BFF reaches them) stay open and the workforce SSO exchange
 * code is dormant. apps/platform-admin reads the
 * same flag (staffSsoRequired), so both must be set to the same value.
 */
export function platformStaffSsoRequired(): boolean {
  return process.env.PLATFORM_STAFF_SSO_REQUIRED === "true";
}
