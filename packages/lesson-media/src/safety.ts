/**
 * Learner-safety audits (design §22; ADR 0017 Decision 5).
 *
 * Two independent gates:
 *  1. `FORBIDDEN_LEARNER_VOCABULARY` — clinical/internal language that may
 *     never reach a learner-facing string (narration, captions, on-screen
 *     text, key ideas, transcript, accessibility descriptions).
 *  2. `assertNoForbiddenIdentityKeys` — payload/key audit that rejects
 *     objects carrying learner-identity fields anywhere a cache key, job
 *     payload or provider request is built.
 *
 * Both fail CLOSED: an unsafe storyboard is never served quietly.
 */

/**
 * Mirrors the platform's learner-safe copy audit (design §22): diagnoses,
 * IEP/plan language, functioning levels, percentiles, deficit labels and
 * internal jargon. Case-insensitive; matched against every learner-visible
 * explainer string.
 */
export const FORBIDDEN_LEARNER_VOCABULARY: RegExp = new RegExp(
  [
    "\\biep\\b",
    "\\b504\\b",
    "diagnos",
    "\\badhd\\b",
    "autis",
    "dyslex",
    "dyscalc",
    "disabilit",
    "deficit",
    "impair",
    "percentile",
    "\\bfunctioning[-_ ]level\\b",
    "\\bmastery[-_ ](?:band|level|score|trend|percent(?:age)?)\\b",
    "grade[- ]equivalent",
    "accommodation",
    "intervention",
    "remedial",
    "below grade",
    "special needs",
    "\\bsped\\b",
    "clinical",
    "therap",
    "medicat",
  ].join("|"),
  "i",
);

export interface LeakAuditFinding {
  path: string;
  match: string;
  text: string;
}

/** Scan one string; returns the first forbidden match or null. */
export function findForbiddenVocabulary(text: string): string | null {
  const m = FORBIDDEN_LEARNER_VOCABULARY.exec(text);
  return m ? m[0] : null;
}

/**
 * Walk every string in a learner-visible payload and collect forbidden
 * vocabulary findings. Used by the composer (fail closed), the service
 * quality gate and the release-gate tests.
 */
export function auditLearnerVisibleStrings(value: unknown, path = "$"): LeakAuditFinding[] {
  const findings: LeakAuditFinding[] = [];
  if (typeof value === "string") {
    const match = findForbiddenVocabulary(value);
    if (match) findings.push({ path, match, text: value });
    return findings;
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => findings.push(...auditLearnerVisibleStrings(item, `${path}[${i}]`)));
    return findings;
  }
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      findings.push(...auditLearnerVisibleStrings(child, `${path}.${key}`));
    }
  }
  return findings;
}

/**
 * Identity/clinical keys that may never appear in cache-key inputs, queue
 * payloads, provider requests, storage keys or analytics labels. Key match
 * is case-insensitive and substring-based on the normalized key.
 */
export const FORBIDDEN_IDENTITY_KEY_FRAGMENTS: readonly string[] = [
  "learnerid",
  "learner_id",
  "learnername",
  "learner_name",
  "email",
  "firstname",
  "lastname",
  "first_name",
  "last_name",
  "dateofbirth",
  "date_of_birth",
  "dob", // "dob" spelled to avoid matching this source file itself
  "diagnos",
  "iep",
  "functioning",
  "accommodations",
  "mastery",
  "assessmentid",
  "assessment_id",
  "schoolid",
  "school_id",
  "tenantname",
  "tenant_name",
  "parentnote",
  "teachernote",
  "brainstate",
  "brain_state",
];

export interface IdentityKeyFinding {
  path: string;
  key: string;
  fragment: string;
}

/** Recursively audit object KEYS for forbidden identity fields. */
export function auditIdentityKeys(value: unknown, path = "$"): IdentityKeyFinding[] {
  const findings: IdentityKeyFinding[] = [];
  if (Array.isArray(value)) {
    value.forEach((item, i) => findings.push(...auditIdentityKeys(item, `${path}[${i}]`)));
    return findings;
  }
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const normalized = key.toLowerCase().replace(/[^a-z_]/g, "");
      const fragment = FORBIDDEN_IDENTITY_KEY_FRAGMENTS.find((f) => normalized.includes(f));
      if (fragment) findings.push({ path: `${path}.${key}`, key, fragment });
      findings.push(...auditIdentityKeys(child, `${path}.${key}`));
    }
  }
  return findings;
}

export class ExplainerSafetyError extends Error {
  constructor(
    public readonly reason: "forbidden_vocabulary" | "identity_leak",
    public readonly findings: Array<LeakAuditFinding | IdentityKeyFinding>,
  ) {
    super(`explainer safety audit failed: ${reason} (${findings.length} finding(s))`);
    this.name = "ExplainerSafetyError";
  }
}

/** Throw unless every learner-visible string in the payload is safe. */
export function assertLearnerSafeStrings(value: unknown): void {
  const findings = auditLearnerVisibleStrings(value);
  if (findings.length > 0) throw new ExplainerSafetyError("forbidden_vocabulary", findings);
}

/** Throw unless the payload carries no learner-identity keys. */
export function assertNoForbiddenIdentityKeys(value: unknown): void {
  const findings = auditIdentityKeys(value);
  if (findings.length > 0) throw new ExplainerSafetyError("identity_leak", findings);
}
