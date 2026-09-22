// @vitest-environment jsdom
/**
 * D01 §1 verifier probe (round 1) — the REAL transport under the REAL shell.
 *
 * Every other D01 learning suite mocks `@/lib/api/lesson-shell` and hands
 * the hook a crafted `Result`. This probe mocks `fetch` instead, so the
 * shipped transport (`jsonCall` + `dual`, the F-10 "real local fallback")
 * decides what `Result` the hook and the card get.
 *
 * Hunt (expected RED until fixed): in the deployed topology the session is
 * learning-svc's (prepare answered through the BFF). A LOST RESPONSE on the
 * answer POST — the BFF's own 502 `SERVICE_UNREACHABLE` when learning-svc
 * cannot be reached, or an upstream 502/503 — is exactly the handoff's
 * "Retryable sync failure · lost response" trigger. But `dual()` treats
 * those codes as SETUP_CODES and re-sends the SAME body to the web-local
 * route, which never owned this session and answers `404 NOT_FOUND`; the
 * card classifies THAT as a definitive refusal ("We couldn't save this
 * answer here" + "Back to my lessons", no "Try again"), although a same-key
 * retry through the BFF would replay the committed receipt (C04). Before
 * D01 the learner at least saw "That did not save. Try again." with the
 * choices still live; now the retry path is gone and the copy is wrong.
 *
 * Also a GREEN control: the same lost response as a NETWORK error (fetch
 * throws on both paths) is classified as the retryable failure.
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
import type { Lesson, RenderProfile, Step } from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import enMessages from "../../../../messages/en.json";
import { answerLessonShellStep } from "@/lib/api/lesson-shell";
import { attemptSyncFromFailure } from "@/lib/lesson-shell/attemptSync";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
        enMessages as Record<string, unknown>,
      );
  return {
    useLocale: () => "en",
    useTranslations: (ns?: string) => {
      const fn = (key: string, vals?: Record<string, unknown>) => {
        const full = ns ? `${ns}.${key}` : key;
        const raw = lookup(full);
        if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
        return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
      };
      fn.raw = (key: string) => key;
      return fn;
    },
  };
});

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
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
vi.mock("@/lib/lesson/source-label", () => ({ readContentProvenance: () => null }));

import { LessonShellClient } from "./LessonShellClient";

const lesson: Lesson = NOVA_TEMPLATES[0].lesson;
const guided = lesson.steps.find((s): s is Step => s.kind === "guided")!;
const guidedIndex = lesson.steps.indexOf(guided);
const CORRECT_CHOICE = guided.choices!.findIndex((c) => c.correct);

const rp: RenderProfile = {
  readAloudAuto: false,
  chunking: false,
  reducedChoices: false,
  largeText: false,
  visualsFirst: false,
  simplifiedCopy: false,
  confidenceGoal: false,
  breakReminders: false,
  voiceSupport: false,
  extraWaitTime: false,
  reducedMotion: false,
  highContrast: false,
  switchScan: false,
  supports: [],
  brainLine: "Made for how you learn.",
};

const SESSION = "svc-sess-1";
const BFF = "/api/bff/learning";

/** The BFF proxy's own envelope when learning-svc cannot be reached (api/bff/[svc]/[...path]/route.ts). */
const BFF_UNREACHABLE = () =>
  new Response(
    JSON.stringify({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: 'Could not reach "learning"', ref: "AIVO-BFF-502" } }),
    { status: 502, headers: { "content-type": "application/json" } },
  );
/** The web-local answer route for a session it never owned (fail("NOT_FOUND", …, 404)). */
const LOCAL_NOT_FOUND = () =>
  new Response(JSON.stringify({ status: "error", error: { code: "NOT_FOUND", message: "Session not found", ref: "AIVO-404-NOT_FOUND" } }), {
    status: 404,
    headers: { "content-type": "application/json" },
  });
const okJson = (data: unknown) =>
  new Response(JSON.stringify({ status: "success", data }), { status: 200, headers: { "content-type": "application/json" } });

type Mode = "bff-502" | "network";
let mode: Mode = "bff-502";
const answerHits: Array<{ url: string; body: unknown }> = [];

function installFetch() {
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const path = url.replace(/^https?:\/\/[^/]+/, "");
    if (path === `${BFF}/api/learning/lesson-shell/tutors`) return okJson({ tutors: [], homework: null });
    if (path === `${BFF}/api/learning/lesson-shell/prepare`) {
      return okJson({ status: "ready", sessionId: SESSION, lesson, stepIndex: guidedIndex, renderProfile: rp });
    }
    if (path.endsWith(`/lesson-shell/${SESSION}/answer`)) {
      answerHits.push({ url: path, body: init?.body ? JSON.parse(String(init.body)) : null });
      if (mode === "network") throw new TypeError("Failed to fetch");
      // The learning-svc-backed answer POST is lost at the gateway …
      if (path.startsWith(BFF)) return BFF_UNREACHABLE();
      // … and the web-local runtime never owned this session.
      return LOCAL_NOT_FOUND();
    }
    // Everything else (events, pause, explainer): a quiet success.
    return okJson({});
  }) as unknown as typeof fetch;
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mode = "bff-502";
  answerHits.length = 0;
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => true });
  window.localStorage.clear();
  installFetch();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
  });
}

function choiceButton(index: number): HTMLButtonElement | null {
  const label = guided.choices![index].t;
  return (
    ([...host.querySelectorAll("button")] as HTMLButtonElement[]).find((b) => (b.textContent ?? "").includes(label)) ?? null
  );
}

async function mount() {
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" />);
  });
  await settle();
  await settle();
  expect(choiceButton(CORRECT_CHOICE), "the guided step is on stage (prepare answered through the BFF)").toBeTruthy();
}

async function pick(index: number) {
  await act(async () => {
    choiceButton(index)!.click();
  });
  await settle();
  await settle();
}

const sync = () => host.querySelector<HTMLElement>('[data-testid="attempt-sync"]');
const retryButton = () => host.querySelector<HTMLButtonElement>('[data-testid="attempt-sync-retry"]');
const leaveButton = () => host.querySelector<HTMLButtonElement>('[data-testid="attempt-sync-leave"]');
const M = enMessages.learner.lesson.attemptSync;
const text = () => host.textContent ?? "";

describe("D01 learning probe — T1: a lost response at the gateway must stay a RETRYABLE sync failure", () => {
  it("transport-level: BFF 502 SERVICE_UNREACHABLE on the answer POST → dual() falls back to web-local → 404 NOT_FOUND; the mapper then reads the loss as definitive", async () => {
    const result = await answerLessonShellStep(SESSION, { stepId: guided.id, response: { choiceIndex: 0 }, hintsUsed: 0, inputMode: "tap", clientEventId: "k-lost" });
    expect(result.status).toBe("error");
    // The transport tried the BFF, then the local route with the SAME body (the fallback the F-10 pattern prescribes).
    expect(answerHits.map((h) => h.url)).toEqual([`${BFF}/api/learning/lesson-shell/${SESSION}/answer`, `/api/lesson-shell/${SESSION}/answer`]);
    expect(answerHits[1].body).toEqual(answerHits[0].body);
    // Fix 2 (T1): what the hook receives is the GATEWAY's transient, never the local runtime's 404 for a
    // session it never owned (the mirror's refusal is kept beside it for the operator diagnostic only).
    const error = result.status === "error" ? result.error : undefined;
    expect(error?.code).toBe("SERVICE_UNREACHABLE");
    expect((error?.details as { fallback?: { code?: string } } | undefined)?.fallback?.code).toBe("NOT_FOUND");
    const state = attemptSyncFromFailure(error, {
      attemptKey: "k-lost",
      stepId: guided.id,
      retries: 0,
      online: true,
      savedOnDevice: true,
    });
    expect(state.phase).toBe("failed");
    expect(
      state.phase === "failed" ? state.retryable : null,
      "T1: a lost response at the gateway (learning-svc unreachable) is classified as a DEFINITIVE refusal because the web-local fallback 404s on a session it never owned",
    ).toBe(true);
  });

  it("shell-level: the card offers the same-key 'Try again' (retryable), not 'Back to my lessons' (unavailable)", async () => {
    await mount();
    await pick(CORRECT_CHOICE);
    const el = sync()!;
    expect(el, "the card renders for the lost response").toBeTruthy();
    // The learner's work is on screen; the pending key is still held (C04 drops it only on a 409).
    expect(choiceButton(CORRECT_CHOICE)).toBeTruthy();
    expect(answerHits.length).toBe(2);
    expect(
      el.dataset.attemptSync,
      `T1: a transient at the gateway wears the definitive state (${el.dataset.attemptSync}): "${M.unavailableTitle}" with no retry`,
    ).toBe("failed");
    expect(text(), "T1: 'We couldn't save this answer here' for a response that may well have been committed by learning-svc").not.toContain(M.unavailableTitle);
    expect(leaveButton(), "T1: the learner is sent out of the lesson instead of offered the same-key retry").toBeNull();
    const retry = retryButton();
    expect(retry, "T1: no 'Try again' — the C04 same-key replay path is not offered").toBeTruthy();
  });

  it("control (GREEN): the same loss as a NETWORK error is the retryable failure with a focused 'Try again' that resends the SAME key", async () => {
    mode = "network";
    await mount();
    await pick(CORRECT_CHOICE);
    const el = sync()!;
    expect(el.dataset.attemptSync).toBe("failed");
    expect(el.getAttribute("role")).toBe("alert");
    expect(el.textContent).toContain(M.failedTitle);
    const retry = retryButton()!;
    expect(retry).toBeTruthy();
    expect(document.activeElement).toBe(retry);
    const firstKey = (answerHits[0].body as { clientEventId: string }).clientEventId;
    await act(async () => {
      retry.click();
    });
    await settle();
    await settle();
    const keys = answerHits.map((h) => (h.body as { clientEventId: string }).clientEventId);
    expect(keys.length).toBeGreaterThanOrEqual(2);
    expect(new Set(keys).size, "one attempt key across every transport retry").toBe(1);
    expect(keys[0]).toBe(firstKey);
  });
});
