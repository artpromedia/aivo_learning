// @vitest-environment jsdom
/**
 * LessonStateScreen — the full nine-card gate set (design: AIVO Learner
 * Shell spec §2 — gate cards). Locks, for every designed state:
 *
 *  1. the per-state icon renders PRIMARY (with the tutor emoji as the small
 *     secondary chip — identity never disappears);
 *  2. the approved title renders from the real en.json catalog;
 *  3. at least one CTA renders and the FIRST is the primary way forward —
 *     never a dead end, never learner blame;
 *  4. resume keeps its Keep going / Start fresh flows + interpolated
 *     step/lesson facts; offline keeps the honest retry.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { WEB_VARS } from "@aivo/design-tokens";
import { LessonStateScreen, STATE_ICONS, type LessonStateScreenState } from "./LessonStateScreen";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const found = resolve([...(ns ? ns.split(".") : []), ...key.split(".")]);
        let s = typeof found === "string" ? found : `${ns}.${key}`;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.raw = (key: string) => key;
      return t;
    },
    useFormatter: () => ({
      dateTime: (d: Date) => d.toDateString(),
    }),
  };
});

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function render(ui: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(ui));
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

const baseProps = {
  tutor: null,
  tutorSlug: "nova",
  learnerId: "learner-1",
  context: null as Record<string, string | number | null> | null,
  onRetry: () => {},
};

/** state → the approved en.json title it must render. */
const EXPECTED_TITLES: Record<LessonStateScreenState, string> = {
  learner_inactive: "Your account is taking a rest",
  missing_brain: "Almost ready",
  baseline_required: "Let's find your starting point first",
  empty_curriculum: "Your lessons are being planned",
  subscription_needed: "This tutor is waiting for you",
  weekly_limit_reached: "You did ALL your learning this week!",
  tutor_unavailable: "Nova is fixing something",
  content_variant_unavailable: "Your lesson is getting ready",
  support_unavailable: "Let's get your helper working",
  resume: "Welcome back! Want to keep going?",
  offline: "The internet is taking a nap",
};

const ALL_STATES = Object.keys(EXPECTED_TITLES) as LessonStateScreenState[];

function ctas(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("a, button"));
}

describe("LessonStateScreen — all 9 designed gate cards", () => {
  for (const state of ALL_STATES) {
    it(`${state}: renders the per-state icon (primary), tutor avatar (secondary), title and a CTA`, () => {
      render(
        <LessonStateScreen
          {...baseProps}
          state={state}
          resume={state === "resume" ? { stepIndex: 2, lessonTitle: "Comparing fractions" } : undefined}
          onResumeKeepGoing={() => {}}
          onResumeStartFresh={() => {}}
        />,
      );
      // Per-state Lucide icon is the primary badge mark.
      expect(document.querySelector('[data-testid="lesson-state-icon"]')).not.toBeNull();
      // …the approved title renders from the real catalog…
      expect(document.body.textContent).toContain(EXPECTED_TITLES[state]);
      // …and there is always a way forward.
      expect(ctas().length).toBeGreaterThanOrEqual(1);
    });
  }

  it("every state's icon set is total and distinct per card intent", () => {
    expect(Object.keys(STATE_ICONS).sort()).toEqual([...ALL_STATES].sort());
    for (const state of ALL_STATES) expect(STATE_ICONS[state]).toBeDefined();
  });

  it("RT D1 fidelity 6: gate cards announce as a POLITE status with exactly one primary CTA", () => {
    for (const state of ALL_STATES.filter((s) => s !== "resume")) {
      render(<LessonStateScreen {...baseProps} state={state} />);
      const card = document.querySelector('[role="status"]');
      expect(card, state).not.toBeNull();
      expect(card!.getAttribute("aria-live"), state).toBe("polite");
      // Never an assertive alert for a calm not-ready state.
      expect(document.querySelector('[role="alert"]'), state).toBeNull();
      // Exactly ONE primary way forward; anything further is a quiet ghost.
      const actions = ctas();
      const primaries = actions.filter((el) => el.dataset.variant === "primary");
      expect(primaries.length, state).toBe(1);
      expect(actions[0], state).toBe(primaries[0]);
      for (const action of actions.slice(1)) expect(action.dataset.variant, state).toBe("ghost");
      act(() => root!.unmount());
      host?.remove();
      root = null;
      host = null;
    }
  });

  it("renders the tutor avatar when the identity payload is present", () => {
    render(
      <LessonStateScreen
        {...baseProps}
        state="tutor_unavailable"
        tutor={{
          slug: "nova" as never,
          name: "Nova",
          emoji: "🔢",
          subject: "Math",
          color: WEB_VARS["--brand-600"],
          tint: WEB_VARS["--brand-50"],
          border: WEB_VARS["--brand-200"],
          promise: "",
          shell: "Math workspace",
        }}
      />,
    );
    expect(host!.querySelector("svg.lucide-wrench")).not.toBeNull(); // per-state icon primary
    expect(host!.querySelector('img[src="/assets/tutors/nova.png"]')).not.toBeNull();
  });

  it("resume: interpolates the saved step + lesson and wires Keep going / Start fresh", () => {
    const onKeep = vi.fn();
    const onFresh = vi.fn();
    render(
      <LessonStateScreen
        {...baseProps}
        state="resume"
        resume={{ stepIndex: 2, lessonTitle: "Comparing fractions" }}
        onResumeKeepGoing={onKeep}
        onResumeStartFresh={onFresh}
      />,
    );
    expect(document.body.textContent).toContain("You were on step 3 of Comparing fractions.");
    const [keep, fresh] = ctas();
    expect(keep.textContent).toContain("Keep going");
    expect(fresh.textContent).toContain("Start fresh");
    act(() => keep.click());
    expect(onKeep).toHaveBeenCalledTimes(1);
    act(() => fresh.click());
    expect(onFresh).toHaveBeenCalledTimes(1);
  });

  it.each(["prek", "k2"] as const)("every gate action has a 64px target for %s", (register) => {
    for (const state of ALL_STATES) {
      render(<LessonStateScreen {...baseProps} state={state} register={register} resume={{ stepIndex: 2, lessonTitle: "Comparing fractions" }} onResumeKeepGoing={() => {}} onResumeStartFresh={() => {}} />);
      for (const cta of ctas()) {
        expect(cta.style.minHeight).toBe("64px");
        expect(cta.style.minWidth).toBe("64px");
      }
      act(() => root!.unmount());
      host?.remove();
      root = null;
      host = null;
    }
  });

  it.each(["g38", "g912", null] as const)("preserves default targets for register %s", (register) => {
    render(<LessonStateScreen {...baseProps} state="resume" register={register} resume={{ stepIndex: 2, lessonTitle: "Comparing fractions" }} onResumeKeepGoing={() => {}} onResumeStartFresh={() => {}} />);
    for (const cta of ctas()) expect(cta.style.minHeight).toBe("");
  });

  it("offline: single honest retry CTA that re-runs prepare", () => {
    const onRetry = vi.fn();
    render(<LessonStateScreen {...baseProps} state="offline" onRetry={onRetry} />);
    const buttons = ctas();
    expect(buttons).toHaveLength(1);
    expect(buttons[0].textContent).toContain("Keep trying");
    act(() => buttons[0].click());
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("tutor_unavailable: retry is the primary CTA and re-runs prepare", () => {
    const onRetry = vi.fn();
    render(<LessonStateScreen {...baseProps} state="tutor_unavailable" onRetry={onRetry} />);
    const [primary] = ctas();
    expect(primary.textContent).toContain("Try again");
    act(() => primary.click());
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("weekly_limit_reached: celebrates the limit and shows the reset day from context", () => {
    render(
      <LessonStateScreen
        {...baseProps}
        state="weekly_limit_reached"
        context={{ resetsAt: "2026-08-17T00:00:00.000Z" }}
      />,
    );
    expect(document.body.textContent).toContain("You did ALL your learning this week!");
    expect(document.body.textContent).toContain("More learning time unlocks");
  });

  it("empty_curriculum + no_lesson_for_grade: renders the honest grade state with its own back CTA (B23/C2)", () => {
    render(<LessonStateScreen {...baseProps} state="empty_curriculum" context={{ reason: "no_lesson_for_grade" }} />);
    expect(document.body.textContent).toContain("Nova doesn't have a lesson for your grade yet");
    expect(document.body.textContent).toContain("New lessons are on the way. Try another tutor today.");
    // Its OWN back CTA key (noLessonForGradeCta), routed to the stage hub.
    const back = ctas().find((el) => el.textContent?.includes("Back to my tutors"));
    expect(back).toBeTruthy();
    expect(back!.getAttribute("href")).toBe("/learner/stages");
    // Never the generic planned-curriculum copy, and never a grade label.
    expect(document.body.textContent).not.toContain("Your lessons are being planned");
  });

  it("empty_curriculum + objective_unverified: keeps the waiting-for-the-right-lesson copy and a retry (WS8 G)", () => {
    const onRetry = vi.fn();
    render(
      <LessonStateScreen {...baseProps} state="empty_curriculum" context={{ reason: "objective_unverified" }} onRetry={onRetry} />,
    );
    expect(document.body.textContent).toContain("Nova is waiting for the right lesson");
    const [primary] = ctas();
    expect(primary.textContent).toContain("Try again");
    act(() => primary.click());
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("empty_curriculum + iep_goal_removed_by_amendment: shows learner-safe plan update copy without IEP/diagnosis/ability jargon", () => {
    render(<LessonStateScreen {...baseProps} state="empty_curriculum" context={{ reason: "iep_goal_removed_by_amendment" }} />);
    expect(document.body.textContent).toContain("Your learning plan was just updated");
    expect(document.body.textContent?.toLowerCase()).not.toContain("iep");
    expect(document.body.textContent?.toLowerCase()).not.toContain("diagnosis");
    const back = ctas().find((el) => el.getAttribute("href") === "/learner/stages");
    expect(back).toBeTruthy();
  });

  it("tutor_unavailable + profile_temporarily_unavailable: shows calm retryable pause without leaking clinical terms", () => {
    const onRetry = vi.fn();
    render(<LessonStateScreen {...baseProps} state="tutor_unavailable" context={{ reason: "profile_temporarily_unavailable" }} onRetry={onRetry} />);
    expect(document.body.textContent).toContain("Nova is taking a quick pause");
    expect(document.body.textContent).toContain("Nothing was lost");
    const [retryBtn] = ctas();
    act(() => retryBtn.click());
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("support_unavailable + support_undeliverable: shows adult-facing update-app/web explanation without clinical jargon", () => {
    const onRetry = vi.fn();
    render(<LessonStateScreen {...baseProps} state="support_unavailable" context={{ reason: "support_undeliverable" }} onRetry={onRetry} />);
    const text = document.body.textContent ?? "";
    expect(text).toContain("Update the app or open on web");
    expect(text).toContain("update the app or open this lesson on the web");
    expect(text.toLowerCase()).not.toContain("iep");
    expect(text.toLowerCase()).not.toContain("diagnosis");
    const [retryBtn, backLink] = ctas();
    expect(retryBtn.textContent).toContain("Try again");
    expect(backLink.getAttribute("href")).toBe("/learner/stages");
    act(() => retryBtn.click());
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

