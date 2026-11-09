/**
 * Shared password-policy contract — the single source of truth for what a
 * valid account password is, across every surface that collects one.
 *
 * The full policy lives server-side in `password-policy.ts` (`evaluatePassword`:
 * length + strength + HaveIBeenPwned breach check + password-history reuse).
 * The breach and history checks need node crypto / the database, so clients
 * can't run them — but everything else CAN and MUST run identically on the
 * client, or the UI lies about the rules (e.g. a signup hint saying "at least
 * 8 characters" while the server rejects anything under 12 with a generic
 * "Password does not meet our policy").
 *
 * This module is therefore dependency-free on purpose (no node imports) so
 * web/mobile bundles can import it via `@aivo/security/password-policy-shared`
 * — the same pattern as `learner-pin-policy`. `evaluatePassword` builds on
 * `precheckPassword` below, so the two can never drift.
 */

/** Minimum password length for self-serve/public personas (parents, teachers,
 *  school staff). Surfaces that render a "at least N characters" hint MUST
 *  derive N from here (via {@link minLengthFor}), never from a copy literal. */
export const PASSWORD_MIN_LENGTH = 12;
/** Minimum password length for internal/privileged roles. */
export const PASSWORD_MIN_LENGTH_INTERNAL = 14;
/** Minimum acceptable strength bucket (0–4, zxcvbn-equivalent). */
export const PASSWORD_MIN_STRENGTH_SCORE = 3;

/** Roles held to the stricter internal policy (length + class diversity). */
export const INTERNAL_PASSWORD_POLICY_ROLES: ReadonlySet<string> = new Set([
  "PLATFORM_ADMIN",
  "DISTRICT_ADMIN",
  "SALES",
  "MARKETING",
  "CUSTOMER_CARE",
  "SUPPORT",
  "FINANCE",
  "DEVOPS",
  "ENGINEERING",
  "SECURITY",
]);

export type PasswordPolicyReason =
  | "too_short"
  | "too_weak"
  | "breached"
  | "reused"
  | "missing_diversity";

/** The subset of policy inputs that are known client-side. */
export interface PasswordPrecheckOptions {
  role?: string;
  email?: string | null;
  name?: string | null;
}

export interface PasswordPrecheckResult {
  ok: boolean;
  reasons: PasswordPolicyReason[];
  /** 0–4. Roughly matches zxcvbn's score buckets. */
  strengthScore: 0 | 1 | 2 | 3 | 4;
}

export function minLengthFor(role?: string): number {
  if (role && INTERNAL_PASSWORD_POLICY_ROLES.has(role)) return PASSWORD_MIN_LENGTH_INTERNAL;
  return PASSWORD_MIN_LENGTH;
}

export function isInternalRoleForPolicy(role: string): boolean {
  return INTERNAL_PASSWORD_POLICY_ROLES.has(role);
}

const COMMON_BLOCKLIST = [
  "password",
  "passw0rd",
  "letmein",
  "welcome",
  "qwerty",
  "111111",
  "iloveyou",
  "admin",
  "monkey",
  "dragon",
  "abc123",
  "trustno1",
  "sunshine",
  "princess",
  "starwars",
  "football",
  "baseball",
];

/** Number of distinct character classes (lower/upper/digit/symbol) used. */
export function countCharacterClasses(password: string): number {
  return [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^a-zA-Z0-9]/.test(password),
  ].filter(Boolean).length;
}

/**
 * Lightweight zxcvbn-equivalent: we score on length, character-class diversity,
 * dictionary-ish patterns, and personal-info inclusion. Returns a 0–4 bucket.
 */
export function estimateStrength(
  password: string,
  opts: PasswordPrecheckOptions = {},
): 0 | 1 | 2 | 3 | 4 {
  if (!password) return 0;
  const len = password.length;
  let entropy = 0;
  // Length bonus
  entropy += Math.min(len, 32) * 2;
  // Character classes
  entropy += countCharacterClasses(password) * 6;
  // Penalty: contains email local-part or name fragments
  const tokens: string[] = [];
  if (opts.email) tokens.push(opts.email.split("@")[0].toLowerCase());
  if (opts.name) tokens.push(...opts.name.toLowerCase().split(/\s+/));
  for (const t of tokens) {
    if (t && t.length >= 3 && password.toLowerCase().includes(t)) entropy -= 12;
  }
  // Penalty: long runs of repeats / sequences
  if (/(.)\1{2,}/.test(password)) entropy -= 8;
  if (/(?:0123|1234|2345|3456|4567|5678|6789|abcd|qwer|asdf)/i.test(password)) entropy -= 12;
  // Common-passwords cheap blocklist
  const lowered = password.toLowerCase();
  for (const blocked of COMMON_BLOCKLIST) {
    if (lowered === blocked || lowered.startsWith(blocked + "1") || lowered === blocked + "!") {
      entropy -= 30;
      break;
    }
  }
  // Bucket
  if (entropy < 18) return 0;
  if (entropy < 30) return 1;
  if (entropy < 42) return 2;
  if (entropy < 56) return 3;
  return 4;
}

/**
 * Client-safe policy precheck: everything `evaluatePassword` enforces except
 * the server-only breach + history lookups, with identical thresholds and
 * reason codes. Forms run this before submitting so users get specific,
 * actionable errors without a round-trip — and so client hints can never
 * drift from what the server actually enforces.
 */
export function precheckPassword(
  password: string,
  opts: PasswordPrecheckOptions = {},
): PasswordPrecheckResult {
  const reasons: PasswordPolicyReason[] = [];
  const minLen = minLengthFor(opts.role);
  if (!password || password.length < minLen) reasons.push("too_short");
  const score = estimateStrength(password, opts);
  if (score < PASSWORD_MIN_STRENGTH_SCORE) reasons.push("too_weak");
  // require at least 3 character classes for internal roles
  if (
    opts.role &&
    INTERNAL_PASSWORD_POLICY_ROLES.has(opts.role) &&
    countCharacterClasses(password) < 3
  ) {
    reasons.push("missing_diversity");
  }
  return { ok: reasons.length === 0, reasons, strengthScore: score };
}
