// @vitest-environment jsdom
/**
 * Interest controls sheet (board 1g).
 *
 * The locks:
 *  1. It is a real modal dialog with a focus trap and a name.
 *  2. ESCAPE CHANGES NOTHING. Neither does the close button. Only a tap on one
 *     of the four rows sends anything, and each row sends its own action word.
 *  3. Attribution comes from the server's reasonCode or is absent. There is no
 *     "we think you will like it" line to render, so none is rendered.
 *  4. A failed write leaves the sheet open saying nothing changed, and a "use"
 *     that the server accepted but that left the interest off says so instead
 *     of closing on a success the learner cannot see.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { InterestActionOutcome, InterestControlSubject } from "./InterestControlSheet";

const FRAGMENT: Record<string, string> = {
  "learner.discovery.interest.dialogTitle": "Choices for {interest}",
  "learner.discovery.interest.close": "Close",
  "learner.discovery.interest.shapesExamples": "It shapes examples only.",
  "learner.discovery.interest.source.self_pick": "You picked this interest.",
  "learner.discovery.interest.source.caregiver_pick": "A grown-up added this interest.",
  "learner.discovery.interest.use": "Use this interest",
  "learner.discovery.interest.onNow": "On now",
  "learner.discovery.interest.notToday": "Not today",
  "learner.discovery.interest.somethingDifferent": "Something different",
  "learner.discovery.interest.stop": "Stop using this interest",
  "learner.discovery.interest.goalNote": "Your class goal never changes, only the examples do.",
  "learner.discovery.interest.saving": "Saving your choice",
  "learner.discovery.interest.stillOff": "{interest} stays off. A grown-up can turn it back on.",
  "learner.discovery.interest.failed": "That did not save, so nothing changed. Try again.",
};

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => {
    const t = (key: string, vals?: Record<string, unknown>) => {
      const full = `${ns ? `${ns}.` : ""}${key}`;
      let s = FRAGMENT[full] ?? full;
      if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    };
    t.raw = (key: string) => key;
    return t;
  },
}));

const trackLearnerEvent = vi.fn();
vi.mock("@/lib/learner-analytics", () => ({
  trackLearnerEvent: (name: string, props?: Record<string, unknown>) =>
    trackLearnerEvent(name, props),
}));

const { InterestControlSheet } = await import("./InterestControlSheet");

const SUBJECT: InterestControlSubject = {
  slug: "trains",
  label: "Trains",
  state: "active",
  active: true,
  reasonCode: "self_pick",
};

let root: Root | null = null;
let host: HTMLElement;
const onClose = vi.fn();
const onAction = vi.fn<(action: string) => Promise<InterestActionOutcome>>();

async function mount(subject: InterestControlSubject = SUBJECT): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <InterestControlSheet open interest={subject} onClose={onClose} onAction={onAction} />,
    );
  });
  return host;
}

function dialog(): HTMLElement {
  const el = document.querySelector<HTMLElement>('[data-testid="interest-control-sheet"]');
  if (!el) throw new Error("sheet not rendered");
  return el;
}

async function click(testId: string) {
  const el = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  if (!el) throw new Error(`no element ${testId}`);
  await act(async () => {
    el.click();
  });
}

beforeEach(() => {
  onClose.mockReset();
  onAction.mockReset();
  trackLearnerEvent.mockReset();
  onAction.mockResolvedValue({ ok: true, stillOff: false });
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  host?.remove();
});

describe("dialog semantics", () => {
  it("is a named modal dialog", async () => {
    await mount();
    const el = dialog();
    expect(el.getAttribute("role")).toBe("dialog");
    expect(el.getAttribute("aria-modal")).toBe("true");
    expect(el.getAttribute("aria-label")).toBe("Choices for Trains");
  });

  it("moves focus into the sheet when it opens", async () => {
    await mount();
    expect(dialog().contains(document.activeElement)).toBe(true);
  });

  it("offers the four controls as real buttons, each with a word label", async () => {
    await mount();
    for (const [id, label] of [
      ["interest-action-use", "Use this interest"],
      ["interest-action-not_today", "Not today"],
      ["interest-action-swap", "Something different"],
      ["interest-action-stop", "Stop using this interest"],
    ] as const) {
      const btn = document.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
      expect(btn?.tagName).toBe("BUTTON");
      expect(btn?.textContent).toContain(label);
      // Board 1g rows are 52px; the label is never the glyph on its own.
      expect(btn?.className).toContain("min-h-[52px]");
    }
  });

  it("carries the goal note, which is the whole point of the surface", async () => {
    const el = await mount();
    expect(el.ownerDocument.body.textContent).toContain(
      "Your class goal never changes, only the examples do.",
    );
  });
});

describe("escape and close change nothing", () => {
  it("closes on Escape without sending an action", async () => {
    await mount();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onAction).not.toHaveBeenCalled();
    expect(trackLearnerEvent).not.toHaveBeenCalled();
  });

  it("closes from the close button without sending an action", async () => {
    await mount();
    const close = [...dialog().querySelectorAll("button")].find(
      (b) => b.getAttribute("aria-label") === "Close",
    );
    await act(async () => {
      close!.click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onAction).not.toHaveBeenCalled();
  });
});

describe("the four actions", () => {
  it.each([
    ["use", "interest-action-use"],
    ["not_today", "interest-action-not_today"],
    ["swap", "interest-action-swap"],
    ["stop", "interest-action-stop"],
  ])("sends %s and closes once the server has answered", async (action, testId) => {
    await mount();
    await click(testId);
    expect(onAction).toHaveBeenCalledWith(action);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("reports each action once, and reports a stop as an opt-out too", async () => {
    await mount();
    await click("interest-action-stop");
    const names = trackLearnerEvent.mock.calls.map((c) => c[0]);
    expect(names).toContain("interest_action");
    expect(names).toContain("interest_opt_out");
    expect(names).toContain("recommendation_rejected");
    expect(trackLearnerEvent).toHaveBeenCalledWith("interest_action", { action: "stop" });
  });

  it("does not report a rejection when the learner keeps the interest", async () => {
    await mount();
    await click("interest-action-use");
    const names = trackLearnerEvent.mock.calls.map((c) => c[0]);
    expect(names).toContain("interest_action");
    expect(names).not.toContain("recommendation_rejected");
    expect(names).not.toContain("interest_opt_out");
  });
});

describe("honest outcomes", () => {
  it("keeps the sheet open and says nothing changed when the write fails", async () => {
    onAction.mockResolvedValue({ ok: false });
    await mount();
    await click("interest-action-stop");

    expect(onClose).not.toHaveBeenCalled();
    const status = document.querySelector('[data-testid="interest-sheet-status"]');
    expect(status?.getAttribute("aria-live")).toBe("polite");
    expect(status?.textContent).toBe("That did not save, so nothing changed. Try again.");
  });

  it("says so when a use landed but the interest is still off", async () => {
    onAction.mockResolvedValue({ ok: true, stillOff: true });
    await mount({ ...SUBJECT, active: false, state: "stopped", reasonCode: "caregiver_pick" });
    await click("interest-action-use");

    expect(onClose).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid="interest-sheet-status"]')?.textContent).toBe(
      "Trains stays off. A grown-up can turn it back on.",
    );
  });
});

describe("attribution", () => {
  it("names who put the interest here, from the server's own code", async () => {
    const el = await mount();
    expect(el.textContent).toContain("You picked this interest.");
    expect(el.textContent).toContain("It shapes examples only.");
  });

  it("says only that examples are shaped when the server attributed nothing", async () => {
    const el = await mount({ ...SUBJECT, reasonCode: null });
    expect(el.textContent).toContain("It shapes examples only.");
    expect(el.textContent).not.toContain("You picked this interest.");
    // No invented reason is available to render in this state.
    expect(el.textContent).not.toMatch(/we think|you might like|probably/i);
  });

  it("marks use as the live state only while the interest is genuinely on", async () => {
    await mount();
    expect(
      document.querySelector('[data-testid="interest-action-use"]')?.getAttribute("aria-pressed"),
    ).toBe("true");

    await act(async () => root!.unmount());
    root = null;
    host.remove();

    await mount({ ...SUBJECT, active: false, state: "paused" });
    const paused = document.querySelector('[data-testid="interest-action-use"]');
    expect(paused?.getAttribute("aria-pressed")).toBe("false");
    expect(paused?.textContent).not.toContain("On now");
  });
});
