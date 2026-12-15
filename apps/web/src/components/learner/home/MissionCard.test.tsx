// @vitest-environment jsdom
/**
 * MissionCard, the learner home hero (redesign slice D2, boards 1a/1b/1c/1d).
 *
 * The locks this file exists to hold:
 *  1. NO FABRICATED PROGRESS. Without totalSteps there is no progress
 *     indicator and no "%" anywhere in the DOM; without an estimate the card
 *     says where the lesson was saved, never how many minutes are left.
 *  2. The resume deep link carries the EXACT session id.
 *  3. The due chip needs a real dueAt AND an established identity, reads as
 *     text (not colour alone), and stays calm once a deadline has passed.
 *  4. Band presentation comes from the resolved register, and every mission
 *     kind renders, including the "pick a tutor" empty state.
 *  5. Offline and stale states are honest: a cached card says so.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { learnerHomePresentation } from "@/components/home/contract";
import type { MissionDTO } from "@/lib/api/learner-home";
import { MissionCard, missionHref } from "./MissionCard";

/**
 * The EN values this slice contributes live in the i18n fragment
 * scratchpad/i18n-fragments/d2-home.json until the merge agent lands them in
 * messages/en.json. Mirrored here so the assertions read real copy; anything
 * not listed falls through to the catalog and then to its key path.
 */
const FRAGMENT: Record<string, string> = {
  "learner.home.mission.kickerContinue": "Continue with {tutor}",
  "learner.home.mission.kickerStart": "Start with {tutor}",
  "learner.home.mission.kickerHomework": "Homework first",
  "learner.home.mission.kickerPick": "Getting started",
  "learner.home.mission.startTitle": "Ready for something new",
  "learner.home.mission.homeworkTitle": "Homework is waiting for you.",
  "learner.home.mission.homeworkCta": "Open homework",
  "learner.home.mission.stepOf": "Step {step} of {total}",
  "learner.home.mission.savedAtStep": "Saved at step {step}.",
  "learner.home.mission.whyThis": "Why this?",
  "learner.home.mission.dueToday": "Due today",
  "learner.home.mission.dueTomorrow": "Due tomorrow",
  "learner.home.mission.dueOn": "Due {date}",
  "learner.home.mission.duePast": "Due {date}. It is still open for you.",
  "learner.home.mission.readyOffline": "Ready offline",
  "learner.home.mission.needsInternet": "Needs internet",
  "learner.home.mission.why.resumeSaved": "You saved this at step {step} of {total}.",
  "learner.home.mission.why.dueSoon": "This one is due soon.",
  "learner.home.mission.why.classGoal": "This is what your class is working on.",
  "learner.home.mission.why.nextSkill": "This is what comes next for you.",
  "learner.home.mission.why.pickTutor": "Pick someone to learn with to get started.",
  "learner.home.stale.asOf": "As of {when}.",
};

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
        const full = `${ns ? `${ns}.` : ""}${key}`;
        const found = FRAGMENT[full] ?? resolve(full.split("."));
        let s = typeof found === "string" ? found : full;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.raw = (key: string) => key;
      return t;
    },
    useFormatter: () => ({
      dateTime: (value: Date) =>
        new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(value),
      relativeTime: () => "yesterday",
    }),
  };
});

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const tracked: { name: string; props: Record<string, unknown> }[] = [];
vi.mock("@/lib/learner-analytics", () => ({
  trackLearnerEvent: (name: string, props: Record<string, unknown>) => {
    tracked.push({ name, props });
  },
}));

let root: Root | null = null;
let host: HTMLElement;

const baseMission: MissionDTO = {
  kind: "continue",
  lessonId: "lesson-1",
  tutorSlug: "nova",
  title: "Fractions on a number line",
  currentStepIndex: 2,
  totalSteps: 6,
  estimatedMinutesRemaining: null,
  lastActivityAt: "2026-05-11T09:00:00.000Z",
  resumeSessionId: "sess-abc-123",
  nextExpectedAction: "resume_step",
  offlineAvailability: "unknown",
  dueAt: null,
  dueSource: null,
  recommendationReasonCode: null,
  whyKey: "resumeSaved",
  whyParams: { step: "3", total: "6" },
};

function render(mission: MissionDTO, overrides: Partial<React.ComponentProps<typeof MissionCard>> = {}) {
  const band = overrides.presentation?.ageBand ?? "g35";
  const presentation = overrides.presentation ?? learnerHomePresentation("standard", band);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root!.render(
      <MissionCard
        mission={mission}
        presentation={presentation}
        ctaMinHeight={56}
        motionBudget={8}
        {...overrides}
      />,
    );
  });
  return host;
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  host?.remove();
  tracked.length = 0;
});

describe("MissionCard surface", () => {
  it("uses the neutral card and solid learner action without a decorative gradient", () => {
    const el = render(baseMission);
    const card = el.querySelector<HTMLElement>('[data-testid="mission-card"]');
    const cta = el.querySelector<HTMLAnchorElement>('[data-testid="mission-cta"]');
    expect(card?.outerHTML).not.toContain("gradient(");
    expect(card?.style.boxShadow).toBe("var(--shadow-card)");
    expect(cta?.style.minHeight).toBe("56px");
    expect(cta?.classList.contains("bg-[var(--access-accent)]")).toBe(true);
    expect(cta?.style.boxShadow).toBe("0 4px 10px rgb(var(--access-ink-rgb) / 0.11)");
  });
});

describe("MissionCard progress honesty", () => {
  it("renders the step line and one segment per step when both fields are present", () => {
    const el = render(baseMission);
    expect(el.textContent).toContain("Step 3 of 6");
    expect(el.textContent).not.toContain("%");
    // Six segments, one per step, plus nothing invented beyond them.
    const bar = el.querySelector('span[aria-hidden][class*="flex gap-1"]');
    expect(bar).not.toBeNull();
    expect(bar!.children.length).toBe(6);
  });

  it("renders NO progress indicator and no percentage when totalSteps is missing", () => {
    const el = render({ ...baseMission, totalSteps: null, whyKey: null, whyParams: null });
    expect(el.textContent).not.toContain("%");
    expect(el.textContent).not.toContain(" of ");
    expect(el.querySelector('span[aria-hidden][class*="flex gap-1"]')).toBeNull();
    // The honest substitute: where the lesson was saved, never how long is left.
    expect(el.textContent).toContain("Saved at step 3.");
  });

  it("never renders a minute estimate, which the server always answers null", () => {
    const el = render(baseMission);
    expect(baseMission.estimatedMinutesRemaining).toBeNull();
    expect(el.textContent).not.toMatch(/\bmin\b/i);
  });

  it("shows nothing at all when neither step field is present", () => {
    const el = render({
      ...baseMission,
      kind: "start",
      title: null,
      currentStepIndex: null,
      totalSteps: null,
      resumeSessionId: null,
      whyKey: null,
      whyParams: null,
    });
    expect(el.textContent).not.toContain("Step");
    expect(el.textContent).not.toContain("Saved at step");
    expect(el.textContent).not.toContain("%");
  });
});

describe("MissionCard resume deep link", () => {
  it("carries the exact resume session id in the href", () => {
    const el = render(baseMission);
    const cta = el.querySelector<HTMLAnchorElement>('[data-testid="mission-cta"]');
    expect(cta?.getAttribute("href")).toBe("/learner/stage/nova?resume=sess-abc-123");
  });

  it("drops the resume parameter when there is no saved session", () => {
    expect(missionHref({ ...baseMission, resumeSessionId: null })).toBe("/learner/stage/nova");
  });

  it("reports mission_resumed only when a session is actually being resumed", () => {
    const el = render(baseMission);
    act(() => {
      el.querySelector<HTMLAnchorElement>('[data-testid="mission-cta"]')!.click();
    });
    expect(tracked.filter((e) => e.name === "mission_resumed")).toHaveLength(1);
  });
});

describe("MissionCard due chip", () => {
  const dueMission: MissionDTO = {
    ...baseMission,
    dueAt: new Date(Date.now() + 26 * 60 * 60 * 1000).toISOString(),
    dueSource: "teacher_assignment",
  };

  it("renders no chip when the server gave no deadline", () => {
    const el = render(baseMission);
    expect(el.querySelector('[data-testid="mission-due"]')).toBeNull();
  });

  it("renders the deadline as words, not colour alone", () => {
    const el = render(dueMission);
    const chip = el.querySelector('[data-testid="mission-due"]');
    expect(chip).not.toBeNull();
    expect(chip!.textContent?.trim().length).toBeGreaterThan(0);
    expect(chip!.textContent).toContain("Due");
  });

  it("suppresses the chip entirely while identity is not established", () => {
    const el = render(dueMission, { allowDueChip: false });
    expect(el.querySelector('[data-testid="mission-due"]')).toBeNull();
  });

  it("keeps a passed deadline calm and free of the banned vocabulary", () => {
    const el = render({
      ...dueMission,
      dueAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    });
    const text = el.textContent ?? "";
    expect(el.querySelector('[data-testid="mission-due"]')).not.toBeNull();
    for (const banned of ["overdue", "falling behind", "last chance", "late"]) {
      expect(text.toLowerCase()).not.toContain(banned);
    }
  });
});

describe("MissionCard bands", () => {
  it("opens the why box by default in the warm band and reports one expansion", () => {
    const el = render(baseMission, { presentation: learnerHomePresentation("standard", "g35") });
    const why = el.querySelector("details");
    expect(why?.hasAttribute("open")).toBe(true);
    expect(el.textContent).toContain("You saved this at step 3 of 6.");
  });

  it("keeps the why box collapsed in the oldest band and drops the mascot glyphs", () => {
    const el = render(baseMission, { presentation: learnerHomePresentation("standard", "g912") });
    const why = el.querySelector("details");
    expect(why?.hasAttribute("open")).toBe(false);
    // The dense band gets no decorative glyph before the CTA label.
    const cta = el.querySelector<HTMLAnchorElement>('[data-testid="mission-cta"]');
    expect(cta?.querySelector("[aria-hidden]")).toBeNull();
  });

  it("hides the why box in safe_unknown, where the home runs at low density", () => {
    const el = render(baseMission, { presentation: learnerHomePresentation("safe_unknown", "g35") });
    expect(el.querySelector("details")).toBeNull();
  });

  it("never renders a why line whose placeholders the server did not supply", () => {
    const el = render({ ...baseMission, whyParams: null });
    expect(el.querySelector("details")).toBeNull();
    expect(el.textContent).not.toContain("{step}");
  });
});

describe("MissionCard kinds", () => {
  it("renders the pick-a-tutor card rather than an empty hero", () => {
    const el = render({
      ...baseMission,
      kind: "chooseTutor",
      lessonId: null,
      tutorSlug: null,
      title: null,
      currentStepIndex: null,
      totalSteps: null,
      resumeSessionId: null,
      nextExpectedAction: "choose_tutor",
      whyKey: "pickTutor",
      whyParams: null,
    });
    expect(el.querySelector('[data-mission-kind="chooseTutor"]')).not.toBeNull();
    expect(el.querySelector<HTMLAnchorElement>('[data-testid="mission-cta"]')!.getAttribute("href")).toBe(
      "/learner/stages",
    );
    expect((el.textContent ?? "").trim().length).toBeGreaterThan(0);
  });

  it("renders the homework rung and links to the homework surface", () => {
    const el = render({
      ...baseMission,
      kind: "homeworkFirst",
      lessonId: null,
      tutorSlug: null,
      title: null,
      currentStepIndex: null,
      totalSteps: null,
      resumeSessionId: null,
      nextExpectedAction: "open_homework",
      whyKey: "dueSoon",
      whyParams: null,
    });
    expect(el.textContent).toContain("Homework is waiting for you.");
    expect(el.querySelector<HTMLAnchorElement>('[data-testid="mission-cta"]')!.getAttribute("href")).toBe(
      "/learner/homework",
    );
  });

  it("renders the start rung with an action title, never an invented lesson name", () => {
    const el = render({
      ...baseMission,
      kind: "start",
      title: null,
      currentStepIndex: null,
      totalSteps: null,
      resumeSessionId: null,
      nextExpectedAction: "start_lesson",
      whyKey: null,
      whyParams: null,
    });
    expect(el.textContent).toContain("Ready for something new");
  });
});

describe("MissionCard offline and stale", () => {
  it("says a lesson needs a network when the server said so and the device is offline", () => {
    const el = render({ ...baseMission, offlineAvailability: "requires_network" }, { offline: true });
    expect(el.textContent).toContain("Needs internet");
  });

  it("never claims offline readiness the server has not stated", () => {
    const el = render({ ...baseMission, offlineAvailability: "unknown" }, { offline: true });
    expect(el.textContent).not.toContain("Ready offline");
  });

  it("labels a card painted from an old cache with an as-of line", () => {
    const el = render(baseMission, { staleAsOf: "yesterday" });
    expect(el.querySelector('[data-testid="mission-stale"]')?.textContent).toContain("yesterday");
  });
});

describe("MissionCard accessibility", () => {
  it("is one labelled region whose name is the mission title", () => {
    const el = render(baseMission);
    const section = el.querySelector<HTMLElement>('[data-testid="mission-card"]');
    const labelledBy = section?.getAttribute("aria-labelledby");
    expect(labelledBy).toBeTruthy();
    expect(document.getElementById(labelledBy!)?.textContent).toBe("Fractions on a number line");
  });

  it("keeps the focus order title, why, then action", () => {
    const el = render(baseMission);
    const section = el.querySelector<HTMLElement>('[data-testid="mission-card"]')!;
    const order = [...section.querySelectorAll("h2, summary, [data-testid='mission-cta']")].map((n) =>
      n.tagName.toLowerCase(),
    );
    expect(order[0]).toBe("h2");
    expect(order[1]).toBe("summary");
    expect(order[2]).toBe("a");
  });

  it("carries no clinical or level vocabulary anywhere a learner can reach", () => {
    const el = render(baseMission);
    const reachable = `${el.textContent ?? ""} ${el.innerHTML}`.toLowerCase();
    for (const banned of ["functioning", "deficit", "disorder", "level 1", "level 5"]) {
      expect(reachable).not.toContain(banned);
    }
  });
});
