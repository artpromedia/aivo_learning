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
