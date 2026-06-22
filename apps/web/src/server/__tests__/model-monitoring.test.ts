/**
 * AI-ops model monitoring: pure drift statistics + the drift service (logs predicted→actual pairs,
 * detects calibration drift per subject, recommends recalibration). Tenant-scoped + audited.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { brier, psi, classifyDrift } from "../services/monitoring/stats";
import { recordPrediction, computeDrift } from "../services/monitoring/drift";

describe("drift statistics", () => {
  it("brier rewards calibration and punishes confident-wrong", () => {
    expect(brier([1, 1, 0, 0], [1, 1, 0, 0])).toBe(0); // perfect
    expect(brier([1, 1, 1, 1], [0, 0, 0, 0])).toBe(1); // confident + always wrong
  });
  it("psi flags a distribution shift", () => {
    const stable = psi([0.1, 0.2, 0.15, 0.18], [0.12, 0.19, 0.16, 0.2]);
    const shifted = psi([0.1, 0.1, 0.15, 0.2], [0.9, 0.85, 0.95, 0.88]);
    expect(shifted).toBeGreaterThan(stable);
    expect(shifted).toBeGreaterThan(0.25);
  });
  it("classifyDrift combines error delta + psi", () => {
    expect(classifyDrift(0.1, 0.1, 0.0)).toBe("stable");
    expect(classifyDrift(0.1, 0.16, 0.0)).toBe("warning");
    expect(classifyDrift(0.15, 0.32, 0.0)).toBe("drift");
    expect(classifyDrift(0.1, 0.1, 0.3)).toBe("drift"); // pure distribution shift
  });
});

describe("computeDrift", () => {
  let db: Db;
  const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
  beforeEach(async () => {
    db = await createTestDb();
  });

  async function log(subject: string, predicted: number, actual: boolean, n: number) {
    for (let i = 0; i < n; i++) await recordPrediction(db, { tenantId: T, learnerId: "liam", subject, predicted, actual });
  }

  it("flags drift when recent predictions stop matching outcomes", async () => {
    // baseline: confident + correct (well-calibrated). recent: still confident but now wrong.
    await log("math", 0.9, true, 8);
    await log("math", 0.9, false, 8);
    const [snap] = await computeDrift(db, admin, "math");
    expect(snap.subject).toBe("math");
    expect(snap.sampleN).toBe(16);
    expect(snap.recentError).toBeGreaterThan(snap.baselineError);
    expect(snap.driftStatus).toBe("drift");
    expect(snap.recommendation).toMatch(/[Rr]ecalibrate/);
    // persisted + audited
    const health = await db.select().from(s.modelHealth).where(and(eq(s.modelHealth.tenantId, T), eq(s.modelHealth.subject, "math")));
    expect(health.length).toBe(1);
    const audit = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "compute_model_drift")));
    expect(audit.length).toBe(1);
  });

  it("reports stable for a consistently well-calibrated model", async () => {
    await log("reading", 0.85, true, 16);
    const [snap] = await computeDrift(db, admin, "reading");
    expect(snap.driftStatus).toBe("stable");
  });

  it("does not over-react below the minimum sample size", async () => {
    await log("speech", 0.9, true, 2);
    await log("speech", 0.9, false, 2);
    const [snap] = await computeDrift(db, admin, "speech");
    expect(snap.driftStatus).toBe("stable"); // 4 < MIN_SAMPLES
    expect(snap.recommendation).toMatch(/Insufficient/);
  });

  it("is tenant-scoped (other tenant sees none)", async () => {
    await log("math", 0.9, true, 8);
    const other: Actor = { id: "x", role: "district_admin", tenantId: "tenant-other" };
    expect(await computeDrift(db, other)).toHaveLength(0);
  });
});
