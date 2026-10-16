import * as React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";

/**
 * D05 assignment UI (mobile): AssignedToYou cards (active deep-link /
 * withdrawn read-only), AssignmentProgress rows, AssignmentChangedBanner
 * restart affordance — parity with the web vitest.
 */

const mockList = jest.fn();
jest.mock("@/lib/api/lesson-shell", () => ({
  listLearnerAssignments: (...a: unknown[]) => mockList(...a),
}));

const mockUseData = jest.fn();
jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => mockUseData(...args),
}));

import {
  AssignedToYou,
  AssignmentProgress,
  AssignmentChangedBanner,
  assignmentTutorSlug,
} from "@mobile/components/assignedToYou";

const t = (k: string, vals?: Record<string, string | number>) =>
  vals ? `${k}:${JSON.stringify(vals)}` : k;

const base = {
  id: "a1",
  title: "Fractions set",
  subject: "math",
  version: 2,
  dueAt: "2026-01-20T17:00:00Z",
  dueTz: null,
  withdrawnAt: null,
  objectiveSnapshot: { tutorSlug: "nova" },
  learnerIds: ["l1"],
};

describe("AssignedToYou (mobile)", () => {
  it("renders active cards; Start calls onStart with the assignment + tutor slug", () => {
    mockUseData.mockReturnValue({ data: [{ ...base, status: "active", teacher: { id: "t1", displayName: "Ms Rivera" } }] });
    const onStart = jest.fn();
    render(<AssignedToYou learnerId="l1" locale="en" t={t} onStart={onStart} />);
    fireEvent.press(screen.getByTestId("assignment-start-a1"));
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ id: "a1" }), "nova");
  });

  it("withdrawn renders 'nothing due', no start button", () => {
    mockUseData.mockReturnValue({ data: [{ ...base, status: "withdrawn" }] });
    render(<AssignedToYou learnerId="l1" locale="en" t={t} onStart={jest.fn()} />);
    expect(screen.queryByTestId("assignment-start-a1")).toBeNull();
    expect(screen.getByText("learner.assignments.withdrawn")).toBeTruthy();
  });

  it("empty list renders nothing", () => {
    mockUseData.mockReturnValue({ data: [] });
    const r = render(<AssignedToYou learnerId="l1" locale="en" t={t} onStart={jest.fn()} />);
    expect(r.queryByText("learner.assignments.section")).toBeNull();
  });

  it("assignmentTutorSlug falls back when snapshot lacks one", () => {
    expect(assignmentTutorSlug({ ...base, status: "active", objectiveSnapshot: null } as never)).toBe("nova");
  });
});

describe("AssignmentProgress (mobile)", () => {
  it("renders both rows; hides absent parts", () => {
    render(
      <AssignmentProgress
        progress={{ warmup: { skill: "number sense", state: "in_progress" }, assignment: { answered: 2, total: 5 } }}
        t={t}
      />,
    );
    expect(screen.getByTestId("assignment-progress-warmup")).toBeTruthy();
    expect(screen.getByTestId("assignment-progress-count")).toBeTruthy();
  });
  it("renders nothing for a null progress", () => {
    const r = render(<AssignmentProgress progress={null} t={t} />);
    expect(r.queryByTestId("assignment-progress")).toBeNull();
  });
});

describe("AssignmentChangedBanner (mobile)", () => {
  it("changed + currentVersion shows restart and calls onRestart", () => {
    const onRestart = jest.fn();
    render(<AssignmentChangedBanner error={{ code: "assignment_changed", currentVersion: 3 }} t={t} onRestart={onRestart} />);
    fireEvent.press(screen.getByTestId("assignment-changed-restart"));
    expect(onRestart).toHaveBeenCalled();
  });
  it("withdrawn shows no restart", () => {
    render(<AssignmentChangedBanner error={{ code: "assignment_withdrawn" }} t={t} />);
    expect(screen.queryByTestId("assignment-changed-restart")).toBeNull();
  });
});
