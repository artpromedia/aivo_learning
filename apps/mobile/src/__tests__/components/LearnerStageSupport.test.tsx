import { act, renderHook, waitFor } from "@testing-library/react-native";
import { LEARNER_STAGE_CAPABILITIES } from "@aivo/lesson-shell/client";
import type { ProtectedJournalStorage } from "@aivo/stage-runtime/learner";
import { adaptLessonShell } from "@/lib/api/lesson-shell";
import { useLessonSession } from "@/lib/lesson-shell/useLessonSession";
import { useLearnerStageSession } from "@/lib/lesson-shell/useLearnerStageSession";

jest.mock("@/lib/api/lesson-shell", () => ({ adaptLessonShell: jest.fn(), answerLessonShellStep: jest.fn() }));
jest.mock("@/lib/lesson-shell/useLessonSession", () => ({ useLessonSession: jest.fn() }));
const step = { id: "problem", kind: "mcq", prompt: "Compare the shaded parts.", choices: [{ t: "First" }, { t: "Second" }] };
const supportPatch = { version: 1, patchId: "native-patch", decisionId: "native-decision", sessionId: "native-session", problemId: "problem", baseRevision: 1, revision: 2, support: "walkthrough", draftPolicy: "retain", walkthrough: [{ id: "cue", cue: { id: "text", text: "Look at the equal parts.", lang: "en" } }], provenance: { source: "authored-variant", policyId: "safe-support", requestId: "native-command", stepId: "problem", basePlanVersion: 1, structural: true } };
const supportResult = (value: unknown = supportPatch) => ({ status: "success" as const, data: { learnerStagePatch: value, planVersion: 2, replacementSteps: null, revision: { disposition: "in_place", cursorStepId: step.id, returnStepId: step.id } } });
let authority: ReturnType<typeof useLessonSession>;
function renderSession() {
  const values = new Map<string, string>();
  const protectedStorage: ProtectedJournalStorage = { encrypted: true, withLock: (_key, work) => work(), getItem: async (key) => values.get(key) ?? null, setItem: async (key, value) => { values.set(key, value); }, removeItem: async (key) => { values.delete(key); } };
  return renderHook(() => useLearnerStageSession({ learnerId: "native-learner", tutorSlug: "nova", presentationEnabled: true, engagementAccountId: "account", engagementTenantId: "tenant", protectedJournalStorage: protectedStorage, commandId: () => "native-command" }));
}
beforeEach(() => {
  jest.clearAllMocks();
  authority = { sessionId: "native-session", start: jest.fn().mockResolvedValue(undefined), next: jest.fn().mockResolvedValue(undefined), lesson: { steps: [step], messages: {} }, step, stepIndex: 0, planVersion: 1, learnerStageCapabilities: LEARNER_STAGE_CAPABILITIES, status: "inStep", onBreak: false, responseMethod: "tap", supports: null, revealedHints: [], pendingAttemptCommandId: jest.fn(async () => null), online: true, awaitingNext: false, adoptStageAdaptation: jest.fn(() => true) } as unknown as ReturnType<typeof useLessonSession>;
  jest.mocked(useLessonSession).mockImplementation(() => authority);
  authority.answer = jest.fn().mockResolvedValue({ result: "accepted", advance: true });
  jest.mocked(adaptLessonShell).mockResolvedValue(supportResult() as never);
});
test("native lesson-shell advertises EvidenceForm for prepare", () => {
  renderSession();

  const options = jest.mocked(useLessonSession).mock.calls.at(-1)?.[0];
  expect(options?.clientCapabilities?.evidence_form).toBe(true);
});
test("native uses the shared typed support transport, capabilities, request ID and debounce without losing its draft", async () => {
  const { result } = renderSession();
  await waitFor(() => expect(result.current.stagePresentation?.eligible).toBe(true));
  act(() => result.current.stagePresentation!.updateDraft({ kind: "selection", surfaceId: "problem:choices", ids: ["option:1"] }));
  await act(async () => { result.current.stagePresentation!.requestSupport(); result.current.stagePresentation!.requestSupport(); });
  await waitFor(() => expect(result.current.stagePresentation!.state.phase).toBe("walkthrough"));
  expect(adaptLessonShell).toHaveBeenCalledTimes(1);
  expect(adaptLessonShell).toHaveBeenCalledWith("native-session", expect.objectContaining({ stepId: "problem", basePlanVersion: 1, learnerStage: { capabilities: LEARNER_STAGE_CAPABILITIES } }));
  const requestId = jest.mocked(adaptLessonShell).mock.calls[0][1].requestId;
  expect(result.current.stagePresentation!.state.activePatch?.provenance?.requestId).toBe(requestId);
  expect(result.current.stagePresentation!.state.draft).toMatchObject({ ids: ["option:1"] });
});
test("409 refetches authority and produces stale rather than fabricated support", async () => {
  jest.mocked(adaptLessonShell).mockResolvedValue({ status: "error", error: { code: "SVC_409", details: { code: "plan_version_conflict" } } });
  const { result } = renderSession();
  await waitFor(() => expect(result.current.stagePresentation?.eligible).toBe(true));
  await act(async () => result.current.stagePresentation!.requestSupport());
  await waitFor(() => expect(result.current.stagePresentation!.state.support.reason).toBe("stale"));
  expect(authority.start).toHaveBeenCalledTimes(1);
  expect(result.current.stagePresentation!.state.snapshot?.ref.problemId).toBe("problem");
});
test("timeout recovery reuses the same command ID", async () => {
  jest.mocked(adaptLessonShell).mockResolvedValueOnce({ status: "error", error: { code: "REQUEST_TIMEOUT" } }).mockResolvedValueOnce(supportResult({ kind: "support-unavailable", reason: "material-unavailable", practiceOnly: false }) as never);
  const { result } = renderSession();
  await waitFor(() => expect(result.current.stagePresentation?.eligible).toBe(true));
  await act(async () => result.current.stagePresentation!.requestSupport());
  await waitFor(() => expect(result.current.stagePresentation!.state.recoveryAvailable).toBe(true));
  await act(async () => result.current.stagePresentation!.recover());
  await waitFor(() => expect(result.current.stagePresentation!.state.support.status).toBe("unavailable"));
  expect(jest.mocked(adaptLessonShell).mock.calls.map((call) => call[1].requestId)).toEqual([expect.any(String), jest.mocked(adaptLessonShell).mock.calls[0][1].requestId]);
});
test("an invalid cross-problem patch is not delivered", async () => {
  jest.mocked(adaptLessonShell).mockResolvedValue(supportResult({ ...supportPatch, problemId: "other-problem" }) as never);
  const { result } = renderSession();
  await waitFor(() => expect(result.current.stagePresentation?.eligible).toBe(true));
  await act(async () => result.current.stagePresentation!.requestSupport());
  await waitFor(() => expect(result.current.stagePresentation!.state.interruption).toBe("conflict"));
  expect(result.current.stagePresentation!.state.activePatch).toBeNull();
  expect(result.current.stagePresentation!.state.snapshot?.ref.problemId).toBe("problem");
});
test("checking becomes visible after 500 ms while the native answer remains available", async () => {
  let resolve!: (value: ReturnType<typeof supportResult>) => void;
  jest.mocked(adaptLessonShell).mockImplementation(() => new Promise((done) => { resolve = done as typeof resolve; }));
  const { result } = renderSession();
  await waitFor(() => expect(result.current.stagePresentation?.eligible).toBe(true));
  jest.useFakeTimers();
  try {
    await act(async () => result.current.stagePresentation!.requestSupport());
    expect(result.current.stagePresentation!.state.checkingVisible).toBe(false);
    act(() => jest.advanceTimersByTime(499));
    expect(result.current.stagePresentation!.state.checkingVisible).toBe(false);
    act(() => jest.advanceTimersByTime(1));
    expect(result.current.stagePresentation!.state.checkingVisible).toBe(true);
    expect(result.current.stagePresentation!.state.snapshot?.workspace.kind).toBe("choices");
    await act(async () => resolve(supportResult({ kind: "support-unavailable", reason: "material-unavailable", practiceOnly: false })));
    expect(result.current.stagePresentation!.state.checkingVisible).toBe(false);
  } finally { jest.useRealTimers(); }
});
test("structural support keeps the original native problem until Return advances authority", async () => {
  const teach = { id: "teach", kind: "teach", stage: "learn", prompt: "Notice equal parts." };
  jest.mocked(adaptLessonShell).mockResolvedValue({ status: "success", data: { ...supportResult().data, replacementSteps: [teach, step], revision: { disposition: "inserted", cursorStepId: teach.id, returnStepId: step.id } } } as never);
  const { result, rerender } = renderSession();
  await waitFor(() => expect(result.current.stagePresentation?.eligible).toBe(true));
  await act(async () => result.current.stagePresentation!.requestSupport());
  await waitFor(() => expect(result.current.stagePresentation!.state.phase).toBe("walkthrough"));
  authority = { ...authority, planVersion: 2, step: teach, stepIndex: 0, lesson: { ...authority.lesson!, steps: [teach, step] } } as ReturnType<typeof useLessonSession>;
  jest.mocked(authority.next).mockImplementation(async () => { authority = { ...authority, step, stepIndex: 1 } as ReturnType<typeof useLessonSession>; });
  rerender({});
  expect(result.current.stagePresentation!.eligible).toBe(true);
  expect(result.current.stagePresentation!.state.snapshot?.ref.problemId).toBe("problem");
  await act(async () => result.current.stagePresentation!.dispatch({ type: "PRACTICE_REQUESTED", ref: result.current.stagePresentation!.state.snapshot!.ref }));
  await waitFor(() => expect(authority.next).toHaveBeenCalledTimes(1));
  rerender({});
  expect(result.current.stagePresentation!.state.snapshot?.ref.problemId).toBe("problem");
});
