/**
 * Keyed, rotatable pseudonymization (Workstream A3, GL-A3-5).
 *
 * Before this, "anonymized" research exports assigned positional P-numbers —
 * unstable across runs (the same learner became a different participant every
 * export, destroying longitudinal validity) while ROW ORDER could still link
 * them back. This primitive gives:
 *
 *  - STABILITY: the same (subject, scope) under the same key version always
 *    maps to the same pseudonym, so longitudinal analysis works;
 *  - UNLINKABILITY ACROSS SCOPES: pseudonyms are HMAC-SHA256 over
 *    (scope, subject), so a research pseudonym cannot be joined against a
 *    telemetry pseudonym without the key;
 *  - ROTATION: keys are versioned (AIVO_PSEUDONYM_KEY_V<N>); the emitted
 *    form carries its key version (`p2_ab12…`), and re-keying is
 *    re-exporting under the new active version. Old exports stay internally
 *    consistent and unjoinable to new ones.
 *
 * The key is a SECRET: without it a pseudonym is not reversible and not
 * linkable. Never derive pseudonyms from unkeyed hashes of ids.
 */
import { createHmac } from "node:crypto";

export interface PseudonymKeyring {
  /** Key material by version, e.g. { 1: "…", 2: "…" }. */
  keys: Record<number, string>;
  /** Version new pseudonyms are minted under. */
  activeVersion: number;
}

/** Load the keyring from AIVO_PSEUDONYM_KEY_V<N> env vars; null when none. */
export function keyringFromEnv(env: NodeJS.ProcessEnv = process.env): PseudonymKeyring | null {
  const keys: Record<number, string> = {};
  let max = 0;
  for (const [name, value] of Object.entries(env)) {
    const match = /^AIVO_PSEUDONYM_KEY_V(\d+)$/.exec(name);
    if (match && value) {
      const version = Number(match[1]);
      keys[version] = value;
      if (version > max) max = version;
    }
  }
  if (max === 0) return null;
  return { keys, activeVersion: max };
}

/**
 * Stable scoped pseudonym under the keyring's active version:
 * `p<version>_<hex16>`. Throws when the keyring lacks the active key —
 * pseudonymization must fail closed, never fall back to raw or unkeyed ids.
 */
export function pseudonymFor(
  subjectId: string,
  scope: string,
  keyring: PseudonymKeyring,
): string {
  const version = keyring.activeVersion;
  const key = keyring.keys[version];
  if (!key) {
    throw new Error(`pseudonym key v${version} is not configured`);
  }
  if (!subjectId || !scope) {
    throw new Error("pseudonymFor requires a subjectId and a scope");
  }
  if (subjectId.includes("\u0000") || scope.includes("\u0000")) {
    throw new Error("pseudonymFor inputs must not contain NUL");
  }
  // NUL-separated so (scope, subject) pairs can never splice into each other
  // ("a b"+"c" vs "a"+"b c" must not collide).
  const digest = createHmac("sha256", key)
    .update(`${scope}\u0000${subjectId}`)
    .digest("hex");
  return `p${version}_${digest.slice(0, 16)}`;
}

/** Key version a pseudonym was minted under; null when not a pseudonym. */
export function pseudonymKeyVersion(pseudonym: string): number | null {
  const match = /^p(\d+)_[0-9a-f]{16}$/.exec(pseudonym);
  return match ? Number(match[1]) : null;
}
