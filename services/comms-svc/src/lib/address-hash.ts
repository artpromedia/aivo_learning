import crypto from "node:crypto";

/**
 * Stable, non-reversible handle for an email address in logs: the first 12
 * hex chars of sha256(lowercase(trimmed address)). Lets operators correlate
 * log lines for one recipient without the logs holding the address itself.
 */
export function hashAddress(addr: unknown): string | null {
  if (typeof addr !== "string" || addr.length === 0) return null;
  return crypto.createHash("sha256").update(addr.trim().toLowerCase()).digest("hex").slice(0, 12);
}
