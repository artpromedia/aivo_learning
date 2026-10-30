import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import type { SessionSummary } from "@aivo/lesson-shell";

jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string, values?: Record<string, unknown>) =>
    `${namespace}.${key}${values ? ` ${Object.values(values).join(" ")}` : ""}`,
}));

import { BreakOverlayCard, CompleteCard } from "@mobile/components/lessonShell";

const summary: SessionSummary = {
  learnerId: "learner-1",
  learner: "Maya",
  tutorSlug: "nova",
  tutorName: "Nova",
  subject: "Math",
  lesson: "Equivalent fractions",
  skillCode: "4.NF.2",
  completed: true,
  date: "2026-10-01",
  mins: 14,
  hintsUsed: 1,
  breaks: 2,
  stars: 3,
  masteryFrom: 40,
  masteryTo: 55,
  confidence: { start: "steady" },
  flagsUsed: [],
  supportsActive: [],
  nextUp: "Comparing fractions",
  homeworkTie: null,
  scored: true,
  independent: { solo: 0, supported: 2 },
};

describe("native redteam D03 lesson shell records", () => {
  it("shows return-point and queued status without implying the break was saved", () => {
    render(
      <BreakOverlayCard
        onResume={() => {}}
        onExit={() => {}}
        returnPoint={{ stepNumber: 3, totalSteps: 8 }}
        breakSync="queued"
      />,
    );

    expect(screen.getByText("redteamD03.break.noProgressLost")).toBeTruthy();
    expect(screen.getByText("redteamD03.break.returnPoint 3 8")).toBeTruthy();
    expect(screen.getByText("redteamD03.break.queued")).toBeTruthy();
    expect(screen.queryByText("learner.lesson.breakSaved")).toBeNull();
  });

  it("uses a failure status instead of the saved line", () => {
    render(<BreakOverlayCard onResume={() => {}} onExit={() => {}} breakSync="failed" />);

    expect(screen.getByText("redteamD03.break.failed")).toBeTruthy();
    expect(screen.queryByText("learner.lesson.breakSaved")).toBeNull();
  });

  it("preserves the saved line when sync is confirmed", () => {
    render(<BreakOverlayCard onResume={() => {}} onExit={() => {}} breakSync="confirmed" />);
    expect(screen.getByText("learner.lesson.breakSaved")).toBeTruthy();
  });

  it("preserves the saved line when sync state is not supplied", () => {
    render(<BreakOverlayCard onResume={() => {}} onExit={() => {}} />);
    expect(screen.getByText("learner.lesson.breakSaved")).toBeTruthy();
  });

  it("shows activity without confirmed rewards or unsupported independence claims", () => {
    render(<CompleteCard summary={summary} onDone={() => {}} />);

    expect(screen.getByTestId("complete-active-time-note")).toBeTruthy();
    expect(screen.getByText("redteamD03.complete.breaksTaken 2")).toBeTruthy();
    expect(screen.getByTestId("complete-supported-practice")).toBeTruthy();
    expect(screen.getByTestId("complete-rewards-pending")).toBeTruthy();
    expect(screen.getByText("redteamD03.complete.rewardsNotConfirmed")).toBeTruthy();
    expect(screen.queryByText("learner.lesson.completeChecked")).toBeNull();
    expect(screen.queryByText("learner.lesson.completeIndependent 0 2")).toBeNull();
    expect(screen.queryByText(/completeConfidence/)).toBeNull();
    expect(screen.queryByText(/mastered/i)).toBeNull();
  });

  it("shows confidence only when both endpoints are present", () => {
    render(
      <CompleteCard
        summary={{ ...summary, confidence: { start: "steady", end: "confident" } }}
        onDone={() => {}}
      />,
    );

    expect(screen.getByText("learner.lesson.completeConfidence steady confident")).toBeTruthy();
  });
});
