import * as React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import {
  KFacilitatorObservationNative,
  KLessonCompleteNative,
  KLessonStepNative,
  KParentProgressNative,
  KRubricReviewNative,
  type KStep,
} from "@mobile/components/kindergarten";

jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string, vals?: Record<string, string>) => (vals ? `${key}:${Object.values(vals).join(",")}` : key),
}));

const step = (over: Partial<KStep> = {}): KStep => ({
  stepId: "s1", taskId: "math-k-form-01", taskVersion: 1, phase: "formative_check", interaction: "multiple_choice",
  functioningLevel: "NON_VERBAL", prompt: "Tap each apple once, then tap how many.", supports: [], assets: [],
  choices: [{ id: "c1", label: "4" }, { id: "c2", label: "5" }], ...over,
});

describe("K native screens", () => {
  it("gates Check, sends the trace, routes a miss to reteach without a wrong state", async () => {
    const onSubmit = jest.fn(async () => ({ ok: true as const, data: { result: "incorrect" as const, nextStepId: "reteach-1" } }));
    const onContinue = jest.fn();
    const ui = render(
      <KLessonStepNative onSkip={() => {}} step={step({ countTargets: [{ id: "a1", label: "apple" }] })} tutorName="Nova" onSubmit={onSubmit} onContinue={onContinue} />,
    );
    expect(ui.getByTestId("k-submit").props.accessibilityState.disabled).toBe(true);
    fireEvent.press(ui.getByTestId("k-count-a1"));
    fireEvent.press(ui.getByTestId("k-choice-c1"));
    await act(async () => { fireEvent.press(ui.getByTestId("k-submit")); });
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ choiceId: "c1", touchTrace: [expect.objectContaining({ targetId: "a1" })] }));
    expect(ui.getByTestId("k-feedback-tryTogether")).toBeTruthy();
    fireEvent.press(ui.getByTestId("k-next"));
    expect(onContinue).toHaveBeenCalledWith("reteach-1");
  });

  it("hides correctness on summatives and handles a changed task", async () => {
    const onSubmit = jest.fn()
      .mockResolvedValueOnce({ ok: false, status: 409, error: "SURFACE_TASK_CHANGED" })
      .mockResolvedValueOnce({ ok: true, data: { result: "correct", nextStepId: null } });
    const ui = render(<KLessonStepNative onSkip={() => {}} step={step({ phase: "summative" })} tutorName="Nova" onSubmit={onSubmit} onContinue={() => {}} onHelp={() => {}} />);
    expect(ui.queryByTestId("k-help")).toBeNull();
    fireEvent.press(ui.getByTestId("k-choice-c2"));
    await act(async () => { fireEvent.press(ui.getByTestId("k-submit")); });
    expect(ui.getByTestId("k-notice-taskChanged")).toBeTruthy();
    await act(async () => { fireEvent.press(ui.getByTestId("k-submit")); });
    expect(ui.getByTestId("k-feedback-teacherWillCheck")).toBeTruthy();
  });

  it("taps instead of pretending to hear, and fails closed on draw without an ink surface", () => {
    const voice = render(<KLessonStepNative onSkip={() => {}} step={step({ interaction: "voice", readAloudSuppressed: true })} tutorName="Sage" voiceState="requires_permission" onSubmit={jest.fn()} onContinue={() => {}} onSpeak={jest.fn()} />);
    expect(voice.getByTestId("k-voice-tap-instead")).toBeTruthy();
    expect(voice.getByTestId("k-read-aloud-held")).toBeTruthy();
    expect(voice.queryByText("hearAgain")).toBeNull();
    const draw = render(<KLessonStepNative onSkip={() => {}} step={step({ interaction: "draw" })} tutorName="Muse" onSubmit={jest.fn()} onContinue={() => {}} />);
    expect(draw.getByTestId("k-draw-unavailable")).toBeTruthy();
    expect(draw.getByTestId("k-submit").props.accessibilityState.disabled).toBe(true);
  });

  it("offers a skip for a free-response voice item without capture", () => {
    const onSkip = jest.fn();
    const ui = render(<KLessonStepNative onSkip={onSkip} step={step({ interaction: "voice", choices: [] })} tutorName="Nova" voiceState="unavailable" onSubmit={jest.fn()} onContinue={() => {}} />);
    expect(ui.getByTestId("k-voice-only")).toBeTruthy();
    expect(ui.queryByTestId("k-submit")).toBeNull();
    fireEvent.press(ui.getByTestId("k-skip"));
    expect(onSkip).toHaveBeenCalledWith("s1");
  });

  it("shows the unavailable notice for an unrecognized authored support", () => {
    const ui = render(
      <KLessonStepNative onSkip={() => {}} step={step({ supports: ["Unrecognized support"] })} tutorName="Nova" onSubmit={jest.fn()} onContinue={() => {}} />,
    );
    expect(ui.getByText("supportUnavailable")).toBeTruthy();
  });

  it("shows the authored picture, falling back to its alt text", () => {
    const ui = render(
      <KLessonStepNative
        onSkip={() => {}}
        step={step({ assets: [{ id: "a", alt: "Five red apples in a row.", svg: "<svg xmlns='http://www.w3.org/2000/svg'><circle r='5'/></svg>" }, { id: "b", alt: "Two blue dots." }] })}
        tutorName="Nova" onSubmit={jest.fn()} onContinue={() => {}}
      />,
    );
    expect(ui.getByLabelText("Five red apples in a row.")).toBeTruthy();
    expect(ui.getByText("Two blue dots.")).toBeTruthy();
  });

  it("shows saving until delivered and fails the facilitator screen closed without K6", () => {
    const done = render(<KLessonCompleteNative outcomes={[]} delivery="retrying" onHome={() => {}} onAgain={() => {}} />);
    expect(done.getByTestId("k-save-retrying")).toBeTruthy();
    const fac = render(<KFacilitatorObservationNative learnerName="Maya" setup="Make two piles." />);
    expect(fac.getByTestId("k-facilitator-unavailable")).toBeTruthy();
  });

  it("saves a ladder level and keeps parent sections independent", async () => {
    const onSave = jest.fn(async () => ({ ok: true as const, data: {} }));
    const fac = render(<KFacilitatorObservationNative learnerName="Maya" setup="Make two piles." onSave={onSave} />);
    fireEvent.press(fac.getByTestId("k-ladder-partner_assisted"));
    await act(async () => { fireEvent.press(fac.getByTestId("k-facilitator-save")); });
    expect(onSave).toHaveBeenCalledWith("partner_assisted");
    await waitFor(() => expect(fac.getByTestId("k-facilitator-saved")).toBeTruthy());

    const parent = render(
      <KParentProgressNative learnerName="Maya" subjects={{ ok: false, status: 503 }} prek={{ ok: true, data: [{ subject: "math", title: "Counting", status: "emerging" }] }} />,
    );
    expect(parent.getByTestId("k-progress-failed-subjects")).toBeTruthy();
    expect(parent.getByText("progress.prekNote")).toBeTruthy();
  });

  it("shows a non-retryable consent alert on mobile when guardian consent is missing", async () => {
    for (const error of ["guardian_consent_required", "COPPA_CONSENT_REQUIRED"]) {
      const onSave = jest.fn(async () => ({ ok: false as const, status: 409, error }));
      const fac = render(<KFacilitatorObservationNative learnerName="Maya" setup="Make two piles." onSave={onSave} />);
      fireEvent.press(fac.getByTestId("k-ladder-independent"));
      await act(async () => { fireEvent.press(fac.getByTestId("k-facilitator-save")); });
      await waitFor(() => expect(fac.getByTestId("k-facilitator-consent-required")).toBeTruthy());
      expect(fac.queryByTestId("k-facilitator-save")).toBeNull();
    }
  });

  it("confirms a rubric only when complete and shows a concurrent decision read-only", async () => {
    const levels = [1, 2, 3].map((n) => ({ score: n as 1 | 2 | 3, label: `L${n}`, descriptor: "" }));
    const onDecide = jest.fn(async () => ({ ok: false as const, status: 409, decidedBy: "Ms. Lee" }));
    const ui = render(
      <KRubricReviewNative review={{ responseId: "r1", learnerName: "Maya", title: "Count", answer: "5", criteria: [{ id: "a", description: "A", levels }, { id: "b", description: "B", levels }] }} onDecide={onDecide} />,
    );
    fireEvent.press(ui.getByTestId("k-rubric-a-3"));
    expect(ui.getByTestId("k-review-confirm").props.accessibilityState.disabled).toBe(true);
    fireEvent.press(ui.getByTestId("k-rubric-b-1"));
    await act(async () => { fireEvent.press(ui.getByTestId("k-review-confirm")); });
    expect(onDecide).toHaveBeenCalledWith({ a: 3, b: 1 }, "confirm");
    expect(ui.getByTestId("k-review-already")).toBeTruthy();
    expect(ui.queryByTestId("k-review-confirm")).toBeNull();
  });

  it("C7: speaks choices and bins without selecting, holds print-target choices, and never passes phoneme slashes to TTS", () => {
    const onSpeak = jest.fn();
    const ui = render(
      <KLessonStepNative
        onSkip={() => {}}
        step={step({
          interaction: "drag_drop",
          phase: "independent_practice",
          choices: [
            { id: "c-print", label: "dog", readAloudSuppressed: true },
            { id: "c-pic", label: "A fish" },
          ],
          bins: [{ id: "b1", label: "Short o" }],
        })}
        tutorName="Sage"
        onSubmit={jest.fn()}
        onContinue={() => {}}
        onSpeak={onSpeak}
      />,
    );
    expect(ui.queryByTestId("k-speak-choice-c-print")).toBeNull();
    fireEvent.press(ui.getByTestId("k-speak-choice-c-pic"));
    fireEvent.press(ui.getByTestId("k-speak-bin-b1"));
    expect(onSpeak).toHaveBeenNthCalledWith(1, "A fish");
    expect(onSpeak).toHaveBeenNthCalledWith(2, "Short o");

    const phSpeak = jest.fn();
    const ph = render(
      <KLessonStepNative
        onSkip={() => {}}
        step={step({
          prompt: "Blend /s/ /u/ /n/.",
          choices: [{ id: "c1", label: "sun" }, { id: "c2", label: "/n/" }],
        })}
        tutorName="Sage"
        onSubmit={jest.fn()}
        onContinue={() => {}}
        onSpeak={phSpeak}
      />,
    );
    expect(ph.getByTestId("k-phoneme-adult-note")).toBeTruthy();
    expect(ph.queryByTestId("k-speak-choice-c2")).toBeNull();
    expect(ph.queryByText("hearAgain")).toBeNull();
    expect(phSpeak).not.toHaveBeenCalled();
    fireEvent.press(ph.getByTestId("k-speak-choice-c1"));
    expect(phSpeak).toHaveBeenCalledWith("sun");
  });
});
