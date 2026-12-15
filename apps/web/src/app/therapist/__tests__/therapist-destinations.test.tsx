/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TherapistGoalsPage from "../goals/page";
import TherapistSessionsPage from "../sessions/page";
import TherapistNotesPage from "../notes/page";
import TherapistAccessPage from "../access/page";

const mocks = vi.hoisted(() => ({
  search: "learner=learner-b&goal=goal-b",
  replace: vi.fn(),
  listCaseload: vi.fn(),
  listTherapyGoals: vi.fn(),
  listTherapySessions: vi.fn(),
  listSessionNotes: vi.fn(),
  saveSessionNote: vi.fn(),
  contributeToIep: vi.fn(),
  getEffectivePermissions: vi.fn(),
  listAccessibleLearners: vi.fn(),
  listMyInvitations: vi.fn(),
  acceptInvitation: vi.fn(),
  declineInvitation: vi.fn(),
  toast: vi.fn(),
  scope: {
    status: "ready",
    learners: [{ learnerId: "learner-a" }, { learnerId: "learner-b" }],
    activeLearnerId: "learner-a",
    activeLearner: { learnerId: "learner-a" },
    has: vi.fn(() => true),
    hasLearner: vi.fn(),
    selectLearner: vi.fn(),
    nameFor: (id: string) => id === "learner-a" ? "Learner A" : "Learner B",
    reload: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(mocks.search),
  usePathname: () => "/therapist/notes",
  useRouter: () => ({ replace: (...args: unknown[]) => mocks.replace(...args) }),
}));
vi.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string, values?: Record<string, unknown>) =>
    `${namespace}.${key}${values ? ` ${Object.values(values).join(" ")}` : ""}`,
}));
vi.mock("@/lib/api", () => ({
  listCaseload: (...args: unknown[]) => mocks.listCaseload(...args),
  listTherapyGoals: (...args: unknown[]) => mocks.listTherapyGoals(...args),
  listTherapySessions: (...args: unknown[]) => mocks.listTherapySessions(...args),
  listSessionNotes: (...args: unknown[]) => mocks.listSessionNotes(...args),
  saveSessionNote: (...args: unknown[]) => mocks.saveSessionNote(...args),
  contributeToIep: (...args: unknown[]) => mocks.contributeToIep(...args),
}));
vi.mock("@/components/therapist/TherapistScope", async () => {
  const React = await import("react");
  return {
    useTherapistScope: () => mocks.scope,
    useRequestedTherapistLearner: (requestedLearnerId: string | null) => {
      const requestedLearnerAvailable = Boolean(
        requestedLearnerId && mocks.scope.hasLearner(requestedLearnerId),
      );
      const lastApplied = React.useRef<string | null>(null);
      const [attempted, setAttempted] = React.useState<string | null>(null);
      React.useEffect(() => {
        if (!requestedLearnerId) {
          lastApplied.current = null;
          setAttempted(null);
          return;
        }
        if (
          requestedLearnerId &&
          mocks.scope.status === "ready" &&
          lastApplied.current !== requestedLearnerId
        ) {
          lastApplied.current = requestedLearnerId;
          setAttempted(requestedLearnerId);
          if (requestedLearnerAvailable && mocks.scope.activeLearnerId !== requestedLearnerId) {
            mocks.scope.selectLearner(requestedLearnerId);
          }
        }
      }, [requestedLearnerId, requestedLearnerAvailable]);
      return {
        scope: mocks.scope,
        selectionLoading: Boolean(
          requestedLearnerId &&
            requestedLearnerAvailable &&
            mocks.scope.activeLearnerId !== requestedLearnerId &&
            attempted !== requestedLearnerId,
        ),
        unavailable: Boolean(
          requestedLearnerId &&
            (mocks.scope.status === "ready" || mocks.scope.status === "no-access") &&
            (!requestedLearnerAvailable ||
              (attempted === requestedLearnerId &&
                mocks.scope.activeLearnerId !== requestedLearnerId)),
        ),
      };
    },
    useTherapistExactRouteOverride: () => {
      const [unpinned, setUnpinned] = React.useState(false);
      return {
        unpinned,
        clearExactRoute: () => {
          const params = new URLSearchParams(mocks.search);
          for (const key of ["learner", "goal", "session", "grant"]) params.delete(key);
          mocks.search = params.toString();
          setUnpinned(true);
          mocks.replace(`/therapist/notes${params.size ? `?${params}` : ""}`, { scroll: false });
        },
      };
    },
  };
});
vi.mock("@/components/therapist/TherapistContextSwitcher", () => ({
  TherapistNameError: () => null,
  TherapistContextSwitcher: ({ onContextChange }: { onContextChange?: () => void }) => (
    <button type="button" onClick={() => {
      mocks.scope.activeLearnerId = "learner-b";
      mocks.scope.activeLearner = { learnerId: "learner-b" };
      onContextChange?.();
    }}>Switch to B</button>
  ),
}));
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("@/components/states/Loading", () => ({ Loading: ({ label }: any) => <div>{label}</div> }));
vi.mock("@/components/states/ErrorState", () => ({ ErrorState: ({ title }: any) => <div>{title}</div> }));
vi.mock("@/components/states/EmptyState", () => ({ EmptyState: ({ title, body }: any) => <div>{title}{body ? <span>{body}</span> : null}</div> }));
vi.mock("@/components/primitives/Modal", () => ({ Modal: () => null }));
vi.mock("@/components/parent/views/GentleLessonShellSummaries", () => ({ GentleLessonShellSummariesSection: () => null }));
vi.mock("@/components/brain/GentleSessionRollup", () => ({ GentleSessionRollup: () => null }));
vi.mock("@/lib/errors/useErrorText", () => ({ useErrorText: () => (_error: unknown, fallback: string) => fallback }));
vi.mock("@/lib/api/wire/access", () => ({
  getEffectivePermissions: (...args: unknown[]) => mocks.getEffectivePermissions(...args),
  listAccessibleLearners: (...args: unknown[]) => mocks.listAccessibleLearners(...args),
  listMyInvitations: (...args: unknown[]) => mocks.listMyInvitations(...args),
  acceptInvitation: (...args: unknown[]) => mocks.acceptInvitation(...args),
  declineInvitation: (...args: unknown[]) => mocks.declineInvitation(...args),
}));

const goal = (id: string, title: string) => ({
  id,
  title,
  area: "Language",
  progressPct: null,
  sessionsDone: 0,
  sessionsTotal: null,
  measurement: null,
});
const sessions = [
  { id: "session-a", learnerId: "learner-a", title: "Session A", focus: "Focus A", kind: "therapy", startsAt: "2026-10-01T10:00:00Z", endsAt: "2026-10-01T11:00:00Z", hasNote: false },
  { id: "session-b", learnerId: "learner-b", title: "Session B", focus: "Focus B", kind: "therapy", startsAt: "2026-10-02T10:00:00Z", endsAt: "2026-10-02T11:00:00Z", hasNote: false },
];

describe("therapist exact-record destinations", () => {
  beforeEach(() => {
    mocks.search = "learner=learner-b&goal=goal-b";
    mocks.replace.mockReset();
    mocks.scope.status = "ready";
    mocks.scope.activeLearnerId = "learner-a";
    mocks.scope.activeLearner = { learnerId: "learner-a" };
    mocks.scope.hasLearner.mockReset().mockImplementation((id: string) =>
      id === "learner-a" || id === "learner-b",
    );
    mocks.scope.selectLearner.mockReset().mockImplementation((id: string) => {
      mocks.scope.activeLearnerId = id;
      mocks.scope.activeLearner = { learnerId: id };
      return true;
    });
    mocks.listCaseload.mockReset().mockResolvedValue({
      status: "success",
      data: [{ id: "learner-a", name: "Learner A" }, { id: "learner-b", name: "Learner B" }],
    });
    mocks.listTherapyGoals.mockReset().mockResolvedValue({
      status: "success",
      data: [goal("goal-a", "Goal A"), goal("goal-b", "Goal B")],
    });
    mocks.listTherapySessions.mockReset().mockResolvedValue({ status: "success", data: sessions });
    mocks.listSessionNotes.mockReset().mockResolvedValue({ status: "success", data: [] });
    mocks.getEffectivePermissions.mockReset().mockResolvedValue({
      grants: [{
        id: "grant-b",
        learnerId: "learner-b",
        relationship: "district_therapist",
        status: "ACCEPTED",
        permissions: ["therapist.notes.write"],
      }],
    });
    mocks.listAccessibleLearners.mockReset().mockResolvedValue({
      learners: [{ learnerId: "learner-b" }],
      endedGrants: [],
    });
    mocks.listMyInvitations.mockReset().mockResolvedValue({ invitations: [] });
  });

  afterEach(() => cleanup());

  it("reads and selects the requested learner's exact goal", async () => {
    render(<TherapistGoalsPage />);
    expect(await screen.findByText("Goal B")).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "therapist.goals.title Learner B" })).toBeTruthy();
    expect(screen.queryByText("Goal A")).toBeNull();
    expect(mocks.listCaseload).toHaveBeenCalledTimes(1);
    expect(mocks.listTherapyGoals).toHaveBeenCalledWith("learner-b");
    expect(mocks.scope.selectLearner).toHaveBeenCalledWith("learner-b");
  });

  it("keeps an authorized exact goal when the name is missing from the caseload", async () => {
    mocks.listCaseload.mockResolvedValue({ status: "success", data: [] });
    render(<TherapistGoalsPage />);
    expect(await screen.findByText("Goal B")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "therapist.goals.title common.nameUnavailable" })).toBeTruthy();
    expect(mocks.listTherapyGoals.mock.calls).toEqual([["learner-b"]]);
  });

  it("never trusts a profile or query parameter to authorize a goal", async () => {
    mocks.search = "learner=learner-c&goal=goal-b";
    mocks.listCaseload.mockResolvedValue({ status: "success", data: [{ id: "learner-c", name: "Private C" }] });
    render(<TherapistGoalsPage />);
    expect(await screen.findByText("common.states.notFoundTitle")).toBeTruthy();
    expect(screen.queryByText(/Private C/)).toBeNull();
    expect(screen.queryByRole("button", { name: "therapist.goals.contribute" })).toBeNull();
    expect(mocks.listTherapyGoals).not.toHaveBeenCalled();
  });

  it("shows named recovery when the requested goal is missing", async () => {
    mocks.listTherapyGoals.mockResolvedValue({ status: "success", data: [goal("goal-a", "Goal A")] });
    render(<TherapistGoalsPage />);
    expect(await screen.findByText("common.states.notFoundTitle")).toBeTruthy();
  });

  it("reads and selects the requested learner's exact session", async () => {
    mocks.search = "learner=learner-b&session=session-b";
    render(<TherapistSessionsPage />);
    expect(await screen.findByText("Session B")).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "therapist.sessions.title · Learner B" })).toBeTruthy();
    expect(screen.queryByText("Session A")).toBeNull();
    expect(mocks.scope.selectLearner).toHaveBeenCalledWith("learner-b");
  });

  it("reads and selects the requested learner's exact notes session", async () => {
    mocks.search = "learner=learner-b&session=session-b";
    render(<TherapistNotesPage />);
    expect(await screen.findByRole("heading", { name: "therapist.notes.title · Learner B" })).toBeTruthy();
    await waitFor(() => {
      expect((screen.getByLabelText("therapist.notes.sessionLabel") as HTMLSelectElement).value).toBe("session-b");
    });
    await waitFor(() => expect(mocks.listSessionNotes).toHaveBeenCalledWith({ sessionId: "session-b" }));
    expect(mocks.scope.selectLearner).toHaveBeenCalledWith("learner-b");
  });

  it("applies learner A once, then unpins the exact note when the user switches to B", async () => {
    mocks.search = "learner=learner-a&session=session-a";
    mocks.scope.activeLearnerId = "learner-b";
    mocks.scope.activeLearner = { learnerId: "learner-b" };
    render(<TherapistNotesPage />);
    await waitFor(() => expect(mocks.scope.activeLearnerId).toBe("learner-a"));
    await waitFor(() => expect(mocks.listSessionNotes).toHaveBeenCalledWith({ sessionId: "session-a" }));

    fireEvent.click(screen.getByRole("button", { name: "Switch to B" }));

    await waitFor(() => expect(mocks.scope.activeLearnerId).toBe("learner-b"));
    await waitFor(() => expect(mocks.listSessionNotes).toHaveBeenCalledWith({ sessionId: "session-b" }));
    expect(mocks.replace).toHaveBeenCalledWith("/therapist/notes", { scroll: false });
    expect(mocks.search).toBe("");
    expect(mocks.scope.selectLearner).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading", { name: "therapist.notes.title · Learner B" })).toBeTruthy();
  });

  it("shows unavailable recovery when requested learner selection fails", async () => {
    mocks.search = "learner=learner-a&session=session-a";
    mocks.scope.activeLearnerId = "learner-b";
    mocks.scope.selectLearner.mockImplementation(() => false);
    render(<TherapistNotesPage />);
    expect(await screen.findByText("common.states.notFoundTitle")).toBeTruthy();
    expect(mocks.listSessionNotes).not.toHaveBeenCalled();
  });

  it("shows named recovery instead of reading a learner outside the caseload", async () => {
    mocks.search = "learner=learner-c&session=session-c";
    render(<TherapistNotesPage />);
    expect(await screen.findByText("common.states.notFoundTitle")).toBeTruthy();
    expect(mocks.listSessionNotes).not.toHaveBeenCalled();
  });

  it("selects the requested learner before showing the access record", async () => {
    mocks.search = "learner=learner-b&grant=grant-b";
    render(<TherapistAccessPage />);
    expect(await screen.findByRole("heading", { name: "therapist.access.reviewAccess · Learner B" })).toBeTruthy();
    const relationship = await screen.findByText(/district therapist/);
    expect(relationship.textContent).toContain("ACCEPTED");
    expect(mocks.scope.selectLearner).toHaveBeenCalledWith("learner-b");
    expect(mocks.getEffectivePermissions).toHaveBeenCalledWith("learner-b");
  });
});
