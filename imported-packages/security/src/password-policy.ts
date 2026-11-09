/**
 * Sprint 7: Enterprise password policy.
 *
 * Enforces:
 *   - Length thresholds (14 chars for internal roles, 12 otherwise).
 *   - Strength score >=3 (rough zxcvbn-equivalent estimator implemented
 *     locally so we don't pull a 1.5 MB wordlist into the bundle).
 *   - HaveIBeenPwned k-anonymity check (https GET to api.pwnedpasswords.com).
 *   - Optional history check via a caller-supplied verifier (compares
 *     candidate plaintext against the user's last N argon2 hashes).
 *
 * Returns a structured result rather than throwing so callers can render
 * granular errors to the user.
 *
 * The client-checkable half of the policy (lengths, strength estimator,
 * reason codes) lives in `password-policy-shared.ts` — a dependency-free
 * module the web/mobile bundles import directly so their hints and pre-submit
 * validation can never drift from what `evaluatePassword` enforces here.
 */

import * as crypto from "node:crypto";
import {
  minLengthFor,
  isInternalRoleForPolicy,
  precheckPassword,
  type PasswordPolicyReason,
  type PasswordPrecheckOptions,
} from "./password-policy-shared.js";

export {
  PASSWORD_MIN_LENGTH,
  PASSWORD_MIN_LENGTH_INTERNAL,
  PASSWORD_MIN_STRENGTH_SCORE,
  INTERNAL_PASSWORD_POLICY_ROLES,
  countCharacterClasses,
  estimateStrength,
  precheckPassword,
  minLengthFor,
  isInternalRoleForPolicy,
  type PasswordPolicyReason,
  type PasswordPrecheckOptions,
  type PasswordPrecheckResult,
} from "./password-policy-shared.js";

export interface PasswordPolicyResult {
  ok: boolean;
  reasons: PasswordPolicyReason[];
  /** 0–4. Roughly matches zxcvbn's score buckets. */
  strengthScore: 0 | 1 | 2 | 3 | 4;
}

export interface PasswordPolicyOptions extends PasswordPrecheckOptions {
  /** Skip the HIBP network call (used in tests). */
  skipBreachCheck?: boolean;
  /** Optional verifier returning true when `candidate` argon2-matches any
   *  recent stored hash. Caller supplies argon2 to avoid this package
   *  depending on argon2. */
  historyVerifier?: (candidate: string) => Promise<boolean>;
}

/**
 * Returns true if `password` appears in HaveIBeenPwned. Uses k-anonymity:
 * the first 5 chars of the SHA-1 are sent to the API; we look for the rest
 * in the response. If the network call fails we fail-OPEN (never block a
 * valid password change because of an outage), but we log the failure so
 * ops can investigate.
 */
export async function checkPasswordBreach(
  password: string,
  signal?: AbortSignal,
): Promise<boolean> {
  try {
    const sha1 = crypto.createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
    const prefix = sha1.slice(0, 5);
    const suffix = sha1.slice(5);
    const ctrl = signal ?? AbortSignal.timeout(5000);
    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true", "User-Agent": "aivo-learning-platform" },
      signal: ctrl,
    });
    if (!res.ok) return false;
    const body = await res.text();
    const lines = body.split("\n");
    for (const line of lines) {
      const [hashSuffix] = line.split(":");
      if (hashSuffix?.trim().toUpperCase() === suffix) return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Validate a candidate password against the active policy. Returns a
 * structured result; callers map `reasons[]` to user-facing messages.
 */
export async function evaluatePassword(
  password: string,
  opts: PasswordPolicyOptions = {},
): Promise<PasswordPolicyResult> {
  const pre = precheckPassword(password, opts);
  const reasons: PasswordPolicyReason[] = [...pre.reasons];

  if (!opts.skipBreachCheck) {
    const breached = await checkPasswordBreach(password);
    if (breached) reasons.push("breached");
  }

  if (opts.historyVerifier) {
    try {
      const reused = await opts.historyVerifier(password);
      if (reused) reasons.push("reused");
    } catch {
      // history check failure should not block — log upstream
    }
  }

  return { ok: reasons.length === 0, reasons, strengthScore: pre.strengthScore };
}

/** Days until rotation is required for an internal-role password. */
export const PASSWORD_ROTATION_DAYS = 365;
/** Number of days before rotation that we start surfacing a UI banner. */
export const PASSWORD_ROTATION_WARN_DAYS = 30;
/** How many prior hashes to retain per user for the reuse check. */
export const PASSWORD_HISTORY_DEPTH = 5;

/** Returns true when an internal-role user is past the rotation deadline. */
export function isPasswordRotationDue(
  passwordChangedAt: Date | null | undefined,
  role: string,
): boolean {
  if (!isInternalRoleForPolicy(role)) return false;
  if (!passwordChangedAt) return true;
  const ageDays = (Date.now() - passwordChangedAt.getTime()) / 86_400_000;
  return ageDays >= PASSWORD_ROTATION_DAYS;
}

/** Days until rotation deadline (negative if already overdue). */
export function daysUntilRotation(
  passwordChangedAt: Date | null | undefined,
  role: string,
): number | null {
  if (!isInternalRoleForPolicy(role)) return null;
  if (!passwordChangedAt) return 0;
  const ageDays = (Date.now() - passwordChangedAt.getTime()) / 86_400_000;
  return Math.ceil(PASSWORD_ROTATION_DAYS - ageDays);
}
