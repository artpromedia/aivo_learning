// @vitest-environment jsdom
/**
 * Contract tests for ManipulativeDropZone.
 * Design: AIVO Design Program Spec 3 §1, pattern 2 — manipulative + drop
 * zone: full tap-tap alternative, eligible ring + announce, soft wrong-drop
 * (never red), counting badges as number + words.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import {
  ManipulativeDropZone,
  type ManipulativeDropZoneProps,
} from "./ManipulativeDropZone.js";
import {
  createHarness,
  createScanSpy,
  installMatchMedia,
  buttonByText,
  click,
  key,
  flush,
  liveText,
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
  { id: "apple", label: "Apple", icon: "🍎" },
  { id: "banana", label: "Banana", icon: "🍌" },
];
const TARGETS = [
  { id: "basket", label: "Basket" },
  { id: "fruit-only", label: "Fruit bowl", accepts: (id: string) => id === "apple" },
];

function Controlled(props: Partial<ManipulativeDropZoneProps>) {
  const [placements, setPlacements] = React.useState<Record<string, string | null>>({
    apple: null,
    banana: null,
  });
  return (
    <ManipulativeDropZone
      items={ITEMS}
      targets={TARGETS}
      placements={placements}
      onPlacementsChange={setPlacements}
      {...props}
    />
  );
}

function objectChip(label: string): HTMLButtonElement {
  return buttonByText(h.container, label);
}

function targetButton(label: string): HTMLButtonElement {
  return buttonByText(h.container, label);
}

describe("ManipulativeDropZone — tap-tap placement (full drag alternative)", () => {
  it("select object → select target settles it and counts it", async () => {
    h.render(<Controlled />);
    expect(objectChip("Apple").getAttribute("data-object-state")).toBe("resting");

    click(objectChip("Apple"));
    expect(objectChip("Apple").getAttribute("data-object-state")).toBe("grabbed");
    expect(objectChip("Apple").getAttribute("aria-pressed")).toBe("true");
    await flush();
    expect(liveText(h.container)).toContain("Apple picked up. 2 spots can take it.");

    click(targetButton("Basket"));
    expect(objectChip("Apple").getAttribute("data-object-state")).toBe("settled");
    expect(targetButton("Basket").getAttribute("data-target-state")).toBe("counted");
    // Counting badge: number + words.
    expect(targetButton("Basket").textContent).toContain("1 inside");
    await flush();
    expect(liveText(h.container)).toContain("Apple placed on Basket.");
  });

  it("settled objects can be grabbed back to the tray (returned state)", async () => {
    h.render(<Controlled />);
    click(objectChip("Apple"));
    click(targetButton("Basket"));
    click(objectChip("Apple")); // grab it back
    click(buttonByText(h.container, "Tray"));
    expect(objectChip("Apple").getAttribute("data-object-state")).toBe("returned");
    expect(targetButton("Basket").textContent).toContain("0 inside");
    await flush();
    expect(liveText(h.container)).toContain("Apple is back in the tray.");
  });

  it("grabbing the same object again releases it", () => {
    h.render(<Controlled />);
    click(objectChip("Apple"));
    click(objectChip("Apple"));
    expect(objectChip("Apple").getAttribute("data-object-state")).toBe("resting");
    expect(h.container.querySelector('[data-state="grabbed"]')).toBeNull();
  });

  it("Escape cancels a grab", () => {
    h.render(<Controlled />);
    click(objectChip("Banana"));
    key(objectChip("Banana"), "Escape");
    expect(h.container.querySelector('[data-state="grabbed"]')).toBeNull();
  });
});

describe("ManipulativeDropZone — eligible targets", () => {
  it("only accepting targets get the eligible ring + words while grabbed", () => {
    h.render(<Controlled />);
    click(objectChip("Banana")); // fruit-only rejects banana
    const basket = targetButton("Basket");
    const bowl = targetButton("Fruit bowl");
    expect(basket.getAttribute("data-target-state")).toBe("eligible");
    expect(basket.style.transform).toContain("scale");
    expect(basket.textContent).toContain("Fits here"); // words, not ring alone
    expect(bowl.getAttribute("data-target-state")).toBe("idle");
    expect(bowl.hasAttribute("data-eligible")).toBe(false);
  });

  it("eligibility is announced with the grab, politely", async () => {
    h.render(<Controlled />);
    click(objectChip("Banana"));
    await flush();
    expect(liveText(h.container)).toContain("Banana picked up. 1 spot can take it.");
    expect(h.container.querySelector('[aria-live="assertive"]')).toBeNull();
  });
});

describe("ManipulativeDropZone — wrong drop is soft, never red", () => {
  it("rejected drop wiggles, coaches with words, keeps the object where it was", async () => {
    const onWrongDrop = vi.fn();
    h.render(<Controlled onWrongDrop={onWrongDrop} />);
    click(objectChip("Banana"));
    click(targetButton("Fruit bowl"));
    // Soft wiggle, no red anywhere in inline styles. Asserted SYNCHRONOUSLY
    // after the rejecting click: the component clears the wiggle with a real
    // 400 ms setTimeout, and nothing before the first `await` can yield to
    // the event loop, so this cannot race the timer however slow the runner.
    // Placed after `await flush()` it read "none" on a loaded CI runner
    // (verify run 34126043728: this test alone took 1.8 s).
    expect(targetButton("Fruit bowl").style.animation).toContain("aivo-lui-wiggle");
    for (const el of Array.from(h.container.querySelectorAll<HTMLElement>("*"))) {
      expect(el.style.background).not.toMatch(/red|#(f00|ff0000|dc2626|ef4444)/i);
      expect(el.style.borderColor).not.toMatch(/red|#(f00|ff0000|dc2626|ef4444)/i);
    }
    expect(onWrongDrop).toHaveBeenCalledWith("banana", "fruit-only");
    // Object did NOT move.
    expect(objectChip("Banana").getAttribute("data-object-state")).toBe("resting");
    expect(targetButton("Fruit bowl").textContent).toContain("0 inside");
    // Coach message is visible words.
    const coach = h.container.querySelector("[data-coach-message]");
    expect(coach?.textContent).toContain("Not quite that spot — try another one!");
    await flush();
    expect(liveText(h.container)).toContain("Not quite that spot");
  });
});

describe("ManipulativeDropZone — switch-scan seam", () => {
  it("registers every object, every target, and the tray", () => {
    const scan = createScanSpy();
    h.render(<Controlled registerScanTarget={scan.register} />);
    expect(scan.activeIds()).toEqual(
      expect.arrayContaining([
        "manipulative:item:apple",
        "manipulative:item:banana",
        "manipulative:target:basket",
        "manipulative:target:fruit-only",
        "manipulative:tray",
      ]),
    );
  });

  it("scan activation completes the same grab-then-place path a tap uses", () => {
    const scan = createScanSpy();
    h.render(<Controlled registerScanTarget={scan.register} />);
    scan.activate("manipulative:item:apple");
    scan.activate("manipulative:target:basket");
    expect(targetButton("Basket").textContent).toContain("1 inside");
  });
});

describe("ManipulativeDropZone — reduced motion, unavailable, hit targets", () => {
  it("reduced motion removes scale, transitions, and the wiggle", () => {
    h.render(<Controlled reducedMotion />);
    click(objectChip("Banana"));
    const basket = targetButton("Basket");
    expect(basket.getAttribute("data-target-state")).toBe("eligible"); // state still carried
    expect(basket.style.transform).toBe("none");
    expect(basket.style.transition).toBe("none");
    click(targetButton("Fruit bowl")); // wrong drop
    expect(targetButton("Fruit bowl").style.animation).toBe("none");
    // The coach words still appear — feedback never depended on motion.
    expect(h.container.querySelector("[data-coach-message]")).toBeTruthy();
  });

  it("unavailable composes UnavailableCard, alternate first", () => {
    const onAlternate = vi.fn();
    h.render(
      <ManipulativeDropZone
        items={ITEMS}
        targets={TARGETS}
        placements={{}}
        onPlacementsChange={() => {}}
        unavailable={{
          toolName: "The counting pieces aren't ready right now",
          alternateLabel: "Count out loud with me",
          onAlternate,
          icon: "🧮",
          announce: "The counting pieces aren't ready. Let's count another way.",
        }}
      />,
    );
    const first = h.container.querySelector("button") as HTMLButtonElement;
    expect(first.textContent).toBe("Count out loud with me");
    expect(h.container.querySelector("[data-tray]")).toBeNull();
    click(first);
    expect(onAlternate).toHaveBeenCalledTimes(1);
  });

  it("objects and targets meet the learner hit target", () => {
    h.render(<Controlled />);
    for (const b of Array.from(h.container.querySelectorAll<HTMLButtonElement>("button"))) {
      expect(b.style.minHeight).toBe("var(--learner-hit-target, 48px)");
    }
  });
});
