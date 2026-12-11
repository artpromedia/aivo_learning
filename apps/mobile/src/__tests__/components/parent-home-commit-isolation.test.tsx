import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ParentHome } from "@mobile/screens/ParentHome";
import { getLearnerDashboard } from "@/lib/api";

// Hold the dashboard open so the loading interval is deterministic. The other
// reads can complete immediately. A stale frame may disappear before waitFor
// returns, so inspect each committed tree, including the one before effects.
jest.mock("@/lib/api", () => {
  const ok = (data: unknown) => Promise.resolve({ status: "success", data });
  return {
    listLearnersForParent: () => ok([
      { id: "ada", firstName: "Ada", lastName: "A", status: "active" },
      { id: "bo", firstName: "Bo", lastName: "B", status: "active" },
    ]),
    getLearnerDashboard: jest.fn(),
    listHomework: (id: string) => ok(Array.from({ length: id === "ada" ? 1 : 6 }, () => ({ status: "READY" }))),
    getParentOnboardingContext: () => ok({ learners: [] }),
    getIEPForLearner: () => ok({ goals: [] }),
    getIepTeam: () => ok(null),
    listRecommendations: () => ok([]),
    listSessions: () => ok([]),
    listConversations: () => ok([]),
    listBrainTasks: () => ok({ tasks: [] }),
    listFindings: () => ok([]),
    getBrainCloneReadiness: () => ok({ sources: [] }),
    getBaselineReadiness: () => ok({ status: "ready", blockers: [] }),
  };
});

jest.mock("@/lib/api/adaptive-learning", () => ({
  listAdaptationExplainability: async () => ({ status: "success", data: [] }),
}));
jest.mock("@/lib/api/onboarding-projection", () => ({
  getAdaptiveOnboardingProjection: async (learnerId: string) => ({
    status: "success",
    data: { learnerId, stages: [{ id: "parent_assessment", status: "complete" }, { id: "baseline", status: "complete" }] },
  }),
}));

jest.mock("@mobile/AppContext", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  return {
    useApp: () => {
      const [activeLearnerId, setActiveLearnerId] = React.useState<string | null>(null);
      return { activeLearnerId, setActiveLearnerId, role: "parent", screen: "home", scenario: "populated" };
    },
    useSessionUserId: () => "parent",
    useSessionTenantId: () => "tenant",
  };
});

test("every parent-home commit belongs to the selected learner, including the first load", async () => {
  const waiting = new Map<string, () => void>();
  const ready = new Set<string>();
  (getLearnerDashboard as jest.Mock).mockImplementation((id: string) =>
    new Promise((resolve) => waiting.set(id, () => {
      ready.add(id);
      resolve({ status: "success", data: {
        engagement: { lessonsToday: id === "ada" ? 3 : 7, week: [{ active: true }] },
        lessonRuns: [],
      } });
    })),
  );

  const commits: Array<{ id: string; ready: boolean; card: boolean; lessons: string | null; homework: boolean }> = [];
  let mounted = false;
  const record = () => {
    if (!mounted) return;
    const id = screen.queryByTestId("parent-home-learner-ada") ? "ada"
      : screen.queryByTestId("parent-home-learner-bo") ? "bo" : null;
    if (!id) return;
    commits.push({
      id,
      ready: ready.has(id),
      card: Boolean(screen.queryByText(/recent progress/)),
      lessons: screen.queryByLabelText(/lessons? done today/)?.props.accessibilityLabel ?? null,
      homework: Boolean(screen.queryByText(/^Homework:/)),
    });
  };

  render(<React.Profiler id="parent-home" onRender={record}><ParentHome /></React.Profiler>);
  mounted = true;
  for (const id of ["ada", "bo"]) {
    if (id === "bo") fireEvent.press(screen.getByText("Bo"));
    await waitFor(() => expect(waiting.has(id)).toBe(true));
    await act(async () => { waiting.get(id)!(); });
    await screen.findByLabelText(id === "ada" ? "3 lessons done today" : "7 lessons done today");
    await screen.findByText(id === "ada" ? /Homework: 1 task to support/ : /Homework: 6 tasks to support/);
  }

  for (const id of ["ada", "bo"]) {
    const pending = commits.filter((frame) => frame.id === id && !frame.ready);
    expect(pending.length).toBeGreaterThan(0);
    expect(pending.filter((frame) => frame.card || frame.lessons || frame.homework)).toEqual([]);
  }
});
