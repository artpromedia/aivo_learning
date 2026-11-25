import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FIXTURE_PREPARE_LESSON_GENERATION_PAUSED } from "@aivo/ui-state-contracts";
import { LessonPausedScreen } from "./LessonPausedScreen";

describe("LessonPausedScreen", () => {
  it("offers resume, retry, and Today actions when the pause fixture has saved work", () => {
    const fixture = FIXTURE_PREPARE_LESSON_GENERATION_PAUSED;
    const markup = renderToStaticMarkup(
      <LessonPausedScreen
        resume={fixture.resume ? { sessionId: fixture.resume.sessionId, lessonTitle: fixture.resume.lessonTitle } : null}
        onResume={vi.fn()}
        onRetry={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(markup).toContain("Lessons are paused for now");
    expect(markup).toContain("Your saved work is safe.");
    expect(markup).toContain(`Keep going with ${fixture.resume!.lessonTitle}`);
    expect(markup).toContain("Try again");
    expect(markup).toContain("Back to Today");
  });

  it("keeps retry and Today actions but omits resume when the pause has no saved session", () => {
    const markup = renderToStaticMarkup(<LessonPausedScreen resume={null} onResume={vi.fn()} onRetry={vi.fn()} onBack={vi.fn()} />);
    expect(markup).not.toContain("Keep going with");
    expect(markup).toContain("Try again");
    expect(markup).toContain("Back to Today");
  });
});
