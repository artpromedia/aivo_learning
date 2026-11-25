// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ParentHomeworkSolutionHistory } from "./ParentHomeworkSolutionHistory";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    key === "solutionViewed" ? `Solution viewed for question ${values?.n}` : key,
}));

describe("ParentHomeworkSolutionHistory", () => {
  it("shows the server reveal record and date, and renders nothing when records are absent", () => {
    const html = renderToStaticMarkup(
      <ParentHomeworkSolutionHistory
        reveals={[{
          sessionId: "session-1",
          itemNumber: "2",
          questionId: "question-2",
          questionRevision: 4,
          revealedAt: new Date(2026, 0, 5, 12).toISOString(),
          revealedBy: "learner",
          verification: "solver_verified",
        }]}
      />,
    );
    expect(html).toContain("Solution viewed for question 2");
    expect(html).toContain("Jan 5, 2026");
    expect(renderToStaticMarkup(<ParentHomeworkSolutionHistory />)).toBe("");
  });
});
