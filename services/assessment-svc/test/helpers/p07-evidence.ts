/**
 * Sanitized evidence recorder for the P07 four-area certification suite
 * (review REVIEW-2026-09-23.md §P07; map maps/P07.md "Proposed evidence
 * record"). One JSONL line per executed case, schema
 * `aivo.p07-four-area-certification-case/v1`.
 *
 * The record proves WHICH journey the certification exercised — executed case
 * ids, the reviewed bank + calibration digests, the governing profile revision
 * (hashed), the four-area coverage STATES and the consumer contract versions —
 * and NOTHING a learner answered or that identifies a person: no learner
 * answers, item text, prompts, choices, guardian notes, e-mails, tokens or raw
 * UUIDs. Every id is a tenant-scoped sha256 digest; every value is scanned for
 * forbidden content before it is written (`p07EvidenceViolations`), and
 * `recordP07Case` REFUSES to write a record that trips the scan — a leak fails
 * the case, it never lands in the attestation.
 *
 * Recording is opt-in: with `AIVO_P07_EVIDENCE_DIR` set (the cert leg exports
 * it) the line is appended to `<dir>/assessment-svc.p07.jsonl`; without it the
 * scan still runs (so every case asserts its own sanitization) and nothing is
 * written. The DB-certification attestation already binds the source SHA and
 * case verdicts; this file is the four-area-specific, sanitized companion.
 */
import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

export const P07_EVIDENCE_SCHEMA = "aivo.p07-four-area-certification-case/v1";
export const P07_SERVICE = "assessment-svc";
export const P07_SUITE = "test/p07-four-area-certification.test.ts";

/** The eight required case ids (review §P07). */
export const P07_CASE_IDS = [
  "P07-C1",
  "P07-C2",
  "P07-C3",
  "P07-C4",
  "P07-C5",
  "P07-C6",
  "P07-C7",
  "P07-C8",
] as const;
export type P07CaseId = (typeof P07_CASE_IDS)[number];

/** Tenant-scoped, non-reversible id digest — the only way an id enters evidence. */
export function hashId(...parts: Array<string | null | undefined>): string {
  return createHash("sha256").update(parts.filter((p) => p != null).join("\u0000"), "utf8").digest("hex").slice(0, 16);
}

/** Stable sha256 over canonical text (for a consumer-contract field-set digest). */
export function digestOf(value: unknown): string {
  return `sha256:${createHash("sha256").update(canonical(value), "utf8").digest("hex")}`;
}

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical(obj[k])}`)
    .join(",")}}`;
}

export interface P07CaseEvidence {
  caseId: P07CaseId;
  /** Human title of the executed test (must itself be free of ids / e-mails). */
  title: string;
  /** Number of asserting checks the case made — recorded, never trusted as a gate. */
  assertions: number;
  bank: { bankId: string; bankVersion: string; contentHash: string; snapshotHashes?: string[] } | null;
  calibration: { artifactId: string; digest: string; scope: "test_only" | "production"; status: string } | null;
  /** Governing / seeded revisions, hashed (sha256(tenant + revision)[0:16]). */
  profileRevisions?: Array<{
    revisionDigest: string;
    profileVersion: number | null;
    reviewStatus: string | null;
    guardianReviewStatus?: string | null;
    basis?: string | null;
  }>;
  /** Four-area coverage as key→state (NO counts, θ, levels or answers). */
  coverage?: Record<string, string>;
  /** The consumer contracts the case asserted (versions / role lists / digests). */
  consumerContracts?: Record<string, unknown>;
  /** Free-form, sanitized notes about what was proven (no ids / private content). */
  notes?: Record<string, unknown>;
}

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const JWT_RE = /eyJ[A-Za-z0-9_-]{6,}/;
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
/** Keys that would carry a learner answer, item content or an adult-private note. */
const FORBIDDEN_KEYS = new Set([
  "answer",
  "answerKey",
  "answer_key",
  "response",
  "responses",
  "prompt",
  "choices",
  "note",
  "reviewNote",
  "guardianReviewNote",
  "email",
  "learnerId",
  "tenantId",
  "revisionId",
  "userId",
]);

/**
 * Walk `value` and return every reason it is NOT safe to persist as evidence.
 * A record with a non-empty result must never be written.
 */
export function p07EvidenceViolations(value: unknown, keyPath = "$"): string[] {
  const out: string[] = [];
  if (typeof value === "string") {
    if (EMAIL_RE.test(value)) out.push(`${keyPath}: looks like an e-mail`);
    if (JWT_RE.test(value)) out.push(`${keyPath}: looks like a JWT`);
    if (UUID_RE.test(value)) out.push(`${keyPath}: contains a raw UUID (hash ids before recording)`);
    return out;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => out.push(...p07EvidenceViolations(v, `${keyPath}[${i}]`)));
    return out;
  }
  if (value !== null && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(k)) out.push(`${keyPath}.${k}: forbidden key`);
      out.push(...p07EvidenceViolations(v, `${keyPath}.${k}`));
    }
  }
  return out;
}

/** The source SHA the run is bound to (attestation binds the real one too). */
function sourceSha(): string | null {
  const sha = process.env.AIVO_P07_SOURCE_SHA ?? process.env.GITHUB_SHA ?? null;
  return sha && /^[0-9a-f]{7,64}$/i.test(sha) ? sha : null;
}

/**
 * Record one sanitized case line. Throws if the record trips the sanitization
 * scan (the case then fails, as intended). Returns the full written record so
 * the test can assert on it.
 */
export function recordP07Case(evidence: P07CaseEvidence): Record<string, unknown> {
  const record = {
    schema: P07_EVIDENCE_SCHEMA,
    service: P07_SERVICE,
    suite: P07_SUITE,
    sourceSha: sourceSha(),
    recordedAt: new Date().toISOString(),
    ...evidence,
  };
  const violations = p07EvidenceViolations(record);
  if (violations.length > 0) {
    throw new Error(`P07 evidence for ${evidence.caseId} is not sanitized:\n  ${violations.join("\n  ")}`);
  }
  const dir = process.env.AIVO_P07_EVIDENCE_DIR;
  if (dir) {
    mkdirSync(dir, { recursive: true });
    appendFileSync(path.join(dir, `${P07_SERVICE}.p07.jsonl`), `${JSON.stringify(record)}\n`, "utf8");
  }
  return record;
}

/** Pull every `itemPoolSnapshotHash` (a hex digest) out of a session state. */
export function snapshotHashesOf(state: unknown, out: string[] = []): string[] {
  if (Array.isArray(state)) {
    for (const v of state) snapshotHashesOf(v, out);
  } else if (state !== null && typeof state === "object") {
    for (const [k, v] of Object.entries(state)) {
      if (k === "itemPoolSnapshotHash" && typeof v === "string" && /^[0-9a-f]{8,}$/i.test(v) && !out.includes(v)) out.push(v);
      else snapshotHashesOf(v, out);
    }
  }
  return out;
}
