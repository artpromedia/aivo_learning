/**
 * F4 — reviewer assignments and signed review records
 * (docs/product-success/feature-contracts.md#f4).
 *
 *   * an assignment is separately permissioned (PLATFORM_ADMIN) and carries
 *     an independence attestation; a model identity or a service identity
 *     (`service:*`, `model:*`, `tutor:*`, literal "service") is refused with
 *     NOT_A_HUMAN_REVIEWER — the model that produced the teaching can never
 *     sign off on the measurement of it;
 *   * a review record is attributed to the human reviewer and signed with
 *     the platform's keyed receipt HMAC (`@aivo/security` receipt-signing,
 *     AIVO_RECEIPT_SIGNING_KEY_V<N>) over (protocolId, protocolVersion,
 *     analysisDigest, verdict, reviewerUserId, signedAt). No key ⇒ no review
 *     (fail closed), never an unsigned record.
 */
import { and, eq } from "drizzle-orm";
import {
  MEASUREMENT_REVIEWER_ROLES,
  measurementReviewRecords,
  measurementReviewerAssignments,
} from "@aivo/db";
import {
  signReceipt,
  verifyReceiptSignature,
  type ReceiptSignature,
  type SigningKeyring,
} from "@aivo/security";
import { MeasurementConflict, UUID_RE, invalid, notFound } from "./errors.js";
import type { ProtocolRow } from "./protocols.js";

export type AssignmentRow = typeof measurementReviewerAssignments.$inferSelect;
export type ReviewRow = typeof measurementReviewRecords.$inferSelect;
export type ReviewerRole = (typeof MEASUREMENT_REVIEWER_ROLES)[number];

export const REVIEW_VERDICTS = ["reviewed_consistent", "reviewed_with_findings", "refused"] as const;
export type ReviewVerdict = (typeof REVIEW_VERDICTS)[number];

const NON_HUMAN_PREFIXES = ["service:", "model:", "tutor:"];

/** A reviewer must be a human user id — never a service, model or tutor identity. */
export function isHumanReviewerId(id: unknown): boolean {
  if (typeof id !== "string") return false;
  const trimmed = id.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower === "service" || lower === "model" || lower === "tutor") return false;
  return !NON_HUMAN_PREFIXES.some((p) => lower.startsWith(p));
}

export interface IndependenceAttestation {
  affiliation: string;
  conflictsDeclared: string[];
  attestedAt: string;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

export function validateAttestation(a: unknown): string[] {
  const f: string[] = [];
  if (!isPlainObject(a)) return ["independenceAttestation"];
  if (typeof a.affiliation !== "string" || !a.affiliation.trim()) f.push("independenceAttestation.affiliation");
  if (!Array.isArray(a.conflictsDeclared) || a.conflictsDeclared.some((c) => typeof c !== "string")) f.push("independenceAttestation.conflictsDeclared");
  if (typeof a.attestedAt !== "string" || Number.isNaN(Date.parse(a.attestedAt))) f.push("independenceAttestation.attestedAt");
  return f;
}

export async function assignReviewer(
  db: any,
  protocol: ProtocolRow,
  input: { reviewerUserId: string; reviewerRole: ReviewerRole; independenceAttestation: IndependenceAttestation },
  assignedBy: string,
): Promise<{ assignment: AssignmentRow; replayed: boolean }> {
  const fields: string[] = [];
  if (typeof input.reviewerUserId !== "string" || !input.reviewerUserId.trim()) fields.push("reviewerUserId");
  if (!(MEASUREMENT_REVIEWER_ROLES as readonly string[]).includes(input.reviewerRole)) fields.push("reviewerRole");
  fields.push(...validateAttestation(input.independenceAttestation));
  if (fields.length) throw invalid("reviewer assignment is invalid", fields);
  if (!isHumanReviewerId(input.reviewerUserId)) {
    throw new MeasurementConflict(
      "NOT_A_HUMAN_REVIEWER",
      "a reviewer must be a human user; model, tutor and service identities cannot review outcome measurement",
      409,
      ["reviewerUserId"],
    );
  }
  const reviewerUserId = input.reviewerUserId.trim();
  const [existing] = await db
    .select()
    .from(measurementReviewerAssignments)
    .where(
      and(
        eq(measurementReviewerAssignments.protocolId, protocol.id),
        eq(measurementReviewerAssignments.reviewerUserId, reviewerUserId),
        eq(measurementReviewerAssignments.reviewerRole, input.reviewerRole),
        eq(measurementReviewerAssignments.status, "active"),
      ),
    )
    .limit(1);
  if (existing) return { assignment: existing, replayed: true };
  const [assignment] = await db
    .insert(measurementReviewerAssignments)
    .values({
      protocolId: protocol.id,
      reviewerUserId,
      reviewerRole: input.reviewerRole,
      independenceAttestation: {
        affiliation: input.independenceAttestation.affiliation.trim(),
        conflictsDeclared: input.independenceAttestation.conflictsDeclared,
        attestedAt: input.independenceAttestation.attestedAt,
      },
      assignedBy,
      status: "active",
    })
    .returning();
  return { assignment, replayed: false };
}

/** The caller's ACTIVE assignment on this protocol, or null. */
export async function activeAssignmentFor(db: any, protocolId: string, reviewerUserId: string): Promise<AssignmentRow | null> {
  const [row] = await db
    .select()
    .from(measurementReviewerAssignments)
    .where(
      and(
        eq(measurementReviewerAssignments.protocolId, protocolId),
        eq(measurementReviewerAssignments.reviewerUserId, reviewerUserId),
        eq(measurementReviewerAssignments.status, "active"),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function listAssignments(db: any, protocolId: string): Promise<AssignmentRow[]> {
  return db.select().from(measurementReviewerAssignments).where(eq(measurementReviewerAssignments.protocolId, protocolId));
}

export interface ReviewSignatureFields {
  protocolId: string;
  protocolVersion: number;
  analysisDigest: string;
  verdict: string;
  reviewerUserId: string;
  signedAt: string;
}

/** Stored form: `hmac-sha256:v<key>:<hex>` (fits the 128-char column). */
export function signReviewRecord(fields: ReviewSignatureFields, keyring: SigningKeyring): string {
  const sig = signReceipt(
    { protocolId: fields.protocolId, protocolVersion: fields.protocolVersion, analysisDigest: fields.analysisDigest, verdict: fields.verdict, reviewerUserId: fields.reviewerUserId },
    keyring,
    fields.reviewerUserId,
    fields.signedAt,
  );
  return `${sig.alg}:v${sig.keyVersion}:${sig.signature}`;
}

/** Issue-list verification of a stored review signature. */
export function verifyReviewSignature(
  fields: ReviewSignatureFields,
  stored: string,
  keyring: SigningKeyring,
): { valid: boolean; issues: string[] } {
  const m = /^(hmac-sha256):v(\d+):([0-9a-f]+)$/.exec(stored ?? "");
  if (!m) return { valid: false, issues: ["malformed signature"] };
  const payload = { protocolId: fields.protocolId, protocolVersion: fields.protocolVersion, analysisDigest: fields.analysisDigest, verdict: fields.verdict, reviewerUserId: fields.reviewerUserId };
  const probe = signReceipt(payload, { keys: { 0: "probe" }, activeVersion: 0 }, fields.reviewerUserId, fields.signedAt);
  const sig: ReceiptSignature = {
    alg: "hmac-sha256",
    keyVersion: Number(m[2]),
    signer: fields.reviewerUserId,
    signedAt: fields.signedAt,
    payloadSha256: probe.payloadSha256,
    signature: m[3],
  };
  return verifyReceiptSignature(payload, sig, keyring);
}

export interface ReviewInput {
  assignmentId: string;
  analysisDigest: string;
  verdict: ReviewVerdict;
  findings: unknown[];
}

export async function recordReview(
  db: any,
  protocol: ProtocolRow,
  assignment: AssignmentRow,
  input: ReviewInput,
  keyring: SigningKeyring,
): Promise<{ review: ReviewRow; replayed: boolean }> {
  const fields: string[] = [];
  if (typeof input.assignmentId !== "string" || !UUID_RE.test(input.assignmentId)) fields.push("assignmentId");
  if (typeof input.analysisDigest !== "string" || !/^[0-9a-f]{16,80}$/.test(input.analysisDigest)) fields.push("analysisDigest");
  if (!(REVIEW_VERDICTS as readonly string[]).includes(input.verdict)) fields.push("verdict");
  if (input.findings !== undefined && !Array.isArray(input.findings)) fields.push("findings");
  if (fields.length) throw invalid("review is invalid", fields);
  if (assignment.id !== input.assignmentId || assignment.protocolId !== protocol.id || assignment.status !== "active") {
    throw notFound("ASSIGNMENT_NOT_FOUND", "no active assignment with this id for the caller on this protocol");
  }
  const [existing] = await db
    .select()
    .from(measurementReviewRecords)
    .where(and(eq(measurementReviewRecords.assignmentId, assignment.id), eq(measurementReviewRecords.analysisDigest, input.analysisDigest)))
    .limit(1);
  if (existing) {
    if (existing.verdict === input.verdict) return { review: existing, replayed: true };
    throw new MeasurementConflict("ALREADY_REVIEWED", "this reviewer already recorded a different verdict for this analysis digest");
  }
  const signedAt = new Date();
  const signature = signReviewRecord(
    {
      protocolId: protocol.id,
      protocolVersion: protocol.version,
      analysisDigest: input.analysisDigest,
      verdict: input.verdict,
      reviewerUserId: assignment.reviewerUserId,
      signedAt: signedAt.toISOString(),
    },
    keyring,
  );
  const [review] = await db
    .insert(measurementReviewRecords)
    .values({
      protocolId: protocol.id,
      assignmentId: assignment.id,
      protocolVersion: protocol.version,
      analysisDigest: input.analysisDigest,
      verdict: input.verdict,
      findings: input.findings ?? [],
      signature,
      signedAt,
    })
    .returning();
  return { review, replayed: false };
}

/** Attributed view: the reviewer id travels with the record, never a model. */
export function reviewView(review: ReviewRow, assignment: Pick<AssignmentRow, "reviewerUserId" | "reviewerRole">) {
  return {
    id: review.id,
    protocolId: review.protocolId,
    assignmentId: review.assignmentId,
    protocolVersion: review.protocolVersion,
    analysisDigest: review.analysisDigest,
    verdict: review.verdict,
    findings: review.findings,
    signature: review.signature,
    signedAt: review.signedAt,
    attributedTo: { reviewerUserId: assignment.reviewerUserId, reviewerRole: assignment.reviewerRole, kind: "human" },
    createdAt: review.createdAt,
  };
}
