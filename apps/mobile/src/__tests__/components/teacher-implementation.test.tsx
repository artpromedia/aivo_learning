/**
 * Native TeacherImplementation RNTL component tests:
 *   1. Active + scheduled version on inbox cards and learner detail header
 *      (planStatus, versionNumber, effectiveStart, contentHash8), lapsed never
 *      labeled active, and scheduled_only state.
 *   2. scheduledAccommodations rendered alongside current accommodations with
 *      a clear "What changed" comparison (added, updated, removed).
 *   3. appliesFromScheduledVersion duties labeled in inbox, AcknowledgeBar
 *      (allowing early acknowledgment), and BlockerForm.
 *   4. 403 / revoked access renders PermissionDenied revoked state.
 *   5. Unverified authority / offline gates acknowledgment & blocker submission
 *      and foreground AppState "active" revalidates automatically.
 */
import * as React from "react";
import { AppState } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

let mockAuthorityUnverified = false;
let mockRouteIntent: { screen: string; canonicalPath: string; receivedAt: string; params: Record<string, string> } | null = null;
const mockSetDetail = jest.fn();

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    scenario: "populated",
    authorityUnverified: mockAuthorityUnverified,
    setDetail: mockSetDetail,
  }),
  useRouteIntent: (screenName: string) =>
    mockRouteIntent && mockRouteIntent.screen === screenName ? mockRouteIntent : null,
}));

const mockGetInbox = jest.fn();
const mockGetLearner = jest.fn();
const mockAck = jest.fn();
const mockCreateObs = jest.fn();
const mockRaiseBlocker = jest.fn();

jest.mock("@mobile/lib/api/iepCanonical", () => ({
  getTeacherImplementation: (...a: unknown[]) => mockGetInbox(...a),
  getTeacherImplementationLearner: (...a: unknown[]) => mockGetLearner(...a),
  acknowledgeResponsibility: (...a: unknown[]) => mockAck(...a),
  createObservation: (...a: unknown[]) => mockCreateObs(...a),
  raiseImplementationBlocker: (...a: unknown[]) => mockRaiseBlocker(...a),
  isCanonicalNotEnabled: (err?: { code?: string }) => err?.code === "IEP_CANONICAL_NOT_ENABLED",
}));

import { TeacherImplementation } from "@mobile/screens/TeacherImplementation";
import { LocaleProvider } from "@mobile/i18n";

const ok = (data: unknown) => Promise.resolve({ status: "success", data });
const err = (code: string, message = code) =>
  Promise.resolve({ status: "error", error: { code, message, ref: "AIVO-TEST" } });

const ACTIVE_VERSION = {
  id: "v-3",
  versionNumber: 3,
  effectiveStart: "2026-01-10T00:00:00.000Z",
  effectiveEnd: "2026-12-31T00:00:00.000Z",
  activatedAt: "2026-01-10T00:00:00.000Z",
  contentHash8: "a1b2c3d4",
};

const SCHEDULED_VERSION = {
  id: "v-4",
  versionNumber: 4,
  effectiveStart: "2027-01-05T00:00:00.000Z",
  effectiveEnd: null,
  activatedAt: "2026-11-15T00:00:00.000Z",
  contentHash8: "e5f60718",
};

const INBOX_DATA = {
  generatedAt: "2026-11-20T12:00:00.000Z",
  rosterLearnerCount: 3,
  learners: [
    {
      learnerId: "l-1",
      learnerName: "Maya Lin",
      planId: "p-1",
      planStatus: "in_force",
      activeVersion: ACTIVE_VERSION,
      scheduledVersion: SCHEDULED_VERSION,
      caseManager: { personId: "cm-1", name: "Dana Ortiz" },
      upcomingMeeting: null,
      accommodationCount: 2,
      responsibilities: [
        {
          id: "resp-cur",
          versionId: "v-3",
          appliesFromScheduledVersion: false,
          subjectKind: "accommodation",
          subjectId: "acc-1",
          subjectSummary: "Extended time (1.5x)",
          classContext: "Period 2 Math",
          state: "acknowledged",
          acknowledgedAt: "2026-01-12T10:00:00.000Z",
          effectiveStart: ACTIVE_VERSION.effectiveStart,
          effectiveEnd: ACTIVE_VERSION.effectiveEnd,
          assignedAt: "2026-01-10T10:00:00.000Z",
          revision: 1,
        },
        {
          id: "resp-sched",
          versionId: "v-4",
          appliesFromScheduledVersion: true,
          subjectKind: "accommodation",
          subjectId: "acc-new",
          subjectSummary: "Graphic organizer for essays",
          classContext: "Period 2 Math",
          state: "pending_ack",
          acknowledgedAt: null,
          effectiveStart: SCHEDULED_VERSION.effectiveStart,
          effectiveEnd: null,
          assignedAt: "2026-11-16T09:00:00.000Z",
          revision: 1,
        },
      ],
      pendingAcknowledgmentCount: 1,
      assignedMeasureCount: 0,
      openBlockers: [],
    },
    {
      learnerId: "l-lapsed",
      learnerName: "Devon Cruz",
      planId: "p-2",
      planStatus: "lapsed",
      activeVersion: { ...ACTIVE_VERSION, id: "v-2", versionNumber: 2, effectiveEnd: "2026-10-01T00:00:00.000Z", contentHash8: "99887766" },
      scheduledVersion: null,
      caseManager: null,
      upcomingMeeting: null,
      accommodationCount: 1,
      responsibilities: [],
      pendingAcknowledgmentCount: 0,
      assignedMeasureCount: 0,
      openBlockers: [],
    },
  ],
};

const LEARNER_DETAIL = {
  generatedAt: "2026-11-20T12:00:00.000Z",
  learnerId: "l-1",
  learnerName: "Maya Lin",
  state: "active",
  planId: "p-1",
  planStatus: "in_force",
  activeVersion: ACTIVE_VERSION,
  scheduledVersion: SCHEDULED_VERSION,
  caseManager: { personId: "cm-1", name: "Dana Ortiz" },
  upcomingMeeting: null,
  accommodations: [
    {
      id: "acc-1",
      versionId: "v-3",
      name: "Extended time",
      description: "1.5x time on quizzes and tests.",
      contexts: ["quizzes"],
      frequency: "Every quiz",
      settings: ["classroom"],
      responsibilityId: "resp-cur",
      responsibilityState: "acknowledged",
      acknowledgedAt: "2026-01-12T10:00:00.000Z",
    },
    {
      id: "acc-old",
      versionId: "v-3",
      name: "Preferential seating",
      description: "Front row near board.",
      contexts: ["instruction"],
      frequency: "Daily",
      settings: ["classroom"],
      responsibilityId: null,
      responsibilityState: null,
      acknowledgedAt: null,
    },
  ],
  scheduledAccommodations: [
    {
      id: "acc-1-v4",
      versionId: "v-4",
      name: "Extended time",
      description: "2x time on quizzes and unit assessments.",
      contexts: ["quizzes", "tests"],
      frequency: "Every assessment",
      settings: ["classroom", "testing"],
      responsibilityId: "resp-cur",
      responsibilityState: "acknowledged",
      acknowledgedAt: "2026-01-12T10:00:00.000Z",
    },
    {
      id: "acc-new",
      versionId: "v-4",
      name: "Graphic organizer",
      description: "Provide structured graphic organizer for written responses.",
      contexts: ["writing"],
      frequency: "Weekly",
      settings: ["classroom"],
      responsibilityId: "resp-sched",
      responsibilityState: "pending_ack",
      acknowledgedAt: null,
    },
  ],
  responsibilities: INBOX_DATA.learners[0].responsibilities,
  measures: [],
  blockers: [],
};

beforeEach(() => {
  mockAuthorityUnverified = false;
  mockRouteIntent = null;
  for (const m of [mockSetDetail, mockGetInbox, mockGetLearner, mockAck, mockCreateObs, mockRaiseBlocker]) {
    m.mockReset();
  }
});

describe("TeacherImplementation mobile parity", () => {
  it("renders planStatus (in_force + lapsed never labeled active), scheduledVersion, and upcoming duty markers in inbox", async () => {
    mockGetInbox.mockReturnValue(ok(INBOX_DATA));
    render(<TeacherImplementation />);

    expect(await screen.findByText("Maya Lin")).toBeTruthy();
    expect(screen.getByTestId("inbox-plan-status-l-1")).toHaveTextContent("In force");
    expect(screen.getByTestId("inbox-scheduled-l-1")).toHaveTextContent(/Upcoming Version 4/);
    expect(screen.getByTestId("inbox-scheduled-l-1")).toHaveTextContent(/e5f60718/);
    expect(screen.getByTestId("inbox-upcoming-duty-l-1")).toHaveTextContent(/upcoming Version 4 duty/i);

    // Lapsed plan is explicitly labeled lapsed, never "active since".
    expect(screen.getByTestId("inbox-plan-status-l-lapsed")).toHaveTextContent("Plan lapsed");
    expect(screen.getByText(/Plan lapsed · Version 2 ended/)).toBeTruthy();
  });

  // The mobileAccessAndIep overlay now ships translated in every locale, so a
  // Spanish session renders the Spanish plural — the per-key English fallback
  // for genuinely missing keys stays covered by the i18n-resolve node tests.
  it("formats plural upcoming duties from the locale's own mobile copy", async () => {
    const learner = INBOX_DATA.learners[0];
    const upcoming = learner.responsibilities[1];
    mockGetInbox.mockReturnValue(ok({
      ...INBOX_DATA,
      learners: [{
        ...learner,
        responsibilities: [...learner.responsibilities, { ...upcoming, id: "resp-sched-2" }],
        pendingAcknowledgmentCount: 2,
      }],
    }));
    render(<LocaleProvider initialLocale="es"><TeacherImplementation /></LocaleProvider>);

    expect(await screen.findByTestId("inbox-upcoming-duty-l-1")).toHaveTextContent(/Incluye 2 responsabilidades de la próxima versión 4/);
  });

  it("renders scheduled version header, scheduledAccommodations What changed diff, and allows early ack of appliesFromScheduledVersion duties", async () => {
    mockRouteIntent = {
      screen: "implementation",
      canonicalPath: "/teacher/implementation/l-1",
      receivedAt: "2026-11-20T12:00:00.000Z",
      params: { learnerId: "l-1" },
    };
    mockGetLearner.mockReturnValue(ok(LEARNER_DETAIL));
    mockAck.mockReturnValue(
      ok({
        responsibility: { ...INBOX_DATA.learners[0].responsibilities[1], state: "acknowledged", acknowledgedAt: "2026-11-20T12:05:00.000Z", personId: "t-1" },
        idempotent: false,
        receipt: {
          id: "rcpt-99887766",
          actorId: "t-1",
          authorityBasis: "roster",
          policyVersion: "1",
          at: "2026-11-20T12:05:00.000Z",
          acknowledgedAt: "2026-11-20T12:05:00.000Z",
          statement: "Receipt recorded.",
        },
      }),
    );

    render(<TeacherImplementation />);

    expect(await screen.findByTestId("teacher-impl-plan-status")).toHaveTextContent("In force");
    expect(screen.getByTestId("teacher-impl-scheduled-version")).toHaveTextContent(/Upcoming Version 4/);
    expect(screen.getByTestId("teacher-impl-scheduled-version")).toHaveTextContent(/e5f60718/);

    // What changed comparison: 1 added (Graphic organizer), 1 updated (Extended time), 1 removed (Preferential seating)
    const whatChanged = screen.getByTestId("teacher-impl-what-changed");
    expect(whatChanged).toHaveTextContent(/What changed/);
    expect(whatChanged).toHaveTextContent(/1 added · 1 updated · 1 removed/);
    expect(screen.getByTestId("scheduled-acc-removed-acc-old")).toHaveTextContent(/Preferential seating/);
    expect(screen.getByTestId("scheduled-acc-acc-1-v4")).toHaveTextContent(/Updated/);
    expect(screen.getByTestId("scheduled-acc-acc-new")).toHaveTextContent(/Added/);

    // Upcoming duty labeled in AcknowledgeBar and early ack calls acknowledgeResponsibility
    expect(screen.getByTestId("teacher-impl-ack-upcoming-note")).toHaveTextContent(/early acknowledgment/i);
    expect(screen.getByTestId("ack-item-resp-sched")).toHaveTextContent(/\[Upcoming scheduled version\]/);
    fireEvent.press(screen.getByTestId("teacher-impl-ack-submit"));
    await waitFor(() => expect(mockAck).toHaveBeenCalledWith("resp-sched"));
    expect(await screen.findByText(/rcpt-998/)).toBeTruthy();

    // Upcoming duty is also labeled clearly in BlockerForm
    fireEvent.press(screen.getByTestId("teacher-impl-blocker-open"));
    expect(await screen.findByText("Graphic organizer for essays (Upcoming)")).toBeTruthy();
  });

  it("renders scheduled_only learner view without falsely claiming an active plan", async () => {
    mockRouteIntent = {
      screen: "implementation",
      canonicalPath: "/teacher/implementation/l-sched",
      receivedAt: "2026-11-20T12:00:00.000Z",
      params: { learnerId: "l-sched" },
    };
    mockGetLearner.mockReturnValue(
      ok({
        ...LEARNER_DETAIL,
        learnerId: "l-sched",
        state: "no_active_version",
        planStatus: "scheduled_only",
        activeVersion: null,
        accommodations: [],
      }),
    );

    render(<TeacherImplementation />);
    expect(await screen.findByTestId("teacher-impl-plan-status")).toHaveTextContent("Scheduled only");
    expect(screen.getByTestId("teacher-impl-scheduled-only-note")).toHaveTextContent(/No version currently in force/);
    expect(screen.getByTestId("teacher-impl-scheduled-version")).toHaveTextContent(/Upcoming Version 4/);
  });

  it("renders PermissionDenied revoked state on 403 / IEP_CAPABILITY_REQUIRED", async () => {
    mockRouteIntent = {
      screen: "implementation",
      canonicalPath: "/teacher/implementation/l-revoked",
      receivedAt: "2026-11-20T12:00:00.000Z",
      params: { learnerId: "l-revoked" },
    };
    mockGetLearner.mockReturnValue(err("IEP_CAPABILITY_REQUIRED", "Access revoked"));

    render(<TeacherImplementation />);
    expect(await screen.findByText("You no longer have access to this learner's plan")).toBeTruthy();
    expect(screen.queryByTestId("teacher-impl-ack-bar")).toBeNull();
  });

  it("blocks acknowledgment and blocker submission when authorityUnverified is true and revalidates on AppState active", async () => {
    mockAuthorityUnverified = true;
    mockRouteIntent = {
      screen: "implementation",
      canonicalPath: "/teacher/implementation/l-1",
      receivedAt: "2026-11-20T12:00:00.000Z",
      params: { learnerId: "l-1" },
    };
    mockGetLearner.mockReturnValue(ok(LEARNER_DETAIL));

    let appStateHandler: ((state: string) => void) | null = null;
    const spy = jest.spyOn(AppState, "addEventListener").mockImplementation((_type, handler) => {
      appStateHandler = handler as (state: string) => void;
      return { remove: jest.fn() };
    });

    try {
      render(<TeacherImplementation />);
      expect(await screen.findByTestId("teacher-impl-authority-unverified")).toBeTruthy();
      const ackBtn = screen.getByTestId("teacher-impl-ack-submit");
      expect(ackBtn.props.accessibilityState?.disabled).toBe(true);
      fireEvent.press(ackBtn);
      expect(mockAck).not.toHaveBeenCalled();

      fireEvent.press(screen.getByTestId("teacher-impl-blocker-open"));
      const blockerSubmit = await screen.findByTestId("teacher-impl-blocker-submit");
      expect(blockerSubmit.props.accessibilityState?.disabled).toBe(true);
      fireEvent.press(blockerSubmit);
      expect(mockRaiseBlocker).not.toHaveBeenCalled();

      // Returning to foreground revalidates the active canonical learner view
      const callsBefore = mockGetLearner.mock.calls.length;
      expect(appStateHandler).not.toBeNull();
      await act(async () => {
        appStateHandler!("active");
      });
      await waitFor(() => expect(mockGetLearner.mock.calls.length).toBeGreaterThan(callsBefore));
    } finally {
      spy.mockRestore();
    }
  });
});
