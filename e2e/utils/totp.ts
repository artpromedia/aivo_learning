/**
 * Time-based one-time codes (RFC 6238 over RFC 4226), the codes an
 * authenticator app shows. The staging journeys need them because account
 * entry v2 asks a staff adult for a fresh second factor before it issues a
 * session (identity-svc clerk-exchange answers 403 mfa_required), and the
 * page's "Confirm it's you" step enrols an authenticator from a setup key it
 * shows. The journey reads that key and answers with codes computed here.
 *
 * Defaults match what Clerk issues for an authenticator app: HMAC-SHA1,
 * 30-second steps, 6 digits, base32 setup key.
 */
import { createHmac } from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export const TOTP_PERIOD_SECONDS = 30;

/** Decode an RFC 4648 base32 setup key. Spaces, hyphens and padding are ignored; case is not significant. */
export function base32Decode(key: string): Buffer {
  const clean = key.replace(/[\s-]/g, "").replace(/=+$/, "").toUpperCase();
  if (clean.length === 0) throw new Error("totp: the setup key is empty");
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const index = BASE32_ALPHABET.indexOf(clean[i]);
    // The key is a secret: name the position, never the character.
    if (index < 0) throw new Error(`totp: the setup key is not base32 (position ${i + 1})`);
    buffer = (buffer << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >>> bits) & 0xff);
      buffer &= (1 << bits) - 1;
    }
  }
  return Buffer.from(out);
}

/** RFC 4226 HOTP for one counter value. */
export function hotp(key: Buffer, counter: number, digits = 6): string {
  if (!Number.isSafeInteger(counter) || counter < 0) throw new Error("totp: the counter must be a non-negative integer");
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac("sha1", key).update(message).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const binary =
    ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(binary % 10 ** digits).padStart(digits, "0");
}

/** The time step a moment falls in. */
export function totpCounter(atMs: number, periodSeconds = TOTP_PERIOD_SECONDS): number {
  return Math.floor(atMs / 1000 / periodSeconds);
}

/** RFC 6238 TOTP for a base32 setup key at a moment (milliseconds since the epoch). */
export function totp(base32Key: string, atMs: number, digits = 6, periodSeconds = TOTP_PERIOD_SECONDS): string {
  return hotp(base32Decode(base32Key), totpCounter(atMs, periodSeconds), digits);
}

/**
 * How long to wait before typing a code so that (a) it comes from a later
 * time step than `afterCounter`, when given, because a verifier may refuse a
 * code it has already accepted, and (b) at least `marginMs` of its step is
 * left, so the code cannot expire between typing and checking.
 */
export function msUntilUsableStep(
  nowMs: number,
  opts: { afterCounter?: number; marginMs?: number; periodSeconds?: number } = {},
): number {
  const periodMs = (opts.periodSeconds ?? TOTP_PERIOD_SECONDS) * 1000;
  const margin = opts.marginMs ?? 3000;
  let at = nowMs;
  if (opts.afterCounter !== undefined && totpCounter(at, periodMs / 1000) <= opts.afterCounter) {
    at = (opts.afterCounter + 1) * periodMs;
  }
  const stepEnd = (Math.floor(at / periodMs) + 1) * periodMs;
  if (stepEnd - at < margin) at = stepEnd;
  return at - nowMs;
}
