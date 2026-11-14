/**
 * Constant-time secret comparison for strings.
 *
 * `===` / `!==` on a secret returns as soon as the first byte differs, so the
 * response time leaks how much of a guess was right. `timingSafeEqual` alone
 * throws on a length mismatch (and a length check before it leaks the
 * length). Hashing both sides to a fixed-length SHA-256 digest first makes
 * the comparison constant time over the digest, independent of where the
 * inputs differ and of their lengths.
 *
 * Use this for every comparison of a presented credential against a
 * configured secret (shared tokens, webhook secrets, fixture tokens). For
 * the internal service secret use `matchesInternalServiceToken` (every
 * configured name) or `matchesLegacyInternalSecret` (one specific value)
 * from ./internal-service-token.ts, which are built on these.
 *
 * This module imports only node:crypto, so it is safe to load from the
 * side-effect-free `@aivo/security/internal-service-token` subpath.
 */
import { createHash, timingSafeEqual } from "node:crypto";

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * True when `presented` and `expected` are the same non-empty string.
 * Returns false (never throws) for a missing, empty or non-string input on
 * either side, so an unconfigured secret can never match an empty header.
 */
export function timingSafeEqualString(presented: unknown, expected: unknown): boolean {
  if (typeof presented !== "string" || typeof expected !== "string") return false;
  if (presented.length === 0 || expected.length === 0) return false;
  return timingSafeEqual(digest(presented), digest(expected));
}

/**
 * True when `presented` equals ANY of `candidates` (empty candidates are
 * skipped). Every candidate is compared, so the time taken does not reveal
 * which one matched or how many there are before it.
 */
export function timingSafeEqualAny(presented: unknown, candidates: readonly unknown[]): boolean {
  if (typeof presented !== "string" || presented.length === 0) return false;
  const presentedDigest = digest(presented);
  let matched = false;
  for (const candidate of candidates) {
    if (typeof candidate !== "string" || candidate.length === 0) continue;
    if (timingSafeEqual(presentedDigest, digest(candidate))) matched = true;
  }
  return matched;
}
