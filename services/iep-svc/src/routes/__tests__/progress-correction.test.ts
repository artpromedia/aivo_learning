/**
 * Progress counts each logical observation once (real Postgres; skips
 * cleanly when `AIVO_TEST_DATABASE_URL` is unset).
 *
 * The measurement plan in the fixture needs TWO independent observations and
 * reports `mastered` on two consecutive at criterion. Before this change a
 * corrected observation and its replacement both entered the engine, so ONE
 * logical observation satisfied a two-observation minimum and could report
 * `mastered`. These cases pin the repaired behaviour:
 *   - one logical observation, however many times corrected, is one
 *     observation;
 *   - corrections of the same row serialize; a retry is idempotent;
 *   - a stored snapshot is never rewritten by a later correction, and a
 *     released report keeps the evidence it was released with;
 *   - generating an older period's report does not change the current view.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { spedGoalObservations, spedProgressReports, spedProgressSnapshots } from "@aivo/db";
import { setupTestStack, type TestStack } from "./helpers.js";
import { auth, insertObservation, isoAt, isoDay, seedActivePlan, type ActivatablePlan } from "./activation-fixture.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

async function progress(s: TestStack, f: ActivatablePlan, asOf?: string) {
  const res = await s.app.inject({ method: "GET", url: `/api/iep/goals/${f.goalId}/progress${asOf ? `?asOf=${encodeURIComponent(asOf)}` : ""}`, headers: auth(f.identity.caseManager.token) });
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as { id: string; status: string; observationCount: number; includedObservationIds: string[] };
}

function correct(s: TestStack, f: ActivatablePlan, observationId: string, raw: number, extra: Record<string, unknown> = {}) {
  return s.app.inject({ method: "POST", url: `/api/iep/observations/${observationId}/correct`, headers: auth(f.identity.caseManager.token), payload: { reason: "Scoring error on the probe sheet.", value: { raw }, ...extra } });
}

describe("progress counts each logical observation once", () => {
  it("one logical observation cannot meet a two-observation minimum: the corrected row and its replacement count as ONE", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivePlan(s);
    const original = await insertObservation(s, f, { raw: 95, observedAt: isoAt(-5) });
    expect(await progress(s, f)).toMatchObject({ status: "insufficient_data", observationCount: 1, includedObservationIds: [original] });

    const corrected = await correct(s, f, original, 96);
    expect(corrected.statusCode, corrected.body).toBe(201);
    const replacement = corrected.json().id as string;

    // Both rows are at criterion. Counted twice they would read `mastered`.
    const after = await progress(s, f);
    expect(after).toMatchObject({ status: "insufficient_data", observationCount: 1, includedObservationIds: [replacement] });

    // Excluding the replacement excludes the observation — it never resurrects the value corrected away.
    const excluded = await s.app.inject({ method: "PATCH", url: `/api/iep/observations/${replacement}/exclude`, headers: auth(f.identity.caseManager.token), payload: { reason: "Probe administered with the wrong passage." } });
    expect(excluded.statusCode, excluded.body).toBe(200);
    expect(await progress(s, f)).toMatchObject({ status: "insufficient_data", observationCount: 0, includedObservationIds: [] });
  }, 90_000);

  it("corrections of the same row serialize: a second correction is refused and pointed at the current revision, a retry with the same key returns the same row, and a concurrent pair yields exactly one revision", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivePlan(s);
    const original = await insertObservation(s, f, { raw: 70, observedAt: isoAt(-5) });

    const first = await correct(s, f, original, 72, { idempotencyKey: "retry-1" });
    expect(first.statusCode, first.body).toBe(201);
    const retry = await correct(s, f, original, 72, { idempotencyKey: "retry-1" });
    expect(retry.statusCode, retry.body).toBe(200);
    expect(retry.json().id).toBe(first.json().id);

    const second = await correct(s, f, original, 80);
    expect(second.statusCode, second.body).toBe(409);
    expect(second.json()).toMatchObject({ code: "observation_already_corrected", currentObservationId: first.json().id });

    // Two concurrent corrections of the CURRENT revision: exactly one wins.
    const [a, b] = await Promise.all([correct(s, f, first.json().id, 81), correct(s, f, first.json().id, 82)]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([201, 409]);
    const rows = await s.db.select({ id: spedGoalObservations.id, supersededById: spedGoalObservations.supersededById }).from(spedGoalObservations).where(eq(spedGoalObservations.goalId, f.goalId));
    expect(rows).toHaveLength(3);
    expect(rows.filter((r) => !r.supersededById)).toHaveLength(1);
    expect((await progress(s, f)).observationCount).toBe(1);
  }, 90_000);

  it("a stored snapshot and a released report keep the evidence they were computed from when an observation is later corrected", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivePlan(s);
    const o1 = await insertObservation(s, f, { raw: 92, observedAt: isoAt(-20) });
    const o2 = await insertObservation(s, f, { raw: 94, observedAt: isoAt(-12) });
    const mastered = await progress(s, f);
    expect(mastered).toMatchObject({ status: "mastered", observationCount: 2 });

    const created = await s.app.inject({
      method: "POST",
      url: `/api/iep/plans/${f.planId}/progress-reports`,
      headers: auth(f.identity.caseManager.token),
      payload: { reportingPeriod: { start: isoDay(-30), end: isoDay(-10), label: "Period 1" }, goals: [{ goalId: f.goalId, narrative: "Met the fluency criterion on two consecutive probes." }] },
    });
    expect(created.statusCode, created.body).toBe(201);
    const reportId = created.json().id as string;
    const released = await s.app.inject({ method: "POST", url: `/api/iep/progress-reports/${reportId}/release`, headers: auth(f.identity.caseManager.token), payload: {} });
    expect(released.statusCode, released.body).toBe(200);
    const [reportBefore] = await s.db.select().from(spedProgressReports).where(eq(spedProgressReports.id, reportId));
    const snapshotId = (reportBefore!.goals as { progressSnapshotId: string }[])[0]!.progressSnapshotId;
    const [snapshotBefore] = await s.db.select().from(spedProgressSnapshots).where(eq(spedProgressSnapshots.id, snapshotId));
    expect(snapshotBefore!.status).toBe("mastered");

    // The second probe was mis-scored: it was 60, not 94.
    const fixed = await correct(s, f, o2, 60);
    expect(fixed.statusCode, fixed.body).toBe(201);

    // Current progress reflects the correction (and no longer rests on the earlier "mastered")…
    const now = await progress(s, f);
    expect(now.status).not.toBe("mastered");
    expect(now.status).not.toBe("maintaining");
    expect([...now.includedObservationIds].sort()).toEqual([o1, fixed.json().id].sort());

    // …while the released report and the snapshot it bound are byte-for-byte what they were.
    const [reportAfter] = await s.db.select().from(spedProgressReports).where(eq(spedProgressReports.id, reportId));
    expect(reportAfter!.contentHash).toBe(reportBefore!.contentHash);
    expect(reportAfter!.goals).toEqual(reportBefore!.goals);
    const [snapshotAfter] = await s.db.select().from(spedProgressSnapshots).where(eq(spedProgressSnapshots.id, snapshotId));
    expect(snapshotAfter).toEqual(snapshotBefore);
    expect([...(snapshotAfter!.includedObservationIds as string[])].sort()).toEqual([o1, o2].sort());
  }, 120_000);

  it("generating an older period's report leaves current progress unchanged", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivePlan(s);
    // Period 1 (days -40..-25): one probe below criterion. After it: two at criterion.
    await insertObservation(s, f, { raw: 55, observedAt: isoAt(-30) });
    await insertObservation(s, f, { raw: 91, observedAt: isoAt(-12) });
    await insertObservation(s, f, { raw: 93, observedAt: isoAt(-5) });
    const current = await progress(s, f);
    expect(current).toMatchObject({ status: "mastered", observationCount: 3 });

    const created = await s.app.inject({
      method: "POST",
      url: `/api/iep/plans/${f.planId}/progress-reports`,
      headers: auth(f.identity.caseManager.token),
      payload: { reportingPeriod: { start: isoDay(-40), end: isoDay(-25), label: "Period 1 (late)" }, goals: [{ goalId: f.goalId, narrative: "One probe in the period; not enough to judge." }] },
    });
    expect(created.statusCode, created.body).toBe(201);
    const periodEntry = (created.json().goals as { status: string; evidence: unknown[] }[])[0]!;
    // The period report sees only the period's evidence, not the later mastery.
    expect(periodEntry.status).toBe("insufficient_data");
    expect(periodEntry.evidence).toHaveLength(1);

    // The period snapshot was computed LAST, but it does not become "the latest progress".
    const again = await progress(s, f);
    expect(again).toMatchObject({ status: current.status, observationCount: 3 });
    expect(again.id).toBe(current.id);
  }, 120_000);
});
