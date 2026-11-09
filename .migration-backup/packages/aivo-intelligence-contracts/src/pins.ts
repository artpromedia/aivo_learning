/**
 * Version-pin grammar (Workstream A5, GL-A5-5).
 *
 * The plane grew three hash dialects for "which exact content was this":
 * `sha256:`-prefixed digests (readiness snapshots, model artifacts), bare
 * hex-64 (VersionPins.sha256), and unmarked FNV-1a 64-bit fingerprints
 * (item-pool snapshots) — a bare 16-hex FNV value is indistinguishable from
 * a truncated digest, and comparisons across producers silently never match.
 *
 * This module is the ONE grammar. Two distinct, algorithm-marked forms:
 *
 *   content digest        `sha256:<hex64>`   — cryptographic content address
 *   snapshot fingerprint  `fnv1a64-<hex16>`  — cheap drift detector, NEVER a
 *                                              content address (the marker
 *                                              makes masquerading impossible)
 *
 * plus the curriculum pin `cv-<hex16>` produced by curriculum-svc.
 * Normalizers accept the legacy bare forms and emit the marked form;
 * anything else is rejected — fail closed, never guess an algorithm.
 */

const HEX64 = /^[0-9a-f]{64}$/;
const HEX16 = /^[0-9a-f]{16}$/;

export const CONTENT_DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
export const SNAPSHOT_FINGERPRINT_RE = /^fnv1a64-[0-9a-f]{16}$/;
export const CURRICULUM_VERSION_RE = /^cv-[0-9a-f]{16}$/;

export function isContentDigest(pin: string): boolean {
  return CONTENT_DIGEST_RE.test(pin);
}

export function isSnapshotFingerprint(pin: string): boolean {
  return SNAPSHOT_FINGERPRINT_RE.test(pin);
}

export function isCurriculumVersion(pin: string): boolean {
  return CURRICULUM_VERSION_RE.test(pin);
}

/** Canonical `sha256:<hex64>` from a marked or legacy bare-hex digest. */
export function normalizeContentDigest(input: string): string {
  const value = input.trim().toLowerCase();
  if (CONTENT_DIGEST_RE.test(value)) return value;
  if (HEX64.test(value)) return `sha256:${value}`;
  throw new Error(`not a content digest: ${input}`);
}

/** Bare hex of a content digest (storage columns that predate the marker). */
export function contentDigestHex(pin: string): string {
  return normalizeContentDigest(pin).slice("sha256:".length);
}

/** Canonical `fnv1a64-<hex16>` from a marked or legacy bare fingerprint. */
export function normalizeSnapshotFingerprint(input: string): string {
  const value = input.trim().toLowerCase();
  if (SNAPSHOT_FINGERPRINT_RE.test(value)) return value;
  if (HEX16.test(value)) return `fnv1a64-${value}`;
  throw new Error(`not a snapshot fingerprint: ${input}`);
}

/**
 * Same-fingerprint check across marked/legacy forms — the comparison every
 * drift gate should use so a marked producer still matches a session that
 * pinned the bare legacy form.
 */
export function snapshotFingerprintsEqual(a: string, b: string): boolean {
  return normalizeSnapshotFingerprint(a) === normalizeSnapshotFingerprint(b);
}

export type VersionPinKind =
  | "content-digest"
  | "snapshot-fingerprint"
  | "curriculum-version"
  | "unknown";

/** Classification for audits — "unknown" is a finding, not a fallback. */
export function classifyVersionPin(pin: string): VersionPinKind {
  const value = pin.trim().toLowerCase();
  if (CONTENT_DIGEST_RE.test(value) || HEX64.test(value)) return "content-digest";
  if (SNAPSHOT_FINGERPRINT_RE.test(value)) return "snapshot-fingerprint";
  if (CURRICULUM_VERSION_RE.test(value)) return "curriculum-version";
  // A bare hex16 is ambiguous by construction (fingerprint or truncated
  // digest?) — that ambiguity is exactly what the marked forms remove, so
  // it classifies as unknown rather than being guessed at.
  return "unknown";
}
