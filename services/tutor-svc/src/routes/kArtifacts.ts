/**
 * Kindergarten artifact review and photo management (R15 / R6 of
 * docs/learner-experience/backend-contract-response.md). Registered by
 * registerKLessonRoutes, next to the K5 try-at-home adult surface.
 *
 *   GET    /api/tutor/k-lessons/learners/:learnerId/artifacts            — reviewable kept artifacts (adults)
 *   POST   /api/tutor/k-lessons/learners/:learnerId/artifacts/open       — open one by artifactRef: item + short-lived read (adults)
 *   PUT    /api/tutor/k-lessons/learners/:learnerId/artifacts/review     — record a note / "seen" (adults, idempotent)
 *   GET    /api/tutor/k-lessons/learners/:learnerId/photos               — the learner's kindergarten photos (adults)
 *   DELETE /api/tutor/k-lessons/learners/:learnerId/photos/:photoId      — delete a photo now (guardians)
 *   GET    /api/tutor/k-lessons/artifact-reads/:token                    — the media read a token was minted for
 *
 * Who: guardians and the adults with an active teacher or therapist
 * relationship to the learner (lib/k-artifact-review.ts, the canonical
 * resolver). Never the learner, a service, an administrator or platform
 * staff (they keep the audited privacy and erasure processes). Deleting a
 * photo is a guardian's right only.
 *
 * Discovery hold: listing, opening, reviewing and reading artifacts are
 * held for a learner whose discovery is not released (409
 * discovery_review_required, like every K route). The photo list and a
 * guardian's delete are never held: deleting a child's photo is always
 * possible.
 *
 * A review never scores, never moves mastery, never writes an outcome or a
 * progress row; it is an adult's note and a "seen" mark, audited. Every
 * read of media, every review and every delete is audited (details carry
 * kinds, counts and relationships, never an artifact id, a key or a note).
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  scratchPadArtifacts,
  scratchPadSessions,
  tutorKArtifactReviews,
  tutorKPhotos,
  tutorKStepAnswers,
} from "@aivo/db";
import type { ContentPack } from "@aivo/content-pack";
import { learnerWorkArtifactRefSchema, type LearnerWorkArtifactRef } from "@aivo/lesson-shell/client";
import { emitTutorAudit } from "../lib/audit.js";
import { holdUntilDiscoveryReleased } from "../lib/discovery-release.js";
import { kArtifactKeyBelongsTo, type KArtifactStore } from "../lib/k-artifact-storage.js";
import {
  K_REVIEW_NOTE_MAX,
  kArtifactKey,
  kArtifactReadKey,
  kArtifactReadPath,
  keptArtifactRefOf,
  mintKArtifactReadToken,
  openKArtifactReadToken,
  primeKArtifactReadKey,
  resolveKArtifactViewer,
} from "../lib/k-artifact-review.js";
import { drainKPhotoObjectDeletions, tombstoneKPhoto } from "../lib/k-photo-retention.js";
import { tutorRouteLog } from "../lib/route-log.js";
import { titleSettingPart } from "../lib/k-lesson-steps.js";

type AnswerRow = typeof tutorKStepAnswers.$inferSelect;
type PhotoRow = typeof tutorKPhotos.$inferSelect;
type ReviewRow = typeof tutorKArtifactReviews.$inferSelect;

export interface KArtifactRouteDeps {
  store: KArtifactStore;
  /** The pinned pack an answer row was served from (title and prompt of the step). */
  resolvePack: (row: AnswerRow) => Promise<ContentPack | null>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIST_LIMIT = 200;
const LOOSE = { type: "object", additionalProperties: true } as const;

const isoOf = (v: Date | string | null | undefined): string | null => (v ? new Date(v).toISOString() : null);

function photoState(photo: PhotoRow | undefined, now: Date): { available: boolean; reason: string | null } {
  if (!photo) return { available: false, reason: "photo_not_found" };
  if (photo.deletedAt || !photo.storageKey) return { available: false, reason: photo.deletedReason === "retention" ? "photo_expired" : "photo_deleted" };
  if (new Date(photo.expiresAt).getTime() <= now.getTime()) return { available: false, reason: "photo_expired" };
  return { available: true, reason: null };
}

function reviewView(review: ReviewRow, actorId: string) {
  return {
    reviewerRelationship: review.reviewerRelationship,
    seen: review.seen,
    note: review.note ?? null,
    revision: review.revision,
    reviewedAt: isoOf(review.updatedAt),
    mine: review.reviewerId === actorId,
  };
}

export function registerKArtifactRoutes(app: FastifyInstance, db: any, deps: KArtifactRouteDeps): void {
  const { store } = deps;

  // The shared read-sealing key (tutor_service_keys) is loaded at startup and,
  // if the database was not ready then, again on the first read that needs it.
  const ensureReadKey = async (): Promise<void> => {
    if (!kArtifactReadKey() && db) await primeKArtifactReadKey(db);
  };
  app.addHook("onReady", async () => {
    if (db && !(await primeKArtifactReadKey(db))) tutorRouteLog.logger.warn({ event: "k_artifact_read_key_unavailable" }, "kindergarten artifact read key not loaded; retried on first read");
  });

  /** The viewer, or the refusal already sent. */
  async function viewerOf(request: FastifyRequest, reply: FastifyReply, learnerId: string, opts: { hold: boolean }) {
    if (!UUID_RE.test(learnerId)) {
      reply.code(404).send({ error: "learner_not_found" });
      return null;
    }
    const viewer = await resolveKArtifactViewer(db, request, learnerId);
    if (!viewer.ok) {
      reply.code(viewer.status).send(viewer.body);
      return null;
    }
    if (opts.hold && (await holdUntilDiscoveryReleased(db, reply, learnerId, viewer.learner.tenantId))) return null;
    return viewer;
  }

  /** The learner's kept artifact answers, newest first, each with its reference. */
  async function keptArtifacts(tenantId: string, learnerId: string): Promise<Array<{ row: AnswerRow; ref: LearnerWorkArtifactRef; key: string }>> {
    const rows = (await db
      .select()
      .from(tutorKStepAnswers)
      .where(and(eq(tutorKStepAnswers.tenantId, tenantId), eq(tutorKStepAnswers.learnerId, learnerId), eq(tutorKStepAnswers.result, "skipped")))
      .orderBy(desc(tutorKStepAnswers.answeredAt))
      .limit(1000)) as AnswerRow[];
    const out: Array<{ row: AnswerRow; ref: LearnerWorkArtifactRef; key: string }> = [];
    for (const row of rows) {
      const ref = keptArtifactRefOf(row);
      if (ref) out.push({ row, ref, key: kArtifactKey(ref) });
    }
    return out;
  }

  async function reviewsFor(tenantId: string, answerIds: string[]): Promise<Map<string, ReviewRow[]>> {
    const byAnswer = new Map<string, ReviewRow[]>();
    if (answerIds.length === 0) return byAnswer;
    const rows = (await db
      .select()
      .from(tutorKArtifactReviews)
      .where(and(eq(tutorKArtifactReviews.tenantId, tenantId), inArray(tutorKArtifactReviews.answerId, answerIds)))) as ReviewRow[];
    for (const r of rows) byAnswer.set(r.answerId, [...(byAnswer.get(r.answerId) ?? []), r]);
    return byAnswer;
  }

  async function photosFor(tenantId: string, learnerId: string, ids?: string[]): Promise<Map<string, PhotoRow>> {
    const where = ids
      ? and(eq(tutorKPhotos.tenantId, tenantId), eq(tutorKPhotos.learnerId, learnerId), inArray(tutorKPhotos.id, ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]))
      : and(eq(tutorKPhotos.tenantId, tenantId), eq(tutorKPhotos.learnerId, learnerId));
    const rows = (await db.select().from(tutorKPhotos).where(where).orderBy(desc(tutorKPhotos.capturedAt)).limit(LIST_LIMIT)) as PhotoRow[];
    return new Map(rows.map((p) => [p.id, p]));
  }

  const packCache = new Map<string, Promise<ContentPack | null>>();
  async function stepText(row: AnswerRow): Promise<{ title: string | null; prompt: string | null }> {
    const cacheKey = `${row.planId}:${row.planVersion}:${row.contentPackId}@${row.contentPackVersion}`;
    let pack = packCache.get(cacheKey);
    if (!pack) {
      pack = deps.resolvePack(row).catch(() => null);
      packCache.set(cacheKey, pack);
      if (packCache.size > 200) packCache.delete(packCache.keys().next().value!);
    }
    const activity = (await pack)?.activities.find((a) => a.id === row.activityId);
    return activity ? { title: titleSettingPart(activity.title), prompt: activity.prompt } : { title: null, prompt: null };
  }

  /** Whether the item has media an adult can open now (the open route mints the read). */
  async function mediaState(tenantId: string, learnerId: string, ref: LearnerWorkArtifactRef, photo: PhotoRow | undefined, now: Date) {
    if (ref.kind === "voice") return { available: false, reason: "audio_not_retained" };
    if (ref.kind === "photo") return photoState(photo, now);
    return (await inkPreview(tenantId, learnerId, ref.scratchPadSessionId, ref.artifactId)) ? { available: true, reason: null } : { available: false, reason: "drawing_unavailable" };
  }

  async function itemView(entry: { row: AnswerRow; ref: LearnerWorkArtifactRef }, reviews: ReviewRow[], media: Record<string, unknown>, actorId: string) {
    const text = await stepText(entry.row);
    return {
      itemType: "k_artifact" as const,
      artifactRef: entry.ref,
      artifactKind: entry.ref.kind,
      sessionId: entry.row.sessionId,
      stepId: entry.row.stepId,
      taskId: entry.row.activityId,
      skillId: entry.row.skillId,
      phase: entry.row.phase,
      attemptNo: entry.row.attemptNo,
      title: text.title,
      prompt: text.prompt,
      recordedAt: isoOf(entry.row.answeredAt),
      review: reviews.length > 0 ? ("reviewed" as const) : ("available" as const),
      reviews: reviews.map((r) => reviewView(r, actorId)),
      media,
    };
  }

  function parseRef(body: unknown): LearnerWorkArtifactRef | null {
    const raw = (body ?? {}) as { artifactRef?: unknown };
    const parsed = learnerWorkArtifactRefSchema.safeParse(raw.artifactRef);
    return parsed.success ? parsed.data : null;
  }

  // ── GET …/learners/:learnerId/artifacts ──────────────────────────────
  app.get("/api/tutor/k-lessons/learners/:learnerId/artifacts", {
    schema: { tags: ["KLessons"], operationId: "listKArtifactReviewItems", summary: "Kept kindergarten drawings, recordings and photos an adult can review" },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const q = (request.query ?? {}) as { state?: unknown };
    const state = q.state === "available" || q.state === "reviewed" ? q.state : "all";
    const viewer = await viewerOf(request, reply, learnerId, { hold: true });
    if (!viewer) return;
    const tenantId = viewer.learner.tenantId;
    const now = new Date();
    const kept = await keptArtifacts(tenantId, learnerId);
    const reviews = await reviewsFor(tenantId, kept.map((k) => k.row.id));
    const photoIds = kept.filter((k) => k.ref.kind === "photo").map((k) => (k.ref as { artifactId: string }).artifactId);
    const photos = await photosFor(tenantId, learnerId, photoIds);
    const items = [];
    for (const entry of kept) {
      const itemReviews = reviews.get(entry.row.id) ?? [];
      const reviewState = itemReviews.length > 0 ? "reviewed" : "available";
      if (state !== "all" && state !== reviewState) continue;
      const photo = entry.ref.kind === "photo" ? photos.get(entry.ref.artifactId) : undefined;
      items.push(await itemView(entry, itemReviews, await mediaState(tenantId, learnerId, entry.ref, photo, now), viewer.actorId));
      if (items.length >= LIST_LIMIT) break;
    }
    await emitTutorAudit({
      db,
      request,
      eventType: "TUTOR_K_ARTIFACTS_LISTED",
      tenantId,
      learnerId,
      sessionId: null,
      resourceType: "k_artifact_review_queue",
      details: { relationship: viewer.relationship, state, items: items.length },
    });
    return { learnerId, items };
  });

  // ── POST …/learners/:learnerId/artifacts/open ────────────────────────
  app.post("/api/tutor/k-lessons/learners/:learnerId/artifacts/open", {
    schema: { tags: ["KLessons"], operationId: "openKArtifact", summary: "Open one kept kindergarten artifact by artifactRef (returns a five-minute read)", body: LOOSE },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const ref = parseRef(request.body);
    if (!ref) return reply.code(400).send({ error: "invalid_artifact_ref" });
    const viewer = await viewerOf(request, reply, learnerId, { hold: true });
    if (!viewer) return;
    const tenantId = viewer.learner.tenantId;
    const now = new Date();
    const key = kArtifactKey(ref);
    const entry = (await keptArtifacts(tenantId, learnerId)).find((k) => k.key === key) ?? null;
    let photo: PhotoRow | undefined;
    if (ref.kind === "photo") photo = (await photosFor(tenantId, learnerId, [ref.artifactId])).get(ref.artifactId);
    // A drawing or a recording is reviewable once handed in; a photo can be
    // opened as soon as it is stored (a guardian may look before deleting).
    if (!entry && !(ref.kind === "photo" && photo)) return reply.code(404).send({ error: "artifact_not_found" });

    let media: Record<string, unknown>;
    let read: { kind: "photo" | "ink"; id: string } | null = null;
    if (ref.kind === "voice") {
      // The speech relay keeps no audio (zero retention): there is nothing to play.
      media = { available: false, reason: "audio_not_retained" };
    } else if (ref.kind === "photo") {
      const state = photoState(photo, now);
      media = state.available ? { available: true, contentType: photo!.contentType, width: photo!.width, height: photo!.height } : state;
      if (state.available) read = { kind: "photo", id: photo!.id };
    } else {
      const preview = await inkPreview(tenantId, learnerId, ref.scratchPadSessionId, ref.artifactId);
      media = preview ? { available: true, contentType: "image/svg+xml" } : { available: false, reason: "drawing_unavailable" };
      // The read names the handed-in answer row; the read route re-derives the drawing from it.
      if (preview && entry) read = { kind: "ink", id: entry.row.id };
    }
    if (read) {
      await ensureReadKey();
      const minted = mintKArtifactReadToken({ ...read, actorId: viewer.actorId }, now);
      media = minted ? { ...media, read: { url: kArtifactReadPath(minted.token), expiresAt: minted.expiresAt } } : { available: false, reason: "read_unconfigured" };
    }
    const reviews = entry ? (await reviewsFor(tenantId, [entry.row.id])).get(entry.row.id) ?? [] : [];
    // The open is an audited read: no audit row, no media.
    try {
      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_K_ARTIFACT_OPENED",
        tenantId,
        learnerId,
        sessionId: entry?.row.sessionId ?? photo?.sessionId ?? null,
        resourceType: "k_artifact",
        details: { relationship: viewer.relationship, artifactKind: ref.kind, handedIn: entry !== null, mediaAvailable: media.available === true },
        strict: true,
      });
    } catch {
      return reply.code(503).send({ error: "audit_unavailable", retryable: true });
    }
    return {
      learnerId,
      item: entry ? await itemView(entry, reviews, media, viewer.actorId) : null,
      media,
    };
  });

  /** The stored preview of a drawing: this learner's pad, in this tenant, not withdrawn. */
  async function inkPreview(tenantId: string, learnerId: string, padId: string, artifactId: string): Promise<string | null> {
    const [pad] = await db
      .select({ tenantId: scratchPadSessions.tenantId, learnerId: scratchPadSessions.learnerId, deletedAt: scratchPadSessions.deletedAt })
      .from(scratchPadSessions)
      .where(eq(scratchPadSessions.id, padId))
      .limit(1);
    if (!pad || pad.deletedAt || pad.tenantId !== tenantId || pad.learnerId !== learnerId) return null;
    const [artifact] = await db
      .select({ previewStorageKey: scratchPadArtifacts.previewStorageKey })
      .from(scratchPadArtifacts)
      .where(and(eq(scratchPadArtifacts.id, artifactId), eq(scratchPadArtifacts.sessionId, padId), eq(scratchPadArtifacts.tenantId, tenantId)))
      .limit(1);
    const key = artifact?.previewStorageKey ?? "";
    return key && kArtifactKeyBelongsTo(key, tenantId, learnerId) ? key : null;
  }

  // ── PUT …/learners/:learnerId/artifacts/review ───────────────────────
  app.put("/api/tutor/k-lessons/learners/:learnerId/artifacts/review", {
    schema: { tags: ["KLessons"], operationId: "reviewKArtifact", summary: "Record an adult's note and seen mark on a kept kindergarten artifact (never a score)", body: LOOSE },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const body = (request.body ?? {}) as { seen?: unknown; note?: unknown; score?: unknown; criteria?: unknown; decision?: unknown };
    const ref = parseRef(body);
    if (!ref) return reply.code(400).send({ error: "invalid_artifact_ref" });
    // A review is a note and a mark. Anything that looks like a verdict is refused.
    if (body.score !== undefined || body.criteria !== undefined || body.decision !== undefined) {
      return reply.code(400).send({ error: "review_is_not_a_score" });
    }
    if (body.seen !== undefined && typeof body.seen !== "boolean") return reply.code(400).send({ error: "invalid_review", issues: [{ path: "seen", message: "seen is a boolean" }] });
    if (body.note !== undefined && body.note !== null && typeof body.note !== "string") return reply.code(400).send({ error: "invalid_review", issues: [{ path: "note", message: "note is a string or null" }] });
    const note = typeof body.note === "string" && body.note.trim().length > 0 ? body.note.trim() : null;
    if (note && note.length > K_REVIEW_NOTE_MAX) return reply.code(400).send({ error: "invalid_review", issues: [{ path: "note", message: `at most ${K_REVIEW_NOTE_MAX} characters` }] });
    const seen = body.seen === true;
    if (!seen && !note) return reply.code(400).send({ error: "invalid_review", issues: [{ path: "seen", message: "a review is a note, seen: true, or both" }] });
    const viewer = await viewerOf(request, reply, learnerId, { hold: true });
    if (!viewer) return;
    const tenantId = viewer.learner.tenantId;
    const key = kArtifactKey(ref);
    const entry = (await keptArtifacts(tenantId, learnerId)).find((k) => k.key === key);
    if (!entry) return reply.code(404).send({ error: "artifact_not_found" });
    const [existing] = (await db
      .select()
      .from(tutorKArtifactReviews)
      .where(and(eq(tutorKArtifactReviews.answerId, entry.row.id), eq(tutorKArtifactReviews.reviewerId, viewer.actorId)))
      .limit(1)) as ReviewRow[];
    if (existing && existing.seen === seen && (existing.note ?? null) === note) {
      return { changed: false, review: reviewView(existing, viewer.actorId), receiptReview: "reviewed" };
    }
    const now = new Date();
    const [saved] = (await db
      .insert(tutorKArtifactReviews)
      .values({
        tenantId,
        learnerId,
        answerId: entry.row.id,
        sessionId: entry.row.sessionId,
        stepId: entry.row.stepId,
        artifactKind: ref.kind,
        artifactKey: key,
        reviewerId: viewer.actorId,
        reviewerRelationship: viewer.relationship,
        seen,
        note,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [tutorKArtifactReviews.answerId, tutorKArtifactReviews.reviewerId],
        set: { seen, note, reviewerRelationship: viewer.relationship, revision: (existing?.revision ?? 0) + 1, updatedAt: now },
      })
      .returning()) as ReviewRow[];
    tutorRouteLog.logger.info({ sessionId: entry.row.sessionId, stepId: entry.row.stepId, artifactKind: ref.kind, seen, hasNote: note !== null }, "k lesson: artifact reviewed");
    await emitTutorAudit({
      db,
      request,
      eventType: "TUTOR_K_ARTIFACT_REVIEWED",
      tenantId,
      learnerId,
      sessionId: entry.row.sessionId,
      resourceType: "k_artifact",
      details: {
        stepId: entry.row.stepId,
        artifactKind: ref.kind,
        relationship: viewer.relationship,
        seen,
        // The note's length only: an adult's words about a child are never copied into the trail.
        noteLength: note?.length ?? 0,
        revision: saved!.revision,
        previous: existing ? { seen: existing.seen, noteLength: existing.note?.length ?? 0 } : null,
        // What a review is not: no score, no mastery, no outcome.
        scored: false,
      },
    });
    return { changed: true, review: reviewView(saved!, viewer.actorId), receiptReview: "reviewed" };
  });

  // ── GET …/learners/:learnerId/photos ─────────────────────────────────
  app.get("/api/tutor/k-lessons/learners/:learnerId/photos", {
    schema: { tags: ["KLessons"], operationId: "listKPhotos", summary: "The learner's kindergarten photos: metadata, retention and deletion state (adults)" },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    // Never held: a guardian can always see what is stored, to delete it.
    const viewer = await viewerOf(request, reply, learnerId, { hold: false });
    if (!viewer) return;
    const tenantId = viewer.learner.tenantId;
    const now = new Date();
    const photos = [...(await photosFor(tenantId, learnerId)).values()];
    const handedIn = new Set(
      (await keptArtifacts(tenantId, learnerId)).filter((k) => k.ref.kind === "photo").map((k) => (k.ref as { artifactId: string }).artifactId),
    );
    await emitTutorAudit({
      db,
      request,
      eventType: "TUTOR_K_ARTIFACTS_LISTED",
      tenantId,
      learnerId,
      sessionId: null,
      resourceType: "k_photo",
      details: { relationship: viewer.relationship, photos: photos.length },
    });
    return {
      learnerId,
      canDelete: viewer.relationships.includes("guardian"),
      photos: photos.map((p) => ({
        artifactRef: { kind: "photo", artifactId: p.id },
        sessionId: p.sessionId,
        stepId: p.stepId,
        contentType: p.contentType,
        byteSize: p.byteSize,
        width: p.width,
        height: p.height,
        capturedAt: isoOf(p.capturedAt),
        expiresAt: isoOf(p.expiresAt),
        handedIn: handedIn.has(p.id),
        state: photoState(p, now).available ? "stored" : p.deletedAt ? (p.deletedReason === "retention" ? "expired" : "deleted") : "expired",
        deletedAt: isoOf(p.deletedAt),
      })),
    };
  });

  // ── DELETE …/learners/:learnerId/photos/:photoId ─────────────────────
  app.delete("/api/tutor/k-lessons/learners/:learnerId/photos/:photoId", {
    schema: { tags: ["KLessons"], operationId: "deleteKPhoto", summary: "Delete a kindergarten photo now (guardians; idempotent)" },
  }, async (request, reply) => {
    const { learnerId, photoId } = request.params as { learnerId: string; photoId: string };
    // Never held: deleting a child's photo is always possible.
    const viewer = await viewerOf(request, reply, learnerId, { hold: false });
    if (!viewer) return;
    if (!viewer.relationships.includes("guardian")) return reply.code(403).send({ error: "Forbidden", code: "guardian_only" });
    if (!UUID_RE.test(photoId)) return reply.code(404).send({ error: "photo_not_found" });
    const tenantId = viewer.learner.tenantId;
    const [photo] = (await db
      .select()
      .from(tutorKPhotos)
      .where(and(eq(tutorKPhotos.id, photoId), eq(tutorKPhotos.tenantId, tenantId), eq(tutorKPhotos.learnerId, learnerId)))
      .limit(1)) as PhotoRow[];
    if (!photo) return reply.code(404).send({ error: "photo_not_found" });
    if (photo.deletedAt) return { deleted: true, replayed: true, deletedAt: isoOf(photo.deletedAt), objectDeleted: true };
    const now = new Date();
    const result = await db.transaction((tx: any) => tombstoneKPhoto(tx, { photoId, tenantId, reason: "guardian_deleted", byRole: "guardian", now }));
    if (!result.deleted) return { deleted: true, replayed: true, objectDeleted: true };
    // The object goes now; a storage failure stays queued for the retention sweep.
    const drained = await drainKPhotoObjectDeletions(db, store, { now, keys: [result.storageKey!] });
    await emitTutorAudit({
      db,
      request,
      eventType: "TUTOR_K_PHOTO_DELETED",
      tenantId,
      learnerId,
      sessionId: photo.sessionId,
      resourceType: "k_photo",
      details: { stepId: photo.stepId, reason: "guardian_deleted", relationship: "guardian", objectDeleted: drained.deleted === 1 },
    });
    return { deleted: true, replayed: false, deletedAt: now.toISOString(), objectDeleted: drained.deleted === 1 };
  });

  // ── GET /api/tutor/k-lessons/artifact-reads/:token ───────────────────
  app.get("/api/tutor/k-lessons/artifact-reads/:token", {
    schema: { tags: ["KLessons"], operationId: "readKArtifact", summary: "Stream the artifact a five-minute read token was minted for (the same adult only)" },
  }, async (request, reply) => {
    const { token } = request.params as { token: string };
    await ensureReadKey();
    const verdict = openKArtifactReadToken(token);
    if (!verdict.ok) {
      if (verdict.reason === "unavailable") return reply.code(503).send({ error: "read_unconfigured", retryable: false });
      return reply.code(verdict.reason === "expired" ? 410 : 404).send({ error: verdict.reason === "expired" ? "read_expired" : "read_not_found" });
    }
    const claims = verdict.claims;
    const auth = (request as { auth?: { sub?: unknown } }).auth ?? {};
    // The token is bound to the adult it was minted for: a shared link reads nothing.
    if (auth.sub !== claims.actorId) return reply.code(404).send({ error: "read_not_found" });
    // The learner and tenant come from the row the token names, never from the token.
    let owner: { tenantId: string; learnerId: string; sessionId: string } | null = null;
    let photo: PhotoRow | undefined;
    let answer: AnswerRow | undefined;
    if (claims.kind === "photo") {
      [photo] = (await db.select().from(tutorKPhotos).where(eq(tutorKPhotos.id, claims.id)).limit(1)) as PhotoRow[];
      if (photo) owner = { tenantId: photo.tenantId, learnerId: photo.learnerId, sessionId: photo.sessionId };
    } else {
      [answer] = (await db.select().from(tutorKStepAnswers).where(eq(tutorKStepAnswers.id, claims.id)).limit(1)) as AnswerRow[];
      if (answer) owner = { tenantId: answer.tenantId, learnerId: answer.learnerId, sessionId: answer.sessionId };
    }
    if (!owner) return reply.code(404).send({ error: "read_not_found" });
    // Re-authorized on use: a relationship that ended since the open reads nothing.
    const viewer = await viewerOf(request, reply, owner.learnerId, { hold: true });
    if (!viewer) return;
    if (viewer.learner.tenantId !== owner.tenantId) return reply.code(404).send({ error: "read_not_found" });
    let key: string | null = null;
    let contentType = "application/octet-stream";
    if (photo) {
      if (!photoState(photo, new Date()).available) return reply.code(410).send({ error: "photo_unavailable" });
      key = photo.storageKey;
      contentType = photo.contentType;
    } else if (answer) {
      const ref = keptArtifactRefOf(answer);
      key = ref?.kind === "ink" ? await inkPreview(owner.tenantId, owner.learnerId, ref.scratchPadSessionId, ref.artifactId) : null;
      contentType = "image/svg+xml";
    }
    if (!key || !kArtifactKeyBelongsTo(key, owner.tenantId, owner.learnerId)) return reply.code(410).send({ error: "artifact_unavailable" });
    const object = await store.get(key);
    if (!object) return reply.code(410).send({ error: "artifact_unavailable" });
    try {
      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_K_ARTIFACT_READ",
        tenantId: owner.tenantId,
        learnerId: owner.learnerId,
        sessionId: owner.sessionId,
        resourceType: "k_artifact",
        details: { relationship: viewer.relationship, artifactKind: claims.kind, byteSize: object.body.length },
        strict: true,
      });
    } catch {
      return reply.code(503).send({ error: "audit_unavailable", retryable: true });
    }
    reply.header("content-type", contentType);
    reply.header("cache-control", "private, no-store");
    reply.header("x-content-type-options", "nosniff");
    reply.header("content-disposition", "inline");
    // A stored drawing is SVG: it may never run anything or load anything.
    reply.header("content-security-policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    return reply.send(object.body);
  });
}
