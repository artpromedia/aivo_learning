// @vitest-environment jsdom
/**
 * D7 client half (web) — server-resolved V2 eligibility, capability handshake,
 * rolling-deploy downgrade, 6-beat mapping, V2 activity workspaces (Spark K-5
 * & manipulation replacements), and Muse `keyed_no_mastery` gentle feedback.
 *
 * Written failing-first against `claude/611-switch-on` before implementation.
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
import type { ClientStep, Lesson, PrepareLessonResponse, TutorShellIdentity } from "@aivo/lesson-shell/client";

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
    useFormatter: () => ({ dateTime: (d: Date) => d.toDateString() }),
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        catalogs[intl.locale] ??= load(intl.locale);
        const found = lookup(catalogs[intl.locale]!, [...(ns ? ns.split(".") : []), ...key.split(".")]);
        let s = typeof found === "string" ? found : `${ns}.${key}`;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.has = (key: string) => {
        catalogs[intl.locale] ??= load(intl.locale);
        return typeof lookup(catalogs[intl.locale]!, [...(ns ? ns.split(".") : []), ...key.split(".")]) === "string";
      };
      t.raw = (key: string) => key;
      return t;
    },
  };
});

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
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
vi.mock("@/lib/lesson/source-label", () => ({ readContentProvenance: () => null }));

const stageConfigMock = vi.hoisted(() => ({
  getLearnerStageEnabled: vi.fn(),
  getLearnerStageConfig: vi.fn(),
  getLearnerExperienceV2Enabled: vi.fn(),
}));
vi.mock("@/lib/api/learner-stage", () => stageConfigMock);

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
  getLessonShellTaskSupportState: vi.fn(),
  dual: vi.fn(),
  pendingLessonShellEventCount: vi.fn(),
  subscribeLessonShellOutbox: vi.fn(),
}));
vi.mock("@/lib/api/lesson-shell", () => api);

const profileApi = vi.hoisted(() => ({
  reconcileLessonSupports: vi.fn(),
  reportSupportDelivery: vi.fn(),
  requestExpandedExplanation: vi.fn(),
  getExpandedExplanation: vi.fn(),
  explainerMediaUrl: vi.fn(() => ""),
  explainerMediaHref: vi.fn(() => null),
}));
vi.mock("@/lib/api/profile-visibility", () => profileApi);

import { LessonShellClient } from "./LessonShellClient";
import { GeneratedActivityWorkspace } from "./GeneratedActivityWorkspace";
import {
  isNoScoreActivity,
  learnerExperienceV2Capabilities,
  slotToV2Beat,
} from "@/lib/lesson-shell/v2Experience";

const ok = <T,>(data: T) => ({ status: "success" as const, data });

const tutor: TutorShellIdentity = {
  slug: "muse" as never,
  name: "Muse",
  emoji: "🎨",
  subject: "Art",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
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
      modes: ["tap", "keyboard"],
      preferredMode: "tap",
      skip: false,
    },
    accessibleEquivalent: {
      form: "choose_per_item",
      modes: ["tap", "keyboard", "switch"],
      preferredMode: "tap",
      prompt: "Pick each step in order.",
    },
    starter: {
      parts: [{ id: "order-1", kind: "placement", surfaceId: "muse-order-s7", operations: [] }],
    },
  },
} as unknown as ClientStep;

const sparkPredictStep = {
  id: "s2",
  kind: "checkin",
  stage: "ready",
  prompt: "Will the wooden block sink or float?",
  choices: [{ t: "Sink" }, { t: "Float" }],
  activity: {
    contractVersion: "generated-activity/v2",
    slotId: "s2",
    template: { id: "predict-first", version: 2 },
    responseBinding: {
      surfaceId: "spark-predict-s2",
      carrier: "checkin",
      scoring: "unscored",
      modes: ["tap"],
      preferredMode: "tap",
      skip: false,
    },
    accessibleEquivalent: {
      form: "same_controls",
      modes: ["tap", "switch"],
      preferredMode: "tap",
      prompt: null,
    },
    starter: {
      parts: [{ id: "sel-1", kind: "selection", surfaceId: "spark-predict-s2", ids: [] }],
    },
  },
} as unknown as ClientStep;

const sampleLesson = {
  id: "lesson-d7-v2",
  title: "Watercolor Order",
  steps: [museOrderStep],
} as unknown as Lesson;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  stageConfigMock.getLearnerStageEnabled.mockResolvedValue(false);
  stageConfigMock.getLearnerStageConfig.mockResolvedValue({
    learnerStageV1: false,
    learnerExperienceV2: false,
  });
  stageConfigMock.getLearnerExperienceV2Enabled.mockResolvedValue(false);
  api.getLessonShellTaskSupportState.mockResolvedValue(ok({}));
  api.dual.mockResolvedValue({ status: "error", error: { code: "unavailable" } });
  api.listLessonShellTutors.mockResolvedValue(ok({ tutors: [], homework: null }));
  api.openAgentSession.mockResolvedValue(ok({ sessionId: "agent-1", tutorKey: "muse" }));
  api.closeAgentSession.mockResolvedValue(ok({ status: "closed", sessionId: "agent-1" }));
  api.sendLessonShellEvent.mockResolvedValue(ok({}));
  api.sendLessonShellEventDurable.mockResolvedValue(ok({}));
  api.flushLessonShellEventOutbox.mockResolvedValue({ sent: 0, kept: 0 });
  api.pendingLessonShellEventCount.mockImplementation(() => 0);
  api.subscribeLessonShellOutbox.mockImplementation(() => () => {});
  api.pauseLessonShellSession.mockResolvedValue(ok({}));
  api.prepareLessonShell.mockResolvedValue(
    ok({
      status: "ready",
      sessionId: "sess-d7-web",
      tutor,
      lesson: sampleLesson,
      stepIndex: 0,
      renderProfile: {
        readAloudAuto: false,
        chunking: false,
        reducedChoices: false,
        largeText: false,
        visualsFirst: false,
        simplifiedCopy: false,
        breakReminders: false,
        confidenceGoal: false,
        voiceSupport: true,
        extraWaitTime: false,
        reducedMotion: false,
        highContrast: false,
        switchScan: false,
        supports: [],
        brainLine: "Made for you.",
      },
      contentSource: "generated",
      serveState: "fresh",
    } as PrepareLessonResponse),
  );
  profileApi.reconcileLessonSupports.mockResolvedValue(
    ok({
      sessionId: "sess-d7-web",
      profileStatus: "approved",
      profileRevisionChanged: false,
      supports: null,
      invalidatedMedia: 0,
      workPreserved: true,
    }),
  );

  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.clearAllMocks();
});

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("D7 pure client helpers (6-beat mapping, capabilities, Muse no-score)", () => {
  it("maps server slot IDs s1..s8 to the 6 V2 beats", () => {
    expect(slotToV2Beat("s1")).toBe("start");
    expect(slotToV2Beat("s2")).toBe("start");
    expect(slotToV2Beat("s3")).toBe("watch");
    expect(slotToV2Beat("s4")).toBe("together");
    expect(slotToV2Beat("s5")).toBe("my_turn");
    expect(slotToV2Beat("s6")).toBe("extra");
    expect(slotToV2Beat("s7")).toBe("show");
    expect(slotToV2Beat("s8")).toBe("show");
    expect(slotToV2Beat("unknown")).toBeNull();
  });

  it("advertises V2 capabilities only when server-resolved learnerExperienceV2 is on and mode is not homework", () => {
    expect(learnerExperienceV2Capabilities(false, "lesson")).toEqual({});
    expect(learnerExperienceV2Capabilities(true, "homework")).toEqual({});
    expect(learnerExperienceV2Capabilities(true, "lesson")).toEqual({
      learner_experience_v2: true,
      supported_activity_contract: "v2",
    });
  });

  it("treats both unscored and Muse keyed_no_mastery as no-score activities", () => {
    expect(isNoScoreActivity("unscored")).toBe(true);
    expect(isNoScoreActivity("keyed_no_mastery")).toBe(true);
    expect(isNoScoreActivity("keyed")).toBe(false);
  });
});

describe("D7 web capability handshake & mid-session stability", () => {
  it("omits V2 capabilities by default when learnerExperienceV2 is off", async () => {
    await act(async () => {
      root.render(<LessonShellClient learnerId="l1" tutorSlug="muse" />);
    });
    await flush();

    const prepareArg = api.prepareLessonShell.mock.calls[0]![0] as {
      clientCapabilities?: Record<string, unknown>;
    };
    expect(prepareArg.clientCapabilities?.learner_experience_v2).toBeUndefined();
    expect(prepareArg.clientCapabilities?.supported_activity_contract).toBeUndefined();
  });

  it("advertises learner_experience_v2 and supported_activity_contract: v2 when enabled, stays V1 in homework mode, and does not restart an active session on mid-lesson flag flip", async () => {
    stageConfigMock.getLearnerStageConfig.mockResolvedValue({
      learnerStageV1: false,
      learnerExperienceV2: true,
    });
    await act(async () => {
      root.render(
        <LessonShellClient
          learnerId="l1"
          tutorSlug="muse"
          learnerExperienceV2={true}
        />,
      );
    });
    await flush();

    expect(api.prepareLessonShell).toHaveBeenCalledTimes(1);
    const prepareArg = api.prepareLessonShell.mock.calls[0]![0] as {
      clientCapabilities?: Record<string, unknown>;
    };
    expect(prepareArg.clientCapabilities?.learner_experience_v2).toBe(true);
    expect(prepareArg.clientCapabilities?.supported_activity_contract).toBe("v2");

    // Mid-lesson flag rollback via 30s poll must NOT re-prepare or interrupt the active session.
    stageConfigMock.getLearnerStageConfig.mockResolvedValue({
      learnerStageV1: false,
      learnerExperienceV2: false,
    });
    await act(async () => {
      vi.advanceTimersByTime(31_000);
      await Promise.resolve();
    });
    expect(api.prepareLessonShell).toHaveBeenCalledTimes(1);

    // Homework mode must fail closed to V1 even when learnerExperienceV2 is true.
    act(() => root.unmount());
    root = createRoot(host);
    api.prepareLessonShell.mockClear();

    await act(async () => {
      root.render(
        <LessonShellClient
          learnerId="l1"
          tutorSlug="muse"
          mode="homework"
          learnerExperienceV2={true}
        />,
      );
    });
    await flush();

    const hwArg = api.prepareLessonShell.mock.calls[0]![0] as {
      clientCapabilities?: Record<string, unknown>;
    };
    expect(hwArg.clientCapabilities?.learner_experience_v2).toBeUndefined();
    expect(hwArg.clientCapabilities?.supported_activity_contract).toBeUndefined();
  });
});

describe("D7 web GeneratedActivityWorkspace (V2 contract + Spark K-5 + Muse keyed_no_mastery)", () => {
  it("renders Muse s7 put-in-order@2 (keyed_no_mastery) with calm no-score copy and V2 contract attributes", async () => {
    const saveDraft = vi.fn(async () => ({ kind: "saved" as const, revision: 1 }));
    const onAnswer = vi.fn(async () => ({}));

    await act(async () => {
      root.render(
        <GeneratedActivityWorkspace
          step={museOrderStep}
          planVersion={1}
          revision={0}
          saveDraft={saveDraft}
          onAnswer={onAnswer}
          awaitingNext={false}
          onExit={vi.fn()}
        />,
      );
    });

    const section = host.querySelector('[data-testid="generated-activity-workspace"]');
    expect(section).not.toBeNull();
    expect(section?.getAttribute("data-activity-contract")).toBe("generated-activity/v2");
    expect(section?.getAttribute("data-activity-template")).toBe("put-in-order@2");
    // Muse keyed_no_mastery must show the calm no-score note (never a graded score).
    expect(host.textContent).toContain("This step does not change your score");
  });

  it("renders Spark K-5 predict-first@2 (unscored) with V2 contract attributes and submits selection", async () => {
    const saveDraft = vi.fn(async () => ({ kind: "saved" as const, revision: 1 }));
    const onAnswer = vi.fn(async () => ({}));

    await act(async () => {
      root.render(
        <GeneratedActivityWorkspace
          step={sparkPredictStep}
          planVersion={1}
          revision={0}
          saveDraft={saveDraft}
          onAnswer={onAnswer}
          awaitingNext={false}
          onExit={vi.fn()}
        />,
      );
    });

    const section = host.querySelector('[data-testid="generated-activity-workspace"]');
    expect(section?.getAttribute("data-activity-contract")).toBe("generated-activity/v2");
    expect(section?.getAttribute("data-activity-template")).toBe("predict-first@2");
    expect(host.textContent).toContain("This step does not change your score");

    const floatBtn = [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Float");
    expect(floatBtn).toBeTruthy();
    await act(async () => {
      floatBtn!.click();
    });
    const sendBtn = [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Send");
    await act(async () => {
      sendBtn!.click();
    });
    expect(onAnswer).toHaveBeenCalledWith(
      { choiceIndex: 1 },
      "tap",
      expect.objectContaining({ work: expect.any(Object) }),
    );
  });
});
