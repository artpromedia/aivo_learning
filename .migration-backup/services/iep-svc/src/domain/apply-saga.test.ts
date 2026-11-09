import { describe, expect, it } from "vitest";
import {
  runApplySaga,
  SAGA_STEPS,
  type SagaDeps,
  type SagaRecord,
  type SagaStep,
  type StepExecutor,
} from "./apply-saga.js";

function freshSaga(): SagaRecord {
  return { id: "saga-1", recommendationId: "rec-1", decisionId: "dec-1", state: "running", journal: [] };
}

function deps(overrides: Partial<Record<SagaStep, Partial<StepExecutor>>> = {}): {
  deps: SagaDeps;
  ran: SagaStep[];
  compensated: SagaStep[];
} {
  const ran: SagaStep[] = [];
  const compensated: SagaStep[] = [];
  const executors = Object.fromEntries(
    SAGA_STEPS.map((step) => [
      step,
      {
        async run() {
          ran.push(step);
          if (step === "create_amendment") {
            return { outcome: "done" as const, resultingVersionId: "v-new" };
          }
          if (step === "signature_wait") return { outcome: "skipped" as const, detail: "minor change" };
          return { outcome: "done" as const };
        },
        async compensate() {
          compensated.push(step);
        },
        ...overrides[step],
      },
    ]),
  ) as Record<SagaStep, StepExecutor>;
  let tick = 0;
  return {
    deps: {
      executors,
      async saveJournal() {},
      now: () => new Date(1700000000000 + tick++ * 1000).toISOString(),
    },
    ran,
    compensated,
  };
}

describe("runApplySaga", () => {
  it("completes all steps in order and records the amendment version", async () => {
    const { deps: d, ran } = deps();
    const saga = await runApplySaga(d, freshSaga());
    expect(saga.state).toBe("completed");
    expect(saga.resultingVersionId).toBe("v-new");
    expect(ran).toEqual([...SAGA_STEPS]);
  });

  it("pauses at signature_wait and resumes from it without re-running earlier steps", async () => {
    const first = deps({
      signature_wait: {
        async run() {
          return { outcome: "waiting" as const };
        },
      },
    });
    const paused = await runApplySaga(first.deps, freshSaga());
    expect(paused.state).toBe("waiting_signatures");
    const completedBefore = paused.journal.filter((j) => j.status === "completed").length;
    expect(completedBefore).toBe(3); // staleness, snapshot, amendment

    const second = deps();
    const resumed = await runApplySaga(second.deps, paused);
    expect(resumed.state).toBe("completed");
    // Earlier steps were journaled and must not re-execute.
    expect(second.ran).toEqual([
      "signature_wait",
      "project_tables",
      "rebuild_read_models",
      "publish_events",
      "notify",
    ]);
  });

  it("compensates completed steps in reverse order on failure and voids the saga", async () => {
    const { deps: d, compensated } = deps({
      project_tables: {
        async run() {
          throw new Error("projection conflict");
        },
      },
    });
    const saga = await runApplySaga(d, freshSaga());
    expect(saga.state).toBe("voided");
    // signature_wait was skipped, so it never compensates.
    expect(compensated).toEqual(["create_amendment", "before_snapshot", "staleness_check"]);
    expect(saga.journal.some((j) => j.step === "project_tables" && j.status === "failed")).toBe(true);
  });

  it("a compensation failure leaves the saga failed for operator replay — never silent", async () => {
    const { deps: d } = deps({
      publish_events: {
        async run() {
          throw new Error("bus down");
        },
      },
      before_snapshot: {
        async compensate() {
          throw new Error("snapshot store unreachable");
        },
      },
    });
    const saga = await runApplySaga(d, freshSaga());
    expect(saga.state).toBe("failed");
    expect(
      saga.journal.some((j) => j.status === "failed" && j.detail?.includes("compensation failed")),
    ).toBe(true);
  });

  it("staleness failure compensates nothing (nothing completed yet)", async () => {
    const { deps: d, compensated } = deps({
      staleness_check: {
        async run() {
          throw new Error("base version superseded");
        },
      },
    });
    const saga = await runApplySaga(d, freshSaga());
    expect(saga.state).toBe("voided");
    expect(compensated).toEqual([]);
  });
});
