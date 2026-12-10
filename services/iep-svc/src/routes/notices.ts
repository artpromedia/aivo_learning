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
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { IepPriorWrittenNotice } from "@aivo/iep-contracts";
import { isTenantContextId, spedIepPlans, spedIepVersions, spedMeetings, spedNoticeFamilyReceipts, withTenantContext, spedNotices, spedPriorWrittenNotices, spedProgressReports, type Database, type SpedPriorWrittenNoticeRow } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireGuardianOnLearner, requireStaffOnLearner } from "../lib/authz.js";
import { authorizeIepAction, IEP_DENIED_MESSAGE } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { retriggerPlanSagas } from "../lib/apply-saga-runner.js";
import { familyReleasedNoticeWhere } from "../lib/family-release.js";
import { validateDeliveryReport } from "../domain/notice-delivery.js";
import { deterministicPwnNarrative, pwnBlockingIssues, pwnIssuanceIssues } from "../domain/compliance/pwn.js";
import {
  acknowledgeFamilyNoticeSchema,
  countersignIepPwnSchema,
  createIepNoticeSchema,
  setIepParentNoticeLanguageSchema,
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
import { iepRouteLog } from "../lib/route-log.js";

type NoticeTx = Parameters<Parameters<Database["transaction"]>[0]>[0];
type NoticeScope = Pick<typeof spedNotices.$inferSelect, "id" | "tenantId" | "learnerId" | "planId">;
type PwnScope = Pick<SpedPriorWrittenNoticeRow, "noticeId" | "tenantId" | "learnerId" | "planId" | "linkedVersionId">;
const revisionConflict = { code: "notice_revision_conflict", error: "Review the current plan and notice before continuing." };

// An optional link is not evidence of authority. Bind it to the carrying
// notice and keep the referenced revision stable until this write commits.
async function currentNoticeRevision(tx: NoticeTx, notice: NoticeScope, detail: PwnScope): Promise<boolean> {
  if (detail.noticeId !== notice.id || detail.tenantId !== notice.tenantId || detail.learnerId !== notice.learnerId ||
      (detail.planId && notice.planId && detail.planId !== notice.planId)) return false;
  const planId = detail.planId ?? notice.planId;
  if (detail.linkedVersionId) {
    const [version] = await tx.select({ state: spedIepVersions.state }).from(spedIepVersions).where(and(
      eq(spedIepVersions.id, detail.linkedVersionId), eq(spedIepVersions.tenantId, notice.tenantId),
      eq(spedIepVersions.learnerId, notice.learnerId), planId ? eq(spedIepVersions.planId, planId) : undefined,
      isNull(spedIepVersions.supersededAt),
    )).for("share");
    if (!version || version.state === "superseded") return false;
  }
  if (!planId) return true;
  const [plan] = await tx.select({ id: spedIepPlans.id }).from(spedIepPlans).where(and(
    eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, notice.tenantId), eq(spedIepPlans.learnerId, notice.learnerId),
  )).for("share");
  return !!plan;
}

// Review, narrative generation and edits take the same locks in the same
// order as issuance. A stale draft must be reloaded before it can be signed.
async function lockDraft(tx: NoticeTx, original: SpedPriorWrittenNoticeRow, nextVersionId?: string) {
  const [notice] = await tx.select().from(spedNotices).where(and(
    eq(spedNotices.id, original.noticeId), eq(spedNotices.tenantId, original.tenantId),
    eq(spedNotices.learnerId, original.learnerId),
  )).for("share");
  if (!notice || notice.deliveryState !== "draft") return false;
  const [held] = await tx.select().from(spedPriorWrittenNotices)
    .where(eq(spedPriorWrittenNotices.id, original.id)).for("update");
  if (!held || held.updatedAt.getTime() !== original.updatedAt.getTime() ||
      held.reviewerId !== original.reviewerId || held.narrativeText !== original.narrativeText ||
      PWN_CONTENT_FIELDS.some(key => JSON.stringify(held[key]) !== JSON.stringify(original[key]))) return false;
  return currentNoticeRevision(tx, notice, { ...held, linkedVersionId: nextVersionId ?? held.linkedVersionId });
}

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

/** The typed PWN fields a reviewer's countersign covers. */
const PWN_CONTENT_FIELDS = [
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
] as const;

export function isEnglish(language: string | null | undefined): boolean {
  const tag = (language ?? "").trim().toLowerCase();
  return tag === "" || tag === "en" || tag.startsWith("en-") || tag === "english";
}

/**
 * A notice in a language other than English is not deliverable while its
 * translation is `not_required` or still `pending`: the parent must receive
 * it in their native language (EL1). Until the team can record why a
 * translation is not feasible (DB-15), issuance waits for the translation.
 */
export function noticeTranslationIssue(
  language: string | null | undefined,
  translation: string | null | undefined,
  notFeasibleReason?: string | null,
): string | null {
  if (isEnglish(language)) return null;
  if (translation === "machine_translated" || translation === "human_reviewed") return null;
  if (translation === "not_feasible" && notFeasibleReason?.trim()) return null;
  return `notice-translation-missing:${(language ?? "").trim().toLowerCase()}:${translation ?? "none"}`;
}

async function recordedParentLanguage(db: Database, tenantId: string, learnerId: string, planId?: string): Promise<string | null> {
  const [plan] = await db
    .select({ language: spedIepPlans.parentNoticeLanguage })
    .from(spedIepPlans)
    .where(
      and(
        eq(spedIepPlans.tenantId, tenantId),
        eq(spedIepPlans.learnerId, learnerId),
        planId ? eq(spedIepPlans.id, planId) : isNotNull(spedIepPlans.parentNoticeLanguage),
      ),
    )
    .orderBy(desc(spedIepPlans.updatedAt))
    .limit(1);
  const planLanguage = plan?.language?.trim();
  if (planLanguage) return planLanguage;
  const [meeting] = await db
    .select({ parentLanguage: spedMeetings.parentLanguage })
    .from(spedMeetings)
    .where(and(eq(spedMeetings.tenantId, tenantId), eq(spedMeetings.learnerId, learnerId), isNotNull(spedMeetings.parentLanguage)))
    .orderBy(desc(spedMeetings.createdAt))
    .limit(1);
  const lang = meeting?.parentLanguage?.trim();
  return lang ? lang : null;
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
        translationNotFeasibleReason?: string;
        linkedRecommendationId?: string;
      };
      const access = await authorizeIepAction(req, reply, db, "notice.issue", { learnerId: learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: "IEP_CAPABILITY_REQUIRED" });
      const { learner } = access;
      if (!learner.schoolId) return reply.status(400).send({ error: "Learner has no school assignment.", code: "no_school_assignment" });
      if (body.planId) {
        const [plan] = await db.select({ id: spedIepPlans.id }).from(spedIepPlans).where(and(
          eq(spedIepPlans.id, body.planId), eq(spedIepPlans.tenantId, learner.tenantId), eq(spedIepPlans.learnerId, learner.id),
        ));
        if (!plan) return reply.status(404).send({ error: "Not found" });
      }
      // Notice goes in the parent's language (34 CFR 300.503(c)): the caller's
      // choice, else the plan's recorded parent notice language, else the
      // latest meeting's parent language, else English.
      const noticeLanguage = body.language ?? (await recordedParentLanguage(db, learner.tenantId, learner.id, body.planId)) ?? "en";
      const notFeasibleReason = body.translationNotFeasibleReason?.trim() || null;
      if ((body.translation === "not_feasible") !== (notFeasibleReason !== null)) {
        return reply.status(400).send({
          error: "A not-feasible translation needs the team's written reason, and a reason is only recorded with not_feasible.",
          code: "translation_not_feasible_reason",
        });
      }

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
          language: noticeLanguage,
          translation: body.translation ?? (isEnglish(noticeLanguage) ? "not_required" : "pending"),
          ...(notFeasibleReason
            ? { translationNotFeasibleReason: notFeasibleReason, translationNotFeasibleRecordedBy: claims.sub, translationNotFeasibleRecordedAt: new Date() }
            : {}),
          deliveryState: "draft",
          createdBy: claims.sub,
        })
        .returning();

      await emitIepAudit({ db, request: req, eventType: "IEP_NOTICE_CREATED", tenantId: learner.tenantId, learnerId: learner.id, resourceId: row!.id, resourceType: "sped_notice", details: { noticeType: body.noticeType } });
      return reply.status(201).send(row);
    },
  );

  app.put(
    "/api/iep/plans/:planId/parent-notice-language",
    { schema: setIepParentNoticeLanguageSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const { language } = req.body as { language: string | null };
      const [plan] = await db
        .select({ id: spedIepPlans.id, tenantId: spedIepPlans.tenantId, learnerId: spedIepPlans.learnerId })
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, claims.tenantId ?? "")));
      if (!plan) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "notice.issue", { learnerId: plan.learnerId });
      if (!access) return;
      const value = language?.trim() || null;
      const [row] = await db
        .update(spedIepPlans)
        .set({
          parentNoticeLanguage: value,
          parentNoticeLanguageRecordedBy: value ? claims.sub : null,
          parentNoticeLanguageRecordedAt: value ? new Date() : null,
        })
        .where(eq(spedIepPlans.id, plan.id))
        .returning({
          id: spedIepPlans.id,
          parentNoticeLanguage: spedIepPlans.parentNoticeLanguage,
          parentNoticeLanguageRecordedBy: spedIepPlans.parentNoticeLanguageRecordedBy,
          parentNoticeLanguageRecordedAt: spedIepPlans.parentNoticeLanguageRecordedAt,
        });
      await emitIepAudit({ db, request: req, eventType: "IEP_PARENT_NOTICE_LANGUAGE_SET", tenantId: plan.tenantId, learnerId: plan.learnerId, resourceId: plan.id, resourceType: "sped_iep_plan", details: { language: value } });
      return reply.send(row);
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
      const access = await authorizeIepAction(req, reply, db, "notice.issue", { learnerId: notice.learnerId });
      if (!access) return;

      const result = await db.transaction(async (tx) => {
        const [held] = await tx.select().from(spedNotices).where(and(
          eq(spedNotices.id, noticeId), eq(spedNotices.tenantId, notice.tenantId), eq(spedNotices.learnerId, notice.learnerId),
        )).for("update");
        if (!held) return null;
        // Serialize retries on the carrying notice before checking for an
        // existing detail. An identical retry returns the original row.
        const [existing] = await tx.select().from(spedPriorWrittenNotices).where(and(
          eq(spedPriorWrittenNotices.noticeId, noticeId), eq(spedPriorWrittenNotices.tenantId, notice.tenantId),
          eq(spedPriorWrittenNotices.learnerId, notice.learnerId),
        ));
        if (existing) {
          if ((body.planId && body.planId !== (existing.planId ?? held.planId)) ||
              (body.linkedVersionId && body.linkedVersionId !== existing.linkedVersionId)) return null;
          return { existing };
        }
        const detail = {
          noticeId, tenantId: held.tenantId, learnerId: held.learnerId,
          planId: (body.planId as string | undefined) ?? held.planId,
          linkedVersionId: (body.linkedVersionId as string | undefined) ?? null,
        };
        if (held.deliveryState !== "draft" || !(await currentNoticeRevision(tx, held, detail))) return null;
        const [row] = await tx
          .insert(spedPriorWrittenNotices)
          .values({
            tenantId: notice.tenantId,
            districtId: notice.districtId,
            schoolId: notice.schoolId,
            learnerId: notice.learnerId,
            noticeId,
            planId: detail.planId,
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
        return { row: row! };
      });
      if (!result) return reply.status(409).send(revisionConflict);
      if (result.existing) return reply.status(200).send(result.existing);
      const { row } = result;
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
      const access = await authorizeIepAction(req, reply, db, "notice.issue", { learnerId: pwn.learnerId });
      if (!access) return;

      const patch: Record<string, unknown> = { updatedBy: claims.sub, updatedAt: new Date() };
      const changed: string[] = [];
      for (const key of PWN_CONTENT_FIELDS) {
        if (body[key] === undefined) continue;
        patch[key] = body[key];
        if (JSON.stringify(body[key]) !== JSON.stringify((pwn as Record<string, unknown>)[key] ?? null)) changed.push(key);
      }
      // A review covers the content the reviewer saw. Changing the content
      // withdraws the countersign and the narrative drafted from the earlier
      // fields — both must be redone against what the notice now says. The
      // earlier review stays in the audit trail (IEP_PWN_COUNTERSIGNED) and
      // this change records that it no longer applies.
      const reviewInvalidated = changed.length > 0 && (!!pwn.reviewerCountersignedAt || !!pwn.reviewerId);
      const narrativeInvalidated = changed.length > 0 && !!pwn.narrativeText;
      if (changed.length > 0) {
        Object.assign(patch, { reviewerId: null, reviewerCountersignedAt: null, narrativeText: null, narrativeDraftedAt: null });
      }
      const row = await db.transaction(async (tx) => {
        if (!(await lockDraft(tx, pwn, body.linkedVersionId as string | undefined))) return null;
        const [updated] = await tx.update(spedPriorWrittenNotices).set(patch).where(eq(spedPriorWrittenNotices.id, id)).returning();
        return updated!;
      });
      if (!row) return reply.status(409).send(revisionConflict);

      if (reviewInvalidated) {
        await emitIepAudit({ db, request: req, eventType: "IEP_PWN_REVIEW_INVALIDATED", tenantId: pwn.tenantId, learnerId: pwn.learnerId, resourceId: id, resourceType: "sped_prior_written_notice", details: { changedFields: changed, priorReviewerId: pwn.reviewerId, priorCountersignedAt: pwn.reviewerCountersignedAt } });
      }
      await emitIepAudit({ db, request: req, eventType: "IEP_PWN_UPDATED", tenantId: pwn.tenantId, learnerId: pwn.learnerId, resourceId: id, resourceType: "sped_prior_written_notice", details: { fields: Object.keys(body), changedFields: changed, reviewInvalidated, narrativeInvalidated } });
      return reply.send({ ...row, reviewInvalidated, narrativeInvalidated });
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
      const access = await authorizeIepAction(req, reply, db, "notice.issue", { learnerId: pwn.learnerId });
      if (!access) return;

      const contractPwn = toContractPwn(pwn);
      const issues = pwnBlockingIssues(contractPwn);
      if (issues.length > 0) {
        await emitIepAudit({ db, request: req, eventType: "IEP_PWN_NARRATIVE_BLOCKED", tenantId: pwn.tenantId, learnerId: pwn.learnerId, resourceId: id, details: { issues } });
        return reply.status(409).send({ error: "PWN is missing required fields; narrative cannot be drafted.", issues });
      }
      const narrativeText = deterministicPwnNarrative(contractPwn)!;
      const row = await db.transaction(async (tx) => {
        if (!(await lockDraft(tx, pwn))) return null;
        const [updated] = await tx
          .update(spedPriorWrittenNotices)
          .set({
            narrativeText,
            narrativeProvenance: "team",
            narrativeDraftedAt: new Date(),
            // A countersign covers the narrative the reviewer read; a
            // different narrative needs a fresh one.
            ...(narrativeText !== pwn.narrativeText ? { reviewerId: null, reviewerCountersignedAt: null } : {}),
            updatedBy: claims.sub,
            updatedAt: new Date(),
          })
          .where(eq(spedPriorWrittenNotices.id, id))
          .returning();
        return updated;
      });
      if (!row) return reply.status(409).send(revisionConflict);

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
      const access = await authorizeIepAction(req, reply, db, "notice.issue", { learnerId: pwn.learnerId });
      if (!access) return;
      if (claims.sub === pwn.authorId) {
        return reply.status(409).send({ error: "The reviewer must differ from the author.", code: "reviewer_equals_author" });
      }

      const row = await db.transaction(async (tx) => {
        if (!(await lockDraft(tx, pwn))) return null;
        const [updated] = await tx
          .update(spedPriorWrittenNotices)
          .set({ reviewerId: claims.sub, reviewerCountersignedAt: new Date(), updatedBy: claims.sub, updatedAt: new Date() })
          .where(eq(spedPriorWrittenNotices.id, id))
          .returning();
        return updated;
      });
      if (!row) return reply.status(409).send(revisionConflict);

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
      const access = await authorizeIepAction(req, reply, db, "notice.issue", { learnerId: notice.learnerId });
      if (!access) return;
      if (notice.deliveryState !== "draft") {
        return reply.status(409).send({ error: `Notice already ${notice.deliveryState}.`, code: "already_issued" });
      }
      const translationIssue = noticeTranslationIssue(notice.language, notice.translation, notice.translationNotFeasibleReason);
      if (translationIssue) {
        await emitIepAudit({ db, request: req, eventType: "IEP_NOTICE_ISSUANCE_BLOCKED", tenantId: notice.tenantId, learnerId: notice.learnerId, resourceId: id, details: { issues: [translationIssue] } });
        return reply.status(409).send({
          error: "This notice must be translated into the parent's language before it is issued.",
          code: "translation_required",
          issues: [translationIssue],
        });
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
        // Issue is bound to the EXACT content: hold the notice and its PWN,
        // then re-validate under the locks. An edit that committed after the
        // checks above (it withdraws the countersign) or a concurrent issue
        // is seen here — the notice is never issued on content nobody
        // reviewed, and never issued twice.
        const [heldNotice] = await tx.select().from(spedNotices).where(and(
          eq(spedNotices.id, id), eq(spedNotices.tenantId, notice.tenantId), eq(spedNotices.learnerId, notice.learnerId),
        )).for("update");
        if (!heldNotice || heldNotice.deliveryState !== "draft") return { blocked: "already_issued" as const, state: heldNotice?.deliveryState ?? "missing" };
        if (pwn) {
          const [heldPwn] = await tx.select().from(spedPriorWrittenNotices).where(eq(spedPriorWrittenNotices.id, pwn.id)).for("update");
          const issues = heldPwn ? pwnIssuanceIssues(toContractPwn(heldPwn)) : ["pwn-missing:pwn_record"];
          if (heldPwn && !(await currentNoticeRevision(tx, heldNotice, heldPwn))) issues.push("pwn-stale:linkedVersionId");
          // A team narrative must still say what the typed fields say.
          if (heldPwn?.narrativeText && heldPwn.narrativeProvenance === "team" && heldPwn.narrativeText !== deterministicPwnNarrative(toContractPwn(heldPwn))) {
            issues.push("pwn-stale:narrativeText");
          }
          if (issues.length > 0) return { blocked: "pwn_not_ready" as const, issues };
          pwn = heldPwn;
        }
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
        return { row: row! };
      });
      if ("blocked" in issued) {
        if (issued.blocked === "already_issued") {
          return reply.status(409).send({ error: `Notice already ${issued.state}.`, code: "already_issued" });
        }
        await emitIepAudit({ db, request: req, eventType: "IEP_NOTICE_ISSUANCE_BLOCKED", tenantId: notice.tenantId, learnerId: notice.learnerId, resourceId: id, details: { issues: issued.issues } });
        return reply.status(409).send({ error: "PWN is not ready for issuance.", issues: issued.issues });
      }

      await emitIepAudit({ db, request: req, eventType: "IEP_NOTICE_ISSUED", tenantId: notice.tenantId, learnerId: notice.learnerId, resourceId: id, resourceType: "sped_notice" });

      // An issued notice may be the parent-notification step (minor chain)
      // or, via its PWN, the prior-written-notice step (material chain) an
      // open recommendation on this plan was waiting on.
      if (notice.planId) {
        await retriggerPlanSagas(db, notice.planId, req.id).catch((err) => {
          iepRouteLog.logger.error({ err, planId: notice.planId }, "[iep-svc] saga re-trigger after notice issuance failed");
        });
      }
      return reply.send(issued.row);
    },
  );

  app.post("/api/iep/family/:learnerId/notices/:noticeId/acknowledge",
    { schema: acknowledgeFamilyNoticeSchema, preHandler: authenticate }, async (req, reply) => {
      const claims = req.auth!;
      const { learnerId, noticeId } = req.params as { learnerId: string; noticeId: string };
      const { noticeType } = req.body as { noticeType: "procedural_safeguards" | "prior_written_notice" };
      if (!isTenantContextId(claims.sub) || !isTenantContextId(claims.tenantId)) return reply.code(403).send({ error: "Forbidden" });
      const result = await withTenantContext(db, claims.tenantId, async (tx) => {
        const access = await requireGuardianOnLearner(tx as unknown as Database, claims, learnerId);
        if (!access.allow || !access.relationships.includes("guardian") || !access.learner) return { status: 403 } as const;
        const [notice] = await tx.select({ id: spedNotices.id }).from(spedNotices).where(and(
          familyReleasedNoticeWhere(access.learner.tenantId, learnerId), eq(spedNotices.id, noticeId),
          eq(spedNotices.noticeType, noticeType),
        )).for("share");
        if (!notice) return { status: 404 } as const;
        const match = and(eq(spedNoticeFamilyReceipts.noticeId, noticeId), eq(spedNoticeFamilyReceipts.recipientId, claims.sub),
          eq(spedNoticeFamilyReceipts.tenantId, access.learner.tenantId));
        const [inserted] = await tx.insert(spedNoticeFamilyReceipts).values({
          tenantId: access.learner.tenantId, recipientId: claims.sub, noticeId,
        }).onConflictDoNothing().returning();
        const receipt = inserted ?? (await tx.select().from(spedNoticeFamilyReceipts).where(match))[0];
        if (!receipt) throw new Error("Family notice receipt could not be confirmed");
        return { status: 200, tenantId: access.learner.tenantId, receipt, first: Boolean(inserted) } as const;
      }, { userId: claims.sub });
      if (result.status === 403) return reply.code(403).send({ error: "Forbidden" });
      if (result.status === 404) return reply.code(404).send({ error: "Released notice not found" });
      if (result.first) await emitIepAudit({ db, request: req, eventType: "IEP_FAMILY_NOTICE_RECEIPT", tenantId: result.tenantId,
        learnerId, resourceId: noticeId, resourceType: "sped_notice", details: { noticeType } });
      return reply.header("cache-control", "private, no-store").send({ noticeId, noticeType, acknowledgedAt: result.receipt.acknowledgedAt });
    });

  app.post(
    "/api/iep/notices/:id/deliver",
    { schema: deliverIepNoticeSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { state: "delivered" | "viewed" | "acknowledged" | "delivery_failed"; method?: string };
      const [notice] = await db.select().from(spedNotices).where(and(eq(spedNotices.id, id), eq(spedNotices.tenantId, claims.tenantId ?? "")));
      if (!notice) return reply.status(404).send({ error: "Not found" });
      const access = await authorizeIepAction(req, reply, db, "notice.issue", { learnerId: notice.learnerId });
      if (!access) return;
      // The delivery record only moves forward, and a failure is recorded
      // only while nothing has confirmed arrival (`domain/notice-delivery.ts`).
      // The current state is re-read under a row lock so two channel reports
      // racing each other cannot leave the weaker one on the record.
      const now = new Date();
      const outcome = await db.transaction(async (tx) => {
        const [held] = await tx.select().from(spedNotices).where(eq(spedNotices.id, id)).for("update");
        const verdict = validateDeliveryReport(held?.deliveryState ?? "draft", body.state);
        if (!verdict.ok) return { refused: verdict.code, state: held?.deliveryState ?? "draft" };
        if (!verdict.changes) return { row: held!, changed: false };
        if (held?.noticeType === "progress_report_delivery") {
          if (!held.documentId) return { invalidReport: true };
          const [report] = await tx.select({ id: spedProgressReports.id }).from(spedProgressReports).where(and(
            eq(spedProgressReports.id, held.documentId), eq(spedProgressReports.tenantId, held.tenantId),
            eq(spedProgressReports.learnerId, held.learnerId), isNotNull(spedProgressReports.releasedAt),
            held.planId ? eq(spedProgressReports.planId, held.planId) : undefined,
          )).for("update");
          if (!report) return { invalidReport: true };
        }
        const patch: Record<string, unknown> = { deliveryState: body.state, updatedBy: claims.sub, updatedAt: now };
        if (body.state !== "delivery_failed" && !held!.deliveredAt) patch.deliveredAt = now;
        if (body.state === "delivered" && body.method) patch.deliveryMethod = body.method;
        if ((body.state === "viewed" || body.state === "acknowledged") && !held!.viewedAt) patch.viewedAt = now;
        const [updated] = await tx.update(spedNotices).set(patch).where(eq(spedNotices.id, id)).returning();
        // A progress report's delivery record: mirror first arrival onto the
        // report so "delivered" is readable from the report itself.
        if (held!.noticeType === "progress_report_delivery" && held!.documentId && body.state !== "delivery_failed") {
          await tx.update(spedProgressReports).set({ deliveredAt: now, deliveryMethod: body.method ?? held!.deliveryMethod ?? undefined }).where(and(eq(spedProgressReports.id, held!.documentId), isNull(spedProgressReports.deliveredAt)));
        }
        return { row: updated!, changed: true, from: held!.deliveryState };
      });
      if ("invalidReport" in outcome) {
        return reply.status(409).send({ error: "The linked report is unavailable for this notice.", code: "notice_report_conflict" });
      }
      if ("refused" in outcome) {
        return outcome.refused === "not_issued"
          ? reply.status(409).send({ error: "Notice has not been issued yet.", code: "not_issued" })
          : reply.status(409).send({ error: `Notice is already "${outcome.state}" — a "${body.state}" report cannot replace it.`, code: "delivery_regression", deliveryState: outcome.state });
      }
      const row = outcome.row;
      if (!outcome.changed) return reply.send(row);

      await emitIepAudit({ db, request: req, eventType: "IEP_NOTICE_DELIVERED", tenantId: notice.tenantId, learnerId: notice.learnerId, resourceId: id, resourceType: "sped_notice", details: { state: body.state, from: outcome.from } });
      // A delivery that succeeds after an earlier failure can be exactly the
      // parent-notification step an approved amendment was waiting on.
      if (notice.planId && outcome.from === "delivery_failed") {
        await retriggerPlanSagas(db, notice.planId, req.id).catch((err) => {
          iepRouteLog.logger.error({ err, planId: notice.planId }, "[iep-svc] saga re-trigger after notice delivery failed");
        });
      }
      return reply.send(row);
    },
  );
}
