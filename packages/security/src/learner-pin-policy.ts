/**
 * Shared learner-PIN contract — the single source of truth for what a valid
 * learner PIN is and when an account locks, across every surface that does
 * PIN login.
 *
 * The platform has two PIN login surfaces by deployment architecture:
 *   - apps/web (the Next.js BFF, on PGlite/Postgres) — `learners.pin_hash`
 *     (scrypt), verified by `signInLearner`.
 *   - identity-svc (the microservice spine, on Postgres) — `learner_pin_
 *     credentials` (argon2), verified by `POST /api/auth/pin-login`.
 *
 * Their storage + hashing stay per-surface (they own separate databases and
 * the web bundle deliberately avoids the argon2 native dependency). What MUST
 * NOT drift is the *contract*: the accepted PIN shape and the brute-force
 * lockout policy. Both surfaces import these so the two logins behave
 * identically — e.g. a 6-digit PIN accepted by one is accepted by the other,
 * and "5 failures locks for 15 minutes" means the same thing everywhere.
 */

/** A learner PIN is 4–6 digits. */
export const LEARNER_PIN_MIN_DIGITS = 4;
export const LEARNER_PIN_MAX_DIGITS = 6;
export const LEARNER_PIN_REGEX = /^\d{4,6}$/;

/** Validate + normalize a raw PIN. Returns the trimmed PIN, or null if it is
 *  not 4–6 digits. The single validation gate both surfaces call. */
export function normalizeLearnerPin(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const pin = raw.trim();
  return LEARNER_PIN_REGEX.test(pin) ? pin : null;
}

/** True when `raw` is a syntactically valid learner PIN. */
export function isValidLearnerPin(raw: unknown): raw is string {
  return normalizeLearnerPin(raw) !== null;
}

/**
 * Brute-force lockout policy (identical on both surfaces): after
 * LEARNER_PIN_LOCK_THRESHOLD failed attempts within LEARNER_PIN_LOCK_WINDOW_MS,
 * the account is locked for LEARNER_PIN_LOCK_MS. A 4–6 digit PIN has low
 * intrinsic entropy, so this is the primary defense against guessing.
 */
export const LEARNER_PIN_LOCK_THRESHOLD = 5;
export const LEARNER_PIN_LOCK_WINDOW_MS = 10 * 60 * 1000;
export const LEARNER_PIN_LOCK_MS = 15 * 60 * 1000;

/** Stored PIN-hash schemes in use across the two surfaces. */
export type PinHashScheme = "scrypt" | "argon2" | "unknown";

/** Identify how a stored PIN hash was produced (by its prefix), so logs and
 *  any future cross-surface verification can dispatch correctly. */
export function detectPinHashScheme(stored: string | null | undefined): PinHashScheme {
  if (!stored) return "unknown";
  if (stored.startsWith("scrypt$")) return "scrypt";
  if (stored.startsWith("$argon2")) return "argon2";
  return "unknown";
}
