/**
 * Purpose-limited bearer token for the attachment surface (WS8).
 *
 * HELP_ATTACH_READ_TOKEN grants exactly two things: downloading CLEAN
 * attachment bytes and invoking the maintenance endpoint. It deliberately
 * NEVER falls back to INTERNAL_SERVICE_TOKEN — the broad platform token no
 * longer unlocks attachment bytes, so a leak of that widely-shared secret
 * can't exfiltrate support uploads. Unset token ⇒ the grant is disabled.
 */
import { createHash, timingSafeEqual } from "node:crypto";

export function hasAttachmentScopedToken(authorizationHeader: string | null): boolean {
  const expected = process.env.HELP_ATTACH_READ_TOKEN;
  if (!expected) return false;
  const auth = authorizationHeader ?? "";
  if (!auth.startsWith("Bearer ")) return false;
  // SHA-256 digests are a fixed length, so the compare is constant time and
  // does not reveal the configured token's length either.
  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();
  return timingSafeEqual(digest(auth.slice(7)), digest(expected));
}
