// @vitest-environment jsdom

import * as React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import { SchoolLearnerDirectory } from "./SchoolLearnerDirectory";
import { listSchoolLearners, readSchoolLearnerPlan, type SchoolLearnerListRow } from "@/lib/api/school-learners";

const { schoolLearners, dataGrid, statePanels } = messages.admin;
const directoryMessages = { admin: { schoolLearners, dataGrid, statePanels } };

const { searchParams, replace } = vi.hoisted(() => ({ searchParams: new URLSearchParams(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => searchParams,
}));
vi.mock("@/components/admin/SavedViewsMenu", () => ({ SavedViewsMenu: () => null }));
vi.mock("@/lib/api/school-learners", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/api/school-learners")>(),
  listSchoolLearners: vi.fn(),
  readSchoolLearnerPlan: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const learner = (id: string, name: string): SchoolLearnerListRow => ({
  id, name, schoolId: "campus", gradeLevel: "7", enrollment: null, baseline: "complete",
});

function renderDirectory(rows: SchoolLearnerListRow[]) {
  vi.mocked(listSchoolLearners).mockResolvedValue({
    status: "success",
    data: {
      rows, total: rows.length, asOf: "2026-11-27T12:00:00Z", serverSearched: true,
      missingSources: [], hiddenColumns: [], page: 1, pageCount: 1,
    },
  });
  render(<NextIntlClientProvider locale="en" messages={directoryMessages} timeZone="UTC">
    <SchoolLearnerDirectory schoolId="campus" role="school_admin" />
  </NextIntlClientProvider>);
}

function planFor(name: string) {
  const row = screen.getAllByRole("row").find(candidate => within(candidate).queryByText(name, { exact: true }));
  if (!row) throw new Error(`Missing directory row for ${name}`);
  return within(row).getByTestId("school-learner-plan");
}

describe("school learner directory coverage", () => {
  it("shows the assigned contract tier, warns on an explicit seat refusal, and keeps unknown coverage honest", async () => {
    vi.mocked(readSchoolLearnerPlan)
      .mockResolvedValueOnce({ planId: "enterprise", seatAssigned: true })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    renderDirectory([
      learner("assigned", "Assigned learner"),
      { ...learner("unassigned", "Unassigned learner"), seat: { assigned: false, planId: null } },
      learner("unknown", "Unknown learner"),
    ]);
    await screen.findByRole("columnheader", { name: "Learning plan" });
    expect(await screen.findAllByText("Contract plan · Enterprise")).toHaveLength(2);
    expect(planFor("Assigned learner").getAttribute("data-contract-seat")).toBe("assigned");
    expect(planFor("Assigned learner").getAttribute("data-plan-id")).toBe("enterprise");
    expect(within(planFor("Unassigned learner")).getByText("No active contract seat")).toBeTruthy();
    expect(within(planFor("Unassigned learner")).getByText("Plan unavailable")).toBeTruthy();
    expect(within(planFor("Unknown learner")).getByText("Plan unavailable")).toBeTruthy();
    expect(within(planFor("Unknown learner")).queryByTestId("school-learner-seat-warning")).toBeNull();
    expect(screen.queryByText("Free", { exact: true })).toBeNull();
  });

  it("shows an explicit seat plan on both grid and cards without a redundant billing read", async () => {
    renderDirectory([{ ...learner("assigned", "Assigned learner"), seat: { assigned: true, planId: "premium" } }]);
    expect(await screen.findAllByText("Contract plan · Premium tier")).toHaveLength(2);
    expect(readSchoolLearnerPlan).not.toHaveBeenCalled();
  });
});
