/**
 * Qualified human content review (master prompt §9) — operator routes.
 *
 *   GET  /api/learning/content-reviews/items — every reviewable item with its
 *        current version, digest, required reviewer groups, checklist,
 *        effective status (what is still missing) and each reviewer's latest
 *        decision on the current digest. PLATFORM_ADMIN or a named internal
 *        service (content tooling).
 *   POST /api/learning/content-reviews — record ONE human reviewer's decision
 *        on ONE exact content version. PLATFORM_ADMIN with a user token only:
 *        a service token (and therefore an agent) can never record a review,
 *        nor can a support view session.
 *        The digest must match the current content; a stale packet is refused
 *        (409 review_digest_mismatch) so nobody approves wording that changed.
 *        Reviewer identity (migration 0451): the reviewer IS the caller. The
 *        caller's account must be bound to an active `content_reviewers`
 *        entry (403 reviewer_not_registered / reviewer_inactive) that holds
 *        the qualification claimed (403 reviewer_qualification_not_held); a
 *        body `reviewer.id` naming anyone else is refused (403
 *        reviewer_identity_mismatch); the recorded name and qualification
 *        detail come from the registry. One approval per person per digest
 *        (409 reviewer_already_approved, backed by a unique index), so one
 *        person never supplies two required approvals.
 *   POST /api/learning/content-reviewers — register a reviewer bound to their
 *        own `userId` account. A platform admin cannot register (or edit the
 *        entry of) their own account (403 reviewer_self_registration).
 *
 * Recording a review is applied automatically: the capability matrix, rubric
 * evidence qualification, the co-learning follow-up and the generic cue
 * policy all read the effective status from the same record.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, isNull, ne } from "drizzle-orm";
import { appendAudit, auditEvents, learningContentReviews, users } from "@aivo/db";
import { CLIENT_KEY_RE, callerOf, refuse } from "../lib/learning-experience.js";
import { CONTENT_REVIEW_KINDS, REVIEWER_QUALIFICATIONS, findReviewableItem, listReviewableItems } from "../services/content-review/registry.js";
import { approvalProblem, deriveItemState, listItemReviewRecords, loadReviewerSubjects } from "../services/content-review/status.js";
import {
  assignReview,
  buildQueue,
  conflictingLeases,
  releaseAssignment,
  settleAssignmentsForReview,
  sweepExpiredAssignments,
  upsertReviewer,
  validateReviewerInput,
} from "../services/content-review/queue.js";
import { contentReviewAssignments, contentReviewers } from "@aivo/db";
import { learningRouteLog } from "../lib/route-log.js";

const CONTRACT = "learning-content-review/v1";
/** A support view-session token (identity-svc impersonation) never writes here. */
const isImpersonation = (request: unknown) => {
  const auth = (request as { auth?: { imp?: unknown; imp_sid?: unknown } }).auth;
  return auth?.imp === true || typeof auth?.imp_sid === "string";
};
const DIGEST_RE = /^[0-9a-f]{64}$/;

export function registerContentReviewRoutes(app: FastifyInstance, db: any): void {
  app.get("/api/learning/content-reviews/items", async (request, reply) => {
    const caller = callerOf(request);
    if (!caller) return refuse(reply, 401, "authentication_required", "sign in to continue");
    if (!(caller.role === "PLATFORM_ADMIN" || (caller.isService && caller.serviceName))) return refuse(reply, 403, "platform_admin_required", "content review status is an operator view");
    const records = await listItemReviewRecords(db);
    const items = records.map(({ item: i, state, latest, registry }) => ({
      kind: i.kind,
      key: i.key,
      version: i.version,
      title: i.title,
      intendedUse: i.intendedUse,
      digest: i.digest,
      requiredGroups: i.requiredGroups,
      checklist: i.checklist,
      content: i.content,
      review: state,
      // Each reviewer's latest decision on this digest, so a signing client
      // can bind a new decision to the one it supersedes.
      // `identityVerified`: the decision was recorded by the reviewer's own
      // registered, active account under a qualification they hold (0451).
      // Only verified approvals count; change requests always hold the item.
      latestDecisions: latest.map((r) => ({
        reviewerId: r.reviewerId,
        decision: r.decision,
        reviewedAt: r.reviewedAt.toISOString(),
        clientRequestId: r.clientRequestId,
        identityVerified: approvalProblem(r, registry) === null,
      })),
    }));
    return { contract: CONTRACT, items, reviewed: items.filter((i) => i.review.status === "reviewed").length, total: items.length };
  });

  app.post("/api/learning/content-reviews", async (request, reply) => {
    const caller = callerOf(request);
    if (!caller) return refuse(reply, 401, "authentication_required", "sign in to continue");
    if (caller.isService) return refuse(reply, 403, "human_operator_required", "a review is recorded by an authenticated person, never a service");
    if (isImpersonation(request)) return refuse(reply, 403, "support_read_only", "a support view session cannot record a review");
    if (caller.role !== "PLATFORM_ADMIN") return refuse(reply, 403, "platform_admin_required", "only a platform admin records content reviews");
    const b = (request.body ?? {}) as Record<string, any>;
    const reviewer = (b.reviewer ?? {}) as Record<string, any>;
    const fields: string[] = [];
    if (!CLIENT_KEY_RE.test(String(b.clientRequestId ?? ""))) fields.push("clientRequestId");
    if (!(CONTENT_REVIEW_KINDS as readonly string[]).includes(b.contentKind)) fields.push("contentKind");
    if (typeof b.contentKey !== "string") fields.push("contentKey");
    if (!Number.isInteger(b.contentVersion)) fields.push("contentVersion");
    if (!DIGEST_RE.test(String(b.contentDigest ?? ""))) fields.push("contentDigest");
    // The reviewer is the authenticated caller (0451). `reviewer.id` is
    // optional and, when sent, must name the caller; the name and the
    // qualification detail are the registry's, never the body's.
    if (reviewer.id !== undefined && (typeof reviewer.id !== "string" || reviewer.id.trim().length < 3 || reviewer.id.length > 255)) fields.push("reviewer.id");
    if (reviewer.qualification !== undefined && !(REVIEWER_QUALIFICATIONS as readonly string[]).includes(reviewer.qualification)) fields.push("reviewer.qualification");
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

    // Reviewer identity (0451): the caller must be a registered, active
    // reviewer bound to this account, holding the qualification claimed.
    const [entry] = await db.select().from(contentReviewers).where(eq(contentReviewers.userId, caller.sub)).limit(1);
    if (!entry)
      return refuse(reply, 403, "reviewer_not_registered", "only a registered content reviewer can record a review, and only as themselves", {
        retryable: false,
        recovery: { action: "register_reviewer_account" },
      });
    if (!entry.active) return refuse(reply, 403, "reviewer_inactive", "this reviewer is deactivated in the reviewer registry", { retryable: false });
    if (typeof reviewer.id === "string" && reviewer.id.trim() !== entry.reviewerId && reviewer.id.trim().toLowerCase() !== caller.sub.toLowerCase())
      return refuse(reply, 403, "reviewer_identity_mismatch", "a review is recorded as the signed-in reviewer; it cannot name another person", { retryable: false });
    const held = (Array.isArray(entry.qualifications) ? entry.qualifications : []) as string[];
    const qualification: string | null = typeof reviewer.qualification === "string" ? reviewer.qualification : held.length === 1 ? held[0] : null;
    if (!qualification) return refuse(reply, 400, "invalid_review", "say which of your qualifications this review is made under", { fields: ["reviewer.qualification"] });
    if (!held.includes(qualification))
      return refuse(reply, 403, "reviewer_qualification_not_held", "the reviewer registry does not list this qualification for you", { retryable: false, held });

    // Queue lease rule: a review that would satisfy a group leased to someone
    // else is refused unless the operator explicitly overrides (with a reason).
    await sweepExpiredAssignments(db);
    const conflicts = await conflictingLeases(db, item, entry.reviewerId, qualification);
    const override = b.overrideLease === true && typeof b.overrideReason === "string" && b.overrideReason.trim().length >= 3;
    if (conflicts.length && !override)
      return refuse(reply, 409, "assignment_held_by_other", "this review is leased to another reviewer; release the lease or override with a reason", {
        retryable: false,
        leases: conflicts.map((c) => ({ id: c.id, groupId: c.groupId, reviewerId: c.reviewerId, leaseExpiresAt: c.leaseExpiresAt.toISOString() })),
        recovery: { action: "release_or_override_lease" },
      });

    const values = {
      contentKind: item.kind,
      contentKey: item.key,
      contentVersion: item.version,
      contentDigest: item.digest,
      reviewerId: entry.reviewerId,
      reviewerName: entry.reviewerName,
      reviewerQualification: qualification,
      qualificationDetail: entry.qualificationDetail,
      decision: b.decision,
      standardsChecked: standards,
      notes: typeof b.notes === "string" ? b.notes.trim() || null : null,
      reviewedAt,
      recordedByUserId: caller.sub,
      reviewerUserId: caller.sub,
      clientRequestId: b.clientRequestId,
    };
    const [prior] = await db.select().from(learningContentReviews).where(eq(learningContentReviews.clientRequestId, b.clientRequestId)).limit(1);
    let row = prior;
    let replayed = false;
    if (prior) {
      const same = prior.contentKind === values.contentKind && prior.contentKey === values.contentKey && prior.contentDigest === values.contentDigest && prior.reviewerId === values.reviewerId && prior.reviewerUserId === values.reviewerUserId && prior.decision === values.decision;
      if (!same) return refuse(reply, 409, "idempotency_key_conflict", "this request id was used for a different review");
      replayed = true;
    } else {
      // One approval per person per exact digest: the same person cannot
      // approve twice, so they can never supply two required approvals.
      const duplicate = () =>
        refuse(reply, 409, "reviewer_already_approved", "you have already approved this exact content; a second required approval must come from a different reviewer", {
          retryable: false,
          recovery: { action: "ask_a_different_reviewer" },
        });
      if (values.decision === "approved") {
        const [mine] = await db
          .select({ id: learningContentReviews.id })
          .from(learningContentReviews)
          .where(
            and(
              eq(learningContentReviews.contentKind, item.kind),
              eq(learningContentReviews.contentKey, item.key),
              eq(learningContentReviews.contentVersion, item.version),
              eq(learningContentReviews.contentDigest, item.digest),
              eq(learningContentReviews.reviewerUserId, caller.sub),
              eq(learningContentReviews.decision, "approved"),
            ),
          )
          .limit(1);
        if (mine) return duplicate();
      }
      try {
        [row] = await db.insert(learningContentReviews).values(values).onConflictDoNothing({ target: learningContentReviews.clientRequestId }).returning();
      } catch (err) {
        const pg = (err as { code?: string; cause?: { code?: string; constraint_name?: string }; constraint_name?: string }) ?? {};
        const code = pg.code ?? pg.cause?.code;
        const constraint = pg.constraint_name ?? pg.cause?.constraint_name;
        // A concurrent second approval lost the one-approval index.
        if (code === "23505" && constraint === "learning_content_reviews_one_approval_uq") return duplicate();
        // The registry changed between the check above and the insert.
        if (code === "23514") return refuse(reply, 409, "reviewer_registry_changed", "your reviewer registration changed; reload and try again", { retryable: true });
        throw err;
      }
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
        learningRouteLog.logger.warn({ err }, "content review audit append failed");
      }
    }
    const settled = await settleAssignmentsForReview(db, { item, reviewerId: values.reviewerId, qualification: values.reviewerQualification, reviewId: row.id, overridden: override ? conflicts : [] });
    const rows = await db
      .select()
      .from(learningContentReviews)
      .where(and(eq(learningContentReviews.contentKind, item.kind), eq(learningContentReviews.contentKey, item.key), eq(learningContentReviews.contentVersion, item.version)));
    return reply.code(replayed ? 200 : 201).send({ contract: CONTRACT, replayed, reviewId: row.id, item: { kind: item.kind, key: item.key, version: item.version, digest: item.digest }, review: deriveItemState(item, rows, await loadReviewerSubjects(db)), assignments: settled });
  });

  // -------------------------------------------------------------------------
  // Review capacity (migration 0389): reviewer registry + leased queue
  // -------------------------------------------------------------------------
  const operator = (request: any, reply: any, write: boolean) => {
    const caller = callerOf(request);
    if (!caller) return refuse(reply, 401, "authentication_required", "sign in to continue"), null;
    if (write && caller.isService) return refuse(reply, 403, "human_operator_required", "review routing is done by an authenticated person"), null;
    if (write && isImpersonation(request)) return refuse(reply, 403, "support_read_only", "a support view session cannot change review routing"), null;
    if (!(caller.role === "PLATFORM_ADMIN" || (!write && caller.isService && caller.serviceName))) return refuse(reply, 403, "platform_admin_required", "review routing is an operator surface"), null;
    return caller;
  };

  app.post("/api/learning/content-reviewers", async (request, reply) => {
    const caller = operator(request, reply, true);
    if (!caller) return;
    const parsed = validateReviewerInput((request.body ?? {}) as Record<string, any>);
    if (Array.isArray(parsed)) return refuse(reply, 400, "invalid_reviewer", "some fields are missing or invalid", { fields: parsed });
    // Nobody registers themselves, or edits the entry bound to their own
    // account: a reviewer's qualifications are entered by someone else.
    const [existing] = await db.select().from(contentReviewers).where(eq(contentReviewers.reviewerId, parsed.reviewerId)).limit(1);
    if (parsed.userId === caller.sub.toLowerCase() || existing?.userId === caller.sub.toLowerCase())
      return refuse(reply, 403, "reviewer_self_registration", "a reviewer is registered by another platform admin, never by themselves", { retryable: false });
    const [account] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, parsed.userId), isNull(users.deactivatedAt))).limit(1);
    if (!account) return refuse(reply, 400, "invalid_reviewer", "userId must name an active user account", { fields: ["userId"] });
    const [boundElsewhere] = await db
      .select({ reviewerId: contentReviewers.reviewerId })
      .from(contentReviewers)
      .where(and(eq(contentReviewers.userId, parsed.userId), ne(contentReviewers.reviewerId, parsed.reviewerId)))
      .limit(1);
    if (boundElsewhere)
      return refuse(reply, 409, "reviewer_account_already_registered", "this account is already bound to another reviewer entry", { retryable: false, reviewerId: boundElsewhere.reviewerId });
    const row = await upsertReviewer(db, parsed, caller.sub);
    try {
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: null, userId: caller.sub, onBehalfOfId: null, eventType: "CONTENT_REVIEWER_REGISTERED",
        resourceType: "content_reviewer", resourceId: row.id,
        details: { reviewerId: row.reviewerId, boundUserId: row.userId, qualifications: row.qualifications, subjectKeys: row.subjectKeys, active: row.active },
        ipAddress: request.ip ?? null, userAgent: request.headers["user-agent"] ?? null,
      });
    } catch (err) {
      learningRouteLog.logger.warn({ err }, "reviewer audit append failed");
    }
    return reply.code(201).send({ contract: CONTRACT, reviewer: row });
  });

  app.get("/api/learning/content-reviewers", async (request, reply) => {
    if (!operator(request, reply, false)) return;
    return { contract: CONTRACT, reviewers: await db.select().from(contentReviewers) };
  });

  app.get<{ Querystring: { kind?: string; skillIds?: string } }>("/api/learning/content-reviews/queue", async (request, reply) => {
    if (!operator(request, reply, false)) return;
    const sweep = await sweepExpiredAssignments(db);
    const kind = request.query?.kind;
    let items = listReviewableItems().filter((i) => !kind || i.kind === kind);
    // Per-skill decisions are queued only for the skills asked about, plus
    // any that already have queue history (never all 4,485 at once).
    if (!kind || kind === "cross_domain_no_bridge") {
      const asked = String(request.query?.skillIds ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 200);
      const queued = await db.selectDistinct({ key: contentReviewAssignments.contentKey }).from(contentReviewAssignments).where(eq(contentReviewAssignments.contentKind, "cross_domain_no_bridge"));
      for (const key of new Set([...asked, ...queued.map((q: { key: string }) => q.key)])) {
        const it = findReviewableItem("cross_domain_no_bridge", key);
        if (it) items.push(it);
      }
    }
    const queue = await buildQueue(db, items);
    const groups = queue.flatMap((q) => q.groups);
    return {
      contract: CONTRACT,
      sweep,
      totals: {
        items: queue.length,
        groups: groups.length,
        assigned: groups.filter((g) => g.state === "assigned").length,
        unassigned: groups.filter((g) => g.state === "unassigned").length,
        noQualifiedReviewer: groups.filter((g) => g.state === "no_qualified_reviewer").length,
        escalated: groups.filter((g) => g.state === "escalated").length,
      },
      queue,
    };
  });

  app.post("/api/learning/content-reviews/assignments", async (request, reply) => {
    const caller = operator(request, reply, true);
    if (!caller) return;
    const b = (request.body ?? {}) as Record<string, any>;
    if (!(CONTENT_REVIEW_KINDS as readonly string[]).includes(b.contentKind) || typeof b.contentKey !== "string" || typeof b.groupId !== "string")
      return refuse(reply, 400, "invalid_assignment", "contentKind, contentKey and groupId are required");
    const item = findReviewableItem(b.contentKind, b.contentKey);
    if (!item) return refuse(reply, 404, "content_item_not_found", "unknown reviewable item");
    const result = await assignReview(db, { item, groupId: b.groupId, reviewerId: typeof b.reviewerId === "string" ? b.reviewerId : null, actorUserId: caller.sub, leaseDays: Number.isInteger(b.leaseDays) && b.leaseDays >= 1 && b.leaseDays <= 30 ? b.leaseDays : undefined });
    switch (result.status) {
      case "assigned":
      case "already_assigned":
        return reply.code(result.status === "assigned" ? 201 : 200).send({ contract: CONTRACT, status: result.status, assignment: result.assignment });
      case "no_qualified_reviewer":
        return refuse(reply, 409, "no_qualified_reviewer", "no registered, active, qualified reviewer with capacity is available for this group; the item stays pending", {
          retryable: true,
          recovery: { action: "register_or_free_a_qualified_reviewer" },
        });
      case "reviewer_not_eligible":
        return refuse(reply, 409, "reviewer_not_eligible", "that reviewer is inactive, not qualified for this group or subject, or at capacity");
      default:
        return refuse(reply, 409, "group_not_pending", "this group is not pending review for the current version");
    }
  });

  app.post<{ Params: { id: string } }>("/api/learning/content-reviews/assignments/:id/release", async (request, reply) => {
    const caller = operator(request, reply, true);
    if (!caller) return;
    const reason = String(((request.body ?? {}) as Record<string, unknown>).reason ?? "").trim();
    if (reason.length < 3) return refuse(reply, 400, "reason_required", "say why the lease is released");
    const row = await releaseAssignment(db, request.params.id, reason);
    if (!row) return refuse(reply, 404, "assignment_not_active", "no active lease with that id");
    return { contract: CONTRACT, assignment: row };
  });

}
