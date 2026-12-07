import * as React from "react";
import { StyleSheet } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

/**
 * D5 native regulation hub (boards 3b/3c/3f) rendering contracts:
 *
 *   1. The hub renders the SHARED registry's tools (same module as web),
 *      filtered by the D0 resolution's age band and mode: nine for a known
 *      standard g68 learner, grounding dropped for prek2, the reduced six
 *      for safe_unknown, and the two essentials in every case.
 *   2. Breathing is in and out ONLY: no hold phase anywhere, no countdown,
 *      no automatic stop.
 *   3. The return footer is never disabled and never counts down;
 *      regulation_return carries only a closed duration bucket.
 *   4. Get-my-adult renders EXACTLY what happened: a non-2xx answer is
 *      queued, in those words, and is never dressed up as sent.
 *   5. The I-need board (3f): eight cells at >=84px, a word on every cell,
 *      and the red adult cell messages immediately with no second gate.
 */

const mockSetScreen = jest.fn();
const mockGoBack = jest.fn(() => true);
let mockIntent: { query: Record<string, string | undefined> } | null = null;

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    setScreen: mockSetScreen,
    goBack: mockGoBack,
    scenario: "populated",
    currentUser: { userId: "l-1", role: "learner" },
    role: "learner",
  }),
  useRouteIntent: () => mockIntent,
  useSessionUserId: () => "l-1",
}));

jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

// In-memory SecureStore so the presentation-envelope cache is per-test.
jest.mock("@mobile/lib/secureStorage", () => {
  const map = new Map<string, string>();
  return {
    __storeMap: map,
    secureKeyValueStore: {
      getItem: async (key: string) => map.get(key) ?? null,
      setItem: async (key: string, value: string) => {
        map.set(key, value);
      },
      removeItem: async (key: string) => {
        map.delete(key);
      },
    },
  };
});

let mockLearnerResult: () => Promise<unknown>;

jest.mock("@/lib/api", () => ({
  getLearner: jest.fn(() => mockLearnerResult()),
  logBreak: jest.fn(async () => ({ status: "success", data: { logged: true } })),
}));

jest.mock("@/lib/learner-analytics", () => {
  const actual = jest.requireActual("@/lib/learner-analytics");
  return { ...actual, trackLearnerEvent: jest.fn() };
});

const mockNotify = jest.fn();
jest.mock("@/lib/api/learner-notify", () => {
  const actual = jest.requireActual("@/lib/api/learner-notify");
  return {
    ...actual,
    notifyMyAdult: (input: unknown) => mockNotify(input),
    flushAdultNotifyQueue: jest.fn(async () => ({ sent: 0, kept: 0, dropped: 0 })),
    pendingAdultNotifies: jest.fn(() => []),
  };
});

import { Calm } from "@mobile/screens/Calm";
import { _resetPresentationResolutionState } from "@mobile/presentationResolution";
import { REGULATION_TOOL_IDS } from "@/components/learner/regulation/registry";
import { DURATION_BUCKETS, trackLearnerEvent } from "@/lib/learner-analytics";
import * as api from "@/lib/api";

const storeMap = (jest.requireMock("@mobile/lib/secureStorage") as { __storeMap: Map<string, string> })
  .__storeMap;

const WAIT = { timeout: 4000 };

const okLearner = (gradeBand: string) =>
  Promise.resolve({
    status: "success" as const,
    data: {
      id: "l-1", firstName: "Jay", lastName: "R", age: 9, gradeBand, functioningLevel: 1,
      status: "active", streakDays: 0, hasIep: false, guardianIds: [],
    },
  });
const failed = () =>
  Promise.resolve({ status: "error" as const, error: { code: "SVC_503", message: "down", ref: "AIVO-503" } });

const minHeightOf = (testID: string): number => {
  const style = StyleSheet.flatten(screen.getByTestId(testID).props.style) as { minHeight?: number };
  return style.minHeight ?? 0;
};

beforeEach(() => {
  jest.clearAllMocks();
  storeMap.clear();
  _resetPresentationResolutionState();
  mockIntent = null;
  mockLearnerResult = () => okLearner("6-8");
  mockNotify.mockResolvedValue({ delivery: "sent", requestId: "n-1", pending: 0, offline: false });
});

afterEach(() => {
  jest.useRealTimers();
});

test("known g68 standard learner: all nine registry tools, in board order, on >=110px cards", async () => {
  render(<Calm />);
  await act(async () => {});
  await waitFor(() => expect(screen.getByTestId("calm-tool-grounding")).toBeTruthy(), WAIT);
  for (const id of REGULATION_TOOL_IDS) {
    expect(screen.getByTestId(`calm-tool-${id}`)).toBeTruthy();
    expect(minHeightOf(`calm-tool-${id}`)).toBeGreaterThanOrEqual(110);
  }
  // calm_opened fires once, with the closed "unknown" referrer when no
  // surface handed one over.
  expect(trackLearnerEvent).toHaveBeenCalledWith("calm_opened", { from: "unknown" });
});

test("prek2 drops the listing tool (grounding) and keeps both essentials", async () => {
  mockLearnerResult = () => okLearner("K-2");
  render(<Calm />);
  await act(async () => {});
  await waitFor(() => expect(screen.queryByTestId("calm-tool-grounding")).toBeNull(), WAIT);
  expect(screen.getByTestId("calm-tool-breathe")).toBeTruthy();
  expect(screen.getByTestId("calm-tool-aac_need")).toBeTruthy();
  expect(screen.getByTestId("calm-tool-get_my_adult")).toBeTruthy();
});

test("safe_unknown (failed read, no cache) offers the reduced six, essentials included", async () => {
  mockLearnerResult = failed;
  render(<Calm />);
  await act(async () => {});
  await waitFor(() => expect(screen.queryByTestId("calm-tool-stretch")).toBeNull(), WAIT);
  for (const id of ["breathe", "quiet_timer", "move", "low_stim", "aac_need", "get_my_adult"]) {
    expect(screen.getByTestId(`calm-tool-${id}`)).toBeTruthy();
  }
  for (const id of ["grounding", "stretch", "calm_audio"]) {
    expect(screen.queryByTestId(`calm-tool-${id}`)).toBeNull();
  }
});

test("breathe is in and out ONLY: no hold, no countdown, no automatic stop", async () => {
  jest.useFakeTimers();
  mockIntent = { query: { tool: "breathe" } };
  render(<Calm />);
  await act(async () => {});

  expect(screen.getByTestId("calm-breathe")).toBeTruthy();
  expect(screen.getByText("Breathe in")).toBeTruthy();
  await act(async () => {
    jest.advanceTimersByTime(4000);
  });
  expect(screen.getByText("And out")).toBeTruthy();
  await act(async () => {
    jest.advanceTimersByTime(4000);
  });
  expect(screen.getByText("Breathe in")).toBeTruthy();

  // Two more minutes: still breathing, never stopped, never counted.
  await act(async () => {
    jest.advanceTimersByTime(120_000);
  });
  expect(screen.getByTestId("breathe-phrase")).toBeTruthy();
  expect(screen.queryByText(/hold/i)).toBeNull();
  expect(screen.queryByText(/\d+\s*(s\b|sec|second)/i)).toBeNull();
  // The whole screen carries no countdown and no hold vocabulary at all.
  expect(screen.queryByText(/count/i)).toBeNull();
});

test("the return footer is never disabled and regulation_return carries a closed bucket", async () => {
  render(<Calm />);
  await waitFor(() => expect(screen.getByTestId("calm-return-cta")).toBeTruthy(), WAIT);
  const cta = screen.getByTestId("calm-return-cta");
  expect(cta.props.accessibilityState?.disabled).not.toBe(true);
  fireEvent.press(cta);
  const call = (trackLearnerEvent as jest.Mock).mock.calls.find(([name]) => name === "regulation_return");
  expect(call).toBeTruthy();
  expect(Object.keys(call![1])).toEqual(["bucket"]);
  expect(DURATION_BUCKETS).toContain(call![1].bucket);
  expect(mockSetScreen).toHaveBeenCalledWith("home");
});

test("low-stim: the chip swaps the page ground and only the ON edge counts as a pick", async () => {
  render(<Calm />);
  await waitFor(() => expect(screen.getByTestId("calm-lowstim-chip")).toBeTruthy(), WAIT);
  expect(screen.getByTestId("calm-hub-root")).toBeTruthy();
  fireEvent.press(screen.getByTestId("calm-lowstim-chip"));
  expect(screen.getByTestId("calm-hub-root-lowstim")).toBeTruthy();
  fireEvent.press(screen.getByTestId("calm-lowstim-chip"));
  expect(screen.getByTestId("calm-hub-root")).toBeTruthy();
  const picks = (trackLearnerEvent as jest.Mock).mock.calls.filter(
    ([name, props]) => name === "regulation_selected" && (props as { tool?: string }).tool === "low_stim",
  );
  expect(picks).toHaveLength(1);
});

test("get my adult: a non-2xx answer is queued, in those words, never 'sent'", async () => {
  mockNotify.mockResolvedValue({ delivery: "queued", requestId: null, pending: 1, offline: false });
  mockIntent = { query: { tool: "get_my_adult" } };
  render(<Calm />);
  await waitFor(() => expect(screen.getByTestId("get-my-adult-button")).toBeTruthy(), WAIT);

  fireEvent.press(screen.getByTestId("get-my-adult-button"));
  await waitFor(
    () => expect(screen.getByText("This has not sent yet. It will keep trying.")).toBeTruthy(),
    WAIT,
  );
  expect(screen.getByText("Nobody has seen it yet. If you need someone now, tell a grown-up near you.")).toBeTruthy();
  expect(screen.queryByText("Your adult has the message.")).toBeNull();

  // The control is never disabled: a second press really tries again.
  fireEvent.press(screen.getByTestId("get-my-adult-button"));
  await waitFor(() => expect(mockNotify).toHaveBeenCalledTimes(2), WAIT);
});

test("I-need board (3f): eight >=84px cells with words; the red adult cell sends once, immediately, no second gate", async () => {
  mockNotify.mockResolvedValue({
    delivery: "sent",
    requestId: "n-9",
    deliveredTo: [{ role: "teacher", name: "Ms. Alvarez" }],
    pending: 0,
    offline: false,
  });
  mockIntent = { query: { tool: "aac_need" } };
  render(<Calm />);
  await waitFor(() => expect(screen.getByTestId("calm-aac-board")).toBeTruthy(), WAIT);

  const NEEDS = ["a_break", "help", "bathroom", "water", "quiet", "feel_bad", "feel_sick", "get_my_adult", "im_okay"];
  for (const id of NEEDS) {
    expect(screen.getByTestId(`calm-need-${id}`)).toBeTruthy();
    expect(minHeightOf(`calm-need-${id}`)).toBeGreaterThanOrEqual(84);
  }
  // Words, never emoji alone.
  expect(screen.getByText("A break")).toBeTruthy();
  expect(screen.getByText("I feel sick")).toBeTruthy();
  expect(screen.getByText("Get my adult")).toBeTruthy();

  // Board 3f: pressing the red cell IS the ask. One press, one send, and the
  // real delivery state renders underneath, with no confirmation step.
  fireEvent.press(screen.getByTestId("calm-need-get_my_adult"));
  await waitFor(() => expect(mockNotify).toHaveBeenCalledTimes(1), WAIT);
  expect(mockNotify).toHaveBeenCalledWith({ learnerId: "l-1", reason: "get_my_adult" });
  await waitFor(() => expect(screen.getByText("Your adult has the message.")).toBeTruthy(), WAIT);
  expect(screen.getByTestId("get-my-adult-delivered-to").props.children).toContain(
    "We told Ms. Alvarez (your teacher).",
  );

  // AG4 / AG15: a_break, quiet, feel_bad, and feel_sick send their AdultAlert reasons and show who was told.
  for (const [needId, reason] of [
    ["a_break", "break"],
    ["quiet", "quiet"],
    ["feel_bad", "i_feel_bad"],
    ["feel_sick", "feel_sick"],
  ] as const) {
    fireEvent.press(screen.getByTestId(`calm-need-${needId}`));
    await waitFor(
      () => expect(mockNotify).toHaveBeenCalledWith({ learnerId: "l-1", reason }),
      WAIT,
    );
    await waitFor(
      () =>
        expect(screen.getByTestId("calm-aac-alert-status").props.children).toContain(
          "We told Ms. Alvarez (your teacher).",
        ),
      WAIT,
    );
  }

  // A non-adult cell only speaks to the room and claims nothing was sent.
  const callsBeforeWater = mockNotify.mock.calls.length;
  fireEvent.press(screen.getByTestId("calm-need-water"));
  expect(mockNotify).toHaveBeenCalledTimes(callsBeforeWater);
  expect(screen.getByTestId("calm-aac-chosen")).toBeTruthy();
});

test("calm_opened carries the closed surface vocabulary and collapses unknown referrers", async () => {
  mockIntent = { query: { from: "lesson" } };
  render(<Calm />);
  await waitFor(
    () => expect(trackLearnerEvent).toHaveBeenCalledWith("calm_opened", { from: "lesson" }),
    WAIT,
  );
  (trackLearnerEvent as jest.Mock).mockClear();
  mockIntent = { query: { from: "definitely-not-a-surface" } };
  render(<Calm />);
  await waitFor(
    () => expect(trackLearnerEvent).toHaveBeenCalledWith("calm_opened", { from: "unknown" }),
    WAIT,
  );
});

test("breathe close keeps the existing engagement wiring (api.logBreak, best-effort)", async () => {
  mockIntent = { query: { tool: "breathe" } };
  jest.useFakeTimers();
  render(<Calm />);
  await act(async () => {});
  await act(async () => {
    jest.advanceTimersByTime(8000);
  });
  fireEvent.press(screen.getByTestId("calm-tool-done"));
  await act(async () => {});
  expect(api.logBreak).toHaveBeenCalledWith("l-1", "breathing", expect.any(Number));
});

test("RT-54: opened from a lesson, Calm offers Back to my lesson as well as Return home", async () => {
  mockIntent = { query: { from: "lesson" } };
  render(<Calm />);
  await waitFor(() => expect(screen.getByTestId("calm-back-to-lesson")).toBeTruthy(), WAIT);
  expect(screen.getByTestId("calm-return-cta")).toBeTruthy();
  fireEvent.press(screen.getByTestId("calm-back-to-lesson"));
  expect(mockGoBack).toHaveBeenCalledTimes(1);
  expect(mockSetScreen).not.toHaveBeenCalledWith("home");
});

test("RT-54: opened from anywhere else, there is no lesson button", async () => {
  render(<Calm />);
  await waitFor(() => expect(screen.getByTestId("calm-return-cta")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("calm-back-to-lesson")).toBeNull();
});
