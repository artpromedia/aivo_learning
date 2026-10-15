// @vitest-environment jsdom
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

const listMock = vi.fn();
vi.mock("@/lib/api/lesson-shell", () => ({
  listLearnerAssignments: (...a: unknown[]) => listMock(...a),
}));

import { AssignedToYou, assignmentTutorSlug } from "./AssignedToYou";

const base = {
  id: "a1",
  title: "Fractions set",
  subject: "math",
  version: 2,
  dueAt: "2026-01-20T17:00:00Z",
  dueTz: "America/New_York",
  withdrawnAt: null,
  objectiveSnapshot: { tutorSlug: "nova" },
  learnerIds: ["l1"],
};

let r: IntlRender | null = null;
const flush = () => new Promise((res) => setTimeout(res, 0));

afterEach(() => {
  r?.unmount();
  r = null;
});
beforeEach(() => {
  push.mockReset();
  listMock.mockReset();
});

describe("AssignedToYou", () => {
  it("renders active card with teacher name + due date, Start deep-links with version", async () => {
    listMock.mockResolvedValue({ status: "success", data: [{ ...base, status: "active", teacher: { id: "t1", displayName: "Ms Rivera" } }] });
    r = await renderWithIntl(<AssignedToYou learnerId="l1" />);
    await vi.waitFor(() => {
      expect(r!.container.querySelector('[data-testid="assignment-card-a1"]')).toBeTruthy();
    });
    expect(r.container.textContent).toContain("Ms Rivera");
    expect(r.container.textContent).toContain("Due");
    (r.container.querySelector('[data-testid="assignment-start-a1"]') as HTMLButtonElement).click();
    expect(push).toHaveBeenCalledWith(
      "/learner/stage/nova?mode=homework&assignmentId=a1&assignmentVersion=2",
    );
  });

  it("withdrawn card is read-only with 'nothing due', no start button", async () => {
    listMock.mockResolvedValue({ status: "success", data: [{ ...base, status: "withdrawn", withdrawnAt: "2026-01-10T00:00:00Z" }] });
    r = await renderWithIntl(<AssignedToYou learnerId="l1" />);
    await vi.waitFor(() => {
      expect(r!.container.querySelector('[data-testid="assignment-card-a1"]')).toBeTruthy();
    });
    expect(r.container.querySelector('[data-testid="assignment-start-a1"]')).toBeNull();
    expect(r.container.textContent).toContain("Nothing due");
  });

  it("empty list renders nothing", async () => {
    listMock.mockResolvedValue({ status: "success", data: [] });
    r = await renderWithIntl(<AssignedToYou learnerId="l1" />);
    await flush();
    expect(r.container.querySelector('[data-testid="assigned-to-you"]')).toBeNull();
  });

  it("assignmentTutorSlug falls back to nova when snapshot lacks one", () => {
    expect(assignmentTutorSlug({ ...base, status: "active", objectiveSnapshot: null } as never)).toBe("nova");
    expect(assignmentTutorSlug(base as never)).toBe("nova");
  });
});
