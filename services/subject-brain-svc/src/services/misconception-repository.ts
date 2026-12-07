/**
 * Persistence for the learner misconception hypothesis lifecycle.
 *
 * Defines a small `MisconceptionRepository` interface so the HTTP routes
 * and `misconception-service.ts` orchestration can be tested against
 * `InMemoryMisconceptionRepository` without a live Postgres — matching
 * subject-brain-svc's existing "don't boot infra to unit test" convention
 * — while `DrizzleMisconceptionRepository` is the real implementation over
 * `@aivo/db`'s canonical adaptive schema (`learnerMisconceptionHypotheses` /
 * `learnerMisconceptionEvidence` / `learnerMisconceptionHypothesisEvents`
 * in `packages/db/src/schema/adaptive.ts`). Every query is explicitly
 * `tenant_id`-scoped in the WHERE clause — these tables carry no RLS
 * policy (matching their adaptive.ts siblings, which are opt-in per
 * service — packages/db/src/tenant-context.ts), so tenant isolation here
 * is enforced at the query layer, not the database layer.
 */
import { and, asc, eq } from "drizzle-orm";
import {
  curriculumMisconceptions,
  learnerMisconceptionEvidence,
  learnerMisconceptionHypotheses,
  learnerMisconceptionHypothesisEvents,
  type createDb,
  type LessonMisconceptionEntry,
} from "@aivo/db";
import type { TransitionRecord } from "./misconception-lifecycle.js";
import type {
  EvidencePoint,
  HypothesisIdentity,
  HypothesisSnapshot,
  MisconceptionEvidenceSpecificity,
  MisconceptionHypothesisStatus,
} from "./misconception-types.js";

type Db = ReturnType<typeof createDb>;

export interface StoredHypothesis {
  id: string;
  identity: HypothesisIdentity;
  snapshot: HypothesisSnapshot;
}

export interface StoredEvidenceRow extends EvidencePoint {
  id: string;
  hypothesisId: string;
  acceptedAsEvidence: boolean;
  createdAt: Date;
}

export interface StoredTransitionRow extends TransitionRecord {
  id: string;
  hypothesisId: string;
}

export interface RecordEvidenceInput {
  hypothesisId: string;
  tenantId: string;
  learnerId: string;
  misconceptionId: string;
  skillId: string;
  evidence: EvidencePoint;
  acceptedAsEvidence: boolean;
}

/** true = newly inserted (idempotency: false means evidenceId already existed for this hypothesis). */
export type RecordEvidenceResult = { inserted: boolean };

export interface MisconceptionRepository {
  findHypothesis(identity: HypothesisIdentity): Promise<StoredHypothesis | null>;
  getHypothesisById(tenantId: string, id: string): Promise<StoredHypothesis | null>;
  /** Find-or-create the identity row at `considered`, honoring the unique-identity constraint. */
  findOrCreateConsidered(identity: HypothesisIdentity, now: Date): Promise<StoredHypothesis>;
  saveSnapshot(id: string, tenantId: string, snapshot: HypothesisSnapshot): Promise<void>;
  loadEvidenceHistory(tenantId: string, hypothesisId: string): Promise<StoredEvidenceRow[]>;
  recordEvidence(input: RecordEvidenceInput): Promise<RecordEvidenceResult>;
  /** Register a reviewed lesson detector's canonical catalog entry if absent. */
  ensureLessonMisconception?(entry: LessonMisconceptionEntry): Promise<void>;
  recordTransition(
    tenantId: string,
    learnerId: string,
    hypothesisId: string,
    transition: TransitionRecord,
  ): Promise<void>;
  listHypotheses(
    tenantId: string,
    learnerId: string,
    status?: MisconceptionHypothesisStatus,
  ): Promise<StoredHypothesis[]>;
  getEvidenceChain(
    tenantId: string,
    hypothesisId: string,
  ): Promise<{ evidence: StoredEvidenceRow[]; events: StoredTransitionRow[] }>;
}

function toIdentity(row: typeof learnerMisconceptionHypotheses.$inferSelect): HypothesisIdentity {
  return {
    tenantId: row.tenantId,
    learnerId: row.learnerId,
    subjectId: row.subjectId,
    skillId: row.skillId,
    standardRefs: (row.standardRefs as { framework: string; code: string }[] | null) ?? [],
    misconceptionId: row.misconceptionId,
  };
}

function toSnapshot(row: typeof learnerMisconceptionHypotheses.$inferSelect): HypothesisSnapshot {
  return {
    status: row.status as MisconceptionHypothesisStatus,
    confidence: row.confidence,
    calibrationVersion: row.calibrationVersion,
    supportingEvidenceIds: (row.supportingEvidenceIds as string[] | null) ?? [],
    contradictingEvidenceIds: (row.contradictingEvidenceIds as string[] | null) ?? [],
    firstObservedAt: row.firstObservedAt,
    lastObservedAt: row.lastObservedAt,
    detectorVersions: (row.detectorVersions as string[] | null) ?? [],
    reasonCodes: (row.reasonCodes as string[] | null) ?? [],
    remediationRecipeId: row.remediationRecipeId,
    remediationVersion: row.remediationVersion,
    verificationDueAt: row.verificationDueAt,
    resolutionEvidenceIds: (row.resolutionEvidenceIds as string[] | null) ?? [],
    resolvedAt: row.resolvedAt,
    observedStateVersion: row.observedStateVersion,
  };
}

function toEvidencePoint(row: typeof learnerMisconceptionEvidence.$inferSelect): StoredEvidenceRow {
  return {
    id: row.id,
    hypothesisId: row.hypothesisId,
    evidenceId: row.evidenceId,
    sessionId: row.sessionId,
    sourceService: row.sourceService,
    reasonCode: row.reasonCode,
    detectorVersion: row.detectorVersion,
    specificity: row.specificity as MisconceptionEvidenceSpecificity,
    isContradiction: row.isContradiction,
    isAccessBarrier: row.isAccessBarrier,
    acceptedAsEvidence: row.acceptedAsEvidence,
    observedAt: row.observedAt,
    createdAt: row.createdAt,
  };
}

export class DrizzleMisconceptionRepository implements MisconceptionRepository {
  constructor(private readonly db: Db) {}

  async ensureLessonMisconception(entry: LessonMisconceptionEntry): Promise<void> {
    await this.db.insert(curriculumMisconceptions).values({
      id: entry.id,
      subject: entry.subject,
      label: entry.label,
      source: "aivo-lesson-history/1",
    }).onConflictDoNothing({ target: curriculumMisconceptions.id });
  }

  async findHypothesis(identity: HypothesisIdentity): Promise<StoredHypothesis | null> {
    const [row] = await this.db
      .select()
      .from(learnerMisconceptionHypotheses)
      .where(
        and(
          eq(learnerMisconceptionHypotheses.tenantId, identity.tenantId),
          eq(learnerMisconceptionHypotheses.learnerId, identity.learnerId),
          eq(learnerMisconceptionHypotheses.misconceptionId, identity.misconceptionId),
          eq(learnerMisconceptionHypotheses.skillId, identity.skillId),
        ),
      )
      .limit(1);
    if (!row) return null;
    return { id: row.id, identity: toIdentity(row), snapshot: toSnapshot(row) };
  }

  async getHypothesisById(tenantId: string, id: string): Promise<StoredHypothesis | null> {
    const [row] = await this.db
      .select()
      .from(learnerMisconceptionHypotheses)
      .where(
        and(eq(learnerMisconceptionHypotheses.tenantId, tenantId), eq(learnerMisconceptionHypotheses.id, id)),
      )
      .limit(1);
    if (!row) return null;
    return { id: row.id, identity: toIdentity(row), snapshot: toSnapshot(row) };
  }

  async findOrCreateConsidered(identity: HypothesisIdentity, now: Date): Promise<StoredHypothesis> {
    const existing = await this.findHypothesis(identity);
    if (existing) return existing;
    const [row] = await this.db
      .insert(learnerMisconceptionHypotheses)
      .values({
        tenantId: identity.tenantId,
        learnerId: identity.learnerId,
        subjectId: identity.subjectId,
        skillId: identity.skillId,
        standardRefs: identity.standardRefs,
        misconceptionId: identity.misconceptionId,
        status: "considered",
        firstObservedAt: now,
        lastObservedAt: now,
      })
      .onConflictDoNothing({ target: [
        learnerMisconceptionHypotheses.tenantId,
        learnerMisconceptionHypotheses.learnerId,
        learnerMisconceptionHypotheses.misconceptionId,
        learnerMisconceptionHypotheses.skillId,
      ] })
      .returning();
    if (row) return { id: row.id, identity: toIdentity(row), snapshot: toSnapshot(row) };
    // Lost a concurrent insert race — the row now exists; read it back.
    const raced = await this.findHypothesis(identity);
    if (!raced) throw new Error("findOrCreateConsidered: insert conflicted but no row found");
    return raced;
  }

  async saveSnapshot(id: string, tenantId: string, snapshot: HypothesisSnapshot): Promise<void> {
    await this.db
      .update(learnerMisconceptionHypotheses)
      .set({
        status: snapshot.status,
        confidence: snapshot.confidence,
        calibrationVersion: snapshot.calibrationVersion,
        supportingEvidenceIds: snapshot.supportingEvidenceIds,
        contradictingEvidenceIds: snapshot.contradictingEvidenceIds,
        firstObservedAt: snapshot.firstObservedAt,
        lastObservedAt: snapshot.lastObservedAt,
        detectorVersions: snapshot.detectorVersions,
        reasonCodes: snapshot.reasonCodes,
        remediationRecipeId: snapshot.remediationRecipeId,
        remediationVersion: snapshot.remediationVersion,
        verificationDueAt: snapshot.verificationDueAt,
        resolutionEvidenceIds: snapshot.resolutionEvidenceIds,
        resolvedAt: snapshot.resolvedAt,
        observedStateVersion: snapshot.observedStateVersion,
        updatedAt: new Date(),
      })
      .where(and(eq(learnerMisconceptionHypotheses.id, id), eq(learnerMisconceptionHypotheses.tenantId, tenantId)));
  }

  async loadEvidenceHistory(tenantId: string, hypothesisId: string): Promise<StoredEvidenceRow[]> {
    const rows = await this.db
      .select()
      .from(learnerMisconceptionEvidence)
      .where(
        and(
          eq(learnerMisconceptionEvidence.tenantId, tenantId),
          eq(learnerMisconceptionEvidence.hypothesisId, hypothesisId),
        ),
      )
      .orderBy(asc(learnerMisconceptionEvidence.observedAt));
    return rows.map(toEvidencePoint);
  }

  async recordEvidence(input: RecordEvidenceInput): Promise<RecordEvidenceResult> {
    const rows = await this.db
      .insert(learnerMisconceptionEvidence)
      .values({
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        hypothesisId: input.hypothesisId,
        misconceptionId: input.misconceptionId,
        skillId: input.skillId,
        evidenceId: input.evidence.evidenceId,
        sessionId: input.evidence.sessionId,
        sourceService: input.evidence.sourceService,
        reasonCode: input.evidence.reasonCode,
        detectorVersion: input.evidence.detectorVersion,
        specificity: input.evidence.specificity,
        isContradiction: input.evidence.isContradiction,
        isAccessBarrier: input.evidence.isAccessBarrier,
        acceptedAsEvidence: input.acceptedAsEvidence,
        observedAt: input.evidence.observedAt,
      })
      .onConflictDoNothing({
        target: [learnerMisconceptionEvidence.hypothesisId, learnerMisconceptionEvidence.evidenceId],
      })
      .returning({ id: learnerMisconceptionEvidence.id });
    return { inserted: rows.length > 0 };
  }

  async recordTransition(
    tenantId: string,
    learnerId: string,
    hypothesisId: string,
    transition: TransitionRecord,
  ): Promise<void> {
    await this.db.insert(learnerMisconceptionHypothesisEvents).values({
      tenantId,
      learnerId,
      hypothesisId,
      fromStatus: transition.fromStatus,
      toStatus: transition.toStatus,
      reasonCodes: transition.reasonCodes,
      evidenceIds: transition.evidenceIds,
      detectorVersion: transition.detectorVersion,
      occurredAt: transition.occurredAt,
    });
  }

  async listHypotheses(
    tenantId: string,
    learnerId: string,
    status?: MisconceptionHypothesisStatus,
  ): Promise<StoredHypothesis[]> {
    const conditions = [
      eq(learnerMisconceptionHypotheses.tenantId, tenantId),
      eq(learnerMisconceptionHypotheses.learnerId, learnerId),
    ];
    if (status) conditions.push(eq(learnerMisconceptionHypotheses.status, status));
    const rows = await this.db
      .select()
      .from(learnerMisconceptionHypotheses)
      .where(and(...conditions))
      .orderBy(asc(learnerMisconceptionHypotheses.firstObservedAt));
    return rows.map((row) => ({ id: row.id, identity: toIdentity(row), snapshot: toSnapshot(row) }));
  }

  async getEvidenceChain(
    tenantId: string,
    hypothesisId: string,
  ): Promise<{ evidence: StoredEvidenceRow[]; events: StoredTransitionRow[] }> {
    const evidence = await this.loadEvidenceHistory(tenantId, hypothesisId);
    const eventRows = await this.db
      .select()
      .from(learnerMisconceptionHypothesisEvents)
      .where(
        and(
          eq(learnerMisconceptionHypothesisEvents.tenantId, tenantId),
          eq(learnerMisconceptionHypothesisEvents.hypothesisId, hypothesisId),
        ),
      )
      .orderBy(asc(learnerMisconceptionHypothesisEvents.occurredAt));
    const events: StoredTransitionRow[] = eventRows.map((row) => ({
      id: row.id,
      hypothesisId: row.hypothesisId,
      fromStatus: row.fromStatus as MisconceptionHypothesisStatus | null,
      toStatus: row.toStatus as MisconceptionHypothesisStatus,
      reasonCodes: (row.reasonCodes as string[] | null) ?? [],
      evidenceIds: (row.evidenceIds as string[] | null) ?? [],
      detectorVersion: row.detectorVersion,
      occurredAt: row.occurredAt,
    }));
    return { evidence, events };
  }
}
