// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../../messages/en.json";
import type {
  CorrectionDetail,
  CorrectionJob,
} from "@/lib/platform-api/corrections";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const api = vi.hoisted(() => ({
  detail: vi.fn(),
  records: vi.fn(),
  receipts: vi.fn(),
  preview: vi.fn(),
  job: vi.fn(),
  quarantine: vi.fn(),
  adjudicate: vi.fn(),
  startJob: vi.fn(),
  runJob: vi.fn(),
  close: vi.fn(),
  cancel: vi.fn(),
}));

vi.mock("@/lib/platform-api/corrections", () => ({
  getCorrectionDetail: api.detail,
  getImpactRecords: api.records,
  getCorrectionReceipts: api.receipts,
  previewCorrectionImpact: api.preview,
  getCorrectionJob: api.job,
  quarantineCorrectionIncident: api.quarantine,
  recordCorrectionAdjudications: api.adjudicate,
  startCorrectionJob: api.startJob,
  runCorrectionJob: api.runJob,
  closeCorrectionIncident: api.close,
  cancelCorrectionIncident: api.cancel,
}));

import { CorrectionDetailClient } from "../CorrectionDetailClient";

const incident = {
  id: "6120b211-a110-40aa-bc85-7c6047bb7c0e",
  incidentKey: "fraction-key-correction",
  tenantId: null,
  kind: "content_version",
  status: "impact_previewed",
  version: 4,
  affectedRef: {},
  servingWindow: { start: "2026-09-01T00:00:00.000Z", end: null },
  authoritativeRefs: { correctedKeys: { "check-1": "b" } },
  reason: "Incorrect answer key",
  openedBy: "operator",
  openedByRole: "PLATFORM_ADMIN",
  closedBy: null,
  closedAt: null,
  closureReason: null,
  adultExplanation: null,
  createdAt: "2026-10-16T00:00:00.000Z",
  updatedAt: "2026-10-16T00:00:00.000Z",
  source: { service: "learning-svc", contract: "product-success/f1@1" },
} as const;

const job: CorrectionJob = {
  id: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
  incidentId: incident.id,
  kind: "recompute",
  runNo: 1,
  status: "failed",
  batchSize: 50,
  checkpoint: { lastLearnerId: "learner-1" },
  totals: { processed: 3, recomputed: 2, failed: 1 },
  attempts: 5,
  maxAttempts: 5,
  lastError: "one record needs retry",
  leaseOwner: null,
  leaseExpiresAt: null,
  startedAt: "2026-10-16T00:00:00.000Z",
  completedAt: null,
  updatedAt: "2026-10-16T00:01:00.000Z",
};

function detail(overrides: Partial<CorrectionDetail> = {}): CorrectionDetail {
  return {
    incident: { ...incident },
    impact: {
      reportId: "report-1",
      runNo: 1,
      coverage: "complete",
      counts: {
        knownAffected: 3,
        uncertainLineage: 1,
        alreadyCorrected: 0,
        unaffected: 2,
        learners: 2,
        tenants: 1,
      },
      scope: {
        kind: "content_version",
        window: { start: "2026-09-01T00:00:00.000Z", end: null },
        tenantId: null,
        sources: [],
        truncated: [],
      },
      asOf: "2026-10-16T00:00:00.000Z",
    },
    adjudications: { total: 0, delivered: 0 },
    jobs: [],
    ...overrides,
  };
}

let container: HTMLDivElement;
let root: Root;

async function renderClient(
  data = detail(),
  canManage = true,
  reviewTotal = 0,
) {
  api.detail.mockResolvedValue({ status: "success", data });
  api.records.mockResolvedValue({
    status: "success",
    data: { reportId: "report-1", coverage: "complete", total: 0, records: [] },
  });
  api.receipts.mockImplementation(async (_id: string, outcome?: string) => ({
    status: "success",
    data: {
      total: outcome === "review_required" ? reviewTotal : 0,
      receipts: [],
    },
  }));
  await act(async () => {
    root.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}><CorrectionDetailClient incidentId={incident.id} canManage={canManage} /></NextIntlClientProvider>,
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  api.preview.mockResolvedValue({
    status: "success",
    data: { incident: { ...incident, version: 5 } },
  });
  api.job.mockResolvedValue({ status: "success", data: { job } });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("CorrectionDetailClient", () => {
  it("shows a stale-version conflict and reloads only after an explicit request", async () => {
    await renderClient();
    api.preview.mockResolvedValue({
      status: "error",
      error: "stale",
      code: "STALE_VERSION",
    });
    const preview = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Run preview"),
    )!;
    await act(async () => {
      preview.click();
      await Promise.resolve();
    });
    expect(api.preview).not.toHaveBeenCalled();
    const apply = [...container.querySelectorAll('[role="dialog"] button')].find((button) => button.textContent?.includes("Impact preview")) as HTMLButtonElement;
    await act(async () => { apply.click(); await Promise.resolve(); });
    expect(container.textContent).toContain(
      "This incident changed after it was loaded",
    );
    const reload = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Reload latest"),
    )!;
    const readsBefore = api.detail.mock.calls.length;
    expect(container.textContent).not.toContain("Run preview");
    await act(async () => {
      reload.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(api.detail).toHaveBeenCalledTimes(readsBefore + 1);
  });

  it("warns when the server reports partial impact coverage", async () => {
    const partial = detail({
      impact: { ...detail().impact!, coverage: "partial" },
    });
    await renderClient(partial);
    expect(container.textContent).toContain("Coverage is partial");
  });

  it("does not turn an unavailable impact-record source into an empty result", async () => {
    api.records.mockResolvedValueOnce({ status: "error", error: "HTTP_503" });
    await renderClient();
    expect(container.textContent).toContain(messages.paA.batchFive.reason);
    expect(container.textContent).not.toContain("No impact records for this classification.");
  });

  it("does not turn an unavailable receipt source into an empty result", async () => {
    api.receipts.mockResolvedValueOnce({ status: "error", error: "HTTP_503" });
    await renderClient();
    expect(container.textContent).toContain(messages.paA.batchFive.reason);
    expect(container.textContent).not.toContain("No receipts match this outcome.");
  });

  it("cancels a scoped preview confirmation without sending the mutation", async () => {
    await renderClient();
    const preview = [...container.querySelectorAll("button")].find((button) => button.textContent?.includes("Run preview"))!;
    await act(async () => preview.click());
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain(incident.id);
    expect(api.preview).not.toHaveBeenCalled();
    const cancel = [...container.querySelectorAll('[role="dialog"] button')].find((button) => button.textContent?.trim() === messages.confirmDialog.cancel) as HTMLButtonElement;
    await act(async () => cancel.click());
    expect(api.preview).not.toHaveBeenCalled();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  it("renders the review acknowledgement only when filtered receipts report review-required records", async () => {
    const data = detail({ incident: { ...incident, status: "reconciling" } });
    await renderClient(data, true, 0);
    expect(
      container.querySelector('[name="acknowledgeReviewRequired"]'),
    ).toBeNull();
    await act(async () => root.unmount());
    root = createRoot(container);
    await renderClient(data, true, 2);
    expect(
      container.querySelector('[name="acknowledgeReviewRequired"]'),
    ).not.toBeNull();
  });

  it("does not expose mutation controls to a read-only operator", async () => {
    await renderClient(detail(), false);
    expect(container.textContent).not.toContain("Run preview");
    expect(container.textContent).not.toContain("Quarantine");
    expect(container.textContent).not.toContain("Start recompute");
    expect(container.textContent).not.toContain("Cancel incident");
  });

  it("shows job progress, partial failures, and a resume action", async () => {
    const data = detail({
      incident: { ...incident, status: "recomputing" },
      jobs: [job],
    });
    await renderClient(data);
    expect(container.textContent).toContain("Processed 3");
    expect(container.textContent).toContain("Partial failure");
    expect(container.textContent).toContain("Resume failed records");
  });
});
