/**
 * The progress-report loop past release (real Postgres; skips cleanly when
 * `AIVO_TEST_DATABASE_URL` is unset): what is owed and when, that release is
 * not delivery, and that a family reads and acknowledges exactly the released
 * copy — and nothing else.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { schoolCalendars, schoolCalendarTerms, spedIepVersions, spedNotices, spedProgressReports } from "@aivo/db";
import { seedIdentity, setupTestStack, type TestStack } from "./helpers.js";
import { auth, insertObservation, isoAt, isoDay, seedActivePlan, type ActivatablePlan } from "./activation-fixture.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

/** Plan in force for the last 60 days; a school calendar with one ENDED term and one current term. */
async function seedReportingPlan(s: TestStack, opts: { calendar?: boolean } = {}): Promise<ActivatablePlan> {
  const f = await seedActivePlan(s);
  await s.db.update(spedIepVersions).set({ effectiveStart: isoDay(-60) }).where(eq(spedIepVersions.id, f.versionId));
  if (opts.calendar !== false) {
    const [cal] = await s.db.insert(schoolCalendars).values({ tenantId: f.identity.tenantId, scopeType: "SCHOOL", scopeId: f.identity.schoolId, name: "Test School 2026-27", academicYear: "2026-27" }).returning({ id: schoolCalendars.id });
    await s.db.insert(schoolCalendarTerms).values([
      { calendarId: cal!.id, termNumber: 1, title: "Term 1", startDate: isoDay(-90), endDate: isoDay(-20) },
      { calendarId: cal!.id, termNumber: 2, title: "Term 2", startDate: isoDay(-19), endDate: isoDay(60) },
    ]);
  }
  await insertObservation(s, f, { raw: 70, observedAt: isoAt(-40) });
  await insertObservation(s, f, { raw: 75, observedAt: isoAt(-30) });
  return f;
}

async function createReport(s: TestStack, f: ActivatablePlan, period: { start: string; end: string; label: string }) {
  const res = await s.app.inject({ method: "POST", url: `/api/iep/plans/${f.planId}/progress-reports`, headers: auth(f.identity.caseManager.token), payload: { reportingPeriod: period, goals: [{ goalId: f.goalId, narrative: "Steady gains on weekly fluency probes." }] } });
  expect(res.statusCode, res.body).toBe(201);
  return res.json() as { id: string; contentHash: string };
}
const release = (s: TestStack, f: ActivatablePlan, id: string) => s.app.inject({ method: "POST", url: `/api/iep/progress-reports/${id}/release`, headers: auth(f.identity.caseManager.token), payload: { deliveryMethod: "portal" } });
const schedule = (s: TestStack, f: ActivatablePlan) => s.app.inject({ method: "GET", url: `/api/iep/plans/${f.planId}/progress-reports/schedule`, headers: auth(f.identity.caseManager.token) });
const TERM1 = () => ({ start: isoDay(-60), end: isoDay(-20), label: "Term 1" });

describe("progress reports: schedule, delivery and family receipt", () => {
  it("the due schedule comes from the school's reporting terms; an ended term with no released report is overdue, and a release settles it", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedReportingPlan(s);

    const before = await schedule(s, f);
    expect(before.statusCode, before.body).toBe(200);
    expect(before.json()).toMatchObject({ status: "ok", cadence: "with_report_cards", calendar: { scope: "SCHOOL" }, needingAction: 1 });
    expect(before.json().periods.map((p: { label: string; status: string; periodStart: string; dueOn: string }) => [p.label, p.status, p.periodStart, p.dueOn])).toEqual([
      ["Term 1", "overdue", isoDay(-60), isoDay(-20)],
      ["Term 2", "open", isoDay(-19), isoDay(60)],
    ]);

    const report = await createReport(s, f, TERM1());
    // Drafted, still owed.
    expect((await schedule(s, f)).json().periods[0]).toMatchObject({ status: "overdue", reportId: report.id });
    expect((await release(s, f, report.id)).statusCode).toBe(200);
    const after = await schedule(s, f);
    expect(after.json().periods[0]).toMatchObject({ status: "released", reportId: report.id });
    expect(after.json().needingAction).toBe(0);
  }, 120_000);

  it("with no reporting calendar the schedule is UNKNOWN — said so, never an empty schedule or a zero", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedReportingPlan(s, { calendar: false });
    const res = await schedule(s, f);
    expect(res.json()).toMatchObject({ status: "unavailable", reason: "calendar_not_configured", periods: [], needingAction: null });
  }, 120_000);

  it("release is not delivery: the delivery record starts at issued, a failed delivery is visible and retryable, and only RELEASED reports reach the family", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedReportingPlan(s);
    const guardian = auth(f.identity.guardian.token);
    const staff = auth(f.identity.caseManager.token);
    const report = await createReport(s, f, TERM1());

    // A draft does not exist as far as the family can tell.
    expect((await s.app.inject({ method: "GET", url: `/api/iep/family/progress-reports/${report.id}`, headers: guardian })).statusCode).toBe(404);
    expect((await s.app.inject({ method: "GET", url: `/api/iep/family/${f.identity.learnerId}/progress-reports`, headers: guardian })).json().reports).toEqual([]);
    expect((await s.app.inject({ method: "GET", url: `/api/iep/progress-reports/${report.id}/delivery`, headers: staff })).json()).toMatchObject({ released: false, delivery: null });

    expect((await release(s, f, report.id)).statusCode).toBe(200);
    const delivery = await s.app.inject({ method: "GET", url: `/api/iep/progress-reports/${report.id}/delivery`, headers: staff });
    expect(delivery.json()).toMatchObject({ released: true, contentHash: report.contentHash, delivery: { state: "issued", method: "portal", deliveredAt: null, viewedAt: null, acknowledgedAt: null } });
    const noticeId = delivery.json().delivery.noticeId as string;
    const [notice] = await s.db.select().from(spedNotices).where(eq(spedNotices.id, noticeId));
    expect(notice).toMatchObject({ noticeType: "progress_report_delivery", documentId: report.id, planId: f.planId, deliveryState: "issued" });

    // The channel reports failure: visible to staff and in the family list, nothing marked delivered.
    const failed = await s.app.inject({ method: "POST", url: `/api/iep/notices/${noticeId}/deliver`, headers: staff, payload: { state: "delivery_failed", method: "email" } });
    expect(failed.statusCode, failed.body).toBe(200);
    const [afterFail] = await s.db.select({ deliveredAt: spedProgressReports.deliveredAt }).from(spedProgressReports).where(eq(spedProgressReports.id, report.id));
    expect(afterFail!.deliveredAt).toBeNull();
    const listed = await s.app.inject({ method: "GET", url: `/api/iep/family/${f.identity.learnerId}/progress-reports`, headers: guardian });
    expect(listed.json().reports).toHaveLength(1);
    expect(listed.json().reports[0]).toMatchObject({ id: report.id, contentHash: report.contentHash, delivery: { state: "delivery_failed", deliveredAt: null } });

    // A retry succeeds; the report itself now shows when it arrived.
    const retried = await s.app.inject({ method: "POST", url: `/api/iep/notices/${noticeId}/deliver`, headers: staff, payload: { state: "delivered", method: "email" } });
    expect(retried.statusCode, retried.body).toBe(200);
    const [afterRetry] = await s.db.select({ deliveredAt: spedProgressReports.deliveredAt }).from(spedProgressReports).where(eq(spedProgressReports.id, report.id));
    expect(afterRetry!.deliveredAt).toBeTruthy();
  }, 120_000);

  it("a family reads the exact released copy (recorded as viewed), acknowledges that content once, and no one else can read it", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedReportingPlan(s);
    const guardian = auth(f.identity.guardian.token);
    const report = await createReport(s, f, TERM1());
    expect((await release(s, f, report.id)).statusCode).toBe(200);

    // Another family in another tenant, and staff using the family route: not found / forbidden.
    const stranger = await seedIdentity(s.db, { app: s.app });
    expect((await s.app.inject({ method: "GET", url: `/api/iep/family/progress-reports/${report.id}`, headers: auth(stranger.guardian.token) })).statusCode).toBe(404);
    expect((await s.app.inject({ method: "GET", url: `/api/iep/family/progress-reports/${report.id}`, headers: auth(f.identity.teacher.token) })).statusCode).toBe(404);
    expect((await s.app.inject({ method: "POST", url: `/api/iep/family/progress-reports/${report.id}/acknowledge`, headers: auth(stranger.guardian.token), payload: { contentHash: report.contentHash } })).statusCode).toBe(404);

    const read = await s.app.inject({ method: "GET", url: `/api/iep/family/progress-reports/${report.id}`, headers: guardian });
    expect(read.statusCode, read.body).toBe(200);
    expect(read.headers["cache-control"]).toBe("private, no-store");
    const copy = read.json();
    expect(copy).toMatchObject({ id: report.id, contentHash: report.contentHash, reportingPeriod: TERM1(), delivery: { state: "viewed" } });
    expect(copy.goals).toHaveLength(1);
    expect(copy.goals[0]).toMatchObject({ goalId: f.goalId, statement: "Read grade-level passages at 90 words correct per minute.", narrative: "Steady gains on weekly fluency probes.", evidenceCount: 2 });
    expect(typeof copy.goals[0].progress).toBe("string");
    // Staff-only detail stays out of the family copy.
    expect(JSON.stringify(copy)).not.toContain("evidenceId");
    expect(copy.delivery.viewedAt).toBeTruthy();
    expect(copy.delivery.deliveredAt).toBeTruthy();

    // The receipt is for content: a different hash is refused and records nothing.
    const wrong = await s.app.inject({ method: "POST", url: `/api/iep/family/progress-reports/${report.id}/acknowledge`, headers: guardian, payload: { contentHash: "0".repeat(64) } });
    expect(wrong.statusCode).toBe(409);
    expect(wrong.json()).toMatchObject({ code: "content_hash_mismatch", contentHash: report.contentHash });
    const [unacked] = await s.db.select({ acknowledgedAt: spedProgressReports.acknowledgedAt }).from(spedProgressReports).where(eq(spedProgressReports.id, report.id));
    expect(unacked!.acknowledgedAt).toBeNull();

    const ack = await s.app.inject({ method: "POST", url: `/api/iep/family/progress-reports/${report.id}/acknowledge`, headers: guardian, payload: { contentHash: report.contentHash } });
    expect(ack.statusCode, ack.body).toBe(200);
    expect(ack.json()).toMatchObject({ idempotent: false, receipt: { contentHash: report.contentHash, acknowledgedBy: f.identity.guardian.id }, delivery: { state: "acknowledged" } });
    expect(ack.json().receipt.statement).toMatch(/isn't agreement/);
    const again = await s.app.inject({ method: "POST", url: `/api/iep/family/progress-reports/${report.id}/acknowledge`, headers: guardian, payload: { contentHash: report.contentHash } });
    expect(again.json()).toMatchObject({ idempotent: true, receipt: { at: ack.json().receipt.at } });

    // The record only moves forward: an acknowledged delivery cannot be rewritten as failed.
    const noticeId = ack.json().delivery.noticeId as string;
    const regress = await s.app.inject({ method: "POST", url: `/api/iep/notices/${noticeId}/deliver`, headers: auth(f.identity.caseManager.token), payload: { state: "delivery_failed" } });
    expect(regress.statusCode).toBe(409);
    // …and the released content is what it was.
    const [final] = await s.db.select({ contentHash: spedProgressReports.contentHash }).from(spedProgressReports).where(eq(spedProgressReports.id, report.id));
    expect(final!.contentHash).toBe(report.contentHash);
  }, 120_000);

  it("the family overview shows the plan in force even when a newer draft plan head exists", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedReportingPlan(s);
    const { spedIepPlans } = await import("@aivo/db");
    await s.db.insert(spedIepPlans).values({ tenantId: f.identity.tenantId, districtId: f.identity.tenantId, schoolId: f.identity.schoolId, learnerId: f.identity.learnerId, lifecycleState: "draft", createdBy: f.identity.caseManager.id, createdAt: new Date(Date.now() + 60_000) });
    const res = await s.app.inject({ method: "GET", url: `/api/iep/family/${f.identity.learnerId}/overview`, headers: auth(f.identity.guardian.token) });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().version?.id).toBe(f.versionId);
    expect(res.json().goals).toHaveLength(1);
  }, 120_000);

  it("the school queue counts report periods that need action, and reports an unknown schedule as unknown", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedReportingPlan(s);
    const queues = async (schoolId: string, token: string) => {
      const res = await s.app.inject({ method: "GET", url: `/api/iep/schools/${schoolId}/sped/queues`, headers: auth(token) });
      expect(res.statusCode, res.body).toBe(200);
      return (res.json() as { key: string; count: number | null; unavailableReason?: string }[]).find((q) => q.key === "progress-reports-due")!;
    };
    expect(await queues(f.identity.schoolId, f.identity.spedLead.token)).toEqual({ key: "progress-reports-due", count: 1 });

    const report = await createReport(s, f, TERM1());
    expect((await release(s, f, report.id)).statusCode).toBe(200);
    expect(await queues(f.identity.schoolId, f.identity.spedLead.token)).toEqual({ key: "progress-reports-due", count: 0 });

    const noCalendar = await seedReportingPlan(s, { calendar: false });
    const unknown = await queues(noCalendar.identity.schoolId, noCalendar.identity.spedLead.token);
    expect(unknown.count).toBeNull();
    expect(unknown.unavailableReason).toMatch(/no reporting calendar/);
  }, 120_000);
});

