// @vitest-environment jsdom
/**
 * Contract tests for SequenceTimeline.
 * Design: AIVO Design Program Spec 3 §1, pattern 3 — ordered arrangement:
 * select-then-place reorder, position announced ("Step 2 of 5"), order
 * preserved across re-mounts, truthful checking/complete.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { SequenceTimeline, type SequenceTimelineProps } from "./SequenceTimeline.js";
import {
  createHarness,
  createScanSpy,
  installMatchMedia,
  buttonByText,
  click,
  key,
  flush,
  liveText,
  stateOf,
  type Harness,
} from "./test-utils.js";

let h: Harness;

beforeEach(() => {
  installMatchMedia(false);
  h = createHarness();
});

afterEach(() => {
  h.destroy();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const ITEMS = [
  { id: "wake", label: "Wake up", icon: "🌅" },
  { id: "brush", label: "Brush teeth", icon: "🪥" },
  { id: "school", label: "Go to school", icon: "🎒" },
];

function currentOrder(): string[] {
  return Array.from(h.container.querySelectorAll("[data-sequence-item]")).map(
    (el) => el.getAttribute("data-sequence-item") as string,
  );
}

function Controlled({
  initial = ["brush", "wake", "school"],
  spy,
  ...rest
}: { initial?: string[]; spy?: (o: string[]) => void } & Partial<SequenceTimelineProps>) {
  const [order, setOrder] = React.useState(initial);
  return (
    <SequenceTimeline
      items={ITEMS}
      order={order}
      onOrderChange={(n) => {
        spy?.(n);
        setOrder(n);
      }}
      {...rest}
    />
  );
}

describe("SequenceTimeline — select-then-place reorder", () => {
  it("walks unordered → selecting → placed while reordering", async () => {
    h.render(<Controlled />);
    expect(stateOf(h.container)).toBe("unordered");

    click(buttonByText(h.container, "Wake up"));
    expect(stateOf(h.container)).toBe("selecting");
    await flush();
    expect(liveText(h.container)).toContain("Wake up picked up from step 2 of 3.");

    click(buttonByText(h.container, "Brush teeth")); // take step 1's spot
    expect(stateOf(h.container)).toBe("placed");
    expect(currentOrder()).toEqual(["wake", "brush", "school"]);
    await flush();
    expect(liveText(h.container)).toContain("Wake up moved to step 1 of 3.");
  });

  it("shows the position on every card in words (Step n of N)", () => {
    h.render(<Controlled />);
    const chips = Array.from(h.container.querySelectorAll("[data-position-chip]")).map(
      (c) => c.textContent,
    );
    expect(chips).toEqual(["Step 1 of 3", "Step 2 of 3", "Step 3 of 3"]);
    expect(buttonByText(h.container, "Brush teeth").getAttribute("aria-label")).toBe(
      "Brush teeth, Step 1 of 3",
    );
  });

  it("arrow keys nudge a grabbed card — keyboard-only completion", async () => {
    h.render(<Controlled />);
    const brush = buttonByText(h.container, "Brush teeth");
    click(brush); // grab via keyboard-equivalent activation
    key(brush, "ArrowRight");
    expect(currentOrder()).toEqual(["wake", "brush", "school"]);
    await flush();
    expect(liveText(h.container)).toContain("Brush teeth moved to step 2 of 3.");
    key(buttonByText(h.container, "Brush teeth"), "Escape"); // release
    expect(stateOf(h.container)).toBe("placed");
  });

  it("grabbing the same card again releases it without moving anything", () => {
    h.render(<Controlled />);
    click(buttonByText(h.container, "Wake up"));
    click(buttonByText(h.container, "Wake up"));
    expect(stateOf(h.container)).toBe("unordered");
    expect(currentOrder()).toEqual(["brush", "wake", "school"]);
  });
});

describe("SequenceTimeline — order is controlled and survives re-mounts", () => {
  it("renders exactly the caller's order after unmount/remount", () => {
    const order = ["school", "wake", "brush"];
    const onOrderChange = vi.fn();
    h.render(<SequenceTimeline items={ITEMS} order={order} onOrderChange={onOrderChange} />);
    expect(currentOrder()).toEqual(order);
    h.unmount();
    h.remount();
    h.render(<SequenceTimeline items={ITEMS} order={order} onOrderChange={onOrderChange} />);
    expect(currentOrder()).toEqual(order);
  });
});

describe("SequenceTimeline — checking and complete are caller-truth", () => {
  it("reaches checking: interaction locks and the words say so", () => {
    h.render(<Controlled status="checking" onCheck={() => {}} />);
    expect(stateOf(h.container)).toBe("checking");
    expect(h.container.querySelector("[data-checking]")?.textContent).toContain(
      "Checking your order…",
    );
    // No check button while checking; cards disabled.
    expect(h.container.textContent).not.toContain("Check my order");
    expect(buttonByText(h.container, "Wake up").disabled).toBe(true);
  });

  it("reaches complete with words + icon, never color alone", () => {
    h.render(<Controlled status="complete" />);
    expect(stateOf(h.container)).toBe("complete");
    const done = h.container.querySelector("[data-complete]");
    expect(done?.textContent).toContain("All in order — nice work!");
    expect(done?.querySelector('[aria-hidden="true"]')?.textContent).toBe("✓");
  });

  it("the check CTA only ASKS the caller — no self-declared success", () => {
    const onCheck = vi.fn();
    h.render(<Controlled onCheck={onCheck} />);
    click(buttonByText(h.container, "Check my order"));
    expect(onCheck).toHaveBeenCalledTimes(1);
    expect(stateOf(h.container)).not.toBe("complete");
  });
});

describe("SequenceTimeline — switch-scan seam", () => {
  it("registers every card and the check control; locked cards leave the cycle", () => {
    const scan = createScanSpy();
    h.render(<Controlled registerScanTarget={scan.register} onCheck={() => {}} />);
    expect(scan.activeIds()).toEqual(
      expect.arrayContaining([
        "sequence:item:wake",
        "sequence:item:brush",
        "sequence:item:school",
        "sequence:check",
      ]),
    );
    h.render(<Controlled status="checking" registerScanTarget={scan.register} onCheck={() => {}} />);
    expect(scan.activeIds()).not.toContain("sequence:item:wake");
  });

  it("scan labels carry the position, and activation reorders via the tap path", () => {
    const scan = createScanSpy();
    h.render(<Controlled registerScanTarget={scan.register} />);
    const meta = scan.all().find((r) => r.meta.id === "sequence:item:brush")?.meta;
    expect(meta?.label).toBe("Brush teeth, Step 1 of 3");
    scan.activate("sequence:item:wake");
    scan.activate("sequence:item:brush");
    expect(currentOrder()).toEqual(["wake", "brush", "school"]);
  });
});

describe("SequenceTimeline — unavailable, reduced motion, hit targets", () => {
  it("unavailable composes UnavailableCard, alternate first", () => {
    const onAlternate = vi.fn();
    h.render(
      <SequenceTimeline
        items={ITEMS}
        order={["wake"]}
        onOrderChange={() => {}}
        unavailable={{
          toolName: "The ordering cards aren't ready right now",
          alternateLabel: "Say the order out loud",
          onAlternate,
          icon: "🗂️",
          announce: "The ordering cards aren't ready. Let's do it out loud.",
        }}
      />,
    );
    const first = h.container.querySelector("button") as HTMLButtonElement;
    expect(first.textContent).toBe("Say the order out loud");
    expect(h.container.querySelector("[data-sequence-item]")).toBeNull();
    click(first);
    expect(onAlternate).toHaveBeenCalledTimes(1);
  });

  it("reduced motion removes card scale/transition; grabbed state stays worded", () => {
    h.render(<Controlled reducedMotion />);
    click(buttonByText(h.container, "Wake up"));
    const card = buttonByText(h.container, "Wake up");
    expect(card.style.transition).toBe("none");
    expect(card.style.transform).toBe("none");
    expect(card.getAttribute("aria-pressed")).toBe("true"); // state without motion
  });

  it("cards meet the learner hit target", () => {
    h.render(<Controlled onCheck={() => {}} />);
    for (const b of Array.from(h.container.querySelectorAll<HTMLButtonElement>("button"))) {
      expect(b.style.minHeight).toBe("var(--learner-hit-target, 48px)");
    }
  });
});
