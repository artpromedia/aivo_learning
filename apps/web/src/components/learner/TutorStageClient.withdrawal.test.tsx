// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  runner: {
    status: "withdrawn",
    session: null,
    beats: [],
    currentBeat: null,
    beatIndex: 0,
    progress: 0,
    tutorReply: null,
    error: null,
    errorDetails: null,
    withdrawal: { phase: "start", incidentId: "do-not-show-this", savedWorkPolicy: "keep_saved_work", replacementAvailable: false },
    usage: null,
    thinking: false,
    reload: vi.fn(),
    capture: vi.fn(),
    requestHelp: vi.fn(),
    next: vi.fn(),
    retryCompletion: vi.fn(),
  },
}));
vi.mock("next-intl", () => ({ useFormatter: () => ({ dateTime: (d: Date) => d.toISOString() }), useTranslations: (ns = "") => {
  const messages: Record<string, string> = {
    "learner.stage.withdrawal.title": "This lesson is getting a refresh",
    "learner.stage.withdrawal.body": "This lesson is being updated. You can come back to it later.",
    "learner.stage.withdrawal.completeBody": "Your work is saved. This lesson is being updated, so it won't change your progress yet.",
    "learner.stage.withdrawal.keepSaved": "Your work is saved.",
    "learner.stage.withdrawal.tryUpdated": "Your work is saved. You can try the updated lesson.",
    "learner.stage.withdrawal.teacherReview": "Your work is saved. A teacher will take a look.",
    "learner.stage.withdrawal.tryLesson": "Try the updated lesson",
    "learner.stage.withdrawal.back": "Back to my subjects",
    "learner.stage.back": "Back",
  };
  const t = (key: string) => messages[`${ns}.${key}`] ?? `${ns}.${key}`;
  t.has = () => false;
  return t;
} }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/lib/api", () => ({}));
vi.mock("@/lib/api/useResult", () => ({
  useResult: () => ({ status: "success", data: [{ id: "nova", unlocked: true, color: "#345", subject: "math" }], reload: vi.fn() }),
}));
vi.mock("@/lib/tutor-stage/useBeatRunner", () => ({ useBeatRunner: () => harness.runner }));
vi.mock("@/lib/useSpeech", () => ({ useSpeech: () => ({ speak: vi.fn() }), useSpeechRecognition: () => ({ start: vi.fn(), stop: vi.fn(), listening: false, supported: false }) }));

import { TutorStageClient } from "./TutorStageClient";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

async function render() {
  await act(async () => {
    root.render(<TutorStageClient learnerId="learner-1" tutorId="nova" />);
    await Promise.resolve();
  });
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  harness.runner.withdrawal = {
    phase: "start",
    incidentId: "do-not-show-this",
    savedWorkPolicy: "keep_saved_work",
    replacementAvailable: false,
  };
  harness.runner.reload.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("TutorStageClient withdrawn notice", () => {
  it("shows the start notice without saved-work copy or incident identifiers", async () => {
    await render();
    expect(host.textContent).toContain("This lesson is getting a refresh");
    expect(host.textContent).toContain("This lesson is being updated. You can come back to it later.");
    expect(host.textContent).not.toContain("Your work is saved.");
    expect(host.textContent).toContain("Back to my subjects");
    expect(host.textContent).not.toContain("do-not-show-this");
    expect(host.textContent?.toLowerCase()).not.toContain("error");
    expect(host.querySelector("button")).toBeNull();
    expect(host.querySelector("section h2")?.textContent).toBe("This lesson is getting a refresh");
    expect(host.querySelector("section h1")).toBeNull();
  });

  it("shows the saved-work policy for a resumed lesson", async () => {
    harness.runner.withdrawal = { ...harness.runner.withdrawal, phase: "resume" };
    await render();
    expect(host.textContent).toContain("Your work is saved.");
  });

  it("does not repeat keep-saved copy after completion", async () => {
    harness.runner.withdrawal = { ...harness.runner.withdrawal, phase: "complete" };
    await render();
    expect(host.textContent).toContain("Your work is saved. This lesson is being updated");
    expect(host.textContent?.match(/Your work is saved\./g)).toHaveLength(1);
  });

  it("shows the review policy after completion", async () => {
    harness.runner.withdrawal = {
      ...harness.runner.withdrawal,
      phase: "complete",
      savedWorkPolicy: "review_required",
    };
    await render();
    expect(host.textContent).toContain("Your work is saved. A teacher will take a look.");
  });

  it("shows the replacement policy after completion", async () => {
    harness.runner.withdrawal = {
      ...harness.runner.withdrawal,
      phase: "complete",
      savedWorkPolicy: "resubmit_against_replacement",
    };
    await render();
    expect(host.textContent).toContain("Your work is saved. You can try the updated lesson.");
  });

  it("offers reload only when a replacement exists", async () => {
    harness.runner.withdrawal = { ...harness.runner.withdrawal, replacementAvailable: true };
    await render();
    const button = Array.from(host.querySelectorAll("button")).find((item) => item.textContent?.includes("Try the updated lesson"));
    expect(button).toBeTruthy();
    await act(async () => button?.click());
    expect(harness.runner.reload).toHaveBeenCalledTimes(1);
  });
});
