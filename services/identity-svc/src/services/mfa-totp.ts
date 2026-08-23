/**
 * Thin TOTP wrapper. We use the `otpauth` library (RFC 6238) configured for
 * 6-digit codes / 30s period / SHA-1 (the default Google Authenticator profile).
 *
 * Caller is responsible for encrypting the secret at rest via @aivo/security.
 */
import { Secret, TOTP } from "otpauth";

const TOTP_ISSUER = process.env.TOTP_ISSUER || "AIVO Learning";
const TOTP_PERIOD = 30;
const TOTP_DIGITS = 6;
const TOTP_ALGORITHM = "SHA1";

export interface TotpEnrollment {
  base32Secret: string;
  otpauthUrl: string;
}

export function generateTotpSecret(accountLabel: string): TotpEnrollment {
  const secret = new Secret({ size: 20 });
  const totp = new TOTP({
    issuer: TOTP_ISSUER,
    label: accountLabel,
    algorithm: TOTP_ALGORITHM,
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD,
    secret,
  });
  return { base32Secret: secret.base32, otpauthUrl: totp.toString() };
}

/**
 * Validate a 6-digit TOTP code with a ±1-step tolerance window
 * (i.e. accepts codes from the previous, current, and next 30s window),
 * which absorbs ~30s of clock skew across server / phone.
 */
export function verifyTotpCode(base32Secret: string, code: string): boolean {
  return matchTotpCode(base32Secret, code) !== null;
}

/**
 * Like `verifyTotpCode`, but returns the MATCHED RFC-6238 timestep
 * (floor(now/period) + delta) instead of a boolean, so completion doors
 * can enforce one-accept-per-timestep (seventh red-team round: a stateless
 * boolean let one code mint multiple sessions inside its ±1-step window).
 * Returns null when the code doesn't match.
 */
export function matchTotpCode(
  base32Secret: string,
  code: string,
  at: number = Date.now(),
): number | null {
  if (!base32Secret || !/^\d{6}$/.test(String(code))) return null;
  const totp = new TOTP({
    issuer: TOTP_ISSUER,
    algorithm: TOTP_ALGORITHM,
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD,
    secret: Secret.fromBase32(base32Secret),
  });
  // ONE captured timestamp drives BOTH the otpauth validation and the
  // matched-timestep computation (eighth red-team round): two Date.now()
  // calls could straddle a 30s boundary and stamp the wrong step into the
  // replay ledger.
  const delta = totp.validate({ token: code, timestamp: at, window: 1 });
  if (delta === null) return null;
  return Math.floor(at / (TOTP_PERIOD * 1000)) + delta;
}

export function buildOtpauthUrl(accountLabel: string, base32Secret: string): string {
  const totp = new TOTP({
    issuer: TOTP_ISSUER,
    label: accountLabel,
    algorithm: TOTP_ALGORITHM,
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD,
    secret: Secret.fromBase32(base32Secret),
  });
  return totp.toString();
}
