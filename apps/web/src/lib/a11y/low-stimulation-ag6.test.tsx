/**
 * @vitest-environment jsdom
 */
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  deriveWebSensoryCssVars,
  readCalmDimEverything,
  triggerWebHaptic,
  useCalmDimEverything,
  writeCalmDimEverything,
} from "./low-stimulation";
import { deriveSensoryAdaptations } from "@aivo/stage-runtime";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const stageSoundSpy = vi.fn(() => ({ muted: true, toggle: vi.fn(), cue: vi.fn(), count: vi.fn(), note: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/learner/stage/nova",
}));
vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => (key: string) => (ns ? `${ns}.${key}` : key),
  useLocale: () => "en",
}));
vi.mock("@/lib/lesson-shell/useStageSound", () => ({
  useStageSound: (...args: unknown[]) => stageSoundSpy(...(args as [])),
}));
vi.mock("@/lib/useSpeech", () => ({
  useSpeech: () => ({ speak: vi.fn(), stop: vi.fn(), speaking: false, supported: false, missingLang: null, clearMissingLang: vi.fn() }),
}));
vi.mock("@/hooks/useLearnerPresentation", () => ({
  useLearnerPresentation: () => ({
    ageBand: "g35",
    resolution: { state: "known", mode: "standard" },
    learner: { status: "idle", data: null },
    density: { hitTarget: 56, motionBudget: 1 },
    homePresentation: () => ({ nav: "bottom", showMascot: false }),
    shellPresentation: () => ({
      mode: "standard",
      vars: { hitTarget: 56, ctaHeight: 56 },
      showAacStrip: false,
      showRoadmap: true,
      showStepCounter: true,
      supportPlacement: "tray",
      trayControls: [],
    }),
  }),
  LearnerPresentationContext: React.createContext(null),
}));
vi.mock("@/lib/api/tutor-readiness", () => ({
  getTutorReadiness: async () => ({ rows: [] }),
  effectiveReadiness: () => "ready",
}));
vi.mock("@/lib/api/learner-interests", () => ({
  getLearnerInterests: async () => [],
  usableInterestTheme: () => null,
}));
vi.mock("@/lib/focus/useLearnerFocusSession", () => ({
  useLearnerFocusSession: () => null,
}));
vi.mock("@/lib/focus/useBrowserFocusSession", () => ({
  useBrowserFocusSession: () => ({ start: vi.fn(), complete: vi.fn(), requestRelease: vi.fn(), active: false }),
}));
vi.mock("@/lib/learner-analytics", () => ({
  trackLearnerEvent: vi.fn(),
}));
vi.mock("@/lib/api/lesson-shell", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/lesson-shell")>();
  return {
    ...actual,
    sendLessonShellEventDurable: vi.fn(async () => undefined),
  };
});
vi.mock("@/lib/api/learner-recognition", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/learner-recognition")>();
  return {
    ...actual,
    getStoredQuietCelebration: vi.fn(async () => ({ status: "success", data: { quietCelebration: null } })),
  };
});

import { LessonShellClient } from "@/components/learner/lesson-shell/LessonShellClient";
import { StudioLearnerAccess } from "@/components/learner/studio/StudioLearnerAccess";
import { QuietCelebration, useQuietCelebration } from "@/components/learner/recognition/QuietCelebration";
import type { Step } from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../packages/lesson-shell/src/templates/nova.js";

const realLesson = NOVA_TEMPLATES[0].lesson;
const realGuided = realLesson.steps.find((s): s is Step => s.kind === "guided")!;
const realGuidedIndex = realLesson.steps.indexOf(realGuided);

function makeSessionView(overrides: Record<string, unknown> = {}) {
  return {
    status: "inStep",
    sessionId: "sess-1",
    tutor: { slug: "nova", name: "Nova", subject: "Math", color: "#4F46E5", tint: "#EEF2FF", border: "#C7D2FE" },
    lesson: realLesson,
    step: realGuided,
    stepIndex: realGuidedIndex,
    stageIndex: 1,
    phase: "idle",
    online: true,
    syncState: "synced",
    attemptSync: null,
    engagement: { snapshot: { status: "idle" } },
    renderProfile: {
      reducedMotion: false,
      lowStimulation: false,
      highContrast: false,
      largeText: false,
      switchScan: false,
      extraWaitTime: false,
      hapticsEnabled: false,
      extraHints: false,
    },
    revealedHints: [],
    anotherWayText: null,
    encouragement: null,
    showMeText: null,
    feedback: null,
    supportNotice: null,
    supportPending: false,
    awaitingNext: false,
    workedTogether: false,
    responseMethod: "tap",
    responseMethodSaved: true,
    representations: [],
    lastAnswer: null,
    chatOpen: false,
    onBreak: false,
    breakNudge: false,
    start: vi.fn(),
    answer: vi.fn(),
    next: vi.fn(),
    stuck: vi.fn(async () => undefined),
    anotherWay: vi.fn(),
    readAloud: vi.fn(),
    startBreak: vi.fn(),
    endBreak: vi.fn(),
    openChat: vi.fn(),
    logChat: vi.fn(),
    exitAndSave: vi.fn(async () => undefined),
    stageEvent: vi.fn(),
    setResponseMethod: vi.fn(),
    dismissBreakNudge: vi.fn(),
    acceptAgentBreak: vi.fn(),
    declineAgentBreak: vi.fn(),
    confirmAgentEndEarly: vi.fn(),
    declineAgentEndEarly: vi.fn(),
    retryAnswer: vi.fn(),
    retryCompletion: vi.fn(),
    discardAttempt: vi.fn(),
    dismissAgentSurface: vi.fn(),
    saveTaskDraft: vi.fn(),
    requestTaskSupport: vi.fn(),
    teachingEvent: vi.fn(),
    reportDiscoveryFailure: vi.fn(),
    ...overrides,
  };
}

describe("AG6 (CS3, CS7) — Low-stimulation, sensory adaptations, Calm dim-everything, haptics & extraHints (web)", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    window.localStorage.clear();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ prefs: null }),
    } as Response);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("persists Calm 'Dim everything' per learner until explicitly undone", () => {
    expect(readCalmDimEverything("lrn-a")).toBe(false);
    writeCalmDimEverything("lrn-a", true);
    expect(readCalmDimEverything("lrn-a")).toBe(true);
    expect(readCalmDimEverything("lrn-b")).toBe(false);
    writeCalmDimEverything("lrn-a", false);
    expect(readCalmDimEverything("lrn-a")).toBe(false);
  });

  it("derives zero-motion, zero-pulse sensory CSS vars via @aivo/stage-runtime for lowStimulation and photosensitive learners", () => {
    const photoAdapt = deriveSensoryAdaptations(
      { visual: "hypo", auditory: "hypo", tactile: "typical", vestibular: "typical", proprioceptive: "typical" },
      { photosensitive: true },
    );
    expect(photoAdapt.pulseAttention).toBe(false);
    expect(photoAdapt.animationSpeed).toBe(0);
    expect(photoAdapt.motionReduced).toBe(true);

    const vars = deriveWebSensoryCssVars({
      sensory: { visual: "hypo", auditory: "hypo" },
      lowStimulation: true,
      photosensitive: true,
    });
    expect(vars["--stage-animation-speed"]).toBe("0");
    expect(vars["--stage-transition-duration"]).toBe("0ms");
    expect(vars["--stage-saturation"]).toBe("75%");
    expect(vars["--stage-volume"]).toBe("0.4");
  });

  it("honours hapticsEnabled without hard-coded false and respects photosensitive/reducedMotion blocks", () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });

    expect(triggerWebHaptic(false)).toBe(false);
    expect(triggerWebHaptic(true, { photosensitive: true })).toBe(false);
    expect(triggerWebHaptic(true, { reducedMotion: true })).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();

    expect(triggerWebHaptic(true, { durationMs: 25 })).toBe(true);
    expect(vibrate).toHaveBeenCalledWith(25);
  });

  it("passes real hapticsEnabled to StageFrame, wires sensoryCSSVars, and offers upfront extraHints button in LessonShellClient", () => {
    const capturedPrefs: { current: Record<string, unknown> | null } = { current: null };
    const stuckSpy = vi.fn(async () => undefined);
    const MockStageFrame = (props: {
      preferences: Record<string, unknown>;
      slots: { workspace: React.ReactNode; actions: React.ReactNode };
    }) => {
      capturedPrefs.current = props.preferences;
      return (
        <div data-testid="mock-stage-frame">
          {props.slots.workspace}
          {props.slots.actions}
        </div>
      );
    };

    act(() => {
      root.render(
        <LessonShellClient
          learnerId="lrn-haptic"
          tutorSlug="nova"
          learnerStageV1
          useSession={() =>
            makeSessionView({
              stuck: stuckSpy,
              renderProfile: {
                reducedMotion: false,
                lowStimulation: true,
                highContrast: false,
                largeText: false,
                switchScan: false,
                extraWaitTime: false,
                hapticsEnabled: true,
                extraHints: true,
              },
            }) as never
          }
          StageFrame={MockStageFrame as never}
        />,
      );
    });

    const shell = host.querySelector("[data-learner-lesson-shell]") as HTMLElement | null;
    expect(shell).not.toBeNull();
    expect(shell?.getAttribute("data-low-stimulation")).toBe("true");
    expect(shell?.getAttribute("data-lowstim")).toBe("on");
    expect(shell?.getAttribute("data-extra-hints")).toBe("true");
    expect(shell?.style.getPropertyValue("--stage-animation-speed")).toBe("0");
    expect(shell?.style.getPropertyValue("--stage-transition-duration")).toBe("0ms");
    expect(capturedPrefs.current?.hapticsEnabled).toBe(true);
    expect(capturedPrefs.current?.quiet).toBe(true);

    const hintBtn = host.querySelector('[data-testid="lesson-extra-hint-btn"]') as HTMLButtonElement | null;
    expect(hintBtn).not.toBeNull();
    act(() => {
      hintBtn?.click();
    });
    expect(stuckSpy).toHaveBeenCalledTimes(1);
  });

  it("dims Lesson, Studio, and QuietCelebration app-wide when Calm 'Dim everything' is active until undone", () => {
    writeCalmDimEverything("lrn-calm", true);

    function Harness() {
      const { dimmed, setDimmed } = useCalmDimEverything("lrn-calm");
      const celebration = useQuietCelebration({ learnerId: "lrn-calm" });
      return (
        <div>
          <button type="button" data-testid="undim-btn" onClick={() => setDimmed(false)}>
            {dimmed ? "dimmed" : "normal"}
          </button>
          <StudioLearnerAccess learnerId="lrn-calm">
            <span>Studio body</span>
          </StudioLearnerAccess>
          <QuietCelebration
            quiet={celebration.quiet}
            reduceMotion={celebration.reduceMotion}
            mark={<span data-testid="confetti-mark">sparkle</span>}
            message="Finished"
          />
        </div>
      );
    }

    act(() => {
      root.render(<Harness />);
    });

    const studio = host.querySelector("[data-learner-studio-surface]") as HTMLElement | null;
    expect(studio?.getAttribute("data-low-stimulation")).toBe("true");
    expect(studio?.style.getPropertyValue("--stage-animation-speed")).toBe("0");
    // Confetti/decorative mark is completely removed while dimmed
    expect(host.querySelector('[data-testid="confetti-mark"]')).toBeNull();

    // Turning off "Dim everything" restores normal state across surfaces
    act(() => {
      (host.querySelector('[data-testid="undim-btn"]') as HTMLButtonElement).click();
    });
    expect(studio?.getAttribute("data-low-stimulation")).toBe("false");
  });
});
