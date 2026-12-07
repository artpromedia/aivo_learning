// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ClientStep, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { ChoiceGrid } from "../ChoiceGrid";
import { IdleCheckInPrompt } from "../IdleCheckInPrompt";
import {
  DEFAULT_SPEECH_RATE,
  getDefaultSpeechRate,
  setDefaultSpeechRate,
  useSpeech,
} from "@/lib/useSpeech";
import type { AdultNotifyOutcome } from "@/lib/api/learner-notify";

const notifyMyAdultMock = vi.fn<
  (input: { learnerId: string; reason: string }) => Promise<AdultNotifyOutcome>
>();

vi.mock("@/lib/api/learner-notify", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/learner-notify")>(
    "@/lib/api/learner-notify",
  );
  return {
    ...actual,
    notifyMyAdult: (input: { learnerId: string; reason: string }) => notifyMyAdultMock(input),
  };
});

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => (key: string, values?: Record<string, string>) => {
    const map: Record<string, string> = {
      "learner.lesson.confirmSubmit.confirmAction": "Confirm answer",
      "learner.lesson.confirmSubmit.changeChoice": "Change choice",
      "learner.lesson.confirmSubmit.selectedPrompt": `Selected: ${values?.choice ?? ""}`,
      "learner.lesson.confirmSubmit.dwelling": "Confirming...",
      "learner.lesson.a11y.choiceCorrect": "Correct",
      "learner.lesson.a11y.choiceTryAgain": "Try again",
      "learner.lesson.idleCheckIn.title": "Are you OK?",
      "learner.lesson.idleCheckIn.body": "You have been quiet for a bit.",
      "learner.lesson.idleCheckIn.yes": "Yes",
      "learner.lesson.idleCheckIn.needBreak": "I need a break",
      "learner.lesson.idleCheckIn.needHelp": "I need help",
      "learner.lesson.idleCheckIn.notifyingAdult": "Letting your adult know...",
      "learner.lesson.idleCheckIn.adultNotified": "We let your adult know.",
      "learner.lesson.idleCheckIn.adultNotifiedNames": `We let ${values?.names ?? ""} know.`,
      "learner.calm.adult.roles.school_nurse": "the school nurse",
      "learner.calm.adult.roles.teacher": "your teacher",
      "learner.calm.adult.queuedWaiting": "Queued to send.",
      "learner.calm.adult.noAdult": "No adult set up.",
      "learner.calm.adult.failed": "Did not send.",
    };
    const full = ns ? `${ns}.${key}` : key;
    return map[full] ?? full;
  },
}));

const tutor: TutorShellIdentity = {
  slug: "homework",
  name: "Astra",
  emoji: "🚀",
  subject: "Math",
  color: "#7C5CFC",
  tint: "#F3EFFF",
  border: "#E3D9FF",
  promise: "We solve together",
  shell: "default",
};

function mcqStep(): ClientStep {
  return {
    id: "step-ag15",
    stage: "practice",
    kind: "mcq",
    prompt: "Which is larger?",
    hintCount: 1,
    choices: [{ t: "One half" }, { t: "One third" }, { t: "One quarter" }],
  };
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  notifyMyAdultMock.mockReset();
  setDefaultSpeechRate(DEFAULT_SPEECH_RATE);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.useRealTimers();
  setDefaultSpeechRate(DEFAULT_SPEECH_RATE);
});

describe("AG15 — ChoiceGrid confirmBeforeSubmit + eye-gaze dwell-to-confirm (PX1)", () => {
  it("selects first without submitting, then submits only after Confirm is pressed", () => {
    const onPick = vi.fn();
    act(() => {
      root.render(
        <ChoiceGrid
          step={mcqStep()}
          phase="idle"
          awaitingNext={false}
          tutor={tutor}
          largeText={false}
          reducedOn={false}
          confirmBeforeSubmit
          onPick={onPick}
        />,
      );
    });

    const buttons = Array.from(container.querySelectorAll("button"));
    const firstChoice = buttons.find((b) => b.textContent?.includes("One half"))!;
    act(() => {
      firstChoice.click();
    });

    // Not submitted yet; confirmation bar is visible.
    expect(onPick).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="choice-confirm-bar"]')).not.toBeNull();
    expect(firstChoice.getAttribute("data-pending-confirm")).toBe("true");

    // Cancel clears pending selection without submitting.
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="choice-confirm-cancel"]')?.click();
    });
    expect(onPick).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="choice-confirm-bar"]')).toBeNull();

    // Select second choice and confirm.
    const secondChoice = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("One third"),
    )!;
    act(() => {
      secondChoice.click();
    });
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="choice-confirm-submit"]')?.click();
    });
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith(1);
  });

  it("does not start dwell on keyboard/scanner focus, names the confirm region, and dwells on pointer enter", () => {
    vi.useFakeTimers();
    const onPick = vi.fn();
    act(() => {
      root.render(
        <ChoiceGrid
          step={mcqStep()}
          phase="idle"
          awaitingNext={false}
          tutor={tutor}
          largeText={false}
          reducedOn={false}
          confirmBeforeSubmit
          dwellMs={900}
          onPick={onPick}
        />,
      );
    });

    const firstChoice = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("One half"),
    )!;
    act(() => {
      firstChoice.click();
    });
    const confirmBar = container.querySelector('[data-testid="choice-confirm-bar"]')!;
    expect(confirmBar.getAttribute("aria-label")).toBe("Confirm answer");

    const confirmBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="choice-confirm-submit"]',
    )!;
    // Scanner or keyboard focus must NOT auto-start dwell.
    act(() => {
      confirmBtn.focus();
      vi.advanceTimersByTime(1500);
    });
    expect(confirmBtn.getAttribute("data-dwell-active")).toBe("false");
    expect(onPick).not.toHaveBeenCalled();

    // Pointer enter starts dwell and submits after dwellMs.
    act(() => {
      confirmBtn.dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));
    });
    expect(confirmBtn.getAttribute("data-dwell-active")).toBe("true");

    act(() => {
      vi.advanceTimersByTime(899);
    });
    expect(onPick).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith(0);
  });
});

describe("AG15 — useSpeech uses saved readAloudRate (PX2)", () => {
  it("applies profile readAloudRate instead of fixed 0.92", () => {
    const spoken: Array<{ text: string; rate: number }> = [];
    class FakeUtterance {
      text: string;
      rate = 1;
      lang = "";
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    const origUtterance = (globalThis as Record<string, unknown>).SpeechSynthesisUtterance;
    const origSynth = window.speechSynthesis;
    (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = FakeUtterance;
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        cancel: vi.fn(),
        speak: (u: FakeUtterance) => {
          spoken.push({ text: u.text, rate: u.rate });
        },
        getVoices: () => [],
      },
    });

    try {
      setDefaultSpeechRate(0.75);
      expect(getDefaultSpeechRate()).toBe(0.75);

      let api: ReturnType<typeof useSpeech> | null = null;
      function Harness({ rate }: { rate?: number }) {
        api = useSpeech(rate !== undefined ? { rate } : undefined);
        return null;
      }

      act(() => {
        root.render(<Harness />);
      });
      act(() => {
        api!.speak("Hello world");
      });
      expect(spoken[0]?.rate).toBe(0.75);

      act(() => {
        root.render(<Harness rate={1.3} />);
      });
      act(() => {
        api!.speak("Faster voice");
      });
      expect(spoken[1]?.rate).toBe(1.3);
      act(() => {
        root.render(null);
      });
    } finally {
      (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = origUtterance;
      Object.defineProperty(window, "speechSynthesis", { configurable: true, value: origSynth });
    }
  });
});

describe("AG15 — IdleCheckInPrompt (HM2)", () => {
  it("offers Yes, I need a break, and I need help and cancels escalation when answered", () => {
    vi.useFakeTimers();
    const onYes = vi.fn();
    const onBreak = vi.fn();
    const onHelp = vi.fn();

    act(() => {
      root.render(
        <IdleCheckInPrompt
          open
          learnerId="learner-42"
          checkWhenUnresponsive
          responseTimeoutMs={10_000}
          onYes={onYes}
          onBreak={onBreak}
          onHelp={onHelp}
        />,
      );
    });

    expect(container.textContent).toContain("Are you OK?");
    expect(container.querySelector('[data-testid="idle-checkin-yes"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="idle-checkin-break"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="idle-checkin-help"]')).not.toBeNull();

    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="idle-checkin-yes"]')?.click();
    });
    expect(onYes).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    expect(notifyMyAdultMock).not.toHaveBeenCalled();
  });

  it("sends unresponsive AdultAlert when checkWhenUnresponsive is enabled and no answer arrives", async () => {
    vi.useFakeTimers();
    notifyMyAdultMock.mockResolvedValue({
      delivery: "sent",
      requestId: "req-unresp-1",
      deliveredTo: [{ role: "school_nurse", name: "Nurse Patel" }],
      pending: 0,
      offline: false,
    });

    act(() => {
      root.render(
        <IdleCheckInPrompt
          open
          learnerId="learner-42"
          checkWhenUnresponsive
          responseTimeoutMs={5_000}
          onYes={vi.fn()}
          onBreak={vi.fn()}
          onHelp={vi.fn()}
        />,
      );
    });

    await act(async () => {
      vi.advanceTimersByTime(5_000);
      await Promise.resolve();
    });

    expect(notifyMyAdultMock).toHaveBeenCalledTimes(1);
    expect(notifyMyAdultMock).toHaveBeenCalledWith({
      learnerId: "learner-42",
      reason: "unresponsive",
    });
    expect(container.querySelector('[data-testid="idle-checkin-alert-status"]')?.textContent).toContain(
      "Nurse Patel",
    );
  });

  it("does not send unresponsive alert when checkWhenUnresponsive is false", () => {
    vi.useFakeTimers();
    act(() => {
      root.render(
        <IdleCheckInPrompt
          open
          learnerId="learner-42"
          checkWhenUnresponsive={false}
          responseTimeoutMs={5_000}
          onYes={vi.fn()}
          onBreak={vi.fn()}
          onHelp={vi.fn()}
        />,
      );
    });

    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(notifyMyAdultMock).not.toHaveBeenCalled();
  });

  it("focuses the primary action on open and dismisses cleanly on Escape", () => {
    const onYes = vi.fn();
    act(() => {
      root.render(
        <IdleCheckInPrompt
          open
          learnerId="learner-42"
          onYes={onYes}
          onBreak={vi.fn()}
          onHelp={vi.fn()}
        />,
      );
    });

    const yesBtn = container.querySelector<HTMLButtonElement>('[data-testid="idle-checkin-yes"]');
    expect(yesBtn).not.toBeNull();
    expect(document.activeElement).toBe(yesBtn);

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onYes).toHaveBeenCalledTimes(1);
  });
});
