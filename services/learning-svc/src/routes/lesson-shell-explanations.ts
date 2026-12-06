/**
 * Expanded / recap / reteach explanations and encoded-media delivery
 * (Profile Visibility & Recap pack, Oct 2026 — Prompt 1 §7–§9; P21–P28).
 *
 *   POST /api/learning/lesson-shell/:sessionId/explainer/expanded
 *     { purpose: "preview" | "recap" | "reteach", focusStepId? }
 *     Compose-or-reuse the optional explanation for THIS session's lesson.
 *     Never a gate: the lesson is usable before, during and without it. The
 *     keyed lesson items it narrates enter the session's durable exposure
 *     ledger BEFORE the script is returned (guided practice from then on).
 *
 *   GET  /api/learning/lesson-shell/:sessionId/explainer/expanded?purpose=&focusStepId=
 *     The current descriptor (resume, cross-device, poll a pending render).
 *
 *   GET  /api/learning/lesson-shell/:sessionId/explainer/media/:renditionId
 *     Authenticated, relationship-checked, session-bound byte delivery with
 *     single-range support (206/416), correct content type, private bounded
 *     caching, checksum ETag; retired/expired renditions and tenant-scoped
 *     content of another tenant are refused. No raw storage URL ever leaves.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, isNotNull, or, sql } from "drizzle-orm";
import {
  adaptiveLessonPlans,
  learnerAccessibilityPrefs,
  lessonExplainerAssets,
  lessonExplainerRenderJobs,
  lessonExplainerRenditions,
  lessonSessionExplainers,
  lessonSessionExplanationRequests,
  lessonSessions,
} from "@aivo/db";
import { EXPLANATION_PURPOSES, type ExplanationPurpose } from "@aivo/lesson-media";
import { getTutorShell } from "@aivo/lesson-shell";
import { requireLearnerRelationshipAccess } from "../lib/learning-experience.js";
import { READ_RELS } from "../services/projects/access.js";
import { lessonExplainersEnabledForTenant } from "../services/lesson-explainer.js";
import { ensureExpandedExplanation, getExpandedExplanation } from "../services/lesson-explanations.js";
import { resolveServedShellOverviewCell } from "../services/lesson-overview-level.js";
import { generatedExplainerLanguageUnsupported } from "../services/lesson-explainer-offer.js";
import { defaultExplainerMediaStorage } from "../services/explainer-media-storage.js";
import { requiredKeysOf } from "../services/support-delivery.js";
import { applyExpandedExplanationExposure, shellOf } from "./lesson-shell.js";
import { emitLessonAudit } from "../lib/audit.js";
import { learningRouteLog } from "../lib/route-log.js";
import { holdUntilDiscoveryReleased } from "../services/discovery-release.js";
import { isVideoRendition, reportContainsGeneratedClips, videoModelKilled } from "../services/lesson-video-clip-policy.js";

const LOOSE = { type: "object", additionalProperties: true } as const;
/** Media caching: private, bounded (re-authorised at least every 5 minutes). */
const MEDIA_CACHE_CONTROL = "private, max-age=300, must-revalidate";

function parsePurpose(raw: unknown): ExplanationPurpose | null {
  return typeof raw === "string" && (EXPLANATION_PURPOSES as readonly string[]).includes(raw) ? (raw as ExplanationPurpose) : null;
}

/** Parse a single HTTP byte range. null = no/ignorable header; "unsatisfiable" = 416. */
export function parseByteRange(header: string | undefined, size: number): { start: number; end: number } | null | "unsatisfiable" {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return null; // multi-range or malformed: serve the whole entity (RFC 9110 permits ignoring)
  const [, a, b] = m;
  if (a === "" && b === "") return "unsatisfiable";
  if (a === "") {
    const suffix = Number(b);
    if (suffix === 0) return "unsatisfiable";
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(a);
  const end = b === "" ? size - 1 : Math.min(Number(b), size - 1);
  if (start >= size || end < start) return "unsatisfiable";
  return { start, end };
}

export function registerLessonShellExplanationRoutes(app: FastifyInstance, db: any): void {
  app.post("/api/learning/lesson-shell/:sessionId/explainer/expanded", {
    schema: {
      tags: ["LessonShell"],
      operationId: "requestExpandedExplanation",
      summary: "Compose-or-reuse an optional expanded (3–5 min), recap or targeted reteach explanation for this session",
      body: LOOSE,
      response: { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE, 409: LOOSE },
    },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as { purpose?: unknown; focusStepId?: unknown };
    const purpose = parsePurpose(body.purpose);
    if (!purpose) return reply.code(400).send({ error: "invalid_purpose", code: "invalid_purpose", allowed: EXPLANATION_PURPOSES });
    const focusStepId = typeof body.focusStepId === "string" && body.focusStepId ? body.focusStepId.slice(0, 120) : null;
    if (purpose === "reteach" && !focusStepId) return reply.code(400).send({ error: "focus_step_required", code: "focus_step_required" });

    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerRelationshipAccess(db, request, reply, row.learnerId, READ_RELS);
    if (!access) return;
    // Discovery release: no lesson explainer before discovery is complete.
    if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, row.learnerId)) return;
    const shell = shellOf(row);
    if (!shell) return reply.code(409).send({ error: "not_a_lesson_shell_session", code: "not_a_lesson_shell_session" });
    if (!(await lessonExplainersEnabledForTenant(db, access.tenantId))) return { expanded: null, reason: "feature_off" };
    if (!row.contentHash) return { expanded: null, reason: "no_content_hash" };
    const cell = await resolveServedShellOverviewCell(db, row);
    const locale = shell.contentLocale ?? cell?.locale;
    if ((row.contentSource === "generated" || row.contentSource === "generated_reviewed") && generatedExplainerLanguageUnsupported(locale)) {
      return { expanded: null, reason: "language_unsupported" };
    }
    if (focusStepId && !shell.lesson.steps.some((s) => s.id === focusStepId)) {
      return reply.code(404).send({ error: "unknown_step", code: "unknown_step", stepId: focusStepId });
    }

    // Tenant-private content → tenant-scoped asset (never served across tenants).
    const [plan] = await db
      .select({ instructionContract: adaptiveLessonPlans.instructionContract })
      .from(adaptiveLessonPlans)
      .where(and(eq(adaptiveLessonPlans.lessonSessionId, sessionId), eq(adaptiveLessonPlans.tenantId, access.tenantId)))
      .limit(1);
    const scope = (plan?.instructionContract as { sources?: { authorizationScope?: string } } | null)?.sources?.authorizationScope ?? "global";
    const contentScope = scope === "global" ? "global" : `tenant:${access.tenantId}`;

    let audioFirst = false;
    try {
      const [prefs] = await db.select({ prefs: learnerAccessibilityPrefs.prefs }).from(learnerAccessibilityPrefs).where(eq(learnerAccessibilityPrefs.learnerId, row.learnerId));
      audioFirst = Boolean((prefs?.prefs as { audioFirst?: unknown } | null)?.audioFirst);
    } catch {
      audioFirst = false;
    }
    const describedRequired = shell.supportLedger ? requiredKeysOf(shell.supportLedger).includes("audio_description") : false;
    const alreadyWorked = [
      ...new Set([...(shell.state.outcomes ?? []).map((o) => o.stepId), ...(shell.state.adaptive?.exposedItemIds ?? [])]),
    ];

    const expanded = await ensureExpandedExplanation(db, {
      tenantId: access.tenantId,
      learnerId: row.learnerId,
      lessonSessionId: sessionId,
      lesson: shell.lesson,
      lessonTemplateId: shell.templateId,
      lessonVersion: shell.lessonVersion,
      lessonContentHash: row.contentHash,
      overviewLevel: cell?.level,
      locale,
      renderProfile: shell.renderProfile,
      pacing: shell.adaptation.pacing,
      tutor: { slug: shell.tutorSlug, name: getTutorShell(shell.tutorSlug)?.name ?? shell.tutorSlug, emoji: getTutorShell(shell.tutorSlug)?.emoji ?? "" },
      purpose,
      focusStepId,
      alreadyExposedStepIds: alreadyWorked,
      contentScope,
      audioDescriptionPreferred: audioFirst || describedRequired,
      log: learningRouteLog.logger,
    });

    // Exposure accounting BEFORE the script leaves the server: every keyed
    // item it narrates is guided practice from now on (P24), durable across
    // resume, replay and devices — skipping the video cannot undo it.
    const narrated = expanded.status === "ready" ? expanded.narratedStepIds ?? [] : [];
    if (!(await applyExpandedExplanationExposure(db, sessionId, expanded, focusStepId))) {
      return reply.code(409).send({ error: "explanation_changed", code: "explanation_changed" });
    }
    await emitLessonAudit({
      db, request, eventType: "LESSON_EXPLANATION_REQUESTED", tenantId: access.tenantId, learnerId: row.learnerId, sessionId,
      details: { purpose, focusStepId, status: expanded.status, reasonCode: expanded.reasonCode ?? null, narratedItems: narrated.length, relationship: access.relationship },
    });
    return { expanded };
  });

  app.get("/api/learning/lesson-shell/:sessionId/explainer/expanded", {
    schema: {
      tags: ["LessonShell"],
      operationId: "getExpandedExplanation",
      summary: "The session's expanded / recap / reteach explanation descriptor (null = never requested)",
      response: { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
    },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const q = request.query as { purpose?: string; focusStepId?: string };
    const purpose = parsePurpose(q.purpose);
    if (!purpose) return reply.code(400).send({ error: "invalid_purpose", code: "invalid_purpose", allowed: EXPLANATION_PURPOSES });
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerRelationshipAccess(db, request, reply, row.learnerId, READ_RELS);
    if (!access) return;
    // Discovery release: no lesson explainer before discovery is complete.
    if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, row.learnerId)) return;
    const shell = shellOf(row);
    if (shell && (row.contentSource === "generated" || row.contentSource === "generated_reviewed")) {
      const locale = shell.contentLocale ?? (await resolveServedShellOverviewCell(db, row))?.locale;
      if (generatedExplainerLanguageUnsupported(locale)) return { expanded: null, reason: "language_unsupported" };
    }
    const expanded = await getExpandedExplanation(db, { lessonSessionId: sessionId, tenantId: access.tenantId, purpose, focusStepId: q.focusStepId ?? null });
    return { expanded };
  });

  app.get("/api/learning/lesson-shell/:sessionId/explainer/media/:renditionId", {
    schema: {
      tags: ["LessonShell"],
      operationId: "getExplainerMedia",
      summary: "Stream one encoded explainer rendition for this session (Range supported)",
    },
  }, async (request, reply) => {
    const { sessionId, renditionId } = request.params as { sessionId: string; renditionId: string };
    if (!/^[0-9a-f-]{36}$/.test(renditionId)) return reply.code(404).send({ error: "not_found" });
    const [row] = await db.select({ id: lessonSessions.id, learnerId: lessonSessions.learnerId, tenantId: lessonSessions.tenantId }).from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "not_found" });
    const access = await requireLearnerRelationshipAccess(db, request, reply, row.learnerId, READ_RELS);
    if (!access) return;
    // Discovery release: no lesson explainer before discovery is complete.
    if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, row.learnerId)) return;

    const [rendition] = await db.select().from(lessonExplainerRenditions).where(eq(lessonExplainerRenditions.id, renditionId));
    if (!rendition) return reply.code(404).send({ error: "not_found" });
    if (rendition.status !== "active") return reply.code(410).send({ error: "rendition_retired", code: "rendition_retired" });
    if (rendition.expiresAt && new Date(rendition.expiresAt).getTime() <= Date.now()) {
      return reply.code(410).send({ error: "rendition_expired", code: "rendition_expired" });
    }
    const [asset] = await db
      .select({ status: lessonExplainerAssets.status, contentScope: lessonExplainerAssets.contentScope })
      .from(lessonExplainerAssets)
      .where(eq(lessonExplainerAssets.id, rendition.assetId));
    if (!asset || asset.status !== "active") return reply.code(410).send({ error: "rendition_retired", code: "rendition_retired" });
    if (asset.contentScope !== "global" && asset.contentScope !== `tenant:${access.tenantId}`) {
      return reply.code(404).send({ error: "not_found" });
    }
    const [job] = await db.select({ status: lessonExplainerRenderJobs.status, qcReport: lessonExplainerRenderJobs.qcReport }).from(lessonExplainerRenderJobs).where(eq(lessonExplainerRenderJobs.id, rendition.jobId));
    if (!job || job.status !== "ready") return reply.code(410).send({ error: "rendition_retired", code: "rendition_retired" });
    if (isVideoRendition(rendition.kind) && videoModelKilled() && reportContainsGeneratedClips(job.qcReport)) {
      return reply.code(410).send({ error: "rendition_retired", code: "rendition_retired" });
    }
    // The asset must be bound to THIS session (quick assignment or a ready request).
    const [quick] = await db
      .select({ id: lessonSessionExplainers.id })
      .from(lessonSessionExplainers)
      .where(and(eq(lessonSessionExplainers.lessonSessionId, sessionId), eq(lessonSessionExplainers.assetId, rendition.assetId)))
      .limit(1);
    const [requested] = quick
      ? [quick]
      : await db
          .select({ id: lessonSessionExplanationRequests.id })
          .from(lessonSessionExplanationRequests)
          .where(
            and(
              eq(lessonSessionExplanationRequests.lessonSessionId, sessionId),
              eq(lessonSessionExplanationRequests.assetId, rendition.assetId),
              eq(lessonSessionExplanationRequests.tenantId, access.tenantId),
              eq(lessonSessionExplanationRequests.status, "ready"),
              or(
                isNotNull(lessonSessionExplanationRequests.exposureAppliedAt),
                sql`jsonb_array_length(${lessonSessionExplanationRequests.narratedStepIds}) = 0`,
              ),
            ),
          )
          .limit(1);
    if (!requested) return reply.code(404).send({ error: "not_found" });

    const storage = defaultExplainerMediaStorage();
    const size = await storage.size(rendition.storageKey);
    if (size === null) return reply.code(410).send({ error: "rendition_missing", code: "rendition_missing" });
    const etag = `"${rendition.checksum.replace(/^sha256:/, "")}"`;
    reply.header("accept-ranges", "bytes");
    reply.header("content-type", rendition.contentType);
    reply.header("cache-control", MEDIA_CACHE_CONTROL);
    reply.header("etag", etag);
    reply.header("x-content-type-options", "nosniff");
    reply.header("x-content-sha256", rendition.checksum.replace(/^sha256:/, ""));
    reply.header("content-disposition", "inline");
    if (request.headers["if-none-match"] === etag && !request.headers.range) return reply.code(304).send();

    const range = parseByteRange(request.headers.range as string | undefined, size);
    if (range === "unsatisfiable") {
      reply.header("content-range", `bytes */${size}`);
      return reply.code(416).send();
    }
    const start = range?.start ?? 0;
    const end = range?.end ?? size - 1;
    const object = await storage.getRange(rendition.storageKey, start, end);
    if (!object) return reply.code(410).send({ error: "rendition_missing", code: "rendition_missing" });
    reply.header("content-length", String(object.body.length));
    if (range) {
      reply.header("content-range", `bytes ${start}-${start + object.body.length - 1}/${object.size}`);
      return reply.code(206).send(object.body);
    }
    return reply.code(200).send(object.body);
  });
}
