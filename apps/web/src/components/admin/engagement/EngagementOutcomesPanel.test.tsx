// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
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
    mocks.getReport.mockResolvedValue(report);
    mocks.getOutcomes.mockResolvedValue({
      status: "error",
      error: { code: "NOT_FOUND", message: "not available" },
    });
  });

  it("keeps activity separate from reward-only XP and renders null cohort values as Unknown", async () => {
    render(<EngagementOutcomesPanel />);

    expect(await screen.findByText("5")).toBeTruthy();
    expect(screen.getAllByText("Reward-only (XP) counts").length).toBeGreaterThan(0);
    expect(screen.getByText("XP DAU")).toBeTruthy();
    expect(screen.getByText("Enrolled learners: Unknown")).toBeTruthy();
    expect(screen.getByText("30-day return (full enrolled cohort)")).toBeTruthy();
    expect(screen.getByText("completed lesson records")).toBeTruthy();
    expect(screen.getByText("Attendance (proxy)")).toBeTruthy();
    expect(screen.getAllByText("Abandonment and intervention outcomes aren't available yet").length).toBeGreaterThan(0);
    expect(screen.queryByText(/active time/i)).toBeNull();
  });
});
