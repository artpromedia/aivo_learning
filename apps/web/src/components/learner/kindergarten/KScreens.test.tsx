// @vitest-environment jsdom
/**
 * K screens (docs/frontend/k-screens): fail-closed states, no answer-key or
 * "wrong" states, honest save/voice copy, and every locale carrying the keys.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { renderWithIntl, messagesFor, WEB_LOCALES, type IntlRender } from "@/test/render-with-intl";
import { KFacilitatorObservation, KLessonComplete, KLessonStep, KParentProgress, KRubricReview, type KStep } from "./index";

let r: IntlRender | null = null;
afterEach(() => {
  r?.unmount();
  r = null;
});

const step = (over: Partial<KStep> = {}): KStep => ({
  stepId: "s1", taskId: "math-k-form-01", taskVersion: 1, phase: "formative_check", interaction: "multiple_choice",
  functioningLevel: "STANDARD", prompt: "How many apples are in this row?", supports: [], assets: [],
  choices: [{ id: "c1", label: "4" }, { id: "c2", label: "5" }, { id: "c3", label: "6" }], ...over,
});

const q = (id: string) => r!.container.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement | null;
const click = async (id: string) => act(async () => q(id)!.click());

describe("KLessonStep", () => {
  it("gates Check, sends only identity + the learner's work, and shows server feedback", async () => {
    const onSubmit = vi.fn(async () => ({ ok: true as const, data: { result: "incorrect" as const, nextStepId: "reteach-1" } }));
    const onContinue = vi.fn();
    r = await renderWithIntl(<KLessonStep onSkip={() => {}} step={step()} tutorName="Nova" onSubmit={onSubmit} onContinue={onContinue} />);
    expect(q("k-submit")!.disabled).toBe(true);
    await click("k-choice-c1");
    await click("k-submit");
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ taskId: "math-k-form-01", taskVersion: 1, choiceId: "c1" }));
    expect(JSON.stringify(onSubmit.mock.calls[0])).not.toMatch(/correct/);
    expect(q("k-feedback-tryTogether")).not.toBeNull();
    expect(r.container.textContent?.toLowerCase()).not.toMatch(/wrong|incorrect/);
    await act(async () => (r!.container.querySelectorAll("button")[r!.container.querySelectorAll("button").length - 1] as HTMLButtonElement).click());
    expect(onContinue).toHaveBeenCalledWith("reteach-1");
    expect(r.intlErrors).toEqual([]);
  });

  it("never reveals correctness on a summative", async () => {
    const onSubmit = vi.fn(async () => ({ ok: true as const, data: { result: "correct" as const, nextStepId: null } }));
    r = await renderWithIntl(<KLessonStep onSkip={() => {}} step={step({ phase: "summative" })} tutorName="Nova" onSubmit={onSubmit} onContinue={() => {}} onHelp={() => {}} />);
    expect(r.container.textContent).not.toContain("Help me");
    await click("k-choice-c2");
    await click("k-submit");
    expect(q("k-feedback-teacherWillCheck")).not.toBeNull();
    expect(q("k-feedback-celebrate")).toBeNull();
  });

  it("reports a changed task and a failed send without losing the answer", async () => {
    const onTaskChanged = vi.fn();
    const onSubmit = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 409, error: "SURFACE_TASK_CHANGED" })
      .mockResolvedValueOnce({ ok: false, status: 503, error: "unavailable" });
    r = await renderWithIntl(<KLessonStep onSkip={() => {}} step={step()} tutorName="Nova" onSubmit={onSubmit} onContinue={() => {}} onTaskChanged={onTaskChanged} />);
    await click("k-choice-c2");
    await click("k-submit");
    expect(q("k-notice-taskChanged")).not.toBeNull();
    expect(onTaskChanged).toHaveBeenCalledOnce();
    await click("k-submit");
    expect(q("k-notice-submitFailed")).not.toBeNull();
    expect(q("k-submit")!.textContent).toBe("Try again");
  });

  it("answers voice items by tapping until speech capture exists, and never reads a decoding item aloud", async () => {
    r = await renderWithIntl(
      <KLessonStep onSkip={() => {}} step={step({ interaction: "voice", readAloudSuppressed: true })} tutorName="Sage" voiceState="available" onSubmit={vi.fn()} onContinue={() => {}} onSpeak={vi.fn()} />,
    );
    expect(q("k-voice-tap-instead")).not.toBeNull();
    expect(q("k-read-aloud-held")).not.toBeNull();
    expect(r.container.textContent).not.toContain("Hear it again");
  });

  it("keeps the touch trace and gates drag/draw until the learner acts", async () => {
    const onSubmit = vi.fn(async () => ({ ok: true as const, data: { result: "correct" as const, nextStepId: null } }));
    r = await renderWithIntl(
      <KLessonStep
        onSkip={() => {}}
        step={step({ countTargets: [{ id: "a1", label: "apple 1" }, { id: "a2", label: "apple 2" }] })}
        tutorName="Nova" onSubmit={onSubmit} onContinue={() => {}}
      />,
    );
    await click("k-count-a1");
    await click("k-count-a1");
    expect(r.container.textContent).toContain("Touched 1 of 2");
    await click("k-choice-c1");
    await click("k-submit");
    expect((onSubmit.mock.calls[0] as unknown as [{ touchTrace: unknown[] }])[0].touchTrace).toHaveLength(2);
    r.unmount();

    r = await renderWithIntl(
      <KLessonStep onSkip={() => {}} step={step({ interaction: "drag_drop", phase: "independent_practice", choices: [{ id: "sq", label: "□" }], bins: [{ id: "squares", label: "squares" }] })} tutorName="Nova" onSubmit={onSubmit} onContinue={() => {}} />,
    );
    expect(q("k-submit")!.disabled).toBe(true);
    expect(q("k-submit")!.textContent).toBe("Done");
    await click("k-item-sq");
    await click("k-bin-squares");
    expect(q("k-submit")!.disabled).toBe(false);
    r.unmount();

    r = await renderWithIntl(<KLessonStep onSkip={() => {}} step={step({ interaction: "draw", phase: "independent_practice" })} tutorName="Nova" onSubmit={onSubmit} onContinue={() => {}} />);
    expect(q("k-draw-unavailable")).not.toBeNull();
    expect(q("k-submit")!.disabled).toBe(true);
  });

  it("C7: speaks eligible choices and bins without selecting/placing, holds print-target choices, and never passes phoneme slashes to TTS", async () => {
    const onSpeak = vi.fn();
    r = await renderWithIntl(
      <KLessonStep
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
        onSubmit={vi.fn()}
        onContinue={() => {}}
        onSpeak={onSpeak}
      />,
    );
    expect(q("k-speak-choice-c-print")).toBeNull();
    expect(q("k-speak-choice-c-pic")).not.toBeNull();
    expect(q("k-speak-bin-b1")).not.toBeNull();
    await click("k-speak-choice-c-pic");
    await click("k-speak-bin-b1");
    expect(onSpeak).toHaveBeenNthCalledWith(1, "A fish");
    expect(onSpeak).toHaveBeenNthCalledWith(2, "Short o");
    expect(q("k-item-c-pic")!.getAttribute("aria-pressed")).toBe("false");
    r.unmount();

    const phonemeSpeak = vi.fn();
    r = await renderWithIntl(
      <KLessonStep
        onSkip={() => {}}
        step={step({
          prompt: "Blend the sounds /s/ /u/ /n/.",
          choices: [{ id: "c1", label: "sun" }, { id: "c2", label: "/m/" }],
        })}
        tutorName="Sage"
        onSubmit={vi.fn()}
        onContinue={() => {}}
        onSpeak={phonemeSpeak}
      />,
    );
    expect(q("k-phoneme-adult-note")).not.toBeNull();
    expect(q("k-speak-choice-c2")).toBeNull();
    expect(r.container.textContent).not.toContain("Hear it again");
    expect(phonemeSpeak).not.toHaveBeenCalled();
    await click("k-speak-choice-c1");
    expect(phonemeSpeak).toHaveBeenCalledTimes(1);
    expect(phonemeSpeak).toHaveBeenCalledWith("sun");
  });
});

describe("KLessonStep voice-only items", () => {
  it("offers a skip, not an unanswerable tap, for a free-response voice item without capture", async () => {
    const onSkip = vi.fn();
    r = await renderWithIntl(
      <KLessonStep onSkip={onSkip} step={step({ interaction: "voice", choices: [] })} tutorName="Nova" voiceState="unavailable" onSubmit={vi.fn()} onContinue={() => {}} />,
    );
    expect(q("k-voice-only")).not.toBeNull();
    expect(q("k-voice-tap-instead")).toBeNull();
    expect(q("k-submit")).toBeNull();
    await click("k-skip");
    expect(onSkip).toHaveBeenCalledWith("s1");
  });
});

describe("KLessonStep visual content", () => {
  it("shows the authored picture the question is about, with alt text as the fallback", async () => {
    const svg = "<svg xmlns='http://www.w3.org/2000/svg'><circle r='5'/></svg>";
    r = await renderWithIntl(
      <KLessonStep
        onSkip={() => {}}
        step={step({ assets: [{ id: "img-five-apples", alt: "Five red apples in a row.", svg }, { id: "img-x", alt: "Two blue dots." }] })}
        tutorName="Nova" onSubmit={vi.fn()} onContinue={() => {}}
      />,
    );
    const img = r.container.querySelector('[data-testid="k-assets"] img') as HTMLImageElement;
    expect(img.alt).toBe("Five red apples in a row.");
    expect(img.src.startsWith("data:image/svg+xml")).toBe(true);
    expect(r.container.querySelector('[data-testid="k-assets"]')!.textContent).toContain("Two blue dots.");
  });
});

describe("K completion, facilitator, parent and teacher screens", () => {
  it("says saved only after delivery, and counts only unaided work", async () => {
    const outcomes = [
      { stepId: "a", phase: "guided_practice" as const, result: "correct" as const, supported: false },
      { stepId: "b", phase: "independent_practice" as const, result: "correct" as const, supported: false },
    ];
    r = await renderWithIntl(<KLessonComplete outcomes={outcomes} delivery="pending" onHome={() => {}} onAgain={() => {}} />);
    expect(q("k-save-saving")).not.toBeNull();
    expect(r.container.textContent).toContain("You did 1 on your own.");
    await r.rerender(<KLessonComplete outcomes={outcomes} delivery="delivered" onHome={() => {}} onAgain={() => {}} />);
    expect(q("k-save-saved")).not.toBeNull();
  });

  it("fails closed without the K6 observation endpoint and saves a ladder level when it exists", async () => {
    r = await renderWithIntl(<KFacilitatorObservation learnerName="Maya" setup="Make two piles." />);
    expect(q("k-facilitator-unavailable")).not.toBeNull();
    r.unmount();
    const onSave = vi.fn(async () => ({ ok: true as const, data: {} }));
    r = await renderWithIntl(<KFacilitatorObservation learnerName="Maya" setup="Make two piles." onSave={onSave} />);
    expect(q("k-facilitator-save")!.disabled).toBe(true);
    await click("k-ladder-prompted");
    await click("k-facilitator-save");
    expect(onSave).toHaveBeenCalledWith("prompted");
    expect(q("k-facilitator-saved")).not.toBeNull();
  });

  it("shows a non-retryable consent alert when guardian consent is missing", async () => {
    for (const error of ["guardian_consent_required", "COPPA_CONSENT_REQUIRED"]) {
      const onSave = vi.fn(async () => ({ ok: false as const, status: 409, error }));
      r = await renderWithIntl(<KFacilitatorObservation learnerName="Maya" setup="Make two piles." onSave={onSave} />);
      await click("k-ladder-independent");
      await click("k-facilitator-save");
      expect(q("k-facilitator-consent-required")).not.toBeNull();
      expect(q("k-facilitator-save")).toBeNull();
      expect(q("k-ladder-independent")!.disabled).toBe(true);
      r.unmount();
    }
  });

  it("renders each parent section independently and keeps PreK separate", async () => {
    r = await renderWithIntl(
      <KParentProgress
        learnerName="Maya"
        subjects={{ ok: false, status: 503 }}
        prek={{ ok: true, data: [{ subject: "math", title: "Counting", status: "emerging" }] }}
        tryAtHome={{ ok: true, data: [{ taskId: "t1", title: "Math at snack time", body: "Give each person one cracker." }] }}
        onRetry={() => {}}
      />,
    );
    expect(q("k-progress-failed-subjects")).not.toBeNull();
    expect(q("k-prek-panel")!.textContent).toContain("Adult-reported");
    expect(q("k-try-t1")).not.toBeNull();
    expect(r.container.textContent).not.toMatch(/%|percentile|grade equivalent/i);
  });

  it("enables Confirm only when every criterion is scored and shows a concurrent decision read-only", async () => {
    const levels = [1, 2, 3].map((s) => ({ score: s as 1 | 2 | 3, label: ["Emerging", "Developing", "Secure"][s - 1]!, descriptor: "" }));
    const onDecide = vi.fn(async () => ({ ok: false as const, status: 409, error: "review_already_decided", decidedBy: "Ms. Lee" }));
    r = await renderWithIntl(
      <KRubricReview
        review={{ responseId: "r1", learnerName: "Maya R.", title: "Show all your counting", answer: "5", touches: 5, objects: 5,
          criteria: [{ id: "one-to-one", description: "Counts each object once", levels }, { id: "cardinality", description: "Last word is the quantity", levels }] }}
        onDecide={onDecide}
      />,
    );
    await click("k-rubric-one-to-one-3");
    expect(q("k-review-confirm")!.disabled).toBe(true);
    await click("k-rubric-cardinality-2");
    await click("k-review-confirm");
    expect(onDecide).toHaveBeenCalledWith({ "one-to-one": 3, cardinality: 2 }, "confirm");
    expect(q("k-review-already")!.textContent).toContain("Ms. Lee");
    expect(q("k-review-confirm")).toBeNull();
  });

  it("every web locale carries every K key", async () => {
    for (const locale of WEB_LOCALES) {
      const messages = await messagesFor(locale);
      const fac = (messages as { learner?: { kindergarten?: { facilitator?: Record<string, unknown> } } }).learner?.kindergarten?.facilitator;
      expect(typeof fac?.consentRequired, locale).toBe("string");
      expect(String(fac?.consentRequired ?? "").length, locale).toBeGreaterThan(0);
      const one = await renderWithIntl(
        <>
          <KLessonStep onSkip={() => {}} step={step({ interaction: "voice", countTargets: [{ id: "a", label: "a" }] })} tutorName="Nova" onSubmit={vi.fn()} onContinue={() => {}} onSpeak={() => {}} onHelp={() => {}} />
          <KLessonComplete outcomes={[]} delivery="retrying" nextLessonTitle="Next" onHome={() => {}} onAgain={() => {}} />
          <KFacilitatorObservation learnerName="Maya" setup="x" onSave={vi.fn()} />
          <KParentProgress learnerName="Maya" subjects={{ ok: true, data: [{ subject: "math", title: "Math", skills: [{ skillId: "s", title: "Count", status: "secure", independentCount: 1, supportedCount: 0, teacherChecked: true }] }] }}
            prek={{ ok: true, data: [{ subject: "math", title: "Counting", status: "observed_independent" }] }} tryAtHome={{ ok: true, data: [] }} />
        </>,
        { locale, messages },
      );
      expect(one.intlErrors, locale).toEqual([]);
      one.unmount();
    }
  });
});
