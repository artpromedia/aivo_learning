// @vitest-environment jsdom
/**
 * End-to-end client refusal UX for HTTP 503 `lesson_generation_unavailable`
 * through the REAL `useLessonSession` hook and REAL `LessonShellClient`
 * renderer (no authored-template fallback).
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

vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const en = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const lookup = (messages: Record<string, unknown>, parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useLocale: () => "en",
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const found = lookup(en, [...(ns ? ns.split(".") : []), ...key.split(".")]);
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
vi.mock("@/lib/api/learner-stage", () => ({ getLearnerStageEnabled: vi.fn().mockResolvedValue(false) }));

const api = vi.hoisted(() => ({
  prepareLessonShell: vi.fn(),
  listLessonShellTutors: vi.fn(),
  openAgentSession: vi.fn(),
  sendAgentObservation: vi.fn(),
  closeAgentSession: vi.fn(),
  answerLessonShellStep: vi.fn(),
  completeLessonShellSession: vi.fn(),
  pauseLessonShellSession: vi.fn(),
  sendLessonShellEvent: vi.fn(),
  sendLessonShellEventDurable: vi.fn(),
  flushLessonShellEventOutbox: vi.fn(),
  sendLessonShellExplainerEvent: vi.fn(),
  queueLessonShellExplainerEvent: vi.fn(),
  setLessonShellResponseMethod: vi.fn(),
  pendingLessonShellEventCount: vi.fn(() => 0),
  subscribeLessonShellOutbox: vi.fn(() => () => {}),
}));
vi.mock("@/lib/api/lesson-shell", () => api);

import { LessonShellClient } from "./LessonShellClient";

function refusal503(retryable: boolean, readyTutors: Array<{ tutorSlug: string; subject: string; nextLessonTitle: string | null }> = []) {
  const body = {
    error: "lesson_generation_unavailable",
    code: "lesson_generation_unavailable",
    retryable,
    readyTutors,
  };
  return {
    status: "error" as const,
    error: {
      code: "lesson_generation_unavailable",
      message: "This lesson could not be prepared.",
      ref: "AIVO-LESSON-PREPARE-REFUSED",
      details: body,
    },
  };
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.clearAllMocks();
  api.listLessonShellTutors.mockResolvedValue({ status: "success", data: { tutors: [] } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function flush() {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

describe("LessonShellClient + real useLessonSession on 503 lesson_generation_unavailable", () => {
  it("shows Try again when prepare returns retryable 503 and never renders an authored template", async () => {
    api.prepareLessonShell.mockResolvedValue(refusal503(true));

    await act(async () => {
      root.render(<LessonShellClient learnerId="learner-1" tutorSlug="nova" />);
    });
    await flush();

    const card = host.querySelector<HTMLElement>('[data-testid="lesson-prepare-refusal"]');
    expect(card).not.toBeNull();
    expect(card!.getAttribute("data-retryable")).toBe("true");
    expect(card!.querySelector('[role="alert"]')?.textContent).toBe(
      "We couldn't get this lesson ready. Your work is saved. Please try again soon.",
    );
    const buttons = [...host.querySelectorAll("button")].map((b) => b.textContent?.trim());
    expect(buttons).toContain("Try again");
    expect(buttons).not.toContain("Go back");
    expect(host.querySelector('[data-testid="lesson-welcome"]')).toBeNull();
    expect(host.querySelector('[data-testid="lesson-step"]')).toBeNull();
    expect(host.textContent).not.toContain("Coordinate Plane");

    expect(api.prepareLessonShell).toHaveBeenCalledTimes(1);
    const retryBtn = [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Try again")!;
    await act(async () => {
      retryBtn.click();
    });
    await flush();
    expect(api.prepareLessonShell).toHaveBeenCalledTimes(2);
    expect(push).not.toHaveBeenCalled();
  });

  it("shows Go back and readyTutors next actions when prepare returns non-retryable 503 and never renders a template", async () => {
    api.prepareLessonShell.mockResolvedValue(
      refusal503(false, [{ tutorSlug: "sage", subject: "Reading", nextLessonTitle: "Main idea" }]),
    );

    await act(async () => {
      root.render(<LessonShellClient learnerId="learner-1" tutorSlug="nova" />);
    });
    await flush();

    const card = host.querySelector<HTMLElement>('[data-testid="lesson-prepare-refusal"]');
    expect(card).not.toBeNull();
    expect(card!.getAttribute("data-retryable")).toBe("false");
    expect(card!.querySelector('[role="alert"]')?.textContent).toBe(
      "This lesson isn't ready yet. Your work is saved. Pick something else for now.",
    );
    const readyLinks = [...host.querySelectorAll<HTMLAnchorElement>('[data-testid="lesson-ready-tutor"]')];
    expect(readyLinks.map((a) => a.getAttribute("href"))).toEqual(["/learner/stage/sage"]);
    const buttons = [...host.querySelectorAll("button")].map((b) => b.textContent?.trim());
    expect(buttons).toContain("Go back");
    expect(buttons).not.toContain("Try again");
    expect(host.querySelector('[data-testid="lesson-welcome"]')).toBeNull();
    expect(host.querySelector('[data-testid="lesson-step"]')).toBeNull();
    expect(host.textContent).not.toContain("Coordinate Plane");

    const backBtn = [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Go back")!;
    await act(async () => {
      backBtn.click();
    });
    expect(push).toHaveBeenCalledWith("/learner/stages");
    expect(api.prepareLessonShell).toHaveBeenCalledTimes(1);
  });

  it("navigates back to Today when non-retryable 503 happens from a Today target", async () => {
    api.prepareLessonShell.mockResolvedValue(refusal503(false, []));

    await act(async () => {
      root.render(
        <LessonShellClient
          learnerId="learner-1"
          tutorSlug="nova"
          todayTarget={{ lessonId: "lesson-1", objectiveId: "obj-1" }}
        />,
      );
    });
    await flush();

    const backBtn = [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Go back")!;
    expect(backBtn).toBeTruthy();
    await act(async () => {
      backBtn.click();
    });
    expect(push).toHaveBeenCalledWith("/learner");
  });
});
