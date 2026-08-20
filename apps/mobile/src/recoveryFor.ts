/**
 * One HTTP-outcome → recovery-state mapping for every destination screen
 * (AIVO-DR-0021-C §06, handoff §03.5). Screens use this instead of bespoke
 * branching so a 403 is never rendered as a generic "something went wrong":
 * the typed API envelope survives all the way to a named, testable surface.
 *
 * | HTTP / condition            | State                                   |
 * |-----------------------------|-----------------------------------------|
 * | 401                         | session-expired (sign-in, returnTo held)|
 * | 403                         | forbidden                               |
 * | 403 + code:"REVOKED"        | revoked                                 |
 * | 404                         | not-found — NEVER substitute a record   |
 * | 409                         | consumed (tokens) / conflict (writes)   |
 * | 410                         | expired                                 |
 * | 429                         | rate-limited (honor Retry-After)        |
 * | 502/503/504                 | upstream-unavailable                    |
 * | other 5xx                   | server-error                            |
 * | body fails validation       | invalid-response                        |
 * | fetch throws / offline      | offline                                 |
 */
import type { RecoveryKind } from "@mobile/components/RecoveryCard";

/**
 * Upstream HTTP status carried by the typed Result envelope (SVC_<n> codes,
 * AIVO-…-<n> refs) — lets a screen map a failed api.* call through
 * `recoveryFor` instead of collapsing every failure into a generic error.
 */
export function statusFromResultEnvelope(res: { error?: { code?: string; ref?: string } }): number | null {
  const m = /(\b[45]\d\d\b)/.exec(`${res.error?.code ?? ""} ${res.error?.ref ?? ""}`);
  return m ? Number(m[1]) : null;
}

export function recoveryFor(e: {
  status?: number;
  code?: string;
  offline?: boolean;
  invalid?: boolean;
  /** 409 means `consumed` for single-use tokens, `conflict` for writes. */
  conflictKind?: "consumed" | "conflict";
}): RecoveryKind {
  if (e.offline) return "offline";
  if (e.invalid) return "invalid-response";
  switch (e.status) {
    case 401:
      return "session-expired";
    case 403:
      return e.code === "REVOKED" ? "revoked" : "forbidden";
    case 404:
      return "not-found";
    case 409:
      return e.conflictKind ?? "consumed";
    case 410:
      return "expired";
    case 429:
      return "rate-limited";
    case 502:
    case 503:
    case 504:
      return "upstream-unavailable";
    default:
      return (e.status ?? 500) >= 500 ? "server-error" : "not-found";
  }
}
