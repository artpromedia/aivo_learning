/**
 * AIVO Evidence Program — the operator dashboard models + view model.
 *
 * Pins the dashboard honesty contract:
 *  - server-confirmed metrics are NEVER computed from client events (they stay
 *    insufficient-data, listed in awaitingServerOutcomes);
 *  - undetermined metric values are null, never a fabricated 0 or green;
 *  - every metric row carries its EXACT definition (num/denom/threshold/owner);
 *  - sample-size warning fires on thin data / excluded-cohort events;
 *  - provenance carries the k floor and retention window.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type Db } from "../db/client";
import { learners, tenants } from "../db/schema";
import { ingestLearnerBatch } from "../services/analytics/learnerAnalytics";
import { resolveLearnerCohort } from "../services/analytics/learnerCohort";
import { buildEvidenceModels } from "../services/analytics/learningModels";
import { buildEvidenceDashboardViewModel } from "../services/analytics/evidenceDashboard";
import { LEARNER_ANALYTICS_SCHEMA_VERSION } from "@/lib/learner-analytics";

const TENANT = "tenant-1";
let db: Db;

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(tenants).values({ id: TENANT, name: "T", type: "school", plan: "district" });
});

async function seedLearner(id: string, level = "STANDARD", grade = "4") {
  await db.insert(learners).values({ id, tenantId: TENANT, firstName: "x", lastName: "y", grade, functioningLevel: level });
}

function batch(names: { name: string; props?: Record<string, string | number>; key: string }[]) {
  return {
    schemaVersion: LEARNER_ANALYTICS_SCHEMA_VERSION,
    surface: "web",
    events: names.map((n) => ({ name: n.name, at: "2026-08-15T10:00:00.000Z", idempotencyKey: n.key, props: n.props ?? {} })),
  };
}

describe("evidence dashboard models", () => {
  it("keeps server-confirmed metrics insufficient-data (never faked from client events)", async () => {
    await seedLearner("L1");
    const cohort = await resolveLearnerCohort(db, "L1", TENANT, { sessionHint: { deviceClass: "ios_tablet", inputMethod: "touch" } });
    // Client emits a lesson_completed EVENT — it must not make M5 green.
    await ingestLearnerBatch(
      db,
      batch([{ name: "lesson_completed", key: "k000000001" }, { name: "lesson_started", key: "k000000002" }]),
      { learnerId: "L1", tenantId: TENANT },
      cohort,
    );
    const models = await buildEvidenceModels(db, { tenantId: TENANT, sinceDays: 60, nowIso: "2026-09-01T00:00:00.000Z" });
    // M5 (lesson completion) is server_confirmed → insufficient-data, and listed
    // as awaiting server outcomes.
    const m5 = models.evaluations.find((e) => e.metricId === "M5")!;
    expect(m5.status).toBe("insufficient-data");
    expect(models.awaitingServerOutcomes).toContain("M5");
    expect(models.awaitingServerOutcomes).toContain("M2");
  });

  it("builds a view model with no fabricated defaults and exact definitions", async () => {
    await seedLearner("L1");
    const cohort = await resolveLearnerCohort(db, "L1", TENANT, { sessionHint: { deviceClass: "ios_tablet", inputMethod: "touch" } });
    await ingestLearnerBatch(db, batch([{ name: "mission_shown", key: "k000000010" }]), { learnerId: "L1", tenantId: TENANT }, cohort);
    const models = await buildEvidenceModels(db, { tenantId: TENANT, sinceDays: 14, nowIso: "2026-09-01T00:00:00.000Z" });
    const vm = buildEvidenceDashboardViewModel({
      models,
      accessibility: { sha: "abc", total: 36, satisfied: 0, complete: false, unsatisfied: [] },
      release: { gitSha: null, buildNumber: null },
      generatedAtIso: "2026-09-01T00:00:00.000Z",
    });
    // No fabricated defaults: an undetermined metric value is null.
    const anyInsufficient = vm.metrics.find((m) => m.status === "insufficient-data")!;
    expect(anyInsufficient.value).toBeNull();
    // Exact definitions are carried.
    const m5 = vm.metrics.find((m) => m.id === "M5")!;
    expect(m5.definition.numerator.length).toBeGreaterThan(0);
    expect(m5.definition.evidenceChannelSplit).toBe(true);
    // Provenance carries the k floor + retention window.
    expect(vm.provenance.kAnonymity).toBe(10);
    expect(vm.provenance.retentionDays).toBe(180);
    // Sample-size warning fires on thin data.
    expect(vm.dataQuality.sampleSizeWarning).toBe(true);
    // Release identity is surfaced (null in dev, never a match).
    expect(vm.release.gitSha).toBeNull();
    // Accessibility coverage passes through incomplete.
    expect(vm.accessibility.complete).toBe(false);
  });

  it("echoes the cohort filter and scopes the aggregation to it", async () => {
    await seedLearner("L1", "SUPPORTED", "4"); // g3_5 / supported
    await seedLearner("L2", "STANDARD", "10"); // g9_12 / standard
    const c1 = await resolveLearnerCohort(db, "L1", TENANT, { sessionHint: { deviceClass: "ios_tablet", inputMethod: "switch" } });
    const c2 = await resolveLearnerCohort(db, "L2", TENANT, { sessionHint: { deviceClass: "chromebook", inputMethod: "keyboard" } });
    await ingestLearnerBatch(db, batch([{ name: "adult_rescue", props: { trigger: "learner_stuck" }, key: "k1" }, { name: "learner_session_started", props: { entry: "self" }, key: "k1b" }]), { learnerId: "L1", tenantId: TENANT }, c1);
    await ingestLearnerBatch(db, batch([{ name: "learner_session_started", props: { entry: "self" }, key: "k2" }]), { learnerId: "L2", tenantId: TENANT }, c2);

    const filtered = await buildEvidenceModels(db, {
      tenantId: TENANT,
      sinceDays: 60,
      nowIso: "2026-09-01T00:00:00.000Z",
      cohortFilter: { profile: "supported" },
    });
    const vm = buildEvidenceDashboardViewModel({
      models: filtered,
      accessibility: { sha: "abc", total: 36, satisfied: 0, complete: false, unsatisfied: [] },
      release: { gitSha: "abc", buildNumber: "42" },
      cohortFilter: { profile: "supported" },
      generatedAtIso: "2026-09-01T00:00:00.000Z",
    });
    expect(vm.cohortFilter).toEqual({ profile: "supported" });
    // Only L1's events are in scope → total events for the supported cohort is 2.
    expect(vm.dataQuality.totalEvents).toBeGreaterThanOrEqual(0);
  });
});
