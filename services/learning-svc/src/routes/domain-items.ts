/**
 * abc-design §A — domain item bank governance + adult review routes.
 *
 *   GET    /api/learning/domain-items                     paged list: filters, search, sort, total (platform admin)
 *   POST   /api/learning/domain-items                     create draft (optional catalogue metadata)
 *   POST   /api/learning/domain-items/:id/submit          draft -> in_review
 *   POST   /api/learning/domain-items/:id/approve         in_review -> approved (reviewer != author)
 *   POST   /api/learning/domain-items/:id/retire          approved/draft -> retired (reason required)
 *   GET    /api/learning/domain-items/:id/stats           calibration stats + flag
 *   GET    /api/learning/domain-items/serve               client-safe item payload (approved only)
 *   GET    /api/learning/domain-reviews                   teacher/parent-authority review queue
 *   POST   /api/learning/domain-reviews/:responseId/decide  confirm|reject (legacy) or the K rubric body
 *   POST   /api/learning/internal/k-summative-reviews     K3 intake from tutor-svc's outbox (service token only)
 *
 * K3 (docs/backend-prek12-adaptive-2026-11-08/contracts-k1-k6.md): a K
 * summative lands as a `k_summative` item + pending review; every queue row
 * carries `kind`, the item rubric and the learner's answer; the decide route
 * accepts `{ criteria, decision: confirm | needs_another_look }` for K rows
 * (services/k-summative-reviews.ts) and the legacy body unchanged otherwise.
 *
 * answer_key is NEVER serialized: list/serve/detail all pass through
 * `domainItemForClient` or an admin projection that also drops the key's
 * content (admins see only that a key exists, not its value).
 *
 * The list (BK-F4, docs/admin/bk-f4-item-bank-paging-design.md) speaks the
 * admin grid contract — one page (default 50, max 200), an opaque cursor, a
 * total order, an exact total, server-side search and filters on subject,
 * grade, sub-domain, review state (`status`), surface, schema and flag —
 * through services/domain-item-list.ts. The page carries `rows` and, for the
 * readers that predate paging, the same rows as `items`.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import {
  appendAudit,
  auditEvents,
  domainItems,
  domainItemResponses,
  domainItemStats,
  domainResponseReviews,
  isWholeLearnerSensitiveTopic,
  learners,
  learnerTeachers,
  learnerTherapists,
  resolveLearnerAccess,
  wholeLearnerShareRequests,
  wholeLearnerTopicForStep,
} from "@aivo/db";
import { extractAuth } from "../lib/tenant.js";
import { holdUntilDiscoveryReleased } from "../services/discovery-release.js";
import { decideDomainReview, domainItemForClient, loadDomainItem, resolveReviewSkillBinding, servedDomainItemForClient, wholeLearnerItemIssues, type DomainItemRow } from "../services/domain-item-bank.js";
import { bankedStimulusIssues } from "../services/banked-domain-response.js";
import { DOMAIN_SCORERS } from "../services/domain-scorers.js";
import {
  K_SUMMATIVE_SCHEMA,
  decideKSummativeReview,
  intakeKSummativeReview,
  isKDecisionBody,
  kQueueRowExtras,
  parseKRubric,
  parseKSummativeIntake,
  reviewDecisionAttribution,
  validateKRubricScores,
} from "../services/k-summative-reviews.js";
import {
  domainItemCursors,
  domainItemOrderBy,
  domainItemWhere,
  normalizeDomainItemGrade,
  normalizeDomainItemSubDomain,
  normalizeDomainItemSubject,
  normalizeDomainItemSurface,
  parseDomainItemListQuery,
} from "../services/domain-item-list.js";
import {
  classifyWholeLearnerEvidence,
  isWholeLearnerAnySchema,
  isWholeLearnerHealthSelFamilySchema,
  isWholeLearnerSelfReportSchema,
  readWholeLearnerApprovalBinding,
  validateWholeLearnerApproveBody,
  verifyWholeLearnerItemApproval,
} from "../services/whole-learner-approval.js";
import {
  wholeLearnerHealthSelEnabledForTenant,
  wholeLearnerServePolicy,
  wholeLearnerStepGate,
  type WholeLearnerServePolicy,
} from "../services/whole-learner-policy.js";
import { isTaskSupportSchema, validateTaskSupportItem } from "@aivo/lesson-shell";

/**
 * Authoring validation at every governance transition (create, submit,
 * approve); null = valid, else the 400 body `{ error, issues }`:
 *   - task-support@v1 items (NOVA-WP / LANG-SENT / LANG-TENSE) run the
 *     authoring validator: a falsely generative claim, a key smuggled into
 *     the payload, a meaning-changing presentation or an example the real
 *     scorer does not reproduce never reaches review or approval
 *     (`invalid_task_support_item`);
 *   - BH-09: a sensitive health-literacy item (VIG-LIT@v1) must name the
 *     district-policy topic the resolver gates it on
 *     (`invalid_whole_learner_item`);
 *   - CR-A: the `payload.stimulus` of a listening item (CAD-NOTE, LING-L)
 *     must be exactly `{ kind: "audio", url, transcriptText? }` with an
 *     https URL, and must not name the item's keyed answer in its URL or
 *     transcript (`invalid_item_stimulus`).
 */
function itemIssues(row: { itemKey: string; version: number; schema: string; construct: string; payload: unknown; answerKey: unknown; scoringMode: string; status: string; reviewedBy?: string | null }) {
  const wholeLearner = wholeLearnerItemIssues(row);
  if (wholeLearner.length > 0) return { error: "invalid_whole_learner_item" as const, issues: wholeLearner };
  const stimulus = bankedStimulusIssues(row);
  if (stimulus.length > 0) return { error: "invalid_item_stimulus" as const, issues: stimulus };
  if (!isTaskSupportSchema(row.schema)) return null;
  const taskSupport = validateTaskSupportItem({ ...row, reviewedBy: row.reviewedBy ?? null });
  return taskSupport.length > 0 ? { error: "invalid_task_support_item" as const, issues: taskSupport } : null;
}

const LOOSE = { additionalProperties: true } as const;

/** A row as the drizzle select returns it: the bank row plus its catalogue columns (0385). */
type DomainItemAdminRow = DomainItemRow & {
  subject?: string | null;
  grade?: string | null;
  subDomain?: string | null;
  surface?: string | null;
  createdAt?: Date | string | null;
};

function adminProjection(row: DomainItemAdminRow) {
  const approvalBinding = readWholeLearnerApprovalBinding(row.rubric);
  return {
    ...domainItemForClient(row),
    status: row.status,
    authoredBy: row.authoredBy,
    reviewedBy: row.reviewedBy,
    hasAnswerKey: row.answerKey != null,
    ...(approvalBinding ? { approvalBinding } : {}),
    // Catalogue metadata (BK-F4): null when not recorded.
    subject: row.subject ?? null,
    grade: row.grade ?? null,
    subDomain: row.subDomain ?? null,
    surface: row.surface ?? null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : (row.createdAt ?? null),
  };
}

/** Optional catalogue metadata on a create body: each present value normalized, or the field named. */
function catalogueMetadata(
  b: Record<string, unknown>,
): { ok: true; value: { subject: string | null; grade: string | null; subDomain: string | null; surface: string | null } } | { ok: false; field: string } {
  const normalizers = {
    subject: normalizeDomainItemSubject,
    grade: normalizeDomainItemGrade,
    subDomain: normalizeDomainItemSubDomain,
    surface: normalizeDomainItemSurface,
  } as const;
  const value = { subject: null, grade: null, subDomain: null, surface: null } as Record<keyof typeof normalizers, string | null>;
  for (const field of Object.keys(normalizers) as Array<keyof typeof normalizers>) {
    if (b[field] === undefined || b[field] === null) continue;
    const normalized = normalizers[field](b[field]);
    if (normalized === null) return { ok: false, field };
    value[field] = normalized;
  }
  return { ok: true, value };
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

/**
 * §A review-authority (review fix): an adult review may only be decided by
 *   - a TEACHER or THERAPIST with an ACTIVE relationship to THIS learner
 *     (learner_teachers / learner_therapists row, status ACCEPTED) — a bare
 *     tenant match is NOT enough;
 *   - a SCHOOL_ADMIN or DISTRICT_ADMIN in the learner's tenant;
 *   - PLATFORM_ADMIN.
 * Parents can never confirm/reject their own child's scores.
 */
async function activeTeacherLink(db: any, learnerId: string, userId: string, tenantId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: learnerTeachers.id })
    .from(learnerTeachers)
    .where(and(
      eq(learnerTeachers.learnerId, learnerId),
      eq(learnerTeachers.teacherUserId, userId),
      eq(learnerTeachers.tenantId, tenantId),
      eq(learnerTeachers.status, "ACCEPTED"),
    ))
    .limit(1);
  return Boolean(row);
}

async function activeTherapistLink(db: any, learnerId: string, userId: string, tenantId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: learnerTherapists.id })
    .from(learnerTherapists)
    .where(and(
      eq(learnerTherapists.learnerId, learnerId),
      eq(learnerTherapists.therapistUserId, userId),
      eq(learnerTherapists.tenantId, tenantId),
      eq(learnerTherapists.status, "ACCEPTED"),
    ))
    .limit(1);
  return Boolean(row);
}

async function reviewerCanAccess(
  request: FastifyRequest,
  reply: FastifyReply,
  db: any,
  learnerId: string,
) {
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
  const learnerTenant = row.tenantId as string;
  const role = String(auth.role ?? "");
  if (role === "PLATFORM_ADMIN" || role === "service") {
    return { auth, tenantId: learnerTenant };
  }
  if (role === "SCHOOL_ADMIN" || role === "DISTRICT_ADMIN") {
    if (auth.tenantId === learnerTenant) return { auth, tenantId: learnerTenant };
    reply.code(403).send({ error: "Forbidden: tenant mismatch" });
    return null;
  }
  if (role === "TEACHER" || role === "THERAPIST") {
    if (auth.tenantId !== learnerTenant) {
      reply.code(403).send({ error: "Forbidden: tenant mismatch" });
      return null;
    }
    const linked = role === "TEACHER"
      ? await activeTeacherLink(db, learnerId, auth.sub, learnerTenant)
      : await activeTherapistLink(db, learnerId, auth.sub, learnerTenant);
    if (!linked) {
      reply.code(403).send({ error: "active_learner_relationship_required" });
      return null;
    }
    return { auth, tenantId: learnerTenant };
  }
  reply.code(403).send({ error: "adult_review_authority_required" });
  return null;
}

/** Every learner id the caller may review for — the roster queue's scope. */
async function reviewerLearnerScope(
  auth: { role?: string; sub: string; tenantId?: string },
  db: any,
): Promise<{ ok: true; learnerIds: string[] } | { ok: false; status: number; error: string }> {
  const role = String(auth.role ?? "");
  if (role === "PLATFORM_ADMIN" || role === "service" || role === "SCHOOL_ADMIN" || role === "DISTRICT_ADMIN") {
    const rows = await db
      .select({ learnerId: domainItemResponses.learnerId })
      .from(domainItemResponses)
      .innerJoin(domainResponseReviews, eq(domainResponseReviews.responseId, domainItemResponses.id))
      .where(and(
        eq(domainResponseReviews.status, "pending"),
        role === "PLATFORM_ADMIN" || role === "service" ? undefined : eq(domainItemResponses.tenantId, auth.tenantId!),
      ))
      .groupBy(domainItemResponses.learnerId);
    return { ok: true, learnerIds: rows.map((r: { learnerId: string }) => r.learnerId) };
  }
  if (role === "TEACHER" || role === "THERAPIST") {
    const linkTable = role === "TEACHER" ? learnerTeachers : learnerTherapists;
    const userCol = role === "TEACHER" ? learnerTeachers.teacherUserId : learnerTherapists.therapistUserId;
    const rows = await db
      .select({ learnerId: linkTable.learnerId })
      .from(linkTable)
      .where(and(eq(userCol, auth.sub), eq(linkTable.tenantId, auth.tenantId!), eq(linkTable.status, "ACCEPTED")));
    return { ok: true, learnerIds: rows.map((r: { learnerId: string }) => r.learnerId) };
  }
  return { ok: false, status: 403, error: "adult_review_authority_required" };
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

const SERVE_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function registerDomainItemRoutes(app: FastifyInstance, db: any): void {
  // ---- Governance: item bank console -------------------------------------

  app.get("/api/learning/domain-items", { schema: { tags: ["DomainItems"], operationId: "listDomainItems", querystring: LOOSE } }, async (request, reply) => {
    const auth = await requirePlatformAdmin(request, reply);
    if (!auth) return;
    const parsed = parseDomainItemListQuery((request.query ?? {}) as Record<string, unknown>);
    if (!parsed.ok) return reply.code(400).send({ error: parsed.error, field: parsed.field, reason: parsed.reason });
    const { query } = parsed;
    // Filters, search and flag are all SQL, so `total` and every page agree.
    const where = domainItemWhere(query);
    const [totalRow] = await db.select({ n: count() }).from(domainItems).where(where);
    const total = Number(totalRow?.n ?? 0);
    const rows = await db
      .select()
      .from(domainItems)
      .where(where)
      .orderBy(...domainItemOrderBy(query.sort))
      .limit(query.pageSize)
      .offset(query.offset);
    const items = (rows as DomainItemAdminRow[]).map(adminProjection);
    return {
      rows: items,
      // The pre-paging readers index the collection by this name.
      items,
      total,
      offset: query.offset + 1,
      pageSize: query.pageSize,
      sort: query.sort,
      filters: query.filters,
      ...(query.search ? { search: query.search } : {}),
      ...domainItemCursors(query, items.length, total),
      hiddenColumns: [],
      missingSources: [],
      asOf: new Date().toISOString(),
    };
  });

  app.post("/api/learning/domain-items", { schema: { tags: ["DomainItems"], operationId: "createDomainItem", body: LOOSE } }, async (request, reply) => {
    const auth = await requirePlatformAdmin(request, reply);
    if (!auth) return;
    const b = request.body as Record<string, unknown>;
    if (typeof b.itemKey !== "string" || typeof b.schema !== "string" || typeof b.construct !== "string") {
      return reply.code(400).send({ error: "invalid_item", required: ["itemKey", "schema", "construct"] });
    }
    const scoringMode = (b.scoringMode as string) ?? "unscored";
    if (isWholeLearnerSelfReportSchema(b.schema) && scoringMode === "adult_review") {
      return reply.code(400).send({ error: "self_report_not_gradable", schema: b.schema });
    }
    if (scoringMode === "auto" && !(b.schema in DOMAIN_SCORERS) && !isTaskSupportSchema(b.schema)) {
      return reply.code(400).send({ error: "no_scorer_for_schema", schema: b.schema });
    }
    const createRefused = itemIssues({
      itemKey: b.itemKey, version: 1, schema: b.schema, construct: b.construct,
      payload: b.payload ?? {}, answerKey: b.answerKey ?? null, scoringMode, status: "draft",
    });
    if (createRefused) return reply.code(400).send(createRefused);
    const metadata = catalogueMetadata(b);
    if (!metadata.ok) return reply.code(400).send({ error: "invalid_item", field: metadata.field });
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
        ...metadata.value,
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
    const submitRefused = itemIssues({ ...(row as DomainItemRow), status: "in_review" });
    if (submitRefused) return reply.code(400).send(submitRefused);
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
    const approveRefused = itemIssues({ ...(row as DomainItemRow), status: "approved", reviewedBy: auth.sub });
    if (approveRefused) return reply.code(400).send(approveRefused);

    const rawApproveBody = request.body && typeof request.body === "object" && !Array.isArray(request.body)
      ? (request.body as Record<string, unknown>)
      : null;
    const hasExplicitBindingBody = Boolean(rawApproveBody && Object.keys(rawApproveBody).length > 0);
    const shouldBindApproval = isWholeLearnerAnySchema(row.schema) || hasExplicitBindingBody;
    let nextRubric = row.rubric;
    let approvalAuditDetails: Record<string, unknown> = {};
    if (shouldBindApproval) {
      const validated = validateWholeLearnerApproveBody(rawApproveBody, row as DomainItemRow, auth.sub);
      if (!validated.ok) {
        return reply.code(validated.status).send({ error: validated.error, detail: validated.detail });
      }
      nextRubric = validated.updatedRubric;
      approvalAuditDetails = {
        contentDigest: validated.binding.contentDigest,
        rubricDigest: validated.binding.rubricDigest,
        packId: validated.binding.packId,
        packDigest: validated.binding.packDigest,
        scope: validated.binding.scope,
      };
    }

    await db
      .update(domainItems)
      .set({
        status: "approved",
        reviewedBy: auth.sub,
        approvedAt: new Date(),
        ...(shouldBindApproval ? { rubric: nextRubric } : {}),
      })
      .where(eq(domainItems.id, id));
    await emitItemBankAudit(
      request,
      "DOMAIN_ITEM_APPROVED",
      id,
      { itemKey: row.itemKey, version: row.version, authoredBy: row.authoredBy, ...approvalAuditDetails },
      db,
    );
    return adminProjection({ ...(row as DomainItemRow), status: "approved", reviewedBy: auth.sub, rubric: nextRubric });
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
    const q = request.query as {
      itemKey?: string;
      version?: string;
      learnerId?: string;
      gradeBand?: string;
      locale?: string;
      representation?: string;
      topic?: string;
    };
    if (!q.itemKey) return reply.code(400).send({ error: "itemKey_required" });
    // Discovery release: an item served to a learner (a learner caller, or
    // any caller naming the learner) is held until that learner's discovery
    // is complete. The gate reads the learner in the caller's tenant; a
    // learner outside it reads as managed (discovery_brain_gate) and is held.
    // An authoring preview that names no learner serves no learner and
    // stays open.
    {
      const auth = await extractAuth(request);
      const role = String(auth?.role ?? "").toUpperCase();
      const claim = (auth as { learnerId?: unknown } | null)?.learnerId;
      const servedLearnerId =
        typeof q.learnerId === "string" && q.learnerId.length > 0
          ? q.learnerId
          : role === "LEARNER"
            ? (typeof claim === "string" ? claim : auth?.sub ?? null)
            : null;
      if (servedLearnerId && SERVE_UUID_RE.test(servedLearnerId)) {
        let tenantId = typeof auth?.tenantId === "string" && auth.tenantId ? auth.tenantId : null;
        if (!tenantId) {
          const [row] = await db.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, servedLearnerId)).limit(1);
          tenantId = (row?.tenantId as string | undefined) ?? null;
        }
        if (!tenantId) return reply.code(404).send({ error: "item_not_found" });
        if (await holdUntilDiscoveryReleased(db, reply, tenantId, servedLearnerId)) return;
      }
    }
    const item = await loadDomainItem(db, q.itemKey, Number(q.version ?? "1"));
    if (!item || item.status !== "approved") return reply.code(404).send({ error: "item_not_found" });

    let policy: WholeLearnerServePolicy | null = null;
    if (isWholeLearnerHealthSelFamilySchema(item.schema)) {
      const auth = await extractAuth(request);
      if (!auth?.tenantId) return reply.code(404).send({ error: "item_not_found" });
      if (q.learnerId) {
        policy = await wholeLearnerServePolicy(db, { tenantId: auth.tenantId, learnerId: q.learnerId });
        const withheld = wholeLearnerStepGate(
          { domainTask: { schema: item.schema, payload: (item.payload ?? {}) as Record<string, unknown> } },
          policy,
        );
        if (withheld) return reply.code(404).send({ error: "item_not_found" });
      } else if (!(await wholeLearnerHealthSelEnabledForTenant(db, auth.tenantId))) {
        return reply.code(404).send({ error: "item_not_found" });
      }
    }

    const effectiveTopic =
      q.topic ??
      wholeLearnerTopicForStep(item.schema, (item.payload ?? undefined) as Record<string, unknown> | undefined) ??
      null;
    const approvalCheck = verifyWholeLearnerItemApproval(item, {
      ...(q.gradeBand !== undefined
        ? { gradeBand: q.gradeBand as any }
        : policy
          ? { gradeBand: policy.gradeBand }
          : {}),
      topic: typeof effectiveTopic === "string" ? effectiveTopic : null,
      locale: q.locale ?? null,
      representation: q.representation ?? null,
    });
    if (!approvalCheck.ok) return reply.code(404).send({ error: "item_not_found" });

    // CR-A: a stimulus that does not pass the bank's check is left off.
    return servedDomainItemForClient(item);
  });

  // ---- K3 intake (tutor-svc outbox → pending adult review) ---------------

  app.post("/api/learning/internal/k-summative-reviews", { schema: { tags: ["DomainItems"], operationId: "intakeKSummativeReview", body: LOOSE } }, async (request, reply) => {
    // Internal seam: the global auth hook admits JWTs too, so pin this write
    // to service-token callers explicitly (same rule as the other
    // /api/learning/internal routes).
    if ((request as any).auth?.role !== "service") {
      return reply.code(403).send({ error: "internal_route", message: "service token required" });
    }
    const parsed = parseKSummativeIntake(request.body);
    if (!parsed.ok) return reply.code(400).send({ error: parsed.error, missing: parsed.missing });
    const outcome = await intakeKSummativeReview(db, parsed.value);
    if (!outcome.ok) return reply.code(outcome.status).send({ error: outcome.error });
    if (!outcome.deduped) {
      await emitItemBankAudit(request, "K_SUMMATIVE_REVIEW_QUEUED", outcome.itemId, {
        responseId: outcome.responseId,
        reviewId: outcome.reviewId,
        tenantId: parsed.value.tenantId,
        learnerId: parsed.value.learnerId,
        sessionId: parsed.value.sessionId,
        stepId: parsed.value.stepId,
        skillId: parsed.value.skillId,
        idempotencyKey: parsed.value.idempotencyKey,
      }, db);
    }
    return { responseId: outcome.responseId, reviewId: outcome.reviewId, deduped: outcome.deduped };
  });

  // ---- Adult review queue ------------------------------------------------

  app.get("/api/learning/domain-reviews", { schema: { tags: ["DomainItems"], operationId: "listDomainReviews", querystring: LOOSE } }, async (request, reply) => {
    const q = request.query as { learnerId?: string };
    const auth = await extractAuth(request);
    if (!auth?.tenantId) return reply.code(401).send({ error: "Authentication required" });

    // Roster queue: without learnerId the caller gets the pending reviews
    // for EVERY learner they are authorized for (teacher/therapist = their
    // active-relationship roster; school/district/platform admins = their
    // tenant scope), each row carrying the learner display name.
    let learnerScope: string[];
    if (q.learnerId) {
      const access = await reviewerCanAccess(request, reply, db, q.learnerId);
      if (!access) return;
      learnerScope = [q.learnerId];
    } else {
      const scope = await reviewerLearnerScope({ role: auth.role, sub: auth.sub, tenantId: auth.tenantId }, db);
      if (!scope.ok) return reply.code(scope.status).send({ error: scope.error });
      learnerScope = scope.learnerIds;
      if (learnerScope.length === 0) return { reviews: [] };
    }
    const rows = await db
      .select({
        reviewId: domainResponseReviews.id,
        status: domainResponseReviews.status,
        responseId: domainItemResponses.id,
        tenantId: domainItemResponses.tenantId,
        learnerId: domainItemResponses.learnerId,
        learnerName: learners.name,
        sessionId: domainItemResponses.sessionId,
        stepId: domainItemResponses.stepId,
        itemId: domainItemResponses.itemId,
        itemVersion: domainItemResponses.itemVersion,
        response: domainItemResponses.response,
        result: domainItemResponses.result,
        createdAt: domainItemResponses.createdAt,
        rubricVersion: domainResponseReviews.rubricVersion,
        aiSuggestion: domainResponseReviews.aiSuggestion,
        // K3: the item columns every row's `kind` / `rubric` / `title` /
        // `prompt` / `subject` / `grade` derive from (null for a response
        // recorded against a missing item).
        itemSchema: domainItems.schema,
        itemRubric: domainItems.rubric,
        itemPayload: domainItems.payload,
        itemSubject: domainItems.subject,
        itemGrade: domainItems.grade,
      })
      .from(domainResponseReviews)
      .innerJoin(domainItemResponses, eq(domainResponseReviews.responseId, domainItemResponses.id))
      .innerJoin(learners, eq(domainItemResponses.learnerId, learners.id))
      .leftJoin(domainItems, eq(domainItemResponses.itemId, domainItems.id))
      .where(and(
        inArray(domainItemResponses.learnerId, learnerScope),
        eq(domainResponseReviews.status, "pending"),
      ))
      .orderBy(desc(domainItemResponses.createdAt))
      .limit(200);

    const policyByLearner = new Map<string, Promise<WholeLearnerServePolicy>>();
    const policyFor = (tenantId: string, learnerId: string) => {
      const key = `${tenantId}:${learnerId}`;
      let p = policyByLearner.get(key);
      if (!p) {
        p = wholeLearnerServePolicy(db, { tenantId, learnerId });
        policyByLearner.set(key, p);
      }
      return p;
    };

    const visibleReviews: Array<Record<string, unknown>> = [];
    for (const row of rows as Array<Record<string, unknown>>) {
      const { tenantId: rowTenantId, itemSchema, itemRubric, itemPayload, itemSubject, itemGrade, ...base } = row;
      const schemaStr = (itemSchema as string | null) ?? null;
      if (isWholeLearnerSelfReportSchema(schemaStr)) continue;
      if (isWholeLearnerHealthSelFamilySchema(schemaStr)) {
        const policy = await policyFor(String(rowTenantId), String(base.learnerId));
        const withheld = wholeLearnerStepGate(
          { domainTask: { schema: schemaStr, payload: ((itemPayload ?? {}) as Record<string, unknown>) } },
          policy,
        );
        if (withheld) continue;
      }
      const evidenceClassification = classifyWholeLearnerEvidence({
        schema: schemaStr,
        scoringMode: "adult_review",
      });
      visibleReviews.push({
        ...base,
        ...(evidenceClassification ? { evidenceClassification } : {}),
        ...kQueueRowExtras({
          itemSchema: schemaStr,
          itemRubric,
          itemPayload,
          itemSubject: itemSubject as string | null,
          itemGrade: itemGrade as string | null,
          rubricVersion: base.rubricVersion as string | null,
          response: base.response,
        }),
      });
    }
    return { reviews: visibleReviews };
  });

  app.post("/api/learning/domain-reviews/:responseId/decide", { schema: { tags: ["DomainItems"], operationId: "decideDomainReview", params: LOOSE, body: LOOSE } }, async (request, reply) => {
    const { responseId } = request.params as { responseId: string };
    const body = request.body as { decision?: string; score?: { correct?: unknown }; criteria?: unknown };
    // K3: `{ criteria, decision: confirm | needs_another_look }` is the K
    // rubric body; anything else is validated as the legacy boolean body.
    const kBody = isKDecisionBody(body) ? body : null;
    if (!kBody) {
      if (body.decision !== "confirmed" && body.decision !== "rejected") {
        return reply.code(400).send({ error: "invalid_decision" });
      }
      if (body.decision === "confirmed" && typeof body.score?.correct !== "boolean") {
        return reply.code(400).send({ error: "score_required", detail: "confirmed requires score.correct (boolean)" });
      }
    }
    const [resp] = await db.select({
      learnerId: domainItemResponses.learnerId,
      tenantId: domainItemResponses.tenantId,
      sessionId: domainItemResponses.sessionId,
      stepId: domainItemResponses.stepId,
      itemId: domainItemResponses.itemId,
      itemVersion: domainItemResponses.itemVersion,
      response: domainItemResponses.response,
      rubricVersion: domainResponseReviews.rubricVersion,
      reviewStatus: domainResponseReviews.status,
      itemSchema: domainItems.schema,
      itemRubric: domainItems.rubric,
      itemPayload: domainItems.payload,
      itemConstruct: domainItems.construct,
      itemSubject: domainItems.subject,
    })
      .from(domainItemResponses)
      .innerJoin(domainResponseReviews, eq(domainResponseReviews.responseId, domainItemResponses.id))
      .leftJoin(domainItems, eq(domainItemResponses.itemId, domainItems.id))
      .where(eq(domainItemResponses.id, responseId))
      .limit(1);
    if (!resp) return reply.code(404).send({ error: "response_not_found" });
    if (isWholeLearnerSelfReportSchema(resp.itemSchema)) {
      return reply.code(409).send({ error: "self_report_not_gradable" });
    }
    const isKRow = resp.itemSchema === K_SUMMATIVE_SCHEMA;
    if (kBody && !isKRow) {
      return reply.code(400).send({ error: "invalid_decision", detail: "criteria + confirm|needs_another_look is the k_summative body; this row takes confirmed|rejected" });
    }
    if (!kBody && isKRow) {
      return reply.code(400).send({ error: "invalid_decision", detail: "a k_summative row takes { criteria: [{ id, score }], decision: confirm|needs_another_look }" });
    }
    // Reviewer authorization first (tenant + active relationship), then the
    // B03 binding: tenant/learner/session/step/item-version/rubric must all
    // agree with the ORIGINAL lesson before any decision is written, and the
    // observation's skill is the canonical graph skill, never the step id.
    const access = await reviewerCanAccess(request, reply, db, resp.learnerId);
    if (!access) return;
    if (access.tenantId !== resp.tenantId) return reply.code(409).send({ error: "response_tenant_mismatch" });
    if (isWholeLearnerHealthSelFamilySchema(resp.itemSchema)) {
      const policy = await wholeLearnerServePolicy(db, { tenantId: resp.tenantId, learnerId: resp.learnerId });
      const withheld = wholeLearnerStepGate(
        { domainTask: { schema: resp.itemSchema, payload: ((resp.itemPayload ?? {}) as Record<string, unknown>) } },
        policy,
      );
      if (withheld) {
        return reply.code(403).send({ error: "whole_learner_policy_withheld", reason: withheld.reason });
      }
    }
    if (resp.reviewStatus !== "pending") {
      if (!kBody) return reply.code(409).send({ error: "review_already_decided" });
      const who = await reviewDecisionAttribution(db, responseId);
      return reply.code(409).send({ error: "review_already_decided", decidedBy: who.decidedBy, decidedAt: who.decidedAt });
    }

    if (kBody) {
      // K row: the skill is the item's construct (the K lesson's skill) —
      // there is no lesson session to bind to; the rubric is the item's.
      const rubric = parseKRubric(resp.itemRubric);
      if (!rubric) return reply.code(409).send({ error: "rubric_unavailable", detail: "the k_summative item carries no usable rubric" });
      const scored = validateKRubricScores(rubric, kBody.criteria as Array<{ id?: unknown; score?: unknown }>);
      if (!scored.ok) return reply.code(400).send({ error: scored.error, missing: scored.missing });
      const skillId = typeof resp.itemConstruct === "string" && resp.itemConstruct.length > 0 ? resp.itemConstruct : null;
      if (!skillId || skillId === resp.stepId) return reply.code(409).send({ error: "skill_binding_unresolved" });
      const responsePayload = (resp.response && typeof resp.response === "object" ? resp.response : {}) as Record<string, unknown>;
      const serverVerdict =
        responsePayload.serverVerdict === "correct" || responsePayload.serverVerdict === "incorrect"
          ? (responsePayload.serverVerdict as "correct" | "incorrect")
          : null;
      const decided = await decideKSummativeReview(db, {
        responseId,
        reviewerId: access.auth.sub,
        decision: kBody.decision,
        scores: scored.scores,
        rubric,
        skillId,
        subject: resp.itemSubject ?? null,
        learnerId: resp.learnerId,
        tenantId: resp.tenantId,
        sessionId: resp.sessionId,
        stepId: resp.stepId,
        itemId: resp.itemId ?? null,
        itemVersion: resp.itemVersion,
        serverVerdict,
      });
      if (!decided.ok) {
        if (decided.status === 409) {
          const who = await reviewDecisionAttribution(db, responseId);
          return reply.code(409).send({ error: decided.error, decidedBy: who.decidedBy, decidedAt: who.decidedAt });
        }
        return reply.code(decided.status).send({ error: decided.error });
      }
      await emitItemBankAudit(request, kBody.decision === "confirm" ? "DOMAIN_REVIEW_CONFIRMED" : "DOMAIN_REVIEW_NEEDS_ANOTHER_LOOK", responseId, {
        decision: kBody.decision,
        kind: "k_summative",
        reviewId: decided.reviewId,
        skillId,
        skillBinding: "construct",
        criteria: scored.scores,
        sessionId: resp.sessionId,
        stepId: resp.stepId,
        itemId: resp.itemId ?? null,
        itemVersion: resp.itemVersion,
        masteryEnqueued: decided.masteryEnqueued,
      }, db);
      return { ok: true, decision: decided.decision, reviewId: decided.reviewId, skillId, masteryEnqueued: decided.masteryEnqueued };
    }

    // Legacy body on a legacy row — exactly as before the K3 extension.
    const legacyDecision = body.decision as "confirmed" | "rejected";
    const bound = await resolveReviewSkillBinding(db, {
      tenantId: resp.tenantId,
      learnerId: resp.learnerId,
      sessionId: resp.sessionId,
      stepId: resp.stepId,
      itemId: resp.itemId ?? null,
      itemVersion: resp.itemVersion,
      reviewRubricVersion: resp.rubricVersion ?? null,
    });
    if (!bound.ok) return reply.code(bound.status).send({ error: bound.error, ...(bound.detail ? { detail: bound.detail } : {}) });
    const decided = await decideDomainReview(db, {
      responseId,
      reviewerId: access.auth.sub,
      decision: legacyDecision,
      score: body.score,
      skillId: bound.binding.skillId,
      skillBinding: bound.binding.binding,
      feedsMastery: bound.binding.feedsMastery,
      subject: bound.binding.subject,
      learnerId: resp.learnerId,
      tenantId: resp.tenantId,
      sessionId: resp.sessionId,
      stepId: resp.stepId,
      itemId: resp.itemId ?? null,
      itemVersion: resp.itemVersion,
    });
    if (!decided.ok) return reply.code(decided.status).send({ error: decided.error });
    await emitItemBankAudit(request, legacyDecision === "confirmed" ? "DOMAIN_REVIEW_CONFIRMED" : "DOMAIN_REVIEW_REJECTED", responseId, {
      decision: legacyDecision,
      reviewId: decided.reviewId,
      skillId: bound.binding.skillId,
      skillBinding: bound.binding.binding,
      sessionId: resp.sessionId,
      stepId: resp.stepId,
      itemId: resp.itemId ?? null,
      itemVersion: resp.itemVersion,
      masteryEnqueued: decided.masteryEnqueued,
    }, db);
    return {
      ok: true,
      confirmedResult: decided.confirmedResult,
      reviewId: decided.reviewId,
      skillId: bound.binding.skillId,
      skillBinding: bound.binding.binding,
      // Honest evidence state: a confirmed practice_only review is recorded
      // but moves no mastery; with the mastery model flag off nothing is
      // enqueued either, and the client must not claim it was.
      masteryEnqueued: decided.masteryEnqueued,
    };
  });

  /**
   * Whole-Learner Health & SEL — purpose- and role-bounded evidence read.
   *
   *   - Approved purposes ONLY: `learner_self_review`, `learner_sharing`,
   *     `instructional_support` (analytics / marketing / model_training /
   *     unspecified purposes fail closed with 403 `purpose_not_approved`).
   *   - `learner_self_review`: learner `self` ONLY.
   *   - `learner_sharing`: `guardian`, `therapist`, or `case_manager` ONLY,
   *     restricted to explicit `whole_learner_share_requests` rows permitted
   *     by active district policy + statutory `shareRecipients` floor.
   *   - `instructional_support`: `self`, `guardian`, `teacher`, `therapist`,
   *     `case_manager`, or `sped_lead` ONLY. Staff NEVER receive private
   *     `learner_self_report` rows; guardians only see `learner_self_report`
   *     rows explicitly shared by the learner.
   */
  const WHOLE_LEARNER_EVIDENCE_PURPOSES = [
    "learner_self_review",
    "learner_sharing",
    "instructional_support",
  ] as const;
  type WholeLearnerEvidencePurpose = (typeof WHOLE_LEARNER_EVIDENCE_PURPOSES)[number];

  app.get(
    "/api/learning/learners/:learnerId/whole-learner/evidence",
    {
      schema: {
        tags: ["DomainItems"],
        operationId: "getWholeLearnerEvidence",
        params: LOOSE,
        querystring: LOOSE,
      },
    },
    async (request, reply) => {
      const auth = await extractAuth(request);
      if (!auth) return reply.code(401).send({ error: "unauthorized" });

      const { learnerId } = request.params as { learnerId: string };
      const { purpose } = (request.query ?? {}) as { purpose?: string };
      if (
        typeof purpose !== "string" ||
        !(WHOLE_LEARNER_EVIDENCE_PURPOSES as readonly string[]).includes(purpose)
      ) {
        return reply.code(403).send({ error: "purpose_not_approved" });
      }
      const typedPurpose = purpose as WholeLearnerEvidencePurpose;

      const [learner] = await db
        .select({ id: learners.id, tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      if (!learner) return reply.code(404).send({ error: "learner_not_found" });

      if (!(await wholeLearnerHealthSelEnabledForTenant(db, learner.tenantId))) {
        return reply.code(403).send({ error: "whole_learner_feature_disabled" });
      }

      const decision = await resolveLearnerAccess(db, {
        actorId: auth.sub,
        actorRole: auth.role,
        actorTenantId: auth.tenantId,
        learnerId,
        learnerSession: true,
      });
      if (!decision.allow) {
        return reply.code(403).send({ error: "forbidden", reason: decision.reason });
      }

      const rels = new Set(decision.relationships);
      if (typedPurpose === "learner_self_review" && !rels.has("self")) {
        return reply.code(403).send({ error: "role_not_permitted_for_purpose" });
      }
      if (
        typedPurpose === "learner_sharing" &&
        !rels.has("guardian") &&
        !rels.has("therapist") &&
        !rels.has("case_manager")
      ) {
        return reply.code(403).send({ error: "role_not_permitted_for_purpose" });
      }
      if (
        typedPurpose === "instructional_support" &&
        !rels.has("self") &&
        !rels.has("guardian") &&
        !rels.has("teacher") &&
        !rels.has("therapist") &&
        !rels.has("case_manager") &&
        !rels.has("sped_lead")
      ) {
        return reply.code(403).send({ error: "role_not_permitted_for_purpose" });
      }

      const policy = await wholeLearnerServePolicy(db, {
        tenantId: learner.tenantId,
        learnerId,
      });

      const shareRows = await db
        .select()
        .from(wholeLearnerShareRequests)
        .where(
          and(
            eq(wholeLearnerShareRequests.tenantId, learner.tenantId),
            eq(wholeLearnerShareRequests.learnerId, learnerId),
          ),
        )
        .orderBy(desc(wholeLearnerShareRequests.requestedAt));

      if (typedPurpose === "learner_sharing") {
        const items = [];
        for (const share of shareRows) {
          const summaryObj =
            share.summary && typeof share.summary === "object" && !Array.isArray(share.summary)
              ? (share.summary as Record<string, unknown>)
              : {};
          if (
            isWholeLearnerHealthSelFamilySchema(share.schema) &&
            wholeLearnerStepGate({ domainTask: { schema: share.schema, payload: summaryObj } }, policy)
          ) {
            continue;
          }
          if (!rels.has("guardian")) {
            const topic = wholeLearnerTopicForStep(share.schema, summaryObj);
            if (isWholeLearnerSensitiveTopic(topic)) {
              const allowedRecipients = policy.floors?.full.get(topic)?.shareRecipients ?? [];
              const permitted =
                (rels.has("therapist") && allowedRecipients.includes("counselor")) ||
                (rels.has("case_manager") && allowedRecipients.includes("case_manager"));
              if (!permitted) continue;
            }
          }
          items.push({
            requestId: share.id,
            responseId: share.responseId,
            lessonSessionId: share.lessonSessionId,
            stepId: share.stepId,
            schema: share.schema,
            evidenceClassification:
              classifyWholeLearnerEvidence({ schema: share.schema, scoringMode: null }) ??
              "learner_self_report",
            practiceOnly: true,
            countsTowardMastery: false,
            state: share.state,
            summary: summaryObj,
            redactedPaths: share.redactedPaths,
            requestedAt: share.requestedAt,
          });
        }
        return { learnerId, purpose: typedPurpose, items };
      }

      const sharedResponseIds = new Set<string>();
      const sharedStepKeys = new Set<string>();
      for (const share of shareRows) {
        if (share.responseId) sharedResponseIds.add(share.responseId);
        sharedStepKeys.add(`${share.lessonSessionId}:${share.stepId}`);
      }

      const responseRows = await db
        .select({
          id: domainItemResponses.id,
          sessionId: domainItemResponses.sessionId,
          stepId: domainItemResponses.stepId,
          itemId: domainItemResponses.itemId,
          itemVersion: domainItemResponses.itemVersion,
          response: domainItemResponses.response,
          result: domainItemResponses.result,
          evidence: domainItemResponses.evidence,
          createdAt: domainItemResponses.createdAt,
          itemKey: domainItems.itemKey,
          itemSchema: domainItems.schema,
          itemConstruct: domainItems.construct,
          itemScoringMode: domainItems.scoringMode,
          itemPayload: domainItems.payload,
          itemAnswerKey: domainItems.answerKey,
          itemRubric: domainItems.rubric,
          itemStatus: domainItems.status,
          itemAuthoredBy: domainItems.authoredBy,
        })
        .from(domainItemResponses)
        .leftJoin(domainItems, eq(domainItems.id, domainItemResponses.itemId))
        .where(
          and(
            eq(domainItemResponses.tenantId, learner.tenantId),
            eq(domainItemResponses.learnerId, learnerId),
          ),
        )
        .orderBy(desc(domainItemResponses.createdAt));

      const items = [];
      for (const row of responseRows) {
        const ev =
          row.evidence && typeof row.evidence === "object" && !Array.isArray(row.evidence)
            ? (row.evidence as Record<string, unknown>)
            : null;
        const respObj =
          row.response && typeof row.response === "object" && !Array.isArray(row.response)
            ? (row.response as Record<string, unknown>)
            : {};
        const schema =
          row.itemSchema ??
          (typeof ev?.schema === "string" ? ev.schema : null) ??
          (typeof respObj.schema === "string" ? respObj.schema : null);
        if (!isWholeLearnerAnySchema(schema)) continue;
        if (ev && typeof ev.withheldReason === "string" && ev.withheldReason.length > 0) {
          continue;
        }

        const itemPayload =
          row.itemPayload && typeof row.itemPayload === "object" && !Array.isArray(row.itemPayload)
            ? (row.itemPayload as Record<string, unknown>)
            : {};
        if (isWholeLearnerHealthSelFamilySchema(schema)) {
          if (wholeLearnerStepGate({ domainTask: { schema, payload: itemPayload } }, policy)) {
            continue;
          }
          if (row.itemId && row.itemSchema) {
            if (row.itemStatus !== "approved") continue;
            const topic = wholeLearnerTopicForStep(schema, itemPayload);
            const verified = verifyWholeLearnerItemApproval(
              {
                version: row.itemVersion,
                schema: row.itemSchema,
                construct: row.itemConstruct ?? "",
                scoringMode: row.itemScoringMode ?? "unscored",
                payload: row.itemPayload,
                answerKey: row.itemAnswerKey,
                rubric: row.itemRubric,
                authoredBy: row.itemAuthoredBy,
              },
              {
                gradeBand: policy.gradeBand,
                topic: typeof topic === "string" ? topic : null,
              },
            );
            if (!verified.ok) continue;
          }
        }

        const evidenceClassification =
          (typeof ev?.evidenceClassification === "string"
            ? (ev.evidenceClassification as
                | "adult_observation"
                | "learner_self_report"
                | "skill_practice")
            : null) ??
          classifyWholeLearnerEvidence({
            schema,
            scoringMode: row.itemScoringMode ?? null,
          });
        if (!evidenceClassification) continue;

        if (typedPurpose === "instructional_support") {
          if (!rels.has("self") && !rels.has("guardian")) {
            // Staff NEVER receive private learner self-report reflections.
            if (evidenceClassification === "learner_self_report") continue;
          } else if (rels.has("guardian") && !rels.has("self")) {
            const isShared =
              sharedResponseIds.has(row.id) ||
              sharedStepKeys.has(`${row.sessionId}:${row.stepId}`);
            if (evidenceClassification === "learner_self_report" && !isShared) continue;
          }
        }

        items.push({
          responseId: row.id,
          sessionId: row.sessionId,
          stepId: row.stepId,
          itemKey: row.itemKey ?? null,
          itemVersion: row.itemVersion,
          schema,
          result: row.result,
          evidenceClassification,
          practiceOnly:
            evidenceClassification === "learner_self_report"
              ? true
              : typeof ev?.practiceOnly === "boolean"
                ? ev.practiceOnly
                : row.result !== "correct" && row.result !== "incorrect",
          countsTowardMastery:
            evidenceClassification === "learner_self_report"
              ? false
              : typeof ev?.countsTowardMastery === "boolean"
                ? ev.countsTowardMastery
                : false,
          approvalDigest: typeof ev?.approvalDigest === "string" ? ev.approvalDigest : null,
          response: respObj,
          createdAt: row.createdAt,
        });
      }

      return { learnerId, purpose: typedPurpose, items };
    },
  );
}
