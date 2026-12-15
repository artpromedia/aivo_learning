// @vitest-environment jsdom
/**
 * The blocked-navigation card's LIFECYCLE, through the real shell, the real
 * browser-Focus hook and the real overlay contract (only the transport and
 * the lesson session are mocked).
 *
 * The staging failure this covers: a strict card opened by an exit attempt
 * survived the adult release that ended the very session it was speaking
 * for. The lesson header said "Released" while an orphaned backdrop kept
 * eating the learner's next click. So these tests assert the card is a
 * PROJECTION of the current activity's guard decision — it appears when that
 * decision blocks and the learner tried to leave, and it goes away, with its
 * backdrop, focus trap, inert background and scroll lock, the moment the
 * session it belongs to is no longer protected — while everything the guard
 * is there for (asking is not being granted, a refused strict release still
 * blocks) stays exactly as strict as it was.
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
import { waitFor } from "@testing-library/react";
import type { Lesson, RenderProfile, Step, TutorShellIdentity } from "@aivo/lesson-shell";
import type { LearnerPresentationMode } from "@aivo/learner-ui/presentation";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import type { BrowserFocusSessionViewWire } from "@/lib/api/wire/focus";

vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useLocale: () => "en",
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
  };
});

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const mockedSpeech = vi.hoisted(() => ({ speak: vi.fn(), cancel: vi.fn() }));
vi.mock("@/lib/useSpeech", () => ({
  useSpeech: () => ({ speak: mockedSpeech.speak, cancel: mockedSpeech.cancel, speaking: false, supported: false }),
  useSpeechRecognition: () => ({ start: vi.fn(), stop: vi.fn(), listening: false, supported: false }),
}));
vi.mock("@/hooks/useLearnerReadingPrefs", () => ({
  useLearnerAccessibilityProfile: () => null,
  useLearnerReadingPrefs: () => ({}),
}));
/** The published learner view stays empty: this tab's own session is the truth here. */
vi.mock("@/lib/focus/useLearnerFocusSession", () => ({ useLearnerFocusSession: () => null }));
vi.mock("@/lib/lesson-shell/useStageSound", () => ({
  useStageSound: () => ({ cue: vi.fn(), count: vi.fn(), note: vi.fn(), muted: true, toggle: vi.fn() }),
}));

let presentationMode: LearnerPresentationMode = "standard";
vi.mock("@/hooks/useLearnerPresentation", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  const contract = await import("@/components/home/contract");
  return {
    ...actual,
    useLearnerPresentation: (learnerId: string) => ({
      learnerId,
      resolution: {
        state: "known",
        mode: presentationMode,
        profile: presentationMode === "safe_unknown" ? null : presentationMode,
        ageBand: "g35",
        envelope: null,
      },
      ageBand: "g35" as const,
      density: contract.learnerDensityForMode(presentationMode, false),
      reduceMotion: false,
      learner: { status: "success", data: undefined },
      reloadLearner: () => {},
      homePresentation: (options?: { narrow?: boolean; sideNavCapable?: boolean }) =>
        contract.learnerHomePresentation(presentationMode, "g35", options),
      shellPresentation: (options?: { narrow?: boolean; sideNavCapable?: boolean }) =>
        contract.lessonShellPresentation(presentationMode, "g35", options),
    }),
  };
});

/* ---------------------------------------------------------------- */
/* The server's browser-Focus row, and the transport that reports it  */
/* ---------------------------------------------------------------- */

function row(over: Partial<BrowserFocusSessionViewWire> = {}): BrowserFocusSessionViewWire {
  return {
    id: "bfs-1",
    learnerId: "l1",
    operationId: "op-1",
    browserContextId: "ctx-1",
    sessionType: "tutor_lesson",
    sessionRef: "sess-1",
    scope: "tab",
    state: "active",
    outcome: null,
    releaseReason: null,
    lockMode: "strict",
    releaseRequestedAt: null,
    releasedBy: null,
    startedAt: new Date(Date.now() - 60_000).toISOString(),
    localDeadline: new Date(Date.now() + 30 * 60_000).toISOString(),
    lastSeenAt: new Date().toISOString(),
    settledAt: null,
    ...over,
  };
}

/** What the adult release leaves behind: settled, released BY somebody. */
function adultReleased(from: BrowserFocusSessionViewWire): BrowserFocusSessionViewWire {
  return {
    ...from,
    state: "settled",
    outcome: "released",
    releaseReason: "adult_release",
    releasedBy: { actorId: "guardian-1", role: "guardian" },
    settledAt: new Date().toISOString(),
  };
}

let server: BrowserFocusSessionViewWire;
let strictLocked = true;
const reconcileCalls = vi.fn();

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    startBrowserFocusSession: vi.fn(async (input: { sessionRef: string }) => ({
      status: "success" as const,
      data: { session: { ...server, sessionRef: input.sessionRef }, replayed: false },
    })),
    reconcileBrowserFocusSession: vi.fn(async (id: string) => {
      reconcileCalls(id);
      return id === server.id
        ? { status: "success" as const, data: { session: { ...server } } }
        : { status: "error" as const, error: { code: "NOT_FOUND", message: "gone" } };
    }),
    requestBrowserFocusRelease: vi.fn(async (id: string) => {
      // Asking is not being granted: the row comes back still active.
      if (id === server.id && server.state === "active") {
        server = { ...server, releaseRequestedAt: new Date().toISOString() };
      }
      return {
        status: "success" as const,
        data: { session: { ...server }, notified: true, throttled: false },
      };
    }),
    settleBrowserFocusSession: vi.fn(async (id: string) => {
      if (strictLocked && server.state === "active") {
        return { status: "error" as const, error: { code: "STRICT_LOCKED", message: "no" } };
      }
      if (id === server.id && server.state === "active") {
        server = { ...server, state: "settled", outcome: "released", settledAt: new Date().toISOString() };
      }
      return { status: "success" as const, data: { session: { ...server } } };
    }),
  };
});

import { LessonShellClient } from "./LessonShellClient";

/* ---------------------------------------------------------------- */
/* The lesson session                                                 */
/* ---------------------------------------------------------------- */

const lesson: Lesson = NOVA_TEMPLATES[0].lesson;
const guided = lesson.steps.find((s): s is Step => s.kind === "guided")!;
const guidedIndex = lesson.steps.indexOf(guided);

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

const rp: RenderProfile = {
  readAloudAuto: false,
  chunking: false,
  reducedChoices: false,
  largeText: false,
  visualsFirst: false,
  simplifiedCopy: false,
  breakReminders: false,
  confidenceGoal: false,
  voiceSupport: false,
  extraWaitTime: false,
  reducedMotion: false,
  highContrast: false,
  switchScan: false,
  supports: [],
  brainLine: "Made for how you learn.",
};

let exitAndSave: ReturnType<typeof vi.fn>;

function makeView(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    status: "inStep",
    systemState: null,
    stateContext: null,
    tutor,
    lesson,
    contentProvenance: null,
    renderProfile: rp,
    sessionId: "sess-1",
    stepIndex: guidedIndex,
    step: lesson.steps[guidedIndex],
    stageIndex: 2,
    phase: "idle",
    feedback: null,
    reveal: null,
    revealedHints: [],
    anotherWayText: null,
    encouragement: null,
    showMeText: null,
    stars: 0,
    masteryStart: 50,
    masteryEst: 50,
    breaks: 0,
    hintsUsedTotal: 0,
    onBreak: false,
    chatOpen: false,
    awaitingNext: false,
    usage: null,
    resume: null,
    summary: null,
    breakNudge: false,
    online: true,
    error: null,
    errorCode: null,
    responseMethod: null,
    responseMethodSaved: true,
    languageState: null,
    targetLanguage: null,
    explainer: null,
    explainerView: "hidden",
    agentSay: null,
    agentStatus: null,
    agentBreakOffer: false,
    agentEndEarlyOffer: false,
    agentSurface: null,
    start: vi.fn(),
    answer: vi.fn(async () => {}),
    setResponseMethod: vi.fn(async () => {}),
    next: vi.fn(),
    stuck: vi.fn(async () => {}),
    anotherWay: vi.fn(async () => {}),
    readAloud: vi.fn(),
    startBreak: vi.fn(async () => {}),
    endBreak: vi.fn(async () => {}),
    exitAndSave,
    acceptAgentBreak: vi.fn(),
    declineAgentBreak: vi.fn(),
    confirmAgentEndEarly: vi.fn(),
    declineAgentEndEarly: vi.fn(),
    dismissAgentSurface: vi.fn(),
    openChat: vi.fn(),
    logChat: vi.fn(),
    voiceFallback: vi.fn(),
    stageEvent: vi.fn(),
    retryCompletion: vi.fn(),
    dismissBreakNudge: vi.fn(),
    beginExplainer: vi.fn(),
    completeExplainer: vi.fn(),
    skipExplainer: vi.fn(),
    replayExplainer: vi.fn(),
    closeExplainer: vi.fn(),
    ...overrides,
  };
}

let currentView: Record<string, unknown>;
vi.mock("@/lib/lesson-shell/useLessonSession", () => ({
  // Engagement lifecycle (D03) is covered by its own suites; idle here.
  useLessonSession: () => ({ engagement: { snapshot: { status: "idle", pendingCount: 0, droppedCount: 0 }, appState: () => {} }, ...currentView }),
}));

/* ---------------------------------------------------------------- */
/* Harness                                                            */
/* ---------------------------------------------------------------- */

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  exitAndSave = vi.fn(async () => ({ state: "confirmed", resumableUntil: null }));
  server = row();
  strictLocked = true;
  presentationMode = "standard";
  sessionStorage.clear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

/** Render (or re-render) the shell and let the start call settle. */
async function render(view: Record<string, unknown> = makeView()) {
  currentView = view;
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" />);
  });
  await act(async () => {});
}

/** The product's own wake path: the tab becomes visible and reconciles. */
async function tabWakes() {
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await act(async () => {});
}

const card = () => document.querySelector('[data-testid="focus-guard-card"]');
const backdrop = () => document.querySelector('[data-testid="focus-guard-card"]')?.parentElement?.querySelector("button[aria-hidden]") ?? null;
const exitButton = () => host.querySelector<HTMLButtonElement>('[data-testid="lesson-exit"]')!;
const presymExitButton = () =>
  Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((button) =>
    button.textContent?.toLowerCase().includes("save & exit"),
  )!;

async function click(el: Element) {
  await act(async () => {
    (el as HTMLElement).click();
  });
  await act(async () => {});
}

async function hearModelButton() {
  let button: HTMLButtonElement | undefined;
  await waitFor(() => {
    button = Array.from(host.querySelectorAll("button")).find((el) => el.textContent?.includes("Hear it"));
    expect(button).toBeTruthy();
  }, { timeout: 10000 });
  return button!;
}

describe("lesson shell: strict Focus card lifecycle", () => {
  it("opens on a blocked exit and stays put while the session is genuinely protected", async () => {
    await render();
    await click(exitButton());
    expect(card()).toBeTruthy();
    expect(card()!.getAttribute("data-mode")).toBe("strict");
    expect(exitAndSave).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    // The tab reconciles on every wake; a still-active session keeps the card.
    await tabWakes();
    expect(card()).toBeTruthy();
  });

  it("asking for an unlock is not being granted: the card and the protection remain", async () => {
    await render();
    await click(exitButton());
    await click(document.querySelector('[data-testid="focus-guard-ask-unlock"]')!);
    expect(server.state).toBe("active");
    expect(card()).toBeTruthy();
    expect(document.body.textContent).toContain("Your grown-up can see your request in Aivo.");
    expect(document.body.textContent).not.toContain("We let your grown-up know");
    // And a refused strict terminal release does not release anything either.
    await tabWakes();
    expect(card()).toBeTruthy();
  });

  it("plays the speak-step model using the serve's target language", async () => {
    const readAloud = vi.fn();
    const speakStep = { ...guided, kind: "speak", micSeed: "hola" } as unknown as Step;
    await render(makeView({ step: speakStep, targetLanguage: "es", readAloud }));
    const hearButton = await hearModelButton();
    expect(hearButton).toBeTruthy();
    await click(hearButton!);
    expect(readAloud).toHaveBeenCalledWith("hola", { lang: "es", scope: "stimulus" });
  });

  it("stops model speech it started when the session and step change", async () => {
    const speakStep = { ...guided, kind: "speak", micSeed: "hola" } as unknown as Step;
    await render(makeView({ step: speakStep }));
    const hearButton = await hearModelButton();
    expect(hearButton).toBeTruthy();
    await click(hearButton!);
    await render(makeView({ step: speakStep, sessionId: "sess-2" }));
    expect(mockedSpeech.cancel).toHaveBeenCalledTimes(1);
    const nextHearButton = Array.from(host.querySelectorAll("button"))
      .find((button) => button.textContent?.includes("Hear it"));
    await click(nextHearButton!);
    await render(makeView({ step: { ...guided, id: "next-step" } as Step, sessionId: "sess-2" }));
    expect(mockedSpeech.cancel).toHaveBeenCalledTimes(2);
  });

  it("does not cancel AAC speech when a step changes without model playback", async () => {
    await render();
    mockedSpeech.speak("I need a break");
    await render(makeView({ step: { ...guided, id: "next-step" } as Step }));
    expect(mockedSpeech.cancel).not.toHaveBeenCalled();
  });

  it("takes the card, its backdrop and the whole overlay layer down when the adult releases the session", async () => {
    await render();
    const exit = exitButton();
    exit.focus();
    await click(exit);
    await click(document.querySelector('[data-testid="focus-guard-ask-unlock"]')!);
    expect(backdrop()).toBeTruthy();
    expect(document.body.style.overflow).toBe("hidden");

    // The grown-up releases it in the Focus Center; this tab hears about it
    // on its next reconcile, exactly as staging does.
    server = adultReleased(server);
    strictLocked = false;
    await tabWakes();

    expect(card()).toBeNull();
    expect(backdrop()).toBeNull();
    expect(document.body.style.overflow).toBe("");
    expect(document.querySelectorAll("[data-aivo-overlay-inert]")).toHaveLength(0);
    expect(document.activeElement).toBe(exit);
    // Release lifts the restriction; it does not end the lesson.
    expect(exitAndSave).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("lets the next ordinary exit click save once and leave, with no forcing", async () => {
    await render();
    await click(exitButton());
    server = adultReleased(server);
    strictLocked = false;
    await tabWakes();

    await click(exitButton());
    expect(exitAndSave).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith("/learner/stages");
    expect(card()).toBeNull();
  });

  it.each(["uncertain", "refused"])("stays in the lesson and shows an unconfirmed return for %s", async (state) => {
    strictLocked = false;
    server = adultReleased(server);
    const view = makeView();
    exitAndSave.mockImplementation(async () => {
      view.saveForReturn = { state };
      return { state };
    });
    await render(view);
    await click(exitButton());
    await render(view);
    expect(push).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("couldn't confirm your return point");
  });

  it("passes the visible return point and queued state to the break overlay", async () => {
    await render(makeView({ onBreak: true, breakSync: "queued" }));
    expect(document.body.textContent).toContain(`You can return at step ${guidedIndex + 1} of ${lesson.steps.length}.`);
    expect(document.body.textContent).toContain("This break will sync when you're back online.");
  });

  it("passes the visible return point to the end-early dialog", async () => {
    await render(makeView({ agentEndEarlyOffer: true }));
    expect(document.body.textContent).toContain(`You can return at step ${guidedIndex + 1} of ${lesson.steps.length}.`);
  });

  it("closes the card when the deadline passes, without touching guard semantics", async () => {
    await render();
    await click(exitButton());
    expect(card()).toBeTruthy();
    server = { ...server, localDeadline: new Date(Date.now() - 1_000).toISOString() };
    await tabWakes();
    expect(card()).toBeNull();
  });

  it("keeps ordinary save-and-exit mode working: the card's own Save & exit ends the lesson once", async () => {
    server = row({ lockMode: "save_and_exit" });
    strictLocked = false;
    await render();
    await click(exitButton());
    expect(card()!.getAttribute("data-mode")).toBe("save_and_exit");
    await click(document.querySelector('[data-testid="focus-guard-save-exit"]')!);
    expect(exitAndSave).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith("/learner/stages");
  });
});

describe("lesson shell: the card never outlives the activity it belongs to", () => {
  it("a new lesson session does not inherit the previous one's open card", async () => {
    await render();
    await click(exitButton());
    expect(card()).toBeTruthy();

    // A new lesson starts in the same tab: a new session, a new server row.
    server = row({ id: "bfs-2", sessionRef: "sess-2" });
    await render(makeView({ sessionId: "sess-2" }));
    expect(card()).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("a late reply about a previous session cannot put its card back on screen", async () => {
    await render();
    await click(exitButton());

    // A reconcile for the OLD, still-active session lands after the tab has
    // moved on. Adopting it would restore a protected row — and with it a
    // card over a lesson it says nothing about.
    const stale = { ...server };
    server = row({ id: "bfs-2", sessionRef: "sess-2" });
    await render(makeView({ sessionId: "sess-2" }));
    server = adultReleased(server);
    strictLocked = false;
    await tabWakes();
    expect(card()).toBeNull();

    const api = await import("@/lib/api");
    (api.reconcileBrowserFocusSession as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      status: "success",
      data: { session: stale },
    });
    await tabWakes();
    expect(card()).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });
});

describe("pre-symbolic shell: the same lifecycle, on the profile that can least explain a dead button", () => {
  it("opens the card on Save & exit and drops it when the adult releases the session", async () => {
    presentationMode = "pre_symbolic";
    await render();
    const exit = presymExitButton();
    await click(exit);
    expect(card()).toBeTruthy();
    expect(card()!.getAttribute("data-mode")).toBe("strict");

    server = adultReleased(server);
    strictLocked = false;
    await tabWakes();

    expect(card()).toBeNull();
    expect(backdrop()).toBeNull();
    expect(document.body.style.overflow).toBe("");
    expect(document.querySelectorAll("[data-aivo-overlay-inert]")).toHaveLength(0);
    expect(exitAndSave).not.toHaveBeenCalled();

    await click(presymExitButton());
    expect(exitAndSave).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith("/learner/stages");
  });
});
