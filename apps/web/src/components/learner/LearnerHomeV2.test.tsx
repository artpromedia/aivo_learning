// @vitest-environment jsdom
/**
 * The learner home composition (boards 1a, 1c, 1d).
 *
 * The locks:
 *  1. safe_unknown (board 1c): the plain-words banner, the four always-on
 *     supports at 72px or more, low density (no recommendations, no journey
 *     strip) and NO deadline anywhere, because identity is not established.
 *  2. Offline (board 1d) shows the honest banner and, when the cached mission
 *     is older than 24h, an "as of" line. It never claims a sync.
 *  3. The empty state is the pick-a-tutor card, never an empty hero.
 *  4. No fabricated numbers: no "%" anywhere in the DOM.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { learnerPresentationCacheKey } from "@aivo/learner-ui/presentation";
import type { Learner, LessonRun, Result } from "@/lib/contracts/types";
import type { MissionDTO } from "@/lib/api/learner-home";

const FRAGMENT: Record<string, string> = {
  "learner.safeUnknown.banner": "All the helps are on today. An adult can adjust settings anytime.",
  "learner.safeUnknown.supportsAria": "Your supports",
  "learner.safeUnknown.supports.break": "Take a break",
  "learner.safeUnknown.supports.readAloud": "Read aloud",
  "learner.safeUnknown.supports.iNeed": "I need…",
  "learner.safeUnknown.supports.saveExit": "Exit and save",
  "learner.home.subOneThing": "Here's your one thing to start today.",
  "learner.home.offline.banner": "You're offline. Your work is safe on this device.",
  "learner.home.offline.willSync": "We'll sync when you're back.",
  "learner.home.stale.asOf": "As of {when}.",
  "learner.home.mission.kickerContinue": "Continue with {tutor}",
  "learner.home.mission.kickerPick": "Getting started",
  "learner.home.mission.stepOf": "Step {step} of {total}",
  "learner.home.mission.savedAtStep": "Saved at step {step}.",
  "learner.home.mission.whyThis": "Why this?",
  "learner.home.mission.dueTomorrow": "Due tomorrow",
  "learner.home.mission.why.resumeSaved": "You saved this at step {step} of {total}.",
  "learner.home.mission.why.pickTutor": "Pick someone to learn with to get started.",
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
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/learner",
}));

vi.mock("@/lib/learner-analytics", () => ({
  trackLearnerEvent: vi.fn(),
}));

const getLearner = vi.fn<(id: string) => Promise<Result<Learner | undefined>>>();
const listLessonRuns = vi.fn<(id: string) => Promise<Result<LessonRun[]>>>();
vi.mock("@/lib/api", () => ({
  getLearner: (id: string) => getLearner(id),
  listLessonRuns: (id: string) => listLessonRuns(id),
  listHomework: () => Promise.resolve({ status: "success", data: [] }),
  getLearnerRewards: () => Promise.resolve({ status: "success", data: undefined }),
}));

const getLearnerMission = vi.fn<() => Promise<Result<{ mission: MissionDTO }>>>();
vi.mock("@/lib/api/learner-home", () => ({
  getLearnerMission: () => getLearnerMission(),
}));

vi.mock("@/lib/api/classroom-sync", () => ({
  getLearnerClasswork: () => Promise.resolve({ status: "success", data: [] }),
}));

const { LearnerHomeV2 } = await import("./LearnerHomeV2");
const { missionCacheKey } = await import("./home/missionCache");

const mission: MissionDTO = {
  kind: "continue",
  lessonId: "lesson-1",
  tutorSlug: "nova",
  title: "Fractions on a number line",
  currentStepIndex: 2,
  totalSteps: 6,
  estimatedMinutesRemaining: null,
  lastActivityAt: null,
  resumeSessionId: "sess-abc",
  nextExpectedAction: "resume_step",
  offlineAvailability: "unknown",
  dueAt: null,
  dueSource: null,
  recommendationReasonCode: null,
  whyKey: "resumeSaved",
  whyParams: { step: "3", total: "6" },
};

const nextMission: MissionDTO = {
  ...mission,
  kind: "start",
  lessonId: null,
  title: "Ready for something new",
  currentStepIndex: null,
  totalSteps: null,
  resumeSessionId: null,
  nextExpectedAction: "start_lesson",
  whyKey: "nextSkill",
  whyParams: null,
};

const inProgressRun = {
  id: "sess-live",
  learnerId: "learner-1",
  tutorId: "nova",
  subject: "math",
  title: "Comparing fractions",
  status: "in_progress",
} satisfies LessonRun;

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

let root: Root | null = null;
let host: HTMLElement;

async function mount(name = "Sam"): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<LearnerHomeV2 userId="learner-1" name={name} />);
  });
  return host;
}

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, "onLine", { configurable: true, value });
}

beforeEach(() => {
  window.localStorage.clear();
  setOnline(true);
  getLearner.mockReset();
  listLessonRuns.mockReset();
  getLearnerMission.mockReset();
  listLessonRuns.mockResolvedValue({ status: "success", data: [] });
  getLearnerMission.mockResolvedValue({ status: "success", data: { mission } });
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  host?.remove();
});

describe("safe_unknown home (board 1c)", () => {
  beforeEach(() => {
    getLearner.mockResolvedValue({
      status: "error",
      error: { code: "NETWORK", message: "Network error" },
    });
  });

  it("shows the plain-words banner and no clinical or level vocabulary", async () => {
    const el = await mount();
    expect(el.querySelector('[data-testid="safe-unknown-banner"]')?.textContent).toBe(
      "All the helps are on today. An adult can adjust settings anytime.",
    );
    const reachable = `${el.textContent ?? ""} ${el.innerHTML}`.toLowerCase();
    for (const banned of ["functioning", "deficit", "disorder", "level 1", "safe_unknown"]) {
      expect(reachable).not.toContain(banned);
    }
  });

  it("pins the four always-on supports at the 72px floor, each with a word label", async () => {
    const el = await mount();
    const grid = el.querySelector('[data-testid="safe-unknown-supports"]');
    expect(grid).not.toBeNull();
    const cells = [...grid!.querySelectorAll("a, button")];
    expect(cells).toHaveLength(4);
    for (const cell of cells) {
      const minHeight = (cell as HTMLElement).style.minHeight;
      expect(Number.parseInt(minHeight, 10)).toBeGreaterThanOrEqual(72);
      // The label is a word, never the emoji on its own.
      const text = (cell.textContent ?? "").replace(/[^\p{L}]/gu, "");
      expect(text.length).toBeGreaterThan(2);
    }
    expect(grid!.textContent).toContain("Take a break");
    expect(grid!.textContent).toContain("Exit and save");
  });

  it("runs at low density: no recommendations and no journey strip", async () => {
    listLessonRuns.mockResolvedValue({
      status: "success",
      data: [
        { id: "r1", learnerId: "learner-1", tutorId: "nova", subject: "math", title: "Ready one", status: "ready" },
        { id: "r2", learnerId: "learner-1", tutorId: "sage", subject: "ela", title: "Ready two", status: "ready" },
      ] as LessonRun[],
    });
    const el = await mount();
    expect(el.textContent).not.toContain("Ready one");
    expect(el.textContent).not.toContain("Ready two");
  });

  it("shows no deadline at all, because identity is not established", async () => {
    getLearnerMission.mockResolvedValue({
      status: "success",
      data: {
        mission: {
          ...mission,
          dueAt: new Date(Date.now() + 26 * 3600_000).toISOString(),
          dueSource: "teacher_assignment",
        },
      },
    });
    const el = await mount();
    expect(el.querySelector('[data-testid="mission-due"]')).toBeNull();
    expect(el.textContent).not.toContain("Due");
  });

  it("still renders the mission, with no fabricated percentage", async () => {
    const el = await mount();
    expect(el.querySelector('[data-testid="mission-card"]')).not.toBeNull();
    expect(el.textContent).not.toContain("%");
  });
});

describe("pre-symbolic home", () => {
  it("keeps the large resume action solid violet and linked to the saved lesson", async () => {
    getLearner.mockResolvedValue({ status: "success", data: learner(5) });
    const el = await mount();
    const cta = el.querySelector<HTMLAnchorElement>('a[href="/learner/stage/nova?resume=sess-abc"]');
    expect(cta?.classList.contains("min-h-[180px]")).toBe(true);
    expect(cta?.getAttribute("style")).not.toContain("gradient(");
    expect(cta?.style.backgroundColor).toBe("var(--access-accent)");
    expect(cta?.style.boxShadow).toBe("0 4px 10px rgb(var(--access-ink-rgb) / 0.11)");
  });
});

describe("known home", () => {
  beforeEach(() => {
    getLearner.mockResolvedValue({ status: "success", data: learner(1) });
  });

  it("renders the mission hero with the resume deep link", async () => {
    const el = await mount();
    expect(el.querySelector('[data-testid="safe-unknown-banner"]')).toBeNull();
    expect(el.querySelectorAll("[data-primary-action]")).toHaveLength(1);
    expect(
      el.querySelector<HTMLAnchorElement>('[data-testid="mission-cta"]')!.getAttribute("href"),
    ).toBe("/learner/stage/nova?resume=sess-abc");
    expect(el.textContent).toContain("Step 3 of 6");
    expect(el.textContent).not.toContain("%");
  });

  it("uses an in-progress lesson run as the single primary action", async () => {
    getLearnerMission.mockResolvedValue({ status: "success", data: { mission: nextMission } });
    listLessonRuns.mockResolvedValue({ status: "success", data: [inProgressRun] });

    const el = await mount();
    expect(el.querySelectorAll("[data-primary-action]")).toHaveLength(1);
    const cta = el.querySelector<HTMLAnchorElement>('[data-testid="mission-cta"]');
    expect(cta?.getAttribute("href")).toBe("/learner/stage/nova?resume=sess-live");
    expect(cta?.textContent).toContain("Continue with Nova");
    expect(el.textContent).toContain("Comparing fractions");
  });

  it("uses the next mission as the single primary action without an in-progress run", async () => {
    getLearnerMission.mockResolvedValue({ status: "success", data: { mission: nextMission } });
    listLessonRuns.mockResolvedValue({ status: "success", data: [] });

    const el = await mount();
    expect(el.querySelectorAll("[data-primary-action]")).toHaveLength(1);
    expect(el.textContent).toContain("Ready for something new");
    expect(el.querySelector<HTMLAnchorElement>('[data-testid="mission-cta"]')?.getAttribute("href"))
      .toBe("/learner/stage/nova");
  });

  it("resolves failed mission reads to one Choose a lesson primary action", async () => {
    getLearnerMission.mockResolvedValue({
      status: "error",
      error: { code: "NETWORK", message: "Network error" },
    });
    const el = await mount();
    const primary = el.querySelectorAll('a[href="/learner/stages"]');
    expect(primary).toHaveLength(1);
    expect(el.querySelectorAll("[data-primary-action]")).toHaveLength(1);
    expect(primary[0].textContent).toContain("Choose a lesson");
    expect(el.querySelector('[data-testid="home-skeleton"]')).toBeNull();
  });

  it("uses the learner profile name when the session has no display name", async () => {
    getLearner.mockResolvedValue({
      status: "success",
      data: { ...learner(1), firstName: "Liam" },
    });

    const el = await mount("");
    expect(el.textContent).toContain("Liam");
    expect(el.textContent).not.toContain("Hi!");
  });

  it("renders the pick-a-tutor card rather than an empty hero", async () => {
    getLearnerMission.mockResolvedValue({
      status: "success",
      data: {
        mission: {
          ...mission,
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
        },
      },
    });
    const el = await mount();
    const card = el.querySelector('[data-mission-kind="chooseTutor"]');
    expect(card).not.toBeNull();
    expect((card!.textContent ?? "").trim().length).toBeGreaterThan(0);
  });

  it("hides the Also today section entirely when nothing real is waiting", async () => {
    const el = await mount();
    expect(el.querySelector('[data-testid="also-today"]')).toBeNull();
  });
});

describe("offline and stale (board 1d)", () => {
  beforeEach(() => {
    getLearner.mockResolvedValue({ status: "success", data: learner(1) });
  });

  it("shows the honest offline banner and never claims a completed sync", async () => {
    setOnline(false);
    const el = await mount();
    const text = el.textContent ?? "";
    expect(text).toContain("You're offline. Your work is safe on this device.");
    expect(text).toContain("We'll sync when you're back.");
    expect(text.toLowerCase()).not.toContain("synced");
  });

  it("paints the cached mission with an as-of line when the read fails and the cache is old", async () => {
    window.localStorage.setItem(
      missionCacheKey("learner-1"),
      JSON.stringify({
        schemaVersion: 1,
        kind: "continue",
        title: "Fractions on a number line",
        tutorSlug: "nova",
        currentStepIndex: 2,
        totalSteps: 6,
        resumeSessionId: "sess-abc",
        cachedAt: new Date(Date.now() - 3 * 24 * 3600_000).toISOString(),
      }),
    );
    setOnline(false);
    getLearnerMission.mockResolvedValue({
      status: "error",
      error: { code: "NETWORK", message: "Network error" },
    });
    const el = await mount();
    expect(el.querySelector('[data-testid="mission-stale"]')?.textContent).toContain("yesterday");
    expect(el.textContent).toContain("Fractions on a number line");
    // The cache holds no deadline and no why line, so neither can appear.
    expect(el.querySelector('[data-testid="mission-due"]')).toBeNull();
    expect(el.querySelector("details")).toBeNull();
  });

  it("persists the last good mission after a successful read", async () => {
    await mount();
    const raw = window.localStorage.getItem(missionCacheKey("learner-1"));
    expect(raw).not.toBeNull();
    const cached = JSON.parse(raw as string) as Record<string, unknown>;
    expect(cached.title).toBe("Fractions on a number line");
    expect(cached.dueAt).toBeUndefined();
    expect(cached.whyKey).toBeUndefined();
  });
});

describe("the profile envelope", () => {
  it("is written on a successful read so the next visit degrades to cached_safe", async () => {
    getLearner.mockResolvedValue({ status: "success", data: learner(2) });
    await mount();
    const raw = window.localStorage.getItem(learnerPresentationCacheKey("learner-1"));
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw as string).profile).toBe("supported");
  });
});
