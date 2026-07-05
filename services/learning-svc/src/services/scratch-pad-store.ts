/**
 * Scratch pad store — interface + Drizzle + InMemory implementations
 * (problem-session-svc house pattern) so routes are testable without a DB
 * while production always persists via drizzle.
 */
import { and, desc, eq } from "drizzle-orm";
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
  type ScratchPadSessionRow,
  type ScratchPadPageRow,
  type ScratchPadArtifactRow,
  type ScratchPadRecognitionResultRow,
  type ScratchPadFeedbackRow,
  type ScratchPadExportRow,
} from "@aivo/db";
import { applyAutosavePayload, type ScratchPadAutosavePayload } from "@aivo/scratch-pad";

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
  applyAutosave(
    session: ScratchPadSessionRow,
    payload: ScratchPadAutosavePayload,
    ledgerId: string,
  ): Promise<AutosaveApplyResult>;
  insertArtifact(row: {
    id: string;
    sessionId: string;
    tenantId: string;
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
    recognitionType: string;
    resultJson: Record<string, unknown>;
    confidence: number;
    confidenceBand: string;
    modelVersion: string;
    scoringRule: string;
    requiresHumanReview: boolean;
  }): Promise<void>;
  confirmRecognition(
    recognitionId: string,
    by: "learner" | "adult",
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
    await this.db.insert(scratchPadSessions).values(values);
    await this.db.insert(scratchPadPages).values({
      id: input.pageId,
      sessionId: input.id,
      tenantId: input.tenantId,
      pageIndex: 0,
      strokesJson: [],
      objectsJson: [],
    });
    if (input.activityLink) {
      await this.db.insert(scratchPadActivityLinks).values({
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

  async applyAutosave(
    session: ScratchPadSessionRow,
    payload: ScratchPadAutosavePayload,
    ledgerId: string,
  ): Promise<AutosaveApplyResult> {
    // Idempotency: the (session, page, seq) ledger row is unique. A replay
    // hits the conflict path and returns duplicate=true without mutating.
    const [existing] = await this.db
      .select({ id: scratchPadStrokes.id })
      .from(scratchPadStrokes)
      .where(
        and(
          eq(scratchPadStrokes.sessionId, session.id),
          eq(scratchPadStrokes.pageId, payload.pageId),
          eq(scratchPadStrokes.seq, payload.seq),
        ),
      );
    const [page] = await this.db
      .select()
      .from(scratchPadPages)
      .where(eq(scratchPadPages.id, payload.pageId));
    if (!page || page.sessionId !== session.id) {
      throw new Error("page_not_found");
    }
    if (existing) {
      const strokes = (page.strokesJson as unknown[]) ?? [];
      const objects = (page.objectsJson as unknown[]) ?? [];
      return {
        applied: false,
        duplicate: true,
        lastSeq: session.lastSeq,
        strokeCount: strokes.length,
        objectCount: objects.length,
      };
    }
    const merged = applyAutosavePayload(
      {
        strokes: (page.strokesJson as any[]) ?? [],
        objects: (page.objectsJson as any[]) ?? [],
      },
      payload,
    );
    await this.db
      .update(scratchPadPages)
      .set({ strokesJson: merged.strokes, objectsJson: merged.objects, updatedAt: new Date() })
      .where(eq(scratchPadPages.id, payload.pageId));
    await this.db.insert(scratchPadStrokes).values({
      id: ledgerId,
      sessionId: session.id,
      pageId: payload.pageId,
      tenantId: session.tenantId,
      seq: payload.seq,
      payloadJson: payload,
      strokeCount: payload.strokes.length,
    });
    const lastSeq = Math.max(session.lastSeq, payload.seq);
    await this.patchSession(session.id, { lastSeq });
    return {
      applied: true,
      duplicate: false,
      lastSeq,
      strokeCount: merged.strokes.length,
      objectCount: merged.objects.length,
    };
  }

  async insertArtifact(row: Parameters<ScratchPadStore["insertArtifact"]>[0]): Promise<void> {
    await this.db.insert(scratchPadArtifacts).values(row);
  }

  async latestArtifact(sessionId: string): Promise<ScratchPadArtifactRow | null> {
    const [row] = await this.db
      .select()
      .from(scratchPadArtifacts)
      .where(eq(scratchPadArtifacts.sessionId, sessionId))
      .orderBy(desc(scratchPadArtifacts.createdAt))
      .limit(1);
    return row ?? null;
  }

  async insertRecognition(
    row: Parameters<ScratchPadStore["insertRecognition"]>[0],
  ): Promise<void> {
    await this.db.insert(scratchPadRecognitionResults).values(row);
  }

  async confirmRecognition(
    recognitionId: string,
    by: "learner" | "adult",
  ): Promise<ScratchPadRecognitionResultRow | null> {
    const patch =
      by === "learner" ? { learnerConfirmed: true } : { adultConfirmed: true };
    await this.db
      .update(scratchPadRecognitionResults)
      .set(patch)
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
      this.links.push({ ...input.activityLink, sessionId: input.id });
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

  async applyAutosave(
    session: any,
    payload: ScratchPadAutosavePayload,
    ledgerId: string,
  ): Promise<AutosaveApplyResult> {
    const page = this.pages.get(payload.pageId);
    if (!page || page.sessionId !== session.id) throw new Error("page_not_found");
    const duplicate = this.ledger.some(
      (l) =>
        l.sessionId === session.id && l.pageId === payload.pageId && l.seq === payload.seq,
    );
    if (duplicate) {
      return {
        applied: false,
        duplicate: true,
        lastSeq: session.lastSeq,
        strokeCount: page.strokesJson.length,
        objectCount: page.objectsJson.length,
      };
    }
    const merged = applyAutosavePayload(
      { strokes: page.strokesJson, objects: page.objectsJson },
      payload,
    );
    page.strokesJson = merged.strokes;
    page.objectsJson = merged.objects;
    page.updatedAt = new Date();
    this.ledger.push({
      id: ledgerId,
      sessionId: session.id,
      pageId: payload.pageId,
      tenantId: session.tenantId,
      seq: payload.seq,
      payloadJson: payload,
      strokeCount: payload.strokes.length,
    });
    session.lastSeq = Math.max(session.lastSeq, payload.seq);
    return {
      applied: true,
      duplicate: false,
      lastSeq: session.lastSeq,
      strokeCount: merged.strokes.length,
      objectCount: merged.objects.length,
    };
  }

  async insertArtifact(row: any): Promise<void> {
    this.artifacts.push({ ...row, createdAt: new Date() });
  }

  async latestArtifact(sessionId: string): Promise<any> {
    const rows = this.artifacts
      .filter((a) => a.sessionId === sessionId)
      .sort((a, b) => b.createdAt - a.createdAt);
    return rows[0] ?? null;
  }

  async insertRecognition(row: any): Promise<void> {
    this.recognitions.push({
      ...row,
      learnerConfirmed: false,
      adultConfirmed: false,
      createdAt: new Date(),
    });
  }

  async confirmRecognition(recognitionId: string, by: "learner" | "adult"): Promise<any> {
    const row = this.recognitions.find((r) => r.id === recognitionId);
    if (!row) return null;
    if (by === "learner") row.learnerConfirmed = true;
    else row.adultConfirmed = true;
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
