/** @vitest-environment jsdom */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TherapistGoalsPage from "../goals/page";
import TherapistSessionsPage from "../sessions/page";
import TherapistNotesPage from "../notes/page";

const mocks = vi.hoisted(() => ({
  search: "learner=learner-b&goal=goal-b",
  listCaseload: vi.fn(),
  listTherapyGoals: vi.fn(),
  listTherapySessions: vi.fn(),
  listSessionNotes: vi.fn(),
  saveSessionNote: vi.fn(),
  contributeToIep: vi.fn(),
  toast: vi.fn(),
  scope: {
    status: "ready",
    activeLearnerId: "learner-a",
    activeLearner: { learnerId: "learner-a" },
    has: vi.fn(() => true),
    nameFor: (id: string) => id === "learner-a" ? "Learner A" : "Learner B",
    reload: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(mocks.search),
}));
vi.mock("next-intl", () => ({ useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}` }));
vi.mock("@/lib/api", () => ({
  listCaseload: (...args: unknown[]) => mocks.listCaseload(...args),
  listTherapyGoals: (...args: unknown[]) => mocks.listTherapyGoals(...args),
  listTherapySessions: (...args: unknown[]) => mocks.listTherapySessions(...args),
  listSessionNotes: (...args: unknown[]) => mocks.listSessionNotes(...args),
  saveSessionNote: (...args: unknown[]) => mocks.saveSessionNote(...args),
  contributeToIep: (...args: unknown[]) => mocks.contributeToIep(...args),
}));
vi.mock("@/components/therapist/TherapistScope", () => ({ useTherapistScope: () => mocks.scope }));
vi.mock("@/components/therapist/TherapistContextSwitcher", () => ({ TherapistContextSwitcher: () => null }));
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("@/components/states/Loading", () => ({ Loading: ({ label }: any) => <div>{label}</div> }));
vi.mock("@/components/states/ErrorState", () => ({ ErrorState: ({ title }: any) => <div>{title}</div> }));
vi.mock("@/components/states/EmptyState", () => ({ EmptyState: ({ title, body }: any) => <div>{title}{body ? <span>{body}</span> : null}</div> }));
vi.mock("@/components/primitives/Modal", () => ({ Modal: () => null }));
vi.mock("@/components/parent/views/GentleLessonShellSummaries", () => ({ GentleLessonShellSummariesSection: () => null }));
vi.mock("@/components/brain/GentleSessionRollup", () => ({ GentleSessionRollup: () => null }));
vi.mock("@/lib/errors/useErrorText", () => ({ useErrorText: () => (_error: unknown, fallback: string) => fallback }));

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
  });

  afterEach(() => cleanup());

  it("reads and selects the requested learner's exact goal", async () => {
    render(<TherapistGoalsPage />);
    expect(await screen.findByText("Goal B")).toBeTruthy();
    expect(screen.queryByText("Goal A")).toBeNull();
    expect(mocks.listTherapyGoals).toHaveBeenCalledWith("learner-b");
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
    expect(screen.queryByText("Session A")).toBeNull();
  });

  it("reads and selects the requested learner's exact notes session", async () => {
    mocks.search = "learner=learner-b&session=session-b";
    render(<TherapistNotesPage />);
    await waitFor(() => {
      expect((screen.getByLabelText("therapist.notes.sessionLabel") as HTMLSelectElement).value).toBe("session-b");
    });
    await waitFor(() => expect(mocks.listSessionNotes).toHaveBeenCalledWith({ sessionId: "session-b" }));
  });
});
