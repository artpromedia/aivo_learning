import type { Result } from "../contracts/types";

/**
 * C01: a 403 that carries one of these family-svc policy reasons is an
 * AUTHORITATIVE decision about this reader's grant (it expired, was revoked
 * or suspended, or lacks the sensitive category), not a setup state. It is
 * surfaced as the error it is — with `details.policy` — never flattened into
 * a "success" with an empty list. `policy.denied_no_grant` (no relationship
 * yet / grant not synced) keeps the setup-tolerant empty degrade.
 * `authorization_unavailable` — family-svc could not DECIDE the read and
 * failed closed — is not a setup state either: a read that could not be
 * authorized must not render as "no data yet".
 */
const AUTHORITATIVE_POLICY_DENIALS = [
  "policy.denied_status_expired",
  "policy.denied_status_revoked",
  "policy.denied_status_suspended",
  "policy.denied_sensitivity",
  "authorization_unavailable",
];
export function isAuthoritativePolicyDenial(res: Result<unknown>): boolean {
  if (res.status !== "error" || !res.error) return false;
  const policy = (res.error as { details?: { policy?: unknown } }).details?.policy;
  return typeof policy === "string" && AUTHORITATIVE_POLICY_DENIALS.includes(policy);
}
