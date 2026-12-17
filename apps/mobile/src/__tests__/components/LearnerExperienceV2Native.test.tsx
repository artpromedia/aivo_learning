/**
 * D7 client half (mobile) — bootstrap flag fetch (`GET /api/users/me/flags`,
 * fail-closed), capability handshake on prepare and reconcile, homework fail-closed
 * to V1, mid-session stability, and native V2 activity workspace (`predict-first@2`
 * & Muse `put-in-order@2` with `keyed_no_mastery`).
 *
 * Written failing-first against `claude/611-switch-on` before implementation.
 */
import * as React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import type { ClientStep, Lesson, PrepareLessonResponse, TutorShellIdentity } from "@aivo/lesson-shell/client";

jest.mock("expo-audio", () => ({ createAudioPlayer: jest.fn() }));
jest.mock("@/lib/api/k-lessons", () => ({
  getKLessonEligibility: jest.fn(() => ({
    then: (onSettled: (res: unknown) => void) => onSettled({ status: "success", data: { eligible: false } }),
  })),
}));
jest.mock("@/lib/api/learner-stage", () => ({
  getLearnerStageEnabled: jest.fn(async () => false),
  getLearnerStageConfig: jest.fn(async () => ({ learnerStageV1: false, learnerExperienceV2: false })),
}));
jest.mock("@mobile/components/learner-stage/MasteryCeremony", () => ({ CompletionCeremony: () => null }));
jest.mock("@mobile/components/kindergarten", () => ({ KStageNative: () => null }));
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 1, fontScale: 1 }),
}));

let mockIntent: unknown = null;
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    scenario: "populated",
    setScreen: jest.fn(),
    currentUser: { userId: "learner-d7", tenantId: "tenant-1", role: "learner" },
    stageTutor: "muse",
    navigate: jest.fn(),
  }),
  useRouteIntent: () => mockIntent,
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
jest.mock("@mobile/shared", () => ({ api: { getLearner: jest.fn(), listTutorsForLearner: jest.fn() } }));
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
jest.mock("@mobile/components/DiscoveryHoldScreen", () => ({ DiscoveryHoldScreen: () => null }));
jest.mock("@mobile/components/WhyLessonChip", () => ({ WhyLessonChip: () => null }));
jest.mock("@mobile/lib/offline", () => ({
  outbox: { size: jest.fn(async () => 0), list: jest.fn(async () => []), remove: jest.fn(async () => true) },
  flushOutbox: jest.fn(async () => {}),
  lessonCache: { put: jest.fn(async () => {}) },
  startOutboxAutoFlush: jest.fn(),
  currentDurableAccount: jest.fn(() => "acct-d7"),
  syncMobileReserveEnvelopes: jest.fn(async () => {}),
}));
jest.mock("@mobile/components/RepresentationControls", () => ({ RepresentationControls: () => null }));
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
jest.mock("@mobile/components/explainerShell", () => ({ ExplainerCardNative: () => null }));
jest.mock("@mobile/components/homeworkJourney", () => ({ HomeworkScratchpadSheet: () => null }));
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
      <Pressable testID="test-mobile-reconcile" onPress={onRetry}>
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
  SupportLauncher: () => null,
  SupportSheet: () => null,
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
const mockReconcileLessonSupports = jest.fn();
jest.mock("@/lib/api/lesson-shell", () => ({
  prepareLessonShell: (...args: unknown[]) => mockPrepareLessonShell(...args),
  listLessonShellTutors: jest.fn(async () => ({ status: "success", data: { tutors: [], homework: null } })),
  openAgentSession: jest.fn(async () => ({ status: "success", data: { sessionId: "agent-1", tutorKey: "muse" } })),
  sendAgentObservation: jest.fn(async () => ({ status: "success", data: {} })),
  closeAgentSession: jest.fn(async () => ({ status: "success", data: { status: "closed", sessionId: "agent-1" } })),
  answerLessonShellStep: jest.fn(async () => ({ status: "success", data: {} })),
  completeLessonShellSession: jest.fn(async () => ({ status: "success", data: {} })),
  pauseLessonShellSession: jest.fn(async () => ({ status: "success", data: {} })),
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
import { GeneratedActivityWorkspaceNative } from "@mobile/components/lessonShellGeneratedActivity";
import { mobileLessonClientCapabilities } from "@mobile/lib/learnerPresentationAdapter";
import {
  clearMobileLearnerExperienceV2Cache,
  getMobileLearnerExperienceV2Enabled,
} from "@mobile/lib/learnerExperienceFlags";

const tutor: TutorShellIdentity = {
  slug: "muse" as never,
  name: "Muse",
  emoji: "🎨",
  subject: "Art",
  color: "#7357c8",
  tint: "#f4f0ff",
  border: "#ded5ff",
  promise: "We create step by step.",
  shell: "Art workspace",
  shellName: "Art workspace",
};

const museOrderStep = {
  id: "s7",
  kind: "order",
  stage: "show",
  prompt: "Put the watercolor wash steps in order.",
  items: [{ t: "Wet the brush" }, { t: "Dip in paint" }, { t: "Brush across paper" }],
  activity: {
    contractVersion: "generated-activity/v2",
    slotId: "s7",
    template: { id: "put-in-order", version: 2 },
    responseBinding: {
      surfaceId: "muse-order-s7",
      carrier: "order",
      scoring: "keyed_no_mastery",
      partKinds: ["placement"],
      modes: ["tap"],
      preferredMode: "tap",
      skip: false,
    },
    accessibleEquivalent: {
      form: "choose_per_item",
      modes: ["tap", "switch"],
      preferredMode: "tap",
      prompt: "Pick each step in order.",
    },
    starter: {
      parts: [{ id: "order-1", kind: "placement", surfaceId: "muse-order-s7", operations: [] }],
    },
  },
} as unknown as ClientStep;

const sampleLesson = {
  id: "lesson-d7-mobile",
  title: "Watercolor Order",
  steps: [museOrderStep],
} as unknown as Lesson;

describe("D7 mobile flags client (GET /api/users/me/flags, fail-closed)", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    clearMobileLearnerExperienceV2Cache();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("reads flags.learnerExperienceV2 from GET /api/bff/identity/api/users/me/flags and fails closed on errors", async () => {
    const fetchMock = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ tenantId: "tenant-1", flags: { learnerExperienceV2: true } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ tenantId: "tenant-1", flags: { learnerExperienceV2: false } }),
      })
      .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })
      .mockRejectedValueOnce(new Error("network down"));
    global.fetch = fetchMock as unknown as typeof fetch;

    expect(await getMobileLearnerExperienceV2Enabled("learner-d7")).toBe(true);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/api/bff/identity/api/users/me/flags");
    expect(await getMobileLearnerExperienceV2Enabled("learner-d7")).toBe(false);
    expect(await getMobileLearnerExperienceV2Enabled("learner-d7")).toBe(false);
    expect(await getMobileLearnerExperienceV2Enabled("learner-d7")).toBe(false);
  });
});

describe("D7 mobile capability handshake & TutorStage integration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearMobileLearnerExperienceV2Cache();
    mockIntent = null;
    mockPrepareLessonShell.mockResolvedValue({
      status: "success",
      data: {
        status: "ready",
        sessionId: "sess-d7-mobile",
        tutor,
        lesson: sampleLesson,
        stepIndex: 0,
        renderProfile: {},
        contentSource: "generated",
        serveState: "fresh",
      } as PrepareLessonResponse,
    });
    mockReconcileLessonSupports.mockResolvedValue({
      status: "success",
      data: {
        sessionId: "sess-d7-mobile",
        profileStatus: "approved",
        profileRevisionChanged: false,
        supports: null,
        invalidatedMedia: 0,
        workPreserved: true,
      },
    });
  });

  it("mobileLessonClientCapabilities includes V2 keys only when experienceV2 is true and mode is not homework", () => {
    expect(mobileLessonClientCapabilities()).toEqual({
      generated_actions: true,
      first_then: true,
      visual_timer: true,
    });
    expect(mobileLessonClientCapabilities({ experienceV2: true, mode: "lesson" })).toEqual({
      generated_actions: true,
      first_then: true,
      visual_timer: true,
      learner_experience_v2: true,
      supported_activity_contract: "v2",
    });
    expect(mobileLessonClientCapabilities({ experienceV2: true, mode: "homework" })).toEqual({
      generated_actions: true,
      first_then: true,
      visual_timer: true,
    });
  });

  it("TutorStage advertises learner_experience_v2 and supported_activity_contract: v2 on prepare and reconcile when enabled, and stays V1 in homework mode", async () => {
    const ui = render(<TutorStage learnerExperienceV2={true} />);

    await waitFor(() => {
      expect(mockPrepareLessonShell).toHaveBeenCalledTimes(1);
    });
    const prepareArg = mockPrepareLessonShell.mock.calls[0]?.[0] as {
      clientCapabilities?: Record<string, unknown>;
    };
    expect(prepareArg?.clientCapabilities?.learner_experience_v2).toBe(true);
    expect(prepareArg?.clientCapabilities?.supported_activity_contract).toBe("v2");

    await act(async () => {
      fireEvent.press(ui.getByTestId("test-mobile-reconcile"));
    });
    expect(mockReconcileLessonSupports).toHaveBeenCalledTimes(1);
    const reconcileArg = mockReconcileLessonSupports.mock.calls[0]?.[1] as {
      clientCapabilities?: Record<string, unknown>;
    };
    expect(reconcileArg?.clientCapabilities?.learner_experience_v2).toBe(true);
    expect(reconcileArg?.clientCapabilities?.supported_activity_contract).toBe("v2");
    ui.unmount();

    // Homework mode stays V1 even when learnerExperienceV2 is true.
    mockPrepareLessonShell.mockClear();
    mockIntent = { mode: "homework" };
    render(<TutorStage learnerExperienceV2={true} />);
    await waitFor(() => {
      expect(mockPrepareLessonShell).toHaveBeenCalledTimes(1);
    });
    const hwArg = mockPrepareLessonShell.mock.calls[0]?.[0] as {
      clientCapabilities?: Record<string, unknown>;
    };
    expect(hwArg?.clientCapabilities?.learner_experience_v2).toBeUndefined();
    expect(hwArg?.clientCapabilities?.supported_activity_contract).toBeUndefined();
  });
});

describe("D7 mobile GeneratedActivityWorkspaceNative (Muse keyed_no_mastery)", () => {
  it("shows calm no-score copy for Muse s7 put-in-order@2 (keyed_no_mastery)", () => {
    const ui = render(
      <GeneratedActivityWorkspaceNative
        step={museOrderStep}
        planVersion={1}
        revision={0}
        saveDraft={jest.fn(async () => ({ kind: "saved" as const, revision: 1 }))}
        onAnswer={jest.fn(async () => ({}))}
        awaitingNext={false}
        onExit={jest.fn()}
      />,
    );

    expect(ui.getByTestId("generated-activity-workspace-native")).toBeTruthy();
    expect(ui.getByText(/This step does not change your score/i)).toBeTruthy();
  });
});
