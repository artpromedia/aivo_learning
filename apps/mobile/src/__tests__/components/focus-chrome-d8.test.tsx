import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

/**
 * D8 native focus chrome (board 3g) rendering contracts:
 *
 *   1. All eight learner-facing states render their own chip word from the
 *      SERVER's learnerFocus reading, with the engaged label named by the
 *      verified SCOPE ("Focus on, this tab only": scope truth, never a
 *      device-lock claim).
 *   2. Minutes appear only while protection genuinely runs (engaged/break/reconnecting).
 *   3. A tab-scope session produces no device-lock language in any state,
 *      chip and details sheet included.
 *   4. Emergency help is present and never disabled in every state AND when
 *      the focus read failed outright; a failed read says "we could not
 *      check", never "focus is off".
 *   5. A queued adult message is never called sent.
 *   6. The degraded/recovery banners draw from the shared state tokens and
 *      render the server's evidence only.
 *   7. Legacy fallback: with no learnerFocus block the capability chip from
 *      the on-device machine still renders (older servers stay truthful).
 */

let mockSnapshot: { state: string; session: { localDeadline: number } | null } = {
  state: "idle",
  session: null,
};
let mockLastBlocked: { at: number; target: string } | null = null;
let mockScanning = false;

jest.mock("@mobile/focus/FocusDeviceAgentProvider", () => ({
  useFocusSession: () => ({ snapshot: mockSnapshot }),
  useFocusAgent: () => ({ lastBlocked: mockLastBlocked }),
}));

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => ({
    scanning: mockScanning,
    audioFirst: false,
    scanDelayMs: 1200,
    aacInputMethod: mockScanning ? "switch_2" : "touch",
    dwellMs: 0,
  }),
}));

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: "learner",
    currentUser: { userId: "l-1", role: "learner" },
  }),
}));

let mockFocusResult: () => Promise<unknown>;
jest.mock("@/lib/api", () => ({
  getLearnerActiveFocusSession: jest.fn(() => mockFocusResult()),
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
    deviceOffline: jest.fn(() => false),
  };
});

import {
  FocusBlockedCard,
  FocusDegradedBanner,
  FocusStatusChip,
  _resetNativeFocusReadForTests,
} from "@mobile/components/FocusSessionChrome";
import { SwitchScanProvider } from "@mobile/components/SwitchScan";
import { LEARNER_FOCUS_STATES, type LearnerFocusState } from "@mobile/focusLearnerView";
import { trackLearnerEvent } from "@/lib/learner-analytics";

const WAIT = { timeout: 4000 };
const mins = (n: number) => new Date(Date.now() + n * 60_000).toISOString();

const ENDED = new Set(["released", "offline_expiry", "adult_release", "completed"]);

function payload(state: LearnerFocusState, overrides: Record<string, unknown> = {}) {
  return Promise.resolve({
    status: "success" as const,
    data: {
      active: null,
      learnerFocus: {
        state,
        scope: "tab",
        engagedAt: mins(-10),
        expiresAt: mins(20),
        releasedBy: null,
        degradedReason: null,
        settledAt: ENDED.has(state) ? mins(-1) : null,
        ...overrides,
      },
    },
  });
}

/** The chip label each state wears, verbatim from the shared catalog. */
const EXPECTED_LABEL: Record<LearnerFocusState, string> = {
  engaged: "Focus on, this tab only",
  break: "On a break",
  released: "Released",
  degraded: "Focus paused",
  recovery_required: "Adult needed",
  quarantine: "Quarantined",
  offline_expiry: "Focus expiring",
  release_requested: "A grown-up asked to end focus",
  adult_release: "Adult release",
  completed: "Lesson finished",
  reconnecting: "Checking Focus…",
};

/** Collect every rendered string in the tree. */
function renderedText(json: unknown): string {
  if (json == null) return "";
  if (typeof json === "string") return json;
  if (Array.isArray(json)) return json.map(renderedText).join(" ");
  const node = json as { children?: unknown };
  return renderedText(node.children ?? null);
}

beforeEach(() => {
  jest.clearAllMocks();
  _resetNativeFocusReadForTests();
  mockSnapshot = { state: "idle", session: null };
  mockLastBlocked = null;
  mockScanning = false;
  mockFocusResult = () => payload("engaged");
  mockNotify.mockResolvedValue({ delivery: "sent", requestId: "n-1", pending: 0, offline: false });
});

test.each(LEARNER_FOCUS_STATES)("state %s renders its own chip word, scope-truthfully", async (state) => {
  mockFocusResult = () => payload(state);
  render(<FocusStatusChip />);
  await waitFor(() => expect(screen.getByTestId("focus-status-chip")).toBeTruthy(), WAIT);
  expect(screen.getByText(EXPECTED_LABEL[state])).toBeTruthy();
  // Minutes only while protection genuinely runs.
  if (state === "engaged" || state === "break" || state === "reconnecting") {
    expect(screen.getByText(/min left/)).toBeTruthy();
  } else {
    expect(screen.queryByText(/min left/)).toBeNull();
  }
});

test("a tab-scope session renders no device-lock language in any state, sheet included", async () => {
  for (const state of LEARNER_FOCUS_STATES) {
    _resetNativeFocusReadForTests();
    mockFocusResult = () => payload(state);
    const view = render(<FocusStatusChip />);
    await waitFor(() => expect(screen.getByTestId("focus-status-chip")).toBeTruthy(), WAIT);
    fireEvent.press(screen.getByTestId("focus-status-chip"));
    await waitFor(() => expect(screen.getByTestId("focus-details-sheet")).toBeTruthy(), WAIT);
    const text = renderedText(view.toJSON());
    expect(text).not.toMatch(/lock/i);
    expect(text).not.toMatch(/whole device|entire device/i);
    view.unmount();
  }
});

test("emergency help is present and never disabled in every state", async () => {
  for (const state of LEARNER_FOCUS_STATES) {
    _resetNativeFocusReadForTests();
    mockFocusResult = () => payload(state);
    const view = render(<FocusStatusChip />);
    await waitFor(() => expect(screen.getByTestId("focus-status-chip")).toBeTruthy(), WAIT);
    fireEvent.press(screen.getByTestId("focus-status-chip"));
    const button = await screen.findByTestId("emergency-assist-button", {}, WAIT);
    expect(button.props.accessibilityState?.disabled).not.toBe(true);
    view.unmount();
  }
});

test("read failure: 'we could not check focus', never 'focus is off', and emergency still reachable", async () => {
  mockFocusResult = () =>
    Promise.resolve({ status: "error" as const, error: { code: "SVC_503", message: "down", ref: "x" } });
  const view = render(<FocusStatusChip />);
  await waitFor(() => expect(screen.getByTestId("focus-status-chip-unknown")).toBeTruthy(), WAIT);
  expect(screen.getByText("We could not check focus")).toBeTruthy();
  expect(renderedText(view.toJSON())).not.toMatch(/focus is off/i);

  fireEvent.press(screen.getByTestId("focus-status-chip-unknown"));
  await waitFor(() => expect(screen.getByTestId("focus-state-unknown")).toBeTruthy(), WAIT);
  const button = screen.getByTestId("emergency-assist-button");
  expect(button.props.accessibilityState?.disabled).not.toBe(true);

  // The ask is recorded BEFORE any network outcome, through the durable
  // learner-analytics queue, and the send goes through the one notify client.
  fireEvent.press(button);
  expect(trackLearnerEvent).toHaveBeenCalledWith(
    "emergency_assist_used",
    expect.objectContaining({ state: "online" }),
  );
  await waitFor(() => expect(mockNotify).toHaveBeenCalledWith({ learnerId: "l-1", reason: "get_my_adult" }), WAIT);
});

test("a queued emergency message is never called sent", async () => {
  mockNotify.mockResolvedValue({ delivery: "queued", requestId: null, pending: 1, offline: false });
  mockFocusResult = () => payload("engaged");
  const view = render(<FocusStatusChip />);
  await waitFor(() => expect(screen.getByTestId("focus-status-chip")).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("focus-status-chip"));
  const button = await screen.findByTestId("emergency-assist-button", {}, WAIT);
  fireEvent.press(button);
  await waitFor(() => expect(screen.getByText("This has not sent yet. Nobody has seen it.")).toBeTruthy(), WAIT);
  expect(renderedText(view.toJSON())).not.toContain("Your adult has the message.");
  // Still enabled: the retry word is a real retry.
  expect(screen.getByText("Try again")).toBeTruthy();
});

test("degraded banner: shared degraded tokens + the server's evidenced reason only", async () => {
  mockFocusResult = () => payload("degraded", { degradedReason: "capability_downgraded" });
  render(
    <>
      <FocusStatusChip />
      <FocusDegradedBanner />
    </>,
  );
  const banner = await screen.findByTestId("focus-banner-degraded", {}, WAIT);
  expect(banner).toBeTruthy();
  expect(
    screen.getByText("Focus is paused, this device turned protection off. Your work is safe."),
  ).toBeTruthy();
  expect(screen.getByText("This device turned part of the protection off.")).toBeTruthy();
});

test("degraded banner renders NO reason line when the server evidenced none", async () => {
  mockFocusResult = () => payload("degraded");
  render(
    <>
      <FocusStatusChip />
      <FocusDegradedBanner />
    </>,
  );
  await screen.findByTestId("focus-banner-degraded", {}, WAIT);
  expect(screen.queryByText("This device turned part of the protection off.")).toBeNull();
  expect(screen.queryByText("This device did not confirm it could hold focus.")).toBeNull();
});

test("recovery banner: recovery tokens + the adult-can-restart line", async () => {
  mockFocusResult = () => payload("recovery_required");
  render(
    <>
      <FocusStatusChip />
      <FocusDegradedBanner />
    </>,
  );
  const banner = await screen.findByTestId("focus-banner-recovery", {}, WAIT);
  expect(banner).toBeTruthy();
  expect(screen.getByText("An adult needs to start focus again")).toBeTruthy();
  expect(screen.getByText("An adult can start focus again from their Aivo app.")).toBeTruthy();
});

test("unknown state vocabulary from a newer backend renders nothing (no guessed claim)", async () => {
  mockFocusResult = () => payload("engaged", { state: "hyperfocus" });
  const view = render(<FocusStatusChip />);
  await act(async () => {});
  await waitFor(() => expect(screen.queryByTestId("focus-status-chip")).toBeNull(), WAIT);
  expect(view.toJSON()).toBeNull();
});

test("legacy fallback: no learnerFocus block, on-device machine protected -> capability chip", async () => {
  mockFocusResult = () =>
    Promise.resolve({ status: "success" as const, data: { active: null, learnerFocus: null } });
  mockSnapshot = { state: "active", session: { localDeadline: Date.now() + 600_000 } };
  render(<FocusStatusChip />);
  await waitFor(() => expect(screen.getByText("Focus is on 🎯")).toBeTruthy(), WAIT);
  expect(screen.getByText(/min left/)).toBeTruthy();
});

test("ended states age out honestly: a session settled long ago renders no chip", async () => {
  mockFocusResult = () => payload("released", { settledAt: mins(-45) });
  mockSnapshot = { state: "idle", session: null };
  const view = render(<FocusStatusChip />);
  await act(async () => {});
  await waitFor(() => expect(screen.queryByTestId("focus-status-chip")).toBeNull(), WAIT);
  expect(view.toJSON()).toBeNull();
});

test("FocusBlockedCard exposes ScanControlBar and reaches Ask an adult and Keep going via switch scan (F12)", async () => {
  mockScanning = true;
  mockSnapshot = { state: "active", session: { localDeadline: Date.now() + 600_000 } };
  mockLastBlocked = { at: Date.now(), target: "nav-home" };

  render(
    <SwitchScanProvider>
      <FocusBlockedCard />
    </SwitchScanProvider>,
  );

  // The modal must re-host ScanControlBar inline so switch users can operate it.
  const bar = await screen.findByTestId("switch-scan-bar-inline", {}, WAIT);
  expect(bar).toBeTruthy();

  const scanAndSelect = (expectedLabel: string) => {
    for (let i = 0; i < 6; i += 1) {
      const current = screen.getAllByTestId("switch-scan-current");
      if (current.some((node) => node.props.children === expectedLabel)) {
        const selectButtons = screen.getAllByTestId("switch-scan-select");
        fireEvent.press(selectButtons[selectButtons.length - 1]);
        return;
      }
      const nextButtons = screen.getAllByTestId("switch-scan-next");
      fireEvent.press(nextButtons[nextButtons.length - 1]);
    }
    throw new Error(`switch scanner never reached "${expectedLabel}" inside FocusBlockedCard`);
  };

  scanAndSelect("Find a grown-up nearby");
  await waitFor(
    () =>
      expect(
        screen.getByTestId("focus-blocked-hint"),
      ).toBeTruthy(),
    WAIT,
  );

  scanAndSelect("Keep going");
  await waitFor(() => expect(screen.queryByTestId("switch-scan-bar-inline")).toBeNull(), WAIT);
});
