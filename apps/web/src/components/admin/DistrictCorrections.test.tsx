// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const testState = vi.hoisted(() => ({
  results: [] as Array<Record<string, unknown>>,
  listIncidents: vi.fn(),
  getIncident: vi.fn(),
  dateTime: vi.fn((date: Date, options: Intl.DateTimeFormatOptions) =>
    `${date.toISOString()} [${options.dateStyle},${options.timeStyle}]`,
  ),
}));

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: (ns = "") => {
    const messages: Record<string, string> = {
      "admin.districtCorrections.title": "Content corrections",
      "admin.districtCorrections.managedByPlatform": "The platform content team manages corrections.",
      "admin.districtCorrections.loading": "Loading incidents",
      "admin.districtCorrections.empty": "No correction incidents are available.",
      "admin.districtCorrections.notFound": "This incident is not available.",
      "admin.districtCorrections.unavailable": "Corrections are unavailable.",
      "admin.districtCorrections.forbidden": "Not available",
      "admin.districtCorrections.retry": "Try again",
      "admin.districtCorrections.back": "Back to incidents",
      "admin.districtCorrections.status": "Status",
      "admin.districtCorrections.scope": "Scope",
      "admin.districtCorrections.reason": "Reason",
      "admin.districtCorrections.servingWindow": "Serving window",
      "admin.districtCorrections.impact": "Impact",
      "admin.districtCorrections.coverage": "Coverage",
      "admin.districtCorrections.adjudications": "Adjudications",
      "admin.districtCorrections.noImpact": "No impact report is available yet.",
      "admin.districtCorrections.jobs": "Jobs",
      "admin.districtCorrections.noJobs": "No jobs are available.",
      "admin.districtCorrections.other": "Other",
      "admin.districtCorrections.labels.incidentKind.content_version": "Content version",
      "admin.districtCorrections.labels.incidentKind.generated_script": "Generated lesson script",
      "admin.districtCorrections.labels.incidentKind.rubric_version": "Rubric version",
      "admin.districtCorrections.labels.incidentKind.scorer_version": "Scorer version",
      "admin.districtCorrections.labels.incidentStatus.identified": "Identified",
      "admin.districtCorrections.labels.incidentStatus.impact_previewed": "Impact previewed",
      "admin.districtCorrections.labels.incidentStatus.quarantined": "Quarantined",
      "admin.districtCorrections.labels.incidentStatus.correcting": "Correcting",
      "admin.districtCorrections.labels.incidentStatus.recomputing": "Recomputing",
      "admin.districtCorrections.labels.incidentStatus.reconciling": "Reconciling",
      "admin.districtCorrections.labels.incidentStatus.closed": "Closed",
      "admin.districtCorrections.labels.incidentStatus.cancelled": "Cancelled",
      "admin.districtCorrections.labels.jobKind.impact_scan": "Impact scan",
      "admin.districtCorrections.labels.jobKind.quarantine_fanout": "Quarantine distribution",
      "admin.districtCorrections.labels.jobKind.recompute": "Recompute",
      "admin.districtCorrections.labels.jobKind.reconcile": "Reconcile",
      "admin.districtCorrections.labels.jobStatus.pending": "Pending",
      "admin.districtCorrections.labels.jobStatus.running": "Running",
      "admin.districtCorrections.labels.jobStatus.completed": "Completed",
      "admin.districtCorrections.labels.jobStatus.failed": "Failed",
      "admin.districtCorrections.labels.jobStatus.dead_letter": "Dead letter",
      "admin.districtCorrections.labels.impactCount.knownAffected": "Known affected",
      "admin.districtCorrections.labels.impactCount.uncertainLineage": "Uncertain lineage",
      "admin.districtCorrections.labels.impactCount.alreadyCorrected": "Already corrected",
      "admin.districtCorrections.labels.impactCount.unaffected": "Unaffected",
      "admin.districtCorrections.labels.impactCount.learners": "Learners",
      "admin.districtCorrections.labels.impactCount.tenants": "Tenants",
      "admin.districtCorrections.labels.coverage.complete": "Complete",
      "admin.districtCorrections.labels.coverage.partial": "Partial",
    };
    const t = (key: string, values?: Record<string, unknown>) => {
      if (key === "adjudications") return `Adjudications: ${values?.total} total · ${values?.delivered} delivered`;
      return messages[`${ns}.${key}`] ?? `${ns}.${key}`;
    };
    t.has = () => false;
    return t;
  },
  useFormatter: () => ({ dateTime: testState.dateTime }),
}));
vi.mock("@/lib/api", () => ({
  listCorrectionIncidents: testState.listIncidents,
  getCorrectionIncident: testState.getIncident,
}));
vi.mock("@/lib/api/useResult", () => ({
  useResult: (fetcher: () => unknown) => {
    void fetcher();
    return testState.results.shift() ?? { status: "loading", reload: vi.fn() };
  },
}));

import { DistrictCorrectionDetail, DistrictCorrectionsList } from "./DistrictCorrections";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

const incident = {
  id: "incident-1",
  incidentKey: "key-1",
  tenantId: "tenant-1",
  kind: "content_version",
  status: "correcting",
  version: 2,
  affectedRef: { contentVersion: "cv1:abc", itemIds: ["item-1"] },
  servingWindow: { start: "2026-01-01T00:00:00.000Z", end: null },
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

function detailData(incidentData = incident, overrides: Record<string, unknown> = {}) {
  return {
    incident: incidentData,
    impact: {
      reportId: "report-1",
      runNo: 1,
      coverage: "partial",
      counts: {
        knownAffected: 4,
        uncertainLineage: 1,
        alreadyCorrected: 2,
        unaffected: 3,
        learners: 5,
        tenants: 1,
      },
      scope: {
        kind: "content_version",
        affectedRef: { contentVersion: "cv1:abc", itemIds: ["item-1"] },
        window: { start: "2026-01-01T00:00:00.000Z", end: "2026-10-01T00:00:00.000Z" },
        tenantId: "tenant-1",
        sources: [],
        truncated: [],
      },
      asOf: "2026-10-02T00:00:00.000Z",
      ...overrides,
    },
    adjudications: { total: 5, delivered: 3 },
    jobs: [{
      id: "job-1",
      incidentId: "incident-1",
      kind: "recompute",
      runNo: 1,
      status: "running",
      batchSize: 100,
      checkpoint: null,
      totals: null,
      attempts: 1,
      maxAttempts: 5,
      lastError: null,
      leaseOwner: null,
      leaseExpiresAt: null,
      startedAt: null,
      completedAt: null,
      updatedAt: "2026-10-02T00:00:00.000Z",
    }],
  };
}

async function render(element: React.ReactNode) {
  await act(async () => {
    root.render(element);
    await Promise.resolve();
  });
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  testState.results = [];
  vi.clearAllMocks();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("district correction incident views", () => {
  it("renders localized labels and a readable scope in the list", async () => {
    testState.results = [{
      status: "success",
      data: { incidents: [incident], asOf: "2026-10-02T00:00:00.000Z" },
      reload: vi.fn(),
    }];

    await render(<DistrictCorrectionsList />);

    expect(host.textContent).toContain("Content version");
    expect(host.textContent).toContain("Correcting");
    expect(host.textContent).toContain("Content version: cv1:abc");
    expect(host.textContent).not.toContain("content_version");
    expect(host.textContent).not.toContain("correcting");
    expect(testState.dateTime).toHaveBeenCalledWith(
      new Date("2026-10-01T00:00:00.000Z"),
      { dateStyle: "medium", timeStyle: "short" },
    );
  });

  it("renders impact count labels, coverage, adjudications, and job labels in detail", async () => {
    testState.results = [{
      status: "success",
      data: detailData(),
      reload: vi.fn(),
    }];

    await render(<DistrictCorrectionDetail incidentId="incident-1" />);

    expect(host.textContent).toContain("Running");
    expect(host.textContent).toContain("Known affected");
    expect(host.textContent).toContain("Uncertain lineage");
    expect(host.textContent).toContain("Already corrected");
    expect(host.textContent).toContain("Unaffected");
    expect(host.textContent).toContain("Learners");
    expect(host.textContent).toContain("Tenants");
    expect(host.textContent).toContain("Partial");
    expect(host.textContent).toContain("Adjudications: 5 total · 3 delivered");
    expect(host.textContent).not.toContain("knownAffected");
    expect(host.textContent).not.toContain('"partial"');
    expect(testState.dateTime).toHaveBeenCalledWith(
      new Date("2026-01-01T00:00:00.000Z"),
      { dateStyle: "medium", timeStyle: "short" },
    );
  });

  it("uses the generic Other label for unknown enum and count values", async () => {
    const unknownIncident = { ...incident, kind: "future_kind", status: "future_status" };
    const data = detailData(unknownIncident, {
      coverage: "future_coverage",
      counts: { future_count: 7 },
      scope: { kind: "future_kind", affectedRef: { unknownRef: "raw-scope" } },
    });
    data.jobs[0].kind = "future_job";
    data.jobs[0].status = "future_job_status";
    testState.results = [{ status: "success", data, reload: vi.fn() }];

    await render(<DistrictCorrectionDetail incidentId="incident-1" />);

    expect(host.textContent).toContain("Other");
    expect(host.textContent).not.toContain("future_kind");
    expect(host.textContent).not.toContain("future_status");
    expect(host.textContent).not.toContain("future_job");
    expect(host.textContent).not.toContain("future_count");
    expect(host.textContent).not.toContain("raw-scope");
    expect(host.textContent).toContain("—");
  });

  it("does not fetch the incident list from the detail view", async () => {
    testState.results = [{ status: "success", data: detailData(), reload: vi.fn() }];

    await render(<DistrictCorrectionDetail incidentId="incident-1" />);

    expect(testState.getIncident).toHaveBeenCalledTimes(1);
    expect(testState.listIncidents).not.toHaveBeenCalled();
  });

  it("uses the same styled status card for forbidden list and detail states", async () => {
    testState.results = [{ status: "error", error: { code: "SVC_403" }, reload: vi.fn() }];
    await render(<DistrictCorrectionsList />);
    const listStatus = host.querySelector('[role="status"]');
    expect(listStatus?.textContent).toBe("Not available");

    testState.results = [{ status: "error", error: { code: "SVC_403" }, reload: vi.fn() }];
    await render(<DistrictCorrectionDetail incidentId="incident-1" />);
    const detailStatus = host.querySelector('[role="status"]');
    expect(detailStatus?.textContent).toBe("Not available");
    expect(detailStatus?.className).toBe(listStatus?.className);
  });
});
