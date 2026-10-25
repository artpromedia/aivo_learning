/**
 * B03 support access reason: district, sponsor and platform admins reaching
 * child-level learner data must say why. The reason travels as the
 * `x-support-reason` header (never in a request body) and is cached per
 * learner for the browser session so an admin is asked once per learner.
 */

export const SUPPORT_REASON_MIN = 10;
export const SUPPORT_REASON_MAX = 200;
const KEY_PREFIX = "aivo.supportReason.";

export type SupportReasonProblem = "tooShort" | "tooLong" | null;

export function validateSupportReason(raw: string): SupportReasonProblem {
  const n = raw.trim().length;
  if (n < SUPPORT_REASON_MIN) return "tooShort";
  if (n > SUPPORT_REASON_MAX) return "tooLong";
  return null;
}

/**
 * Header for a reason, or nothing. HTTP header values must be ISO-8859-1, so a
 * reason outside printable ASCII is percent-encoded rather than dropped.
 */
export function supportReasonHeader(reason: string | null | undefined): Record<string, string> {
  const value = reason?.trim();
  if (!value) return {};
  return { "x-support-reason": /^[\x20-\x7E]*$/.test(value) ? value : encodeURIComponent(value) };
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function getCachedSupportReason(learnerId: string): string | null {
  const v = storage()?.getItem(KEY_PREFIX + learnerId) ?? null;
  return v && validateSupportReason(v) === null ? v : null;
}

export function cacheSupportReason(learnerId: string, reason: string): void {
  storage()?.setItem(KEY_PREFIX + learnerId, reason.trim());
}

/** Roles that learning-svc only lets through child-level routes with a support reason (B03). */
const SUPPORT_REASON_ROLES = new Set(["platform_admin", "district_admin"]);

export function requiresSupportReason(role: string | null | undefined): boolean {
  return role != null && SUPPORT_REASON_ROLES.has(role);
}
