/**
 * Learner stage-PIN hashing — scrypt (Node built-in, no extra dependency).
 *
 * The kid-safe PIN is a 4-digit secret with low intrinsic entropy, so the value
 * is NEVER stored or logged in the clear: we persist `scrypt(pin, salt)` as
 * `scrypt$<saltHex>$<hashHex>` on the learner row. Production should additionally
 * front this with identity-svc's lockout (learner_pin_credentials); this module
 * is the in-process equivalent the web BFF uses against its own Postgres/PGlite.
 */
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { normalizeLearnerPin } from "@aivo/security/learner-pin-policy";

const SCRYPT_KEYLEN = 32;

function scrypt(pin: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(pin, salt, SCRYPT_KEYLEN, (err, derived) => (err ? reject(err) : resolve(derived)));
  });
}

/**
 * Normalize + validate a raw PIN against the SHARED learner-PIN contract
 * (`@aivo/security/learner-pin-policy`): 4–6 digits. Returns null when invalid.
 * Re-exported under the legacy name so existing call sites are unchanged; the
 * single rule keeps this surface in lockstep with identity-svc's pin-login.
 */
export function normalizePin(raw: unknown): string | null {
  return normalizeLearnerPin(raw);
}

/** Hash a PIN for storage. Caller must pass a normalized 4-digit PIN. */
export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scrypt(pin, salt);
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}

/** Constant-time verify of a raw PIN against a stored `scrypt$salt$hash` value. */
export async function verifyPin(pin: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) return false;
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const derived = await scrypt(pin, Buffer.from(saltHex, "hex"));
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}
