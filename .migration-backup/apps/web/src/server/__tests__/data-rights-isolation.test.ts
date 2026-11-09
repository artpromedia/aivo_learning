/**
 * Data-rights isolation and deletion truth (legal pack C3, 2026-09-18).
 *
 *  • Learner A's FERPA export must not carry learner B's assessment probes —
 *    the probes query filtered only tenantId, so every learner's probes rode
 *    along in every same-tenant export.
 *  • Erasing learner A must not delete learner B's probes — the cascade's
 *    probes DELETE filtered only tenantId, wiping the whole tenant's probes.
 *  • An UNVERIFIED remote personalization purge must not report erased:true
 *    or destroy the linkage a retry needs; a later successful retry reaches
 *    a verifiable terminal state.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";

const purgeAdapterMock = vi.fn<(...args: unknown[]) => Promise<{ verified: boolean; detail: string }>>();
vi.mock("../services/brain/personalization", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/brain/personalization")>();
  return { ...actual, purgeAdapter: (...args: unknown[]) => purgeAdapterMock(...args) };
});

import { exportLearnerData, eraseLearnerData } from "../services/compliance/dataRights";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const foreignAdmin: Actor = { id: "ppl-else", role: "district_admin", tenantId: "tenant-other" };

let db: Db;

async function addLearnerWithProbes(id: string, seriesId: string, scores: number[]) {
  await db.insert(s.learners).values({ id, tenantId: T, firstName: id, lastName: "Test", grade: "3", guardianIds: [] });
  await db.insert(s.cbmSeries).values({ id: seriesId, tenantId: T, learnerId: id, subject: "Math", baseline: 0, goal: 10 });
  for (const [week, score] of scores.entries()) {
    await db.insert(s.cbmProbes).values({ tenantId: T, seriesId, week, score });
  }
}

beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
  purgeAdapterMock.mockResolvedValue({ verified: true, detail: "test: no remote store" });
  await addLearnerWithProbes("iso-a", "iso-series-a", [3, 5, 7]);
  await addLearnerWithProbes("iso-b", "iso-series-b", [4, 6]);
});

describe("FERPA export isolation (same tenant)", () => {
  it("learner A's export contains ONLY A's probes — never B's", async () => {
    const bundle = await exportLearnerData(db, admin, "iso-a");
    expect(bundle).toBeTruthy();
    const progress = bundle!.progress as unknown as { series: Array<{ id: string }>; probes: Array<{ seriesId: string }> };
    expect(progress.series.map((r) => r.id)).toEqual(["iso-series-a"]);
    expect(progress.probes.length).toBe(3);
    expect(new Set(progress.probes.map((p) => p.seriesId))).toEqual(new Set(["iso-series-a"]));
  });

  it("a foreign-tenant admin cannot export A at all", async () => {
    expect(await exportLearnerData(db, foreignAdmin, "iso-a")).toBeNull();
  });
});

describe("FERPA erasure isolation (same tenant)", () => {
  it("erasing A deletes A's probes and preserves B's series AND probes", async () => {
    const r = await eraseLearnerData(db, admin, "iso-a");
    expect(r.erased).toBe(true);

    const aProbes = await db.select().from(s.cbmProbes).where(and(eq(s.cbmProbes.tenantId, T), eq(s.cbmProbes.seriesId, "iso-series-a")));
    expect(aProbes.length).toBe(0);

    const bSeries = await db.select().from(s.cbmSeries).where(eq(s.cbmSeries.learnerId, "iso-b"));
    expect(bSeries.length).toBe(1);
    const bProbes = await db.select().from(s.cbmProbes).where(and(eq(s.cbmProbes.tenantId, T), eq(s.cbmProbes.seriesId, "iso-series-b")));
    expect(bProbes.length).toBe(2);

    const bLearner = await db.select().from(s.learners).where(eq(s.learners.id, "iso-b"));
    expect(bLearner.length).toBe(1);
  });
});

describe("deletion truth — unverified remote purge never reports erased", () => {
  it("unverified purge → erased:false + pending store, adapter linkage retained, request stays pending; a verified retry completes", async () => {
    await addLearnerWithProbes("adapter-kid", "adapter-series", [1]);
    await db.insert(s.learnerAdapters).values({
      tenantId: T, learnerId: "adapter-kid", status: "ready",
      adapterId: `lora-${T}-adapter-kid`, baseModel: "test-base",
    });

    purgeAdapterMock.mockResolvedValueOnce({ verified: false, detail: "trainer timeout — adapter still present" });
    const first = await eraseLearnerData(db, admin, "adapter-kid");
    expect(first.erased).toBe(false);
    expect(first.pending).toEqual(["personalization_adapter"]);

    // Local stores ARE erased (they confirm synchronously)…
    expect((await db.select().from(s.learners).where(eq(s.learners.id, "adapter-kid"))).length).toBe(0);
    // …but the restricted retry linkage survives: the adapter row and a
    // pending (NOT completed) deletion request.
    const adapters = await db.select().from(s.learnerAdapters).where(and(eq(s.learnerAdapters.tenantId, T), eq(s.learnerAdapters.learnerId, "adapter-kid")));
    expect(adapters.length).toBe(1);
    const [req] = await db.select().from(s.dataSubjectRequests)
      .where(and(eq(s.dataSubjectRequests.tenantId, T), eq(s.dataSubjectRequests.learnerId, "adapter-kid"), eq(s.dataSubjectRequests.kind, "deletion")));
    expect(req.status).toBe("pending");
    expect(req.completedAt).toBeNull();

    // Retry after the store recovers: the pending request authorizes finishing
    // the job even though the learner row is already gone.
    purgeAdapterMock.mockResolvedValueOnce({ verified: true, detail: "trainer confirmed adapter absent (404)" });
    const second = await eraseLearnerData(db, admin, "adapter-kid");
    expect(second.erased).toBe(true);
    expect((await db.select().from(s.learnerAdapters).where(and(eq(s.learnerAdapters.tenantId, T), eq(s.learnerAdapters.learnerId, "adapter-kid")))).length).toBe(0);
    const [done] = await db.select().from(s.dataSubjectRequests)
      .where(and(eq(s.dataSubjectRequests.tenantId, T), eq(s.dataSubjectRequests.learnerId, "adapter-kid"), eq(s.dataSubjectRequests.kind, "deletion")));
    expect(done.status).toBe("completed");
    expect(done.completedAt).not.toBeNull();
  });

  it("without a pending deletion request, an unknown learner is still forbidden", async () => {
    await expect(eraseLearnerData(db, admin, "never-existed")).rejects.toThrow(/forbidden/);
  });
});
