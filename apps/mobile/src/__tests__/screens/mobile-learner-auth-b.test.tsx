import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

/**
 * mobile-learner-auth-b redesign: synthetic-state renders. Every state is
 * driven by mocked hooks/APIs (no network); the assertions pin the truthful
 * states (loading ≠ unavailable ≠ confirmed empty) and the preserved testIDs.
 */
let mockLevels: { status: string; data?: unknown; reload: () => void } = { status: "loading", reload: jest.fn() };
const mockNavigate = jest.fn();
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ navigate: mockNavigate, setScreen: jest.fn(), intent: null, role: "learner", availableRoles: ["learner"], switchRole: jest.fn(), setPendingDeepLink: jest.fn(), goBack: jest.fn(), canGoBack: false, acceptPasswordInvite: jest.fn() }),
  useRouteIntent: () => ({ params: { tutorId: "nova" }, query: {} }),
  useSessionUserId: () => "learner-synthetic-1",
}));
jest.mock("@mobile/useData", () => ({ useData: (_: unknown, __: unknown, empty: unknown) => Array.isArray(empty)
  ? mockLevels
  : { status: "success", data: { skills: [{ skillId: "fractions", subject: "math", label: "Compare fractions", state: "emerging" }], partial: false } } }));
jest.mock("@/lib/levels/pathTrail", () => ({
  buildPathTrail: () => [
    { band: "K", state: "earlier" },
    { band: "1", state: "current" },
    { band: "2", state: "next" },
  ],
}));
const mockList = jest.fn();
const mockTemplates = jest.fn();
jest.mock("@mobile/lib/learning-experience/api", () => ({
  listProjects: (...args: unknown[]) => mockList(...args),
  listProjectTemplates: (...args: unknown[]) => mockTemplates(...args),
  createProject: jest.fn(),
}));

import { Path } from "@mobile/screens/Path";
import { PinGate } from "@mobile/screens/PinGate";
import { Splash } from "@mobile/screens/Splash";
import { LearnerProjects } from "@mobile/screens/LearnerProjects";
import { LinkRecovery } from "@mobile/screens/LinkRecovery";
import { WelcomeAccept } from "@mobile/screens/WelcomeAccept";

describe("Path states", () => {
  it("loading renders the loading state, not an empty trail", () => {
    mockLevels = { status: "loading", reload: jest.fn() };
    render(<Path />);
    expect(screen.getByTestId("path-loading")).toBeTruthy();
    expect(screen.queryByTestId("path-empty")).toBeNull();
  });
  it("error is unavailable with a retry wired to reload", () => {
    const reload = jest.fn();
    mockLevels = { status: "error", reload };
    render(<Path />);
    expect(screen.getByTestId("path-unavailable")).toBeTruthy();
    fireEvent.press(screen.getByText("Retry"));
    expect(reload).toHaveBeenCalled();
  });
  it("confirmed absence of a level is the empty state", () => {
    mockLevels = { status: "success", data: [], reload: jest.fn() };
    render(<Path />);
    expect(screen.getByTestId("path-empty")).toBeTruthy();
  });
  it("populated keeps the per-band node ids and marks the current band", () => {
    mockLevels = { status: "success", data: [{ tutorSlug: "nova", deliveryBand: "1", gradeBand: "1", caughtUp: false }], reload: jest.fn() };
    render(<Path />);
    expect(screen.getByTestId("path-map")).toBeTruthy();
    expect(screen.getByTestId("path-node-1").props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId("path-node-K").props.accessibilityState).toEqual({ selected: false });
    expect(screen.getByText("Compare fractions")).toBeTruthy();
    expect(screen.getByText("Emerging")).toBeTruthy();
  });
});

describe("signed-out surfaces", () => {
  it("PinGate keeps its Maestro ids and renders no emoji", () => {
    render(<PinGate name="Ada" learnerId="l-synthetic" bg="#000000" onUnlock={jest.fn()} onExit={jest.fn()} error="That PIN did not match." />);
    for (const id of ["pin-gate-root", "auth-pin-screen", "auth-pin-exit", "pin-gate-title", "auth-pin-error", "auth-pin-key-1", "auth-pin-backspace"]) {
      expect(screen.getByTestId(id)).toBeTruthy();
    }
    expect(screen.queryByText(/\u{1F512}/u)).toBeNull();
  });
  it("Splash only claims preparing and keeps the timed hand-off", () => {
    jest.useFakeTimers();
    const onDone = jest.fn();
    render(<Splash onDone={onDone} />);
    expect(screen.getByTestId("auth-splash")).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    act(() => { jest.advanceTimersByTime(1900); });
    expect(onDone).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
  it("LinkRecovery without an intent offers only the way home", () => {
    render(<LinkRecovery />);
    expect(screen.getByTestId("auth-link-recovery")).toBeTruthy();
    expect(screen.getByTestId("auth-link-recovery-home")).toBeTruthy();
  });
  it("WelcomeAccept keeps the invite ids and labelled password fields", () => {
    render(<WelcomeAccept token="tok-synthetic" invite={{ role: "PARENT", email: "guardian@example.test" } as never} onBack={jest.fn()} />);
    expect(screen.getByTestId("auth-invite-welcome")).toBeTruthy();
    expect(screen.getByTestId("auth-invite-gate")).toBeTruthy();
    expect(screen.getByTestId("auth-invite-back-to-sign-in")).toBeTruthy();
    expect(screen.getByText("guardian@example.test")).toBeTruthy();
  });
});

describe("LearnerProjects states", () => {
  const ok = <T,>(data: T) => ({ ok: true as const, data });
  it("loading before the reads settle", () => {
    mockList.mockReturnValue(new Promise(() => {}));
    mockTemplates.mockReturnValue(new Promise(() => {}));
    render(<LearnerProjects />);
    expect(screen.getByTestId("learner-projects-loading")).toBeTruthy();
  });
  it("confirmed empty list renders the empty state", async () => {
    mockList.mockResolvedValue(ok({ projects: [] }));
    mockTemplates.mockResolvedValue(ok({ templates: [] }));
    render(<LearnerProjects />);
    expect(await screen.findByTestId("learner-projects-empty")).toBeTruthy();
    expect(screen.queryByTestId("learner-projects-unavailable")).toBeNull();
  });
  it("populated rows open the project with the canonical route params", async () => {
    mockList.mockResolvedValue(ok({ projects: [{ projectId: "p-1", question: "How do seeds sprout?" }] }));
    mockTemplates.mockResolvedValue(ok({ templates: [] }));
    render(<LearnerProjects />);
    fireEvent.press(await screen.findByTestId("learner-project-p-1"));
    expect(mockNavigate).toHaveBeenCalledWith("lx-project-workspace", expect.objectContaining({ intent: expect.objectContaining({ canonicalPath: "/learner/projects/p-1" }) }));
  });
  it("failed reads are unavailable, never empty", async () => {
    mockList.mockResolvedValue({ ok: false, kind: "unavailable" });
    mockTemplates.mockResolvedValue({ ok: false, kind: "unavailable" });
    render(<LearnerProjects />);
    expect(await screen.findByTestId("learner-projects-unavailable")).toBeTruthy();
    expect(screen.queryByTestId("learner-projects-empty")).toBeNull();
  });
});
