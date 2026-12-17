// @vitest-environment jsdom
/**
 * Tutor discovery (boards 1e and 1f, handoff slice D3).
 *
 * The locks:
 *  1. recCount is honored literally. A profile that asks for zero
 *     recommendation cards gets zero, and the row is HIDDEN rather than padded
 *     to one, which is what the old Math.max(recCount, 1) did.
 *  2. Interest personalization needs resolution.state === "known". Outside it
 *     the surface does not even ask for the interest list, and no chip, no
 *     overflow control and no interest why line appear.
 *  3. Why lines are built from real fields only: the ready run that produced
 *     the card, plus the server's own reasonCode when an interest is in
 *     rotation. No reasonCode means no interest clause.
 *  4. The action response IS the new list. After a stop the cards re-render
 *     without the theme in the same pass, with no second read.
 *  5. The whole 14-tutor team stays first-class, and singular vs plural
 *     routing is preserved: recommendation and catalog cards go to the
 *     PREVIEW (/learner/stages/:id), a resume goes to the SHELL
 *     (/learner/stage/:id).
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { learnerPresentationCacheKey } from "@aivo/learner-ui/presentation";
import type { Learner, LessonRun, Result, Tutor } from "@/lib/contracts/types";
import type { LearnerInterestsPayload } from "@/lib/api/learner-interests";
import { ALL_TUTOR_KEYS } from "@aivo/billing-entitlements";

const availabilityScope = vi.hoisted(() => vi.fn());
/** Set to override the availability result for one test; null = ready. */
const availabilityOverride = vi.hoisted(() => ({ result: null as unknown }));
vi.mock("@/lib/api/useEffectiveAvailability", () => ({ useEffectiveAvailability: (scope: unknown) => { availabilityScope(scope); return ({ result: availabilityOverride.result ?? { status: "ready", perTutor: {}, expiresAt: Date.now() + 60000 }, retry: vi.fn() }); } }));

const FRAGMENT: Record<string, string> = {
  "learner.discovery.catalogTitle": "All subjects",
  "learner.discovery.catalogNote": "{count} tutors · every subject stays available",
  "learner.discovery.seeAll": "See all {count} tutors",
  "learner.discovery.preview": "Preview",
  "learner.discovery.previewAria": "Preview {name}",
  "learner.discovery.tier.core": "Core",
  "learner.discovery.tier.expansion": "Expansion",
  "learner.discovery.themeChip": "Examples use your interest: {interest}",
  "learner.discovery.why.label": "Why:",
  "learner.discovery.why.readyRun": "This one is ready for you to start.",
  "learner.discovery.why.interest.self_pick": "Examples use {interest}, you chose it.",
  "learner.discovery.why.interest.caregiver_pick": "Examples use {interest}, added by a grown-up.",
  "learner.discovery.interest.trigger": "Choices for this suggestion",
  "learner.discovery.interest.dialogTitle": "Choices for {interest}",
  "learner.discovery.interest.close": "Close",
  "learner.discovery.interest.shapesExamples": "It shapes examples only.",
  "learner.discovery.interest.source.self_pick": "You picked this interest.",
  "learner.discovery.interest.use": "Use this interest",
  "learner.discovery.interest.onNow": "On now",
  "learner.discovery.interest.notToday": "Not today",
  "learner.discovery.interest.somethingDifferent": "Something different",
  "learner.discovery.interest.stop": "Stop using this interest",
  "learner.discovery.interest.goalNote": "Your class goal never changes, only the examples do.",
  "learner.discovery.interest.saving": "Saving your choice",
  "learner.discovery.interest.savedUse": "{interest} is on now.",
  "learner.discovery.interest.savedNotToday": "{interest} is paused for today.",
  "learner.discovery.interest.savedSwap": "{interest} is paused. The next one is ready.",
  "learner.discovery.interest.savedStop": "{interest} is off now.",
  "learner.discovery.interest.stillOff": "{interest} stays off. A grown-up can turn it back on.",
  "learner.discovery.interest.failed": "That did not save, so nothing changed. Try again.",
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
    useLocale: () => "en",
  };
});

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/learner/stages",
}));

const trackLearnerEvent = vi.fn();
vi.mock("@/lib/learner-analytics", () => ({
  trackLearnerEvent: (name: string, props?: Record<string, unknown>) =>
    trackLearnerEvent(name, props),
}));

const getLearner = vi.fn<(id: string) => Promise<Result<Learner | undefined>>>();
const listLessonRuns = vi.fn<(id: string) => Promise<Result<LessonRun[]>>>();
const listTutorsForLearner = vi.fn<(id: string) => Promise<Result<Tutor[]>>>();
const shellRegistry = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/api", () => ({
  getLearner: (id: string) => getLearner(id),
  listLessonRuns: (id: string) => listLessonRuns(id),
  listTutorsForLearner: (id: string) => listTutorsForLearner(id),
  getLearnerUsage: () => Promise.resolve({ status: "success", data: undefined }),
}));

vi.mock("@/lib/api/lesson-shell", () => ({
  listLessonShellTutors: () => shellRegistry.get(),
  jsonCall: () => Promise.resolve({ status: "error", error: { code: "NETWORK", message: "" } }),
  dual: () => Promise.resolve({ status: "error", error: { code: "NETWORK", message: "" } }),
}));

const getLearnerInterests = vi.fn<() => Promise<Result<LearnerInterestsPayload>>>();
const actOnLearnerInterest =
  vi.fn<(slug: string, action: string) => Promise<Result<LearnerInterestsPayload>>>();
vi.mock("@/lib/api/learner-interests", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/learner-interests")>();
  return {
    ...actual,
    getLearnerInterests: () => getLearnerInterests(),
    actOnLearnerInterest: (slug: string, action: string) => actOnLearnerInterest(slug, action),
  };
});

const readinessApi = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/api/tutor-readiness", () => ({
  getTutorReadiness: (id: string) => readinessApi.get(id),
  effectiveReadiness: (row: { readiness?: string; readinessV2?: { state: string } }) =>
    row.readinessV2?.state ?? (row.readiness === "ready" || row.readiness === "practice_only" ? row.readiness : "unavailable"),
}));

const { StagesClient } = await import("./StagesClient");

/* ------------------------------------------------------------------ */
/* Fixtures                                                            */
/* ------------------------------------------------------------------ */

function learner(level: 1 | 2 | 3 | 4 | 5): Learner {
  return {
    id: "learner-1",
    firstName: "Sam",
    lastName: "R",
    age: 9,
    gradeBand: "3-5",
    functioningLevel: level,
    status: "active",
    streakDays: 0,
    hasIep: false,
    guardianIds: [],
  } as unknown as Learner;
}

function tutor(id: string, tier: "core" | "expansion" = "core"): Tutor {
  return {
    id,
    name: id[0].toUpperCase() + id.slice(1),
    subject: id === "sage" ? "ela" : "math",
    emoji: "🔢",
    color: "var(--tutor-nova)",
    tier,
    surface: "number_line",
    unlocked: true,
  } as unknown as Tutor;
}

function readyRun(id: string, tutorId: string, title: string): LessonRun {
  return {
    id,
    learnerId: "learner-1",
    tutorId,
    subject: tutorId === "sage" ? "ela" : "math",
    title,
    status: "ready",
  } as unknown as LessonRun;
}

function interests(overrides: Partial<LearnerInterestsPayload> = {}): LearnerInterestsPayload {
  return {
    learnerId: "learner-1",
    interests: [
      { slug: "trains", state: "active", pausedUntil: null, active: true, reasonCode: "self_pick" },
    ],
    scored: [{ slug: "trains", score: 0.9, blocked: false, signalCount: 2, reasonCode: "self_pick" }],
    topTheme: { slug: "trains", label: "Trains", reasonCode: "self_pick" },
    ...overrides,
  };
}

const STOPPED: LearnerInterestsPayload = {
  learnerId: "learner-1",
  interests: [
    { slug: "trains", state: "stopped", pausedUntil: null, active: false, reasonCode: "self_pick" },
  ],
  scored: [],
  topTheme: null,
};

/* ------------------------------------------------------------------ */
/* Harness                                                             */
/* ------------------------------------------------------------------ */

let root: Root | null = null;
let host: HTMLElement;

async function mount(sessionUserId: string | null = "actor-1", learnerId = "learner-1"): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<React.StrictMode><StagesClient learnerId={learnerId} sessionUserId={sessionUserId} /></React.StrictMode>);
  });
  return host;
}

function q(testId: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

function all(testId: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`)];
}

async function click(el: HTMLElement | null) {
  if (!el) throw new Error("nothing to click");
  await act(async () => {
    el.click();
  });
}

beforeEach(() => {
  availabilityOverride.result = null;
  window.localStorage.clear();
  getLearner.mockReset();
  listLessonRuns.mockReset();
  listTutorsForLearner.mockReset();
  getLearnerInterests.mockReset();
  actOnLearnerInterest.mockReset();
  trackLearnerEvent.mockReset();
  readinessApi.get.mockReset().mockResolvedValue({ status: "ok", rows: [] });
  shellRegistry.get.mockReset().mockResolvedValue({ status: "error", error: { code: "NETWORK", message: "no registry" } });

  getLearner.mockResolvedValue({ status: "success", data: learner(1) });
  listTutorsForLearner.mockResolvedValue({
    status: "success",
    data: [tutor("nova"), tutor("sage"), tutor("muse", "expansion")],
  });
  listLessonRuns.mockResolvedValue({
    status: "success",
    data: [readyRun("r1", "nova", "Equal shares"), readyRun("r2", "sage", "Main idea")],
  });
  getLearnerInterests.mockResolvedValue({ status: "success", data: interests() });
});

describe("the availability notice names its state by id", () => {
  it("marks the still-checking notice as loading, and renders none once availability is ready", async () => {
    availabilityOverride.result = { status: "loading" };
    await mount();
    const notice = q("tutors-availability-notice");
    expect(notice?.getAttribute("data-state")).toBe("loading");
    expect(notice?.getAttribute("role")).toBe("status");
    await act(async () => root!.unmount());
    root = null;
    host.remove();

    availabilityOverride.result = null;
    await mount();
    expect(q("tutors-availability-notice")).toBeNull();
  });

  // 2026-11-15: a refused check printed its sentence in the notice AND on
  // every tile, and told a signed-in learner to sign in again.
  const count = (text: string, needle: string) => text.split(needle).length - 1;

  it("says a page-wide refusal once, in the notice, with a check-again control, and no sign-in advice", async () => {
    availabilityOverride.result = { status: "unauthorized" };
    const el = await mount();
    const message = "We couldn't check these lessons for you. Check again, pick another tutor, or ask a grown-up for help";
    expect(q("tutors-availability-notice")?.getAttribute("data-state")).toBe("unauthorized");
    expect(count(el.textContent ?? "", message)).toBe(1);
    expect(el.textContent).not.toMatch(/sign(ing)? in again|permission to check/i);
    expect(q("tutors-availability-retry")?.textContent).toBe("Check again");
    // Every tile still carries its state id for journeys.
    expect(el.querySelectorAll('a[data-availability="unauthorized"]').length).toBeGreaterThan(0);
  });

  it("says still-checking once, and no tile claims the check failed", async () => {
    availabilityOverride.result = { status: "loading" };
    const el = await mount();
    expect(count(el.textContent ?? "", "Checking lessons…")).toBe(1);
    expect(el.textContent).not.toContain("We couldn't check this right now");
    expect(q("tutors-availability-retry")).toBeNull();
  });

  it("keeps a one-tile failure on that tile", async () => {
    availabilityOverride.result = { status: "ready", perTutor: {}, failures: { nova: "unavailable" }, expiresAt: Date.now() + 60000 };
    await mount();
    expect(q("tutors-card-nova-availability-unavailable")?.textContent).toContain("We couldn't check this right now");
    expect(q("tutors-availability-notice")?.getAttribute("data-state")).toBe("unavailable");
  });
});

it("shows the paused banner, hides new tutor starts, and keeps an in-progress lesson available", async () => {
  shellRegistry.get.mockResolvedValue({
    status: "success",
    data: {
      tutors: [{ slug: "nova" }, { slug: "sage" }],
      homework: { slug: "homework" },
      lessonServing: { state: "paused", code: "lesson_generation_paused", retryable: true },
    },
  });
  listLessonRuns.mockResolvedValue({
    status: "success",
    data: [
      { ...readyRun("r0", "nova", "Comparing fractions"), status: "in_progress", startedAt: "2026-08-24T10:00:00Z" },
      readyRun("r1", "sage", "Main idea"),
    ],
  });
  await mount();

  expect(q("lesson-serving-paused")?.textContent).toContain("Lessons are paused for now");
  expect(q("lesson-serving-paused")?.textContent).toContain("Your saved work is safe.");
  expect(host.querySelector('[data-cta-kind="continue"]')).not.toBeNull();
  expect(q("made-for-you")).toBeNull();
  expect(q("tutor-catalog")).toBeNull();
});

describe("readiness cards stay reachable and learner-scoped", () => {
  it("adds an actionable practice-only outcome outside the existing preview link", async () => {
    readinessApi.get.mockResolvedValue({ status: "ok", rows: [{ tutorSlug: "nova", readiness: "practice_only", readinessV2: { state: "practice_only", reasons: [], objective: null } }] });
    const el = await mount();
    const outcome = el.querySelector('[data-testid="learner-next-step"]')!;
    expect(outcome.textContent).toContain("Practice is ready. A lesson for your goal isn't ready yet.");
    expect(outcome.textContent).not.toContain("estimate is still pending");
    expect(outcome.querySelector("button")?.textContent).toBe("Practice");
    expect(outcome.closest("a")).toBeNull();
    expect(q("tutors-card-nova")?.getAttribute("href")).toBe("/learner/stages/nova");
  });
  it("keeps an unavailable card linked to its tutor preview with an honest label", async () => {
    listTutorsForLearner.mockResolvedValue({
      status: "success",
      data: [tutor("pixel"), tutor("nova"), tutor("sage")],
    });
    readinessApi.get.mockResolvedValue({
      status: "ok",
      rows: [{ tutorSlug: "pixel", readiness: "preparing" }],
    });
    await mount();
    const card = q("tutors-card-pixel") as HTMLAnchorElement;
    expect(card.tagName).toBe("A");
    expect(card.getAttribute("href")).toBe("/learner/stages/pixel");
    expect(card.getAttribute("aria-disabled")).toBeNull();
    expect(card.textContent).toContain("Not ready at your level yet");
  });

  it("a placement-deferred reason shows the honest start-at-your-grade line, never a measured-level claim", async () => {
    // Onboarding decision 5 (docs/onboarding/dob-grade-wire-contract.md): the
    // lesson serves, so the card stays tappable; the line says the level was
    // not measured instead of "Next: {title}".
    readinessApi.get.mockResolvedValue({
      status: "ok",
      rows: [{
        tutorSlug: "nova",
        readiness: "ready",
        nextLessonTitle: "Patterns",
        nextBasis: "fresh_start",
        readinessV2: {
          state: "ready",
          reasons: ["placement_deferred"],
          nextBasis: "fresh_start",
          preparation: null,
          asOf: "2026-11-05T00:00:00Z",
          etag: "e1",
          objective: null,
        },
      }],
    });
    await mount();
    const card = q("tutors-card-nova") as HTMLAnchorElement;
    expect(card.getAttribute("href")).toBe("/learner/stages/nova");
    expect(card.textContent).toContain("Starting at your grade for now");
    expect(card.textContent).not.toContain("Starts with Patterns");
  });

  it("clears the prior learner's rows and ignores an older response", async () => {
    listTutorsForLearner.mockResolvedValue({
      status: "success",
      data: [tutor("pixel"), tutor("nova"), tutor("sage")],
    });
    let resolveOld!: (value: { status: "ok"; rows: { tutorSlug: string; readiness: string }[] }) => void;
    let resolveNew!: (value: { status: "ok"; rows: { tutorSlug: string; readiness: string; nextLessonTitle: string; nextBasis: string }[] }) => void;
    readinessApi.get.mockImplementation((id: string) => new Promise((resolve) => {
      if (id === "learner-1") resolveOld = resolve;
      else resolveNew = resolve;
    }));
    await mount("learner-1");
    await act(async () => {
      root!.render(<React.StrictMode><StagesClient learnerId="learner-2" /></React.StrictMode>);
    });
    expect(q("tutors-card-pixel")?.textContent).not.toContain("Not ready at your level yet");
    await act(async () => resolveNew({
      status: "ok",
      rows: [{ tutorSlug: "nova", readiness: "ready", nextLessonTitle: "Patterns", nextBasis: "fresh_start" }],
    }));
    await act(async () => resolveOld({
      status: "ok",
      rows: [{ tutorSlug: "pixel", readiness: "none" }],
    }));
    expect(q("tutors-card-nova")?.textContent).toContain("Starts with Patterns");
    expect(q("tutors-card-pixel")?.textContent).not.toContain("Not ready at your level yet");
  });
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  host?.remove();
});

/* ------------------------------------------------------------------ */
/* recCount                                                            */
/* ------------------------------------------------------------------ */

describe("recCount is honored, including zero", () => {
  it("hides the recommendation row entirely when the profile asks for no cards", async () => {
    // Non-verbal resolves to recCount 0. Two runs ARE ready, so the old
    // Math.max(recCount, 1) would still have shown one card here.
    getLearner.mockResolvedValue({ status: "success", data: learner(4) });
    await mount();

    expect(q("made-for-you")).toBeNull();
    expect(all("made-for-you-card")).toHaveLength(0);
  });

  it("shows every ready run the profile asked for and never pads the row", async () => {
    await mount();
    // Standard asks for 3; only 2 runs are ready, so 2 cards render.
    expect(q("made-for-you")).not.toBeNull();
    expect(all("made-for-you-card")).toHaveLength(2);
  });

  it("hides the row when nothing is ready, rather than showing an empty section", async () => {
    listLessonRuns.mockResolvedValue({ status: "success", data: [] });
    await mount();
    expect(q("made-for-you")).toBeNull();
  });

  it("caps at the profile's count when more runs are ready than it asked for", async () => {
    // Supported asks for 2.
    getLearner.mockResolvedValue({ status: "success", data: learner(2) });
    listLessonRuns.mockResolvedValue({
      status: "success",
      data: [
        readyRun("r1", "nova", "One"),
        readyRun("r2", "sage", "Two"),
        readyRun("r3", "muse", "Three"),
      ],
    });
    await mount();
    expect(all("made-for-you-card")).toHaveLength(2);
  });
});

/* ------------------------------------------------------------------ */
/* Personalization gating                                              */
/* ------------------------------------------------------------------ */

describe("interest personalization waits for a known profile", () => {
  it("does not ask for interests, or theme anything, on a cached_safe read", async () => {
    // A cached envelope plus a failed read is cached_safe: the surface still
    // composes at the cached density, but identity is not established.
    window.localStorage.setItem(
      learnerPresentationCacheKey("learner-1"),
      JSON.stringify({
        schemaVersion: 1,
        profile: "standard",
        ageBand: "g35",
        cachedAt: new Date().toISOString(),
      }),
    );
    getLearner.mockResolvedValue({
      status: "error",
      error: { code: "NETWORK", message: "Network error" },
    });
    await mount();

    // The cards are still there at the cached density...
    expect(all("made-for-you-card").length).toBeGreaterThan(0);
    // ...but nothing about interests is.
    expect(getLearnerInterests).not.toHaveBeenCalled();
    expect(q("interest-theme-chip")).toBeNull();
    expect(q("interest-overflow")).toBeNull();
    expect(host.textContent).not.toContain("Trains");
  });

  it("does not ask for interests when the profile read is forbidden", async () => {
    getLearner.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "Forbidden" },
    });
    await mount();
    expect(getLearnerInterests).not.toHaveBeenCalled();
    expect(q("interest-theme-chip")).toBeNull();
  });

  it("asks once and themes the row when the profile read landed", async () => {
    await mount();
    expect(getLearnerInterests).toHaveBeenCalledTimes(1);
    expect(q("interest-theme-chip")?.textContent).toContain("Examples use your interest: Trains");
    expect(all("interest-overflow")).toHaveLength(2);
  });

  it("renders no theming when the server's pick is not usable", async () => {
    getLearnerInterests.mockResolvedValue({ status: "success", data: STOPPED });
    await mount();
    expect(q("interest-theme-chip")).toBeNull();
    expect(q("interest-overflow")).toBeNull();
  });

  it("renders no theming when the interest read itself fails", async () => {
    getLearnerInterests.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "Learner access required" },
    });
    await mount();
    expect(q("interest-theme-chip")).toBeNull();
    expect(all("made-for-you-card")).toHaveLength(2);
  });
});

/* ------------------------------------------------------------------ */
/* Why lines                                                           */
/* ------------------------------------------------------------------ */

describe("why lines come from real fields only", () => {
  it("names the ready run and the interest attribution the server sent", async () => {
    await mount();
    const why = all("made-for-you-why")[0];
    expect(why.textContent).toContain("This one is ready for you to start.");
    expect(why.textContent).toContain("Examples use Trains, you chose it.");
  });

  it("uses the code the server actually sent, not a favourite one", async () => {
    getLearnerInterests.mockResolvedValue({
      status: "success",
      data: interests({
        interests: [
          {
            slug: "trains",
            state: "active",
            pausedUntil: null,
            active: true,
            reasonCode: "caregiver_pick",
          },
        ],
        topTheme: { slug: "trains", label: "Trains", reasonCode: "caregiver_pick" },
      }),
    });
    await mount();
    const why = all("made-for-you-why")[0];
    expect(why.textContent).toContain("Examples use Trains, added by a grown-up.");
    expect(why.textContent).not.toContain("you chose it");
  });

  it("drops the interest clause entirely when nothing is themed", async () => {
    getLearnerInterests.mockResolvedValue({
      status: "success",
      data: interests({ topTheme: null }),
    });
    await mount();
    const why = all("made-for-you-why")[0];
    expect(why.textContent).toContain("This one is ready for you to start.");
    expect(why.textContent).not.toContain("Examples use");
  });

  it("never fabricates a preference, a minute estimate or a percentage", async () => {
    const el = await mount();
    const reachable = `${el.textContent ?? ""}`;
    expect(reachable).not.toMatch(/we think|you might like|probably|recommended because/i);
    expect(reachable).not.toContain("%");
    expect(reachable).not.toMatch(/~\s*\d+\s*min/);
  });

  it("reports the reason that was actually shown", async () => {
    await mount();
    expect(trackLearnerEvent).toHaveBeenCalledWith("recommendation_reason_shown", {
      why: "self_pick",
      count: 2,
    });
  });
});

/* ------------------------------------------------------------------ */
/* The four actions and the immediate re-render                        */
/* ------------------------------------------------------------------ */

describe("interest controls re-render from the action response", () => {
  async function openSheet() {
    await mount();
    await click(all("interest-overflow")[0]);
    expect(q("interest-control-sheet")).not.toBeNull();
  }

  it("labels the overflow control for what it opens", async () => {
    await mount();
    const trigger = all("interest-overflow")[0];
    expect(trigger.getAttribute("aria-label")).toBe("Choices for this suggestion");
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("drops the theme from every card the moment a stop lands, with no second read", async () => {
    actOnLearnerInterest.mockResolvedValue({ status: "success", data: STOPPED });
    await openSheet();
    await click(q("interest-action-stop"));

    expect(actOnLearnerInterest).toHaveBeenCalledWith("trains", "stop");
    // The POST response IS the new list: nothing re-reads.
    expect(getLearnerInterests).toHaveBeenCalledTimes(1);
    expect(q("interest-control-sheet")).toBeNull();
    expect(q("interest-theme-chip")).toBeNull();
    expect(q("interest-overflow")).toBeNull();
    for (const why of all("made-for-you-why")) {
      expect(why.textContent).not.toContain("Examples use Trains");
      // The real half of the why line survives the stop.
      expect(why.textContent).toContain("This one is ready for you to start.");
    }
    expect(q("interest-action-notice")?.textContent).toBe("Trains is off now.");
  });

  it.each([
    ["not_today", "interest-action-not_today", "Trains is paused for today."],
    ["swap", "interest-action-swap", "Trains is paused. The next one is ready."],
  ])("applies %s from the response and says what happened", async (action, testId, notice) => {
    actOnLearnerInterest.mockResolvedValue({
      status: "success",
      data: {
        learnerId: "learner-1",
        interests: [
          {
            slug: "trains",
            state: "paused",
            pausedUntil: new Date(Date.now() + 3_600_000).toISOString(),
            active: false,
            reasonCode: "self_pick",
          },
        ],
        scored: [],
        topTheme: null,
      },
    });
    await openSheet();
    await click(q(testId));

    expect(actOnLearnerInterest).toHaveBeenCalledWith("trains", action);
    expect(q("interest-theme-chip")).toBeNull();
    expect(q("interest-action-notice")?.textContent).toBe(notice);
  });

  it("keeps the interest on when use lands, and says so", async () => {
    actOnLearnerInterest.mockResolvedValue({ status: "success", data: interests() });
    await openSheet();
    await click(q("interest-action-use"));

    expect(actOnLearnerInterest).toHaveBeenCalledWith("trains", "use");
    expect(q("interest-theme-chip")).not.toBeNull();
    expect(q("interest-action-notice")?.textContent).toBe("Trains is on now.");
  });

  it("keeps the sheet open and changes nothing when a use cannot re-enable an adult's decision", async () => {
    actOnLearnerInterest.mockResolvedValue({ status: "success", data: STOPPED });
    await openSheet();
    await click(q("interest-action-use"));

    expect(q("interest-control-sheet")).not.toBeNull();
    expect(q("interest-sheet-status")?.textContent).toBe(
      "Trains stays off. A grown-up can turn it back on.",
    );
    // Nothing claims the interest came back.
    expect(q("interest-action-notice")?.textContent).toBe("");
  });

  it("changes nothing and says nothing changed when the write fails", async () => {
    actOnLearnerInterest.mockResolvedValue({
      status: "error",
      error: { code: "SVC_503", message: "unavailable" },
    });
    await openSheet();
    await click(q("interest-action-stop"));

    expect(q("interest-control-sheet")).not.toBeNull();
    expect(q("interest-sheet-status")?.textContent).toBe(
      "That did not save, so nothing changed. Try again.",
    );
    // The theme is still there, because nothing was actually applied.
    expect(q("interest-theme-chip")).not.toBeNull();
    expect(q("interest-action-notice")?.textContent).toBe("");
  });

  it("closes on Escape without touching the interest", async () => {
    await openSheet();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(actOnLearnerInterest).not.toHaveBeenCalled();
    expect(q("interest-control-sheet")).toBeNull();
    expect(q("interest-theme-chip")).not.toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* Catalog and routing                                                 */
/* ------------------------------------------------------------------ */

describe("the whole team and the routes", () => {
  it("keeps the authenticated actor separate from the target learner", async () => {
    await mount("caregiver-1");
    expect(availabilityScope).toHaveBeenLastCalledWith(expect.objectContaining({ sessionUserId: "caregiver-1", learnerId: "learner-1" }));
    await act(async () => root!.render(<StagesClient learnerId="learner-1" sessionUserId="caregiver-2" />));
    expect(availabilityScope).toHaveBeenLastCalledWith(expect.objectContaining({ sessionUserId: "caregiver-2", learnerId: "learner-1" }));
  });
  it("does not manufacture an actor when none was supplied", async () => {
    await mount(null);
    expect(availabilityScope).toHaveBeenLastCalledWith(expect.objectContaining({ sessionUserId: null }));
  });

  it("keeps all fourteen tiles and fails closed for omitted availability", async () => {
    listTutorsForLearner.mockResolvedValue({ status: "success", data: ALL_TUTOR_KEYS.map(k => tutor(k)) });
    const el = await mount();
    for (const key of ALL_TUTOR_KEYS) {
      expect(q(`tutors-card-${key}-availability-unknown`)?.textContent).toContain("We couldn't check this right now");
      expect(q(`tutors-card-${key}`)?.getAttribute("href")).toBe(`/learner/stages/${key}`);
    }
    expect(el.querySelectorAll('a[data-availability="unknown"]')).toHaveLength(14);
  });
  it("keeps every entitled subject in the catalog and names no plan tier", async () => {
    const el = await mount();
    expect(q("tutor-catalog")).not.toBeNull();
    expect(el.textContent).toContain("All subjects");
    expect(el.textContent).toContain("3 tutors · every subject stays available");
    expect(el.textContent).not.toContain("Expansion");
    expect(el.textContent).not.toContain("Core");
  });

  it("sends recommendation and catalog cards to the preview, and a resume to the shell", async () => {
    listLessonRuns.mockResolvedValue({
      status: "success",
      data: [
        readyRun("r1", "nova", "Equal shares"),
        {
          id: "r9",
          learnerId: "learner-1",
          tutorId: "sage",
          subject: "ela",
          title: "In flight",
          status: "in_progress",
          startedAt: new Date().toISOString(),
        } as unknown as LessonRun,
      ],
    });
    const el = await mount();
    const hrefs = [...el.querySelectorAll("a")].map((a) => a.getAttribute("href"));

    // Plural: the preview. Singular: the shell. Both must be present.
    expect(hrefs).toContain("/learner/stages/nova");
    expect(hrefs).toContain("/learner/stage/sage");
    expect(hrefs.filter((h) => h === "/learner/stage/nova")).toHaveLength(0);
  });

  it("reports an accepted recommendation when the learner opens its preview", async () => {
    const el = await mount();
    const preview = [...el.querySelectorAll("a")].find(
      (a) => a.getAttribute("aria-label") === "Preview Math",
    );
    await click(preview as HTMLElement);
    expect(trackLearnerEvent).toHaveBeenCalledWith("recommendation_accepted", { tutor: "nova" });
  });

  it("keeps no clinical or level vocabulary anywhere a learner can reach", async () => {
    const el = await mount();
    const reachable = `${el.textContent ?? ""} ${el.innerHTML}`.toLowerCase();
    for (const banned of [
      "functioning",
      "deficit",
      "disorder",
      "level 1",
      "safe_unknown",
      "falling behind",
      "last chance",
    ]) {
      expect(reachable).not.toContain(banned);
    }
  });
});

describe("interest ownership", () => {
  it("hides a different learner's interest even when the profile is known", async () => {
    getLearnerInterests.mockResolvedValue({ status: "success", data: interests({ learnerId: "learner-2" }) });
    await mount();
    expect(q("interest-theme-chip")).toBeNull();
    expect(q("interest-overflow")).toBeNull();
    expect(host.textContent).not.toContain("Trains");
  });

  it("does not apply or announce an action answered for a different learner", async () => {
    actOnLearnerInterest.mockResolvedValue({ status: "success", data: { ...STOPPED, learnerId: "learner-2" } });
    await mount();
    await click(all("interest-overflow")[0]);
    await click(q("interest-action-stop"));
    expect(q("interest-theme-chip")).not.toBeNull();
    expect(q("interest-action-notice")?.textContent).toBe("");
    expect(q("interest-sheet-status")?.textContent).toContain("did not save");
  });

  it("drops an open interest sheet when the current session switches learners", async () => {
    await mount();
    await click(all("interest-overflow")[0]);
    expect(q("interest-control-sheet")).not.toBeNull();
    getLearner.mockResolvedValue({ status: "success", data: { ...learner(1), id: "learner-2" } });
    getLearnerInterests.mockResolvedValue({ status: "success", data: { ...STOPPED, learnerId: "learner-2" } });
    listLessonRuns.mockResolvedValue({ status: "success", data: [] });
    await act(async () => root!.render(
      <React.StrictMode><StagesClient learnerId="learner-2" sessionUserId="actor-2" /></React.StrictMode>
    ));
    expect(q("interest-control-sheet")).toBeNull();
    expect(document.body.textContent).not.toContain("Trains");
  });
});
