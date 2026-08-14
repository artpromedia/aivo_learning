/**
 * Notice + Prior Written Notice (PWN) routes.
 *
 * PWN narrative drafting here is ALWAYS `deterministicPwnNarrative`
 * (domain/compliance/pwn.ts) assembled verbatim from the typed fields — AI
 * drafting of a PWN narrative arrives ONLY via the governed agent
 * (routes/agent.ts, `pwn_drafting` mode), never this route. Issuance is
 * blocked (409) with the full `pwnIssuanceIssues` list while a PWN-carrying
 * notice is incomplete, and requires a human staff member with notice
 * authority — never a service credential.
 */
import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { IepPriorWrittenNotice } from "@aivo/iep-contracts";
import { spedNotices, spedPriorWrittenNotices, type Database, type SpedPriorWrittenNoticeRow } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { retriggerPlanSagas } from "../lib/apply-saga-runner.js";
import { deterministicPwnNarrative, pwnBlockingIssues, pwnIssuanceIssues } from "../domain/compliance/pwn.js";
import {
  countersignIepPwnSchema,
  createIepNoticeSchema,
  createIepPwnSchema,
  getIepPwnByNoticeSchema,
  deliverIepNoticeSchema,
  draftIepPwnNarrativeSchema,
  getIepNoticeSchema,
  getIepPwnSchema,
  issueIepNoticeSchema,
  listIepLearnerNoticesSchema,
  updateIepPwnSchema,
} from "./schemas.js";

/** Shape a `sped_prior_written_notices` row into the contracts type the pure PWN gates validate. */
function toContractPwn(row: SpedPriorWrittenNoticeRow): IepPriorWrittenNotice {
  return {
    id: row.id,
    tenantId: row.tenantId,
    districtId: row.districtId,
    schoolId: row.schoolId,
    learnerId: row.learnerId,
    noticeId: row.noticeId,
    planId: row.planId ?? undefined,
    linkedVersionId: row.linkedVersionId ?? undefined,
    linkedRecommendationId: row.linkedRecommendationId ?? undefined,
    action: { kind: row.actionKind as "proposed" | "refused", description: row.actionDescription },
    explanation: row.explanation,
    evidenceReliedUpon: row.evidenceReliedUpon as IepPriorWrittenNotice["evidenceReliedUpon"],
    proceduralSafeguardsStatement: row.proceduralSafeguardsStatement,
    assistanceResources: row.assistanceResources as string[],
    optionsConsidered: row.optionsConsidered as IepPriorWrittenNotice["optionsConsidered"],
    otherRelevantFactors: row.otherRelevantFactors ?? undefined,
    effectiveDate: row.effectiveDate ?? undefined,
    issuingAgency: row.issuingAgency,
    language: row.language,
    narrative: row.narrativeText
      ? { text: row.narrativeText, provenance: (row.narrativeProvenance as "ai_summary" | "team") ?? "team", draftedAt: row.narrativeDraftedAt?.toISOString() ?? new Date().toISOString() }
      : undefined,
    authorId: row.authorId,
    reviewerId: row.reviewerId ?? undefined,
    reviewerCountersignedAt: row.reviewerCountersignedAt?.toISOString(),
    createdAt: row.createdAt.toISOString(),
    createdBy: row.createdBy ?? undefined,
    source: row.source as IepPriorWrittenNotice["source"],
    updatedAt: row.updatedAt.toISOString(),
    updatedBy: row.updatedBy ?? undefined,
    dataClassification: row.dataClassification as IepPriorWrittenNotice["dataClassification"],
    retentionClass: row.retentionClass as IepPriorWrittenNotice["retentionClass"],
  } as unknown as IepPriorWrittenNotice;
}

/** A human staff actor with notice authority — never a service token. */
function isHumanNoticeAuthority(claims: { sub: string; role?: string }, relationships: readonly string[]): boolean {
  if (!claims.sub || claims.sub === "service") return false;
  return relationships.some((r) => ["case_manager", "sped_lead", "school_admin", "district_admin"].includes(r));
}

export function registerNoticesRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/learners/:learnerId/notices",
    { schema: createIepNoticeSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as {
        noticeType: string;
        planId?: string;
        meetingId?: string;
        language?: string;
        translation?: string;
        linkedRecommendationId?: string;
      };
      const access = await requireStaffOnLearner(db, claims, learnerId, "iep_notice_create", { supportReason: supportReasonFrom(req) });
      if (!access.allow || !access.learner) return reply.status(403).send({ error: "Forbidden" });
      const { learner } = access;
      if (!learner.schoolId) return reply.status(400).send({ error: "Learner has no school assignment.", code: "no_school_assignment" });

      const [row] = await db
        .insert(spedNotices)
        .values({
          tenantId: learner.tenantId,
          districtId: learner.tenantId,
          schoolId: learner.schoolId,
          learnerId: learner.id,
          planId: body.planId,
          noticeType: body.noticeType,
          meetingId: body.meetingId,
          // Binds this notice as the minor-chain `parent_notification` step
          // for the named recommendation (`domain/recommendations.ts`) —
          // never satisfied by staff approval alone.
          linkedRecommendationId: body.linkedRecommendationId,
          language: body.language ?? "en",
          translation: body.translation ?? "not_required",
          deliveryState: "draft",
          createdBy: claims.sub,
        })
        .returning();

      await emitIepAudit({ db, request: req, eventType: "IEP_NOTICE_CREATED", tenantId: learner.tenantId, learnerId: learner.id, resourceId: row!.id, resourceType: "sped_notice", details: { noticeType: body.noticeType } });
      return reply.status(201).send(row);
    },
  );

  app.get(
    "/api/iep/learners/:learnerId/notices",
    { schema: listIepLearnerNoticesSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const access = await requireStaffOnLearner(db, claims, learnerId, "iep_notice_list", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const rows = await db.select().from(spedNotices).where(eq(spedNotices.learnerId, learnerId)).orderBy(desc(spedNotices.createdAt));
      return reply.send(rows);
    },
  );

  app.get(
    "/api/iep/notices/:id",
    { schema: getIepNoticeSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const [notice] = await db.select().from(spedNotices).where(and(eq(spedNotices.id, id), eq(spedNotices.tenantId, claims.tenantId ?? "")));
      if (!notice) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, notice.learnerId, "iep_notice_read", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      return reply.send(notice);
    },
  );

  app.post(
    "/api/iep/notices/:noticeId/pwn",
    { schema: createIepPwnSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { noticeId } = req.params as { noticeId: string };
      const body = req.body as Record<string, unknown>;
      const [notice] = await db.select().from(spedNotices).where(and(eq(spedNotices.id, noticeId), eq(spedNotices.tenantId, claims.tenantId ?? "")));
      if (!notice) return reply.status(404).send({ error: "Not found" });
      if (notice.noticeType !== "prior_written_notice") {
        return reply.status(409).send({ error: "Notice is not a prior_written_notice.", code: "wrong_notice_type" });
      }
      const access = await requireStaffOnLearner(db, claims, notice.learnerId, "iep_pwn_create", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      // One PWN per notice: a repeat create returns the existing row (200)
      // instead of minting a duplicate legal document.
      const [existing] = await db
        .select()
        .from(spedPriorWrittenNotices)
        .where(and(eq(spedPriorWrittenNotices.noticeId, noticeId), eq(spedPriorWrittenNotices.tenantId, notice.tenantId)));
      if (existing) return reply.status(200).send(existing);

      const [row] = await db
        .insert(spedPriorWrittenNotices)
        .values({
          tenantId: notice.tenantId,
          districtId: notice.districtId,
          schoolId: notice.schoolId,
          learnerId: notice.learnerId,
          noticeId,
          planId: body.planId as string | undefined,
          linkedVersionId: body.linkedVersionId as string | undefined,
          linkedRecommendationId: body.linkedRecommendationId as string | undefined,
          actionKind: body.actionKind as string,
          actionDescription: body.actionDescription as string,
          explanation: body.explanation as string,
          evidenceReliedUpon: body.evidenceReliedUpon ?? [],
          proceduralSafeguardsStatement: (body.proceduralSafeguardsStatement as string) ?? "",
          assistanceResources: body.assistanceResources ?? [],
          optionsConsidered: body.optionsConsidered ?? [],
          otherRelevantFactors: body.otherRelevantFactors as string | undefined,
          effectiveDate: body.effectiveDate as string | undefined,
          issuingAgency: body.issuingAgency as string,
          language: (body.language as string) ?? "en",
          authorId: claims.sub,
          createdBy: claims.sub,
        })
        .returning();

      await emitIepAudit({ db, request: req, eventType: "IEP_PWN_CREATED", tenantId: notice.tenantId, learnerId: notice.learnerId, resourceId: row!.id, resourceType: "sped_prior_written_notice", details: { noticeId } });
      return reply.status(201).send(row);
    },
  );

  app.get(
    "/api/iep/notices/:noticeId/pwn",
    { schema: getIepPwnByNoticeSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { noticeId } = req.params as { noticeId: string };
      const [notice] = await db.select().from(spedNotices).where(and(eq(spedNotices.id, noticeId), eq(spedNotices.tenantId, claims.tenantId ?? "")));
      if (!notice) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, notice.learnerId, "iep_pwn_read", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const [pwn] = await db
        .select()
        .from(spedPriorWrittenNotices)
        .where(and(eq(spedPriorWrittenNotices.noticeId, noticeId), eq(spedPriorWrittenNotices.tenantId, notice.tenantId)));
      if (!pwn) return reply.status(404).send({ error: "No PWN exists for this notice." });
      return reply.send(pwn);
    },
  );

  app.get(
    "/api/iep/pwn/:id",
    { schema: getIepPwnSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const [pwn] = await db.select().from(spedPriorWrittenNotices).where(and(eq(spedPriorWrittenNotices.id, id), eq(spedPriorWrittenNotices.tenantId, claims.tenantId ?? "")));
      if (!pwn) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, pwn.learnerId, "iep_pwn_read", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      return reply.send(pwn);
    },
  );

  app.patch(
    "/api/iep/pwn/:id",
    { schema: updateIepPwnSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as Record<string, unknown>;
      const [pwn] = await db.select().from(spedPriorWrittenNotices).where(and(eq(spedPriorWrittenNotices.id, id), eq(spedPriorWrittenNotices.tenantId, claims.tenantId ?? "")));
      if (!pwn) return reply.status(404).send({ error: "Not found" });
      const [notice] = await db.select().from(spedNotices).where(eq(spedNotices.id, pwn.noticeId));
      if (notice && notice.deliveryState !== "draft") {
        return reply.status(409).send({ error: "The carrying notice has already been issued; PWN fields are frozen.", code: "notice_already_issued" });
      }
      const access = await requireStaffOnLearner(db, claims, pwn.learnerId, "iep_pwn_update", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const patch: Record<string, unknown> = { updatedBy: claims.sub, updatedAt: new Date() };
      for (const key of [
        "linkedVersionId",
        "linkedRecommendationId",
        "actionKind",
        "actionDescription",
        "explanation",
        "evidenceReliedUpon",
        "proceduralSafeguardsStatement",
        "assistanceResources",
        "optionsConsidered",
        "otherRelevantFactors",
        "effectiveDate",
        "issuingAgency",
        "language",
      ]) {
        if (body[key] !== undefined) patch[key] = body[key];
      }
      const [row] = await db.update(spedPriorWrittenNotices).set(patch).where(eq(spedPriorWrittenNotices.id, id)).returning();

      await emitIepAudit({ db, request: req, eventType: "IEP_PWN_UPDATED", tenantId: pwn.tenantId, learnerId: pwn.learnerId, resourceId: id, resourceType: "sped_prior_written_notice", details: { fields: Object.keys(body) } });
      return reply.send(row);
    },
  );

  app.post(
    "/api/iep/pwn/:id/narrative",
    { schema: draftIepPwnNarrativeSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const [pwn] = await db.select().from(spedPriorWrittenNotices).where(and(eq(spedPriorWrittenNotices.id, id), eq(spedPriorWrittenNotices.tenantId, claims.tenantId ?? "")));
      if (!pwn) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, pwn.learnerId, "iep_pwn_narrative", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const contractPwn = toContractPwn(pwn);
      const issues = pwnBlockingIssues(contractPwn);
      if (issues.length > 0) {
        await emitIepAudit({ db, request: req, eventType: "IEP_PWN_NARRATIVE_BLOCKED", tenantId: pwn.tenantId, learnerId: pwn.learnerId, resourceId: id, details: { issues } });
        return reply.status(409).send({ error: "PWN is missing required fields; narrative cannot be drafted.", issues });
      }
      const narrativeText = deterministicPwnNarrative(contractPwn)!;
      const [row] = await db
        .update(spedPriorWrittenNotices)
        .set({ narrativeText, narrativeProvenance: "team", narrativeDraftedAt: new Date(), updatedBy: claims.sub, updatedAt: new Date() })
        .where(eq(spedPriorWrittenNotices.id, id))
        .returning();

      await emitIepAudit({ db, request: req, eventType: "IEP_PWN_NARRATIVE_DRAFTED", tenantId: pwn.tenantId, learnerId: pwn.learnerId, resourceId: id, resourceType: "sped_prior_written_notice" });
      return reply.send(row);
    },
  );

  app.post(
    "/api/iep/pwn/:id/countersign",
    { schema: countersignIepPwnSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const [pwn] = await db.select().from(spedPriorWrittenNotices).where(and(eq(spedPriorWrittenNotices.id, id), eq(spedPriorWrittenNotices.tenantId, claims.tenantId ?? "")));
      if (!pwn) return reply.status(404).send({ error: "Not found" });
      if (!claims.sub || claims.sub === "service") return reply.status(403).send({ error: "Countersign requires a human reviewer.", code: "human_actor_required" });
      const access = await requireStaffOnLearner(db, claims, pwn.learnerId, "iep_pwn_countersign", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      if (claims.sub === pwn.authorId) {
        return reply.status(409).send({ error: "The reviewer must differ from the author.", code: "reviewer_equals_author" });
      }

      const [row] = await db
        .update(spedPriorWrittenNotices)
        .set({ reviewerId: claims.sub, reviewerCountersignedAt: new Date(), updatedBy: claims.sub, updatedAt: new Date() })
        .where(eq(spedPriorWrittenNotices.id, id))
        .returning();

      await emitIepAudit({ db, request: req, eventType: "IEP_PWN_COUNTERSIGNED", tenantId: pwn.tenantId, learnerId: pwn.learnerId, resourceId: id, resourceType: "sped_prior_written_notice" });
      return reply.send(row);
    },
  );

  app.post(
    "/api/iep/notices/:id/issue",
    { schema: issueIepNoticeSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const [notice] = await db.select().from(spedNotices).where(and(eq(spedNotices.id, id), eq(spedNotices.tenantId, claims.tenantId ?? "")));
      if (!notice) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, notice.learnerId, "iep_notice_issue", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      if (!isHumanNoticeAuthority(claims, access.relationships)) {
        return reply.status(403).send({ error: "Notice issuance requires a human staff member with notice authority.", code: "notice_authority_required" });
      }
      if (notice.deliveryState !== "draft") {
        return reply.status(409).send({ error: `Notice already ${notice.deliveryState}.`, code: "already_issued" });
      }

      let pwn: SpedPriorWrittenNoticeRow | undefined;
      if (notice.noticeType === "prior_written_notice") {
        [pwn] = await db.select().from(spedPriorWrittenNotices).where(eq(spedPriorWrittenNotices.noticeId, id));
        if (!pwn) {
          return reply.status(409).send({ error: "No PWN record exists for this notice.", issues: ["pwn-missing:pwn_record"] });
        }
        const issues = pwnIssuanceIssues(toContractPwn(pwn));
        if (issues.length > 0) {
          await emitIepAudit({ db, request: req, eventType: "IEP_NOTICE_ISSUANCE_BLOCKED", tenantId: notice.tenantId, learnerId: notice.learnerId, resourceId: id, details: { issues } });
          return reply.status(409).send({ error: "PWN is not ready for issuance.", issues });
        }
      }

      const issued = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(spedNotices)
          .set({ deliveryState: "issued", issuedBy: claims.sub, issuedAt: new Date(), updatedBy: claims.sub, updatedAt: new Date() })
          .where(eq(spedNotices.id, id))
          .returning();
        await enqueueOutboxEvent(tx, {
          eventType: EVENTS.IEP_NOTICE_ISSUED,
          tenantId: notice.tenantId,
          learnerId: notice.learnerId,
          correlationId: req.id,
          payload: { noticeId: id, noticeType: notice.noticeType, issuedBy: claims.sub },
        });
        if (pwn) {
          await enqueueOutboxEvent(tx, {
            eventType: EVENTS.IEP_PWN_ISSUED,
            tenantId: notice.tenantId,
            learnerId: notice.learnerId,
            correlationId: req.id,
            payload: { pwnId: pwn.id, noticeId: id, actionKind: pwn.actionKind },
          });
        }
        return row!;
      });

      await emitIepAudit({ db, request: req, eventType: "IEP_NOTICE_ISSUED", tenantId: notice.tenantId, learnerId: notice.learnerId, resourceId: id, resourceType: "sped_notice" });

      // An issued notice may be the parent-notification step (minor chain)
      // or, via its PWN, the prior-written-notice step (material chain) an
      // open recommendation on this plan was waiting on.
      if (notice.planId) {
        await retriggerPlanSagas(db, notice.planId, req.id).catch((err) => {
          req.log.error({ err: String(err), planId: notice.planId }, "[iep-svc] saga re-trigger after notice issuance failed");
        });
      }
      return reply.send(issued);
    },
  );

  app.post(
    "/api/iep/notices/:id/deliver",
    { schema: deliverIepNoticeSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { state: "delivered" | "viewed" | "acknowledged" | "delivery_failed"; method?: string };
      const [notice] = await db.select().from(spedNotices).where(and(eq(spedNotices.id, id), eq(spedNotices.tenantId, claims.tenantId ?? "")));
      if (!notice) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, notice.learnerId, "iep_notice_deliver", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      if (notice.deliveryState === "draft") {
        return reply.status(409).send({ error: "Notice has not been issued yet.", code: "not_issued" });
      }

      const now = new Date();
      const patch: Record<string, unknown> = { deliveryState: body.state, updatedBy: claims.sub, updatedAt: now };
      if (body.state === "delivered") {
        patch.deliveredAt = now;
        if (body.method) patch.deliveryMethod = body.method;
      }
      if (body.state === "viewed") patch.viewedAt = now;
      const [row] = await db.update(spedNotices).set(patch).where(eq(spedNotices.id, id)).returning();

      await emitIepAudit({ db, request: req, eventType: "IEP_NOTICE_DELIVERED", tenantId: notice.tenantId, learnerId: notice.learnerId, resourceId: id, resourceType: "sped_notice", details: { state: body.state } });
      return reply.send(row);
    },
  );
}
