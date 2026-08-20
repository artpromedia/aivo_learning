/**
 * Pure model for the pre-auth Invitation Gate (DDR-0001, handoff §02) — split
 * from the screen so the node test runner asserts the masking and title
 * mapping without importing react-native.
 */
/** Mask an addressee for a pre-auth surface: never the full address. */
export function maskEmail(email: string | null | undefined): string | null {
  if (!email || !email.includes("@")) return null;
  const [user, domain] = email.split("@");
  const head = user.slice(0, 1);
  return `${head}${"•".repeat(Math.max(2, Math.min(user.length - 1, 3)))}@${domain}`;
}

/** Reason → mobile.pages.inviteGate title key for the unavailable branch.
 *  invalid/unknown/revoked share ONE title — enumeration-safe by design. */
export const UNAVAILABLE_TITLE: Record<string, string> = {
  invalid: "unavailableTitle",
  unknown: "unavailableTitle",
  revoked: "unavailableTitle",
  expired: "expiredTitle",
  consumed: "consumedTitle",
  rate_limited: "rateLimitedTitle",
  offline: "offlineTitle",
  server_error: "serverErrorTitle",
};

/** Reason → body key. Explicit (not `${reason}Body`): snake_case reasons and
 *  camelCase catalog keys diverge — the handoff snippet's interpolation would
 *  have produced the nonexistent `rate_limitedBody` and failed loudly in dev. */
export const UNAVAILABLE_BODY: Record<string, string> = {
  invalid: "invalidBody",
  unknown: "unknownBody",
  revoked: "revokedBody",
  expired: "expiredBody",
  consumed: "consumedBody",
  rate_limited: "rateLimitedBody",
  offline: "offlineBody",
  server_error: "serverErrorBody",
};
