import * as React from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * D6 recognition on native (boards 3d and 3e) + the D4 header de-clinicalizing:
 *
 *   1. The rendered recognition surface carries NO streak vocabulary at all:
 *      no counter, no flame, no "day streak". The streak stays a private
 *      datum adults read elsewhere.
 *   2. Win kinds are age-banded from ONE data source: the 3-5 register gets
 *      the plain-language card words, the 9-12 register the adult words and
 *      the dated list. Raw server strings (the old rarity rendering) never
 *      reach the tree; an unknown evidence key renders no detail line.
 *   3. Quiet mode (served preference) collapses every celebration to a plain
 *      text line: no mark, no animation.
 *   4. The header has NO numbered support-level control any more, and no
 *      fabricated "Jordan": no name means no greeting and no avatar letter.
 *      Maestro's testIDs (learner-menu, learner-menu-sheet, learner-sign-out)
 *      are unchanged, and the new setup link is one tap away.
 */

const mockSetScreen = jest.fn();
const mockLogout = jest.fn(async () => {});

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    screen: "rewards",
    setScreen: mockSetScreen,
    logout: mockLogout,
    scenario: "populated",
    currentUser: { userId: "l-1", role: "learner" },
  }),
  useSessionUserId: () => "l-1",
}));

// In-memory SecureStore so the presentation-resolution envelope cache works.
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

const mockTrack = jest.fn();
jest.mock("@/lib/learner-analytics", () => ({
  trackLearnerEvent: (...args: unknown[]) => mockTrack(...args),
}));

let mockGradeBand = "3-5";
jest.mock("@/lib/api", () => ({
  getLearner: jest.fn(() =>
    Promise.resolve({
      status: "success" as const,
      data: {
        id: "l-1", firstName: "Maya", lastName: "R", age: 9, gradeBand: mockGradeBand,
        functioningLevel: 1, status: "active", streakDays: 3, hasIep: false, guardianIds: [],
      },
    }),
  ),
}));

let mockRecognition: () => Promise<unknown>;
let mockSetQuiet: () => Promise<unknown>;
jest.mock("@/lib/api/learner-recognition", () => {
  const actual = jest.requireActual("@/lib/api/learner-recognition");
  return {
    ...actual,
    getLearnerRecognition: jest.fn(() => mockRecognition()),
    setQuietCelebration: jest.fn(() => mockSetQuiet()),
  };
});

import { Rewards } from "@mobile/screens/Rewards";
import { LearnerHeader } from "@mobile/components/LearnerHeader";
import { _resetPresentationResolutionState } from "@mobile/presentationResolution";

const storeMap = (jest.requireMock("@mobile/lib/secureStorage") as { __storeMap: Map<string, string> })
  .__storeMap;

const WAIT = { timeout: 4000 };
const APP_ROOT = join(__dirname, "..", "..", "..");

const payload = (over: Partial<{ wins: unknown[]; quietMode: boolean }> = {}) =>
  Promise.resolve({
    status: "success" as const,
    data: {
      learnerId: "l-1",
      wins: [
        { kind: "persistence", evidenceKey: "badge_lessons_10", at: "2026-08-25T10:00:00.000Z" },
        { kind: "self_advocacy", evidenceKey: "unmapped_future_key", at: null },
        { kind: "mastery", evidenceKey: "milestone_lesson_completed", at: "2026-08-24T09:00:00.000Z" },
      ],
      quietMode: false,
      ...over,
    },
  });

/** Every string in the rendered tree, joined. */
function renderedText(): string {
  const json = screen.toJSON();
  const out: string[] = [];
  const walk = (node: unknown): void => {
    if (node == null) return;
    if (typeof node === "string") {
      out.push(node);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    const children = (node as { children?: unknown[] }).children;
    if (children) children.forEach(walk);
  };
  walk(json);
  return out.join(" ");
}

beforeEach(() => {
  jest.clearAllMocks();
  storeMap.clear();
  _resetPresentationResolutionState();
  mockGradeBand = "3-5";
  mockRecognition = () => payload();
  mockSetQuiet = () => Promise.resolve({ status: "success" as const, data: { saved: true } });
});

describe("recognition surface (D6)", () => {
  test("3-5 register: card words, no streak vocabulary, no raw server strings", async () => {
    render(<Rewards />);
    await waitFor(() => expect(screen.getByTestId("recognition-list")).toBeTruthy(), WAIT);

    // Title + plain-language kind words (learner.recognition.kind.*).
    expect(screen.getByText("My wins")).toBeTruthy();
    expect(screen.getByText("Stuck with it")).toBeTruthy();
    expect(screen.getByText("Asked for what you need")).toBeTruthy();
    expect(screen.getByText("Learned something new")).toBeTruthy();
    // The adult register's words do not leak into the young register.
    expect(screen.queryByText("Persistence")).toBeNull();

    // Evidence resolves from the catalog; an unknown key renders NOTHING
    // (never the raw server string, the old rarity failure mode).
    expect(screen.getByText("Ten lessons finished")).toBeTruthy();
    expect(screen.queryByText(/unmapped_future_key/)).toBeNull();

    // NO streak vocabulary anywhere in the rendered surface.
    const text = renderedText();
    expect(text).not.toMatch(/streak/i);
    expect(text).not.toMatch(/🔥/);
    // The retired stat wall stays retired: no XP, no coins, no rarity words.
    expect(text).not.toMatch(/\bXP\b|\bcoins?\b|\bcommon\b|\brare\b|\bepic\b|\blegendary\b/i);

    // The privacy promise is on the page.
    expect(screen.getByText("Only you and your adults see this. No rankings, ever.")).toBeTruthy();

    // recognition_viewed fired once, with structural props only.
    await waitFor(() => {
      const call = mockTrack.mock.calls.find((c) => c[0] === "recognition_viewed");
      expect(call).toBeTruthy();
      expect(call![1]).toMatchObject({ state: "ready", count: 3, band: "g35" });
    }, WAIT);
  });

  test("9-12 register: same data, adult words, dated list", async () => {
    mockGradeBand = "9-12";
    render(<Rewards />);
    await waitFor(() => expect(screen.getByTestId("recognition-list")).toBeTruthy(), WAIT);

    expect(screen.getByText("Progress")).toBeTruthy();
    expect(screen.getByText("Persistence")).toBeTruthy();
    expect(screen.getByText("Self-advocacy")).toBeTruthy();
    expect(screen.getByText("Mastery")).toBeTruthy();
    // The young register's phrasing does not render here.
    expect(screen.queryByText("Stuck with it")).toBeNull();
    // Still no streak vocabulary in the adult register.
    expect(renderedText()).not.toMatch(/streak|🔥/i);
  });

  test("empty state is one honest line", async () => {
    mockRecognition = () => payload({ wins: [] });
    render(<Rewards />);
    await waitFor(() => expect(screen.getByTestId("recognition-empty")).toBeTruthy(), WAIT);
    expect(screen.getByText("Wins show up as you learn.")).toBeTruthy();
    expect(screen.queryByTestId("recognition-list")).toBeNull();
    await waitFor(() => {
      const call = mockTrack.mock.calls.find((c) => c[0] === "recognition_viewed");
      expect(call![1]).toMatchObject({ state: "empty", count: 0 });
    }, WAIT);
  });

  test("quiet mode collapses celebration to a plain line (no mark anywhere)", async () => {
    mockRecognition = () => payload({ quietMode: true });
    render(<Rewards />);
    await waitFor(() => expect(screen.getByTestId("recognition-list")).toBeTruthy(), WAIT);
    expect(screen.getByText("Quiet celebrations on")).toBeTruthy();
    expect(renderedText()).not.toMatch(/🎉/);
  });

  test("the quiet toggle is never optimistic: chip moves on the server's success only", async () => {
    render(<Rewards />);
    await waitFor(() => expect(screen.getByTestId("quiet-toggle")).toBeTruthy(), WAIT);
    // Celebrations on: the chip carries the one celebratory mark.
    expect(renderedText()).toMatch(/🎉/);

    fireEvent.press(screen.getByTestId("quiet-toggle"));
    await waitFor(() => expect(screen.getByText("Quiet celebrations are on.")).toBeTruthy(), WAIT);
    expect(screen.getByText("Quiet celebrations on")).toBeTruthy();
    // Quiet now: the mark is gone from the whole surface.
    expect(renderedText()).not.toMatch(/🎉/);
    const call = mockTrack.mock.calls.find((c) => c[0] === "quiet_mode_toggled");
    expect(call![1]).toMatchObject({ state: "on", band: "g35" });
  });

  test("a failed write moves nothing and says so", async () => {
    mockSetQuiet = () =>
      Promise.resolve({ status: "error" as const, error: { code: "SVC_503", message: "down", ref: "AIVO-503" } });
    render(<Rewards />);
    await waitFor(() => expect(screen.getByTestId("quiet-toggle")).toBeTruthy(), WAIT);
    fireEvent.press(screen.getByTestId("quiet-toggle"));
    await waitFor(() => expect(screen.getByText("That did not save. Try again.")).toBeTruthy(), WAIT);
    // The chip has not moved: celebrations are still on.
    expect(screen.getByText(/Celebrations on/)).toBeTruthy();
    expect(mockTrack.mock.calls.find((c) => c[0] === "quiet_mode_toggled")).toBeUndefined();
  });

  test("source: the screen carries no streak stat, no rarity rendering, no engagement reads", () => {
    const src = readFileSync(join(APP_ROOT, "src", "screens", "Rewards.tsx"), "utf8");
    // Identifier-level checks (prose comments may explain WHY these are gone).
    expect(src).not.toMatch(/streakDays|currentStreakDays|dayStreak/);
    expect(src).not.toMatch(/RARITY\b|\.rarity\b/);
    expect(src).not.toMatch(/getEngagementState|getLearnerRewards/);
    // The one read is the shared recognition module, same call shape as web.
    expect(src).toMatch(/\bapi\.getLearnerRecognition\s*\(/);
  });
});

describe("learner header (D4: the clinical dial is gone)", () => {
  test("no numbered support-level control; setup link and Maestro testIDs instead", () => {
    render(<LearnerHeader />);
    fireEvent.press(screen.getByTestId("learner-menu"));

    // Maestro's anchors are stable.
    expect(screen.getByTestId("learner-menu-sheet")).toBeTruthy();
    expect(screen.getByTestId("learner-sign-out")).toBeTruthy();

    // The numbered 1-5 dial is GONE: no numbered buttons, no "Support level"
    // wording anywhere in the sheet.
    for (const n of ["1", "2", "3", "4", "5"]) {
      expect(screen.queryByText(n, { exact: true })).toBeNull();
    }
    expect(screen.queryByText(/SUPPORT LEVEL/i)).toBeNull();
    expect(screen.queryByLabelText(/support level/i)).toBeNull();

    // Nav labels resolve from the shared catalog (mobile.nav.*), not from
    // hardcoded array strings.
    expect(screen.getByText("Homework")).toBeTruthy();
    expect(screen.getByText("Quizzes")).toBeTruthy();
    expect(screen.getByText("Learn")).toBeTruthy();

    // In its place: the plain-language door to My Learning Setup. (Pressing
    // it navigates and closes the sheet, so it goes last.) The wiring wave
    // landed the dedicated screen, so the link opens screen id "setup"
    // (screens/LearnerSetup.tsx), never the adult-shaped Settings surface.
    fireEvent.press(screen.getByTestId("learner-setup-link"));
    expect(mockSetScreen).toHaveBeenCalledWith("setup");
  });

  test("no name means no fabricated person: no greeting, no avatar letter", () => {
    render(<LearnerHeader />);
    expect(screen.queryByText(/Jordan/)).toBeNull();
    expect(screen.queryByText(/Hi .*!/)).toBeNull();
    fireEvent.press(screen.getByTestId("learner-menu"));
    expect(screen.queryByText(/Jordan/)).toBeNull();
  });

  test("a real name renders the greeting", () => {
    render(<LearnerHeader name="Maya" />);
    fireEvent.press(screen.getByTestId("learner-menu"));
    expect(screen.getByText("Hi Maya! 👋")).toBeTruthy();
  });

  test("source: the header carries no level dial and no default name", () => {
    const src = readFileSync(join(APP_ROOT, "src", "components", "LearnerHeader.tsx"), "utf8");
    expect(src).not.toMatch(/supportLevelLabel|supportLevelA11y|setLevel\s*\(/);
    expect(src).not.toMatch(/"Jordan"/);
    // NAV rows carry i18n KEYS, never label strings.
    expect(src).toMatch(/labelKey: "mobile\.nav\.home"/);
  });
});

describe("RT-09: a learner can sign out on a tablet", () => {
  test("the header menu and its sign-out render at tablet width", () => {
    render(<LearnerHeader tablet />);
    fireEvent.press(screen.getByTestId("learner-menu"));
    fireEvent.press(screen.getByTestId("learner-sign-out"));
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });
});
