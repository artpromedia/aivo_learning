/**
 * Test-only `MisconceptionRepository` fake. Keeps route-level and
 * service-level tests DB-free, matching subject-brain-svc's existing
 * "don't boot infra to unit test" convention. Structurally mirrors
 * `DrizzleMisconceptionRepository`'s query-by-tenant scoping (every method
 * filters by tenantId) so a cross-tenant test against this fake exercises
 * the same guarantee the real repository provides.
 */
import { randomUUID } from "node:crypto";
import type { TransitionRecord } from "../../services/misconception-lifecycle.js";
import type {
  MisconceptionRepository,
  RecordEvidenceInput,
  RecordEvidenceResult,
  StoredEvidenceRow,
  StoredHypothesis,
  StoredTransitionRow,
} from "../../services/misconception-repository.js";
import type { HypothesisIdentity, HypothesisSnapshot, MisconceptionHypothesisStatus } from "../../services/misconception-types.js";
import { freshHypothesis } from "../../services/misconception-types.js";

function sameIdentity(a: HypothesisIdentity, b: HypothesisIdentity): boolean {
  return (
    a.tenantId === b.tenantId &&
    a.learnerId === b.learnerId &&
    a.misconceptionId === b.misconceptionId &&
    a.skillId === b.skillId
  );
}

export class InMemoryMisconceptionRepository implements MisconceptionRepository {
  private hypotheses = new Map<string, StoredHypothesis>();
  private evidence: StoredEvidenceRow[] = [];
  private events: StoredTransitionRow[] = [];

  async findHypothesis(identity: HypothesisIdentity): Promise<StoredHypothesis | null> {
    for (const h of this.hypotheses.values()) {
      if (sameIdentity(h.identity, identity)) return { ...h, snapshot: { ...h.snapshot } };
    }
    return null;
  }

  async getHypothesisById(tenantId: string, id: string): Promise<StoredHypothesis | null> {
    const h = this.hypotheses.get(id);
    if (!h || h.identity.tenantId !== tenantId) return null;
    return { ...h, snapshot: { ...h.snapshot } };
  }

  async findOrCreateConsidered(identity: HypothesisIdentity, now: Date): Promise<StoredHypothesis> {
    const existing = await this.findHypothesis(identity);
    if (existing) return existing;
    const id = randomUUID();
    const snapshot: HypothesisSnapshot = freshHypothesis(now, "considered");
    const stored: StoredHypothesis = { id, identity: { ...identity }, snapshot };
    this.hypotheses.set(id, stored);
    return { ...stored, snapshot: { ...snapshot } };
  }

  async saveSnapshot(id: string, tenantId: string, snapshot: HypothesisSnapshot): Promise<void> {
    const h = this.hypotheses.get(id);
    if (!h || h.identity.tenantId !== tenantId) return;
    h.snapshot = { ...snapshot };
  }

  async loadEvidenceHistory(tenantId: string, hypothesisId: string): Promise<StoredEvidenceRow[]> {
    return this.evidence
      .filter((e) => e.hypothesisId === hypothesisId && this.hypotheses.get(hypothesisId)?.identity.tenantId === tenantId)
      .sort((a, b) => a.observedAt.getTime() - b.observedAt.getTime());
  }

  async recordEvidence(input: RecordEvidenceInput): Promise<RecordEvidenceResult> {
    const dup = this.evidence.find(
      (e) => e.hypothesisId === input.hypothesisId && e.evidenceId === input.evidence.evidenceId,
    );
    if (dup) return { inserted: false };
    this.evidence.push({
      id: randomUUID(),
      hypothesisId: input.hypothesisId,
      acceptedAsEvidence: input.acceptedAsEvidence,
      createdAt: new Date(),
      ...input.evidence,
    });
    return { inserted: true };
  }

  async recordTransition(
    tenantId: string,
    _learnerId: string,
    hypothesisId: string,
    transition: TransitionRecord,
  ): Promise<void> {
    if (this.hypotheses.get(hypothesisId)?.identity.tenantId !== tenantId) return;
    this.events.push({ id: randomUUID(), hypothesisId, ...transition });
  }

  async listHypotheses(
    tenantId: string,
    learnerId: string,
    status?: MisconceptionHypothesisStatus,
  ): Promise<StoredHypothesis[]> {
    return [...this.hypotheses.values()]
      .filter((h) => h.identity.tenantId === tenantId && h.identity.learnerId === learnerId)
      .filter((h) => !status || h.snapshot.status === status)
      .map((h) => ({ ...h, snapshot: { ...h.snapshot } }))
      .sort((a, b) => a.snapshot.firstObservedAt.getTime() - b.snapshot.firstObservedAt.getTime());
  }

  async getEvidenceChain(
    tenantId: string,
    hypothesisId: string,
  ): Promise<{ evidence: StoredEvidenceRow[]; events: StoredTransitionRow[] }> {
    const evidence = await this.loadEvidenceHistory(tenantId, hypothesisId);
    const events = this.events
      .filter((e) => e.hypothesisId === hypothesisId && this.hypotheses.get(hypothesisId)?.identity.tenantId === tenantId)
      .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
    return { evidence, events };
  }
}
