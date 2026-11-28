/**
 * Parent IEP progress report bundles: the routes a parent reads.
 *
 *   GET /api/family/learners/:learnerId/iep-access
 *     What the family plan includes for this learner and when the next
 *     report falls due. Carries NO report data, so a client can render the
 *     locked state for a plan without parent IEP access.
 *
 *   GET /api/family/learners/:learnerId/iep-reports
 *   GET /api/family/learners/:learnerId/iep-reports/:bundleId
 *   GET /api/family/learners/:learnerId/iep-reports/:bundleId/export
 *     The bundles themselves. Each is authorized on every request against
 *     the learner's CURRENT plan: a bundle issued while the family was on
 *     Pro is not served after a downgrade to Free, whatever link, cache or
 *     notification the request came from. Responses are `no-store`.
 *
 * Only a parent of the learner may read them: the account owner, or a second
 * parent holding a live parent seat. Both read the same bundle. Anyone else
 * is refused 403 `parent_owner_required`.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, inArray } from "drizzle-orm";
import { learnerParents, parentIepReportBundles } from "@aivo/db";
import { isScheduledIepReportCadence } from "@aivo/billing-entitlements";
import { authenticateRequest } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { familyRouteLog } from "../lib/route-log.js";
import {
  bundleDetail,
  bundleSummary,
  deliverParentIepBundle,
  ensureParentIepBundles,
  parentIepDenialBody,
  parentIepSchedule,
  resolveParentIepAccess,
  type BundleRow,
  type ParentIepAccess,
} from "../lib/parent-iep-reports.js";
import {
  getLearnersByLearnerIdIepAccessSchema,
  getLearnersByLearnerIdIepReportsByBundleIdExportSchema,
  getLearnersByLearnerIdIepReportsByBundleIdSchema,
  getLearnersByLearnerIdIepReportsSchema,
} from "./schemas.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIVE_PARENT_SEAT_STATUSES = ["ACCEPTED", "ACTIVE"];
const LIST_LIMIT = 24;

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** An accessible, self-contained HTML document of one bundle. */
export function renderParentIepBundleHtml(b: BundleRow, learnerName: string): string {
  const d = bundleDetail(b) as any;
  const goals = (d.goals as any[]) ?? [];
  const recs = (d.recommendations as any[]) ?? [];
  const ev = (d.evidence as any) ?? {};
  const missingText: Record<string, string> = {
    linked_goals: "No IEP goals are linked to this learner yet.",
    practice_sessions: "Too few practice sessions were completed in this period.",
    goal_observations: "No goal had an observation or a progress update in this period.",
  };
  const missing = ((d.missing as string[]) ?? []).map((m) => `<li>${esc(missingText[m] ?? m)}</li>`).join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(learnerName)}: progress report, ${esc(d.periodStart)} to ${esc(d.periodEnd)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
</head>
<body>
<main>
<h1>${esc(learnerName)}: progress report</h1>
<p>Period: ${esc(d.periodStart)} to ${esc(d.periodEnd)} (${esc(d.timeZone)}).</p>
<p>This report is prepared by Aivo from your child's practice for you to discuss with your child's team. It is not a school-issued IEP document.</p>
${missing ? `<section aria-labelledby="missing"><h2 id="missing">What this report is missing</h2><ul>${missing}</ul></section>` : ""}
<section aria-labelledby="goals">
<h2 id="goals">Goals</h2>
${
  goals.length === 0
    ? "<p>No goals are on record for this period.</p>"
    : `<table><caption>Goals and recorded progress</caption><thead><tr><th scope="col">Goal</th><th scope="col">Area</th><th scope="col">Recorded progress</th><th scope="col">Observations in this period</th></tr></thead><tbody>${goals
        .map(
          (g) =>
            `<tr><th scope="row">${esc(g.goalText)}</th><td>${esc(g.domain ?? "Not stated")}</td><td>${
              g.currentProgress == null ? "Not recorded" : `${esc(g.currentProgress)}%`
            }</td><td>${esc(g.observationsInPeriod)}</td></tr>`,
        )
        .join("")}</tbody></table>`
}
</section>
<section aria-labelledby="evidence">
<h2 id="evidence">What was observed</h2>
<p>${esc(ev.sessionCount ?? 0)} completed practice sessions, ${esc(ev.activeMinutes ?? 0)} minutes in total, and ${esc(ev.noteCount ?? 0)} notes.</p>
${typeof ev.deliveredServiceMinutes === "number" ? `<p>IEP service minutes delivered during this period: ${esc(ev.deliveredServiceMinutes)}.</p>` : ""}
</section>
<section aria-labelledby="recommendations">
<h2 id="recommendations">Recommendations</h2>
${
  recs.length === 0
    ? "<p>There are no recommendations for this period.</p>"
    : `<ul>${recs
        .map((r) => `<li><strong>${esc(r.title)}</strong>${r.description ? `: ${esc(r.description)}` : ""}</li>`)
        .join("")}</ul>`
}
</section>
<p>Report version ${esc(d.revision)}${d.revisedAt ? `, revised ${esc(d.revisedAt)}` : ""}. Generated ${esc(d.generatedAt)}.</p>
</main>
</body>
</html>`;
}

export async function registerParentIepReportRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  /**
   * Authenticate and confirm the caller is a parent of this learner. Sends
   * the refusal itself, typed the way every learner-scoped family read is:
   * a learner that does not exist is 404 `learner_not_found`, and anyone who
   * is not a parent of the learner is 403 `parent_owner_required`. These
   * reads stay parent-only: a caregiver, therapist or teacher grant does not
   * open them, because the family plan promises the report to the parents.
   */
  async function requireParent(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<{ claims: NonNullable<Awaited<ReturnType<typeof authenticateRequest>>>; access: ParentIepAccess } | null> {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return null;
    const { learnerId } = request.params as { learnerId: string };
    const learnerNotFound = () => {
      reply.code(404).send({ error: "Learner not found", code: "learner_not_found" });
      return null;
    };
    if (!UUID_RE.test(learnerId ?? "")) return learnerNotFound();
    const access = await resolveParentIepAccess(db, learnerId);
    if (!access) return learnerNotFound();
    let isParent = access.learner.parentId === claims.sub;
    if (!isParent) {
      const seats = await db
        .select({ id: learnerParents.id })
        .from(learnerParents)
        .where(
          and(
            eq(learnerParents.learnerId, learnerId),
            eq(learnerParents.userId, claims.sub),
            inArray(learnerParents.status, LIVE_PARENT_SEAT_STATUSES),
          ),
        )
        .limit(1);
      isParent = seats.length > 0;
    }
    if (!isParent) {
      reply.code(403).send({ error: "Forbidden", code: "parent_owner_required" });
      return null;
    }
    reply.header("cache-control", "private, no-store");
    return { claims, access };
  }

  /** The plan gate. Sends 403 when the family plan has no parent IEP access. */
  function gate(reply: FastifyReply, access: ParentIepAccess): boolean {
    if (access.entitlement.allowed) return true;
    reply.code(403).send(parentIepDenialBody(access.entitlement));
    return false;
  }

  app.get(
    "/api/family/learners/:learnerId/iep-access",
    { schema: getLearnersByLearnerIdIepAccessSchema },
    async (request, reply) => {
      const ctx = await requireParent(request, reply);
      if (!ctx) return;
      const { entitlement, learner } = ctx.access;
      return {
        learnerId: learner.id,
        // unavailable | included
        access: entitlement.access,
        allowed: entitlement.allowed,
        // none | on_demand | monthly | weekly
        cadence: entitlement.cadence,
        planId: entitlement.planId,
        offerVersion: entitlement.offerVersion,
        // family_plan | organization
        source: entitlement.source,
        denialReason: entitlement.denialReason,
        recommendedPlanId: entitlement.recommendedPlanId,
        schedule: parentIepSchedule(ctx.access),
      };
    },
  );

  app.get(
    "/api/family/learners/:learnerId/iep-reports",
    { schema: getLearnersByLearnerIdIepReportsSchema },
    async (request, reply) => {
      const ctx = await requireParent(request, reply);
      if (!ctx) return;
      if (!gate(reply, ctx.access)) return;
      const { access } = ctx;

      // Generation on read: a report that fell due while the scheduled job
      // was not running is issued now, so a missed run never hides it. The
      // same unique row and delivery claims make this safe beside the job.
      if (isScheduledIepReportCadence(access.entitlement.cadence)) {
        try {
          const ensured = await ensureParentIepBundles(db, access);
          for (const bundle of ensured.created) {
            await deliverParentIepBundle(db, familyRouteLog.logger as never, {
              bundle,
              learner: access.learner,
            });
          }
        } catch (err: any) {
          familyRouteLog.logger.warn(
            { err: err?.message, learnerId: access.learner.id },
            "parent IEP report catch-up on read failed",
          );
          return reply.code(503).send({
            code: "iep_reports_unavailable", error: "Your IEP reports could not be refreshed. Please try again.", retryable: true,
          });
        }
      }

      const rows: BundleRow[] = await db
        .select()
        .from(parentIepReportBundles)
        .where(eq(parentIepReportBundles.learnerId, access.learner.id))
        .orderBy(desc(parentIepReportBundles.dueAt))
        .limit(LIST_LIMIT);
      return {
        learnerId: access.learner.id,
        access: access.entitlement.access,
        cadence: access.entitlement.cadence,
        planId: access.entitlement.planId,
        offerVersion: access.entitlement.offerVersion,
        schedule: parentIepSchedule(access),
        bundles: rows.map(bundleSummary),
      };
    },
  );

  async function loadBundle(
    request: FastifyRequest,
    reply: FastifyReply,
    access: ParentIepAccess,
  ): Promise<BundleRow | null> {
    const { bundleId } = request.params as { bundleId: string };
    if (!UUID_RE.test(bundleId ?? "")) {
      reply.code(404).send({ error: "Report not found", code: "report_not_found" });
      return null;
    }
    // Scoped to the learner in the path: a bundle id from another learner is
    // "not found", never another family's report.
    const [row] = await db
      .select()
      .from(parentIepReportBundles)
      .where(
        and(
          eq(parentIepReportBundles.id, bundleId),
          eq(parentIepReportBundles.learnerId, access.learner.id),
        ),
      )
      .limit(1);
    if (!row) {
      reply.code(404).send({ error: "Report not found", code: "report_not_found" });
      return null;
    }
    return row;
  }

  app.get(
    "/api/family/learners/:learnerId/iep-reports/:bundleId",
    { schema: getLearnersByLearnerIdIepReportsByBundleIdSchema },
    async (request, reply) => {
      const ctx = await requireParent(request, reply);
      if (!ctx) return;
      if (!gate(reply, ctx.access)) return;
      const bundle = await loadBundle(request, reply, ctx.access);
      if (!bundle) return;
      await emitFamilyAudit({
        db,
        request,
        eventType: "PARENT_IEP_REPORT_VIEWED",
        tenantId: ctx.access.learner.tenantId,
        learnerId: ctx.access.learner.id,
        resourceId: bundle.id,
        details: { periodKey: bundle.periodKey, revision: bundle.revision },
        actor: { userId: ctx.claims.sub, role: ctx.claims.role ?? null },
      });
      return bundleDetail(bundle);
    },
  );

  app.get(
    "/api/family/learners/:learnerId/iep-reports/:bundleId/export",
    { schema: getLearnersByLearnerIdIepReportsByBundleIdExportSchema },
    async (request, reply) => {
      const ctx = await requireParent(request, reply);
      if (!ctx) return;
      if (!gate(reply, ctx.access)) return;
      const bundle = await loadBundle(request, reply, ctx.access);
      if (!bundle) return;
      await emitFamilyAudit({
        db,
        request,
        eventType: "PARENT_IEP_REPORT_EXPORTED",
        tenantId: ctx.access.learner.tenantId,
        learnerId: ctx.access.learner.id,
        resourceId: bundle.id,
        details: { periodKey: bundle.periodKey, revision: bundle.revision, format: "html" },
        actor: { userId: ctx.claims.sub, role: ctx.claims.role ?? null },
      });
      const firstName = (ctx.access.learner.name ?? "").trim().split(/\s+/)[0] || "Your child";
      reply
        .header("content-type", "text/html; charset=utf-8")
        .header(
          "content-disposition",
          `attachment; filename="progress-report-${bundle.periodStart}-to-${bundle.periodEnd}.html"`,
        );
      return renderParentIepBundleHtml(bundle, firstName);
    },
  );
}
