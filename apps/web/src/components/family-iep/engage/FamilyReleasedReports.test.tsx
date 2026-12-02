/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FamilyReleasedReports } from "./FamilyReleasedReports";

const canonical = vi.hoisted(() => ({
  listFamilyProgressReports: vi.fn(),
  getFamilyProgressReport: vi.fn(),
  acknowledgeFamilyProgressReport: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string, values?: Record<string, unknown>) =>
    `${namespace}.${key}${values ? `:${Object.values(values).join(",")}` : ""}`,
}));
vi.mock("next/link", () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }));
vi.mock("@/lib/api/iepCanonical", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/iepCanonical")>()),
  ...canonical,
}));

const R = "familyIep.engage.reports";
const ok = <T,>(data: T) => ({ status: "success" as const, data });
const report = (over: Record<string, unknown> = {}) => ({
  id: "report-1",
  periodLabel: "Fall 2026",
  releasedAt: "2026-11-01T15:00:00.000Z",
  deliveryState: "delivered",
  contentHash: "hash-v1",
  viewedAt: null,
  acknowledgedAt: null,
  goalCount: 3,
  ...over,
});

describe("FamilyReleasedReports", () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    for (const fn of Object.values(canonical)) fn.mockReset();
    canonical.listFamilyProgressReports.mockResolvedValue(ok({ reports: [report()] }));
  });

  it("lists released reports for this learner with a download from the canonical proxy", async () => {
    render(<FamilyReleasedReports learnerId="learner-1" />);
    expect(await screen.findByRole("heading", { name: "Fall 2026" })).toBeTruthy();
    expect(canonical.listFamilyProgressReports).toHaveBeenCalledWith("learner-1");
    const link = screen.getByRole("link", { name: /familyIep\.engage\.reports\.download/ }) as HTMLAnchorElement;
    expect(link.getAttribute("href")).toContain("/api/iep-canonical/progress-reports/report-1/download");
    expect(link.hasAttribute("download")).toBe(true);
    expect(screen.getByText(`${R}.receiptNote`)).toBeTruthy();
  });

  it("View report calls getFamilyProgressReport, renders preview, and displays viewedAt separately from acknowledgedAt", async () => {
    canonical.getFamilyProgressReport.mockResolvedValue(
      ok({
        id: "report-1",
        reportingPeriod: { start: "2026-10-01", end: "2026-10-31", label: "Fall 2026" },
        services: [{ serviceType: "speech", deliveredMinutes: 45 }],
        releasedAt: "2026-11-01T15:00:00.000Z",
        contentHash: "hash-v1",
        viewedAt: "2026-11-02T09:15:00.000Z",
        acknowledgedAt: null,
        summary: "Steady gains in oral reading fluency.",
        goals: [
          { goalId: "g1", domain: "reading", statement: "Read an adapted passage aloud", progress: "on track", narrative: "The team reviewed three recent samples.", snapshotAsOf: "2026-10-30T00:00:00.000Z" },
        ],
      }),
    );
    canonical.listFamilyProgressReports
      .mockResolvedValueOnce(ok({ reports: [report()] }))
      .mockResolvedValue(ok({ reports: [report({ viewedAt: "2026-11-02T09:15:00.000Z", acknowledgedAt: null })] }));

    render(<FamilyReleasedReports learnerId="learner-1" />);
    fireEvent.click(await screen.findByRole("button", { name: /^familyIep\.engage\.reports\.view\b/ }));

    expect(canonical.getFamilyProgressReport).toHaveBeenCalledWith("report-1");
    expect(await screen.findByText("Steady gains in oral reading fluency.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Read an adapted passage aloud" })).toBeTruthy();
    expect(screen.getByText("The team reviewed three recent samples.")).toBeTruthy();
    expect(screen.getByText(`${R}.serviceMinutes:speech,45`)).toBeTruthy();
    // The S12 staging journey reads the delivered minutes from this hook, so
    // it does not depend on the translated sentence.
    expect(
      document.querySelector('[data-testid="report-service-minutes"][data-delivered-minutes="45"]')?.textContent,
    ).toBe(`${R}.serviceMinutes:speech,45`);
    expect(document.querySelector('[data-viewed-report="report-1"]')).toBeTruthy();
    // Separate viewed receipt shown, while acknowledge button remains independent (not acknowledged yet).
    await waitFor(() => expect(document.querySelector("[data-viewed]")).toBeTruthy());
    expect(document.querySelector("[data-acknowledged]")).toBeNull();
    expect(screen.getByRole("button", { name: new RegExp(`${R}.acknowledge`) })).toBeTruthy();
  });

  it("resets viewed report preview when learnerId switches", async () => {
    canonical.getFamilyProgressReport.mockResolvedValue(
      ok({
        id: "report-1",
        periodLabel: "Fall 2026",
        releasedAt: "2026-11-01T15:00:00.000Z",
        contentHash: "hash-v1",
        viewedAt: "2026-11-02T09:15:00.000Z",
        summary: "Learner 1 confidential summary",
      }),
    );
    const view = render(<FamilyReleasedReports learnerId="learner-1" />);
    fireEvent.click(await screen.findByRole("button", { name: /^familyIep\.engage\.reports\.view\b/ }));
    expect(await screen.findByText("Learner 1 confidential summary")).toBeTruthy();

    canonical.listFamilyProgressReports.mockResolvedValue(ok({ reports: [] }));
    view.rerender(<FamilyReleasedReports learnerId="learner-2" />);
    await waitFor(() => expect(document.querySelector("[data-viewed-report]")).toBeNull());
    expect(screen.queryByText("Learner 1 confidential summary")).toBeNull();
  });

  it("says so when nothing has been released, without implying a report exists", async () => {
    canonical.listFamilyProgressReports.mockResolvedValue(ok({ reports: [] }));
    render(<FamilyReleasedReports learnerId="learner-1" />);
    expect(await screen.findByText(`${R}.emptyTitle`)).toBeTruthy();
    expect(screen.queryByRole("button", { name: new RegExp(`${R}.acknowledge`) })).toBeNull();
  });

  it("acknowledges the exact content it listed, then shows the receipt the service returned on re-read", async () => {
    canonical.acknowledgeFamilyProgressReport.mockResolvedValue(ok({ id: "report-1", acknowledgedAt: "2026-11-02T10:00:00.000Z", contentHash: "hash-v1", idempotent: false }));
    canonical.listFamilyProgressReports.mockResolvedValueOnce(ok({ reports: [report()] })).mockResolvedValue(ok({ reports: [report({ acknowledgedAt: "2026-11-02T10:00:00.000Z" })] }));
    render(<FamilyReleasedReports learnerId="learner-1" />);
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(`${R}.acknowledge`) }));

    expect((await screen.findByRole("status")).textContent).toBe(`${R}.acknowledged`);
    const [reportId, input] = canonical.acknowledgeFamilyProgressReport.mock.calls[0]!;
    expect(reportId).toBe("report-1");
    expect(input.contentHash).toBe("hash-v1");
    expect(input.clientRequestId).toMatch(/^pr-ack-/);
    await waitFor(() => expect(document.querySelector("[data-acknowledged]")).toBeTruthy());
    expect(screen.queryByRole("button", { name: new RegExp(`${R}.acknowledge`) })).toBeNull();
  });

  it("does not acknowledge an older copy: a corrected report is re-read and offered again", async () => {
    canonical.acknowledgeFamilyProgressReport.mockResolvedValue({ status: "error", error: { code: "content_hash_mismatch", message: "changed" } });
    canonical.listFamilyProgressReports.mockResolvedValueOnce(ok({ reports: [report()] })).mockResolvedValue(ok({ reports: [report({ contentHash: "hash-v2" })] }));
    render(<FamilyReleasedReports learnerId="learner-1" />);
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(`${R}.acknowledge`) }));
    expect((await screen.findByRole("alert")).textContent).toBe(`${R}.reportChanged`);
    await waitFor(() => expect(canonical.listFamilyProgressReports).toHaveBeenCalledTimes(2));
    expect(document.querySelector("[data-acknowledged]")).toBeNull();

    canonical.acknowledgeFamilyProgressReport.mockResolvedValue(ok({ id: "report-1", acknowledgedAt: "2026-11-02T10:00:00.000Z", contentHash: "hash-v2", idempotent: false }));
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(`${R}.acknowledge`) }));
    await waitFor(() => expect(canonical.acknowledgeFamilyProgressReport).toHaveBeenCalledTimes(2));
    expect(canonical.acknowledgeFamilyProgressReport.mock.calls[1]![1].contentHash).toBe("hash-v2");
    // A different content is a different receipt, never a replay of the first key.
    expect(canonical.acknowledgeFamilyProgressReport.mock.calls[1]![1].clientRequestId).not.toBe(canonical.acknowledgeFamilyProgressReport.mock.calls[0]![1].clientRequestId);
  });

  it("a failed acknowledgement claims nothing and retries as the same receipt", async () => {
    canonical.acknowledgeFamilyProgressReport.mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "offline" } }).mockResolvedValueOnce(ok({ id: "report-1", acknowledgedAt: "2026-11-02T10:00:00.000Z", contentHash: "hash-v1", idempotent: false }));
    render(<FamilyReleasedReports learnerId="learner-1" />);
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(`${R}.acknowledge`) }));
    expect((await screen.findByRole("alert")).textContent).toBe(`${R}.notRecorded`);
    expect(document.querySelector("[data-acknowledged]")).toBeNull();
    expect(canonical.listFamilyProgressReports).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: new RegExp(`${R}.acknowledge`) }));
    await waitFor(() => expect(canonical.acknowledgeFamilyProgressReport).toHaveBeenCalledTimes(2));
    const keys = canonical.acknowledgeFamilyProgressReport.mock.calls.map((call) => call[1].clientRequestId);
    expect(keys[0]).toBe(keys[1]);
  });

  it("shows not-enabled, 403 denied, 401 session expired, and 503 unavailable states distinctly", async () => {
    canonical.listFamilyProgressReports.mockResolvedValue({ status: "error", error: { code: "IEP_CANONICAL_NOT_ENABLED", message: "not enabled" } });
    const first = render(<FamilyReleasedReports learnerId="learner-1" />);
    await waitFor(() => expect(first.container.textContent).not.toContain("familyIep.engage.common.loading"));
    expect(screen.queryByRole("heading", { name: "Fall 2026" })).toBeNull();
    expect(screen.queryByText(`${R}.emptyTitle`)).toBeNull(); // not "no reports": the record is not served at all
    cleanup();

    canonical.listFamilyProgressReports.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    render(<FamilyReleasedReports learnerId="learner-1" />);
    expect(await screen.findByText(`${R}.deniedTitle`)).toBeTruthy();
    cleanup();

    canonical.listFamilyProgressReports.mockResolvedValue({ status: "error", error: { code: "SVC_401", message: "Unauthorized" } });
    render(<FamilyReleasedReports learnerId="learner-1" />);
    expect(await screen.findByText(/Your session has expired/i)).toBeTruthy();
    cleanup();

    canonical.listFamilyProgressReports.mockResolvedValue({ status: "error", error: { code: "SVC_503", message: "Down" } });
    render(<FamilyReleasedReports learnerId="learner-1" />);
    expect(await screen.findByText(/Service temporarily unavailable/i)).toBeTruthy();
  });
});
