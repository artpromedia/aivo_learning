/**
 * B6.7 (Test 5 + mobile capability handshake + break pause + older-app refusal):
 * Served-session-to-widget integration test feeding a real `PrepareLessonResponse`
 * built through `packages/lesson-shell` (`deriveAdaptationProfile` +
 * `renderProfileSchema`) into the REAL `useLessonSession` hook and REAL
 * `<TutorStage>` native screen.
 *
 * Covers:
 *  1. Mobile prepare advertises `first_then: true` and `visual_timer: true`.
 *  2. Served response with `firstThen: true` and `visualTimer: true` renders both
 *     `lesson-first-then-strip` and `lesson-visual-timer` visibly on `TutorStage`.
 *  3. Omitting both flags or passing `false` keeps both widgets absent.
 *  4. Entering a break pauses the visual timer cleanly (elapsed does not advance
 *     during the break and resumes from the paused second when the learner returns).
 *  5. Older-app refusal (`support_undeliverable`) returned by learning-svc shows
 *     the adult-facing explanation (update the app or open on web), never a blank
 *     lesson or crash.
 */
import * as React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { z } from "zod";
import {
  deriveAdaptationProfile,
  renderProfileSchema,
  type Lesson,
  type PrepareLessonResponse,
  type TutorShellIdentity,
} from "@aivo/lesson-shell/client";

jest.mock("expo-audio", () => ({ createAudioPlayer: jest.fn() }));
jest.mock("@/lib/api/k-lessons", () => ({
  getKLessonEligibility: jest.fn(() => ({
    then: (onSettled: (res: unknown) => void) => onSettled({ status: "success", data: { eligible: false } }),
  })),
}));
jest.mock("@/lib/api/learner-stage", () => ({
  getLearnerStageEnabled: jest.fn(async () => false),
}));
jest.mock("@mobile/components/learner-stage/MasteryCeremony", () => ({
  CompletionCeremony: () => null,
}));
jest.mock("@mobile/components/kindergarten", () => ({
  KStageNative: () => null,
}));
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 1, fontScale: 1 }),
}));

const mockSetScreen = jest.fn();
const mockNavigate = jest.fn();
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    scenario: "populated",
    setScreen: mockSetScreen,
    currentUser: { userId: "learner-b67", tenantId: "tenant-1", role: "learner" },
    stageTutor: "nova",
    navigate: mockNavigate,
  }),
  useRouteIntent: () => null,
}));

jest.mock("@mobile/useData", () => ({
  useData: (_loader: unknown, _deps: unknown[], initial: unknown) => ({
    data: initial ?? [],
    loading: false,
    error: null,
  }),
}));
jest.mock("@mobile/presentationResolution", () => ({
  useLearnerPresentationResolution: () => ({ mode: "standard", ageBand: "g35" }),
}));
jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => ({ theme: { text: "#111" }, a11y: {} }),
}));
jest.mock("@mobile/shared", () => ({
  api: { getLearner: jest.fn(), listTutorsForLearner: jest.fn() },
}));
jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));
jest.mock("@mobile/components/SwitchScan", () => ({
  ScanTarget: ({ children }: { children: React.ReactNode }) => children,
  useRenderProfileSwitchScan: jest.fn(),
}));
jest.mock("@mobile/components/LearnerBits", () => ({ BackToHome: () => null }));
jest.mock("@mobile/focus/useProtectedSession", () => ({
  useProtectedSession: () => ({ complete: jest.fn(async () => {}), exit: jest.fn(async () => {}) }),
}));
jest.mock("@mobile/components/FocusSessionChrome", () => ({
  FocusStatusChip: () => null,
  FocusDegradedBanner: () => null,
}));
jest.mock("@mobile/components/DiscoveryHoldScreen", () => ({
  DiscoveryHoldScreen: () => null,
}));
jest.mock("@mobile/components/WhyLessonChip", () => ({ WhyLessonChip: () => null }));
jest.mock("@mobile/lib/offline", () => ({
  outbox: {
    size: jest.fn(async () => 0),
    list: jest.fn(async () => []),
    remove: jest.fn(async () => true),
  },
  flushOutbox: jest.fn(async () => {}),
  lessonCache: { put: jest.fn(async () => {}) },
  startOutboxAutoFlush: jest.fn(),
  currentDurableAccount: jest.fn(() => "acct-test"),
  syncMobileReserveEnvelopes: jest.fn(async () => {}),
}));
jest.mock("@mobile/components/RepresentationControls", () => ({
  RepresentationControls: () => null,
}));
jest.mock("@/lib/offline/offlineOutbox", () => ({
  queueExplainerEvent: jest.fn(async () => {}),
  queueLessonShellCompletion: jest.fn(async () => {}),
  queueLessonShellTeachingEvent: jest.fn(async () => {}),
  lessonShellCompletionOpId: (id: string) => id,
  pendingLessonShellCompletion: jest.fn(async () => null),
  setAsideLessonShellCompletion: jest.fn(async () => true),
}));
jest.mock("@/lib/api", () => ({ getLearner: jest.fn(), listTutorsForLearner: jest.fn() }));
jest.mock("@/lib/learner-analytics", () => ({ trackLearnerEvent: jest.fn() }));
jest.mock("@mobile/lib/pendingAttemptStore", () => ({
  pendingAttemptStore: {
    read: jest.fn(async () => null),
    write: jest.fn(async () => {}),
    clear: jest.fn(async () => {}),
  },
}));
jest.mock("@mobile/lib/attemptSync", () => ({
  isAttemptKeyRefusal: () => false,
  isAttemptUnsynced: () => false,
}));
jest.mock("@mobile/routeParity", () => ({ navIntent: jest.fn() }));
jest.mock("@mobile/components/assignedToYou", () => ({
  AssignmentChangedBanner: () => null,
  AssignmentProgress: () => null,
}));
jest.mock("@mobile/components/explainerShell", () => ({
  ExplainerCardNative: () => null,
}));
jest.mock("@mobile/components/homeworkJourney", () => ({
  HomeworkScratchpadSheet: () => null,
}));
jest.mock("@mobile/components/LessonChat", () => ({ LessonChat: () => null }));
jest.mock("@mobile/components/LessonLiveRail", () => ({ LessonLiveRail: () => null }));
jest.mock("@mobile/components/AttemptSyncCard", () => ({ AttemptSyncCard: () => null }));
jest.mock("@mobile/components/PhoneLessonFrame", () => ({
  PhoneLessonFrame: ({ children, fab, back }: { children: React.ReactNode; fab?: React.ReactNode; back?: React.ReactNode }) => {
    const { View } = jest.requireActual("react-native");
    return <View>{back}{children}{fab}</View>;
  },
}));
jest.mock("@mobile/components/requiredSupports", () => ({
  RequiredSupportsStripNative: ({ onRetry }: { onRetry?: () => void }) => {
    const { Pressable, Text } = jest.requireActual("react-native");
    return onRetry ? (
      <Pressable testID="test-reconcile-supports" onPress={onRetry}>
        <Text>Recheck supports</Text>
      </Pressable>
    ) : null;
  },
  AccessBarrierNoticeNative: () => null,
  ExpandedExplanationNative: () => null,
}));
jest.mock("@mobile/components/lessonShellW2", () => ({
  deriveSessionChipState: () => ({ state: "saved", label: "Saved" }),
  LessonShellHeader: () => null,
  PreSymbolicLesson: () => null,
  PromptCard: () => null,
  ResponseMethodSheet: () => null,
  StageRoadmap: () => null,
  SupportLauncher: ({ onOpen }: { onOpen?: () => void }) => {
    const { Pressable, Text } = jest.requireActual("react-native");
    return onOpen ? (
      <Pressable testID="test-open-support" onPress={onOpen}>
        <Text>Open support</Text>
      </Pressable>
    ) : null;
  },
  SupportSheet: ({ onBreak }: { onBreak?: () => void }) => {
    const { Pressable, Text } = jest.requireActual("react-native");
    return onBreak ? (
      <Pressable testID="test-take-break" onPress={onBreak}>
        <Text>Take a break</Text>
      </Pressable>
    ) : null;
  },
}));
jest.mock("@/components/home/contract", () => ({
  lessonShellPresentation: (mode: unknown, _age: unknown, options: { narrow: boolean; sideNavCapable: boolean }) => ({
    mode,
    stageUi: options.sideNavCapable && !options.narrow ? "side" : "top",
    bespokePreSymbolic: false,
    chat: "panel",
    support: "full",
    vars: { hitTarget: 48 },
  }),
}));
jest.mock("@/lib/lesson-shell/completionSync", () => ({
  completionDiagnosticToken: (value: unknown) => value ?? null,
}));
jest.mock("@mobile/tierTheme", () => ({ TIERS: { early: {} }, a11yFor: () => ({}) }));
jest.mock("@/lib/lesson/source-label", () => ({ readContentProvenance: () => null }));
jest.mock("@mobile/components/IdleCheckInPrompt", () => ({ IdleCheckInPrompt: () => null }));
jest.mock("@mobile/components/TeachingPlanChip", () => ({ TeachingPlanChip: () => null }));
jest.mock("@mobile/components/learning-experience/CoLearningLearnerPanel", () => ({
  CoLearningLearnerPanel: () => null,
}));
jest.mock("@mobile/components/studio/LearningStudioHost", () => ({
  LearningStudioHost: () => null,
  isUnifiedLearningStudioEnabled: () => false,
}));

const mockPrepareLessonShell = jest.fn();
const mockPauseLessonShellSession = jest.fn();
const mockReconcileLessonSupports = jest.fn();

jest.mock("@/lib/api/lesson-shell", () => ({
  prepareLessonShell: (...args: unknown[]) => mockPrepareLessonShell(...args),
  listLessonShellTutors: jest.fn(async () => ({ status: "success", data: { tutors: [], homework: null } })),
  openAgentSession: jest.fn(async () => ({ status: "success", data: { sessionId: "agent-1", tutorKey: "nova" } })),
  sendAgentObservation: jest.fn(async () => ({ status: "success", data: {} })),
  closeAgentSession: jest.fn(async () => ({ status: "success", data: { status: "closed", sessionId: "agent-1" } })),
  answerLessonShellStep: jest.fn(async () => ({ status: "success", data: {} })),
  completeLessonShellSession: jest.fn(async () => ({ status: "success", data: {} })),
  pauseLessonShellSession: (...args: unknown[]) => mockPauseLessonShellSession(...args),
  sendLessonShellEvent: jest.fn(async () => ({ status: "success", data: {} })),
  sendLessonShellEventDurable: jest.fn(async () => ({ status: "success", data: {} })),
  flushLessonShellEventOutbox: jest.fn(async () => ({ sent: 0, kept: 0 })),
  sendLessonShellExplainerEvent: jest.fn(async () => ({ status: "success", data: {} })),
  queueLessonShellExplainerEvent: jest.fn(async () => ({ status: "success", data: {} })),
  setLessonShellResponseMethod: jest.fn(async () => ({ status: "success", data: {} })),
  getLessonShellTaskSupportState: jest.fn(async () => ({ status: "success", data: {} })),
  dual: jest.fn(async () => ({ status: "error", error: { code: "unavailable" } })),
  pendingLessonShellEventCount: jest.fn(() => 0),
  subscribeLessonShellOutbox: jest.fn(() => () => {}),
}));

jest.mock("@/lib/api/profile-visibility", () => ({
  reconcileLessonSupports: (...args: unknown[]) => mockReconcileLessonSupports(...args),
  reportSupportDelivery: jest.fn(async () => ({ status: "success", data: {} })),
  requestExpandedExplanation: jest.fn(async () => ({ status: "error", error: { code: "unavailable" } })),
  getExpandedExplanation: jest.fn(async () => ({ status: "error", error: { code: "unavailable" } })),
  explainerMediaUrl: jest.fn(() => ""),
  explainerMediaHref: jest.fn(() => null),
}));

import { TutorStage } from "@mobile/screens/TutorStage";

const b67RenderProfileSchema = renderProfileSchema.extend({
  firstThen: z.boolean().optional(),
  visualTimer: z.boolean().optional(),
});

const tutor: TutorShellIdentity = {
  slug: "nova" as never,
  name: "Nova",
  emoji: "✨",
  subject: "Math",
  color: "#7357c8",
  tint: "#f4f0ff",
  border: "#ded5ff",
  promise: "We take math one small step at a time.",
  shell: "Math workspace",
  shellName: "Math workspace",
};

const sampleLesson = {
  id: "lesson-b67-mobile",
  title: "Fractions Together",
  steps: [
    {
      id: "step-1",
      kind: "guided",
      stage: "learn",
      prompt: "Find half of 8.",
      choices: [
        { id: "c1", label: "4" },
        { id: "c2", label: "2" },
      ],
      correctChoiceId: "c1",
    },
    {
      id: "step-2",
      kind: "practice",
      stage: "practice",
      prompt: "Find half of 10.",
      choices: [
        { id: "c1", label: "5" },
        { id: "c2", label: "6" },
      ],
      correctChoiceId: "c1",
    },
  ],
} as unknown as Lesson;

function buildServedPrepareResponse(flags: {
  firstThen?: boolean;
  visualTimer?: boolean;
  profileSupports?: string[];
}): PrepareLessonResponse {
  const adaptation = deriveAdaptationProfile({
    learnerTenantId: "learner-b67",
    tutorSlug: "nova",
    brain: null,
    supportProfile: (flags.profileSupports?.length
      ? { regulation: { supports: flags.profileSupports } }
      : null) as Parameters<typeof deriveAdaptationProfile>[0]["supportProfile"],
  });

  const derivedFlags = adaptation.renderProfile as Record<string, unknown>;
  const candidate = {
    ...adaptation.renderProfile,
    ...(flags.firstThen !== undefined
      ? { firstThen: flags.firstThen }
      : derivedFlags.firstThen !== undefined
        ? { firstThen: derivedFlags.firstThen }
        : {}),
    ...(flags.visualTimer !== undefined
      ? { visualTimer: flags.visualTimer }
      : derivedFlags.visualTimer !== undefined
        ? { visualTimer: derivedFlags.visualTimer }
        : {}),
  };

  expect(() => renderProfileSchema.parse(candidate)).not.toThrow();

  return {
    status: "ready",
    sessionId: "sess-b67-mobile",
    tutor,
    lesson: sampleLesson,
    stepIndex: 0,
    renderProfile: b67RenderProfileSchema.parse(candidate),
    contentSource: "generated",
    serveState: "fresh",
  } as PrepareLessonResponse;
}

describe("B6.7 mobile served-session-to-widget delivery (Test 5)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockPauseLessonShellSession.mockResolvedValue({ status: "success", data: {} });
    mockReconcileLessonSupports.mockResolvedValue({
      status: "success",
      data: {
        sessionId: "sess-b67-mobile",
        profileStatus: "approved",
        profileRevisionChanged: false,
        supports: null,
        invalidatedMedia: 0,
        workPreserved: true,
      },
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("advertises first_then and visual_timer, renders both widgets from a parsed PrepareLessonResponse, and pauses cleanly on break", async () => {
    mockPrepareLessonShell.mockResolvedValue({
      status: "success",
      data: buildServedPrepareResponse({
        profileSupports: ["first_then", "visual_timer"],
        firstThen: true,
        visualTimer: true,
      }),
    });

    const ui = render(<TutorStage />);

    await waitFor(() => {
      expect(ui.getByTestId("lesson-first-then-strip")).toBeTruthy();
      expect(ui.getByTestId("lesson-visual-timer")).toBeTruthy();
    });

    // Verify prepare clientCapabilities advertises both B6.7 capabilities.
    const prepareArg = mockPrepareLessonShell.mock.calls[0]?.[0] as {
      clientCapabilities?: Record<string, unknown>;
    };
    expect(prepareArg?.clientCapabilities?.first_then).toBe(true);
    expect(prepareArg?.clientCapabilities?.visual_timer).toBe(true);

    // Verify reconcile also advertises both B6.7 capabilities on mobile.
    await act(async () => {
      fireEvent.press(ui.getByTestId("test-reconcile-supports"));
    });
    expect(mockReconcileLessonSupports).toHaveBeenCalledTimes(1);
    const reconcileArg = mockReconcileLessonSupports.mock.calls[0]?.[1] as {
      clientCapabilities?: Record<string, unknown>;
    };
    expect(reconcileArg?.clientCapabilities?.first_then).toBe(true);
    expect(reconcileArg?.clientCapabilities?.visual_timer).toBe(true);

    // Timer ticks calmly on the active step.
    expect(ui.getByTestId("lesson-visual-timer-clock").props.children).toBe("0:00");
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(ui.getByTestId("lesson-visual-timer-clock").props.children).toBe("0:03");

    // Take a break via the support sheet: timer pauses and preserves elapsed seconds.
    await act(async () => {
      fireEvent.press(ui.getByTestId("test-open-support"));
    });
    await act(async () => {
      fireEvent.press(ui.getByTestId("test-take-break"));
    });

    await waitFor(() => {
      expect(ui.queryByTestId("lesson-visual-timer")).toBeNull();
    });

    // Time passing during the break must NOT advance the timer.
    act(() => {
      jest.advanceTimersByTime(5000);
    });

    // Return from the break: timer resumes cleanly from 0:03 and keeps ticking.
    const resumeBtn = ui.getByText("I'm ready to keep going");
    await act(async () => {
      fireEvent.press(resumeBtn);
    });

    await waitFor(() => {
      expect(ui.getByTestId("lesson-visual-timer")).toBeTruthy();
    });
    expect(ui.getByTestId("lesson-visual-timer-clock").props.children).toBe("0:03");

    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(ui.getByTestId("lesson-visual-timer-clock").props.children).toBe("0:05");
  });

  it("keeps both regulation widgets absent when flags are omitted or false", async () => {
    mockPrepareLessonShell.mockResolvedValue({
      status: "success",
      data: buildServedPrepareResponse({}),
    });

    const ui = render(<TutorStage />);
    await waitFor(() => {
      expect(mockPrepareLessonShell).toHaveBeenCalledTimes(1);
    });
    expect(ui.queryByTestId("lesson-regulation-supports")).toBeNull();
    expect(ui.queryByTestId("lesson-first-then-strip")).toBeNull();
    expect(ui.queryByTestId("lesson-visual-timer")).toBeNull();
    ui.unmount();

    mockPrepareLessonShell.mockResolvedValue({
      status: "success",
      data: buildServedPrepareResponse({ firstThen: false, visualTimer: false }),
    });
    const uiFalse = render(<TutorStage />);
    await waitFor(() => {
      expect(mockPrepareLessonShell).toHaveBeenCalledTimes(2);
    });
    expect(uiFalse.queryByTestId("lesson-regulation-supports")).toBeNull();
    expect(uiFalse.queryByTestId("lesson-first-then-strip")).toBeNull();
    expect(uiFalse.queryByTestId("lesson-visual-timer")).toBeNull();
  });
});

describe("B6.7 older-app support_undeliverable refusal (mobile)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows the adult-facing update-app/web explanation when learning-svc refuses with error code support_undeliverable", async () => {
    mockPrepareLessonShell.mockResolvedValue({
      status: "error",
      error: {
        code: "SVC_409",
        message: "Required support cannot be delivered by this app version.",
        ref: "AIVO-LESSON-409",
        details: {
          code: "support_undeliverable",
          error: "support_undeliverable",
          missingCapabilities: ["first_then", "visual_timer"],
        },
      },
    });

    const ui = render(<TutorStage />);

    await waitFor(() => {
      expect(ui.getByTestId("tutor-error-support-undeliverable")).toBeTruthy();
    });
    expect(ui.getByText("Update the app or open on web")).toBeTruthy();
    expect(
      ui.getByText(/update the app or open this lesson on the web/i),
    ).toBeTruthy();
  });

  it("shows the adult-facing update-app/web explanation when learning-svc returns status support_unavailable with reason support_undeliverable", async () => {
    mockPrepareLessonShell.mockResolvedValue({
      status: "success",
      data: {
        status: "support_unavailable",
        tutor,
        stateContext: { reason: "support_undeliverable", subject: "Math" },
      } as PrepareLessonResponse,
    });

    const ui = render(<TutorStage />);

    await waitFor(() => {
      expect(ui.getByText("Update the app or open on web")).toBeTruthy();
    });
    expect(
      ui.getByText(/update the app or open this lesson on the web/i),
    ).toBeTruthy();
  });

  it("shows the adult-facing update-app/web explanation when learning-svc returns status support_undeliverable directly", async () => {
    mockPrepareLessonShell.mockResolvedValue({
      status: "success",
      data: {
        status: "support_undeliverable" as PrepareLessonResponse["status"],
        tutor,
        stateContext: { subject: "Math" },
      } as PrepareLessonResponse,
    });

    const ui = render(<TutorStage />);

    await waitFor(() => {
      expect(ui.getByText("Update the app or open on web")).toBeTruthy();
    });
    expect(
      ui.getByText(/update the app or open this lesson on the web/i),
    ).toBeTruthy();
  });
});
