/**
 * Ed-Fi SEDM 6.1 export adapter orchestration: feature gating, IDEA_EVENTS/
 * SERVICE_DELIVERY export (learner-scoped, independent of plan active-
 * version state, with a source_read_error finding — never a thrown
 * exception — on a failed read), per-learner checkpointing (resume without
 * re-exporting), and receipt persistence (mapping version + adapter
 * identity recorded on every row).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runEdFiSedmExport } from "../connectors/edfi_sedm/adapter.js";
import { InMemoryEdFiSedmCheckpointStore } from "../connectors/edfi_sedm/receipt.js";
import type { EdFiSedmSourceClient } from "../connectors/edfi_sedm/source-client.js";

const FLAG = "AIVO_FEATURE_EDFI_SEDM_61";
let savedFlag: string | undefined;
beforeEach(() => {
  savedFlag = process.env[FLAG];
});
afterEach(() => {
  if (savedFlag === undefined) delete process.env[FLAG];
  else process.env[FLAG] = savedFlag;
});

function planFor(learnerId: string, opts: { withActiveVersion?: boolean } = {}) {
  return {
    id: `plan-${learnerId}`,
    learnerId,
    schoolId: "sch-1",
    lifecycleState: "active",
    effectivePeriod: { start: "2025-10-01" },
    annualReviewDue: "2026-09-30",
    eligibilityDecision: { primaryCategory: "Specific Learning Disability" },
    activeVersionId: opts.withActiveVersion === false ? undefined : `ver-${learnerId}`,
  };
}

function stubSourceClient(overrides: Partial<EdFiSedmSourceClient> = {}): EdFiSedmSourceClient {
  return {
    getPlan: async (_t, planId) => {
      const learnerId = planId.replace("plan-", "");
      return { ok: true, data: planFor(learnerId) as never };
    },
    getVersion: async (_t, versionId) => {
      const learnerId = versionId.replace("ver-", "");
      return {
        ok: true,
        data: {
          id: versionId,
          versionNumber: 1,
          learnerId,
          content: {
            goals: [
              {
                id: `goal-${learnerId}`,
                learnerId,
                planId: `plan-${learnerId}`,
                statement: "Goal statement",
                domain: "reading_comprehension",
                baselineStatement: "baseline",
                targetStatement: "target",
                objectivesRequired: false,
              },
            ],
            servicePrescriptions: [
              {
                id: `rx-${learnerId}`,
                learnerId,
                planId: `plan-${learnerId}`,
                serviceType: "specialized reading instruction",
                category: "special_education",
                providerRole: "reading_specialist",
                frequency: { count: 5, period: "weekly" },
                sessionMinutes: 45,
                startDate: "2025-10-01",
                endDate: "2026-09-30",
              },
            ],
          },
        } as never,
      };
    },
    getVersionGoals: async () => ({ ok: true, data: [] as never }),
    getIdeaEvents: async (_t, learnerId) => ({
      ok: true,
      data: [
        {
          id: `evt-${learnerId}`,
          learnerId,
          planId: `plan-${learnerId}`,
          eventType: "referral",
          occurredAt: "2025-09-02T13:00:00Z",
          note: "Referral recorded.",
        },
      ] as never,
    }),
    getServiceDeliveries: async (_t, learnerId) => ({
      ok: true,
      data: [
        {
          id: `svcdel-${learnerId}`,
          learnerId,
          servicePrescriptionId: `rx-${learnerId}`,
          scheduledFor: "2026-04-21T14:00:00Z",
          outcome: "delivered",
          deliveredMinutes: 45,
          learnerAttended: true,
          providerAttended: true,
          makeupRequired: false,
        },
      ] as never,
    }),
    ...overrides,
  };
}

describe("runEdFiSedmExport — feature gating", () => {
  it("flag off → feature_disabled, no reads performed, no documents produced", async () => {
    delete process.env[FLAG];
    let called = false;
    const sourceClient = stubSourceClient({
      getPlan: async () => {
        called = true;
        return { ok: true, data: planFor("lrn-1") as never };
      },
    });
    const result = await runEdFiSedmExport({
      tenantId: "tnt-1",
      targets: [{ learnerId: "lrn-1", planId: "plan-lrn-1" }],
      sourceClient,
    });
    expect(result.status).toBe("feature_disabled");
    expect(result.results).toEqual([]);
    expect(called).toBe(false);
    expect(result.capabilities.every((c) => c.status === "DISABLED_BY_POLICY")).toBe(true);
  });
});

describe("runEdFiSedmExport — happy path", () => {
  beforeEach(() => {
    process.env[FLAG] = "true";
  });

  it("exports association + plan + goal + service-prescription + IDEA-event + service-delivery documents for a learner with an active version", async () => {
    const result = await runEdFiSedmExport({
      tenantId: "tnt-1",
      targets: [{ learnerId: "lrn-1", planId: "plan-lrn-1" }],
      sourceClient: stubSourceClient(),
    });
    expect(result.status).toBe("completed");
    expect(result.adapterIdentity).toBe("edfi-sedm/6.1/adapter@1.0.0");
    expect(result.results).toHaveLength(1);
    const [learnerResult] = result.results;
    expect(learnerResult!.status).toBe("exported");
    const surfaces = learnerResult!.documents.map((d) => d.meta.surface).sort();
    expect(surfaces).toEqual([
      "IDEA_EVENTS",
      "SERVICE_DELIVERY",
      "SERVICE_PRESCRIPTIONS",
      "STUDENT_IEP",
      "STUDENT_IEP",
      "STUDENT_IEP_GOALS",
    ]);
  });

  it("every run's capabilities report every surface ACTIVE now that IDEA_EVENTS/SERVICE_DELIVERY are sourced — no surface_unavailable_source findings", async () => {
    const result = await runEdFiSedmExport({
      tenantId: "tnt-1",
      targets: [{ learnerId: "lrn-1", planId: "plan-lrn-1" }],
      sourceClient: stubSourceClient(),
    });
    expect(result.capabilities.every((c) => c.status === "ACTIVE")).toBe(true);
    const unavailable = result.findings.filter((f) => f.kind === "surface_unavailable_source");
    expect(unavailable).toEqual([]);
  });

  it("a plan with no active version skips goals/services but still exports IDEA events and service deliveries (learner-scoped, not version-bound)", async () => {
    const sourceClient = stubSourceClient({
      getPlan: async () => ({ ok: true, data: planFor("lrn-2", { withActiveVersion: false }) as never }),
    });
    const result = await runEdFiSedmExport({
      tenantId: "tnt-1",
      targets: [{ learnerId: "lrn-2", planId: "plan-lrn-2" }],
      sourceClient,
    });
    const [learnerResult] = result.results;
    expect(learnerResult!.documents.map((d) => d.meta.surface).sort()).toEqual([
      "IDEA_EVENTS",
      "SERVICE_DELIVERY",
      "STUDENT_IEP",
      "STUDENT_IEP",
    ]);
    expect(learnerResult!.findings.some((f) => f.kind === "no_active_version")).toBe(true);
  });

  it("a failed IDEA-events read is a source_read_error finding, never a thrown exception, and does not block other surfaces", async () => {
    const sourceClient = stubSourceClient({
      getIdeaEvents: async () => ({ ok: false, status: 500, error: "iep-svc unavailable" }),
    });
    const result = await runEdFiSedmExport({
      tenantId: "tnt-1",
      targets: [{ learnerId: "lrn-1", planId: "plan-lrn-1" }],
      sourceClient,
    });
    const [learnerResult] = result.results;
    expect(learnerResult!.status).toBe("exported");
    expect(learnerResult!.documents.some((d) => d.meta.surface === "IDEA_EVENTS")).toBe(false);
    expect(learnerResult!.documents.some((d) => d.meta.surface === "SERVICE_DELIVERY")).toBe(true);
    expect(learnerResult!.findings).toContainEqual(
      expect.objectContaining({ kind: "source_read_error", surface: "IDEA_EVENTS" }),
    );
  });

  it("a failed service-deliveries read is a source_read_error finding, never a thrown exception, and does not block other surfaces", async () => {
    const sourceClient = stubSourceClient({
      getServiceDeliveries: async () => ({ ok: false, status: 500, error: "iep-svc unavailable" }),
    });
    const result = await runEdFiSedmExport({
      tenantId: "tnt-1",
      targets: [{ learnerId: "lrn-1", planId: "plan-lrn-1" }],
      sourceClient,
    });
    const [learnerResult] = result.results;
    expect(learnerResult!.status).toBe("exported");
    expect(learnerResult!.documents.some((d) => d.meta.surface === "SERVICE_DELIVERY")).toBe(false);
    expect(learnerResult!.documents.some((d) => d.meta.surface === "IDEA_EVENTS")).toBe(true);
    expect(learnerResult!.findings).toContainEqual(
      expect.objectContaining({ kind: "source_read_error", surface: "SERVICE_DELIVERY" }),
    );
  });

  it("a source read failure is a source_read_error finding, never a thrown exception", async () => {
    const sourceClient = stubSourceClient({
      getPlan: async () => ({ ok: false, status: 404, error: "not found" }),
    });
    const result = await runEdFiSedmExport({
      tenantId: "tnt-1",
      targets: [{ learnerId: "lrn-3", planId: "plan-missing" }],
      sourceClient,
    });
    const [learnerResult] = result.results;
    expect(learnerResult!.status).toBe("error");
    expect(learnerResult!.documents).toEqual([]);
    expect(learnerResult!.findings).toEqual([
      expect.objectContaining({ kind: "source_read_error" }),
    ]);
  });
});

describe("runEdFiSedmExport — checkpointing (resume-safe)", () => {
  beforeEach(() => {
    process.env[FLAG] = "true";
  });

  it("a resumed run skips learners already completed under the same runId", async () => {
    const checkpoint = new InMemoryEdFiSedmCheckpointStore();
    const runId = "run-1";
    const targets = [
      { learnerId: "lrn-1", planId: "plan-lrn-1" },
      { learnerId: "lrn-2", planId: "plan-lrn-2" },
    ];

    const first = await runEdFiSedmExport({
      tenantId: "tnt-1",
      targets: [targets[0]!],
      runId,
      checkpoint,
      sourceClient: stubSourceClient(),
    });
    expect(first.results[0]!.status).toBe("exported");

    let getPlanCalls = 0;
    const countingClient = stubSourceClient({
      getPlan: async (t, planId) => {
        getPlanCalls++;
        return stubSourceClient().getPlan(t, planId);
      },
    });
    const second = await runEdFiSedmExport({
      tenantId: "tnt-1",
      targets,
      runId,
      checkpoint,
      sourceClient: countingClient,
    });
    expect(second.results.map((r) => r.status)).toEqual(["skipped_checkpointed", "exported"]);
    // Only the NEW learner (lrn-2) triggered a real read.
    expect(getPlanCalls).toBe(1);
  });
});

describe("runEdFiSedmExport — receipt persistence", () => {
  beforeEach(() => {
    process.env[FLAG] = "true";
  });

  function fakeReceiptDb() {
    const connectionRows: Array<Record<string, unknown>> = [];
    const syncLogRows: Array<Record<string, unknown>> = [];
    const selectChain = {
      from: () => selectChain,
      where: () => selectChain,
      orderBy: () => selectChain,
      limit: async () => [] as unknown[],
    };
    return {
      connectionRows,
      syncLogRows,
      db: {
        select: () => selectChain,
        insert: (table: unknown) => ({
          values: (v: Record<string, unknown>) => {
            const isConnection = "connectorId" in v && "connectorType" in v;
            return {
              returning: async () => {
                if (isConnection) {
                  const row = { id: `conn-${connectionRows.length + 1}`, ...v };
                  connectionRows.push(row);
                  return [row];
                }
                const row = { id: `log-${syncLogRows.length + 1}`, ...v };
                syncLogRows.push(row);
                return [row];
              },
            };
          },
        }),
      },
    };
  }

  it("records one receipt per learner, stamped with the pinned mapping version and adapter identity", async () => {
    const { db, syncLogRows } = fakeReceiptDb();
    const result = await runEdFiSedmExport({
      tenantId: "tnt-1",
      targets: [{ learnerId: "lrn-1", planId: "plan-lrn-1" }],
      sourceClient: stubSourceClient(),
      receiptDb: db as never,
      triggeredBy: "admin-1",
    });

    expect(result.results[0]!.receipt).toBeDefined();
    expect(result.results[0]!.receipt?.mappingVersion).toBe("1.0.0");
    expect(result.results[0]!.receipt?.adapterIdentity).toBe("edfi-sedm/6.1/adapter@1.0.0");
    expect(syncLogRows).toHaveLength(1);
    expect(syncLogRows[0]!.syncType).toBe("edfi_sedm_export");
    expect((syncLogRows[0]!.details as Record<string, unknown>).mappingVersion).toBe("1.0.0");
    expect(syncLogRows[0]!.triggeredBy).toBe("admin-1");
  });
});
