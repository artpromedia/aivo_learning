import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FamilyIepReportWorker,
  listDueFamilyReportWindows,
  resolveFamilyReportSchedule,
} from "../src/lib/family-iep-report-worker.js";
import { PLAN_CATALOG_VERSION } from "@aivo/billing-entitlements";

test("Premium weekly schedule delivers all five due dates in a 5-week calendar month", () => {
  // October 2026 starts on Thursday Oct 1; anchoring Sep 24 produces 5 weekly due dates in Oct 2026:
  // Oct 1, Oct 8, Oct 15, Oct 22, Oct 29.
  const windows = listDueFamilyReportWindows({
    cadence: "weekly",
    anchorAt: new Date("2026-09-24T12:00:00.000Z"),
    rangeStart: new Date("2026-10-01T00:00:00.000Z"),
    rangeEnd: new Date("2026-10-31T23:59:59.000Z"),
    timeZone: "America/New_York",
  });
  assert.equal(windows.length, 5);
  assert.equal(windows[4].dueAt.slice(0, 10), "2026-10-29");
});

test("Pro monthly schedule produces one bundle per subscription month and handles DST time zones safely", () => {
  const sched = resolveFamilyReportSchedule({
    planId: "pro",
    planVersion: PLAN_CATALOG_VERSION,
    subscriptionAnchor: new Date("2026-10-31T15:00:00.000Z"),
    at: new Date("2026-11-10T15:00:00.000Z"),
    timeZone: "America/New_York",
  });
  assert.equal(sched.eligible, true);
  assert.equal(sched.cadence, "monthly");
  assert.equal(sched.nextDueAt, "2026-11-30T15:00:00.000Z");
});

test("insufficient evidence and no linked goals are reported honestly without inferring progress", async () => {
  const authorized = new Set(["parent-1", "parent-2"]);
  const worker = new FamilyIepReportWorker({
    isAuthorizedForReport: async (userId) => authorized.has(userId),
  });

  const period = {
    cadence: "weekly" as const,
    periodKey: "2026-11-13..2026-11-20",
    periodStart: "2026-11-13T00:00:00.000Z",
    periodEnd: "2026-11-20T00:00:00.000Z",
    dueAt: "2026-11-20T00:00:00.000Z",
    timeZone: "America/Los_Angeles",
  };

  // Empty evidence -> insufficient_evidence
  const emptyRun = await worker.generateAndEnqueue({
    learnerId: "learner-empty",
    tenantId: "tenant-1",
    planId: "premium",
    planVersion: PLAN_CATALOG_VERSION,
    period,
    linkedGoals: [{ goalId: "g-1", title: "Compare two fractions that refer to the same whole." }],
    evidence: [],
  });
  assert.equal(emptyRun.created, true);
  assert.equal(emptyRun.bundle.status, "insufficient_evidence");
  assert.equal(emptyRun.bundle.supplementsOfficialIep, true);
  assert.ok(emptyRun.bundle.missingEvidenceNote?.includes("Missing observed practice"));
  // Notification preview reveals zero sensitive child data
  assert.ok(!emptyRun.notification.previewText.includes("fractions"));
  assert.ok(!emptyRun.notification.previewText.includes("learner-empty"));

  // Repeat job is idempotent (same logical key)
  const repeatRun = await worker.generateAndEnqueue({
    learnerId: "learner-empty",
    tenantId: "tenant-1",
    planId: "premium",
    planVersion: PLAN_CATALOG_VERSION,
    period,
    linkedGoals: [{ goalId: "g-1", title: "Compare two fractions that refer to the same whole." }],
    evidence: [],
  });
  assert.equal(repeatRun.created, false);

  // No linked goals with real evidence -> no_linked_goals + add-goal prompt
  const noGoalsRun = await worker.generateAndEnqueue({
    learnerId: "learner-nogoal",
    tenantId: "tenant-1",
    planId: "pro",
    planVersion: PLAN_CATALOG_VERSION,
    period: { ...period, cadence: "monthly" },
    linkedGoals: [],
    evidence: [
      {
        evidenceId: "ev-1",
        occurredAt: "2026-11-18T18:00:00.000Z",
        domain: "math",
        skillLabel: "Fraction comparison",
        helpLevel: "independent",
      },
      {
        evidenceId: "ev-2",
        occurredAt: "2026-11-19T18:00:00.000Z",
        domain: "math",
        skillLabel: "Fraction comparison",
        helpLevel: "visual_hint",
      },
    ],
  });
  assert.equal(noGoalsRun.bundle.status, "no_linked_goals");
  assert.equal(noGoalsRun.bundle.canAddGoalsPrompt, true);
  assert.equal(noGoalsRun.bundle.independentCount, 1);
  assert.equal(noGoalsRun.bundle.hintAssistedCount, 1);
});

test("both eligible parents read the same bundle; a revoked adult cannot open a saved link", async () => {
  const authorized = new Set(["parent-1", "parent-2", "therapist-1"]);
  const worker = new FamilyIepReportWorker({
    isAuthorizedForReport: async (userId) => authorized.has(userId),
  });

  const { bundle } = await worker.generateAndEnqueue({
    learnerId: "learner-auth",
    tenantId: "tenant-1",
    planId: "premium",
    planVersion: PLAN_CATALOG_VERSION,
    period: {
      cadence: "weekly",
      periodKey: "2026-11-13..2026-11-20",
      periodStart: "2026-11-13T00:00:00.000Z",
      periodEnd: "2026-11-20T00:00:00.000Z",
      dueAt: "2026-11-20T00:00:00.000Z",
      timeZone: "UTC",
    },
    linkedGoals: [{ goalId: "g-frac", title: "Compare two fractions that refer to the same whole." }],
    evidence: [
      { evidenceId: "e1", occurredAt: "2026-11-14T18:00:00Z", domain: "math", skillLabel: "fractions", helpLevel: "independent" },
      { evidenceId: "e2", occurredAt: "2026-11-15T18:00:00Z", domain: "math", skillLabel: "fractions", helpLevel: "visual_hint" },
      { evidenceId: "e3", occurredAt: "2026-11-16T18:00:00Z", domain: "math", skillLabel: "fractions", helpLevel: "visual_hint" },
    ],
  });

  const p1 = await worker.readBundle({ userId: "parent-1", learnerId: "learner-auth", logicalKey: bundle.logicalKey });
  const p2 = await worker.readBundle({ userId: "parent-2", learnerId: "learner-auth", logicalKey: bundle.logicalKey });
  assert.equal(p1.ok, true);
  assert.equal(p2.ok, true);

  // Revoke therapist-1 -> saved link fails closed with FORBIDDEN
  authorized.delete("therapist-1");
  const revoked = await worker.readBundle({
    userId: "therapist-1",
    learnerId: "learner-auth",
    logicalKey: bundle.logicalKey,
  });
  assert.equal(revoked.ok, false);
  if (!revoked.ok) assert.equal(revoked.code, "FORBIDDEN");
});
