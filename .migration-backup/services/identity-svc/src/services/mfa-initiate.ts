/**
 * Decide and start an MFA challenge for a user during a password login.
 * Picks the strongest enrolled factor:
 *   1. WebAuthn passkey (when ADMIN_ENTERPRISE.STRONG_MFA is on AND a credential exists)
 *   2. TOTP authenticator app (when user.mfaMethod === 'totp')
 *   3. Email OTP (default fallback)
 */
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { webauthnCredentials } from "@aivo/db";
import { ADMIN_ENTERPRISE, signJWT, type AuthSurface, type MfaChallengeJWT } from "@aivo/security";

export type MfaMethod = "email" | "totp" | "webauthn";

export interface MfaChallenge {
  mfaToken: string;
  mfaMethod: MfaMethod;
}

async function signMfaToken(
  userId: string,
  email: string,
  method: MfaMethod,
  surface: AuthSurface,
  provider: string,
): Promise<string> {
  const claims: MfaChallengeJWT = {
    sub: userId,
    tenantId: "",
    role: "",
    email,
    purpose: "mfa",
    mfaMethod: method,
    // Red-team round 3: the challenge is BOUND to the surface that issued
    // it. The public completion doors refuse "platform" challenges and the
    // internal-key-gated platform door accepts only them.
    authSurface: surface,
    // Primary-auth provider (round 9): the completion door stamps the
    // session's amr/provider from this, so a Google-then-MFA session claims
    // "oidc", never "pwd". Default "password" for the password doors.
    provider,
    // One-time challenge id (round 7): the completion doors consume it
    // atomically with the mint — one challenge, at most one session.
    jti: crypto.randomBytes(16).toString("base64url"),
  };
  return signJWT<MfaChallengeJWT>(claims, "15m");
}

export async function pickMfaMethod(
  db: any,
  user: { id: string; mfaMethod: string | null },
): Promise<MfaMethod> {
  if (ADMIN_ENTERPRISE.STRONG_MFA) {
    const [cred] = await db
      .select({ id: webauthnCredentials.id })
      .from(webauthnCredentials)
      .where(eq(webauthnCredentials.userId, user.id))
      .limit(1);
    if (cred) return "webauthn";
  }
  if (user.mfaMethod === "totp") return "totp";
  return "email";
}

/**
 * Returns a signed mfaToken + the picked method. Caller MUST send an email
 * OTP themselves (via createAndSendMfaCode) only when the returned method
 * is "email" — TOTP / WebAuthn are stateless and don't need a side-effect.
 * `surface` names the login door that started the challenge; it is stamped
 * into the token and enforced by the completion doors.
 */
export async function initiateMfa(
  db: any,
  user: { id: string; email: string; mfaMethod: string | null },
  surface: AuthSurface,
  /** How the primary auth was performed (round 9). Default "password". */
  provider = "password",
): Promise<MfaChallenge> {
  const method = await pickMfaMethod(db, user);
  const mfaToken = await signMfaToken(user.id, user.email, method, surface, provider);
  return { mfaToken, mfaMethod: method };
}
