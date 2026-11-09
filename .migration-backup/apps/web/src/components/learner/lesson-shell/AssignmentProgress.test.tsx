// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import { AssignmentProgress } from "./AssignmentProgress";
import { AssignmentChangedBanner, assignmentEntryError } from "./AssignmentChangedBanner";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

let r: IntlRender | null = null;
afterEach(() => {
  r?.unmount();
  r = null;
});

describe("AssignmentProgress", () => {
  it("renders both rows when both parts are present", async () => {
    r = await renderWithIntl(
      <AssignmentProgress progress={{ warmup: { skill: "number sense", state: "in_progress" }, assignment: { answered: 2, total: 5 } }} />,
    );
    expect(r.container.querySelector('[data-testid="assignment-progress-warmup"]')!.textContent).toContain("number sense");
    const count = r.container.querySelector('[data-testid="assignment-progress-count"]')!.textContent!;
    expect(count).toContain("2");
    expect(count).toContain("5");
  });

  it("hides each row when its part is null; renders nothing when both null", async () => {
    r = await renderWithIntl(
      <AssignmentProgress progress={{ warmup: null, assignment: { answered: 0, total: 3 } }} />,
    );
    expect(r.container.querySelector('[data-testid="assignment-progress-warmup"]')).toBeNull();
    expect(r.container.querySelector('[data-testid="assignment-progress-count"]')).toBeTruthy();
    const r2 = await renderWithIntl(<AssignmentProgress progress={null} />);
    expect(r2.container.querySelector('[data-testid="assignment-progress"]')).toBeNull();
    r2.unmount();
  });
});

describe("assignmentEntryError", () => {
  it("extracts assignment_changed with currentVersion from details", () => {
    expect(assignmentEntryError({ code: "assignment_changed", currentVersion: 3 })).toEqual({ code: "assignment_changed", currentVersion: 3 });
    expect(assignmentEntryError({ error: { code: "assignment_changed", currentVersion: 4 } })).toEqual({ code: "assignment_changed", currentVersion: 4 });
  });
  it("extracts assignment_withdrawn; returns null for unrelated codes", () => {
    expect(assignmentEntryError({ code: "assignment_withdrawn" })).toEqual({ code: "assignment_withdrawn", currentVersion: undefined });
    expect(assignmentEntryError({ code: "objective_unconfirmed" })).toBeNull();
    expect(assignmentEntryError(null)).toBeNull();
  });
});

describe("AssignmentChangedBanner", () => {
  it("shows restart on assignment_changed with currentVersion", async () => {
    r = await renderWithIntl(
      <AssignmentChangedBanner error={{ code: "assignment_changed", currentVersion: 3 }} tutorSlug="nova" assignmentId="a1" />,
    );
    expect(r.container.querySelector('[data-testid="assignment-changed-restart"]')).toBeTruthy();
  });
  it("withdrawn shows the removed copy and no restart", async () => {
    r = await renderWithIntl(
      <AssignmentChangedBanner error={{ code: "assignment_withdrawn" }} tutorSlug="nova" assignmentId="a1" />,
    );
    expect(r.container.querySelector('[data-testid="assignment-changed-restart"]')).toBeNull();
    expect(r.container.querySelector('[role="alert"]')!.textContent).toContain("removed");
  });
});
