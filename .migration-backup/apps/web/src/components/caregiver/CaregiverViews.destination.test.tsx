/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CaregiverAssignmentsView, CaregiverSessionsView } from "./CaregiverViews";

const mocks = vi.hoisted(() => ({
  scope: {
    status: "ready",
    learners: [
      { learnerId: "learner-a", relationship: "caregiver", status: "ACCEPTED" },
      { learnerId: "learner-b", relationship: "caregiver", status: "ACCEPTED" },
    ],
    activeLearner: { learnerId: "learner-a", relationship: "caregiver", status: "ACCEPTED" },
    activeLearnerId: "learner-a",
    setActiveLearnerId: vi.fn(),
    effective: null,
    invitingParentName: "Parent",
    nameFor: (learnerId: string) => learnerId === "learner-b" ? "Learner B" : "Learner A",
    suspended: false,
    revoked: false,
    has: vi.fn(() => true),
    reload: vi.fn(),
    endedGrants: [],
  },
  search: "learner=learner-b&assignment=assignment-b",
  pathname: "/caregiver/assignments",
  replace: vi.fn(),
  listHomework: vi.fn(),
  listSessions: vi.fn(),
  getEffectivePermissions: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(mocks.search),
  usePathname: () => mocks.pathname,
  useRouter: () => ({ replace: (...args: unknown[]) => mocks.replace(...args) }),
}));

vi.mock("next/link", () => ({ default: ({ href, children }: any) => <a href={href}>{children}</a> }));
vi.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string, values?: Record<string, unknown>) =>
    `${namespace}.${key}${values ? ` ${Object.values(values).join(" ")}` : ""}`,
}));
vi.mock("@/lib/api", () => ({
  listHomework: (...args: unknown[]) => mocks.listHomework(...args),
  listSessions: (...args: unknown[]) => mocks.listSessions(...args),
}));
vi.mock("@/lib/api/wire/access", () => ({
  getEffectivePermissions: (...args: unknown[]) => mocks.getEffectivePermissions(...args),
}));
vi.mock("./CaregiverScope", async () => {
  const React = await import("react");
  return {
    useCaregiverScope: () => {
      const [, rerender] = React.useReducer((count: number) => count + 1, 0);
      return {
        ...mocks.scope,
        setActiveLearnerId: (learnerId: string) => {
          mocks.scope.setActiveLearnerId(learnerId);
          rerender();
        },
      };
    },
  };
});
vi.mock("./CaregiverAccessBanner", () => ({ CaregiverAccessBanner: () => null }));
vi.mock("./LearnerSwitcher", () => ({
  LearnerSwitcher: ({ onSelect }: { onSelect?: (id: string) => void }) => (
    <button type="button" onClick={() => onSelect?.("learner-b")}>Switch to B</button>
  ),
}));
vi.mock("@/components/parent/views/LessonShellSummaryCard", () => ({ LessonShellSummariesSection: () => null }));

describe("caregiver exact destinations", () => {
  beforeEach(() => {
    mocks.search = "learner=learner-b&assignment=assignment-b";
    mocks.pathname = "/caregiver/assignments";
    mocks.replace.mockReset();
    mocks.scope.activeLearnerId = "learner-a";
    mocks.scope.activeLearner = { learnerId: "learner-a", relationship: "caregiver", status: "ACCEPTED" };
    mocks.scope.setActiveLearnerId.mockReset().mockImplementation((learnerId: string) => {
      mocks.scope.activeLearnerId = learnerId;
      mocks.scope.activeLearner = { learnerId, relationship: "caregiver", status: "ACCEPTED" };
    });
    mocks.listHomework.mockReset().mockImplementation((learnerId: string) => Promise.resolve({
      status: "success",
      data: learnerId === "learner-a"
        ? [{ id: "assignment-a", title: "Assignment A" }]
        : [{ id: "assignment-b", title: "Assignment B" }],
    }));
    mocks.listSessions.mockReset().mockImplementation((learnerId: string) => Promise.resolve({
      status: "success",
      data: learnerId === "learner-a"
        ? [{ id: "session-a", title: "Session A" }]
        : [{ id: "session-b", title: "Session B" }],
    }));
    mocks.getEffectivePermissions.mockReset().mockResolvedValue({
      grants: [{ status: "ACCEPTED", permissions: ["caregiver.assignments.view", "caregiver.schedule.view"] }],
    });
  });

  afterEach(() => cleanup());

  it("reads and selects the requested learner's exact assignment", async () => {
    render(<CaregiverAssignmentsView />);
    expect(await screen.findByText("Assignment B")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "caregiver.assignments.title · Learner B" })).toBeTruthy();
    expect(screen.queryByText("Assignment A")).toBeNull();
    expect(mocks.listHomework).toHaveBeenCalledWith("learner-b");
    expect(mocks.getEffectivePermissions).toHaveBeenCalledWith("learner-b");
    expect(mocks.scope.setActiveLearnerId).toHaveBeenCalledWith("learner-b");
  });

  it("applies learner A once, then clears the exact assignment when the user selects B", async () => {
    mocks.search = "learner=learner-a&assignment=assignment-a";
    mocks.scope.activeLearnerId = "learner-b";
    mocks.scope.activeLearner = { learnerId: "learner-b", relationship: "caregiver", status: "ACCEPTED" };
    render(<CaregiverAssignmentsView />);

    expect(await screen.findByText("Assignment A")).toBeTruthy();
    expect(mocks.scope.setActiveLearnerId).toHaveBeenCalledWith("learner-a");

    fireEvent.click(screen.getByRole("button", { name: "Switch to B" }));

    expect(await screen.findByText("Assignment B")).toBeTruthy();
    expect(screen.queryByText("Assignment A")).toBeNull();
    expect(mocks.scope.activeLearnerId).toBe("learner-b");
    expect(mocks.replace).toHaveBeenCalledWith("/caregiver/assignments", { scroll: false });
  });

  it("shows named recovery when requested learner selection has no effect", async () => {
    mocks.search = "learner=learner-a&assignment=assignment-a";
    mocks.scope.activeLearnerId = "learner-b";
    mocks.scope.activeLearner = { learnerId: "learner-b", relationship: "caregiver", status: "ACCEPTED" };
    mocks.scope.setActiveLearnerId.mockImplementation(() => {});
    render(<CaregiverAssignmentsView />);
    expect(await screen.findByText("common.states.notFoundTitle")).toBeTruthy();
    expect(mocks.listHomework).not.toHaveBeenCalled();
  });

  it("reads and selects the requested learner's exact session", async () => {
    mocks.search = "learner=learner-b&session=session-b";
    render(<CaregiverSessionsView />);
    expect(await screen.findByText("Session B")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "caregiver.sessions.title · Learner B" })).toBeTruthy();
    expect(screen.queryByText("Session A")).toBeNull();
    expect(mocks.listSessions).toHaveBeenCalledWith("learner-b");
    expect(mocks.getEffectivePermissions).toHaveBeenCalledWith("learner-b");
    expect(mocks.scope.setActiveLearnerId).toHaveBeenCalledWith("learner-b");
  });

  it("shows named recovery and performs no read for an ungranted learner", async () => {
    mocks.search = "learner=learner-c&assignment=assignment-c";
    render(<CaregiverAssignmentsView />);
    expect(await screen.findByText("common.states.notFoundTitle")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Switch to B" })).toBeTruthy();
    await waitFor(() => expect(mocks.listHomework).not.toHaveBeenCalled());
    expect(mocks.getEffectivePermissions).not.toHaveBeenCalled();
  });

  it("shows retryable read failure before exact-session not-found", async () => {
    mocks.search = "learner=learner-b&session=missing-session";
    mocks.listSessions.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE" } });
    render(<CaregiverSessionsView />);

    expect(await screen.findByText("caregiver.sessions.errorTitle")).toBeTruthy();
    expect(screen.queryByText("common.states.notFoundTitle")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "common.actions.tryAgain" }));
    await waitFor(() => expect(mocks.listSessions).toHaveBeenCalledTimes(2));
  });
});
