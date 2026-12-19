/**
 * B23/C2 QA fix — the mobile no_lesson_for_grade gate card uses its OWN
 * back-CTA key (states.noLessonForGradeCta), matching web's LessonStateScreen,
 * instead of the generic states.inactiveCta back label. The two keys are
 * identical in English, so the key-level assertion runs under the Korean
 * catalog, where they differ ("내 과목 보러 가기" vs "내 과목으로 돌아가기").
 */
import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { SystemStateCard } from "@mobile/components/lessonShell";
import { LocaleProvider } from "@mobile/i18n";

jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

function renderCard(reason: string | null, locale?: string, preparing = false) {
  const card = (
    <SystemStateCard
      state="empty_curriculum"
      tutorName="Sage"
      context={reason ? { reason } : null}
      onRetry={jest.fn()}
      onBack={jest.fn()}
      preparing={preparing}
    />
  );
  return render(locale ? <LocaleProvider initialLocale={locale}>{card}</LocaleProvider> : card);
}

describe("mobile no_lesson_for_grade gate card (B23/C2)", () => {
  it("renders the honest grade copy and its own back CTA", () => {
    renderCard("no_lesson_for_grade");
    expect(screen.getByText("No lesson for your grade yet")).toBeTruthy();
    expect(screen.getByText("New lessons are on the way. Try another subject today.")).toBeTruthy();
    expect(screen.getByText("Back to my subjects")).toBeTruthy();
  });

  it("uses the noLessonForGradeCta key, not the generic back label (Korean catalog distinguishes them)", () => {
    renderCard("no_lesson_for_grade", "ko");
    // states.noLessonForGradeCta (ko) — would be "내 과목으로 돌아가기" if the
    // generic inactiveCta key were still used.
    expect(screen.getByText("내 과목 보러 가기")).toBeTruthy();
    expect(screen.queryByText("내 과목으로 돌아가기")).toBeNull();
  });

  it("preparing marker shows no-lesson copy and both real tutor-selection paths", () => {
    renderCard("no_lesson_for_grade", undefined, true);
    expect(screen.getByText("No lesson for your level yet")).toBeTruthy();
    expect(screen.getByText("There isn’t a lesson for your level yet. Pick another subject to keep learning.")).toBeTruthy();
    expect(screen.queryByText(/being prepared|ready soon|let you know|tell me when/i)).toBeNull();
    expect(screen.queryByTestId("lesson-preparing-notify")).toBeNull();
    expect(screen.getByTestId("lesson-gate-pick-another-tutor")).toBeTruthy();
    expect(screen.getByText("Back to my subjects")).toBeTruthy();
  });

  it("other empty_curriculum reasons keep the generic back label", () => {
    renderCard(null, "ko");
    expect(screen.getByText("내 과목으로 돌아가기")).toBeTruthy();
  });
});
