import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

type Slot = { status: string; data?: unknown; error?: unknown; reload: jest.Mock };
const mockSlots: { learner: Slot; brain: Slot; readiness: Slot } = {} as never;
let mockCall = 0;
const mockApprove = jest.fn();

jest.mock("@mobile/useData", () => ({
  useData: () => {
    const order = [mockSlots.learner, mockSlots.brain, mockSlots.readiness];
    const slot = order[mockCall % 3];
    mockCall += 1;
    return slot;
  },
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ detail: { kind: "learner", id: "learner-mira" }, setScreen: jest.fn(), navigate: jest.fn() }),
  useRouteIntent: () => null,
  useLearnerApiId: () => "learner-mira",
}));
jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      approveBrainClone: (...a: unknown[]) => mockApprove(...a),
      regenerateBrainClone: jest.fn(async () => ({ status: "success", data: {} })),
    },
  };
});
jest.mock("@mobile/i18n", () => ({
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
  useTranslations: (namespace: string) => (key: string, params?: Record<string, unknown>) =>
    params ? `${namespace}.${key} ${JSON.stringify(params)}` : `${namespace}.${key}`,
}));

import { BrainCloneWatch, STALL_OBSERVATION_MS } from "@mobile/screens/BrainCloneWatch";

const learner = { id: "learner-mira", firstName: "Mira", lastName: "Sample", age: 9, gradeBand: "3-5" };
const revision = { brainId: "brain-mira", brainVersion: 2, profileRevisionId: null, profileVersion: null };
const brainProfile = {
  learnerId: "learner-mira",
  tutorPersona: "nova",
  sensory: { pattern: "seeks_quiet", sensitivities: ["loud noises"] },
  attention: { focusWindowMin: 15, breakStyle: "movement", movementHelps: true },
  comfort: { reading: "building", math: "comfortable" },
  modalities: ["visual", "hands-on"],
  supports: ["Short movement breaks"],
  motivators: ["Animals"],
  superpowers: ["Noticing patterns"],
  supportAreas: ["Multi-step word problems"],
  status: "pending_review",
  evidence: { sensoryReported: true, energyReported: true, interestsReported: true, guideChosen: true },
};
const readiness = (status: string) => ({
  learnerId: "learner-mira",
  eligible: true,
  status,
  requiredComplete: true,
  consentPresent: true,
  sources: [
    { type: "parent_report", label: "Parent questionnaire", required: true, status: "complete" },
    { type: "learner_baseline", label: "Mira's warm-up", required: true, status: "complete" },
    { type: "teacher_report", label: "Teacher questionnaire", required: false, status: "pending" },
  ],
  blockers: [],
  optionalPending: [],
  policyVersion: "brain-clone-readiness-1.1",
});

function seed(status: string, readinessSlot?: Partial<Slot>) {
  mockSlots.learner = { status: "success", data: learner, reload: jest.fn() };
  mockSlots.brain = {
    status: "success",
    data: {
      ...brainProfile,
      reviewRevision: status === "review_required" ? revision : null,
      reviewStatus: status === "review_required" ? "pending_parent_review" : null,
    },
    reload: jest.fn(),
  };
  mockSlots.readiness = { status: "success", data: readiness(status), reload: jest.fn(), ...readinessSlot };
}

function allText(): string {
  const out: string[] = [];
  const walk = (node: unknown): void => {
    if (node == null) return;
    if (typeof node === "string") out.push(node);
    else if (Array.isArray(node)) node.forEach(walk);
    else if (typeof node === "object") {
      const n = node as { props?: Record<string, unknown>; children?: unknown };
      if (typeof n.props?.accessibilityLabel === "string") out.push(n.props.accessibilityLabel);
      walk(n.children);
    }
  };
  walk(screen.toJSON());
  return out.join("\n");
}
function stepParams(): { current: number; total: number } {
  const node = screen.getByText(/mobile\.pages\.brainCloneWatch\.stepOf/);
  const raw = String(node.props.children);
  return JSON.parse(raw.slice(raw.indexOf("{")));
}

let reduceMotion = false;
beforeEach(() => {
  jest.useFakeTimers();
  mockCall = 0;
  reduceMotion = false;
  mockApprove.mockReset();
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockImplementation(() => Promise.resolve(reduceMotion));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function renderWatch() {
  render(<BrainCloneWatch />);
  await act(async () => {
    await Promise.resolve();
  });
}

test("loading never shows a brain or a step count", async () => {
  seed("queued", { status: "loading", data: null });
  await renderWatch();
  expect(screen.queryByTestId("brain-clone-visual", { includeHiddenElements: true })).toBeNull();
  expect(screen.queryByText(/stepOf/)).toBeNull();
});

test("replay advances on its explanatory timer and exposes Pause / Skip / Replay", async () => {
  seed("review_required");
  await renderWatch();
  expect(screen.getByTestId("brain-clone-mode-replay")).toBeTruthy();
  expect(screen.getByTestId("brain-clone-disclosure")).toBeTruthy();
  expect(stepParams()).toEqual({ current: 1, total: 7 });

  await act(async () => {
    jest.advanceTimersByTime(3400);
  });
  expect(stepParams().current).toBe(2);

  fireEvent.press(screen.getByTestId("brain-clone-pause"));
  await act(async () => {
    jest.advanceTimersByTime(3400 * 3);
  });
  expect(stepParams().current).toBe(2);

  fireEvent.press(screen.getByTestId("brain-clone-skip"));
  expect(stepParams().current).toBe(7);

  fireEvent.press(screen.getByTestId("brain-clone-replay"));
  expect(stepParams().current).toBe(1);
});

test("reduced motion shows every stage statically: no timed advance, no replay controls", async () => {
  reduceMotion = true;
  seed("review_required");
  await renderWatch();
  expect(stepParams()).toEqual({ current: 7, total: 7 });
  await act(async () => {
    jest.advanceTimersByTime(3400 * 4);
  });
  expect(stepParams().current).toBe(7);
  expect(screen.queryByTestId("brain-clone-pause")).toBeNull();
  // Decorative SVG: present, but hidden from assistive tech (meaning lives in the captions).
  expect(screen.queryByTestId("brain-clone-visual")).toBeNull();
  const visual = screen.getByTestId("brain-clone-visual", { includeHiddenElements: true });
  expect(visual.props.importantForAccessibility).toBe("no-hide-descendants");
  expect(screen.getByTestId("brain-clone-caption")).toBeTruthy();
});

test("live in-progress advances only from durable status (polls, never a timer) and shows no percentage", async () => {
  seed("collecting_evidence");
  await renderWatch();
  expect(screen.getByTestId("brain-clone-mode-live")).toBeTruthy();
  const before = stepParams().current;
  await act(async () => {
    jest.advanceTimersByTime(8000);
  });
  expect(stepParams().current).toBe(before);
  expect(mockSlots.readiness.reload).toHaveBeenCalledTimes(2);
  expect(screen.queryByTestId("brain-clone-pause")).toBeNull();
  expect(allText()).not.toMatch(/\d\s*%/);
  expect(allText()).not.toMatch(/percent/i);
});

test("a stalled in-flight status shows the delayed state with a working Check now", async () => {
  seed("validating_evidence");
  await renderWatch();
  expect(screen.queryByTestId("brain-clone-delayed")).toBeNull();
  await act(async () => {
    jest.advanceTimersByTime(STALL_OBSERVATION_MS);
  });
  expect(screen.getByTestId("brain-clone-delayed")).toBeTruthy();
  const polls = mockSlots.readiness.reload.mock.calls.length;
  fireEvent.press(screen.getByTestId("brain-clone-check-now"));
  expect(mockSlots.readiness.reload.mock.calls.length).toBe(polls + 1);
  expect(allText()).not.toMatch(/\d\s*%/);
});

test("failure is a recovery state, never success", async () => {
  seed("failed");
  await renderWatch();
  expect(screen.getByTestId("brain-clone-failed")).toBeTruthy();
  expect(screen.queryByText(/personalizedDistinct/)).toBeNull();
  expect(screen.queryByText(/approveProfile/)).toBeNull();
});

test("review state offers approval and calls the approve API", async () => {
  const decision = {
    revision, decision: "approved", consentGiven: true, raiAcknowledged: true,
    consentVersion: "brain-review-consent-v1", raiVersion: "brain-review-rai-v1",
  };
  mockApprove.mockResolvedValue({
    status: "success", data: { ...decision, id: "receipt-1", learnerId: "learner-mira", version: 3 },
  });
  seed("review_required");
  await renderWatch();
  fireEvent.press(screen.getByTestId("brain-clone-skip"));
  const approve = screen.getByText(/mobile\.pages\.brainCloneWatch\.approveProfile/);
  fireEvent.press(approve);
  expect(mockApprove).not.toHaveBeenCalled();
  const checks = screen.getAllByRole("checkbox");
  fireEvent.press(checks[0]);
  fireEvent.press(checks[1]);
  await act(async () => {
    fireEvent.press(approve);
  });
  expect(mockApprove).toHaveBeenCalledWith("learner-mira", decision);
  expect(mockSlots.brain.reload).not.toHaveBeenCalled();
  expect(allText()).not.toMatch(/\d\s*%/);
});
