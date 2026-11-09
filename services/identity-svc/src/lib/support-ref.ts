/**
 * Support reference derivation (design contract 03): a short, non-PII hash of
 * the server request id, e.g. "AIVO-K4F7". Shown to the user on deterministic
 * and terminal auth failures; resolvable ONLY by searching server logs for
 * the ref (both the web bridge and this service log it beside the full
 * request id). Carries no identifier, timestamp, or account information by
 * construction.
 *
 * MUST stay byte-identical to apps/web/src/lib/auth/support-ref.ts — the web
 * bridge forwards its request id in x-request-id, so hashing the same id on
 * both tiers yields the SAME reference and one ref resolves both logs. The
 * shared test vector: supportRefFromRequestId("test-request-id") ===
 * "AIVO-QVAB".
 */
import crypto from "crypto";

/** Crockford base32 — no I/L/O/U, so refs are unambiguous when read aloud. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function supportRefFromRequestId(requestId: string): string {
  const digest = crypto.createHash("sha256").update(requestId, "utf8").digest();
  // First 20 bits → 4 base32 characters. Collisions across a triage window
  // are acceptable: the ref narrows a log search, it is not a unique key.
  let bits = (digest[0]! << 12) | (digest[1]! << 4) | (digest[2]! >> 4);
  let out = "";
  for (let i = 0; i < 4; i++) {
    out = ALPHABET[bits & 31] + out;
    bits >>= 5;
  }
  return `AIVO-${out}`;
}
