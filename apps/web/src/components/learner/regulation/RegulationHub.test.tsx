// @vitest-environment jsdom
/**
 * The Calm Space regulation hub and its tools (design handoff D5, boards 3b,
 * 3c and 3f).
 *
 * The locks:
 *  1. THE WAY BACK IS ALWAYS OPEN. The return control is never disabled, in
 *     any state, and there is no countdown anywhere on the surface.
 *  2. BREATHING IS IN AND OUT. No hold phase, no seconds, no auto-stop. The
 *     cadence is live text; reduced motion renders discrete steps rather than
 *     a suppressed growth animation.
 *  3. THE SAVED-SPOT LINE IS EARNED. It appears only when the learner really
 *     arrived from a lesson.
 *  4. ADULT HELP NEVER FAKES A SEND. Offline shows a queued state and the
 *     word "sent" appears nowhere.
 *  5. The menu is filtered by age band and mode, and the symbol board and
 *     adult help survive every filter.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Learner, Result } from "@/lib/contracts/types";
import type { AdultNotifyOutcome } from "@/lib/api/learner-notify";

/** Only the strings these assertions read. Everything else falls back to its key. */
const MESSAGES: Record<string, string> = {
  "learner.calm.return": "Whenever you're ready, no rush.",
  "learner.calm.done": "I'm done",
  "learner.calm.hub.title": "Calm Space",
  "learner.calm.hub.home": "Home",
  "learner.calm.hub.subtitle": "Take what you need.",
  "learner.calm.hub.subtitleSaved": "Your lesson is saved. Take what you need.",
  "learner.calm.hub.toolsAria": "Calm tools",
  "learner.calm.hub.lowStimOn": "Low-stimulation on",
  "learner.calm.hub.lowStimOff": "Low-stimulation off",
  "learner.calm.hub.returnLesson": "Back to my lesson",
  "learner.calm.hub.returnHome": "Back to home",
  "learner.calm.hub.offline": "You're offline. Every tool here still works.",
  "learner.calm.tools.breathe.label": "Breathe",
  "learner.calm.tools.breathe.sub": "In and out, no hold",
  "learner.calm.tools.aacNeed.label": "I need…",
  "learner.calm.tools.getMyAdult.label": "Get my adult",
  "learner.calm.breathe.title": "Breathe",
  "learner.calm.breathe.in": "Breathe in",
  "learner.calm.breathe.out": "And out",
  "learner.calm.breathe.line": "In… and out. That's all.",
  "learner.calm.breathe.noTimer": "No timer. Stay as long as you like.",
  "learner.calm.breathe.steppedNote": "Motion is turned down, so the circle changes in steps.",
  "learner.calm.adult.title": "Get my adult",
  "learner.calm.adult.body": "This messages a trusted adult right away. You never have to say why.",
  "learner.calm.adult.button": "Message my adult",
  "learner.calm.adult.tryAgain": "Try again",
  "learner.calm.adult.sent": "Your adult has the message.",
  "learner.calm.adult.sentTo": "We told {recipients}.",
  "learner.calm.adult.roles.parent": "your parent",
  "learner.calm.adult.roles.teacher": "your teacher",
  "learner.calm.adult.roles.case_manager": "your case manager",
  "learner.calm.aac.alertSending": "Letting your adult know.",
  "learner.calm.aac.alertSent": "Your adult was told.",
  "learner.calm.aac.alertSentTo": "We told {recipients}.",
  "learner.calm.aac.alertQueued": "Not sent yet. Tell a grown-up near you if you need help now.",
  "learner.calm.aac.alertFailed": "That didn't send. Tell a grown-up near you.",
  "learner.calm.adult.queuedOffline": "You're offline. This will send when you are back online.",
  "learner.calm.adult.queuedNotSeen": "Nobody has seen it yet.",
  "learner.calm.adult.noAdult": "There is no adult set up on your account yet.",
  "learner.calm.adult.pending": "{count} message is waiting to send.",
};

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => {
    const t = (key: string, vals?: Record<string, unknown>) => {
      const full = `${ns ? `${ns}.` : ""}${key}`;
      let s = MESSAGES[full] ?? full;
      if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    };
    t.raw = (key: string) => key;
    return t;
  },
  useLocale: () => "en",
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const track = vi.fn();
vi.mock("@/lib/learner-analytics", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/learner-analytics")>();
  return { ...actual, trackLearnerEvent: (...args: unknown[]) => track(...args) };
});

const getLearner = vi.fn<(id: string) => Promise<Result<Learner | undefined>>>();
vi.mock("@/lib/api", () => ({ getLearner: (id: string) => getLearner(id) }));

const notifyMyAdult = vi.fn<(input: { learnerId: string; reason: string }) => Promise<AdultNotifyOutcome>>();
vi.mock("@/lib/api/learner-notify", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/learner-notify")>();
  return {
    ...actual,
    notifyMyAdult: (input: { learnerId: string; reason: string }) => notifyMyAdult(input),
    flushAdultNotifyQueue: () => Promise.resolve({ sent: 0, kept: 0, dropped: 0 }),
    pendingAdultNotifies: () => [],
  };
});

const { RegulationHub, safeLearnerReturnHref } = await import("./RegulationHub");

function learner(level: 1 | 2 | 3 | 4 | 5, gradeBand: string): Learner {
  return {
    id: "learner-1",
    firstName: "Sam",
    lastName: "R",
    age: 9,
    gradeBand,
    functioningLevel: level,
    status: "active",
    streakDays: 0,
    hasIep: false,
    guardianIds: [],
  };
}

function stubMatchMedia(reduce: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: reduce && query.includes("prefers-reduced-motion: reduce"),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function setOnline(online: boolean) {
  Object.defineProperty(window.navigator, "onLine", { value: online, configurable: true });
}

let container: HTMLDivElement;
let root: Root;

async function render(props: Partial<React.ComponentProps<typeof RegulationHub>> = {}) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<RegulationHub learnerId="learner-1" {...props} />);
  });
  // Let the profile read settle so the locked tool list is computed.
  await act(async () => {
    await Promise.resolve();
  });
}

function click(el: Element | null | undefined) {
  if (!el) throw new Error("nothing to click");
  return act(async () => {
    (el as HTMLElement).click();
  });
}

const toolButtons = () => Array.from(container.querySelectorAll("[data-tool]"));
const toolIds = () => toolButtons().map((b) => b.getAttribute("data-tool"));
const returnCta = () => container.querySelector('[data-testid="calm-return-cta"]');

beforeEach(() => {
  track.mockReset();
  getLearner.mockReset();
  notifyMyAdult.mockReset();
  window.localStorage.clear();
  stubMatchMedia(false);
  setOnline(true);
  getLearner.mockResolvedValue({ status: "success", data: learner(1, "3-5") });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("RegulationHub: the grid (board 3b)", () => {
  it("offers nine tools at 110px or more, each with a word", async () => {
    await render();
    expect(toolIds()).toEqual([
      "breathe",
      "quiet_timer",
      "grounding",
      "move",
      "stretch",
      "calm_audio",
      "low_stim",
      "aac_need",
      "get_my_adult",
    ]);
    for (const button of toolButtons()) {
      expect(button.className).toContain("min-h-[110px]");
      // The visible text is never the emoji alone.
      expect((button.textContent ?? "").replace(/[^\p{L}]/gu, "").length).toBeGreaterThan(2);
    }
  });

  it("opens with no network read: the tools are there before the profile lands", async () => {
    let settle: (r: Result<Learner | undefined>) => void = () => {};
    getLearner.mockReturnValue(new Promise((resolve) => (settle = resolve)));
    await render();
    expect(toolButtons()).toHaveLength(9);
    expect(returnCta()).not.toBeNull();
    await act(async () => {
      settle({ status: "success", data: learner(1, "3-5") });
    });
  });

  it("renders per age band and mode", async () => {
    getLearner.mockResolvedValue({ status: "success", data: learner(1, "K-2") });
    await render();
    expect(toolIds()).not.toContain("grounding");
    expect(toolIds()).toContain("aac_need");
    expect(toolIds()).toContain("get_my_adult");
    await act(async () => root.unmount());
    container.remove();

    getLearner.mockResolvedValue({ status: "success", data: learner(5, "3-5") });
    await render();
    expect(toolIds()).toEqual([
      "breathe",
      "quiet_timer",
      "move",
      "low_stim",
      "aac_need",
      "get_my_adult",
    ]);
  });

  it("keeps the symbol board and adult help when the profile read fails", async () => {
    getLearner.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "no", ref: "r" },
    });
    await render();
    expect(toolIds()).toContain("aac_need");
    expect(toolIds()).toContain("get_my_adult");
  });

  it("dims the ground with the low-stimulation token, both ways", async () => {
    await render();
    const chip = container.querySelector('[data-testid="lowstim-chip"]');
    const hub = container.querySelector('[data-testid="regulation-hub"]');
    expect(chip?.getAttribute("aria-pressed")).toBe("false");
    expect(hub?.getAttribute("data-lowstim")).toBe("off");

    await click(chip);
    expect(container.querySelector('[data-testid="lowstim-chip"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(
      container.querySelector('[data-testid="regulation-hub"]')?.getAttribute("data-lowstim"),
    ).toBe("on");
    expect(container.innerHTML).toContain("var(--lowstim-page)");

    await click(container.querySelector('[data-testid="lowstim-chip"]'));
    expect(
      container.querySelector('[data-testid="regulation-hub"]')?.getAttribute("data-lowstim"),
    ).toBe("off");
  });

  it("says the lesson is saved only when it really came from one", async () => {
    await render();
    expect(container.textContent).toContain("Take what you need.");
    expect(container.textContent).not.toContain("Your lesson is saved");
    expect(returnCta()?.getAttribute("href")).toBe("/learner");
    await act(async () => root.unmount());
    container.remove();

    await render({ returnHref: "/learner/stage/nova?resume=s1" });
    expect(container.textContent).toContain("Your lesson is saved.");
    expect(returnCta()?.getAttribute("href")).toBe("/learner/stage/nova?resume=s1");
  });

  it("refuses a return target that is not a learner route", () => {
    expect(safeLearnerReturnHref("https://evil.example/x")).toBeNull();
    expect(safeLearnerReturnHref("//evil.example")).toBeNull();
    expect(safeLearnerReturnHref("/parent/dashboard")).toBeNull();
    expect(safeLearnerReturnHref(null)).toBeNull();
    expect(safeLearnerReturnHref("/learner/stage/nova")).toBe("/learner/stage/nova");
  });

  it("shows the honest offline line and still offers every tool", async () => {
    setOnline(false);
    await render();
    expect(container.querySelector('[data-testid="calm-offline"]')).not.toBeNull();
    expect(toolButtons()).toHaveLength(9);
  });
});

describe("RegulationHub: the return footer is never a deadline", () => {
  it("is never disabled, in any state, and carries no countdown", async () => {
    await render({ returnHref: "/learner/stage/nova" });

    const assertOpen = () => {
      const cta = returnCta();
      expect(cta).not.toBeNull();
      expect(cta?.hasAttribute("disabled")).toBe(false);
      expect(cta?.getAttribute("aria-disabled")).toBeNull();
      expect(cta?.getAttribute("href")).toBeTruthy();
      // No countdown anywhere on the surface: no "12s", no "3 minutes left".
      const text = container.textContent ?? "";
      expect(text).not.toMatch(/\d+\s*s\b/);
      expect(text).not.toMatch(/\d+\s*(second|minute)/i);
      expect(text).not.toMatch(/left\b/i);
    };

    assertOpen();
    expect(container.textContent).toContain("Whenever you're ready, no rush.");

    // With a tool open.
    await click(container.querySelector('[data-tool="breathe"]'));
    assertOpen();

    // With low-stimulation on.
    await click(container.querySelector('[data-testid="lowstim-chip"]'));
    assertOpen();

    // Offline.
    setOnline(false);
    await act(async () => {
      window.dispatchEvent(new Event("offline"));
    });
    assertOpen();
  });

  it("reports the visit as a bucket, never as raw milliseconds", async () => {
    await render();
    await click(returnCta());
    const call = track.mock.calls.find((c) => c[0] === "regulation_return");
    expect(call).toBeTruthy();
    const props = call?.[1] as Record<string, unknown>;
    expect(Object.keys(props)).toEqual(["bucket"]);
    expect(typeof props.bucket).toBe("string");
    expect(props.bucket).toMatch(/^(lt_5s|lt_30s|lt_2m|lt_5m|lt_15m|gte_15m)$/);
  });

  it("records the open and the pick with closed vocabulary only", async () => {
    await render({ from: "lesson" });
    expect(track).toHaveBeenCalledWith("calm_opened", { from: "lesson" });
    await click(container.querySelector('[data-tool="breathe"]'));
    expect(track).toHaveBeenCalledWith("regulation_selected", { tool: "breathe" });
  });

  it("collapses an unrecognised referrer to unknown rather than passing it through", async () => {
    await render({ from: "some-other-place" });
    expect(track).toHaveBeenCalledWith("calm_opened", { from: "unknown" });
  });
});

describe("Breathe (board 3c)", () => {
  it("has no hold phase and no countdown", async () => {
    vi.useFakeTimers();
    try {
      await render();
      await click(container.querySelector('[data-tool="breathe"]'));

      const seen = new Set<string>();
      for (let i = 0; i < 6; i += 1) {
        const circle = container.querySelector('[data-testid="breathe-circle"]');
        seen.add(circle?.getAttribute("data-phase") ?? "");
        expect(container.textContent).not.toMatch(/hold/i);
        expect(container.textContent).not.toMatch(/\d+\s*s\b/);
        await act(async () => {
          vi.advanceTimersByTime(4000);
        });
      }
      // Exactly two phases, and both of them happen.
      expect([...seen].sort()).toEqual(["in", "out"]);
      // The tool is still on screen: nothing stopped it after a minute.
      await act(async () => {
        vi.advanceTimersByTime(120_000);
      });
      expect(container.querySelector('[data-testid="breathe-circle"]')).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("announces the cadence as live text", async () => {
    await render();
    await click(container.querySelector('[data-tool="breathe"]'));
    const live = Array.from(container.querySelectorAll('[aria-live="polite"]')).find((el) =>
      (el.textContent ?? "").includes("Breathe in"),
    );
    expect(live).toBeTruthy();
    expect(container.textContent).toContain("In… and out. That's all.");
  });

  it("renders stepped states under reduced motion, with no animation declared", async () => {
    stubMatchMedia(true);
    await render();
    await click(container.querySelector('[data-tool="breathe"]'));
    const circle = container.querySelector('[data-testid="breathe-circle"]') as HTMLElement;
    expect(circle.getAttribute("data-motion")).toBe("stepped");
    expect(circle.style.animation).toBe("");
    expect(circle.style.transition).toBe("none");
    const firstSize = circle.style.width;
    expect(firstSize).toBeTruthy();
    expect(container.querySelector('[data-testid="breathe-stepped-note"]')).not.toBeNull();
  });

  it("animates from keyframes that exist only outside reduced motion", async () => {
    await render();
    await click(container.querySelector('[data-tool="breathe"]'));
    const circle = container.querySelector('[data-testid="breathe-circle"]') as HTMLElement;
    expect(circle.getAttribute("data-motion")).toBe("smooth");
    expect(circle.style.animation).toContain("calmBreatheCycle");
    // The keyframes themselves are declared inside a no-preference block, so a
    // device asking for less motion never has the animation at all.
    const style = Array.from(container.querySelectorAll("style")).map((s) => s.textContent ?? "");
    const withKeyframes = style.find((s) => s.includes("@keyframes calmBreatheCycle"));
    expect(withKeyframes).toContain("@media (prefers-reduced-motion: no-preference)");
  });
});

describe("Get my adult", () => {
  it("shows a queued state offline and never a sent state", async () => {
    notifyMyAdult.mockResolvedValue({
      delivery: "queued",
      requestId: null,
      deliveredTo: [],
      pending: 1,
      offline: true,
    });
    await render();
    await click(container.querySelector('[data-tool="get_my_adult"]'));
    await click(container.querySelector('[data-testid="get-my-adult-button"]'));

    const status = container.querySelector('[data-testid="get-my-adult-status"]');
    expect(status?.getAttribute("data-state")).toBe("queued");
    expect(container.textContent).toContain("You're offline. This will send when you are back online.");
    expect(container.textContent).toContain("Nobody has seen it yet.");
    expect(container.textContent).not.toContain("Your adult has the message.");
    expect(container.textContent).not.toMatch(/\bsent\b/i);
    // The control stays live so the learner can try again.
    const button = container.querySelector('[data-testid="get-my-adult-button"]');
    expect(button?.hasAttribute("disabled")).toBe(false);
  });

  it("says an adult has the message only when the service really accepted it and names who was told", async () => {
    notifyMyAdult.mockResolvedValue({
      delivery: "sent",
      requestId: "req-1",
      deliveredTo: [
        { role: "teacher", name: "Ms. Alvarez" },
        { role: "parent", name: "Maya" },
      ],
      pending: 0,
      offline: false,
    });
    await render();
    await click(container.querySelector('[data-tool="get_my_adult"]'));
    await click(container.querySelector('[data-testid="get-my-adult-button"]'));
    expect(container.querySelector('[data-testid="get-my-adult-status"]')?.getAttribute("data-state")).toBe("sent");
    expect(container.textContent).toContain("Your adult has the message.");
    expect(container.querySelector('[data-testid="get-my-adult-delivered-to"]')?.textContent).toContain(
      "We told Ms. Alvarez (your teacher), Maya (your parent).",
    );
  });

  it("surfaces no_adult_to_notify honestly instead of swallowing it", async () => {
    notifyMyAdult.mockResolvedValue({
      delivery: "no_adult",
      requestId: null,
      deliveredTo: [],
      pending: 0,
      offline: false,
    });
    await render();
    await click(container.querySelector('[data-tool="get_my_adult"]'));
    await click(container.querySelector('[data-testid="get-my-adult-button"]'));
    expect(container.querySelector('[data-testid="get-my-adult-status"]')?.getAttribute("data-state")).toBe("no_adult");
    expect(container.textContent).toContain("There is no adult set up on your account yet.");
    expect(container.textContent).not.toContain("Your adult has the message.");
    const call = track.mock.calls.find((c) => c[0] === "adult_rescue_requested");
    expect(call?.[1]).toEqual({ reason: "get_my_adult", delivery: "failed", state: "unavailable" });
  });
});

describe("The \"I need…\" board (board 3f)", () => {
  it("offers nine cells at 84px or more, each with a word (including AG15 feel_sick)", async () => {
    await render();
    await click(container.querySelector('[data-tool="aac_need"]'));
    const cells = Array.from(container.querySelectorAll("[data-need]"));
    expect(cells.map((c) => c.getAttribute("data-need"))).toEqual([
      "a_break",
      "help",
      "bathroom",
      "water",
      "quiet",
      "feel_bad",
      "feel_sick",
      "get_my_adult",
      "im_okay",
    ]);
    for (const cell of cells) {
      expect(cell.className).toContain("min-h-[84px]");
      expect((cell.textContent ?? "").replace(/[^\p{L}]/gu, "").length).toBeGreaterThan(2);
    }
  });

  it("makes the adult cell visually distinct and sends without a second gate", async () => {
    notifyMyAdult.mockResolvedValue({
      delivery: "queued",
      requestId: null,
      deliveredTo: [],
      pending: 1,
      offline: true,
    });
    await render();
    await click(container.querySelector('[data-tool="aac_need"]'));
    const adultCell = container.querySelector('[data-need="get_my_adult"]');
    expect(adultCell?.className).toContain("bg-red-50");
    const otherCell = container.querySelector('[data-need="water"]');
    expect(otherCell?.className).not.toContain("bg-red-50");

    await click(adultCell);
    await act(async () => {
      await Promise.resolve();
    });
    expect(notifyMyAdult).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="get-my-adult-status"]')?.getAttribute("data-state")).toBe("queued");
    expect(container.textContent).not.toContain("Your adult has the message.");
  });

  it("sends AdultAlert reasons for a_break, quiet, feel_bad, and feel_sick and displays deliveredTo (AG4 / AG15)", async () => {
    notifyMyAdult.mockResolvedValue({
      delivery: "sent",
      requestId: "req-need-1",
      deliveredTo: [{ role: "teacher", name: "Ms. Alvarez" }],
      pending: 0,
      offline: false,
    });
    await render();
    await click(container.querySelector('[data-tool="aac_need"]'));

    for (const [cellId, expectedReason] of [
      ["a_break", "break"],
      ["quiet", "quiet"],
      ["feel_bad", "i_feel_bad"],
      ["feel_sick", "feel_sick"],
    ] as const) {
      await click(container.querySelector(`[data-need="${cellId}"]`));
      await act(async () => {
        await Promise.resolve();
      });
      expect(notifyMyAdult).toHaveBeenCalledWith({ learnerId: "learner-1", reason: expectedReason });
      expect(container.querySelector('[data-testid="aac-alert-status"]')?.textContent).toContain(
        "We told Ms. Alvarez (your teacher).",
      );
    }

    const callsBeforeWater = notifyMyAdult.mock.calls.length;
    await click(container.querySelector('[data-need="water"]'));
    expect(notifyMyAdult).toHaveBeenCalledTimes(callsBeforeWater);
    expect(container.querySelector('[data-testid="aac-alert-status"]')).toBeNull();
  });
});
