// @vitest-environment jsdom
/**
 * Contract tests for HintLadder.
 * Design: Aivo redesign handoff W2 §4.7 (hint box) + W3 (seven-rung hint
 * ladder) + W6 §13 (hint card) — progressive hints that never reveal an
 * answer.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { HintLadder, type HintLadderProps } from "./HintLadder.js";
import { createHarness, flush, click, buttonsOf, liveText, type Harness } from "./test-utils.js";

let h: Harness;

beforeEach(() => {
  h = createHarness();
});

afterEach(() => {
  h.destroy();
  vi.clearAllMocks();
});

const baseProps: HintLadderProps = {
  rung: 2,
  totalRungs: 4,
  headerLabel: "HINT 2 OF 4",
  hintText: "Look at the tens column first — what happens when it fills up?",
  nextLabel: "Another hint",
  finalLabel: "Review my attempt with Nova",
  onNext: () => {},
  onFinal: () => {},
};

function render(props: Partial<HintLadderProps> = {}) {
  h.render(<HintLadder {...baseProps} {...props} />);
}

function card(): HTMLElement {
  const el = h.container.querySelector("section");
  expect(el).toBeTruthy();
  return el as HTMLElement;
}

function theButton(): HTMLButtonElement {
  const all = buttonsOf(h.container);
  expect(all).toHaveLength(1); // exactly one affordance per rung
  return all[0];
}

describe("HintLadder — progressive hint card", () => {
  it("renders the hint text and the localized header as the section's aria-label", () => {
    render();
    expect(card().getAttribute("aria-label")).toBe("HINT 2 OF 4");
    expect(h.container.textContent).toContain("HINT 2 OF 4");
    expect(h.container.textContent).toContain(
      "Look at the tens column first — what happens when it fills up?",
    );
  });

  it("below the cap: shows nextLabel and the click advances via onNext (never onFinal)", () => {
    const onNext = vi.fn();
    const onFinal = vi.fn();
    render({ rung: 2, totalRungs: 4, onNext, onFinal });
    expect(theButton().textContent).toBe("Another hint");
    click(theButton());
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onFinal).not.toHaveBeenCalled();
  });

  it("at rung === totalRungs: shows finalLabel and the click fires onFinal, NOT onNext", () => {
    const onNext = vi.fn();
    const onFinal = vi.fn();
    render({ rung: 7, totalRungs: 7, onNext, onFinal });
    expect(theButton().textContent).toBe("Review my attempt with Nova");
    // The next-rung label is gone — the ladder has a hard top, no answer rung.
    expect(h.container.textContent).not.toContain("Another hint");
    click(theButton());
    expect(onFinal).toHaveBeenCalledTimes(1);
    expect(onNext).not.toHaveBeenCalled();
  });

  it("announce (when provided) is rendered once via a polite live region, keyed by rung", async () => {
    render({ announce: "Hint 2: Look at the tens column first." });
    await flush(); // AnnounceOnce writes in an effect
    const region = h.container.querySelector('[aria-live="polite"]');
    expect(region).toBeTruthy();
    expect(liveText(h.container)).toBe("Hint 2: Look at the tens column first.");
    // Calm: polite only, never an alert.
    expect(h.container.querySelector('[aria-live="assertive"]')).toBeNull();
    expect(h.container.querySelector('[role="alert"]')).toBeNull();
    // Re-render at the SAME rung — no re-announce (unchanged region text).
    render({ announce: "Hint 2: Look at the tens column first." });
    await flush();
    expect(liveText(h.container)).toBe("Hint 2: Look at the tens column first.");
  });

  it("omitting announce renders no live region at all", () => {
    render();
    expect(h.container.querySelector('[aria-live="polite"]')).toBeNull();
  });

  it("wears the soft saving amber triplet (var + ratified fallback) and meets the hit target", () => {
    render();
    expect(card().style.background).toContain("--session-saving-bg");
    expect(card().style.background).toContain("#FFFBEB");
    expect(card().style.border).toContain("--session-saving-border");
    expect(card().style.borderRadius).toBe("14px");
    expect(theButton().style.minHeight).toBe("var(--learner-hit-target, 44px)");
    expect(theButton().style.border).toContain("--session-saving-border");
    expect(theButton().style.color).toContain("--session-saving-fg");
  });
});
