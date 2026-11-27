/**
 * Progress reports after release: the due schedule, the delivery record, and
 * the family's own read + acknowledgement of the exact released copy.
 *
 * Four different facts, kept apart:
 *   released      staff committed to the content (`released_at`, content hash)
 *   delivered     a channel — or the family opening it — confirmed it arrived
 *   viewed        the family opened the released copy
 *   acknowledged  the family confirmed receipt of that exact content
 *
 * Release creates the delivery record (a `progress_report_delivery` notice
 * whose `document_id` is the report), so a report can be released and NOT
 * yet delivered, a failed delivery is visible and retryable, and nothing
 * downstream reads "released" as "the family has it".
 *
 * Family routes authorize on EVERY read (guardian / eligible-student
 * relationship re-resolved per request) and only ever expose RELEASED
 * reports — a draft, or another learner's report, is a 404, never a 403
 * that confirms it exists.
 */
import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { spedGoals, spedIepPlans, spedNotices, spedProgressReports, type Database } from "@aivo/db";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireGuardianOnLearner, requireStaffOnLearner } from "../lib/authz.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { loadPlanReportSchedule } from "../lib/report-schedule.js";
import { validateDeliveryReport } from "../domain/notice-delivery.js";
import { wordedProgressStatus } from "../domain/read-models.js";
import { reportPeriodsNeedingAction } from "../domain/progress/report-schedule.js";
import { inlineOperation } from "./schemas.js";

export const REPORT_DELIVERY_NOTICE_TYPE = "progress_report_delivery";

const uuid = { type: "string", minLength: 1 } as const;
const errorResponse = { type: "object", required: ["error"], additionalProperties: true, properties: { error: { type: "string" }, code: { type: "string" } } } as const;
const anyObject = { type: "object", additionalProperties: true } as const;
const security = [{ bearerAuth: [] }];

type ReportRow = typeof spedProgressReports.$inferSelect;
type NoticeRow = typeof spedNotices.$inferSelect;

/** The delivery record of one released report (newest, should there ever be more than one). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function loadReportDelivery(db: any, report: Pick<ReportRow, "id" | "tenantId" | "learnerId">): Promise<NoticeRow | null> {
  const [notice] = await db
    .select()
    .from(spedNotices)
    .where(and(eq(spedNotices.tenantId, report.tenantId), eq(spedNotices.learnerId, report.learnerId), eq(spedNotices.noticeType, REPORT_DELIVERY_NOTICE_TYPE), eq(spedNotices.documentId, report.id)))
    .orderBy(desc(spedNotices.createdAt))
    .limit(1);
  return notice ?? null;
}

function deliveryView(report: ReportRow, notice: NoticeRow | null) {
  return {
    noticeId: notice?.id ?? null,
    /** released-but-untracked reports (released before delivery records existed) read as `issued`. */
    state: notice?.deliveryState ?? "issued",
    method: notice?.deliveryMethod ?? report.deliveryMethod ?? null,
    releasedAt: report.releasedAt?.toISOString() ?? null,
    deliveredAt: (notice?.deliveredAt ?? report.deliveredAt)?.toISOString() ?? null,
    viewedAt: notice?.viewedAt?.toISOString() ?? null,
    acknowledgedAt: report.acknowledgedAt?.toISOString() ?? null,
    acknowledgedBy: report.acknowledgedBy ?? null,
  };
}

/** Staff-only fields and raw evidence ids never leave in the family copy. */
async function familyCopy(db: Database, report: ReportRow, notice: NoticeRow | null) {
  const entries = (report.goals as { goalId: string; status: string; narrative: string; evidence?: unknown[] }[]) ?? [];
  const goalIds = entries.map((e) => e.goalId);
  const goals = goalIds.length ? await db.select({ id: spedGoals.id, statement: spedGoals.statement, domain: spedGoals.domain }).from(spedGoals).where(inArray(spedGoals.id, goalIds)) : [];
  const byId = new Map(goals.map((g) => [g.id, g]));
  return {
    id: report.id,
    learnerId: report.learnerId,
    planId: report.planId,
    reportingPeriod: { start: String(report.reportingPeriodStart), end: String(report.reportingPeriodEnd), label: report.reportingPeriodLabel },
    language: report.language,
    /** The exact released content. An acknowledgement must present this value. */
    contentHash: report.contentHash,
    goals: entries.map((e) => ({
      goalId: e.goalId,
      statement: byId.get(e.goalId)?.statement ?? null,
      domain: byId.get(e.goalId)?.domain ?? null,
      status: e.status,
      progress: wordedProgressStatus(e.status as never),
      narrative: e.narrative,
      evidenceCount: Array.isArray(e.evidence) ? e.evidence.length : 0,
    })),
    services: ((report.serviceFidelityContext as Record<string, unknown>[]) ?? []).map((s) => ({
      serviceType: s.serviceType ?? null,
      prescribedFrequencyCount: s.prescribedFrequencyCount ?? null,
      prescribedFrequencyPeriod: s.prescribedFrequencyPeriod ?? null,
      prescribedSessionMinutes: s.prescribedSessionMinutes ?? null,
      deliveredSessions: s.deliveredSessions ?? null,
      missedSessions: s.missedSessions ?? null,
      partialSessions: s.partialSessions ?? null,
      deliveredMinutes: s.deliveredMinutes ?? null,
    })),
    delivery: deliveryView(report, notice),
  };
}

export function registerProgressReportDeliveryRoutes(app: FastifyInstance, db: Database): void {
  /* ------------------------------ Due schedule ---------------------------- */
  app.get(
    "/api/iep/plans/:planId/progress-reports/schedule",
    {
      schema: {
        tags: ["Progress"],
        operationId: inlineOperation("getIepProgressReportSchedule"),
        summary: "Per-plan progress-report due schedule from the approved cadence and the school's reporting calendar",
        security,
        params: { type: "object", required: ["planId"], additionalProperties: true, properties: { planId: uuid } },
        response: { 200: anyObject, 403: errorResponse, 404: errorResponse },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const [plan] = await db.select().from(spedIepPlans).where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, claims.tenantId ?? "")));
      if (!plan) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, plan.learnerId, "iep_progress_report_schedule", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const asOf = new Date().toISOString();
      const schedule = await loadPlanReportSchedule(db, plan, asOf);
      return reply.send({ planId, learnerId: plan.learnerId, asOf, ...schedule, needingAction: schedule.status === "ok" ? reportPeriodsNeedingAction(schedule.periods).length : null });
    },
  );

  /* ------------------------- Staff: delivery record ----------------------- */
  app.get(
    "/api/iep/progress-reports/:id/delivery",
    {
      schema: {
        tags: ["Progress"],
        operationId: inlineOperation("getIepProgressReportDelivery"),
        summary: "Delivery, view and acknowledgement record of one progress report (release is not delivery)",
        security,
        params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuid } },
        response: { 200: anyObject, 403: errorResponse, 404: errorResponse },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const [report] = await db.select().from(spedProgressReports).where(and(eq(spedProgressReports.id, id), eq(spedProgressReports.tenantId, claims.tenantId ?? "")));
      if (!report) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, report.learnerId, "iep_progress_report_delivery", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      if (!report.releasedAt) return reply.send({ reportId: id, released: false, contentHash: report.contentHash, delivery: null });
      return reply.send({ reportId: id, released: true, contentHash: report.contentHash, delivery: deliveryView(report, await loadReportDelivery(db, report)) });
    },
  );

  /* --------------------------- Family: history ---------------------------- */
  app.get(
    "/api/iep/family/:learnerId/progress-reports",
    {
      schema: {
        tags: ["Progress"],
        operationId: inlineOperation("listIepFamilyProgressReports"),
        summary: "Family: released progress reports for the learner, newest first, with delivery and acknowledgement state",
        security,
        params: { type: "object", required: ["learnerId"], additionalProperties: true, properties: { learnerId: uuid } },
        response: { 200: anyObject, 403: errorResponse },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      reply.header("cache-control", "private, no-store");
      const access = await requireGuardianOnLearner(db, claims, learnerId, { supportReason: supportReasonFrom(req) });
      if (!access.allow || !access.learner) return reply.status(403).send({ error: "Forbidden" });
      const reports = await db
        .select()
        .from(spedProgressReports)
        .where(and(eq(spedProgressReports.tenantId, access.learner.tenantId), eq(spedProgressReports.learnerId, learnerId), isNotNull(spedProgressReports.releasedAt)))
        .orderBy(desc(spedProgressReports.reportingPeriodEnd), desc(spedProgressReports.releasedAt));
      const items = [];
      for (const report of reports) {
        const notice = await loadReportDelivery(db, report);
        items.push({
          id: report.id,
          periodLabel: report.reportingPeriodLabel,
          releasedAt: report.releasedAt?.toISOString() ?? null,
          deliveryState: notice?.deliveryState ?? "issued",
          acknowledgedAt: report.acknowledgedAt?.toISOString() ?? null,
          reportingPeriod: { start: String(report.reportingPeriodStart), end: String(report.reportingPeriodEnd), label: report.reportingPeriodLabel },
          language: report.language,
          contentHash: report.contentHash,
          goalCount: Array.isArray(report.goals) ? report.goals.length : 0,
          delivery: deliveryView(report, notice),
        });
      }
      await emitIepAudit({ db, request: req, eventType: "IEP_DRILLDOWN_READ", tenantId: claims.tenantId ?? null, learnerId, details: { route: "listIepFamilyProgressReports", count: items.length } });
      return reply.send({ learnerId, reports: items, asOf: new Date().toISOString() });
    },
  );

  /* ------------------------ Family: the released copy --------------------- */
  app.get(
    "/api/iep/family/progress-reports/:id",
    {
      schema: {
        tags: ["Progress"],
        operationId: inlineOperation("getIepFamilyProgressReport"),
        summary: "Family: the exact released copy of one progress report; opening it is recorded as viewed",
        security,
        params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuid } },
        response: { 200: anyObject, 403: errorResponse, 404: errorResponse },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      reply.header("cache-control", "private, no-store");
      const [report] = await db.select().from(spedProgressReports).where(and(eq(spedProgressReports.id, id), eq(spedProgressReports.tenantId, claims.tenantId ?? ""), isNotNull(spedProgressReports.releasedAt)));
      // Unreleased, another tenant's, or unknown: indistinguishable.
      if (!report) return reply.status(404).send({ error: "Not found" });
      const access = await requireGuardianOnLearner(db, claims, report.learnerId, { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(404).send({ error: "Not found" });

      // The family opening the released copy is the strongest evidence it
      // arrived. Recorded forward-only on the delivery record; a re-read
      // changes nothing.
      const viewed = await db.transaction(async (tx) => {
        const notice = await loadReportDelivery(tx, report);
        if (!notice) return { notice: null, changed: false };
        const [held] = await tx.select().from(spedNotices).where(eq(spedNotices.id, notice.id)).for("update");
        const verdict = validateDeliveryReport(held!.deliveryState, "viewed");
        if (!verdict.ok || !verdict.changes) return { notice: held!, changed: false };
        const now = new Date();
        const [updated] = await tx
          .update(spedNotices)
          .set({ deliveryState: "viewed", viewedAt: now, deliveredAt: held!.deliveredAt ?? now, deliveryMethod: held!.deliveryMethod ?? "in_app", updatedBy: claims.sub, updatedAt: now })
          .where(eq(spedNotices.id, notice.id))
          .returning();
        await tx.update(spedProgressReports).set({ deliveredAt: now }).where(and(eq(spedProgressReports.id, id), isNull(spedProgressReports.deliveredAt)));
        await enqueueOutboxEvent(tx, { eventType: "iep.progress_report.viewed", tenantId: report.tenantId, learnerId: report.learnerId, correlationId: req.id, payload: { progressReportId: id, planId: report.planId, noticeId: notice.id, contentHash: report.contentHash, viewedBy: claims.sub } });
        return { notice: updated!, changed: true };
      });
      const [fresh] = await db.select().from(spedProgressReports).where(eq(spedProgressReports.id, id));
      await emitIepAudit({ db, request: req, eventType: "IEP_PROGRESS_REPORT_FAMILY_READ", tenantId: report.tenantId, learnerId: report.learnerId, resourceId: id, resourceType: "sped_progress_report", details: { contentHash: report.contentHash, firstView: viewed.changed } });
      return reply.send(await familyCopy(db, fresh!, viewed.notice));
    },
  );

  /* ------------------------- Family: acknowledgement ---------------------- */
  for (const [path, operationId] of [
    ["/api/iep/family/progress-reports/:id/acknowledge", inlineOperation("acknowledgeIepFamilyProgressReport")],
    // The path the client lane asked for (contract request C2) — same handler, same rules.
    ["/api/iep/progress-reports/:id/acknowledge", inlineOperation("acknowledgeIepProgressReport")],
  ] as const)
  app.post(
    path,
    {
      schema: {
        tags: ["Progress"],
        operationId,
        summary: "Family: acknowledge receipt of the exact released content (not agreement, not consent, not a signature)",
        security,
        params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuid } },
        body: { type: "object", required: ["contentHash"], additionalProperties: false, properties: { contentHash: { type: "string", minLength: 1, maxLength: 128 }, clientRequestId: { type: "string", minLength: 1, maxLength: 120 } } },
        response: { 200: anyObject, 403: errorResponse, 404: errorResponse, 409: errorResponse },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      // `clientRequestId` is accepted for client symmetry; the operation is
      // idempotent on (report, content hash) by itself — a retry returns the
      // original receipt.
      const { contentHash } = req.body as { contentHash: string; clientRequestId?: string };
      reply.header("cache-control", "private, no-store");
      const [report] = await db.select().from(spedProgressReports).where(and(eq(spedProgressReports.id, id), eq(spedProgressReports.tenantId, claims.tenantId ?? ""), isNotNull(spedProgressReports.releasedAt)));
      if (!report) return reply.status(404).send({ error: "Not found" });
      const access = await requireGuardianOnLearner(db, claims, report.learnerId, { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(404).send({ error: "Not found" });
      if (!claims.sub || claims.sub === "service") return reply.status(403).send({ error: "An acknowledgement requires a person.", code: "human_actor_required" });
      // The receipt is for content, not for a row: the caller names the hash
      // it was shown, and a different one means it has not seen this copy.
      if (contentHash !== report.contentHash) {
        return reply.status(409).send({ error: "This is not the content that was released — reload the report.", code: "content_hash_mismatch", contentHash: report.contentHash });
      }

      const outcome = await db.transaction(async (tx) => {
        const [held] = await tx.select().from(spedProgressReports).where(eq(spedProgressReports.id, id)).for("update");
        if (held!.acknowledgedAt) return { report: held!, changed: false };
        const now = new Date();
        const [updated] = await tx
          .update(spedProgressReports)
          .set({ acknowledgedBy: claims.sub, acknowledgedAt: now, deliveredAt: held!.deliveredAt ?? now })
          .where(eq(spedProgressReports.id, id))
          .returning();
        const notice = await loadReportDelivery(tx, report);
        if (notice) {
          const [heldNotice] = await tx.select().from(spedNotices).where(eq(spedNotices.id, notice.id)).for("update");
          const verdict = validateDeliveryReport(heldNotice!.deliveryState, "acknowledged");
          if (verdict.ok && verdict.changes) {
            await tx
              .update(spedNotices)
              .set({ deliveryState: "acknowledged", deliveredAt: heldNotice!.deliveredAt ?? now, viewedAt: heldNotice!.viewedAt ?? now, deliveryMethod: heldNotice!.deliveryMethod ?? "in_app", updatedBy: claims.sub, updatedAt: now })
              .where(eq(spedNotices.id, notice.id));
          }
        }
        await enqueueOutboxEvent(tx, { eventType: "iep.progress_report.acknowledged", tenantId: report.tenantId, learnerId: report.learnerId, correlationId: req.id, payload: { progressReportId: id, planId: report.planId, contentHash: report.contentHash, acknowledgedBy: claims.sub } });
        return { report: updated!, changed: true };
      });

      if (outcome.changed) {
        await emitIepAudit({ db, request: req, eventType: "IEP_PROGRESS_REPORT_ACKNOWLEDGED", tenantId: report.tenantId, learnerId: report.learnerId, resourceId: id, resourceType: "sped_progress_report", details: { contentHash: report.contentHash } });
      }
      const notice = await loadReportDelivery(db, report);
      return reply.send({
        id,
        acknowledgedAt: outcome.report.acknowledgedAt?.toISOString() ?? null,
        contentHash: report.contentHash,
        reportId: id,
        idempotent: !outcome.changed,
        receipt: { id, contentHash: report.contentHash, acknowledgedBy: outcome.report.acknowledgedBy, at: outcome.report.acknowledgedAt?.toISOString() ?? null, statement: REPORT_ACKNOWLEDGEMENT_STATEMENT },
        delivery: deliveryView(outcome.report, notice),
      });
    },
  );

  /* --------------------- Family: download the released copy ---------------- */
  /**
   * The released copy as ONE self-contained, accessible HTML document
   * (semantic headings, a real table, `lang` set, printable) — served as an
   * attachment. It is rendered from the stored released content only, carries
   * the content hash in the document and in `ETag`, and is never cached by a
   * shared cache. Not a PDF: no PDF renderer exists in this service, and an
   * accessible HTML document a family can open, enlarge, have read aloud or
   * print is the honest artifact until one does.
   */
  app.get(
    "/api/iep/progress-reports/:id/download",
    {
      schema: {
        tags: ["Progress"],
        operationId: inlineOperation("downloadIepProgressReport"),
        summary: "Family: download the exact released copy as an accessible HTML document",
        security,
        params: { type: "object", required: ["id"], additionalProperties: true, properties: { id: uuid } },
        response: { 200: { type: "string" }, 404: errorResponse },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const [report] = await db.select().from(spedProgressReports).where(and(eq(spedProgressReports.id, id), eq(spedProgressReports.tenantId, claims.tenantId ?? ""), isNotNull(spedProgressReports.releasedAt)));
      if (!report) return reply.status(404).send({ error: "Not found" });
      const access = await requireGuardianOnLearner(db, claims, report.learnerId, { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(404).send({ error: "Not found" });
      const copy = await familyCopy(db, report, await loadReportDelivery(db, report));
      await emitIepAudit({ db, request: req, eventType: "IEP_PROGRESS_REPORT_FAMILY_READ", tenantId: report.tenantId, learnerId: report.learnerId, resourceId: id, resourceType: "sped_progress_report", details: { contentHash: report.contentHash, download: true } });
      return reply
        .header("content-type", "text/html; charset=utf-8")
        .header("content-disposition", `attachment; filename="progress-report-${String(report.reportingPeriodEnd)}.html"`)
        .header("cache-control", "private, no-store")
        .header("etag", `"${report.contentHash}"`)
        .header("x-iep-content-hash", report.contentHash)
        .send(renderReportDocument(copy));
    },
  );
}

const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The released copy as a standalone accessible document. Every value is escaped; nothing but the stored copy is rendered. */
export function renderReportDocument(copy: Awaited<ReturnType<typeof familyCopy>>): string {
  const goals = copy.goals
    .map(
      (g) => `<section aria-labelledby="g-${esc(g.goalId)}"><h3 id="g-${esc(g.goalId)}">${esc(g.statement ?? "Goal")}</h3>` +
        `<p><strong>Progress:</strong> ${esc(g.progress)}</p><p>${esc(g.narrative)}</p>` +
        `<p class="meta">Based on ${esc(g.evidenceCount)} recorded observation(s).</p></section>`,
    )
    .join("\n");
  const services = copy.services.length
    ? `<h2>Services during this period</h2><table><caption>Sessions delivered against the plan</caption><thead><tr><th scope="col">Service</th><th scope="col">Planned</th><th scope="col">Delivered sessions</th><th scope="col">Partial sessions</th><th scope="col">Missed sessions</th><th scope="col">Delivered minutes</th></tr></thead><tbody>` +
      copy.services.map((s) => `<tr><th scope="row">${esc(s.serviceType)}</th><td>${esc(s.prescribedFrequencyCount)} per ${esc(s.prescribedFrequencyPeriod)}, ${esc(s.prescribedSessionMinutes)} min</td><td>${esc(s.deliveredSessions)}</td><td>${esc(s.partialSessions ?? "—")}</td><td>${esc(s.missedSessions)}</td><td>${esc(s.deliveredMinutes ?? "—")}</td></tr>`).join("") +
      `</tbody></table>`
    : "";
  return `<!doctype html>
<html lang="${esc(copy.language || "en")}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Progress report — ${esc(copy.reportingPeriod.label)}</title>
<style>body{font:1rem/1.6 system-ui,sans-serif;max-width:44rem;margin:2rem auto;padding:0 1rem;color:#111;background:#fff}h1,h2,h3{line-height:1.25}table{border-collapse:collapse;width:100%}th,td{border:1px solid #555;padding:.4rem .6rem;text-align:left}caption{text-align:left;font-weight:600;padding:.4rem 0}.meta{color:#333;font-size:.9rem}</style>
</head>
<body>
<main>
<h1>Progress report: ${esc(copy.reportingPeriod.label)}</h1>
<p>Reporting period ${esc(copy.reportingPeriod.start)} to ${esc(copy.reportingPeriod.end)}. Released ${esc(copy.delivery.releasedAt)}.</p>
<h2>Progress toward annual goals</h2>
${goals}
${services}
<footer><p class="meta">Released copy ${esc(copy.id)}. Content reference ${esc(copy.contentHash)}.</p></footer>
</main>
</body>
</html>
`;
}

/** Exact receipt copy: an acknowledgement is receipt only. */
export const REPORT_ACKNOWLEDGEMENT_STATEMENT = "This confirms you received this progress report. It isn't agreement with it, consent, or a signature.";
