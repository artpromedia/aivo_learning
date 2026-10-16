import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ get: vi.fn(), mutate: vi.fn() }));
vi.mock("../client", () => ({ bffGet: calls.get, bffMutate: calls.mutate }));

import {
  cancelCorrectionIncident,
  closeCorrectionIncident,
  getCorrectionDetail,
  getCorrectionIncidents,
  getCorrectionJob,
  getCorrectionReceipts,
  getImpactRecords,
  previewCorrectionImpact,
  quarantineCorrectionIncident,
  recordCorrectionAdjudications,
  runCorrectionJob,
  startCorrectionJob,
} from "../corrections";

describe("correction API helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses the learning BFF routes and typed fixture fallback for reads", async () => {
    calls.get.mockResolvedValue({ status: "success", data: {} });
    await getCorrectionIncidents();
    expect(calls.get.mock.calls[0][0]).toBe(
      "learning/api/learning/corrections/incidents",
    );
    expect(typeof calls.get.mock.calls[0][1]).toBe("function");

    await getCorrectionDetail("id/with space");
    expect(calls.get.mock.calls[1][0]).toBe(
      "learning/api/learning/corrections/incidents/id%2Fwith%20space",
    );
    await getImpactRecords("abc", "uncertain_lineage");
    expect(calls.get.mock.calls[2][0]).toContain(
      "/impact-records?limit=100&offset=0&classification=uncertain_lineage",
    );
    expect(calls.get.mock.calls[2][1]().total).toBe(0);
    await getCorrectionReceipts("abc", "review_required");
    expect(calls.get.mock.calls[3][0]).toContain(
      "/receipts?limit=100&offset=0&outcome=review_required",
    );
    expect(calls.get.mock.calls[3][1]().total).toBe(0);
    await getCorrectionJob("job/1");
    expect(calls.get.mock.calls[4][0]).toBe(
      "learning/api/learning/corrections/jobs/job%2F1",
    );
  });

  it("sends each incident mutation with the most recently read expectedVersion", async () => {
    calls.mutate.mockResolvedValue({ status: "success", data: {} });
    await previewCorrectionImpact("incident-1", 4);
    expect(calls.mutate).toHaveBeenLastCalledWith(
      "POST",
      "learning/api/learning/corrections/incidents/incident-1/impact-preview",
      { expectedVersion: 4 },
    );

    await quarantineCorrectionIncident("incident-1", {
      expectedVersion: 5,
      reason: "verified",
      savedWorkPolicy: "keep_saved_work",
    });
    expect(calls.mutate).toHaveBeenLastCalledWith(
      "POST",
      "learning/api/learning/corrections/incidents/incident-1/quarantine",
      expect.objectContaining({ expectedVersion: 5 }),
    );

    await recordCorrectionAdjudications("incident-1", {
      expectedVersion: 6,
      adjudications: [],
    });
    expect(calls.mutate).toHaveBeenLastCalledWith(
      "POST",
      "learning/api/learning/corrections/incidents/incident-1/adjudications",
      expect.objectContaining({ expectedVersion: 6 }),
    );

    await startCorrectionJob("incident-1", "recompute", 7);
    expect(calls.mutate).toHaveBeenLastCalledWith(
      "POST",
      "learning/api/learning/corrections/incidents/incident-1/recompute",
      { expectedVersion: 7 },
    );

    await closeCorrectionIncident("incident-1", {
      expectedVersion: 8,
      closureReason: "complete",
    });
    expect(calls.mutate).toHaveBeenLastCalledWith(
      "POST",
      "learning/api/learning/corrections/incidents/incident-1/close",
      expect.objectContaining({ expectedVersion: 8 }),
    );

    await cancelCorrectionIncident("incident-1", {
      expectedVersion: 9,
      reason: "withdrawn",
    });
    expect(calls.mutate).toHaveBeenLastCalledWith(
      "POST",
      "learning/api/learning/corrections/incidents/incident-1/cancel",
      expect.objectContaining({ expectedVersion: 9 }),
    );
  });

  it("uses the job-run route without inventing an incident version or idempotency header", async () => {
    calls.mutate.mockResolvedValue({ status: "success", data: {} });
    await runCorrectionJob("job-1", true);
    expect(calls.mutate).toHaveBeenCalledWith(
      "POST",
      "learning/api/learning/corrections/jobs/job-1/run",
      { replayDeadLetter: true },
    );
  });
});
