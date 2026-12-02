// @vitest-environment jsdom
/**
 * A lesson the server would not serve, through the REAL renderer with the
 * session hook mocked to a crafted view.
 *
 * The shell used to offer "Try again" for every such refusal. When the server
 * says the same request will be refused again, that button loops: the learner
 * presses it and lands on the same screen. These cases pin the way out (back,
 * plus the subjects the server named as ready) and keep the retry where the
 * server says a retry can help.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { TutorShellIdentity } from "@aivo/lesson-shell";

const intl = vi.hoisted(() => ({ locale: "en" }));
vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const load = (locale: string) =>
    JSON.parse(
      nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", `${locale}.json`), "utf8"),
    ) as Record<string, unknown>;
  const catalogs: Record<string, Record<string, unknown>> = {};
  const lookup = (messages: Record<string, unknown>, parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useLocale: () => intl.locale,
    useTranslations: (ns?: string) => {
      // No English fallback: a key missing from the page's own catalog shows
      // as its path, so a locale without the refusal copy fails the test.
      const t = (key: string, vals?: Record<string, unknown>) => {
        catalogs[intl.locale] ??= load(intl.locale);
        const found = lookup(catalogs[intl.locale]!, [...(ns ? ns.split(".") : []), ...key.split(".")]);
        let s = typeof found === "string" ? found : `${ns}.${key}`;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.raw = (key: string) => key;
      return t;
    },
  };
});

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/useSpeech", () => ({
  useSpeech: () => ({ speak: vi.fn(), cancel: vi.fn(), speaking: false, supported: false }),
  useSpeechRecognition: () => ({ start: vi.fn(), stop: vi.fn(), listening: false, supported: false }),
}));
vi.mock("@/hooks/useLearnerReadingPrefs", () => ({
  useLearnerAccessibilityProfile: () => null,
  useLearnerReadingPrefs: () => ({}),
}));
vi.mock("@/lib/focus/useLearnerFocusSession", () => ({ useLearnerFocusSession: () => null }));
vi.mock("@/lib/lesson-shell/useStageSound", () => ({
  useStageSound: () => ({ cue: vi.fn(), count: vi.fn(), note: vi.fn(), muted: true, toggle: vi.fn() }),
}));
const stageFlag = vi.hoisted(() => ({ getLearnerStageEnabled: vi.fn() }));
vi.mock("@/lib/api/learner-stage", () => stageFlag);

let currentView: Record<string, unknown>;
vi.mock("@/lib/lesson-shell/useLessonSession", async (importOriginal) => {
  // The real action rule (prepareResolverErrorAction) decides retry vs back;
  // only the hook itself is replaced.
  const actual = await importOriginal<typeof import("@/lib/lesson-shell/useLessonSession")>();
  return {
    ...actual,
    useLessonSession: () => ({
      engagement: { snapshot: { status: "idle", pendingCount: 0, droppedCount: 0 }, appState: () => {} },
      ...currentView,
    }),
  };
});

import { LessonShellClient } from "./LessonShellClient";

const tutor: TutorShellIdentity = {
  slug: "nova" as never,
  name: "Nova",
  emoji: "🔢",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "We take math one small step at a time.",
  shell: "Math workspace",
  shellName: "Math workspace",
};

const start = vi.fn();

function refusedView(prepareRefusal: unknown, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    status: "error",
    systemState: null,
    stateContext: null,
    tutor,
    lesson: null,
    contentProvenance: null,
    renderProfile: null,
    sessionId: null,
    stepIndex: 0,
    step: null,
    stageIndex: 0,
    phase: "idle",
    feedback: null,
    reveal: null,
    revealedHints: [],
    anotherWayText: null,
    encouragement: null,
    showMeText: null,
    stars: 0,
    masteryStart: 0,
    masteryEst: 0,
    breaks: 0,
    hintsUsedTotal: 0,
    onBreak: false,
    chatOpen: false,
    awaitingNext: false,
    usage: null,
    resume: null,
    resumeUnavailable: null,
    entryError: null,
    lessonGenerationPausedResume: null,
    summary: null,
    breakNudge: false,
    online: true,
    error: null,
    errorCode: "lesson_generation_unavailable",
    prepareRefusal,
    responseMethod: null,
    responseMethodSaved: true,
    languageState: null,
    explainer: null,
    explainerView: "hidden",
    agentSay: null,
    agentStatus: null,
    agentBreakOffer: false,
    agentEndEarlyOffer: false,
    agentSurface: null,
    start,
    ...overrides,
  };
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  stageFlag.getLearnerStageEnabled.mockResolvedValue(false);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
  intl.locale = "en";
});

function render(view: Record<string, unknown>, props: Record<string, unknown> = {}) {
  currentView = view;
  act(() => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" {...props} />);
  });
}

const refusalCard = () => host.querySelector<HTMLElement>('[data-testid="lesson-prepare-refusal"]');
const offers = () => [...host.querySelectorAll<HTMLAnchorElement>('[data-testid="lesson-ready-tutor"]')];
const buttons = () => [...host.querySelectorAll("button")].map((b) => b.textContent?.trim());

describe("lesson shell: a lesson the server would not serve", () => {
  it("does not offer Try again when the server says the same request will be refused again", () => {
    render(refusedView({ retryable: false, readyTutors: [] }));

    const card = refusalCard()!;
    expect(card.getAttribute("data-retryable")).toBe("false");
    expect(card.querySelector('[role="alert"]')?.textContent).toBe(
      "This lesson isn't ready yet. Your work is saved. Pick something else for now.",
    );
    expect(buttons()).toEqual(["Go back"]);
    expect(host.querySelector('[data-testid="lesson-ready-tutors"]')).toBeNull();

    act(() => card.querySelector("button")!.click());
    expect(start).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith("/learner/stages");
  });

  it("goes back to the Today page when the lesson was launched from it", () => {
    render(refusedView({ retryable: false, readyTutors: [] }), {
      todayTarget: { lessonId: "lesson-1", objectiveId: "obj-1" },
    });
    act(() => refusalCard()!.querySelector("button")!.click());
    expect(push).toHaveBeenCalledWith("/learner");
  });

  it("lists the subjects the server named as ready, each a link that starts that subject", () => {
    render(
      refusedView({
        retryable: false,
        readyTutors: [
          { tutorSlug: "sage", subject: "Reading", nextLessonTitle: "Main idea" },
          { tutorSlug: "chrono", subject: "History", nextLessonTitle: null },
        ],
      }),
    );

    const list = host.querySelector('[data-testid="lesson-ready-tutors"]')!;
    expect(list.closest("section")?.getAttribute("aria-labelledby")).toBe("lesson-ready-tutors-title");
    expect(host.querySelector("#lesson-ready-tutors-title")?.textContent).toBe("You can start one of these now");
    expect(offers().map((a) => [a.getAttribute("data-tutor-slug"), a.getAttribute("href"), a.textContent])).toEqual([
      ["sage", "/learner/stage/sage", "Start ReadingMain idea"],
      ["chrono", "/learner/stage/chrono", "Start History"],
    ]);
    expect(buttons()).toEqual(["Go back"]);
  });

  it("keeps Try again, with the same offers, when the server says a retry can help", () => {
    render(
      refusedView({ retryable: true, readyTutors: [{ tutorSlug: "sage", subject: "Reading", nextLessonTitle: null }] }),
    );

    const card = refusalCard()!;
    expect(card.getAttribute("data-retryable")).toBe("true");
    expect(card.querySelector('[role="alert"]')?.textContent).toBe(
      "We couldn't get this lesson ready. Your work is saved. Please try again soon.",
    );
    expect(offers().map((a) => a.getAttribute("href"))).toEqual(["/learner/stage/sage"]);
    expect(buttons()).toEqual(["Try again"]);

    act(() => card.querySelector("button")!.click());
    expect(start).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
  });

  it("renders the earlier screen unchanged when the server said nothing about the refusal", () => {
    render(refusedView(null));
    expect(refusalCard()).toBeNull();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(
      "We couldn't get this lesson ready. Your work is saved. Please try again soon.",
    );
    expect(buttons()).toEqual(["Try again"]);
  });

  it("ignores a refusal left over beside a different failure code", () => {
    render(refusedView({ retryable: false, readyTutors: [] }, { errorCode: "content_quarantined" }));
    expect(refusalCard()).toBeNull();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("This activity is being updated. Please pick another one.");
    expect(buttons()).toEqual(["Go back"]);
  });

  it.each(["ar", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh"])(
    "speaks the page language (%s): no English, no bare message key",
    (locale) => {
      intl.locale = locale;
      render(
        refusedView({ retryable: false, readyTutors: [{ tutorSlug: "sage", subject: "Sage", nextLessonTitle: null }] }),
      );
      const text = refusalCard()!.textContent ?? "";
      expect(text).not.toContain("learner.lesson.");
      expect(text).not.toContain("This lesson isn't ready yet");
      expect(text).not.toContain("You can start one of these now");
      expect(offers()[0]!.textContent).toContain("Sage");
      expect(offers()[0]!.textContent).not.toBe("Start Sage");
    },
  );
});
