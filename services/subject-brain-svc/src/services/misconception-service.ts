/**
 * Learner misconception hypothesis lifecycle — async orchestration.
 *
 * Ties the PURE transition engine (`misconception-lifecycle.ts`) to
 * persistence (`MisconceptionRepository`). This is the "lifecycle service"
 * BUILD item: routes call these functions; the engine itself never touches
 * I/O, and this module never encodes lifecycle RULES — it only loads
 * state, calls the engine, and persists exactly what came back.
 */
import {
  applyDelayedVerification,
  ingestEvidence,
  refreshFromTopicMatch,
  startRemediation,
  type TransitionRecord,
} from "./misconception-lifecycle.js";
import type { MisconceptionRepository, StoredHypothesis } from "./misconception-repository.js";
import type {
  EvidencePoint,
  HypothesisIdentity,
  MisconceptionEvidenceSpecificity,
  MisconceptionHypothesisStatus,
} from "./misconception-types.js";

export interface TopicMatchInput {
  tenantId: string;
  learnerId: string;
  subjectId: string;
  skillId: string;
  misconceptionId: string;
  standardRefs?: { framework: string; code: string }[];
  now?: Date;
}

export async function refreshConsideredFromTopicMatch(
  repo: MisconceptionRepository,
  input: TopicMatchInput,
): Promise<StoredHypothesis> {
  const now = input.now ?? new Date();
  const identity: HypothesisIdentity = {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    subjectId: input.subjectId,
    skillId: input.skillId,
    standardRefs: input.standardRefs ?? [],
    misconceptionId: input.misconceptionId,
  };
  const existing = await repo.findHypothesis(identity);
  const result = refreshFromTopicMatch(existing?.snapshot ?? null, now);
  if (result.created) {
    const created = await repo.findOrCreateConsidered(identity, now);
    if (result.transition) {
      await repo.recordTransition(identity.tenantId, identity.learnerId, created.id, result.transition);
    }
    return created;
  }
  // Existing hypothesis: only lastObservedAt may have moved (never status/evidence).
  if (existing && result.snapshot.lastObservedAt.getTime() !== existing.snapshot.lastObservedAt.getTime()) {
    await repo.saveSnapshot(existing.id, identity.tenantId, result.snapshot);
  }
  return existing ?? (await repo.findOrCreateConsidered(identity, now));
}

export interface DetectorEvidenceInput {
  tenantId: string;
  learnerId: string;
  subjectId: string;
  skillId: string;
  standardRefs?: { framework: string; code: string }[];
  misconceptionId: string;
  evidenceId: string;
  sessionId?: string | null;
  sourceService?: string | null;
  reasonCode?: string | null;
  detectorVersion?: string | null;
  specificity: MisconceptionEvidenceSpecificity;
  isContradiction?: boolean;
  isAccessBarrier?: boolean;
  observedAt?: Date;
}

export interface IngestOutcome {
  hypothesis: StoredHypothesis | null;
  accepted: boolean;
  rejectionReason: "access_barrier_excluded" | null;
  idempotentReplay: boolean;
  transition: TransitionRecord | null;
}

export async function ingestDetectorEvidence(
  repo: MisconceptionRepository,
  input: DetectorEvidenceInput,
): Promise<IngestOutcome> {
  const now = input.observedAt ?? new Date();
  const evidence: EvidencePoint = {
    evidenceId: input.evidenceId,
    sessionId: input.sessionId ?? null,
    sourceService: input.sourceService ?? null,
    reasonCode: input.reasonCode ?? null,
    detectorVersion: input.detectorVersion ?? null,
    specificity: input.specificity,
    isContradiction: input.isContradiction ?? false,
    isAccessBarrier: input.isAccessBarrier ?? false,
    observedAt: now,
  };

  const identity: HypothesisIdentity = {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    subjectId: input.subjectId,
    skillId: input.skillId,
    standardRefs: input.standardRefs ?? [],
    misconceptionId: input.misconceptionId,
  };

  // Access-barrier evidence never spawns or touches a hypothesis. Still
  // recorded for audit IF a hypothesis already exists (never created for
  // one that doesn't — see misconception-lifecycle.ts's ingestEvidence).
  if (evidence.isAccessBarrier) {
    const existing = await repo.findHypothesis(identity);
    if (existing) {
      await repo.recordEvidence({
        hypothesisId: existing.id,
        tenantId: identity.tenantId,
        learnerId: identity.learnerId,
        misconceptionId: identity.misconceptionId,
        skillId: identity.skillId,
        evidence,
        acceptedAsEvidence: false,
      });
    }
    return { hypothesis: existing, accepted: false, rejectionReason: "access_barrier_excluded", idempotentReplay: false, transition: null };
  }

  // Find-or-create BEFORE reading the snapshot the engine will reason over:
  // a freshly-created row is already at `considered`, and the engine must
  // see that as its `fromStatus` (not `null`, which means "no hypothesis
  // exists at all" and would mis-record the audit transition).
  const hypothesisRow = (await repo.findHypothesis(identity)) ?? (await repo.findOrCreateConsidered(identity, now));
  const hypothesisId = hypothesisRow.id;

  const recordResult = await repo.recordEvidence({
    hypothesisId,
    tenantId: identity.tenantId,
    learnerId: identity.learnerId,
    misconceptionId: identity.misconceptionId,
    skillId: identity.skillId,
    evidence,
    acceptedAsEvidence: true,
  });
  if (!recordResult.inserted) {
    // Idempotent replay of an already-seen evidenceId for this hypothesis.
    const current = await repo.getHypothesisById(identity.tenantId, hypothesisId);
    return { hypothesis: current, accepted: true, rejectionReason: null, idempotentReplay: true, transition: null };
  }

  const priorEvidence = await repo.loadEvidenceHistory(identity.tenantId, hypothesisId);
  // Exclude the row we just inserted (it's included in priorEvidence now).
  const priorExcludingNew = priorEvidence.filter((e) => e.evidenceId !== evidence.evidenceId || e.observedAt.getTime() !== evidence.observedAt.getTime());

  const result = ingestEvidence(hypothesisRow.snapshot, priorExcludingNew, evidence);
  if (result.snapshot) {
    await repo.saveSnapshot(hypothesisId, identity.tenantId, result.snapshot);
    if (result.transition) {
      await repo.recordTransition(identity.tenantId, identity.learnerId, hypothesisId, result.transition);
    }
  }
  const hypothesis = await repo.getHypothesisById(identity.tenantId, hypothesisId);
  return { hypothesis, accepted: result.accepted, rejectionReason: result.rejectionReason, idempotentReplay: false, transition: result.transition };
}

export interface StartRemediationInput {
  tenantId: string;
  hypothesisId: string;
  remediationRecipeId: string;
  remediationVersion: string;
  verificationDueAt: Date;
  now?: Date;
}

export async function startHypothesisRemediation(
  repo: MisconceptionRepository,
  input: StartRemediationInput,
): Promise<{ ok: true; hypothesis: StoredHypothesis } | { ok: false; error: string }> {
  const now = input.now ?? new Date();
  const existing = await repo.getHypothesisById(input.tenantId, input.hypothesisId);
  if (!existing) return { ok: false, error: "not_found" };
  const result = startRemediation(existing.snapshot, {
    remediationRecipeId: input.remediationRecipeId,
    remediationVersion: input.remediationVersion,
    verificationDueAt: input.verificationDueAt,
    now,
  });
  if (!result.ok) return result;
  await repo.saveSnapshot(existing.id, input.tenantId, result.snapshot);
  await repo.recordTransition(input.tenantId, existing.identity.learnerId, existing.id, result.transition);
  const hypothesis = await repo.getHypothesisById(input.tenantId, existing.id);
  return { ok: true, hypothesis: hypothesis! };
}

export interface DelayedVerificationInput {
  tenantId: string;
  hypothesisId: string;
  verificationEvidenceId: string;
  now?: Date;
}

export async function resolveWithDelayedVerification(
  repo: MisconceptionRepository,
  input: DelayedVerificationInput,
): Promise<{ ok: true; hypothesis: StoredHypothesis } | { ok: false; error: string }> {
  const now = input.now ?? new Date();
  const existing = await repo.getHypothesisById(input.tenantId, input.hypothesisId);
  if (!existing) return { ok: false, error: "not_found" };
  const result = applyDelayedVerification(existing.snapshot, input.verificationEvidenceId, now);
  if (!result.ok) return result;
  await repo.saveSnapshot(existing.id, input.tenantId, result.snapshot);
  await repo.recordTransition(input.tenantId, existing.identity.learnerId, existing.id, result.transition);
  const hypothesis = await repo.getHypothesisById(input.tenantId, existing.id);
  return { ok: true, hypothesis: hypothesis! };
}

export async function listLearnerHypotheses(
  repo: MisconceptionRepository,
  tenantId: string,
  learnerId: string,
  status?: MisconceptionHypothesisStatus,
): Promise<StoredHypothesis[]> {
  return repo.listHypotheses(tenantId, learnerId, status);
}

export async function getHypothesisWithEvidenceChain(repo: MisconceptionRepository, tenantId: string, hypothesisId: string) {
  const hypothesis = await repo.getHypothesisById(tenantId, hypothesisId);
  if (!hypothesis) return null;
  const chain = await repo.getEvidenceChain(tenantId, hypothesisId);
  return { hypothesis, ...chain };
}
