// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LEARNER_STAGE_CAPABILITIES } from "@aivo/lesson-shell/client";
import { LEARNER_SPATIAL_PARITY_SCENES } from "@aivo/tutor-surface-protocol";
import type { ProtectedJournalStorage } from "@aivo/stage-runtime/learner";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import type { useLessonSession } from "../useLessonSession";
import type { StageRepresentationProjector } from "../representations";

const mock = vi.hoisted(() => ({ useLessonSession: vi.fn() }));
const api = vi.hoisted(() => ({ adaptLessonShell: vi.fn() }));
vi.mock("@/lib/api/lesson-shell", async (original) => ({ ...await original(), ...api }));
vi.mock("../useLessonSession", () => mock);
import { useLearnerStageSession } from "../useLearnerStageSession";

const step = NOVA_TEMPLATES[0].lesson.steps.find((entry) => entry.kind === "mcq")!;
let view: ReturnType<typeof useLearnerStageSession>;
let authority: ReturnType<typeof useLessonSession>;
let storage: ProtectedJournalStorage;
let records: Map<string, string>;
const commandId = vi.fn(() => "new-operation");
const installedStore = { read: vi.fn(() => null), write: vi.fn() };
function Harness({ account = "account", presentationEnabled = true }: { account?: string; presentationEnabled?: boolean }) {
  view = useLearnerStageSession({ learnerId: "learner", tutorSlug: "nova", engagementAccountId: account, engagementTenantId: "tenant", presentationEnabled, protectedJournalStorage: storage, pendingAttemptStore: installedStore, commandId });
  return null;
}
beforeEach(() => {
  vi.clearAllMocks();
  records = new Map();
  storage = { encrypted: true, getItem: async (key) => records.get(key) ?? null, setItem: async (key, value) => { records.set(key, value); }, removeItem: async (key) => { records.delete(key); }, withLock: async (_key, work) => work() };
  authority = { sessionId: "session", step, stepIndex: 2, planVersion: 0, learnerStageCapabilities: LEARNER_STAGE_CAPABILITIES, status: "inStep", onBreak: false, online: true, responseMethod: "tap", supports: null, revealedHints: [], pendingAttemptCommandId: vi.fn(async () => null), answer: vi.fn(async (_response, _mode, options) => ({ result: "correct", advance: true, receipt: { receiptId: "receipt", lessonSessionId: "session", stepId: step.id, attemptKey: options?.commandId } })) } as unknown as ReturnType<typeof useLessonSession>;
  mock.useLessonSession.mockImplementation(() => authority);
  authority.start = vi.fn(); authority.next = vi.fn();
  authority.lesson = { ...NOVA_TEMPLATES[0].lesson, steps: [step] };
  authority.adoptStageAdaptation = vi.fn(() => true);
});
afterEach(cleanup);
it("does not expose support timing when learner-stage presentation is disabled", () => {
  render(<Harness presentationEnabled={false} />);
  expect(view.stagePresentation!.eligible).toBe(false);
  expect(view.stagePresentation!.supportTiming).toBeUndefined();
});
async function ready() {
  const mounted = render(<Harness />);
  await waitFor(() => expect(view.stagePresentation?.state.snapshot).toBeTruthy());
  act(() => view.stagePresentation!.updateDraft({ kind: "selection", surfaceId: view.stagePresentation!.state.snapshot!.workspace.surfaceId, ids: ["option:0"] }));
  return mounted;
}
it("preserves the draft and attempt history across a presentation configuration refresh", async () => {
  const mounted = await ready();
  await act(async () => { await view.stagePresentation!.submit(); });
  const before = view.stagePresentation!.state;
  mounted.rerender(<Harness presentationEnabled={false} />);
  expect(view.stagePresentation!.eligible).toBe(false);
  expect(view.stagePresentation!.supportTiming).toBeUndefined();
  mounted.rerender(<Harness />);
  await waitFor(() => expect(view.stagePresentation!.eligible).toBe(true));
  expect(view.stagePresentation!.state.draft).toEqual(before.draft);
  expect(view.stagePresentation!.state.outcome).toEqual(before.outcome);
  expect(view.stagePresentation!.state.receiptIds).toEqual(before.receiptIds);
});
it("keeps the installed pending store and reuses its operation before journaling twenty taps", async () => {
  vi.mocked(authority.pendingAttemptCommandId).mockResolvedValue("installed-operation");
  await ready();
  await act(async () => { await Promise.all(Array.from({ length: 20 }, () => view.stagePresentation!.submit())); });
  expect(mock.useLessonSession.mock.calls.at(-1)?.[0].pendingAttemptStore).toBe(installedStore);
  expect(authority.pendingAttemptCommandId).toHaveBeenCalledTimes(1);
  expect(authority.pendingAttemptCommandId).toHaveBeenCalledWith({ choiceIndex: 0 });
  expect(commandId).not.toHaveBeenCalled();
  expect(authority.answer).toHaveBeenCalledTimes(1);
  expect(vi.mocked(authority.answer).mock.calls[0][2]?.commandId).toBe("installed-operation");
  expect([...records.values()].join()).toContain('"commandId":"installed-operation"');
});
it("allocates a fresh operation only when the installed store remembers no matching input", async () => {
  await ready();
  await act(async () => { await view.stagePresentation!.submit(); });
  expect(commandId).toHaveBeenCalledTimes(1);
  expect(vi.mocked(authority.answer).mock.calls[0][2]?.commandId).toBe("new-operation");
});
it("does not journal or send when pending ownership cannot be read", async () => {
  vi.mocked(authority.pendingAttemptCommandId).mockRejectedValue(new Error("unavailable"));
  await ready();
  await act(async () => { await view.stagePresentation!.submit(); });
  expect(commandId).not.toHaveBeenCalled();
  expect(authority.answer).not.toHaveBeenCalled();
  expect(records.size).toBe(0);
  expect(view.stagePresentation!.state.outcome).toBeNull();
});
it("drops an old reservation on account switch", async () => {
  let release!: (id: string) => void;
  vi.mocked(authority.pendingAttemptCommandId).mockImplementation(() => new Promise((resolve) => { release = resolve; }));
  const mounted = await ready();
  let pending: void;
  act(() => { pending = view.stagePresentation!.submit(); });
  mounted.rerender(<Harness account="next-account" />);
  await act(async () => { release("old-operation"); await pending; });
  expect(authority.answer).not.toHaveBeenCalled();
  expect(records.size).toBe(0);
});
it("does not send a reserved answer after the learner edits it", async () => {
  let release!: (id: null) => void;
  vi.mocked(authority.pendingAttemptCommandId).mockImplementation(() => new Promise((resolve) => { release = resolve; }));
  await ready();
  let pending: void;
  act(() => { pending = view.stagePresentation!.submit(); });
  act(() => view.stagePresentation!.updateDraft({ kind: "selection", surfaceId: view.stagePresentation!.state.snapshot!.workspace.surfaceId, ids: ["option:1"] }));
  await act(async () => { release(null); await pending; });
  expect(authority.answer).not.toHaveBeenCalled();
  expect(records.size).toBe(0);
});
it("sends one explicit spatial Check through the existing domain envelope and attempt key", async () => {
  const scene = LEARNER_SPATIAL_PARITY_SCENES["fraction-bar"];
  authority = { ...authority, step: { ...step, domainTask: { schema: "learner-spatial@v1", construct: "fraction-equivalence", scored: false, payload: { scene } } }, learnerStageCapabilities: { ...LEARNER_STAGE_CAPABILITIES, inputKinds: ["manipulation"], spatialWorkspaceV1: true } };
  render(<Harness />);
  await waitFor(() => expect(view.stagePresentation?.state.snapshot?.workspace.kind).toBe("spatial"));
  const surfaceId = view.stagePresentation!.state.snapshot!.workspace.surfaceId;
  const operations = [{ kind: "place" as const, objectId: "half", targetId: "fourths", operationId: "move-1" }];
  act(() => view.stagePresentation!.updateDraft({ kind: "spatial", surfaceId, operations, answerText: "2" }));
  expect(authority.answer).not.toHaveBeenCalled();
  await act(async () => { await Promise.all(Array.from({ length: 20 }, () => view.stagePresentation!.submit())); });
  expect(authority.answer).toHaveBeenCalledTimes(1);
  const [response, , options] = vi.mocked(authority.answer).mock.calls[0];
  expect(options?.domainResponse).toEqual({ schema: "learner-spatial@v1", value: { version: 1, surfaceId, operations, answerText: "2" } });
  expect(response).toEqual({ spatial: options!.domainResponse!.value });
  expect(options?.commandId).toBe("new-operation");
  expect(authority.pendingAttemptCommandId).toHaveBeenCalledWith(response);
  expect([...records.values()].join()).not.toContain('"points"');
});
const supportPatch = (revision = 0) => ({ version: 1, sessionId: "session", problemId: step.id, patchId: "scaffold:new-operation", decisionId: "durable-revision", baseRevision: 0, revision, support: revision ? "walkthrough" : "hint", draftPolicy: "retain", provenance: { source: "authored-variant", policyId: "policy:1", requestId: "new-operation", stepId: step.id, basePlanVersion: 0, structural: revision > 0 }, walkthrough: [{ id: "support-step", cue: { id: "support-cue", text: "Look at the equal parts.", lang: "en" } }] });
const supportResult = (value: unknown = supportPatch(), revision = 0) => ({ status: "success", data: { learnerStagePatch: value, planVersion: revision, replacementSteps: null, revision: { disposition: "in_place", cursorStepId: step.id, returnStepId: step.id } } });
it("debounces help and adopts a bound typed patch without losing the answer", async () => {
  api.adaptLessonShell.mockResolvedValue(supportResult());
  await ready();
  act(() => { for (let index = 0; index < 20; index++) view.stagePresentation!.requestSupport(); });
  await waitFor(() => expect(view.stagePresentation!.state.activePatch?.patchId).toBe("scaffold:new-operation"));
  expect(api.adaptLessonShell).toHaveBeenCalledTimes(1);
  expect(api.adaptLessonShell.mock.calls[0][1]).toMatchObject({ requestId: "new-operation", stepId: step.id, basePlanVersion: 0, learnerStage: { capabilities: LEARNER_STAGE_CAPABILITIES } });
  expect(view.stagePresentation!.state.draft).toMatchObject({ ids: ["option:0"] });
});
it("returns typed unavailability and refetches a stale authority without dropping a compatible draft", async () => {
  api.adaptLessonShell.mockResolvedValue({ status: "error", error: { code: "SVC_409", details: { code: "plan_version_conflict" } } });
  const mounted = await ready();
  act(() => view.stagePresentation!.requestSupport());
  await waitFor(() => expect(view.stagePresentation!.state.support.reason).toBe("stale"));
  expect(authority.start).toHaveBeenCalledWith({ resumeSessionId: "session" });
  authority = { ...authority, planVersion: 1 };
  mounted.rerender(<Harness />);
  await waitFor(() => expect(view.stagePresentation!.state.snapshot?.ref.revision).toBe(1));
  expect(view.stagePresentation!.state.draft).toMatchObject({ ids: ["option:0"] });
});
it("retries a lost support response with the exact same request ID", async () => {
  api.adaptLessonShell.mockResolvedValueOnce({ status: "error", error: { code: "REQUEST_TIMEOUT" } }).mockResolvedValue(supportResult({ kind: "support-unavailable", reason: "material-unavailable", practiceOnly: false }));
  await ready();
  act(() => view.stagePresentation!.requestSupport());
  await waitFor(() => expect(view.stagePresentation!.state.recoveryAvailable).toBe(true));
  act(() => view.stagePresentation!.recover());
  await waitFor(() => expect(view.stagePresentation!.state.support.reason).toBe("material-unavailable"));
  expect(api.adaptLessonShell.mock.calls.map((call) => call[1].requestId)).toEqual(["new-operation", "new-operation"]);
});
it.each(["PRACTICE_REQUESTED", "ORIGINAL_VIEW_RESTORED"] as const)("holds original problem identity and continues only inserted teach cards on %s", async (type) => {
  const card = { id: "inserted", kind: "teach" as const, stage: "learn" as const, prompt: "Look again." };
  const patch = type === "ORIGINAL_VIEW_RESTORED" ? { ...supportPatch(1), draftPolicy: "park", originalViewRestorable: true, workspace: { kind: "fraction-bar", surfaceId: "bars", wholeId: "whole", divisions: [4, 3], transferKey: "fractions" } } : supportPatch(1);
  api.adaptLessonShell.mockResolvedValue({ status: "success", data: { ...supportResult(patch, 1).data, replacementSteps: [card, step], revision: { disposition: "inserted", cursorStepId: card.id, returnStepId: step.id } } });
  authority.adoptStageAdaptation = vi.fn(() => { authority = { ...authority, step: card, planVersion: 1 }; return true; });
  const next = vi.fn(() => { authority = { ...authority, step, stepIndex: 3 }; }); authority.next = next;
  authority.answer = vi.fn(async () => ({ result: "accepted", advance: true })) as unknown as typeof authority.answer;
  const mounted = await ready();
  act(() => view.stagePresentation!.requestSupport());
  if (type === "ORIGINAL_VIEW_RESTORED") {
    await waitFor(() => expect(view.stagePresentation!.state.patches).toHaveLength(1));
    act(() => view.stagePresentation!.dispatch({ type: "REPRESENTATION_ACCEPTED", ref: view.stagePresentation!.state.snapshot!.ref, patchId: patch.patchId }));
  }
  await waitFor(() => expect(view.stagePresentation!.state.phase).toBe("walkthrough"));
  expect(view.stagePresentation!.eligible).toBe(true);
  expect(view.stagePresentation!.state.snapshot?.ref.problemId).toBe(step.id);
  expect(next).not.toHaveBeenCalled();
  act(() => view.stagePresentation!.dispatch({ type, ref: view.stagePresentation!.state.snapshot!.ref }));
  await waitFor(() => expect(next).toHaveBeenCalledTimes(1));
  mounted.rerender(<Harness />);
  await waitFor(() => expect(view.stagePresentation!.state.phase).toBe("working"));
  expect(view.stagePresentation!.state.snapshot?.ref.problemId).toBe(step.id);
  expect(view.stagePresentation!.state.draft).toMatchObject({ ids: ["option:0"] });
});
it("projects a matching representation onto the reducer without replacing the original choices", async () => {
  await ready();
  const before = view.stagePresentation!.state.snapshot!.workspace;
  const delivery = { planVersion: 1, revisionId: "representation-revision", media: { narration: { text: "Look at each part." } } } as Parameters<StageRepresentationProjector>[0];
  let accepted: boolean | null = null;
  act(() => { accepted = mock.useLessonSession.mock.calls.at(-1)![0].onStageRepresentation(delivery, { requestId: "representation-request", kind: "plain_example" }, { step, stepIndex: 2, sessionId: "session", planVersion: 0 }); });
  expect(accepted).toBe(true);
  expect(view.stagePresentation!.state.activePatch?.provenance?.source).toBe("authored-variant");
  expect(view.stagePresentation!.state.snapshot!.workspace).toEqual(before);
  expect(view.stagePresentation!.state.draft).toMatchObject({ ids: ["option:0"] });
});
it("lets authority-selected scored bridge items advance normally instead of absorbing them as walkthroughs", async () => {
  const scored = { ...step, id: "scored-bridge" };
  api.adaptLessonShell.mockResolvedValue({ status: "success", data: { ...supportResult({ kind: "support-unavailable", reason: "material-unavailable", practiceOnly: false, serverSelectedNextStep: true }, 1).data, replacementSteps: [scored, step], revision: { disposition: "inserted", cursorStepId: scored.id, returnStepId: step.id } } });
  authority.adoptStageAdaptation = vi.fn(() => { authority = { ...authority, step: scored, planVersion: 1 }; return true; });
  const mounted = await ready();
  act(() => view.stagePresentation!.requestSupport());
  await waitFor(() => expect(authority.adoptStageAdaptation).toHaveBeenCalled());
  mounted.rerender(<Harness />);
  await waitFor(() => expect(view.stagePresentation!.state.snapshot?.ref.problemId).toBe(scored.id));
  expect(authority.answer).not.toHaveBeenCalled();
});
