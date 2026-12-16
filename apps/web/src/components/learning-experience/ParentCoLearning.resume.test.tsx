// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ParentCoLearningSession } from "./ParentCoLearning";

const { coach, session, debrief } = vi.hoisted(() => ({
  coach: vi.fn(), session: vi.fn(), debrief: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("next-intl", () => {
  const t = (key: string) => key;
  return { useTranslations: () => t };
});
vi.mock("@/components/parent/ParentLearnerContext", () => ({
  useParentLearners: () => ({ status: "success", learners: [{ id: "learner", firstName: "Ada" }] }),
}));
vi.mock("@/lib/api/learning-experience/co-learning", () => ({
  getCoLearningCoach: coach, getCoLearningSession: session, getCoLearningDebrief: debrief,
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("resets the guardian's confirmation when navigating between sessions", async () => {
  session.mockImplementation(async (sessionId) => ({
    status: "success", data: { sessionId, learnerId: "learner", status: "active", version: 1 },
  }));
  coach.mockImplementation(async (sessionId) => ({
    status: "success", data: { sessionId, status: "active", goal: { objective: "private goal" }, options: [] },
  }));
  const page = render(<ParentCoLearningSession coLearningId="one" />);
  fireEvent.click(await screen.findByText("confirm"));
  await screen.findByRole("heading", { name: "private goal" });
  page.rerender(<ParentCoLearningSession coLearningId="two" />);
  expect(screen.queryAllByText("private goal")).toHaveLength(0);
  await screen.findByText("confirm");
  expect(coach).not.toHaveBeenCalledWith("two");
});

it("discards a summary when its session differs from the requested one", async () => {
  const ended = {
    status: "success", data: { sessionId: "one", learnerId: "learner", status: "ended", debriefAvailable: true },
  };
  let finishSessionRead!: (result: typeof ended) => void;
  session.mockReturnValue(new Promise<typeof ended>((resolve) => { finishSessionRead = resolve; }));
  debrief.mockResolvedValue({
    status: "success", data: { sessionId: "two", demonstrated: [], neededSupport: [], adultObservations: [] },
  });
  render(<ParentCoLearningSession coLearningId="one" />);
  // The heading commits before the effect that reads the summary. Flush both reads.
  await act(async () => { finishSessionRead(ended); });
  await screen.findByText("states.ended");
  expect(debrief).toHaveBeenCalledWith("one");
  expect(screen.queryByText("debrief.title")).toBeNull();
});

it("shows the summary when it belongs to the requested session", async () => {
  session.mockResolvedValue({
    status: "success", data: { sessionId: "one", learnerId: "learner", status: "ended", debriefAvailable: true },
  });
  debrief.mockResolvedValue({
    status: "success", data: { sessionId: "one", demonstrated: [], neededSupport: [], adultObservations: [] },
  });
  render(<ParentCoLearningSession coLearningId="one" />);
  await screen.findByRole("heading", { name: "debrief.title" });
  expect(debrief).toHaveBeenCalledWith("one");
});
