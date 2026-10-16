/**
 * abc-design §A — domain item bank governance + adult review routes.
 *
 *   GET    /api/learning/domain-items                     list/filter (platform admin)
 *   POST   /api/learning/domain-items                     create draft
 *   POST   /api/learning/domain-items/:id/submit          draft -> in_review
 *   POST   /api/learning/domain-items/:id/approve         in_review -> approved (reviewer != author)
 *   POST   /api/learning/domain-items/:id/retire          approved/draft -> retired (reason required)
 *   GET    /api/learning/domain-items/:id/stats           calibration stats + flag
 *   GET    /api/learning/domain-items/serve               client-safe item payload (approved only)
 *   GET    /api/learning/domain-reviews                   teacher/parent-authority review queue
 *   POST   /api/learning/domain-reviews/:responseId/decide  confirm|reject
 *
 * answer_key is NEVER serialized: list/serve/detail all pass through
 * `domainItemForClient` or an admin projection that also drops the key's
 * content (admins see only that a key exists, not its value).
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { appendAudit, auditEvents, domainItems, domainItemResponses, domainItemStats, domainResponseReviews, learners } from "@aivo/db";
import { extractAuth } from "../lib/tenant.js";
import { decideDomainReview, domainItemForClient, loadDomainItem, type DomainItemRow } from "../services/domain-item-bank.js";
import { DOMAIN_SCORERS } from "../services/domain-scorers.js";

const LOOSE = { additionalProperties: true } as const;

function adminProjection(row: DomainItemRow) {
  return {
    ...domainItemForClient(row),
    status: row.status,
    authoredBy: row.authoredBy,
    reviewedBy: row.reviewedBy,
    hasAnswerKey: row.answerKey != null,
  };
}

async function requirePlatformAdmin(request: FastifyRequest, reply: FastifyReply) {
  const auth = await extractAuth(request);
  if (!auth) {
    reply.code(401).send({ error: "Authentication required" });
    return null;
  }
  if (auth.role !== "PLATFORM_ADMIN" && auth.role !== "service") {
    reply.code(403).send({ error: "platform_admin_required" });
    return null;
  }
  return auth;
}

async function reviewerCanAccess(
  request: FastifyRequest,
  reply: FastifyReply,
  db: any,
  learnerId: string,
) {
  // Reuse the canonical learner-access gate: teachers/parents of the
  // learner's tenant pass; the role check below narrows to adults.
  const auth = await extractAuth(request);
  if (!auth?.tenantId) {
    reply.code(401).send({ error: "Authentication required" });
    return null;
  }
  const [row] = await db.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId)).limit(1);
  if (!row) {
    reply.code(404).send({ error: "Learner not found" });
    return null;
  }
  const isPlatformAdmin = auth.role === "PLATFORM_ADMIN";
  const adultRole = ["PARENT", "TEACHER", "SCHOOL_ADMIN", "DISTRICT_ADMIN", "PLATFORM_ADMIN"].includes(auth.role ?? "");
  if (!adultRole) {
    reply.code(403).send({ error: "adult_review_authority_required" });
    return null;
  }
  if (!isPlatformAdmin && auth.tenantId !== row.tenantId) {
    reply.code(403).send({ error: "Forbidden: tenant mismatch" });
    return null;
  }
  return { auth, tenantId: row.tenantId as string };
}

/** Item-bank mutations audit like every other governed write — one
 *  hash-chained row per decision, actor from the caller's JWT. Audit
 *  failure must not break the mutation (same convention as emitLessonAudit).
 */
async function emitItemBankAudit(request: FastifyRequest, eventType: string, resourceId: string, details: Record<string, unknown>, db: any): Promise<void> {
  const auth = (request as any).auth ?? {};
  try {
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: (auth.tenantId as string | undefined) ?? null,
      userId: typeof auth.sub === "string" && auth.sub !== "service" ? auth.sub : null,
      onBehalfOfId: null,
      eventType,
      resourceType: "domain_item",
      resourceId,
      details: { callerRole: auth.role ?? null, ...details },
      ipAddress:
        (request.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() || request.ip || null,
      userAgent: request.headers["user-agent"] ?? null,
    });
  } catch {
    /* non-fatal — the write itself is already committed */
  }
}

export function registerDomainItemRoutes(app: FastifyInstance, db: any): void {
  // ---- Governance: item bank console -------------------------------------

  app.get("/api/learning/domain-items", { schema: { tags: ["DomainItems"], operationId: "listDomainItems", querystring: LOOSE } }, async (request, reply) => {
    const auth = await requirePlatformAdmin(request, reply);
    if (!auth) return;
    const q = request.query as { schema?: string; status?: string; flagged?: string };
    const conds = [];
    if (q.schema) conds.push(eq(domainItems.schema, q.schema));
    if (q.status) conds.push(eq(domainItems.status, q.status));
    const rows = await db
      .select()
      .from(domainItems)
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(domainItems.itemKey, domainItems.version)
      .limit(500);
    let items = (rows as DomainItemRow[]).map(adminProjection);
    if (q.flagged === "true") {
      const flagged = await db.select({ itemId: domainItemStats.itemId }).from(domainItemStats).where(sql`${domainItemStats.flaggedAt} is not null`);
      const ids = new Set(flagged.map((f: { itemId: string }) => f.itemId));
      items = items.filter((i) => ids.has(i.itemId));
    }
    return { items };
  });

  app.post("/api/learning/domain-items", { schema: { tags: ["DomainItems"], operationId: "createDomainItem", body: LOOSE } }, async (request, reply) => {
    const auth = await requirePlatformAdmin(request, reply);
    if (!auth) return;
    const b = request.body as Record<string, unknown>;
    if (typeof b.itemKey !== "string" || typeof b.schema !== "string" || typeof b.construct !== "string") {
      return reply.code(400).send({ error: "invalid_item", required: ["itemKey", "schema", "construct"] });
    }
    const scoringMode = (b.scoringMode as string) ?? "unscored";
    if (scoringMode === "auto" && !(b.schema in DOMAIN_SCORERS)) {
      return reply.code(400).send({ error: "no_scorer_for_schema", schema: b.schema });
    }
    const [latest] = await db
      .select({ version: domainItems.version })
      .from(domainItems)
      .where(eq(domainItems.itemKey, b.itemKey))
      .orderBy(desc(domainItems.version))
      .limit(1);
    const version = typeof b.version === "number" ? b.version : (latest?.version ?? 0) + 1;
    const [row] = await db
      .insert(domainItems)
      .values({
        itemKey: b.itemKey,
        version,
        schema: b.schema,
        construct: b.construct,
        payload: b.payload ?? {},
        answerKey: b.answerKey ?? null,
        scoringMode,
        rubric: b.rubric ?? null,
        status: "draft",
        authoredBy: auth.sub,
      })
      .returning();
    await emitItemBankAudit(request, "DOMAIN_ITEM_CREATED", (row as DomainItemRow).id, { itemKey: b.itemKey, version, schema: b.schema, scoringMode }, db);
    return adminProjection(row as DomainItemRow);
  });

  app.post("/api/learning/domain-items/:id/submit", { schema: { tags: ["DomainItems"], operationId: "submitDomainItem", params: LOOSE } }, async (request, reply) => {
    const auth = await requirePlatformAdmin(request, reply);
    if (!auth) return;
    const { id } = request.params as { id: string };
    const [row] = await db.select().from(domainItems).where(eq(domainItems.id, id)).limit(1);
    if (!row) return reply.code(404).send({ error: "item_not_found" });
    if (row.status !== "draft") return reply.code(409).send({ error: "not_a_draft", status: row.status });
    await db.update(domainItems).set({ status: "in_review" }).where(eq(domainItems.id, id));
    await emitItemBankAudit(request, "DOMAIN_ITEM_SUBMITTED", id, { itemKey: row.itemKey, version: row.version }, db);
    return adminProjection({ ...(row as DomainItemRow), status: "in_review" });
  });

  app.post("/api/learning/domain-items/:id/approve", { schema: { tags: ["DomainItems"], operationId: "approveDomainItem", params: LOOSE } }, async (request, reply) => {
    const auth = await requirePlatformAdmin(request, reply);
    if (!auth) return;
    const { id } = request.params as { id: string };
    const [row] = await db.select().from(domainItems).where(eq(domainItems.id, id)).limit(1);
    if (!row) return reply.code(404).send({ error: "item_not_found" });
    if (row.status !== "in_review") return reply.code(409).send({ error: "not_in_review", status: row.status });
    // Four-eyes rule, server-enforced: the approver must differ from the author.
    if (row.authoredBy && row.authoredBy === auth.sub) {
      return reply.code(403).send({ error: "author_cannot_approve" });
    }
    await db
      .update(domainItems)
      .set({ status: "approved", reviewedBy: auth.sub, approvedAt: new Date() })
      .where(eq(domainItems.id, id));
    await emitItemBankAudit(request, "DOMAIN_ITEM_APPROVED", id, { itemKey: row.itemKey, version: row.version, authoredBy: row.authoredBy }, db);
    return adminProjection({ ...(row as DomainItemRow), status: "approved", reviewedBy: auth.sub });
  });

  app.post("/api/learning/domain-items/:id/retire", { schema: { tags: ["DomainItems"], operationId: "retireDomainItem", params: LOOSE, body: LOOSE } }, async (request, reply) => {
    const auth = await requirePlatformAdmin(request, reply);
    if (!auth) return;
    const { id } = request.params as { id: string };
    const reason = (request.body as { reason?: string })?.reason;
    if (!reason) return reply.code(400).send({ error: "retire_reason_required" });
    const [row] = await db.select().from(domainItems).where(eq(domainItems.id, id)).limit(1);
    if (!row) return reply.code(404).send({ error: "item_not_found" });
    if (row.status === "retired") return reply.code(409).send({ error: "already_retired" });
    await db
      .update(domainItems)
      .set({ status: "retired", retiredAt: new Date(), retireReason: reason })
      .where(eq(domainItems.id, id));
    await emitItemBankAudit(request, "DOMAIN_ITEM_RETIRED", id, { itemKey: row.itemKey, version: row.version, reason }, db);
    return adminProjection({ ...(row as DomainItemRow), status: "retired" });
  });

  app.get("/api/learning/domain-items/:id/stats", { schema: { tags: ["DomainItems"], operationId: "domainItemStats", params: LOOSE } }, async (request, reply) => {
    const auth = await requirePlatformAdmin(request, reply);
    if (!auth) return;
    const { id } = request.params as { id: string };
    const [stats] = await db.select().from(domainItemStats).where(eq(domainItemStats.itemId, id)).limit(1);
    return { itemId: id, stats: stats ?? null };
  });

  // ---- Serving: client-safe item payload ---------------------------------

  app.get("/api/learning/domain-items/serve", { schema: { tags: ["DomainItems"], operationId: "serveDomainItem", querystring: LOOSE } }, async (request, reply) => {
    const q = request.query as { itemKey?: string; version?: string };
    if (!q.itemKey) return reply.code(400).send({ error: "itemKey_required" });
    const item = await loadDomainItem(db, q.itemKey, Number(q.version ?? "1"));
    if (!item || item.status !== "approved") return reply.code(404).send({ error: "item_not_found" });
    return domainItemForClient(item);
  });

  // ---- Adult review queue ------------------------------------------------

  app.get("/api/learning/domain-reviews", { schema: { tags: ["DomainItems"], operationId: "listDomainReviews", querystring: LOOSE } }, async (request, reply) => {
    const q = request.query as { learnerId?: string };
    if (!q.learnerId) return reply.code(400).send({ error: "learnerId_required" });
    const access = await reviewerCanAccess(request, reply, db, q.learnerId);
    if (!access) return;
    const rows = await db
      .select({
        reviewId: domainResponseReviews.id,
        status: domainResponseReviews.status,
        responseId: domainItemResponses.id,
        learnerId: domainItemResponses.learnerId,
        sessionId: domainItemResponses.sessionId,
        stepId: domainItemResponses.stepId,
        itemId: domainItemResponses.itemId,
        itemVersion: domainItemResponses.itemVersion,
        response: domainItemResponses.response,
        result: domainItemResponses.result,
        createdAt: domainItemResponses.createdAt,
        rubricVersion: domainResponseReviews.rubricVersion,
        aiSuggestion: domainResponseReviews.aiSuggestion,
      })
      .from(domainResponseReviews)
      .innerJoin(domainItemResponses, eq(domainResponseReviews.responseId, domainItemResponses.id))
      .where(and(eq(domainItemResponses.learnerId, q.learnerId), eq(domainItemResponses.tenantId, access.tenantId)))
      .orderBy(desc(domainItemResponses.createdAt))
      .limit(200);
    return { reviews: rows };
  });

  app.post("/api/learning/domain-reviews/:responseId/decide", { schema: { tags: ["DomainItems"], operationId: "decideDomainReview", params: LOOSE, body: LOOSE } }, async (request, reply) => {
    const { responseId } = request.params as { responseId: string };
    const body = request.body as { decision?: string; score?: { correct?: boolean } };
    if (body.decision !== "confirmed" && body.decision !== "rejected") {
      return reply.code(400).send({ error: "invalid_decision" });
    }
    const [resp] = await db.select({ learnerId: domainItemResponses.learnerId, tenantId: domainItemResponses.tenantId }).from(domainItemResponses).where(eq(domainItemResponses.id, responseId)).limit(1);
    if (!resp) return reply.code(404).send({ error: "response_not_found" });
    const access = await reviewerCanAccess(request, reply, db, resp.learnerId);
    if (!access) return;
    const decided = await decideDomainReview(db, {
      responseId,
      reviewerId: access.auth.sub,
      decision: body.decision,
      score: body.score,
    });
    if (!decided.ok) return reply.code(decided.status).send({ error: decided.error });
    await emitItemBankAudit(request, body.decision === "confirmed" ? "DOMAIN_REVIEW_CONFIRMED" : "DOMAIN_REVIEW_REJECTED", responseId, { decision: body.decision }, db);
    return { ok: true, confirmedResult: decided.confirmedResult };
  });
}
