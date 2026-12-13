/**
 * Scratch pad store — interface + Drizzle + InMemory implementations
 * (problem-session-svc house pattern) so routes are testable without a DB
 * while production always persists via drizzle.
 */
import { createHash } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import {
  scratchPadSessions,
  scratchPadPages,
  scratchPadStrokes,
  scratchPadArtifacts,
  scratchPadActivityLinks,
  scratchPadRecognitionResults,
  scratchPadFeedback,
  scratchPadExports,
  scratchPadReviewEvents,
  tutorKPhotoObjectDeletions,
  type ScratchPadSessionRow,
  type ScratchPadPageRow,
  type ScratchPadArtifactRow,
  type ScratchPadRecognitionResultRow,
  type ScratchPadFeedbackRow,
  type ScratchPadExportRow,
  type ScratchPadActivityLinkRow,
} from "@aivo/db";
import {
  applyAutosavePayload,
  canonicalAutosaveDelta,
  type ScratchPadAutosavePayload,
} from "@aivo/scratch-pad";
import { assertScratchPadStorageConfigured } from "../lib/scratch-pad-storage.js";
import {
  isPointsRef,
  loadPageSnapshot,
  writeLedgerPayload,
  writePageSnapshot,
} from "./scratch-pad-points.js";

export function computePayloadDigest(payload: ScratchPadAutosavePayload): string {
  return createHash("sha256").update(canonicalAutosaveDelta(payload)).digest("hex");
}

export interface CreateSessionInput {
  id: string;
  tenantId: string;
  learnerId: string;
  lessonId?: string;
  subjectId?: string;
  tutorKey?: string;
  mode: string;
  template: string;
  prompt?: string;
  supportLevel?: string;
  recognitionPolicy?: string;
  skillId?: string;
  targetStandard?: string;
  profileVersion?: number;
  accessPlanVersion?: string;
  adaptation?: Record<string, unknown>;
  pageId: string;
  activityLink?: {
    id: string;
    lessonSessionId?: string;
    beatId?: string;
    surfaceId?: string;
    expectedEvidence?: string[];
  };
}

export interface AutosaveApplyResult {
  applied: boolean;
  duplicate: boolean;
  lastSeq: number;
  strokeCount: number;
  objectCount: number;
  payloadDigest?: string;
}

export interface ConfirmRecognitionPatch {
  operationId?: string | null;
  artifactId?: string | null;
  artifactRevision?: number;
  lessonSessionId?: string | null;
  lessonStepId?: string | null;
  scoringConstruct?: string | null;
  resolutionMode?: string | null;
  receiptDigest?: string | null;
  resultJson?: Record<string, unknown>;
}

export interface ScratchPadStore {
  createSession(input: CreateSessionInput): Promise<ScratchPadSessionRow>;
  getSession(sessionId: string): Promise<ScratchPadSessionRow | null>;
  patchSession(
    sessionId: string,
    patch: Partial<{
      status: string;
      prompt: string;
      submittedAt: Date | null;
      pageCount: number;
      lastSeq: number;
    }>,
  ): Promise<void>;
  getPages(sessionId: string): Promise<ScratchPadPageRow[]>;
  getActivityLinks(sessionId: string): Promise<ScratchPadActivityLinkRow[]>;
  applyAutosave(
    session: ScratchPadSessionRow,
    payload: ScratchPadAutosavePayload,
    ledgerId: string,
    options?: { simulateMidWriteFailure?: boolean },
  ): Promise<AutosaveApplyResult>;
  insertArtifact(row: {
    id: string;
    sessionId: string;
    tenantId: string;
    artifactRevision?: number;
    storageKey: string;
    previewStorageKey: string;
    mimeType: string;
    width: number;
    height: number;
    durationMs: number;
    strokeCount: number;
    pageCount: number;
    byteSize: number;
  }): Promise<void>;
  latestArtifact(sessionId: string): Promise<ScratchPadArtifactRow | null>;
  insertRecognition(row: {
    id: string;
    sessionId: string;
    tenantId: string;
    artifactId?: string | null;
    artifactRevision?: number;
    lessonSessionId?: string | null;
    lessonStepId?: string | null;
    operationId?: string | null;
    scoringConstruct?: string | null;
    resolutionMode?: string | null;
    receiptDigest?: string | null;
    recognitionType: string;
    resultJson: Record<string, unknown>;
    confidence: number;
    confidenceBand: string;
    modelVersion: string;
    scoringRule: string;
    requiresHumanReview: boolean;
  }): Promise<void>;
  getRecognition(recognitionId: string): Promise<ScratchPadRecognitionResultRow | null>;
  findRecognitionByOperation(
    sessionId: string,
    operationId: string,
  ): Promise<ScratchPadRecognitionResultRow | null>;
  confirmRecognition(
    recognitionId: string,
    by: "learner" | "adult",
    patch?: ConfirmRecognitionPatch,
  ): Promise<ScratchPadRecognitionResultRow | null>;
  listRecognition(sessionId: string): Promise<ScratchPadRecognitionResultRow[]>;
  insertFeedback(row: {
    id: string;
    sessionId: string;
    tenantId: string;
    actorType: string;
    actorId: string;
    feedbackText: string;
    rubricJson: Record<string, unknown>;
  }): Promise<void>;
  listFeedback(sessionId: string): Promise<ScratchPadFeedbackRow[]>;
  insertExport(row: {
    id: string;
    sessionId: string;
    tenantId: string;
    format: string;
    storageKey: string;
    requestedBy: string;
    requestedByRole: string;
  }): Promise<void>;
  getExport(sessionId: string, exportId: string): Promise<ScratchPadExportRow | null>;
  insertReviewEvent(row: {
    id: string;
    sessionId: string;
    tenantId: string;
    learnerId: string;
    actorType: string;
    actorId: string;
    action: string;
  }): Promise<void>;
  listHistory(
    tenantId: string,
    learnerId: string,
    limit: number,
  ): Promise<ScratchPadSessionRow[]>;
  listByLesson(tenantId: string, lessonId: string): Promise<ScratchPadSessionRow[]>;
}

/* ------------------------------------------------------------------ */
/* Drizzle implementation                                              */
/* ------------------------------------------------------------------ */

export class DrizzleScratchPadStore implements ScratchPadStore {
  constructor(private readonly db: any) {}

  async createSession(input: CreateSessionInput): Promise<ScratchPadSessionRow> {
    const values = {
      id: input.id,
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      lessonId: input.lessonId ?? "",
      subjectId: input.subjectId ?? "",
      tutorKey: input.tutorKey ?? "",
      mode: input.mode,
      template: input.template,
      prompt: input.prompt ?? "",
      status: "active",
      supportLevel: input.supportLevel ?? "moderate",
      recognitionPolicy: input.recognitionPolicy ?? "none",
      skillId: input.skillId ?? "",
      targetStandard: input.targetStandard ?? "",
      profileVersion: input.profileVersion ?? 0,
      accessPlanVersion: input.accessPlanVersion ?? "",
      adaptationJson: input.adaptation ?? {},
      pageCount: 1,
      lastSeq: 0,
    };
    await this.db.transaction(async (tx: any) => {
      await tx.insert(scratchPadSessions).values(values);
      await tx.insert(scratchPadPages).values({
        id: input.pageId,
        sessionId: input.id,
        tenantId: input.tenantId,
        pageIndex: 0,
        strokesJson: [],
        objectsJson: [],
      });
      if (input.activityLink) {
        await tx.insert(scratchPadActivityLinks).values({
          id: input.activityLink.id,
          sessionId: input.id,
          tenantId: input.tenantId,
          lessonId: input.lessonId ?? "",
          lessonSessionId: input.activityLink.lessonSessionId ?? "",
          beatId: input.activityLink.beatId ?? "",
          surfaceId: input.activityLink.surfaceId ?? "",
          tutorKey: input.tutorKey ?? "",
          skillId: input.skillId ?? "",
          targetStandard: input.targetStandard ?? "",
          expectedEvidenceJson: input.activityLink.expectedEvidence ?? [],
        });
      }
    });
    const [row] = await this.db
      .select()
      .from(scratchPadSessions)
      .where(eq(scratchPadSessions.id, input.id));
    return row;
  }

  async getSession(sessionId: string): Promise<ScratchPadSessionRow | null> {
    const [row] = await this.db
      .select()
      .from(scratchPadSessions)
      .where(eq(scratchPadSessions.id, sessionId));
    if (!row || row.deletedAt) return null;
    return row;
  }

  async patchSession(
    sessionId: string,
    patch: Partial<{
      status: string;
      prompt: string;
      submittedAt: Date | null;
      pageCount: number;
      lastSeq: number;
    }>,
  ): Promise<void> {
    await this.db
      .update(scratchPadSessions)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(scratchPadSessions.id, sessionId));
  }

  async getPages(sessionId: string): Promise<ScratchPadPageRow[]> {
    return this.db
      .select()
      .from(scratchPadPages)
      .where(eq(scratchPadPages.sessionId, sessionId))
      .orderBy(scratchPadPages.pageIndex);
  }

  async getActivityLinks(sessionId: string): Promise<ScratchPadActivityLinkRow[]> {
    return this.db
      .select()
      .from(scratchPadActivityLinks)
      .where(eq(scratchPadActivityLinks.sessionId, sessionId));
  }

  async applyAutosave(
    session: ScratchPadSessionRow,
    payload: ScratchPadAutosavePayload,
    ledgerId: string,
    options?: { simulateMidWriteFailure?: boolean },
  ): Promise<AutosaveApplyResult> {
    assertScratchPadStorageConfigured();
    const payloadDigest = computePayloadDigest(payload);
    return this.db.transaction(async (tx: any) => {
      const [page] = await tx
        .select()
        .from(scratchPadPages)
        .where(eq(scratchPadPages.id, payload.pageId))
        .for("update");
      if (!page || page.sessionId !== session.id) {
        throw new Error("page_not_found");
      }
      const current = await loadPageSnapshot({ ...page, learnerId: session.learnerId });
      const [existing] = await tx
        .select({
          id: scratchPadStrokes.id,
          payloadDigest: scratchPadStrokes.payloadDigest,
          payloadJson: scratchPadStrokes.payloadJson,
        })
        .from(scratchPadStrokes)
        .where(
          and(
            eq(scratchPadStrokes.sessionId, session.id),
            eq(scratchPadStrokes.pageId, payload.pageId),
            eq(scratchPadStrokes.seq, payload.seq),
          ),
        );
      if (existing) {
        const storedDigest =
          existing.payloadDigest ??
          computePayloadDigest(existing.payloadJson as ScratchPadAutosavePayload);
        if (storedDigest !== payloadDigest) {
          throw new Error("autosave_seq_conflict");
        }
        return {
          applied: false,
          duplicate: true,
          lastSeq: session.lastSeq,
          strokeCount: current.strokes.length,
          objectCount: current.objects.length,
          payloadDigest,
        };
      }
      const merged = applyAutosavePayload(
        {
          strokes: current.strokes as ScratchPadAutosavePayload["strokes"],
          objects: current.objects as ScratchPadAutosavePayload["objects"],
        },
        payload,
      );
      const [snapshotRef, ledgerRef] = await Promise.all([
        writePageSnapshot(session, page, merged, payload.seq),
        writeLedgerPayload(session, payload),
      ]);
      await tx
        .update(scratchPadPages)
        .set({ strokesJson: snapshotRef, objectsJson: [], updatedAt: new Date() })
        .where(eq(scratchPadPages.id, payload.pageId));
      await tx.insert(scratchPadStrokes).values({
        id: ledgerId,
        sessionId: session.id,
        pageId: payload.pageId,
        tenantId: session.tenantId,
        seq: payload.seq,
        payloadJson: ledgerRef,
        payloadDigest,
        strokeCount: payload.strokes.length,
      });
      const supersededRefs = [page.strokesJson, page.objectsJson].filter(isPointsRef);
      if (supersededRefs.length) {
        await tx
          .insert(tutorKPhotoObjectDeletions)
          .values(
            [...new Set(supersededRefs.map((ref) => ref.key))]
              .filter((key) => key !== snapshotRef.key)
              .map((storageKey) => ({
                tenantId: session.tenantId,
                storageKey,
                reason: "superseded",
              })),
          )
          .onConflictDoNothing();
      }
      if (options?.simulateMidWriteFailure) {
        throw new Error("simulated_autosave_crash");
      }
      const lastSeq = Math.max(session.lastSeq, payload.seq);
      await tx
        .update(scratchPadSessions)
        .set({ lastSeq, updatedAt: new Date() })
        .where(eq(scratchPadSessions.id, session.id));
      return {
        applied: true,
        duplicate: false,
        lastSeq,
        strokeCount: merged.strokes.length,
        objectCount: merged.objects.length,
        payloadDigest,
      };
    });
  }

  async insertArtifact(row: Parameters<ScratchPadStore["insertArtifact"]>[0]): Promise<void> {
    await this.db.insert(scratchPadArtifacts).values({
      ...row,
      artifactRevision: row.artifactRevision ?? 1,
    });
  }

  async latestArtifact(sessionId: string): Promise<ScratchPadArtifactRow | null> {
    const [row] = await this.db
      .select()
      .from(scratchPadArtifacts)
      .where(eq(scratchPadArtifacts.sessionId, sessionId))
      .orderBy(desc(scratchPadArtifacts.artifactRevision), desc(scratchPadArtifacts.createdAt))
      .limit(1);
    return row ?? null;
  }

  async insertRecognition(
    row: Parameters<ScratchPadStore["insertRecognition"]>[0],
  ): Promise<void> {
    await this.db.insert(scratchPadRecognitionResults).values({
      ...row,
      artifactRevision: row.artifactRevision ?? 1,
    });
  }

  async getRecognition(recognitionId: string): Promise<ScratchPadRecognitionResultRow | null> {
    const [row] = await this.db
      .select()
      .from(scratchPadRecognitionResults)
      .where(eq(scratchPadRecognitionResults.id, recognitionId))
      .limit(1);
    return row ?? null;
  }

  async findRecognitionByOperation(
    sessionId: string,
    operationId: string,
  ): Promise<ScratchPadRecognitionResultRow | null> {
    const [row] = await this.db
      .select()
      .from(scratchPadRecognitionResults)
      .where(
        and(
          eq(scratchPadRecognitionResults.sessionId, sessionId),
          eq(scratchPadRecognitionResults.operationId, operationId),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async confirmRecognition(
    recognitionId: string,
    by: "learner" | "adult",
    patch?: ConfirmRecognitionPatch,
  ): Promise<ScratchPadRecognitionResultRow | null> {
    const updates: Record<string, unknown> =
      by === "learner" ? { learnerConfirmed: true } : { adultConfirmed: true };
    if (patch) {
      if (patch.operationId !== undefined) updates.operationId = patch.operationId;
      if (patch.artifactId !== undefined) updates.artifactId = patch.artifactId;
      if (patch.artifactRevision !== undefined) updates.artifactRevision = patch.artifactRevision;
      if (patch.lessonSessionId !== undefined) updates.lessonSessionId = patch.lessonSessionId;
      if (patch.lessonStepId !== undefined) updates.lessonStepId = patch.lessonStepId;
      if (patch.scoringConstruct !== undefined) updates.scoringConstruct = patch.scoringConstruct;
      if (patch.resolutionMode !== undefined) updates.resolutionMode = patch.resolutionMode;
      if (patch.receiptDigest !== undefined) updates.receiptDigest = patch.receiptDigest;
      if (patch.resultJson !== undefined) updates.resultJson = patch.resultJson;
    }
    await this.db
      .update(scratchPadRecognitionResults)
      .set(updates)
      .where(eq(scratchPadRecognitionResults.id, recognitionId));
    const [row] = await this.db
      .select()
      .from(scratchPadRecognitionResults)
      .where(eq(scratchPadRecognitionResults.id, recognitionId));
    return row ?? null;
  }

  async listRecognition(sessionId: string): Promise<ScratchPadRecognitionResultRow[]> {
    return this.db
      .select()
      .from(scratchPadRecognitionResults)
      .where(eq(scratchPadRecognitionResults.sessionId, sessionId))
      .orderBy(desc(scratchPadRecognitionResults.createdAt));
  }

  async insertFeedback(row: Parameters<ScratchPadStore["insertFeedback"]>[0]): Promise<void> {
    await this.db.insert(scratchPadFeedback).values(row);
  }

  async listFeedback(sessionId: string): Promise<ScratchPadFeedbackRow[]> {
    return this.db
      .select()
      .from(scratchPadFeedback)
      .where(eq(scratchPadFeedback.sessionId, sessionId))
      .orderBy(desc(scratchPadFeedback.createdAt));
  }

  async insertExport(row: Parameters<ScratchPadStore["insertExport"]>[0]): Promise<void> {
    await this.db.insert(scratchPadExports).values(row);
  }

  async getExport(sessionId: string, exportId: string): Promise<ScratchPadExportRow | null> {
    const [row] = await this.db
      .select()
      .from(scratchPadExports)
      .where(
        and(eq(scratchPadExports.id, exportId), eq(scratchPadExports.sessionId, sessionId)),
      );
    return row ?? null;
  }

  async insertReviewEvent(
    row: Parameters<ScratchPadStore["insertReviewEvent"]>[0],
  ): Promise<void> {
    await this.db.insert(scratchPadReviewEvents).values(row);
  }

  async listHistory(
    tenantId: string,
    learnerId: string,
    limit: number,
  ): Promise<ScratchPadSessionRow[]> {
    return this.db
      .select()
      .from(scratchPadSessions)
      .where(
        and(
          eq(scratchPadSessions.tenantId, tenantId),
          eq(scratchPadSessions.learnerId, learnerId),
          isNull(scratchPadSessions.deletedAt),
        ),
      )
      .orderBy(desc(scratchPadSessions.createdAt))
      .limit(limit);
  }

  async listByLesson(tenantId: string, lessonId: string): Promise<ScratchPadSessionRow[]> {
    return this.db
      .select()
      .from(scratchPadSessions)
      .where(
        and(
          eq(scratchPadSessions.tenantId, tenantId),
          eq(scratchPadSessions.lessonId, lessonId),
          isNull(scratchPadSessions.deletedAt),
        ),
      )
      .orderBy(desc(scratchPadSessions.createdAt));
  }
}

/* ------------------------------------------------------------------ */
/* In-memory implementation (tests / dev without DB)                   */
/* ------------------------------------------------------------------ */

export class InMemoryScratchPadStore implements ScratchPadStore {
  sessions = new Map<string, any>();
  pages = new Map<string, any>();
  ledger: any[] = [];
  artifacts: any[] = [];
  links: any[] = [];
  recognitions: any[] = [];
  feedback: any[] = [];
  exports: any[] = [];
  reviewEvents: any[] = [];
  objectDeletionQueue: Array<{ tenantId: string; storageKey: string; reason: string }> = [];

  async createSession(input: CreateSessionInput): Promise<any> {
    const now = new Date();
    const session = {
      id: input.id,
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      lessonId: input.lessonId ?? "",
      subjectId: input.subjectId ?? "",
      tutorKey: input.tutorKey ?? "",
      mode: input.mode,
      template: input.template,
      prompt: input.prompt ?? "",
      status: "active",
      supportLevel: input.supportLevel ?? "moderate",
      recognitionPolicy: input.recognitionPolicy ?? "none",
      skillId: input.skillId ?? "",
      targetStandard: input.targetStandard ?? "",
      profileVersion: input.profileVersion ?? 0,
      accessPlanVersion: input.accessPlanVersion ?? "",
      adaptationJson: input.adaptation ?? {},
      pageCount: 1,
      lastSeq: 0,
      createdAt: now,
      updatedAt: now,
      submittedAt: null,
      deletedAt: null,
    };
    this.sessions.set(session.id, session);
    this.pages.set(input.pageId, {
      id: input.pageId,
      sessionId: input.id,
      tenantId: input.tenantId,
      pageIndex: 0,
      strokesJson: [],
      objectsJson: [],
      createdAt: now,
      updatedAt: now,
    });
    if (input.activityLink) {
      this.links.push({
        id: input.activityLink.id,
        sessionId: input.id,
        tenantId: input.tenantId,
        lessonId: input.lessonId ?? "",
        lessonSessionId: input.activityLink.lessonSessionId ?? "",
        beatId: input.activityLink.beatId ?? "",
        surfaceId: input.activityLink.surfaceId ?? "",
        tutorKey: input.tutorKey ?? "",
        skillId: input.skillId ?? "",
        targetStandard: input.targetStandard ?? "",
        expectedEvidenceJson: input.activityLink.expectedEvidence ?? [],
        createdAt: now,
      });
    }
    return session;
  }

  async getSession(sessionId: string): Promise<any> {
    const row = this.sessions.get(sessionId);
    return row && !row.deletedAt ? row : null;
  }

  async patchSession(sessionId: string, patch: Record<string, unknown>): Promise<void> {
    const row = this.sessions.get(sessionId);
    if (row) Object.assign(row, patch, { updatedAt: new Date() });
  }

  async getPages(sessionId: string): Promise<any[]> {
    return [...this.pages.values()]
      .filter((p) => p.sessionId === sessionId)
      .sort((a, b) => a.pageIndex - b.pageIndex);
  }

  async getActivityLinks(sessionId: string): Promise<any[]> {
    return this.links.filter((l) => l.sessionId === sessionId);
  }

  async applyAutosave(
    session: any,
    payload: ScratchPadAutosavePayload,
    ledgerId: string,
    options?: { simulateMidWriteFailure?: boolean },
  ): Promise<AutosaveApplyResult> {
    assertScratchPadStorageConfigured();
    const page = this.pages.get(payload.pageId);
    if (!page || page.sessionId !== session.id) throw new Error("page_not_found");
    const payloadDigest = computePayloadDigest(payload);
    const existing = this.ledger.find(
      (l) =>
        l.sessionId === session.id && l.pageId === payload.pageId && l.seq === payload.seq,
    );
    if (existing) {
      const storedDigest =
        existing.payloadDigest ?? computePayloadDigest(existing.payloadJson as ScratchPadAutosavePayload);
      if (storedDigest !== payloadDigest) {
        throw new Error("autosave_seq_conflict");
      }
      const current = await loadPageSnapshot({ ...page, learnerId: session.learnerId });
      return {
        applied: false,
        duplicate: true,
        lastSeq: session.lastSeq,
        strokeCount: current.strokes.length,
        objectCount: current.objects.length,
        payloadDigest,
      };
    }
    if (options?.simulateMidWriteFailure) {
      throw new Error("simulated_autosave_crash");
    }
    const current = await loadPageSnapshot({ ...page, learnerId: session.learnerId });
    const supersededRefs = [page.strokesJson, page.objectsJson].filter(isPointsRef);
    const merged = applyAutosavePayload(
      {
        strokes: current.strokes as ScratchPadAutosavePayload["strokes"],
        objects: current.objects as ScratchPadAutosavePayload["objects"],
      },
      payload,
    );
    const [snapshotRef, ledgerRef] = await Promise.all([
      writePageSnapshot(session, page, merged, payload.seq),
      writeLedgerPayload(session, payload),
    ]);
    page.strokesJson = snapshotRef;
    page.objectsJson = [];
    page.updatedAt = new Date();
    for (const ref of supersededRefs) {
      if (ref.key !== snapshotRef.key) {
        this.objectDeletionQueue.push({
          tenantId: session.tenantId,
          storageKey: ref.key,
          reason: "superseded",
        });
      }
    }
    this.ledger.push({
      id: ledgerId,
      sessionId: session.id,
      pageId: payload.pageId,
      tenantId: session.tenantId,
      seq: payload.seq,
      payloadJson: ledgerRef,
      payloadDigest,
      strokeCount: payload.strokes.length,
    });
    session.lastSeq = Math.max(session.lastSeq, payload.seq);
    return {
      applied: true,
      duplicate: false,
      lastSeq: session.lastSeq,
      strokeCount: merged.strokes.length,
      objectCount: merged.objects.length,
      payloadDigest,
    };
  }

  async insertArtifact(row: any): Promise<void> {
    this.artifacts.push({
      ...row,
      artifactRevision: row.artifactRevision ?? 1,
      createdAt: new Date(),
    });
  }

  async latestArtifact(sessionId: string): Promise<any> {
    const rows = this.artifacts
      .filter((a) => a.sessionId === sessionId)
      .sort(
        (a, b) =>
          (b.artifactRevision ?? 1) - (a.artifactRevision ?? 1) || b.createdAt - a.createdAt,
      );
    return rows[0] ?? null;
  }

  async insertRecognition(row: any): Promise<void> {
    this.recognitions.push({
      ...row,
      artifactRevision: row.artifactRevision ?? 1,
      learnerConfirmed: false,
      adultConfirmed: false,
      createdAt: new Date(),
    });
  }

  async getRecognition(recognitionId: string): Promise<any> {
    return this.recognitions.find((r) => r.id === recognitionId) ?? null;
  }

  async findRecognitionByOperation(sessionId: string, operationId: string): Promise<any> {
    return (
      this.recognitions.find(
        (r) => r.sessionId === sessionId && r.operationId === operationId,
      ) ?? null
    );
  }

  async confirmRecognition(
    recognitionId: string,
    by: "learner" | "adult",
    patch?: ConfirmRecognitionPatch,
  ): Promise<any> {
    const row = this.recognitions.find((r) => r.id === recognitionId);
    if (!row) return null;
    if (by === "learner") row.learnerConfirmed = true;
    else row.adultConfirmed = true;
    if (patch) {
      if (patch.operationId !== undefined) row.operationId = patch.operationId;
      if (patch.artifactId !== undefined) row.artifactId = patch.artifactId;
      if (patch.artifactRevision !== undefined) row.artifactRevision = patch.artifactRevision;
      if (patch.lessonSessionId !== undefined) row.lessonSessionId = patch.lessonSessionId;
      if (patch.lessonStepId !== undefined) row.lessonStepId = patch.lessonStepId;
      if (patch.scoringConstruct !== undefined) row.scoringConstruct = patch.scoringConstruct;
      if (patch.resolutionMode !== undefined) row.resolutionMode = patch.resolutionMode;
      if (patch.receiptDigest !== undefined) row.receiptDigest = patch.receiptDigest;
      if (patch.resultJson !== undefined) row.resultJson = patch.resultJson;
    }
    return row;
  }

  async listRecognition(sessionId: string): Promise<any[]> {
    return this.recognitions.filter((r) => r.sessionId === sessionId);
  }

  async insertFeedback(row: any): Promise<void> {
    this.feedback.push({ ...row, createdAt: new Date() });
  }

  async listFeedback(sessionId: string): Promise<any[]> {
    return this.feedback.filter((f) => f.sessionId === sessionId);
  }

  async insertExport(row: any): Promise<void> {
    this.exports.push({ ...row, createdAt: new Date() });
  }

  async getExport(sessionId: string, exportId: string): Promise<any> {
    return (
      this.exports.find((e) => e.id === exportId && e.sessionId === sessionId) ?? null
    );
  }

  async insertReviewEvent(row: any): Promise<void> {
    this.reviewEvents.push({ ...row, createdAt: new Date() });
  }

  async listHistory(tenantId: string, learnerId: string, limit: number): Promise<any[]> {
    return [...this.sessions.values()]
      .filter((s) => s.tenantId === tenantId && s.learnerId === learnerId && !s.deletedAt)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  }

  async listByLesson(tenantId: string, lessonId: string): Promise<any[]> {
    return [...this.sessions.values()].filter(
      (s) => s.tenantId === tenantId && s.lessonId === lessonId && !s.deletedAt,
    );
  }
}
