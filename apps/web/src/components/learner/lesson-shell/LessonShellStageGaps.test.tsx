// @vitest-environment jsdom
/**
 * LessonShellClient stage gap regression tests:
 *  - StageFrame receives `quiet: reducedAudio || lowStimulation` (NOT `reducedMotion`)
 *    and useStageSound receives `defaultMuted: reducedAudio || lowStimulation`
 *  - Learner-safe `agentRefusal` banner renders cleanly without IEP/diagnosis jargon
 *  - Stage-level "Change interest / Plain view" control switches theme and resets to plain
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Lesson, RenderProfile, Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";

const mockA11yProfile = { current: null as Record<string, unknown> | null };
const stageSoundSpy = vi.fn();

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
    useFormatter: () => ({ dateTime: (d: Date) => d.toDateString() }),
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

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));
vi.mock("@/lib/useSpeech", () => ({
  useSpeech: () => ({ speak: vi.fn(), cancel: vi.fn(), speaking: false, supported: false }),
  useSpeechRecognition: () => ({ start: vi.fn(), stop: vi.fn(), listening: false, supported: false }),
}));
vi.mock("@/hooks/useLearnerReadingPrefs", () => ({
  useLearnerAccessibilityProfile: () => mockA11yProfile.current,
  useLearnerReadingPrefs: () => ({}),
}));
vi.mock("@/lib/focus/useLearnerFocusSession", () => ({ useLearnerFocusSession: () => null }));
vi.mock("@/lib/lesson-shell/useStageSound", () => ({
  useStageSound: (opts?: { defaultMuted?: boolean }) => {
    stageSoundSpy(opts);
    return { cue: vi.fn(), count: vi.fn(), note: vi.fn(), muted: Boolean(opts?.defaultMuted), toggle: vi.fn() };
  },
}));
vi.mock("@/lib/api/learner-stage", () => ({ getLearnerStageEnabled: vi.fn().mockResolvedValue(true) }));
vi.mock("@/components/learner/studio-slices/StudioSliceWeb", () => ({
  StudioSliceWeb: () => <div data-testid="studio-slice-web" />,
}));
vi.mock("../stage/MasteryCeremony", () => ({
  CompletionCeremony: () => <div data-testid="completion-ceremony" />,
}));

import { LessonShellClient } from "./LessonShellClient";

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
  promise: "",
  shell: "Math workspace",
  shellName: "Math workspace",
};

const baseRp: RenderProfile = {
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
  lowStimulation: false,
  supports: [],
  brainLine: "Made for how you learn.",
};

function makeView(overrides: Record<string, unknown> = {}) {
  return {
    status: "inStep",
    systemState: null,
    stateContext: null,
    tutor,
    lesson,
    contentProvenance: null,
    renderProfile: baseRp,
    sessionId: "sess-1",
    stepIndex: guidedIndex,
    step: guided,
    stageIndex: 1,
    phase: "idle",
    feedback: null,
    reveal: null,
    revealedHints: [],
    anotherWayText: null,
    supportPending: false,
    supportNotice: null,
    encouragement: null,
    showMeText: null,
    workedTogether: false,
    stars: 0,
    masteryStart: 0.4,
    masteryEst: 0.4,
    breaks: 0,
    hintsUsedTotal: 0,
    onBreak: false,
    breakSync: null,
    saveForReturn: null,
    chatOpen: false,
    awaitingNext: false,
    usage: null,
    resume: null,
    summary: null,
    rewards: null,
    completionResult: null,
    engagement: { snapshot: { status: "idle", pendingCount: 0, droppedCount: 0 }, appState: () => {} },
    breakNudge: false,
    online: true,
    syncState: "synced",
    attemptSync: null,
    completionSync: null,
    finishArmed: false,
    pendingSyncCount: 0,
    lastAnswer: null,
    agentProfileState: null,
    agentProfileRevision: null,
    curriculumContext: null,
    error: null,
    errorCode: null,
    responseMethod: null,
    responseMethodSaved: true,
    languageState: null,
    targetLanguage: null,
    explainer: null,
    explainerView: "hidden",
    lessonGoal: null,
    agentSay: null,
    agentStatus: null,
    agentBreakOffer: false,
    agentEndEarlyOffer: false,
    agentSurface: null,
    agentRefusal: null,
    dismissAgentRefusal: vi.fn(),
    start: vi.fn(),
    answer: vi.fn(),
    setResponseMethod: vi.fn(),
    next: vi.fn(),
    stuck: vi.fn(),
    anotherWay: vi.fn(),
    readAloud: vi.fn(),
    recordReadAloud: vi.fn(),
    requestTaskSupport: vi.fn(),
    saveTaskDraft: vi.fn(),
    startBreak: vi.fn(),
    endBreak: vi.fn(),
    exitAndSave: vi.fn(),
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
    setAsideCompletion: vi.fn(),
    retryAnswer: vi.fn(),
    discardAttempt: vi.fn(),
    dismissBreakNudge: vi.fn(),
    beginExplainer: vi.fn(),
    completeExplainer: vi.fn(),
    skipExplainer: vi.fn(),
    replayExplainer: vi.fn(),
    closeExplainer: vi.fn(),
    logExplainerEvent: vi.fn(),
    ...overrides,
  };
}

describe("LessonShellClient — quiet by default, agentRefusal, and stage interest switcher", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    mockA11yProfile.current = null;
    stageSoundSpy.mockReset();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("passes quiet: reducedAudio || lowStimulation (NOT reducedMotion) to StageFrame and defaultMuted to useStageSound", () => {
    let capturedPrefs: Record<string, unknown> | null = null;
    const MockStageFrame = (props: { preferences: Record<string, unknown>; slots: { workspace: React.ReactNode; actions: React.ReactNode } }) => {
      capturedPrefs = props.preferences;
      return (
        <div data-testid="mock-stage-frame">
          {props.slots.workspace}
          {props.slots.actions}
        </div>
      );
    };

    // Case 1: reducedMotion true ONLY -> quiet MUST be false
    act(() => {
      root.render(
        <LessonShellClient
          learnerId="lrn-1"
          tutorSlug="nova"
          learnerStageV1
          useSession={() => makeView({ renderProfile: { ...baseRp, reducedMotion: true, lowStimulation: false } }) as never}
          StageFrame={MockStageFrame as never}
        />,
      );
    });
    expect(capturedPrefs!.reducedMotion).toBe(true);
    expect(capturedPrefs!.quiet).toBe(false);
    expect(stageSoundSpy).toHaveBeenLastCalledWith({ defaultMuted: false });

    // Case 2: lowStimulation true with reducedMotion false -> quiet MUST be true and sound defaultMuted true
    act(() => {
      root.render(
        <LessonShellClient
          learnerId="lrn-1"
          tutorSlug="nova"
          learnerStageV1
          useSession={() => makeView({ renderProfile: { ...baseRp, reducedMotion: false, lowStimulation: true } }) as never}
          StageFrame={MockStageFrame as never}
        />,
      );
    });
    expect(capturedPrefs!.reducedMotion).toBe(false);
    expect(capturedPrefs!.quiet).toBe(true);
    expect(stageSoundSpy).toHaveBeenLastCalledWith({ defaultMuted: true });
  });

  it("renders learner-safe agentRefusal banner and stage-level Change interest / Plain view control", () => {
    const startSpy = vi.fn();
    act(() => {
      root.render(
        <LessonShellClient
          learnerId="lrn-1"
          tutorSlug="nova"
          learnerStageV1={false}
          useSession={() =>
            makeView({
              start: startSpy,
              agentRefusal: {
                code: "iep_goal_removed_by_amendment",
                retryable: false,
                source: "observation",
              },
            }) as never
          }
        />,
      );
    });

    const refusalBanner = host.querySelector('[data-testid="lesson-agent-refusal"]')!;
    expect(refusalBanner).toBeTruthy();
    expect(refusalBanner.textContent).toContain("Your learning plan was just updated");
    expect(refusalBanner.textContent?.toLowerCase()).not.toContain("iep");
    expect(refusalBanner.textContent?.toLowerCase()).not.toContain("diagnosis");

    // Stage-level "Change interest / Plain view" control switches theme and resets to plain
    const toggle = host.querySelector('[data-testid="stage-interest-toggle"]') as HTMLButtonElement;
    expect(toggle).toBeTruthy();
    act(() => toggle.click());
    const spaceOption = host.querySelector('[data-testid="stage-interest-option-space"]') as HTMLButtonElement;
    act(() => spaceOption.click());
    expect(host.querySelector('[data-stage-interest="space"]')).toBeTruthy();

    const usePlainBtn = host.querySelector('[data-testid="stage-use-plain"]') as HTMLButtonElement;
    expect(usePlainBtn).toBeTruthy();
    act(() => usePlainBtn.click());
    expect(host.querySelector('[data-stage-interest="plain"]')).toBeTruthy();
  });

  it("keeps the existing activity without studioTask and mounts Studio Slices when served", () => {
    act(() => {
      root.render(
        <LessonShellClient
          learnerId="lrn-1"
          tutorSlug="nova"
          useSession={() => makeView() as never}
        />,
      );
    });
    expect(host.querySelector('[data-testid="studio-slice-web"]')).toBeNull();
    expect(host.textContent).toContain(guided.prompt);

    act(() => {
      root.render(
        <LessonShellClient
          learnerId="lrn-1"
          tutorSlug="nova"
          useSession={() => makeView({
            step: {
              ...guided,
              studioTask: {
                learnerKey: "lrn-1",
                assignmentId: "assignment-1",
                occurrenceId: "occurrence-1",
                profileRevision: "profile-1",
                objectiveId: "objective-1",
                objectiveVersion: "objective-v1",
                rubricId: "rubric-1",
                rubricVersion: "rubric-v1",
              },
            },
          }) as never}
        />,
      );
    });
    expect(host.querySelector('[data-testid="studio-slice-web"]')).toBeTruthy();
  });
});
