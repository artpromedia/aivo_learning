/**
 * Log-safe references to direct identifiers (SEC-3, red team 2026-11-04).
 *
 * Log lines must never carry an email address. When a log line needs to
 * correlate events about the same address (a failed reset email, an SSO
 * rejection), log `emailHash: emailLogHash(email)` — the same 12-hex-char
 * sha256 prefix of the trimmed, lower-cased address comms-svc already logs
 * as `toHash` (services/comms-svc/src/lib/address-hash.ts), so one address
 * correlates across services. Prefer the user id whenever one exists.
 *
 * scripts/ci/check-log-pii.mjs fails CI when a log call in any
 * services/<svc>/src or apps/<app>/src tree passes an email or
 * recipient-address value (`email`, `to: payload.to`, `{ to }`).
 */
import { createHash } from "node:crypto";

export function emailLogHash(address: unknown): string | null {
  if (typeof address !== "string") return null;
  const normalized = address.trim().toLowerCase();
  if (!normalized) return null;
  return createHash("sha256").update(normalized).digest("hex").slice(0, 12);
}
