// @vitest-environment jsdom
/**
 * Contract tests for UnavailableCard.
 * Design: AIVO Design Program Spec 3 §2 — the truthful unavailable state.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { UnavailableCard, type UnavailableCardProps, type UnavailableEvidence } from "./UnavailableCard.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

const baseProps: UnavailableCardProps = {
  toolName: "The microphone isn't ready right now",
  body: "No problem — we can keep going another way while it gets sorted out.",
  alternateLabel: "Keep going with tap & type",
  onAlternate: () => {},
  icon: "🎤",
  announce: "The microphone isn't ready right now. We can keep going another way.",
};

function render(props: Partial<UnavailableCardProps> = {}) {
  act(() => {
    root.render(<UnavailableCard {...baseProps} {...props} />);
  });
}

function buttons(): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll("button"));
}

function liveRegion(): HTMLElement {
  const region = container.querySelector('[aria-live="polite"]');
  expect(region).toBeTruthy();
  return region as HTMLElement;
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe("UnavailableCard — truthful unavailable contract", () => {
  it("renders the alternate as the primary CTA, BEFORE retry in DOM order", () => {
    render({ retryLabel: "Try the microphone again", onRetry: async () => ({ available: false }) });
    const [first, second] = buttons();
    expect(first.textContent).toBe("Keep going with tap & type");
    expect(second.textContent).toBe("Try the microphone again");
    // Primary carries the accent fill; retry is the quiet outlined secondary.
    expect(first.style.background).toContain("--aivo-primary");
    expect(second.style.background).toBe("transparent");
  });

  it("meets the learner hit target on every button", () => {
    render({ retryLabel: "Try again", onRetry: async () => ({ available: false }) });
    for (const b of buttons()) {
      expect(b.style.minHeight).toBe("var(--learner-hit-target, 48px)");
    }
  });

  it("fires onAlternate when the primary CTA is pressed", () => {
    const onAlternate = vi.fn();
    render({ onAlternate });
    act(() => {
      buttons()[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onAlternate).toHaveBeenCalledTimes(1);
  });

  it("honest retry: still-unavailable settles the card and HIDES retry — no loop", async () => {
    const onRetry = vi.fn(async () => ({ available: false }));
    render({ retryLabel: "Try again", onRetry, settledCopy: "Let's stick with this way for today." });
    act(() => {
      buttons()[1].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await flush();
    expect(onRetry).toHaveBeenCalledTimes(1);
    // Retry is gone — only the alternate remains.
    expect(buttons()).toHaveLength(1);
    expect(buttons()[0].textContent).toBe("Keep going with tap & type");
    // The settled state is carried in WORDS, not color.
    expect(container.textContent).toContain("Let's stick with this way for today.");
  });

  it("honest retry: recovery does not settle (the caller unmounts and restores the real thing)", async () => {
    const onRetry = vi.fn(async () => ({ available: true }));
    render({ retryLabel: "Try again", onRetry });
    act(() => {
      buttons()[1].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await flush();
    expect(buttons()).toHaveLength(2); // retry still offered; card not settled
    expect(container.textContent).not.toContain("Let's stick with this way");
  });

  it("a retry probe that throws settles honestly instead of looping", async () => {
    const onRetry = vi.fn(async () => {
      throw new Error("probe failed");
    });
    render({ retryLabel: "Try again", onRetry });
    act(() => {
      buttons()[1].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await flush();
    expect(buttons()).toHaveLength(1);
    expect(container.textContent).toContain("Let's stick with this way for today.");
  });

  it("announces once politely and never re-announces on re-render", async () => {
    render();
    await flush(); // effect writes the announcement
    expect(liveRegion().textContent).toBe(baseProps.announce);
    // Re-render with identical state — the region must not change or duplicate.
    render();
    render({ body: "A different body after a parent re-render." });
    await flush();
    expect(liveRegion().textContent).toBe(baseProps.announce);
    // Calm: polite region, no alert role anywhere.
    expect(container.querySelector('[aria-live="assertive"]')).toBeNull();
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("announces the settled state once after a failed retry", async () => {
    render({ retryLabel: "Try again", onRetry: async () => ({ available: false }), settledCopy: "Settled line." });
    await flush();
    act(() => {
      buttons()[1].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await flush();
    expect(liveRegion().textContent).toBe("Settled line.");
  });

  it("never color alone: the icon is aria-hidden and the state is words", () => {
    render();
    const icon = Array.from(container.querySelectorAll('[aria-hidden="true"]')).find(
      (el) => el.textContent === "🎤",
    );
    expect(icon).toBeTruthy();
    expect(container.textContent).toContain("The microphone isn't ready right now");
    expect(container.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe(
      baseProps.toolName,
    );
  });

  it("carries the real cause to ops via onEvidence — and never renders it", async () => {
    const evidence: UnavailableEvidence[] = [];
    render({
      cause: "speech_recognition_unsupported:webkit",
      onEvidence: (e) => evidence.push(e),
      retryLabel: "Try again",
      onRetry: async () => ({ available: false }),
    });
    await flush();
    expect(evidence).toEqual([{ phase: "shown", cause: "speech_recognition_unsupported:webkit" }]);
    // Re-render must not re-report "shown".
    render({ cause: "speech_recognition_unsupported:webkit", onEvidence: (e) => evidence.push(e) });
    await flush();
    expect(evidence).toHaveLength(1);
    expect(container.textContent).not.toContain("speech_recognition_unsupported");
  });

  it("reports retry then settled phases to ops on a failed retry", async () => {
    const phases: string[] = [];
    render({
      cause: "mic_probe_failed",
      onEvidence: (e) => phases.push(e.phase),
      retryLabel: "Try again",
      onRetry: async () => ({ available: false }),
    });
    await flush();
    act(() => {
      buttons()[1].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await flush();
    expect(phases).toEqual(["shown", "retry", "settled"]);
  });

  it("omitting retryLabel/onRetry renders no retry affordance at all", () => {
    render();
    expect(buttons()).toHaveLength(1);
  });
});
