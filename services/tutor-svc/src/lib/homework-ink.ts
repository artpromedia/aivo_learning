/**
 * Homework ink (homework-ink/1): the learner's drawing or handwritten
 * working on ONE confirmed homework question, saved as a learner work
 * artifact and read back on resume.
 *
 * Where it lives:
 *   - the strokes: the scratch pad's private object store, under the key
 *     scheme every kindergarten artifact uses
 *     (`scratch-pad/<tenant>/<learner>/hw-ink-<inkId>/ink-r<revision>.json`,
 *     `k-artifact-storage.ts`). No public URL, no listing; the bytes leave
 *     the service only through the authenticated read route;
 *   - the record: `homework_work_inks`, one row per (homework session,
 *     item) at its latest revision, with the key, a digest and the shape.
 *
 * The artifact is named the way kindergarten ink is named in a
 * learner-work/v1 envelope: `{ kind: "ink", scratchPadSessionId: inkId,
 * artifactId: inkId, artifactRevision }`. The homework work route
 * authorizes such a reference against this table (homework-work.ts
 * `verifyHomeworkInkRef`).
 *
 * Rules:
 *   - bound to the learner's own homework session (the attempt) and to the
 *     question revision it was drawn for, which must be the item's current
 *     revision and confirmed (`confirmedHomeworkQuestion`);
 *   - optimistic `baseRevision`, the rule the work route keeps: the stored
 *     revision writes the next one, a retry of the last save is a replay
 *     (same strokes, same question), anything else is 409
 *     `stale_ink_revision` with the stored record. A stale writer never
 *     overwrites;
 *   - type and size: only `homework-ink/1` vector strokes (JSON), at most
 *     256 strokes, 1,024 points a stroke, 16,384 points in all, a canvas of
 *     at most 4,096 by 4,096, and 256 KiB stored;
 *   - nothing here sends ink to a model or to any service but the store.
 *     Homework ink has no recognition step: the learner may type what it
 *     says in the work envelope (`interpretation`), and nothing reads the
 *     strokes for them;
 *   - log fields carry ids, revisions and counts only.
 */
import { createHash, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { homeworkSessions, homeworkWorkInks, tutorKPhotoObjectDeletions, type HomeworkWorkInkRow } from "@aivo/db";
import { stableStringify } from "@aivo/lesson-shell/client";
import { scratchPadKArtifactStore, type KArtifactStore } from "./k-artifact-storage.js";
import { HOMEWORK_INK_ID_PREFIX, confirmedHomeworkQuestion, type HomeworkActor, type HomeworkRecognitionState, type HomeworkWorkRefusal } from "./homework-work.js";

export const HOMEWORK_INK_CONTRACT = "homework-ink/1" as const;
export const HOMEWORK_INK_CONTENT_TYPE = "application/json" as const;
export const HOMEWORK_INK_MAX_BYTES = 256 * 1024;
export const HOMEWORK_INK_MAX_STROKES = 256;
export const HOMEWORK_INK_MAX_POINTS_PER_STROKE = 1024;
export const HOMEWORK_INK_MAX_POINTS = 16_384;
export const HOMEWORK_INK_MAX_CANVAS = 4096;
const TOOLS = new Set(["pen", "pencil", "marker", "highlighter", "eraser"]);

/** One stroke: points `[x, y]` or `[x, y, t]` (t in ms from the stroke's start). */
export interface HomeworkInkStroke {
  points: Array<[number, number] | [number, number, number]>;
  tool?: string;
  color?: string;
  size?: number;
}

/** homework-ink/1: what the client sends, and what is stored and read back. */
export interface HomeworkInk {
  contract: typeof HOMEWORK_INK_CONTRACT;
  width: number;
  height: number;
  strokes: HomeworkInkStroke[];
}

let storeOverride: KArtifactStore | null = null;

/** Tests only: the store homework ink is written to and read from (null restores the scratch pad's). */
export function setHomeworkInkStoreForTests(store: KArtifactStore | null): void {
  storeOverride = store;
}

/** The scratch pad's private store (`SCRATCH_PAD_S3_*`, else `SCRATCH_PAD_LOCAL_DIR`), read per call. */
export function homeworkInkStore(): KArtifactStore {
  return storeOverride ?? scratchPadKArtifactStore();
}

export interface HomeworkInkRefusal {
  status: 400 | 403 | 404 | 409 | 413 | 415 | 422 | 503;
  body: Record<string, unknown>;
}

const refusal = (status: HomeworkInkRefusal["status"], code: string, error: string, extra: Record<string, unknown> = {}): HomeworkInkRefusal => ({
  status,
  body: { error, code, retryable: false, ...extra },
});
const invalid = (where: string) => refusal(400, "invalid_ink", "That drawing could not be read.", { where });
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
const isNum = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

/**
 * Read a homework-ink/1 body, or say why not. Unknown keys are refused, as
 * every learner-work body is. A body that is not homework-ink/1 at all is
 * 415 `ink_type_unsupported`; one over a size limit is 413 `ink_too_large`.
 */
export function parseHomeworkInk(value: unknown): { ok: true; ink: HomeworkInk } | { ok: false; refusal: HomeworkInkRefusal } {
  if (!isRecord(value) || value.contract !== HOMEWORK_INK_CONTRACT) {
    return { ok: false, refusal: refusal(415, "ink_type_unsupported", "Only homework-ink/1 strokes can be saved here.", { accepted: [HOMEWORK_INK_CONTRACT] }) };
  }
  const extra = Object.keys(value).find((key) => !["contract", "width", "height", "strokes"].includes(key));
  if (extra) return { ok: false, refusal: invalid(extra) };
  if (!isInt(value.width, 1, HOMEWORK_INK_MAX_CANVAS) || !isInt(value.height, 1, HOMEWORK_INK_MAX_CANVAS)) return { ok: false, refusal: invalid("width") };
  if (!Array.isArray(value.strokes)) return { ok: false, refusal: invalid("strokes") };
  const tooLarge = () => ({ ok: false as const, refusal: refusal(413, "ink_too_large", "That drawing is too large to save in one piece.", { limits: { strokes: HOMEWORK_INK_MAX_STROKES, pointsPerStroke: HOMEWORK_INK_MAX_POINTS_PER_STROKE, points: HOMEWORK_INK_MAX_POINTS, bytes: HOMEWORK_INK_MAX_BYTES } }) });
  if (value.strokes.length > HOMEWORK_INK_MAX_STROKES) return tooLarge();
  const width = value.width;
  const height = value.height;
  let points = 0;
  const strokes: HomeworkInkStroke[] = [];
  for (const [index, raw] of value.strokes.entries()) {
    const where = `strokes[${index}]`;
    if (!isRecord(raw) || Object.keys(raw).some((key) => !["points", "tool", "color", "size"].includes(key))) return { ok: false, refusal: invalid(where) };
    if (!Array.isArray(raw.points) || raw.points.length === 0) return { ok: false, refusal: invalid(`${where}.points`) };
    if (raw.points.length > HOMEWORK_INK_MAX_POINTS_PER_STROKE) return tooLarge();
    points += raw.points.length;
    if (points > HOMEWORK_INK_MAX_POINTS) return tooLarge();
    const out: HomeworkInkStroke["points"] = [];
    for (const point of raw.points) {
      if (!Array.isArray(point) || (point.length !== 2 && point.length !== 3)) return { ok: false, refusal: invalid(`${where}.points`) };
      const [x, y, t] = point as unknown[];
      if (!isNum(x, 0, width) || !isNum(y, 0, height) || (point.length === 3 && !isInt(t, 0, 3_600_000))) return { ok: false, refusal: invalid(`${where}.points`) };
      out.push(point.length === 3 ? [x, y, t as number] : [x, y]);
    }
    const stroke: HomeworkInkStroke = { points: out };
    if (raw.tool !== undefined) {
      if (typeof raw.tool !== "string" || !TOOLS.has(raw.tool)) return { ok: false, refusal: invalid(`${where}.tool`) };
      stroke.tool = raw.tool;
    }
    if (raw.color !== undefined) {
      if (typeof raw.color !== "string" || !/^#[0-9A-Fa-f]{6}$/.test(raw.color)) return { ok: false, refusal: invalid(`${where}.color`) };
      stroke.color = raw.color.toLowerCase();
    }
    if (raw.size !== undefined) {
      if (!isNum(raw.size, 0.25, 64)) return { ok: false, refusal: invalid(`${where}.size`) };
      stroke.size = raw.size;
    }
    strokes.push(stroke);
  }
  return { ok: true, ink: { contract: HOMEWORK_INK_CONTRACT, width, height, strokes } };
}

const sha256 = (text: string): string => `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`;
const safeSegment = (v: string) => v.replace(/[^A-Za-z0-9_-]/g, "_");

/** The stored bytes of an ink: its canonical JSON. */
export function homeworkInkBytes(ink: HomeworkInk): Buffer {
  return Buffer.from(stableStringify(ink), "utf8");
}

export function homeworkInkStorageKey(tenantId: string, learnerId: string, inkId: string, revision: number): string {
  return `scratch-pad/${safeSegment(tenantId)}/${safeSegment(learnerId)}/hw-ink-${safeSegment(inkId)}/ink-r${revision}.json`;
}

/** The learner-work/v1 reference a work envelope names this ink by. */
export function homeworkInkArtifactRef(row: Pick<HomeworkWorkInkRow, "id" | "revision">) {
  return { kind: "ink" as const, scratchPadSessionId: row.id, artifactId: row.id, artifactRevision: row.revision };
}

/** The record as a client receives it: the reference and the shape. Never the storage key. */
export function homeworkInkView(row: HomeworkWorkInkRow, recognition: HomeworkRecognitionState | null) {
  const item = recognition?.items.find((i) => i.itemNumber === row.itemNumber) ?? null;
  return {
    contract: HOMEWORK_INK_CONTRACT,
    inkId: row.id,
    artifactRef: homeworkInkArtifactRef(row),
    itemNumber: row.itemNumber,
    questionId: row.questionId,
    questionRevision: row.questionRevision,
    /** `current`: drawn for the question as it reads now. `question_corrected`: the question changed since. */
    binding: item && item.revision === row.questionRevision && item.questionId === row.questionId ? ("current" as const) : ("question_corrected" as const),
    revision: row.revision,
    savedAt: (row.updatedAt instanceof Date ? row.updatedAt : new Date(row.updatedAt)).toISOString(),
    contentType: row.contentType,
    byteSize: row.byteSize,
    strokeCount: row.strokeCount,
    pointCount: row.pointCount,
    width: row.width,
    height: row.height,
  };
}

export interface HomeworkInkSaveInput {
  sessionId: string;
  assignmentId: string;
  tenantId: string;
  learnerId: string;
  itemNumber: string;
  questionRevision: number;
  questionId?: string;
  baseRevision: number;
  ink: HomeworkInk;
  by: HomeworkActor;
  recognition: HomeworkRecognitionState;
  now: Date;
}

/** The store refused or failed the write: the transaction rolls back and nothing is recorded. */
class InkStorageUnavailable extends Error {
  constructor() {
    super("ink_storage_unavailable");
    this.name = "InkStorageUnavailable";
  }
}

export type HomeworkInkSaveOutcome =
  | { kind: "refused"; refusal: HomeworkInkRefusal | HomeworkWorkRefusal }
  | { kind: "replay" | "write"; row: HomeworkWorkInkRow };

/**
 * One save, under the homework session row lock (the same lock the work
 * route takes, so ink and work saves on one attempt are ordered). The
 * object is written to the store before the row is committed; a store
 * failure rolls the row back (503 `ink_storage_unavailable`). A replaced
 * revision's object is queued for deletion (`superseded`) in the same
 * transaction.
 */
export async function saveHomeworkInk(db: any, store: KArtifactStore, input: HomeworkInkSaveInput): Promise<HomeworkInkSaveOutcome> {
  const bytes = homeworkInkBytes(input.ink);
  if (bytes.byteLength > HOMEWORK_INK_MAX_BYTES) {
    return { kind: "refused", refusal: refusal(413, "ink_too_large", "That drawing is too large to save in one piece.", { limits: { bytes: HOMEWORK_INK_MAX_BYTES } }) };
  }
  const question = confirmedHomeworkQuestion(input.recognition, input.itemNumber, { questionRevision: input.questionRevision, ...(input.questionId !== undefined ? { questionId: input.questionId } : {}) });
  if (!question.ok) return { kind: "refused", refusal: question.refusal };
  const item = question.item;
  const digest = sha256(bytes.toString("utf8"));
  const pointCount = input.ink.strokes.reduce((sum, stroke) => sum + stroke.points.length, 0);
  try {
    return await db.transaction(async (tx: any): Promise<HomeworkInkSaveOutcome> => {
      const [locked] = await tx.select({ id: homeworkSessions.id, endedAt: homeworkSessions.endedAt }).from(homeworkSessions).where(eq(homeworkSessions.id, input.sessionId)).for("update");
      if (!locked) return { kind: "refused", refusal: refusal(404, "session_not_found", "Session not found") };
      if (locked.endedAt) return { kind: "refused", refusal: refusal(409, "session_already_completed", "Homework session is already completed") };
      const [stored] = (await tx
        .select()
        .from(homeworkWorkInks)
        .where(and(eq(homeworkWorkInks.sessionId, input.sessionId), eq(homeworkWorkInks.itemNumber, item.itemNumber)))
        .limit(1)) as HomeworkWorkInkRow[];
      const current = stored?.revision ?? 0;
      if (input.baseRevision !== current) {
        if (stored && stored.revision === input.baseRevision + 1 && stored.contentDigest === digest && stored.questionRevision === item.revision) return { kind: "replay", row: stored };
        return {
          kind: "refused",
          refusal: refusal(409, "stale_ink_revision", "A newer drawing is already saved for this question.", {
            reason: input.baseRevision < current ? "newer_revision_saved" : "unknown_base_revision",
            current: stored ? homeworkInkView(stored, input.recognition) : null,
          }),
        };
      }
      const id = stored?.id ?? `${HOMEWORK_INK_ID_PREFIX}${randomUUID()}`;
      const revision = current + 1;
      const storageKey = homeworkInkStorageKey(input.tenantId, input.learnerId, id, revision);
      try {
        await store.put(storageKey, bytes, HOMEWORK_INK_CONTENT_TYPE);
      } catch {
        throw new InkStorageUnavailable();
      }
      const values = {
        questionId: item.questionId,
        questionRevision: item.revision,
        revision,
        storageKey,
        contentType: HOMEWORK_INK_CONTENT_TYPE,
        byteSize: bytes.byteLength,
        contentDigest: digest,
        strokeCount: input.ink.strokes.length,
        pointCount,
        width: input.ink.width,
        height: input.ink.height,
        savedByRole: input.by,
        updatedAt: input.now,
      };
      let row: HomeworkWorkInkRow;
      if (stored) {
        [row] = await tx.update(homeworkWorkInks).set(values).where(eq(homeworkWorkInks.id, stored.id)).returning();
        await tx
          .insert(tutorKPhotoObjectDeletions)
          .values({ tenantId: input.tenantId, storageKey: stored.storageKey, reason: "superseded", nextAttemptAt: input.now })
          .onConflictDoNothing();
      } else {
        [row] = await tx
          .insert(homeworkWorkInks)
          .values({ id, tenantId: input.tenantId, learnerId: input.learnerId, sessionId: input.sessionId, assignmentId: input.assignmentId, itemNumber: item.itemNumber, createdAt: input.now, ...values })
          .returning();
      }
      return { kind: "write", row: row! };
    });
  } catch (err) {
    if ((err as { code?: string })?.code === "23505") {
      return { kind: "refused", refusal: refusal(409, "stale_ink_revision", "A newer drawing is already saved for this question.", { reason: "concurrent_save" }) };
    }
    if (err instanceof InkStorageUnavailable) {
      return { kind: "refused", refusal: { status: 503, body: { error: "The drawing could not be stored right now.", code: "ink_storage_unavailable", retryable: true } } };
    }
    throw err;
  }
}

/** The inks of one homework session, by item, with their strokes read back from the store. */
export async function readHomeworkInks(db: any, store: KArtifactStore, input: { sessionId: string; itemNumber?: string; recognition: HomeworkRecognitionState | null }) {
  const rows = (await db
    .select()
    .from(homeworkWorkInks)
    .where(input.itemNumber === undefined ? eq(homeworkWorkInks.sessionId, input.sessionId) : and(eq(homeworkWorkInks.sessionId, input.sessionId), eq(homeworkWorkInks.itemNumber, input.itemNumber)))) as HomeworkWorkInkRow[];
  const items: Record<string, Record<string, unknown>> = {};
  for (const row of rows) {
    let ink: HomeworkInk | null = null;
    try {
      const object = await store.get(row.storageKey);
      if (object && sha256(object.body.toString("utf8")) === row.contentDigest) {
        const parsed = parseHomeworkInk(JSON.parse(object.body.toString("utf8")));
        if (parsed.ok) ink = parsed.ink;
      }
    } catch {
      ink = null;
    }
    items[row.itemNumber] = { ...homeworkInkView(row, input.recognition), ink, ...(ink ? {} : { unavailable: "ink_unavailable" }) };
  }
  return items;
}

/** Log fields of a save: ids, revisions and counts. Never a point, never the key. */
export function homeworkInkLogFields(sessionId: string, row: HomeworkWorkInkRow, outcome: "write" | "replay"): Record<string, unknown> {
  return { sessionId, itemNumber: row.itemNumber, inkRevision: row.revision, questionRevision: row.questionRevision, strokeCount: row.strokeCount, pointCount: row.pointCount, byteSize: row.byteSize, outcome };
}
