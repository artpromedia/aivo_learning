/**
 * Qualified human content review (master prompt §9) — operator routes.
 *
 *   GET  /api/learning/content-reviews/items — every reviewable item with its
 *        current version, digest, required reviewer groups, checklist and
 *        effective status (what is still missing). PLATFORM_ADMIN or a named
 *        internal service (content tooling).
 *   POST /api/learning/content-reviews — record ONE human reviewer's decision
 *        on ONE exact content version. PLATFORM_ADMIN with a user token only:
 *        a service token (and therefore an agent) can never record a review.
 *        The digest must match the current content; a stale packet is refused
 *        (409 review_digest_mismatch) so nobody approves wording that changed.
 *
 * Recording a review is applied automatically: the capability matrix, rubric
 * evidence qualification, the co-learning follow-up and the generic cue
 * policy all read the effective status from the same record.
 */
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { appendAudit, auditEvents, learningContentReviews } from "@aivo/db";
import { CLIENT_KEY_RE, callerOf, refuse } from "../lib/learning-experience.js";
import { CONTENT_REVIEW_KINDS, REVIEWER_QUALIFICATIONS, findReviewableItem, listReviewableItems } from "../services/content-review/registry.js";
import { deriveItemState, listItemReviewStates } from "../services/content-review/status.js";

const CONTRACT = "learning-content-review/v1";
const DIGEST_RE = /^[0-9a-f]{64}$/;

export function registerContentReviewRoutes(app: FastifyInstance, db: any): void {
  app.get("/api/learning/content-reviews/items", async (request, reply) => {
    const caller = callerOf(request);
    if (!caller) return refuse(reply, 401, "authentication_required", "sign in to continue");
    if (!(caller.role === "PLATFORM_ADMIN" || (caller.isService && caller.serviceName))) return refuse(reply, 403, "platform_admin_required", "content review status is an operator view");
    const states = await listItemReviewStates(db);
    const items = listReviewableItems().map((i, idx) => ({
      kind: i.kind,
      key: i.key,
      version: i.version,
      title: i.title,
      intendedUse: i.intendedUse,
      digest: i.digest,
      requiredGroups: i.requiredGroups,
      checklist: i.checklist,
      content: i.content,
      review: states[idx],
    }));
    return { contract: CONTRACT, items, reviewed: items.filter((i) => i.review.status === "reviewed").length, total: items.length };
  });

  app.post("/api/learning/content-reviews", async (request, reply) => {
    const caller = callerOf(request);
    if (!caller) return refuse(reply, 401, "authentication_required", "sign in to continue");
    if (caller.isService) return refuse(reply, 403, "human_operator_required", "a review is recorded by an authenticated person, never a service");
    if (caller.role !== "PLATFORM_ADMIN") return refuse(reply, 403, "platform_admin_required", "only a platform admin records content reviews");
    const b = (request.body ?? {}) as Record<string, any>;
    const reviewer = (b.reviewer ?? {}) as Record<string, any>;
    const fields: string[] = [];
    if (!CLIENT_KEY_RE.test(String(b.clientRequestId ?? ""))) fields.push("clientRequestId");
    if (!(CONTENT_REVIEW_KINDS as readonly string[]).includes(b.contentKind)) fields.push("contentKind");
    if (typeof b.contentKey !== "string") fields.push("contentKey");
    if (!Number.isInteger(b.contentVersion)) fields.push("contentVersion");
    if (!DIGEST_RE.test(String(b.contentDigest ?? ""))) fields.push("contentDigest");
    if (typeof reviewer.id !== "string" || reviewer.id.trim().length < 3 || reviewer.id.length > 255) fields.push("reviewer.id");
    if (typeof reviewer.name !== "string" || !reviewer.name.trim() || reviewer.name.length > 200) fields.push("reviewer.name");
    if (!(REVIEWER_QUALIFICATIONS as readonly string[]).includes(reviewer.qualification)) fields.push("reviewer.qualification");
    if (typeof reviewer.qualificationDetail !== "string" || reviewer.qualificationDetail.trim().length < 3 || reviewer.qualificationDetail.length > 300) fields.push("reviewer.qualificationDetail");
    if (!["approved", "changes_requested"].includes(b.decision)) fields.push("decision");
    const reviewedAt = new Date(String(b.reviewedAt ?? ""));
    if (!Number.isFinite(reviewedAt.getTime()) || reviewedAt.getTime() > Date.now() + 5 * 60_000) fields.push("reviewedAt");
    if (b.notes !== undefined && b.notes !== null && (typeof b.notes !== "string" || b.notes.length > 2000)) fields.push("notes");
    if (b.decision === "changes_requested" && !(typeof b.notes === "string" && b.notes.trim())) fields.push("notes");
    const standards = Array.isArray(b.standardsChecked) ? b.standardsChecked.filter((s: unknown) => typeof s === "string" && s.length <= 80).slice(0, 20) : [];
    if (fields.length) return refuse(reply, 400, "invalid_review", "some fields are missing or invalid", { fields });

    const item = findReviewableItem(b.contentKind, b.contentKey);
    if (!item) return refuse(reply, 404, "content_item_not_found", "unknown reviewable item");
    if (b.contentVersion !== item.version || b.contentDigest !== item.digest)
      return refuse(reply, 409, "review_digest_mismatch", "the content changed since this packet was generated; re-review the current wording", {
        retryable: false,
        current: { version: item.version, digest: item.digest },
        recovery: { action: "regenerate_review_packet" },
      });

    const values = {
      contentKind: item.kind,
      contentKey: item.key,
      contentVersion: item.version,
      contentDigest: item.digest,
      reviewerId: reviewer.id.trim(),
      reviewerName: reviewer.name.trim(),
      reviewerQualification: reviewer.qualification,
      qualificationDetail: reviewer.qualificationDetail.trim(),
      decision: b.decision,
      standardsChecked: standards,
      notes: typeof b.notes === "string" ? b.notes.trim() || null : null,
      reviewedAt,
      recordedByUserId: caller.sub,
      clientRequestId: b.clientRequestId,
    };
    const [prior] = await db.select().from(learningContentReviews).where(eq(learningContentReviews.clientRequestId, b.clientRequestId)).limit(1);
    let row = prior;
    let replayed = false;
    if (prior) {
      const same = prior.contentKind === values.contentKind && prior.contentKey === values.contentKey && prior.contentDigest === values.contentDigest && prior.reviewerId === values.reviewerId && prior.decision === values.decision;
      if (!same) return refuse(reply, 409, "idempotency_key_conflict", "this request id was used for a different review");
      replayed = true;
    } else {
      [row] = await db.insert(learningContentReviews).values(values).onConflictDoNothing().returning();
      if (!row) {
        [row] = await db.select().from(learningContentReviews).where(eq(learningContentReviews.clientRequestId, b.clientRequestId)).limit(1);
        replayed = true;
      }
      try {
        await appendAudit(db, "audit_events", auditEvents, {
          tenantId: null,
          userId: caller.sub,
          onBehalfOfId: null,
          eventType: "CONTENT_REVIEW_RECORDED",
          resourceType: "learning_content_review",
          resourceId: row.id,
          details: { contentKind: item.kind, contentKey: item.key, contentVersion: item.version, contentDigest: item.digest, reviewerQualification: values.reviewerQualification, decision: values.decision },
          ipAddress: request.ip ?? null,
          userAgent: request.headers["user-agent"] ?? null,
        });
      } catch (err) {
        request.log.warn({ err: (err as Error).message }, "content review audit append failed");
      }
    }
    const rows = await db
      .select()
      .from(learningContentReviews)
      .where(and(eq(learningContentReviews.contentKind, item.kind), eq(learningContentReviews.contentKey, item.key), eq(learningContentReviews.contentVersion, item.version)));
    return reply.code(replayed ? 200 : 201).send({ contract: CONTRACT, replayed, reviewId: row.id, item: { kind: item.kind, key: item.key, version: item.version, digest: item.digest }, review: deriveItemState(item, rows) });
  });
}
