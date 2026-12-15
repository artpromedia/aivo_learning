import { SESSION } from "@/lib/env";
import type { PlatformSession } from "./claims";
import type { MfaVerifyResult } from "./identity";

/**
 * One definition of the session a completed platform MFA challenge mints —
 * shared by the code door (/api/auth/mfa) and the WebAuthn door
 * (/api/auth/mfa/webauthn/verify) so the two factors can never drift
 * (red-team round 4, gap B). The ONLY cookie a platform MFA completion ever
 * produces is the host-only aivo_platform_session written from this value;
 * no customer aivo_session exists on this plane.
 */
export function buildVerifiedPlatformSession(
  result: Extract<MfaVerifyResult, { ok: true }>,
  cfAccessEmail?: string | null,
): PlatformSession {
  return {
    userId: result.userId,
    role: result.role,
    tenantId: result.tenantId ?? null,
    accessToken: result.accessToken,
    permissions: result.permissions,
    name: result.name,
    ...(cfAccessEmail ? { cfAccessEmail } : {}),
    audience: SESSION.audience,
    issuer: SESSION.issuer,
    mfa: true,
    assuranceLevel: "aal2",
    issuedAt: Math.floor(Date.now() / 1000),
  };
}
