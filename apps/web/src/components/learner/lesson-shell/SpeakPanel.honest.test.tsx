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
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Step, TutorShellIdentity } from "@aivo/lesson-shell";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next-intl", () => ({
  useTranslations: () => {
    const t = (key: string, vals?: Record<string, unknown>) =>
      vals ? `${key}:${JSON.stringify(vals)}` : key;
    t.raw = (key: string) => key;
    return t;
  },
}));

const speechState = { supported: false, listening: false, start: vi.fn(), stop: vi.fn() };
vi.mock("@/lib/useSpeech", () => ({
  useSpeechRecognition: () => speechState,
}));

import { SpeakPanel } from "./SpeakPanel";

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
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

function render(realSpeechCapture: boolean, onAnswer = vi.fn()) {
  act(() => {
    root.render(
      <SpeakPanel
        step={step}
        tutor={tutor}
        awaitingNext={false}
        largeText={false}
        realSpeechCapture={realSpeechCapture}
        onAnswer={onAnswer}
        onVoiceUnsupported={vi.fn()}
      />,
    );
  });
  return onAnswer;
}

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
});

describe("SpeakPanel capture mode (flag AND consent, resolved upstream)", () => {
  it("renders the real mic when capture is on and supported", () => {
    speechState.supported = true;
    render(true);
    expect(container.querySelector('[aria-label="a11y.micButton"]')).toBeTruthy();
    expect(container.textContent).not.toContain("sayItPractice");
    speechState.supported = false;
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
    const icon = Array.from(container.querySelectorAll('[aria-hidden="true"]')).find(
      (el) => el.textContent === "🎤",
    );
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
