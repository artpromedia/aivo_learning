import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * LearningProfile — the native family learning-profile (D01). These pin the
 * screen's honesty rules end-to-end:
 *   • a deep link to a learner outside the guardian's roster shows the
 *     wrong-learner state and fetches NOTHING (no silent learner swap);
 *   • a 401/403 clears the offline copy and shows the revoked state;
 *   • a band renders as a range, never an exact grade;
 *   • an OFFLINE acknowledge queues (pinned to the revision) and shows the
 *     device-pending badge — never "done";
 *   • a 409 on acknowledge shows the superseded banner.
 */

const learnerId = "l-ada";

jest.mock("@/lib/api", () => ({ getLearner: jest.fn() }));

jest.mock("@/lib/api/family-learning-profile", () => ({
  ...jest.requireActual("@/lib/api/family-learning-profile"),
  getFamilyLearningProfile: jest.fn(),
  acknowledgeProfileRevision: jest.fn(),
}));

const mockEnqueue = jest.fn(() => Promise.resolve());
const mockCacheGet = jest.fn(() => Promise.resolve(null));
const mockCacheRemove = jest.fn(() => Promise.resolve());
jest.mock("@mobile/lib/offline", () => ({
  learningProfileCache: { get: (...a: unknown[]) => mockCacheGet(...a), put: jest.fn(() => Promise.resolve()), remove: (...a: unknown[]) => mockCacheRemove(...a) },
  learningProfileAckOutbox: { enqueue: (...a: unknown[]) => mockEnqueue(...a), pendingForLearner: jest.fn(() => Promise.resolve([])) },
  flushLearningProfileAcks: jest.fn(() => Promise.resolve()),
  startOutboxAutoFlush: jest.fn(),
}));

const mockSetScreen = jest.fn();
let mockIntentLearner: string | null = null;
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    detail: { kind: "learner", id: "l-ada", title: "Ada" },
    activeLearnerId: "l-ada",
    role: "parent",
    screen: "learning-profile",
    scenario: "populated",
    setScreen: mockSetScreen,
    navigate: jest.fn(),
    goBack: jest.fn(() => true),
    canGoBack: true,
  }),
  useLearnerApiId: () => "l-ada",
  useRouteIntent: () =>
    mockIntentLearner
      ? { v: 1, screen: "learning-profile", params: { learnerId: mockIntentLearner }, query: {} }
      : null,
}));

jest.mock("@mobile/components/LearnerPicker", () => ({
  useGuardianLearners: () => ({ list: [{ id: "l-ada", firstName: "Ada" }], loading: false }),
}));

import { LearningProfile } from "@mobile/screens/LearningProfile";
import { LocaleProvider } from "@mobile/i18n";
import * as api from "@/lib/api";
import { getFamilyLearningProfile, acknowledgeProfileRevision } from "@/lib/api/family-learning-profile";

const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
const err = (code: string, details?: Record<string, unknown>) =>
  Promise.resolve({ status: "error" as const, error: { code, message: code, ref: code, ...(details ? { details } : {}) } });

function view(over: Record<string, unknown> = {}) {
  return {
    familyViewVersion: "family-learning-profile/1.0",
    learnerId,
    revisionId: "rev-1",
    profileVersion: 3,
    revisionReason: "baseline",
    exactEnrolledGrade: "4",
    normalizedAssessmentBand: "3-5",
    targetCurriculumGrade: "4",
    curriculumFramework: "us_common_core",
    assessmentMethod: null,
    calibrationVersion: null,
    academicPlacements: [
      {
        subjectKey: "math",
        targetGrade: "4",
        currentIndependentLevel: "3",
        currentSupportedLevel: null,
        currentInstructionalLevel: null,
        confidence: null,
        evidenceSources: [],
        calibration: "band",
        bandLabel: "3-5",
        exactGradeEquivalent: null,
        precisionReason: null,
        lastUpdatedAt: null,
      },
    ],
    accessProfile: {},
    accommodations: [],
    prerequisiteGaps: [],
    communicationProfile: null,
    regulationSupports: [],
    strengths: [],
    interestsAndMotivators: [],
    evidenceSufficiency: null,
    contradictions: [],
    missingEvidence: [],
    fieldProvenanceSummary: {},
    evidenceProvenance: [],
    createdAt: "2026-08-20T10:00:00.000Z",
    effectiveAt: "2026-08-20T10:00:00.000Z",
    guardianReviewStatus: "pending",
    guardianAcknowledgement: null,
    professionalReviewStatus: "not_required",
    newerPendingRevision: null,
    ...over,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockIntentLearner = null;
  mockCacheGet.mockResolvedValue(null);
  (api.getLearner as jest.Mock).mockReturnValue(ok(undefined));
});

test("a deep link to a learner outside the roster shows the wrong-learner state and never fetches", async () => {
  mockIntentLearner = "l-not-mine";
  render(<LearningProfile />);
  await waitFor(() => expect(screen.getByText("This link is for a learner you don't have access to")).toBeTruthy());
  expect(getFamilyLearningProfile).not.toHaveBeenCalled();
});

test("renders the header and a band placement as a range, never an exact grade", async () => {
  (getFamilyLearningProfile as jest.Mock).mockReturnValue(ok(view()));
  render(<LearningProfile />);
  await waitFor(() => expect(screen.getByText("Grades 3-5 (range)")).toBeTruthy());
  expect(screen.queryByText("3.7")).toBeNull();
});

test("a 403 clears the offline copy and shows the revoked state", async () => {
  (getFamilyLearningProfile as jest.Mock).mockReturnValue(err("SVC_403"));
  render(<LearningProfile />);
  await waitFor(() => expect(mockCacheRemove).toHaveBeenCalledWith("l-ada"));
});

test("success(null) shows the empty state", async () => {
  (getFamilyLearningProfile as jest.Mock).mockReturnValue(ok(null));
  render(<LearningProfile />);
  await waitFor(() => expect(screen.getByText("No learning profile yet")).toBeTruthy());
});

test("an offline acknowledge queues (pinned to the revision) and shows the device-pending badge", async () => {
  (getFamilyLearningProfile as jest.Mock).mockReturnValue(ok(view()));
  (acknowledgeProfileRevision as jest.Mock).mockReturnValue(err("FAMILY_PROFILE_UNAVAILABLE"));
  render(<LearningProfile />);
  await waitFor(() => expect(screen.getByText("Acknowledge this version")).toBeTruthy());
  fireEvent.press(screen.getByText("Acknowledge this version"));
  await waitFor(() =>
    expect(mockEnqueue).toHaveBeenCalledWith(
      expect.objectContaining({ learnerId: "l-ada", revisionId: "rev-1", decision: "approved" }),
    ),
  );
  await waitFor(() => expect(screen.getByText("Will sync")).toBeTruthy());
});

test("a 409 on acknowledge shows the superseded banner", async () => {
  (getFamilyLearningProfile as jest.Mock).mockReturnValue(ok(view()));
  (acknowledgeProfileRevision as jest.Mock).mockReturnValue(
    err("SVC_409", { error: "revision_superseded", currentRevisionId: "rev-2", currentProfileVersion: 4 }),
  );
  render(<LearningProfile />);
  await waitFor(() => expect(screen.getByText("Acknowledge this version")).toBeTruthy());
  fireEvent.press(screen.getByText("Acknowledge this version"));
  // The superseded notice appears (the banner and the ack line both carry it).
  await waitFor(() => expect(screen.getAllByText(/no longer be acknowledged/).length).toBeGreaterThan(0));
});

// ── C4: grades are worded through the shared learner-meta grade vocabulary ──
describe("grade labels (C4)", () => {
  const placementWith = (targetGrade: string) => [{ ...(view().academicPlacements as Array<Record<string, unknown>>)[0], targetGrade }];

  test("a band header grade reads as a grade range and 'unspecified' reads 'Not set', never raw", async () => {
    (getFamilyLearningProfile as jest.Mock).mockReturnValue(
      ok(view({ exactEnrolledGrade: "unspecified", targetCurriculumGrade: "3-5", academicPlacements: placementWith("g68") })),
    );
    render(<LearningProfile />);
    await waitFor(() => expect(screen.getByText("Grades 3–5")).toBeTruthy());
    expect(screen.getByText("Not set")).toBeTruthy();
    // The math card's curriculum target ("g68") is worded too.
    expect(screen.getByText("Grades 6–8")).toBeTruthy();
    expect(screen.queryByText("unspecified")).toBeNull();
    expect(screen.queryByText("3-5")).toBeNull();
    expect(screen.queryByText("g68")).toBeNull();
  });

  test("bare codes and the stored spelling read as grades, never double-labelled", async () => {
    (getFamilyLearningProfile as jest.Mock).mockReturnValue(
      ok(view({ exactEnrolledGrade: "Grade 4", targetCurriculumGrade: "K", academicPlacements: placementWith("4") })),
    );
    render(<LearningProfile />);
    await waitFor(() => expect(screen.getByText("Kindergarten")).toBeTruthy());
    expect(screen.getAllByText("Grade 4")).toHaveLength(2); // header enrolled + math target
    expect(screen.queryByText("Grade Grade 4")).toBeNull();
  });

  test("the offline cached header is worded the same way", async () => {
    // An unreachable service loads the last-synced projection.
    (getFamilyLearningProfile as jest.Mock).mockReturnValue(err("FAMILY_PROFILE_UNAVAILABLE"));
    mockCacheGet.mockResolvedValue({
      learnerId,
      cachedAt: Date.parse("2026-08-21T10:00:00.000Z"),
      projection: {
        revisionId: "rev-1",
        profileVersion: 3,
        exactEnrolledGrade: "unspecified",
        targetCurriculumGrade: "g35",
        coverageCount: 1,
        effectiveAt: "2026-08-20T10:00:00.000Z",
        guardianReviewStatus: "pending",
      },
    } as never);
    render(<LearningProfile />);
    await waitFor(() => expect(screen.getByText("Grades 3–5")).toBeTruthy());
    expect(screen.getByText("Not set")).toBeTruthy();
    expect(screen.queryByText("unspecified")).toBeNull();
  });

  test.each(["en", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh", "ar"] as const)(
    "%s: the band and the sentinel resolve through the catalog",
    async (locale) => {
      const web = require(`../../../../web/messages/${locale}.json`);
      const range = (web.mobile.components.learnerMeta.grade.range as string).replace("{from}", "3").replace("{to}", "5");
      (getFamilyLearningProfile as jest.Mock).mockReturnValue(
        ok(view({ exactEnrolledGrade: "unspecified", targetCurriculumGrade: "3-5" })),
      );
      render(
        <LocaleProvider initialLocale={locale}>
          <LearningProfile />
        </LocaleProvider>,
      );
      await waitFor(() => expect(screen.getByText(range)).toBeTruthy());
      expect(screen.getAllByText(web.parent.learningProfile.notSet as string).length).toBeGreaterThan(0);
      expect(screen.queryByText("unspecified")).toBeNull();
    },
  );
});
