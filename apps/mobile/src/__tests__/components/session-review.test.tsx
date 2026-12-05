/**
 * Per-session lesson review (web /parent/learners/[learnerId]/sessions/
 * [sessionId] parity; Design: AIVO Parent Educator Review spec §1).
 *
 * The point of this screen is that the sessionId is REAL context, not a
 * decorative parity row, so the acceptance here pins:
 *   • the read is issued for the sessionId carried by the RouteIntent — a
 *     different link fetches a different session;
 *   • the payload renders honestly (tutor + lesson, date, minutes, hints,
 *     breaks, stars, the in-session estimate, observations, supports, next step) and
 *     absent optional fields render NOTHING;
 *   • a 404 and a summary belonging to another learner both end on the honest
 *     not-found recovery — never a stand-in session;
 *   • nothing on a parent-facing surface names a provider or a model.
 */
import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

const mockGetSummary = jest.fn();
const mockGetAdaptiveSummary = jest.fn();
jest.mock("@/lib/api/adaptive-learning", () => ({ getSessionAdaptiveSummary: (...args: unknown[]) => mockGetAdaptiveSummary(...args) }));
jest.mock("@/lib/api/lesson-shell", () => ({
  getLessonShellSummary: (...args: unknown[]) => mockGetSummary(...args),
}));

const mockNavigate = jest.fn();
const mockGoBack = jest.fn(() => true);
const mockRoute: {
  intent: { screen: string; params: Record<string, string>; learnerContext: string | null } | null;
} = { intent: null };

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    scenario: "populated",
    role: "parent",
    screen: "session-review",
    navigate: mockNavigate,
    goBack: mockGoBack,
    canGoBack: true,
  }),
  useRouteIntent: (screenId: string) =>
    mockRoute.intent && mockRoute.intent.screen === screenId ? mockRoute.intent : null,
}));

import { SessionReview } from "@mobile/screens/SessionReview";
import { LearnerSessionReview } from "@mobile/screens/LearnerSessionReview";

const LEARNER_ID = "l-ada";

function summaryFixture(over: Record<string, unknown> = {}) {
  return {
    learnerId: LEARNER_ID,
    learner: "Ada",
    tutorSlug: "nova",
    tutorName: "Nova",
    subject: "Math",
    lesson: "Comparing fractions",
    skillCode: "4.NF.2",
    completed: true,
    date: "2026-08-01T15:00:00.000Z",
    mins: 18,
    hintsUsed: 3,
    breaks: 1,
    stars: 4,
    masteryFrom: 41.4,
    masteryTo: 62.6,
    confidence: { start: "unsure", end: "steady" },
    flagsUsed: ["Used fraction bars", "Asked for another way once"],
    supportsActive: ["Read aloud", "Extra time"],
    nextUp: "Equivalent fractions with unlike denominators",
    homeworkTie: null,
    ...over,
  };
}

const ok = (data: unknown) => Promise.resolve({ status: "success" as const, data });
const fail = (code: string) =>
  Promise.resolve({ status: "error" as const, error: { code, message: code } });

function intentFor(sessionId: string, learnerId: string = LEARNER_ID) {
  return {
    screen: "session-review",
    params: { learnerId, sessionId },
    learnerContext: learnerId,
  };
}

function learnerIntentFor(sessionId: string) {
  return {
    screen: "learner-session-review",
    params: { sessionId },
    learnerContext: null,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetAdaptiveSummary.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNCONFIGURED" } });
  mockRoute.intent = intentFor("s-42");
});

describe("SessionReview", () => {
  it("mounts the adult explainer only after the requested learner matches the summary", async () => {
    mockGetSummary.mockResolvedValue({ status: "success", data: { sessionId: "s-42", summary: summaryFixture() } });
    mockGetAdaptiveSummary.mockResolvedValue({ status: "success", data: { sessionId: "s-42", contract: null } });
    render(<SessionReview />);
    expect(await screen.findByTestId("lesson-evidence-explainer-native")).toBeTruthy();
    expect(mockGetAdaptiveSummary).toHaveBeenCalledWith(LEARNER_ID, "s-42");
  });
  it("reads the session named by the route intent — a different link reads a different session", async () => {
    mockGetSummary.mockImplementation(() => ok({ sessionId: "s-42", summary: summaryFixture(), createdAt: "2026-08-01T15:30:00.000Z" }));
    const first = render(<SessionReview />);
    await waitFor(() => expect(mockGetSummary).toHaveBeenCalledWith("s-42"));
    first.unmount();

    mockRoute.intent = intentFor("s-99");
    render(<SessionReview />);
    await waitFor(() => expect(mockGetSummary).toHaveBeenCalledWith("s-99"));
  });

  it("renders the payload honestly — tutor, lesson, stats, in-session estimate, observations, supports, next step", async () => {
    mockGetSummary.mockImplementation(() =>
      ok({
        sessionId: "s-42",
        summary: summaryFixture({ independent: { solo: 3, supported: 1 } }),
        createdAt: "2026-08-01T15:30:00.000Z",
      }),
    );
    render(<SessionReview />);

    await waitFor(() => expect(screen.getByText("Ada finished “Comparing fractions” with Nova")).toBeTruthy());
    expect(screen.getByText("Lesson completed")).toBeTruthy();
    expect(screen.getByText("The session was finished.")).toBeTruthy();
    // Stat values come from the payload, never a placeholder.
    expect(screen.getByText("18")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.getByText("Hints")).toBeTruthy();
    expect(screen.getByText("Scaffolds not reported")).toBeTruthy();
    expect(screen.getByText("Supports: 3 hints; scaffolds not reported")).toBeTruthy();
    expect(screen.getByText("1")).toBeTruthy();
    expect(screen.getByText("4")).toBeTruthy();
    // In-session estimate numbers are rounded from the real payload.
    expect(screen.getByText("In-session estimate")).toBeTruthy();
    expect(screen.getByText("41% → 63%")).toBeTruthy();
    expect(screen.getByText("Not verified mastery — later review and independent checks decide that.")).toBeTruthy();
    expect(screen.getByText("Independent 3 · With support 1")).toBeTruthy();
    expect(screen.queryByText("Skill mastery")).toBeNull();
    expect(screen.getByText("•  Used fraction bars")).toBeTruthy();
    expect(screen.getByText("•  Asked for another way once")).toBeTruthy();
    expect(screen.getByText("Supports active: Read aloud · Extra time")).toBeTruthy();
    expect(screen.getByText("Equivalent fractions with unlike denominators")).toBeTruthy();
    // homeworkTie is null and the explainer was never offered — neither
    // section is invented.
    expect(screen.queryByText("Homework connection")).toBeNull();
    expect(screen.queryByText("Preview offered")).toBeNull();
  });

  it("renders itemized scaffolds with their counts", async () => {
    mockGetSummary.mockImplementation(() =>
      ok({
        sessionId: "s-42",
        summary: summaryFixture({
          scaffoldsUsed: [{ name: "hint", count: 2 }, { name: "worked_example", count: 1 }],
        }),
        createdAt: "2026-08-01T15:30:00.000Z",
      }),
    );
    render(<SessionReview />);

    await waitFor(() => expect(screen.getByText("Scaffolds: hint × 2 · worked_example × 1")).toBeTruthy());
    expect(screen.getByText("Supports: 6")).toBeTruthy();
  });

  it("AG7 (I1): renders a scored Studio summary cleanly with no empty Next step card and honest provenance", async () => {
    mockGetSummary.mockImplementation(() =>
      ok({
        sessionId: "s-studio-1",
        summary: {
          ...summaryFixture({
            lesson: "Fractions on a number line",
            skillCode: "u.math.ccss.4-nf-a-1",
            mins: 9,
            hintsUsed: 1,
            breaks: 0,
            stars: 4,
            masteryFrom: 45,
            masteryTo: 68,
            confidence: {},
            flagsUsed: [],
            supportsActive: [],
            nextUp: "",
            homeworkTie: null,
            scored: true,
            independent: { solo: 3, supported: 1 },
            attempted: 4,
          }),
          lessonSurface: "lesson_studio",
          contentSource: "generated",
          generationMode: "llm_test_bridge",
        },
        createdAt: "2026-12-05T02:00:00.000Z",
      }),
    );
    const view = render(<SessionReview />);

    await waitFor(() => expect(screen.getByText("Ada finished “Fractions on a number line” with Nova")).toBeTruthy());
    expect(screen.getByText("Attempted steps: 4")).toBeTruthy();
    expect(screen.getByText("Independent 3 · With support 1")).toBeTruthy();
    expect(screen.getByText("45% → 68%")).toBeTruthy();
    expect(screen.getByTestId("session-review-source-label")).toBeTruthy();
    expect(screen.getByText("AI generated & safety checked")).toBeTruthy();
    // Studio emits nextUp: "", empty flagsUsed/supportsActive/confidence, and no explainer — none are invented.
    expect(screen.queryByText("Next step")).toBeNull();
    expect(screen.queryByText("What Nova noticed")).toBeNull();
    expect(screen.queryByText(/Supports active:/)).toBeNull();
    expect(screen.queryByText(/Confidence:/)).toBeNull();
    expect(screen.queryByText("Homework connection")).toBeNull();
    expect(screen.queryByTestId("session-review-unscored")).toBeNull();
    const rendered = JSON.stringify(view.toJSON()).toLowerCase();
    for (const forbidden of ["openai", "anthropic", "claude", "gpt", "gemini"]) {
      expect(rendered).not.toContain(forbidden);
    }
  });

  it("AG7 (I1): renders an unscored Studio summary honestly without an independent split or Next step card", async () => {
    mockGetSummary.mockImplementation(() =>
      ok({
        sessionId: "s-studio-2",
        summary: {
          ...summaryFixture({
            lesson: "Fraction exploration",
            skillCode: "obj-uuid-1",
            mins: 6,
            hintsUsed: 0,
            breaks: 0,
            stars: 0,
            masteryFrom: 45,
            masteryTo: 45,
            confidence: {},
            flagsUsed: [],
            supportsActive: [],
            nextUp: "",
            homeworkTie: null,
            scored: false,
            attempted: 2,
          }),
          lessonSurface: "lesson_studio",
        },
        createdAt: "2026-12-05T02:10:00.000Z",
      }),
    );
    render(<SessionReview />);

    await waitFor(() => expect(screen.getByText("Ada finished “Fraction exploration” with Nova")).toBeTruthy());
    expect(screen.getByTestId("session-review-unscored")).toBeTruthy();
    expect(screen.getByText("No scored work was recorded.")).toBeTruthy();
    expect(screen.queryByText(/Independent \d+ · With support/)).toBeNull();
    expect(screen.queryByText("Next step")).toBeNull();
    expect(screen.queryByTestId("session-review-source-label")).toBeNull();
  });

  it("an unfinished session says so instead of claiming completion", async () => {
    mockGetSummary.mockImplementation(() =>
      ok({ sessionId: "s-42", summary: summaryFixture({ completed: false }), createdAt: "2026-08-01T15:30:00.000Z" }),
    );
    render(<SessionReview />);
    await waitFor(() => expect(screen.getByText("Lesson not finished")).toBeTruthy());
    expect(screen.getByText("The session was started, not finished.")).toBeTruthy();
    expect(screen.queryByText("Lesson completed")).toBeNull();
  });

  it("a 404 from the server ends on the not-found recovery, never a stand-in session", async () => {
    mockGetSummary.mockImplementation(() => fail("SVC_404"));
    render(<SessionReview />);
    await waitFor(() => expect(screen.getByText("We couldn't find this session")).toBeTruthy());
    expect(screen.getByTestId("recovery-not-found")).toBeTruthy();
  });

  it("a summary belonging to ANOTHER learner is refused, not rendered", async () => {
    mockGetSummary.mockImplementation(() =>
      ok({ sessionId: "s-42", summary: summaryFixture({ learnerId: "l-someone-else", learner: "Bo" }), createdAt: "2026-08-01T15:30:00.000Z" }),
    );
    render(<SessionReview />);
    await waitFor(() => expect(screen.getByTestId("recovery-not-found")).toBeTruthy());
    expect(screen.queryByText("Ada finished “Comparing fractions” with Nova")).toBeNull();
    expect(screen.queryByText(/Bo/)).toBeNull();
  });

  it("a link with no sessionId never fetches and lands on the not-found recovery", async () => {
    mockRoute.intent = { screen: "session-review", params: { learnerId: LEARNER_ID }, learnerContext: LEARNER_ID };
    render(<SessionReview />);
    await waitFor(() => expect(screen.getByTestId("recovery-not-found")).toBeTruthy());
    expect(mockGetSummary).not.toHaveBeenCalled();
  });

  it("names no provider or model anywhere on this parent-facing surface", async () => {
    mockGetSummary.mockImplementation(() =>
      ok({
        sessionId: "s-42",
        summary: summaryFixture({ explainerOffered: true, explainerOutcome: "skipped", homeworkTie: "Tonight's fractions worksheet" }),
        createdAt: "2026-08-01T15:30:00.000Z",
      }),
    );
    const view = render(<SessionReview />);
    await waitFor(() => expect(screen.getByText("Preview skipped")).toBeTruthy());
    const rendered = JSON.stringify(view.toJSON());
    for (const forbidden of ["OpenAI", "GPT", "Anthropic", "Claude", "Gemini", "Llama", "Mistral", "Bedrock", "Azure", "model:"]) {
      expect(rendered.toLowerCase()).not.toContain(forbidden.toLowerCase());
    }
  });

  it("renders only safe stats and a scored split on learner review", async () => {
    mockRoute.intent = learnerIntentFor("s-42");
    mockGetSummary.mockImplementation(() =>
      ok({
        sessionId: "s-42",
        summary: summaryFixture({ scored: true, independent: { solo: 3, supported: 1 } }),
        skillProgress: [{ skillId: "math-fractions", subject: "math", label: "Compare fractions", state: "reviewed" }],
        createdAt: "2026-08-01T15:30:00.000Z",
      }),
    );
    render(<LearnerSessionReview />);

    await waitFor(() => expect(screen.getByTestId("learner-session-review-root")).toBeTruthy());
    expect(screen.getByText("Comparing fractions")).toBeTruthy();
    expect(screen.getByText("4")).toBeTruthy();
    expect(screen.getByText("18")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.getByText("3 of 4 answered on your own")).toBeTruthy();
    expect(screen.getByText("Compare fractions")).toBeTruthy();
    expect(screen.getByText("Reviewed")).toBeTruthy();
    expect(screen.queryByText("Demonstrated")).toBeNull();
    expect(screen.queryByText("41% → 63%")).toBeNull();
    expect(screen.queryByText("Ada finished “Comparing fractions” with Nova")).toBeNull();
    expect(screen.getByTestId("learner-session-review-back")).toBeTruthy();
  });

  it("shows the unscored explanation only for an explicitly unscored learner session", async () => {
    mockRoute.intent = learnerIntentFor("s-42");
    mockGetSummary.mockImplementation(() =>
      ok({
        sessionId: "s-42",
        summary: summaryFixture({ scored: false, independent: { solo: 3, supported: 1 } }),
        createdAt: "2026-08-01T15:30:00.000Z",
      }),
    );
    render(<LearnerSessionReview />);

    await waitFor(() => expect(screen.getByTestId("complete-unscored")).toBeTruthy());
    expect(screen.getByText("◌ Not scored")).toBeTruthy();
    expect(screen.getByText("This activity isn't scored, so it doesn't change what you practice next.")).toBeTruthy();
    expect(screen.queryByText("3 of 4 answered on your own")).toBeNull();
  });

  it("makes neither scoring claim for legacy learner summaries", async () => {
    mockRoute.intent = learnerIntentFor("s-42");
    mockGetSummary.mockImplementation(() =>
      ok({ sessionId: "s-42", summary: summaryFixture(), createdAt: "2026-08-01T15:30:00.000Z" }),
    );
    render(<LearnerSessionReview />);

    await waitFor(() => expect(screen.getByTestId("learner-session-review-root")).toBeTruthy());
    expect(screen.queryByTestId("complete-unscored")).toBeNull();
    expect(screen.queryByText(/answered on your own/)).toBeNull();
  });

  it("shows not-found for a learner session 404 without leaking summary fields", async () => {
    mockRoute.intent = learnerIntentFor("s-42");
    mockGetSummary.mockImplementation(() => fail("SVC_404"));
    render(<LearnerSessionReview />);

    await waitFor(() => expect(screen.getByTestId("recovery-not-found")).toBeTruthy());
    expect(screen.queryByText("Comparing fractions")).toBeNull();
  });

  it("shows a not-yours recovery for a learner session 403 without data", async () => {
    mockRoute.intent = learnerIntentFor("s-42");
    mockGetSummary.mockImplementation(() => fail("SVC_403"));
    render(<LearnerSessionReview />);

    await waitFor(() => expect(screen.getByTestId("recovery-forbidden")).toBeTruthy());
    expect(screen.getByText("This lesson isn't yours")).toBeTruthy();
    expect(screen.queryByText("Comparing fractions")).toBeNull();
  });

  it("allows retry after a learner session network failure", async () => {
    mockRoute.intent = learnerIntentFor("s-42");
    mockGetSummary.mockImplementationOnce(() => fail("NETWORK"));
    const view = render(<LearnerSessionReview />);

    await waitFor(() => expect(screen.getByTestId("recovery-upstream-unavailable")).toBeTruthy());
    mockGetSummary.mockImplementation(() =>
      ok({ sessionId: "s-42", summary: summaryFixture(), createdAt: "2026-08-01T15:30:00.000Z" }),
    );
    fireEvent.press(screen.getByTestId("learner-session-review-retry"));
    await waitFor(() => expect(screen.getByTestId("learner-session-review-root")).toBeTruthy());
    expect(mockGetSummary).toHaveBeenCalledWith("s-42");
    view.unmount();
  });
});
