import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

/**
 * REGRESSION (phase 4 MOBILE — M-01): the mobile assessment must end in an
 * EXPLICIT submission, and the thank-you panel must be the canonical server
 * acknowledgement — never a local invention.
 *
 * The defects pinned here:
 *   1. AssessmentForm called onComplete() straight after the LAST section
 *      PATCH — no review, no attestation, no api.submitAssessment — so the
 *      server still held a DRAFT while mobile showed "shared with the AIVO
 *      team", and baseline readiness never saw the assessment.
 *   2. Local answer state was keyed by BARE question id, so `mode` collided
 *      between communicationMode and deviceInteraction and a saved draft
 *      rehydrated wrong.
 *   3. Baseline start's 409 baseline_prerequisites_incomplete rendered the
 *      generic error card instead of the neutral child-safe waiting state.
 *
 * Rendered-component companion to src/__tests__/assessment-submit-gate.test.ts
 * (the pure/decision-layer + source-contract suite that runs under plain node).
 */

const learnerId = "l-ada";

// Two REAL instrument sections whose question ids collide on purpose — the
// exact pair the defect was reported against. The factory re-implements the
// tiny pure helpers verbatim (jest.mock is hoisted; it must not close over
// imports).
// COPPA ordering: these runs belong to an already-consented learner.

// The generated-discovery shell around Baseline reads the app identity and
// asks the discovery service which pathway serves this learner; this suite
// exercises the legacy runner, so the client reports the legacy pathway.
jest.mock("@mobile/discovery/client", () => ({
  nativeDiscoveryClient: () => ({
    state: async () => ({ status: "legacy" }),
    start: async () => ({ status: "legacy" }),
  }),
}));
jest.mock("@mobile/AppContext", () => ({
  ...jest.requireActual("@mobile/AppContext"),
  useApp: () => ({
    role: "parent",
    currentUser: { userId: "adult-1", tenantId: "tenant-1" },
    setScreen: jest.fn(),
    navigate: jest.fn(),
  }),
}));

jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  getConsentStatus: jest.fn().mockResolvedValue({ status: "success", data: { learnerId: "l", active: true, thirdPartyAi: false } }),
}));
jest.mock("@/lib/assessment/instrument", () => {
  const ASSESSMENT_SECTIONS = [
    { key: "communicationMode", questions: [{ id: "mode", labelKey: "q", helper: "pickClosest", multi: false, icons: false, opts: ["verbal", "aac_device"] }] },
    { key: "deviceInteraction", questions: [{ id: "mode", labelKey: "q", helper: "pickClosest", multi: false, icons: false, opts: ["independent", "eye_gaze"] }] },
  ];
  const answerKey = (sectionKey: string, questionId: string) => `${sectionKey}.${questionId}`;
  const readAnswer = (answers: Record<string, unknown>, sectionKey: string, questionId: string) =>
    answers[answerKey(sectionKey, questionId)] ?? answers[questionId];
  const isQuestionAnswered = (q: { id: string; multi: boolean }, answers: Record<string, unknown>) => {
    const v = answers[q.id];
    return q.multi ? Array.isArray(v) && v.length > 0 : typeof v === "string" && !!v;
  };
  return {
    ASSESSMENT_SECTIONS,
    ASSESSMENT_TOTAL: ASSESSMENT_SECTIONS.length,
    answerKey,
    readAnswer,
    isQuestionAnswered,
  };
});

jest.mock("@mobile/shared", () => {
  const ReactActual = require("react");
  return {
    api: {
      getOrCreateParentAssessment: jest.fn(),
      patchAssessmentSection: jest.fn(),
      submitAssessment: jest.fn(),
      getBaselineReadiness: jest.fn(),
    },
    useResult: (fetcher: () => Promise<unknown>, deps: unknown[] = []) => {
      const [state, setState] = ReactActual.useState({ status: "loading" });
      ReactActual.useEffect(() => {
        let alive = true;
        fetcher().then((r: unknown) => {
          if (alive) setState(r);
        });
        return () => {
          alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, deps);
      return { ...state, reload: () => {} };
    },
  };
});

jest.mock("@mobile/lib/offline", () => ({
  assessmentSubmitOutbox: {
    enqueue: jest.fn(async () => ({})),
    pending: jest.fn(async () => null),
  },
  flushAssessmentSubmits: jest.fn(async () => {}),
}));

// Only the network calls are mocked. The runner's typed classification
// (classifyRunWriteFailure and the code constants) is the real one: a mock
// that dropped it made every start failure throw inside the runner.
// The adult's own obligations (GET /next-action). The receipt reads them
// beside readiness; the default is "none of this adult's own".
jest.mock("@/lib/api/onboarding-projection", () => ({
  ...jest.requireActual("@/lib/api/onboarding-projection"),
  getAdultNextAction: jest.fn(),
}));
jest.mock("@/lib/api/baseline-new", () => ({
  ...jest.requireActual("@/lib/api/baseline-new"),
  startAdaptiveBaseline: jest.fn(),
  respondAdaptiveBaseline: jest.fn(),
  finalizeAdaptiveBaseline: jest.fn(),
}));

import { AssessmentForm } from "@mobile/components/AssessmentForm";
import { Baseline } from "@mobile/screens/Baseline";
import { api } from "@mobile/shared";
import { assessmentSubmitOutbox } from "@mobile/lib/offline";
import * as baselineApi from "@/lib/api/baseline-new";
import * as projectionApi from "@/lib/api/onboarding-projection";

const getMock = api.getOrCreateParentAssessment as unknown as jest.Mock;
const patchMock = api.patchAssessmentSection as unknown as jest.Mock;
const submitMock = api.submitAssessment as unknown as jest.Mock;
const readinessMock = api.getBaselineReadiness as unknown as jest.Mock;
const nextActionMock = projectionApi.getAdultNextAction as unknown as jest.Mock;

/** Contributor-filtered readiness: only the teacher's own (confirmed) row. */
function teacherReadiness(over: Record<string, unknown> = {}) {
  return {
    status: "success",
    data: {
      learnerId,
      requirementSetId: "set-1",
      requirementSetVersion: 1,
      policyHash: "sha256:x",
      canStart: false,
      canFinalize: false,
      status: "waiting_for_required_inputs",
      required: [
        {
          requirementId: "req-t",
          evidenceType: "teacher_assessment",
          scope: "member_specific",
          relationshipId: "rel-t",
          member: { id: "teacher-1", displayName: "T", role: "teacher" },
          relationshipStatus: "accepted",
          assessmentStatus: "completed",
          syncStatus: "canonical_complete",
          completionStatus: "completed",
          dueAt: null,
          waiverAllowed: true,
          source: "parent",
          blockingReason: null,
        },
      ],
      optional: [],
      blockers: [],
      nextActions: [],
      evaluatedAt: "2026-11-06T00:00:00.000Z",
      readinessVersion: "baseline-readiness-2.0",
      ...over,
    },
  };
}
const enqueueMock = assessmentSubmitOutbox.enqueue as unknown as jest.Mock;
const pendingMock = assessmentSubmitOutbox.pending as unknown as jest.Mock;
const startBaselineMock = baselineApi.startAdaptiveBaseline as unknown as jest.Mock;

function arrangeDraft(answers: Record<string, unknown> = {}) {
  readinessMock.mockResolvedValue(teacherReadiness());
  getMock.mockResolvedValue({
    status: "success",
    data: { learnerId, answers, completedSections: [], submitted: false, syncStatus: "draft" },
  });
  patchMock.mockResolvedValue({ status: "success", data: { saved: true } });
}

function renderForm(overrides: { onComplete?: jest.Mock; onSubmitted?: jest.Mock } = {}) {
  const onComplete = overrides.onComplete ?? jest.fn();
  render(
    <SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom: 0, left: 0 }}>
      <AssessmentForm
        learnerId={learnerId}
        learnerName="Ada"
        respondentRole="teacher"
        continueLabel="Go to my dashboard"
        onComplete={onComplete}
        onSubmitted={overrides.onSubmitted}
      />
    </SafeAreaInsetsContext.Provider>,
  );
  return { onComplete };
}

/** Answer section 1, continue, answer section 2, tap the final-section CTA. */
async function playToReview() {
  await waitFor(() => expect(screen.getByText("Speaks in words")).toBeTruthy());
  fireEvent.press(screen.getByText("Speaks in words"));
  fireEvent.press(screen.getByText("Continue"));
  await waitFor(() => expect(screen.getByText("Independent")).toBeTruthy());
  fireEvent.press(screen.getByText("Independent"));
  fireEvent.press(screen.getByText("Review"));
  await waitFor(() => expect(screen.getByText("Review & submit")).toBeTruthy());
}

async function attestAndSubmit() {
  fireEvent.press(screen.getByText(/classroom observations of Ada/i));
  fireEvent.press(screen.getByText("Submit assessment"));
}

beforeEach(() => {
  jest.clearAllMocks();
  pendingMock.mockResolvedValue(null);
  nextActionMock.mockResolvedValue({ status: "success", data: { obligations: [] } });
});

describe("mobile assessment submit gate (rendered)", () => {
  it("(a) the final section save leads to REVIEW — it neither submits nor completes", async () => {
    arrangeDraft();
    const { onComplete } = renderForm();
    await playToReview();

    // Both sections were PATCHed with bare-id bodies, but the review step is
    // where the flow now sits: nothing was submitted, nothing completed.
    expect(patchMock).toHaveBeenCalledTimes(2);
    expect(patchMock.mock.calls[0].slice(0, 2)).toEqual([learnerId, "communicationMode"]);
    expect(patchMock.mock.calls[1].slice(0, 2)).toEqual([learnerId, "deviceInteraction"]);
    expect(submitMock).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();
    // Review lists both sections with answered counts.
    expect(screen.getAllByText("1 of 1 answered")).toHaveLength(2);
  });

  it("(b) submit fires exactly once, with the respondent relationship, only after attestation", async () => {
    arrangeDraft();
    submitMock.mockResolvedValue({
      status: "success",
      data: { learnerId, submitted: true, syncStatus: "synced" },
    });
    renderForm();
    await playToReview();

    // Not attested yet → the CTA is disabled and must not submit.
    fireEvent.press(screen.getByText("Submit assessment"));
    expect(submitMock).not.toHaveBeenCalled();

    await attestAndSubmit();
    await waitFor(() => expect(submitMock).toHaveBeenCalledTimes(1));
    expect(submitMock).toHaveBeenCalledWith(learnerId, { relationship: "teacher" });
  });

  it("(c) the success panel requires syncStatus === 'synced' — and onComplete fires only from its CTA", async () => {
    arrangeDraft();
    submitMock.mockResolvedValue({
      status: "success",
      data: { learnerId, submitted: true, syncStatus: "synced" },
    });
    const onComplete = jest.fn();
    const onSubmitted = jest.fn();
    renderForm({ onComplete, onSubmitted });
    await playToReview();
    await attestAndSubmit();

    await waitFor(() => expect(screen.getByText(/shared with the AIVO team/i)).toBeTruthy());
    expect(onSubmitted).toHaveBeenCalledWith("synced");
    expect(onComplete).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Go to my dashboard"));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("(d) sync_pending renders the honest amber pending state, never the success copy", async () => {
    arrangeDraft();
    submitMock.mockResolvedValue({
      status: "success",
      data: { learnerId, submitted: true, syncStatus: "sync_pending" },
    });
    renderForm();
    await playToReview();
    await attestAndSubmit();

    await waitFor(() => expect(screen.getByText("Submitted — syncing")).toBeTruthy());
    expect(screen.queryByText(/shared with the AIVO team/i)).toBeNull();
    expect(screen.getByText(/doesn.t count toward Ada.s setup until it.s confirmed/i)).toBeTruthy();
    // Manual re-check affordance — no infinite spinner.
    expect(screen.getByText("Check again")).toBeTruthy();
  });

  it("(d) 'Check again' re-fetches the canonical state and flips to success once synced", async () => {
    arrangeDraft();
    submitMock.mockResolvedValue({
      status: "success",
      data: { learnerId, submitted: true, syncStatus: "sync_pending" },
    });
    renderForm();
    await playToReview();
    await attestAndSubmit();
    await waitFor(() => expect(screen.getByText("Check again")).toBeTruthy());

    getMock.mockResolvedValue({
      status: "success",
      data: { learnerId, answers: {}, completedSections: [], submitted: true, syncStatus: "synced" },
    });
    fireEvent.press(screen.getByText("Check again"));
    await waitFor(() => expect(screen.getByText(/shared with the AIVO team/i)).toBeTruthy());
  });

  it("FD-1: a teacher's submitted panel says what the input counted toward and where discovery stands", async () => {
    arrangeDraft();
    readinessMock.mockResolvedValue(teacherReadiness({ canStart: true, status: "ready" }));
    submitMock.mockResolvedValue({ status: "success", data: { learnerId, submitted: true, syncStatus: "synced" } });
    renderForm();
    await playToReview();
    await attestAndSubmit();

    await waitFor(() => expect(screen.getByTestId("contribution-next-steps-ready")).toBeTruthy());
    expect(screen.getByText(/counted toward the required inputs for Ada/i)).toBeTruthy();
    expect(screen.getByText("Ready: the family can start discovery.")).toBeTruthy();
    expect(readinessMock).toHaveBeenCalledWith(learnerId);
  });

  it("a required input addressed to any teacher that is still syncing is never told discovery doesn't wait for it", async () => {
    arrangeDraft();
    // The contributor's readiness has no row of their own: a role-wide
    // requirement belongs to no member until a submission is confirmed.
    readinessMock.mockResolvedValue(teacherReadiness({ required: [] }));
    nextActionMock.mockResolvedValue({
      status: "success",
      data: { obligations: [{ requirementId: "req-any", evidenceType: "teacher_assessment", required: true, completionStatus: "pending", counted: false }] },
    });
    submitMock.mockResolvedValue({ status: "success", data: { learnerId, submitted: true, syncStatus: "sync_pending" } });
    renderForm();
    await playToReview();
    await attestAndSubmit();

    await waitFor(() => expect(screen.getByTestId("contribution-next-steps-waiting")).toBeTruthy());
    expect(screen.getByText(/one of the required inputs for Ada/i)).toBeTruthy();
    expect(screen.queryByText(/Discovery doesn.t wait for it/i)).toBeNull();
    expect(nextActionMock).toHaveBeenCalledWith(learnerId);
  });

  it("without the next action a contributor with no row of their own is shown unavailable, not a guess", async () => {
    arrangeDraft();
    readinessMock.mockResolvedValue(teacherReadiness({ required: [] }));
    nextActionMock.mockResolvedValue({ status: "error", error: { code: "SVC_503", message: "down" } });
    submitMock.mockResolvedValue({ status: "success", data: { learnerId, submitted: true, syncStatus: "sync_pending" } });
    renderForm();
    await playToReview();
    await attestAndSubmit();

    await waitFor(() => expect(screen.getByTestId("contribution-next-steps-retry")).toBeTruthy());
    expect(screen.queryByText(/Discovery doesn.t wait for it/i)).toBeNull();
  });

  it("FD-1: a readiness read failure is said plainly with a retry, never hidden", async () => {
    arrangeDraft();
    readinessMock.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "denied" } });
    submitMock.mockResolvedValue({ status: "success", data: { learnerId, submitted: true, syncStatus: "synced" } });
    renderForm();
    await playToReview();
    await attestAndSubmit();

    await waitFor(() => expect(screen.getByText(/can.t show where discovery stands/i)).toBeTruthy());
    expect(screen.getByTestId("contribution-next-steps-retry")).toBeTruthy();
  });

  it("FD-1: sync_failed is never silent — a plain message and a re-send of the SAME submission", async () => {
    arrangeDraft();
    submitMock.mockResolvedValueOnce({ status: "success", data: { learnerId, submitted: true, syncStatus: "sync_failed" } });
    renderForm();
    await playToReview();
    await attestAndSubmit();

    await waitFor(() => expect(screen.getByTestId("assessment-sync-failed")).toBeTruthy());
    expect(screen.getByText("We couldn’t send your answers yet")).toBeTruthy();
    expect(screen.queryByText(/shared with the AIVO team/i)).toBeNull();

    submitMock.mockResolvedValueOnce({ status: "success", data: { learnerId, submitted: true, syncStatus: "synced" } });
    fireEvent.press(screen.getByTestId("assessment-sync-retry"));
    await waitFor(() => expect(screen.getByText(/shared with the AIVO team/i)).toBeTruthy());
    expect(submitMock).toHaveBeenLastCalledWith(learnerId, { relationship: "teacher" });
  });

  it("(d) an offline submit is queued durably and shown as pending — with no way to fake completion", async () => {
    arrangeDraft();
    submitMock.mockResolvedValue({
      status: "error",
      error: { code: "NETWORK", message: "Network error", ref: "AIVO-NET" },
    });
    // Mirror the real durable queue: once enqueued, pending() reports the
    // entry until a flush actually delivers it (here: never — still offline).
    enqueueMock.mockImplementation(async (input: { learnerId: string; relationship: string }) => {
      const entry = { ...input, queuedAt: 1, attempts: 0 };
      pendingMock.mockResolvedValue(entry);
      return entry;
    });
    const { onComplete } = renderForm();
    await playToReview();
    await attestAndSubmit();

    await waitFor(() => expect(screen.getByText("Saved on this device")).toBeTruthy());
    expect(enqueueMock).toHaveBeenCalledWith({ learnerId, relationship: "teacher" });
    // Honest pending: no success copy, no continue CTA, but a manual retry.
    expect(screen.queryByText(/shared with the AIVO team/i)).toBeNull();
    expect(screen.queryByText("Go to my dashboard")).toBeNull();
    expect(screen.getByText("Try sending now")).toBeTruthy();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("(d) a submit failure shows an honest retry that re-submits the SAME assessment", async () => {
    arrangeDraft();
    submitMock
      .mockResolvedValueOnce({ status: "error", error: { code: "SVC_500", message: "boom" } })
      .mockResolvedValueOnce({ status: "success", data: { learnerId, submitted: true, syncStatus: "synced" } });
    renderForm();
    await playToReview();
    await attestAndSubmit();

    await waitFor(() => expect(screen.getByText(/Submission failed/i)).toBeTruthy());
    fireEvent.press(screen.getByText("Submit assessment"));
    await waitFor(() => expect(submitMock).toHaveBeenCalledTimes(2));
    // Both calls are the same idempotent submit — same learner, same body.
    expect(submitMock.mock.calls[0]).toEqual(submitMock.mock.calls[1]);
    await waitFor(() => expect(screen.getByText(/shared with the AIVO team/i)).toBeTruthy());
  });

  it("(b/422) INCOMPLETE jumps back to the first missing section", async () => {
    arrangeDraft();
    submitMock.mockResolvedValue({
      status: "error",
      error: {
        code: "INCOMPLETE",
        message: "Some required questions are unanswered.",
        missing: ["deviceInteraction.mode"],
        ref: "AIVO-422-INCOMPLETE",
      },
    });
    renderForm();
    await playToReview();
    await attestAndSubmit();

    // Back on the deviceInteraction section (its options are visible again).
    await waitFor(() => expect(screen.getByText("Independent")).toBeTruthy());
    expect(screen.getByText(/still need an answer/i)).toBeTruthy();
  });

  it("(e) namespaced answers rehydrate without the cross-section 'mode' collision", async () => {
    arrangeDraft({ "communicationMode.mode": "verbal", "deviceInteraction.mode": "eye_gaze" });
    renderForm();

    // Section 1 shows ITS saved answer selected…
    await waitFor(() => expect(screen.getByText("Speaks in words")).toBeTruthy());
    const verbal = screen.getByText("Speaks in words");
    expect(verbal).toBeTruthy();
    fireEvent.press(screen.getByText("Continue"));

    // …and section 2 shows ITS OWN saved answer — not section 1's `mode`.
    await waitFor(() => expect(screen.getByText("Eye-gaze")).toBeTruthy());
    // The PATCH for section 1 carried section-1's value under the bare id.
    expect(patchMock).toHaveBeenCalledWith(learnerId, "communicationMode", { mode: "verbal" });
  });

  it("rehydrates an already-submitted assessment into the canonical ack state (no re-run)", async () => {
    getMock.mockResolvedValue({
      status: "success",
      data: { learnerId, answers: {}, completedSections: [], submitted: true, syncStatus: "sync_pending" },
    });
    renderForm();
    await waitFor(() => expect(screen.getByText("Submitted — syncing")).toBeTruthy());
    expect(screen.queryByText("Continue")).toBeNull();
  });
});

describe("baseline prerequisite gate (rendered)", () => {
  it("(f) a 409 baseline_prerequisites_incomplete start renders the child-safe waiting state", async () => {
    startBaselineMock.mockResolvedValue({
      status: "error",
      error: {
        code: "SVC_409",
        message: "baseline_prerequisites_incomplete",
        ref: "AIVO-SVC-409",
        details: {
          error: "baseline_prerequisites_incomplete",
          code: "baseline_prerequisites_incomplete",
          readiness: { canStart: false },
        },
      },
    });
    const onComplete = jest.fn();
    render(<Baseline learnerId={learnerId} name="Ada" onOutcome={onComplete} />);
    fireEvent.press(await screen.findByText(/Start .*discovery/i));

    await waitFor(() =>
      expect(screen.getByText("A grown-up is getting your learning adventure ready!")).toBeTruthy(),
    );
    expect(screen.getByText(/You haven't done anything wrong\./)).toBeTruthy();
    // Neutral waiting — not the error card, and no way to "continue" past it.
    expect(screen.queryByText(/couldn't start the discovery/i)).toBeNull();
    expect(screen.queryByText("Continue for now")).toBeNull();
    expect(onComplete).not.toHaveBeenCalled();

    // The refresh affordance re-checks the gate.
    fireEvent.press(screen.getByText("Check again"));
    await waitFor(() => expect(startBaselineMock).toHaveBeenCalledTimes(2));
  });

  it("(f) any other start failure still renders the generic retryable error card", async () => {
    startBaselineMock.mockResolvedValue({
      status: "error",
      error: { code: "SERVICE_UNREACHABLE", message: "down", ref: "AIVO-SVC-502" },
    });
    render(<Baseline learnerId={learnerId} name="Ada" onOutcome={jest.fn()} />);
    fireEvent.press(await screen.findByText(/Start .*discovery/i));

    await waitFor(() => expect(screen.getByText(/couldn't start the discovery/i)).toBeTruthy());
    expect(screen.queryByText(/grown-up is getting your learning adventure ready/i)).toBeNull();
  });
});
