/**
 * B10 — Speech Discovery EDUCATIONAL communication probes.
 *
 * Today the Discovery Speech section depends entirely on external therapist
 * evidence (therapist_assessments, discipline 'speech' — the governed
 * CLINICAL source). This module adds a small, versioned catalog of
 * educational communication tasks an adult administers and records —
 * receptive follow-direction, expressive label/describe, pragmatics
 * turn-taking — plus the specialist-review queue over them.
 *
 * Invariants (schema-enforced where possible, checked again here):
 *   - every probe is `source: educational_probe`, `evidenceClass:
 *     educational`, `clinicalClaim: false`; no write path (review included)
 *     can relabel one as clinical evidence — a body carrying a clinical
 *     relabel key is refused (`clinical_relabel_forbidden`);
 *   - outcomes are DESCRIPTIVE (observed / partial / not_observed /
 *     not_attempted) and the assistance level is recorded SEPARATELY — never
 *     a score, grade, age equivalent or diagnosis;
 *   - the learning profile reports `educationalProbe` and `clinicalEvidence`
 *     provenance as two separate sections; a probe never satisfies the Speech
 *     external-evidence requirement and never changes coverage.
 *
 * Pure helpers (catalog, validation, relabel guard, provenance composition)
 * have no IO; the DB functions at the bottom are tenant-scoped by the
 * caller's learner lookup.
 */
import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import {
  SPEECH_PROBE_ASSISTANCE_LEVELS,
  SPEECH_PROBE_DOMAINS,
  SPEECH_PROBE_EVIDENCE_CLASS,
  SPEECH_PROBE_OUTCOMES,
  SPEECH_PROBE_REVIEW_DECISIONS,
  SPEECH_PROBE_SOURCE,
  speechEducationalProbes,
  speechProbeReviews,
  type SpeechProbeAssistanceLevel,
  type SpeechProbeDomain,
  type SpeechProbeOutcome,
  type SpeechProbeReviewDecision,
} from "@aivo/db";
import { loadGovernedSpeechAssessment, speechCoverageEvidence } from "./speech-sel-producer.js";

export const SPEECH_PROBE_CATALOG_VERSION = 1;

export interface SpeechProbeDefinition {
  key: string;
  version: number;
  domain: SpeechProbeDomain;
  taskKind: "follow_direction" | "label" | "describe" | "turn_taking" | "greeting_response";
  title: string;
  /** What the adult says/does. Plain classroom language; no clinical instrument. */
  adultScript: string;
  /** What is recorded as the learner's response (structured keys the response may carry). */
  responseFields: readonly string[];
  /** What each descriptive outcome means for THIS task. */
  outcomeGuide: Record<SpeechProbeOutcome, string>;
}

const OUTCOME_GUIDE_ACTION: Record<SpeechProbeOutcome, string> = {
  observed: "completed the task as asked",
  partial: "completed part of the task",
  not_observed: "did not complete the task on this occasion",
  not_attempted: "the task was not presented or the learner declined",
};

export const SPEECH_PROBE_CATALOG: readonly SpeechProbeDefinition[] = Object.freeze([
  {
    key: "receptive.follow_direction.one_step",
    version: 1,
    domain: "receptive",
    taskKind: "follow_direction",
    title: "Follow a one-step direction",
    adultScript: "Say once, without gesture: \"Touch the blue circle.\"",
    responseFields: ["actionTaken", "latencySeconds", "repeatsNeeded"],
    outcomeGuide: OUTCOME_GUIDE_ACTION,
  },
  {
    key: "receptive.follow_direction.two_step",
    version: 1,
    domain: "receptive",
    taskKind: "follow_direction",
    title: "Follow a two-step direction",
    adultScript: "Say once, without gesture: \"Pick up the pencil, then put it in the cup.\"",
    responseFields: ["stepsCompleted", "order", "repeatsNeeded"],
    outcomeGuide: { ...OUTCOME_GUIDE_ACTION, partial: "completed one of the two steps, or both out of order" },
  },
  {
    key: "expressive.label.common_objects",
    version: 1,
    domain: "expressive",
    taskKind: "label",
    title: "Name three common objects",
    adultScript: "Show three familiar classroom objects one at a time and ask \"What is this?\"",
    responseFields: ["labelsGiven", "labelsExpected", "modality"],
    outcomeGuide: { ...OUTCOME_GUIDE_ACTION, observed: "named all three objects (speech, sign or AAC all count)", partial: "named one or two" },
  },
  {
    key: "expressive.describe.picture_scene",
    version: 1,
    domain: "expressive",
    taskKind: "describe",
    title: "Describe a picture scene",
    adultScript: "Show a busy picture and say \"Tell me what is happening.\"",
    responseFields: ["utteranceCount", "longestUtteranceWords", "modality"],
    outcomeGuide: { ...OUTCOME_GUIDE_ACTION, observed: "produced two or more connected ideas about the scene", partial: "named items without describing an action" },
  },
  {
    key: "pragmatics.turn_taking.conversation",
    version: 1,
    domain: "pragmatics",
    taskKind: "turn_taking",
    title: "Take turns in a short conversation",
    adultScript: "Start a three-turn exchange about something the learner likes; wait for each turn.",
    responseFields: ["turnsTaken", "turnsOffered", "waitedForTurn"],
    outcomeGuide: { ...OUTCOME_GUIDE_ACTION, observed: "took three turns and waited for each", partial: "took one or two turns, or interrupted" },
  },
  {
    key: "pragmatics.greeting_response",
    version: 1,
    domain: "pragmatics",
    taskKind: "greeting_response",
    title: "Respond to a greeting",
    adultScript: "Greet the learner by name and wait up to ten seconds.",
    responseFields: ["responded", "modality", "latencySeconds"],
    outcomeGuide: { ...OUTCOME_GUIDE_ACTION, observed: "returned the greeting (speech, sign, AAC, gesture)", partial: "oriented toward the adult without a greeting" },
  },
]);

export function speechProbeDefinition(key: unknown, version?: unknown): SpeechProbeDefinition | null {
  if (typeof key !== "string") return null;
  const def = SPEECH_PROBE_CATALOG.find((p) => p.key === key) ?? null;
  if (!def) return null;
  if (version !== undefined && version !== def.version) return null;
  return def;
}

/**
 * Keys whose presence in a client body would be an attempt to assert or
 * relabel clinical meaning. Refused on record AND on review — the schema's
 * CHECK constraints are the last line; this is the first.
 */
const CLINICAL_RELABEL_KEYS = new Set([
  "source",
  "evidenceClass",
  "evidence_class",
  "clinicalClaim",
  "clinical_claim",
  "provenance",
  "diagnosis",
  "diagnoses",
  "disorder",
  "severity",
  "clinical",
  "clinicalEvidence",
  "clinical_evidence",
  "therapistAssessmentId",
  "instrumentVersion",
  "standardScore",
  "percentile",
  "ageEquivalent",
  "gradeEquivalent",
]);

export function clinicalRelabelKeys(body: unknown): string[] {
  if (!body || typeof body !== "object" || Array.isArray(body)) return [];
  const found: string[] = [];
  for (const k of Object.keys(body as Record<string, unknown>)) {
    if (CLINICAL_RELABEL_KEYS.has(k) || /^clinical/i.test(k) || /diagnos/i.test(k)) found.push(k);
  }
  return found;
}

export interface SpeechProbeRecordInput {
  probeKey: string;
  probeVersion: number;
  outcome: SpeechProbeOutcome;
  assistanceLevel: SpeechProbeAssistanceLevel;
  response: Record<string, unknown>;
  sessionRef: string | null;
  idempotencyKey: string;
}

export type SpeechProbeValidation =
  | { ok: true; input: SpeechProbeRecordInput; definition: SpeechProbeDefinition }
  | { ok: false; code: "probe_unknown" | "probe_version_mismatch" | "outcome_invalid" | "assistance_level_invalid" | "response_invalid" | "idempotency_key_invalid" | "session_ref_invalid"; detail: string };

const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9._:-]{1,128}$/;
const MAX_RESPONSE_BYTES = 2_048;
const MAX_RESPONSE_NOTE = 500;

export function validateSpeechProbeRecord(body: unknown): SpeechProbeValidation {
  const b = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
  const def = speechProbeDefinition(b.probeKey);
  if (!def) return { ok: false, code: "probe_unknown", detail: "probeKey is not in the educational probe catalog" };
  if (b.probeVersion !== undefined && b.probeVersion !== def.version) {
    return { ok: false, code: "probe_version_mismatch", detail: `catalog serves version ${def.version}` };
  }
  if (!(SPEECH_PROBE_OUTCOMES as readonly string[]).includes(b.outcome as string)) {
    return { ok: false, code: "outcome_invalid", detail: `outcome must be one of ${SPEECH_PROBE_OUTCOMES.join(", ")}` };
  }
  if (!(SPEECH_PROBE_ASSISTANCE_LEVELS as readonly string[]).includes(b.assistanceLevel as string)) {
    return { ok: false, code: "assistance_level_invalid", detail: `assistanceLevel must be one of ${SPEECH_PROBE_ASSISTANCE_LEVELS.join(", ")}` };
  }
  const response = b.response === undefined ? {} : b.response;
  if (!response || typeof response !== "object" || Array.isArray(response)) {
    return { ok: false, code: "response_invalid", detail: "response must be an object" };
  }
  const resp = response as Record<string, unknown>;
  if (JSON.stringify(resp).length > MAX_RESPONSE_BYTES) {
    return { ok: false, code: "response_invalid", detail: `response exceeds ${MAX_RESPONSE_BYTES} bytes` };
  }
  if (resp.note !== undefined && (typeof resp.note !== "string" || resp.note.length > MAX_RESPONSE_NOTE)) {
    return { ok: false, code: "response_invalid", detail: `response.note must be a string of at most ${MAX_RESPONSE_NOTE} chars` };
  }
  const relabel = clinicalRelabelKeys(resp);
  if (relabel.length > 0) {
    return { ok: false, code: "response_invalid", detail: `response may not carry clinical fields (${relabel.join(", ")})` };
  }
  if (typeof b.idempotencyKey !== "string" || !IDEMPOTENCY_KEY_RE.test(b.idempotencyKey)) {
    return { ok: false, code: "idempotency_key_invalid", detail: "idempotencyKey must match ^[A-Za-z0-9._:-]{1,128}$" };
  }
  if (b.sessionRef !== undefined && b.sessionRef !== null && (typeof b.sessionRef !== "string" || b.sessionRef.length > 200)) {
    return { ok: false, code: "session_ref_invalid", detail: "sessionRef must be a string of at most 200 chars" };
  }
  return {
    ok: true,
    definition: def,
    input: {
      probeKey: def.key,
      probeVersion: def.version,
      outcome: b.outcome as SpeechProbeOutcome,
      assistanceLevel: b.assistanceLevel as SpeechProbeAssistanceLevel,
      response: resp,
      sessionRef: typeof b.sessionRef === "string" ? b.sessionRef : null,
      idempotencyKey: b.idempotencyKey,
    },
  };
}

/** Canonical digest of the probe content a same-key replay must repeat. */
export function speechProbeRequestDigest(input: SpeechProbeRecordInput): string {
  const canonical = JSON.stringify([
    input.probeKey,
    input.probeVersion,
    input.outcome,
    input.assistanceLevel,
    Object.keys(input.response)
      .sort()
      .map((k) => [k, input.response[k]]),
    input.sessionRef,
  ]);
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

export function isSpeechProbeReviewDecision(v: unknown): v is SpeechProbeReviewDecision {
  return typeof v === "string" && (SPEECH_PROBE_REVIEW_DECISIONS as readonly string[]).includes(v);
}

/** The wire shape of one probe — provenance stated on every row, never derived client-side. */
export function speechProbeWire(row: any, review?: any | null) {
  return {
    probeId: row.id,
    learnerId: row.learnerId,
    probeKey: row.probeKey,
    probeVersion: row.probeVersion,
    domain: row.domain,
    taskKind: row.taskKind,
    outcome: row.outcome,
    assistanceLevel: row.assistanceLevel,
    response: row.response ?? {},
    administeredRole: row.administeredRole,
    sessionRef: row.sessionRef ?? null,
    source: SPEECH_PROBE_SOURCE,
    evidenceClass: SPEECH_PROBE_EVIDENCE_CLASS,
    clinicalClaim: false,
    reviewStatus: row.reviewStatus,
    review: review
      ? {
          reviewId: review.id,
          decision: review.decision,
          note: review.note ?? null,
          reviewerRole: review.reviewerRole,
          provenance: SPEECH_PROBE_SOURCE,
          reviewedAt: review.createdAt instanceof Date ? review.createdAt.toISOString() : review.createdAt,
        }
      : null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
  };
}

/* ------------------------------ Provenance ------------------------------ */

export interface SpeechEvidenceProvenance {
  learnerId: string;
  educationalProbe: {
    source: typeof SPEECH_PROBE_SOURCE;
    evidenceClass: typeof SPEECH_PROBE_EVIDENCE_CLASS;
    clinicalClaim: false;
    count: number;
    pendingReviewCount: number;
    reviewedCount: number;
    byDomain: Record<SpeechProbeDomain, { count: number; observedIndependent: number; observedWithSupport: number; notObserved: number }>;
    latestAt: string | null;
  };
  clinicalEvidence: {
    source: "therapist_assessment";
    evidenceClass: "clinical";
    present: boolean;
    sufficiency: "sufficient" | "provisional" | null;
    completedAt: string | null;
  };
  /** The one sentence every consumer may show next to these sections. */
  statement: string;
}

export const SPEECH_PROVENANCE_STATEMENT =
  "Educational probes describe how the learner handled classroom communication tasks; they are not a clinical or diagnostic finding, do not satisfy the Speech external-evidence requirement, and are reported separately from any speech-language professional's assessment.";

/** PURE: compose the provenance view from loaded rows. */
export function composeSpeechEvidenceProvenance(input: {
  learnerId: string;
  probes: Array<{ domain: string; outcome: string; assistanceLevel: string; reviewStatus: string; createdAt: Date | string }>;
  clinical: { completedAt: string | null; sufficiency: "sufficient" | "provisional" } | null;
}): SpeechEvidenceProvenance {
  const byDomain = Object.fromEntries(
    SPEECH_PROBE_DOMAINS.map((d) => [d, { count: 0, observedIndependent: 0, observedWithSupport: 0, notObserved: 0 }]),
  ) as SpeechEvidenceProvenance["educationalProbe"]["byDomain"];
  let latest: string | null = null;
  let pending = 0;
  let reviewed = 0;
  for (const p of input.probes) {
    const d = byDomain[p.domain as SpeechProbeDomain];
    if (d) {
      d.count++;
      if (p.outcome === "observed") {
        if (p.assistanceLevel === "independent") d.observedIndependent++;
        else d.observedWithSupport++;
      } else if (p.outcome === "not_observed") {
        d.notObserved++;
      }
    }
    if (p.reviewStatus === "reviewed") reviewed++;
    else pending++;
    const at = p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt);
    if (!latest || at > latest) latest = at;
  }
  return {
    learnerId: input.learnerId,
    educationalProbe: {
      source: SPEECH_PROBE_SOURCE,
      evidenceClass: SPEECH_PROBE_EVIDENCE_CLASS,
      clinicalClaim: false,
      count: input.probes.length,
      pendingReviewCount: pending,
      reviewedCount: reviewed,
      byDomain,
      latestAt: latest,
    },
    clinicalEvidence: {
      source: "therapist_assessment",
      evidenceClass: "clinical",
      present: input.clinical !== null,
      sufficiency: input.clinical?.sufficiency ?? null,
      completedAt: input.clinical?.completedAt ?? null,
    },
    statement: SPEECH_PROVENANCE_STATEMENT,
  };
}

/* --------------------------------- DB ---------------------------------- */

export type RecordSpeechProbeResult =
  | { ok: true; probe: any; deduped: boolean }
  | { ok: false; code: "idempotency_key_conflict" };

/**
 * Record one probe. Same (tenant, learner, idempotencyKey) → the stored row
 * (deduped) when the content digest matches, else `idempotency_key_conflict`.
 */
export async function recordSpeechProbe(
  db: any,
  scope: { tenantId: string; learnerId: string; administeredBy: string | null; administeredRole: string },
  input: SpeechProbeRecordInput,
  definition: SpeechProbeDefinition,
): Promise<RecordSpeechProbeResult> {
  const digest = speechProbeRequestDigest(input);
  const where = and(
    eq(speechEducationalProbes.tenantId, scope.tenantId),
    eq(speechEducationalProbes.learnerId, scope.learnerId),
    eq(speechEducationalProbes.idempotencyKey, input.idempotencyKey),
  );
  const [existing] = await db.select().from(speechEducationalProbes).where(where).limit(1);
  if (existing) {
    return existing.requestDigest === digest ? { ok: true, probe: existing, deduped: true } : { ok: false, code: "idempotency_key_conflict" };
  }
  const [row] = await db
    .insert(speechEducationalProbes)
    .values({
      tenantId: scope.tenantId,
      learnerId: scope.learnerId,
      probeKey: input.probeKey,
      probeVersion: input.probeVersion,
      domain: definition.domain,
      taskKind: definition.taskKind,
      outcome: input.outcome,
      assistanceLevel: input.assistanceLevel,
      response: input.response,
      administeredBy: scope.administeredBy,
      administeredRole: scope.administeredRole,
      sessionRef: input.sessionRef,
      source: SPEECH_PROBE_SOURCE,
      evidenceClass: SPEECH_PROBE_EVIDENCE_CLASS,
      reviewStatus: "pending",
      idempotencyKey: input.idempotencyKey,
      requestDigest: digest,
    })
    .onConflictDoNothing()
    .returning();
  if (row) return { ok: true, probe: row, deduped: false };
  const [winner] = await db.select().from(speechEducationalProbes).where(where).limit(1);
  return winner.requestDigest === digest ? { ok: true, probe: winner, deduped: true } : { ok: false, code: "idempotency_key_conflict" };
}

export async function loadSpeechProbe(db: any, probeId: string): Promise<any | null> {
  const [row] = await db.select().from(speechEducationalProbes).where(eq(speechEducationalProbes.id, probeId)).limit(1);
  return row ?? null;
}

export async function loadSpeechProbeReview(db: any, probeId: string): Promise<any | null> {
  const [row] = await db.select().from(speechProbeReviews).where(eq(speechProbeReviews.probeId, probeId)).limit(1);
  return row ?? null;
}

export async function listSpeechProbesForLearner(db: any, learnerId: string, filter?: { reviewStatus?: "pending" | "reviewed" }): Promise<any[]> {
  const conds = [eq(speechEducationalProbes.learnerId, learnerId)];
  if (filter?.reviewStatus) conds.push(eq(speechEducationalProbes.reviewStatus, filter.reviewStatus));
  return db.select().from(speechEducationalProbes).where(and(...conds)).orderBy(desc(speechEducationalProbes.createdAt));
}

export type ReviewSpeechProbeResult =
  | { ok: true; probe: any; review: any }
  | { ok: false; code: "probe_already_reviewed" | "probe_not_found" };

/**
 * One specialist decision per probe, atomically with the probe's
 * review_status flip (pending → reviewed compare-and-set: exactly one
 * winner under concurrency). The probe's source / evidence class are never
 * written here — a review cannot relabel educational evidence.
 */
export async function reviewSpeechProbe(
  db: any,
  input: { probeId: string; tenantId: string; reviewerId: string | null; reviewerRole: string; decision: SpeechProbeReviewDecision; note: string | null },
): Promise<ReviewSpeechProbeResult> {
  return db.transaction(async (tx: any) => {
    const [probe] = await tx.select().from(speechEducationalProbes).where(eq(speechEducationalProbes.id, input.probeId)).limit(1).for("update");
    if (!probe) return { ok: false as const, code: "probe_not_found" as const };
    if (probe.reviewStatus !== "pending") return { ok: false as const, code: "probe_already_reviewed" as const };
    const [won] = await tx
      .update(speechEducationalProbes)
      .set({ reviewStatus: "reviewed" })
      .where(and(eq(speechEducationalProbes.id, input.probeId), eq(speechEducationalProbes.reviewStatus, "pending")))
      .returning();
    if (!won) return { ok: false as const, code: "probe_already_reviewed" as const };
    const [review] = await tx
      .insert(speechProbeReviews)
      .values({
        probeId: input.probeId,
        tenantId: input.tenantId,
        reviewerId: input.reviewerId,
        reviewerRole: input.reviewerRole,
        decision: input.decision,
        note: input.note,
        provenance: SPEECH_PROBE_SOURCE,
      })
      .returning();
    return { ok: true as const, probe: won, review };
  });
}

/** The learner's Speech evidence provenance: educational probes AND the governed clinical source, separately. */
export async function loadSpeechEvidenceProvenance(db: any, learnerId: string): Promise<SpeechEvidenceProvenance> {
  const probes = await listSpeechProbesForLearner(db, learnerId);
  const speech = await loadGovernedSpeechAssessment(db, learnerId);
  let clinical: { completedAt: string | null; sufficiency: "sufficient" | "provisional" } | null = null;
  if (speech) {
    const [coverage] = speechCoverageEvidence(speech);
    const sufficiency = coverage && coverage.status === "governed" ? coverage.sufficiency : "provisional";
    const completedAt = (speech as { completedAt?: string | null }).completedAt ?? null;
    clinical = { completedAt, sufficiency };
  }
  return composeSpeechEvidenceProvenance({ learnerId, probes, clinical });
}
