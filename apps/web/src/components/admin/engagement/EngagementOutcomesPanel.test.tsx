// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../../../messages/en.json";

const mocks = vi.hoisted(() => ({
  getReport: vi.fn(),
  getOutcomes: vi.fn(),
}));

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (namespace?: string) => (key: string, values?: Record<string, unknown>) => {
      const raw = lookup(namespace ? `${namespace}.${key}` : key);
      if (typeof raw !== "string") throw new Error(`Missing translation: ${namespace}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(values?.[name] ?? `{${name}}`));
    },
  };
});
vi.mock("@/lib/api/engagement-report", () => ({
  getDistrictEngagementReport: mocks.getReport,
  getEngagementCohortOutcomes: mocks.getOutcomes,
}));

import { EngagementOutcomesPanel } from "./EngagementOutcomesPanel";

afterEach(() => cleanup());

const report = {
  tenantId: "tenant-a",
  dau: 5,
  wau: 12,
  mau: 25,
  xpDau: 1,
  xpWau: 4,
  xpMau: 8,
  enrolledLearners: null,
  cohortReturn30dPct: null,
  learningMinutes: 640,
  learningMinutesBasis: "completed lesson records",
  attendanceProxyPct: 72,
};

describe("EngagementOutcomesPanel", () => {
  beforeEach(() => {
    mocks.getReport.mockResolvedValue({ status: "success", data: report });
    mocks.getOutcomes.mockResolvedValue({
      status: "error",
      error: { code: "NOT_FOUND", message: "not available" },
    });
  });

  it("keeps activity separate from reward-only XP and renders null cohort values as Unknown", async () => {
    render(<EngagementOutcomesPanel />);

    expect(await screen.findByText("5")).toBeTruthy();
    expect(screen.getAllByText("Reward-only (XP) counts").length).toBeGreaterThan(0);
    expect(screen.getByText("XP daily count")).toBeTruthy();
    expect(screen.getByText("XP weekly count")).toBeTruthy();
    expect(screen.getByText("XP monthly count")).toBeTruthy();
    expect(screen.getByText("Enrolled learners: Unknown")).toBeTruthy();
    expect(screen.getByText("30-day return (full enrolled cohort)")).toBeTruthy();
    expect(screen.getByText("completed lesson records")).toBeTruthy();
    expect(screen.getByText("Attendance (proxy)")).toBeTruthy();
    expect(screen.getAllByText("Abandonment and intervention outcomes aren't available yet")).toHaveLength(1);
    expect(screen.queryByText(/active time/i)).toBeNull();
  });

  it("shows loading states while both reports are pending", () => {
    mocks.getReport.mockReturnValue(new Promise(() => {}));
    mocks.getOutcomes.mockReturnValue(new Promise(() => {}));
    render(<EngagementOutcomesPanel />);

    expect(screen.getByText("Loading engagement report…")).toBeTruthy();
    expect(screen.getByText("Loading engagement outcomes…")).toBeTruthy();
  });

  it("distinguishes forbidden report access from unavailable outcomes", async () => {
    mocks.getReport.mockResolvedValue({
      status: "error",
      error: { code: "FORBIDDEN", message: "forbidden" },
    });
    render(<EngagementOutcomesPanel />);

    expect(await screen.findByText("You don't have access to engagement reporting")).toBeTruthy();
    expect(screen.getByText("Abandonment and intervention outcomes aren't available yet")).toBeTruthy();
    expect(screen.queryByText("Engagement report isn't available right now")).toBeNull();
  });

  it("shows access-denied copy for forbidden cohort outcomes", async () => {
    mocks.getOutcomes.mockResolvedValue({
      status: "error",
      error: { code: "UNAUTHORIZED", message: "forbidden" },
    });
    render(<EngagementOutcomesPanel />);

    expect(await screen.findAllByText("You don't have access to engagement reporting")).toHaveLength(1);
    expect(screen.queryByText("Abandonment and intervention outcomes aren't available yet")).toBeNull();
  });

  it("renders reviewed intervention outcomes and both server-provided bases", async () => {
    mocks.getOutcomes.mockResolvedValue({
      status: "success",
      data: {
        contractVersion: "engagement-cohort-outcomes.v1",
        tenantId: "tenant-a",
        asOf: "2026-10-29T12:00:00.000Z",
        windowDays: 30,
        cohortSize: 8,
        abandonment: {
          startedRuns: 5,
          abandonedRuns: 2,
          abandonmentPct: 40,
          basis: "started runs without completion or return",
        },
        interventions: {
          reviewed: 3,
          outcomes: [
            { interventionType: "break", delivered: 4, returnedWithin7d: 2, returnPct: 50 },
            { interventionType: "support", delivered: 2, returnedWithin7d: 0, returnPct: null },
          ],
          basis: "reviewed interventions",
        },
      },
    });
    render(<EngagementOutcomesPanel />);

    expect(await screen.findByText("Abandoned: 2 / 5 · 40%")).toBeTruthy();
    expect(screen.getByText("Reviewed interventions: 3")).toBeTruthy();
    expect(screen.getByText("break: delivered 4; returned within 7 days 2; return rate 50%")).toBeTruthy();
    expect(screen.getByText("support: delivered 2; returned within 7 days 0; return rate Unknown")).toBeTruthy();
    expect(screen.getByText("Basis: started runs without completion or return")).toBeTruthy();
    expect(screen.getByText("Basis: reviewed interventions")).toBeTruthy();
  });
});

describe("EngagementOutcomesPanel per-section outcome states", () => {
  const base = {
    contractVersion: "engagement-cohort-outcomes.v1",
    tenantId: "tenant-a",
    asOf: "2026-10-30T12:00:00.000Z",
    windowDays: 30,
    cohortSize: 40,
  };
  beforeEach(() => {
    mocks.getReport.mockResolvedValue({ status: "success", data: report });
  });

  it("renders measured abandonment beside a not-measured intervention section, with server context", async () => {
    mocks.getOutcomes.mockResolvedValue({
      status: "success",
      data: { ...base, abandonment: { startedRuns: 10, abandonedRuns: 3, abandonmentPct: 30, basis: "persisted runs" }, interventions: { status: "not_measured" } },
    });
    render(<EngagementOutcomesPanel />);
    expect(await screen.findByText(/Abandoned: 3 \/ 10/)).toBeTruthy();
    expect(screen.getByText(enMessages.redteamD03Engagement.interventionsNotMeasured)).toBeTruthy();
    expect(screen.queryByText(enMessages.redteamD03Engagement.outcomesUnavailable)).toBeNull();
    expect(screen.queryByText(enMessages.redteamD03Engagement.abandonmentNotMeasured)).toBeNull();
    expect(screen.getByTestId("engagement-outcomes-context").textContent).toMatch(/30 days.*cohort size 40/);
  });

  it("renders each not-measured section on its own and an unknown cohort size as Unknown", async () => {
    mocks.getOutcomes.mockResolvedValue({
      status: "success",
      data: { ...base, cohortSize: null, abandonment: { status: "not_measured" }, interventions: { status: "not_measured" } },
    });
    render(<EngagementOutcomesPanel />);
    expect(await screen.findByText(enMessages.redteamD03Engagement.abandonmentNotMeasured)).toBeTruthy();
    expect(screen.getByText(enMessages.redteamD03Engagement.interventionsNotMeasured)).toBeTruthy();
    expect(screen.getByTestId("engagement-outcomes-context").textContent).toContain("cohort size Unknown");
  });

  it.each(["SVC_401", "SVC_403"])("treats transport %s as an access denial", async (code) => {
    mocks.getOutcomes.mockResolvedValue({ status: "error", error: { code, message: "denied" } });
    render(<EngagementOutcomesPanel />);
    await screen.findByText("5");
    expect(screen.getAllByText(enMessages.redteamD03Engagement.unauthorized).length).toBe(1);
    expect(screen.queryByText(enMessages.redteamD03Engagement.outcomesUnavailable)).toBeNull();
  });

  it.each([
    ["SVC_404", "outcomesUnavailable"],
    ["SVC_503", "outcomesTemporarilyUnavailable"],
    ["SERVICE_UNAVAILABLE", "outcomesTemporarilyUnavailable"],
  ] as const)("distinguishes %s as %s", async (code, key) => {
    mocks.getOutcomes.mockResolvedValue({ status: "error", error: { code, message: "x" } });
    render(<EngagementOutcomesPanel />);
    expect(await screen.findByText(enMessages.redteamD03Engagement[key])).toBeTruthy();
  });
});
