// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const testState = vi.hoisted(() => ({
  results: [] as Array<Record<string, unknown>>,
}));
vi.mock("next-intl", () => ({ useTranslations: (ns = "") => {
  const t = (key: string) => `${ns}.${key}`;
  t.has = () => false;
  return t;
} }));
vi.mock("@/lib/api", () => ({ listCorrectionIncidents: vi.fn(), getCorrectionIncident: vi.fn() }));
vi.mock("@/lib/api/useResult", () => ({ useResult: () => testState.results.shift() }));

import { DistrictCorrections } from "./DistrictCorrections";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;

const incident = {
  id: "incident-1",
  incidentKey: "key-1",
  tenantId: "tenant-1",
  kind: "answer_key_error",
  status: "correcting",
  version: 2,
  affectedRef: { lessonId: "lesson-1" },
  servingWindow: { start: "2026-01-01", end: null },
  authoritativeRefs: [],
  reason: "source correction",
  openedBy: "operator-1",
  openedByRole: "PLATFORM_ADMIN",
  closedBy: null,
  closedAt: null,
  closureReason: null,
  adultExplanation: null,
  createdAt: "2026-10-01T00:00:00.000Z",
  updatedAt: "2026-10-02T00:00:00.000Z",
  source: { service: "learning-svc", contract: "product-success/f1@1" },
};

async function render(incidentId?: string) {
  await act(async () => {
    root.render(<DistrictCorrections incidentId={incidentId} />);
    await Promise.resolve();
  });
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  testState.results = [];
});

describe("district correction incident views", () => {
  it("renders the read-only incident list and its empty state", async () => {
    testState.results = [
      { status: "success", data: { incidents: [incident], asOf: "2026-10-02T00:00:00.000Z" }, reload: vi.fn() },
      { status: "loading", reload: vi.fn() },
    ];
    await render();
    expect(host.textContent).toContain("answer_key_error");
    expect(host.textContent).toContain("correcting");
    expect(host.textContent).toContain("admin.districtCorrections.managedByPlatform");
    expect(host.querySelectorAll("button")).toHaveLength(0);
  });

  it("renders impact, adjudication totals, and job status in the read-only detail", async () => {
    testState.results = [
      { status: "loading", reload: vi.fn() },
      {
        status: "success",
        data: {
          incident,
          impact: { reportId: "report-1", runNo: 1, coverage: { state: "partial" }, counts: { knownAffected: 4 }, scope: { lessonId: "lesson-1" }, asOf: "2026-10-02" },
          adjudications: { total: 5, delivered: 3 },
          jobs: [{ id: "job-1", incidentId: "incident-1", kind: "recompute", runNo: 1, status: "running", batchSize: 100, checkpoint: null, totals: null, attempts: 1, maxAttempts: 5, lastError: null, leaseOwner: null, leaseExpiresAt: null, startedAt: null, completedAt: null, updatedAt: "2026-10-02" }],
        },
        reload: vi.fn(),
      },
    ];
    await render("incident-1");
    expect(host.textContent).toContain("running");
    expect(host.textContent).toContain("knownAffected");
    expect(host.textContent).toContain("admin.districtCorrections.adjudications");
    expect(host.querySelectorAll("button")).toHaveLength(0);
  });
});
