/**
 * Maps password-policy reason codes (from `@aivo/security/password-policy-shared`,
 * returned by identity-svc as `reasons[]` on a policy rejection) to the localized
 * `auth.passwordPolicy.*` messages, so every password form — signup, reset,
 * change-password — explains *why* a password was rejected instead of showing
 * the bare "Password does not meet our policy".
 */
import type { PasswordPolicyReason } from "@aivo/security/password-policy-shared";

const KEY_FOR_REASON: Record<PasswordPolicyReason, string> = {
  too_short: "tooShort",
  too_weak: "tooWeak",
  breached: "breached",
  reused: "reused",
  missing_diversity: "missingDiversity",
};

/** A next-intl translator scoped to the `auth.passwordPolicy` namespace. */
type PolicyTranslator = (key: string, values?: Record<string, string | number>) => string;

/**
 * Localized, user-actionable message for a set of policy reason codes.
 * Unknown codes (from a newer server) are skipped; returns null when nothing
 * usable remains so callers can fall back to their generic error copy.
 */
export function passwordPolicyMessage(
  t: PolicyTranslator,
  reasons: readonly string[] | undefined | null,
  minLength: number,
): string | null {
  if (!Array.isArray(reasons) || reasons.length === 0) return null;
  const parts = reasons
    .filter((r): r is PasswordPolicyReason => r in KEY_FOR_REASON)
    .map((r) => t(KEY_FOR_REASON[r], { min: minLength }));
  return parts.length > 0 ? parts.join(" ") : null;
}
