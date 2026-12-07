// @vitest-environment jsdom
/**
 * REGRESSION (P1 — AIVO-P1-14): the speak step must never pretend to record.
 *
 * The defect: with real capture off (its state in every environment), the
 * panel rendered a mic button that "recorded" for a 2.4 s setTimeout — mic
 * lit, waveform animating — then submitted { saidAloud: true } as the child's
 * spoken answer. Nothing was captured; a timer was presented to a child as
 * being heard.
 *
 * The honest contract pinned here:
 *   1. practice mode (no capture) renders NO mic and no listening/recording
 *      affordance — it invites the learner to speak and accepts a tap
 *      attestation, immediately and truthfully;
 *   2. the attestation submits { saidAloud: true } as mode "tap" (self-report,
 *      not a transcript);
 *   3. the equal-status type path stays;
 *   4. capture mode still requires BOTH the flag and consent upstream — this
 *      component only ever sees the combined boolean, so here we assert the
 *      capture UI renders only when it is true.
 *
 * Extended for the W2 §5.6 Echo workbench, which added three more ways to lie
 * and must not take any of them:
 *   5. the mic-denied state is reachable ONLY from a real browser permission
 *      error (`permissionDenied` off the recognition hook). No prop, no link,
 *      no "demo: toggle mic permission" control fabricates it;
 *   6. no waveform anywhere — the prototype's bars are a decorative sine curve
 *      (`10 + |sin(i×1.7)|×34`) captioned "Your sound wave"; a level display
 *      that never reads the learner's audio does not ship;
 *   7. the answer-mode choice never takes the type path away: the input stays
 *      mounted in both modes, so "type" is always zero taps and never gated.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Step, TutorShellIdentity } from "@aivo/lesson-shell";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => {
    const t = (key: string, vals?: Record<string, unknown>) =>
      vals ? `${key}:${JSON.stringify(vals)}` : key;
    t.raw = (key: string) => key;
    return t;
  },
}));

const speechState = {
  supported: false,
  eligible: true,
  listening: false,
  captureState: "idle",
  // The real hook's reason channel. `permissionDenied` is set ONLY by the
  // browser reporting not-allowed/service-not-allowed — the panel has no other
  // route into the mic-denied UI.
  permissionDenied: false,
  noSpeechHeard: false,
  start: vi.fn(),
  finish: vi.fn(),
  cancel: vi.fn(),
  stop: vi.fn(),
};
vi.mock("@/lib/useSpeech", () => ({
  useSpeechRecognition: () => speechState,
}));

import { SpeakPanel } from "./SpeakPanel";
import { TalkBar } from "./TalkBar";
import { FeedbackBanner } from "./FeedbackBanner";

const tutor = {
  slug: "nova",
  name: "Nova",
  color: "#7C3AED",
  tint: "#EDE9FE",
  border: "#DDD6FE",
} as unknown as TutorShellIdentity;

const step = {
  id: "s1",
  kind: "speak",
  micSeed: "The cat sat.",
  micLabel: "Say: The cat sat.",
} as unknown as Step;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  Object.assign(speechState, { supported: false, eligible: true, listening: false, captureState: "idle", permissionDenied: false, noSpeechHeard: false });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

function render(
  realSpeechCapture: boolean,
  onAnswer = vi.fn(),
  renderStep: Step = step,
  verdictProps: { answerVerdictKey?: string | null; interpretationRetryKey?: string | null; turnId?: string | null } = {},
) {
  act(() => {
    root.render(
      <SpeakPanel
        step={renderStep}
        tutor={tutor}
        awaitingNext={false}
        largeText={false}
        realSpeechCapture={realSpeechCapture}
        turnId={verdictProps.turnId ?? "turn-1"}
        answerVerdictKey={verdictProps.answerVerdictKey}
        interpretationRetryKey={verdictProps.interpretationRetryKey}
        onAnswer={onAnswer}
        onVoiceUnsupported={vi.fn()}
      />,
    );
  });
  return onAnswer;
}

function renderTalkBar(
  onAnswerText = vi.fn(),
  verdictProps: { answerVerdictKey?: string | null; interpretationRetryKey?: string | null; turnId?: string | null } = {},
) {
  act(() => {
    root.render(
      <TalkBar
        tutor={tutor}
        isSpeakStep
        sessionId="session-1"
        turnId={verdictProps.turnId ?? "turn-1"}
        captureEnabled
        answerVerdictKey={verdictProps.answerVerdictKey}
        interpretationRetryKey={verdictProps.interpretationRetryKey}
        onAnswerText={onAnswerText}
        onChatText={vi.fn()}
      />,
    );
  });
  return onAnswerText;
}

const buttons = () => Array.from(container.querySelectorAll("button"));
const byText = (needle: string) => buttons().find((b) => (b.textContent ?? "").includes(needle));
const click = (el: Element | undefined) => {
  expect(el).toBeTruthy();
  act(() => {
    el!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

describe("SpeakPanel practice mode (no capture consent)", () => {
  it("renders NO mic and no listening/recording affordance", () => {
    render(false);
    // No mic button: the a11y-labelled talk control must be absent entirely.
    expect(container.querySelector('[aria-label="a11y.micButton"]')).toBeNull();
    expect(container.textContent).not.toContain("micListening");
    expect(container.textContent).not.toContain("micTap");
    // The honest invitation renders instead.
    expect(container.textContent).toContain("sayItPractice");
    expect(container.textContent).toContain("Say: The cat sat.");
  });

  it("does not claim that the learner's practice or typed response was checked", () => {
    render(false);
    expect(container.textContent).not.toMatch(/verified pronunciation|pronunciation checked|spoken answer checked/i);
  });

  it("tap attestation submits { saidAloud: true } immediately — no timer, no pretense", () => {
    vi.useFakeTimers();
    try {
      const onAnswer = render(false);
      const attest = Array.from(container.querySelectorAll("button")).find((b) =>
        (b.textContent ?? "").includes("speakFallback"),
      );
      expect(attest).toBeTruthy();
      act(() => {
        attest!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
      // Immediate: the old simulated path waited 2.4s before answering.
      expect(onAnswer).toHaveBeenCalledTimes(1);
      expect(onAnswer).toHaveBeenCalledWith({ saidAloud: true }, "tap");
      act(() => {
        vi.runAllTimers();
      });
      expect(onAnswer).toHaveBeenCalledTimes(1); // and no timer fires later
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the equal-status type path", () => {
    const onAnswer = render(false);
    const input = container.querySelector("input");
    expect(input).toBeTruthy();
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "the cat sat");
      input!.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => {
      input!.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(onAnswer).toHaveBeenCalledWith({ text: "the cat sat" }, "type");
  });

  it.each(["invalid", "ambiguous", "unsupported"] as const)(
    "restores and focuses the submitted text after a %s interpretation retry",
    (status) => {
      const onAnswer = render(false);
      const input = container.querySelector("input")!;
      act(() => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
        setter.call(input, "  1/0  ");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      act(() => {
        input.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      });
      expect(onAnswer).toHaveBeenCalledWith({ text: "1/0" }, "type");
      expect(input.value).toBe("");

      const attemptKey = `numeric-${status}`;
      render(false, onAnswer, step, {
        answerVerdictKey: attemptKey,
        interpretationRetryKey: attemptKey,
      });
      expect(container.querySelector("input")!.value).toBe("1/0");
      expect(document.activeElement).toBe(container.querySelector("input"));
    },
  );

  it("keeps the submitted input cleared after a valid-wrong verdict", () => {
    const onAnswer = render(false);
    const input = container.querySelector("input")!;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "17");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => {
      input.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    render(false, onAnswer, step, { answerVerdictKey: "valid-wrong-attempt", interpretationRetryKey: null });
    expect(container.querySelector("input")!.value).toBe("");
  });

  it("does not restore an earlier submission after the turn changes", () => {
    const onAnswer = render(false);
    const input = container.querySelector("input")!;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "9");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => {
      input.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    render(false, onAnswer, step, { turnId: "turn-2", answerVerdictKey: "previous-turn-answer", interpretationRetryKey: "previous-turn-answer" });
    expect(container.querySelector("input")!.value).toBe("");
  });

  it("restores and focuses TalkBar text after a numeric interpretation retry", () => {
    const onAnswerText = renderTalkBar();
    const input = container.querySelector("input")!;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "120");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(onAnswerText).toHaveBeenCalledWith("120", "type");
    expect(input.value).toBe("");

    renderTalkBar(onAnswerText, { answerVerdictKey: "numeric-attempt", interpretationRetryKey: "numeric-attempt" });
    expect(container.querySelector("input")!.value).toBe("120");
    expect(document.activeElement).toBe(container.querySelector("input"));
  });
});

describe("SpeakPanel capture mode (flag AND consent, resolved upstream)", () => {
  it("renders the real mic when capture is on and supported", () => {
    speechState.supported = true;
    speechState.eligible = true;
    render(true);
    expect(container.querySelector('[aria-label="a11y.micButton"]')).toBeTruthy();
    expect(container.textContent).not.toContain("sayItPractice");
    speechState.supported = false;
  });

  it("keeps SpeakPanel on its typed fallback when policy says capture is ineligible", () => {
    speechState.supported = true;
    speechState.eligible = false;
    render(true);
    expect(container.querySelector('[aria-label="a11y.micButton"]')).toBeNull();
    expect(container.querySelector("input")).toBeTruthy();
    expect(speechState.start).not.toHaveBeenCalled();
  });

  it("keeps TalkBar on its typed fallback when policy says capture is ineligible", () => {
    speechState.supported = true;
    speechState.eligible = false;
    renderTalkBar();
    expect(container.querySelector('[aria-label="voice"]')).toBeNull();
    expect(container.querySelector("input")).toBeTruthy();
    expect(speechState.start).not.toHaveBeenCalled();
  });

  it.each([
    ["invalid", "responseInterpretation.invalid"],
    ["ambiguous", "responseInterpretation.ambiguous"],
    ["unsupported", "responseInterpretation.unsupported"],
  ] as const)("shows neutral guidance for numeric %s and never the retry verdict", (status, key) => {
    act(() => {
      root.render(
        <FeedbackBanner
          phase="wrong"
          text="Incorrect answer"
          responseInterpretation={{
            version: "numeric-interpretation/v1",
            raw: "not-a-number",
            grammar: { version: "numeric/v1", decimal: "." },
            status,
            reason: "raw_parser_reason_must_not_render",
            value: null,
            unit: null,
          }}
        />,
      );
    });
    expect(container.querySelector('[data-testid="response-interpretation-guidance"]')?.textContent).toBe(key);
    expect(container.textContent).not.toContain("Incorrect answer");
    expect(container.textContent).not.toContain("raw_parser_reason_must_not_render");
  });

  it("uses participation copy instead of a verdict for unscored speech", () => {
    act(() => {
      root.render(
        <FeedbackBanner
          phase="wrong"
          text="Incorrect answer"
          responseInterpretation={{
            version: "speech-interpretation/v1",
            raw: null,
            status: "unscored",
            reason: "qualified_scorer_required",
          }}
        />,
      );
    });
    expect(container.querySelector('[data-testid="response-interpretation-guidance"]')?.textContent).toBe("responseInterpretation.unscoredSpeech");
    expect(container.textContent).not.toContain("Incorrect answer");
    expect(container.textContent).not.toContain("qualified_scorer_required");
  });

  it("renders the honest unsupported note when capture is on but the device cannot listen", () => {
    speechState.supported = false;
    render(true);
    expect(container.querySelector('[aria-label="a11y.micButton"]')).toBeNull();
    expect(container.textContent).toContain("states.voiceTitle");
  });

  // Design: AIVO Design Program Spec 3 §2 — the truthful unavailable state.
  it("unsupported branch is the truthful UnavailableCard: alternate first, icon + words, announced once politely", async () => {
    speechState.supported = false;
    render(true);
    await act(async () => {
      await Promise.resolve();
    });
    // Names the thing, never the system; body externalizes.
    expect(container.textContent).toContain("states.voiceTitle");
    expect(container.textContent).toContain("states.voiceSub");
    // Icon + words, never color alone.
    const icon = container.querySelector('[role="group"] svg[aria-hidden="true"]');
    expect(icon).toBeTruthy();
    // The alternate is the FIRST button in the card and carries the CTA copy.
    const card = container.querySelector('[role="group"]');
    expect(card).toBeTruthy();
    const cardButtons = Array.from(card!.querySelectorAll("button"));
    expect(cardButtons).toHaveLength(1); // no retry: mic support is static on a device
    expect(cardButtons[0].textContent).toBe("states.voiceCta");
    // Announced once via a polite live region — calm, not an alert.
    const region = container.querySelector('[aria-live="polite"]');
    expect(region?.textContent).toContain("states.voiceTitle");
    expect(container.querySelector('[aria-live="assertive"]')).toBeNull();
    // The alternate CTA moves the learner to the always-present type path.
    act(() => {
      cardButtons[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(document.activeElement).toBe(container.querySelector("input"));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// W2 §5.6 — the Echo workbench.
// ─────────────────────────────────────────────────────────────────────────────

const cueStep = {
  ...(step as unknown as Record<string, unknown>),
  mouthCue: { glyph: "👄", sound: "s", tip: "Teeth almost together, air slides out slowly." },
} as unknown as Step;

describe("SpeakPanel mic-denied state (§5.6)", () => {
  it("is NOT reachable while the browser has reported no denial", () => {
    speechState.supported = true;
    render(true);
    expect(container.textContent).not.toContain("echo.micDeniedTitle");
    expect(container.querySelector('[aria-label="a11y.micButton"]')).toBeTruthy();
  });

  it("appears only when the recognition hook reports a REAL permission denial", () => {
    speechState.supported = true;
    speechState.permissionDenied = true;
    render(true);
    // The capture UI is gone — no mic, no listening state.
    expect(container.querySelector('[aria-label="a11y.micButton"]')).toBeNull();
    expect(container.textContent).not.toContain("micListening");
    expect(container.textContent).toContain("echo.micDeniedTitle");
    expect(container.textContent).toContain("echo.micDeniedBody");
  });

  it("ships NO control that fabricates a permission state (the prototype's demo toggle)", () => {
    speechState.supported = true;
    speechState.permissionDenied = true;
    render(true);
    const labels = [...buttons(), ...Array.from(container.querySelectorAll("a"))]
      .map((el) => (el.textContent ?? "").toLowerCase());
    expect(labels.some((l) => l.includes("demo"))).toBe(false);
    expect(labels.some((l) => l.includes("toggle mic"))).toBe(false);
  });

  it('"How to turn it on" reveals real instructions, not a description of instructions', () => {
    speechState.supported = true;
    speechState.permissionDenied = true;
    render(true);
    const howTo = byText("echo.micDeniedHowToCta");
    expect(howTo).toBeTruthy();
    expect(howTo!.getAttribute("aria-expanded")).toBe("false");
    // Nothing is shown until asked.
    expect(container.textContent).not.toContain("echo.howToStep1");
    click(howTo);
    expect(byText("echo.micDeniedHowToCta")!.getAttribute("aria-expanded")).toBe("true");
    // The actual steps a grown-up follows — all of them, in the panel.
    for (const key of ["echo.howToStep1", "echo.howToStep2", "echo.howToStep3", "echo.howToStep4"]) {
      expect(container.textContent).toContain(key);
    }
    // …and the honest note that AIVO cannot flip this itself.
    expect(container.textContent).toContain("echo.howToNote");
    // Focus lands on the instructions, so keyboard/switch users reach them.
    expect(document.activeElement).toBe(container.querySelector("#echo-mic-howto"));
  });

  it('"Practice by tapping" is the PRIMARY CTA and really moves the learner to the tap path', () => {
    speechState.supported = true;
    speechState.permissionDenied = true;
    render(true);
    const card = container.querySelector('[role="group"]');
    expect(card).toBeTruthy();
    const cardButtons = Array.from(card!.querySelectorAll("button"));
    // Alternate first and alone inside the card; the grown-up disclosure sits
    // outside it and never outranks the learner's way forward.
    expect(cardButtons).toHaveLength(1);
    expect(cardButtons[0].textContent).toBe("echo.micDeniedTapCta");
    click(cardButtons[0]);
    expect(document.activeElement).toBe(byText("speakFallback"));
  });

  it("still submits the tap attestation truthfully while denied", () => {
    speechState.supported = true;
    speechState.permissionDenied = true;
    const onAnswer = render(true);
    click(byText("speakFallback"));
    expect(onAnswer).toHaveBeenCalledWith({ saidAloud: true }, "tap");
  });
});

describe("SpeakPanel — no waveform anywhere (§5.6)", () => {
  it("renders nothing labelled as the learner's sound wave, in any state", () => {
    for (const setup of [
      () => {},
      () => {
        speechState.supported = true;
      },
      () => {
        speechState.supported = true;
        speechState.listening = true;
      },
      () => {
        speechState.supported = true;
        speechState.permissionDenied = true;
      },
    ]) {
      Object.assign(speechState, { supported: false, listening: false, permissionDenied: false });
      setup();
      const local = document.createElement("div");
      document.body.appendChild(local);
      const localRoot = createRoot(local);
      act(() => {
        localRoot.render(
          <SpeakPanel
            step={step}
            tutor={tutor}
            awaitingNext={false}
            largeText={false}
            realSpeechCapture={speechState.supported}
            onAnswer={vi.fn()}
            onVoiceUnsupported={vi.fn()}
          />,
        );
      });
      expect(local.querySelector('[aria-label*="sound wave" i]')).toBeNull();
      expect(local.querySelector('[role="img"]')).toBeNull();
      act(() => localRoot.unmount());
      local.remove();
    }
  });
});

describe("SpeakPanel mouth cue (§5.6)", () => {
  it("renders in practice mode — it is instruction, not capture", () => {
    render(false, vi.fn(), cueStep);
    const glyph = Array.from(container.querySelectorAll('[aria-hidden="true"]')).find(
      (el) => el.textContent === "👄",
    );
    expect(glyph).toBeTruthy();
    expect(container.textContent).toContain("s");
    expect(container.textContent).toContain("Teeth almost together, air slides out slowly.");
  });

  it("renders in capture mode too", () => {
    speechState.supported = true;
    render(true, vi.fn(), cueStep);
    expect(container.textContent).toContain("Teeth almost together, air slides out slowly.");
  });

  it("the glyph is decorative — the tip carries the meaning for screen readers", () => {
    render(false, vi.fn(), cueStep);
    const glyph = Array.from(container.querySelectorAll("span")).find((el) => el.textContent === "👄");
    expect(glyph?.getAttribute("aria-hidden")).toBe("true");
    // The tip is real text, not an aria-label on the glyph.
    const tip = Array.from(container.querySelectorAll("p")).find(
      (el) => el.textContent === "Teeth almost together, air slides out slowly.",
    );
    expect(tip).toBeTruthy();
    expect(tip!.getAttribute("aria-hidden")).toBeNull();
  });

  it("is absent when the step authors no cue — never invented", () => {
    render(false);
    expect(Array.from(container.querySelectorAll("span")).some((el) => el.textContent === "👄")).toBe(false);
  });
});

describe("SpeakPanel answer-mode choice (§5.2/§5.6)", () => {
  it("offers Type and Say-it as a choice, with Type first", () => {
    render(false);
    const group = container.querySelector('[role="radiogroup"]');
    expect(group).toBeTruthy();
    const radios = Array.from(group!.querySelectorAll('[role="radio"]'));
    expect(radios).toHaveLength(2);
    expect(radios[0].textContent).toContain("echo.answerModeType");
    expect(radios[1].textContent).toContain("echo.answerModeSay");
  });

  it("keeps the type input mounted in BOTH modes — typing is never taken away", () => {
    const onAnswer = render(false);
    expect(container.querySelector("input")).toBeTruthy();
    click(byText("echo.answerModeType"));
    const input = container.querySelector("input");
    expect(input).toBeTruthy();
    // Choosing Type focuses it — one control, real effect.
    expect(document.activeElement).toBe(input);
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "sun");
      input!.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => {
      input!.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(onAnswer).toHaveBeenCalledWith({ text: "sun" }, "type");
  });

  it("Say it is reachable again in one tap and restores the speak path", () => {
    render(false);
    click(byText("echo.answerModeType"));
    expect(container.textContent).not.toContain("sayItPractice");
    click(byText("echo.answerModeSay"));
    expect(container.textContent).toContain("sayItPractice");
    expect(byText("speakFallback")).toBeTruthy();
  });

  it("the Say-it toggle uses its speech icon without implying microphone capture", () => {
    render(false);
    const sayIt = byText("echo.answerModeSay");
    expect(sayIt!.textContent).not.toContain("🎙");
    expect(sayIt!.querySelector("svg.lucide-message-circle")).not.toBeNull();
    expect(sayIt!.querySelector("svg.lucide-mic")).toBeNull();
  });
});

describe("SpeakPanel reassurance line (§5.6)", () => {
  it("shows in practice mode", () => {
    render(false);
    expect(container.textContent).toContain("echo.noTimers");
  });

  it("shows in capture mode", () => {
    speechState.supported = true;
    render(true);
    expect(container.textContent).toContain("echo.noTimers");
  });

  it("is withheld where the learner cannot try — denied and unsupported", () => {
    speechState.supported = true;
    speechState.permissionDenied = true;
    render(true);
    expect(container.textContent).not.toContain("echo.noTimers");

    act(() => root.unmount());
    container.remove();
    Object.assign(speechState, { supported: false, permissionDenied: false });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    render(true);
    expect(container.textContent).not.toContain("echo.noTimers");
  });
});

describe("SpeakPanel no-speech feedback (§5.6)", () => {
  it("reports 'I heard nothing' as its own state, never as a denial", () => {
    speechState.supported = true;
    speechState.noSpeechHeard = true;
    render(true);
    expect(container.textContent).toContain("echo.noSpeechHeard");
    expect(container.textContent).not.toContain("echo.micDeniedTitle");
    expect(container.querySelector('[aria-label="a11y.micButton"]')).toBeTruthy();
  });
});

describe("SpeakPanel word prediction on check steps (Finding 3)", () => {
  it("never leaks hidden step.micSeed words into WordPredictionBar while modelHidden is true", () => {
    render(false, undefined, {
      ...step,
      isCheck: true,
      prompt: "Say the word for this picture.",
      micSeed: "xylophone",
    });
    const input = container.querySelector("input")!;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "xyl");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(container.querySelector('[data-testid="word-prediction-xylophone"]')).toBeNull();
  });
});
