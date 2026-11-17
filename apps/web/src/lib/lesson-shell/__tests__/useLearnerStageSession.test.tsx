// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LEARNER_STAGE_CAPABILITIES } from "@aivo/lesson-shell/client";
import { LEARNER_SPATIAL_PARITY_SCENES } from "@aivo/tutor-surface-protocol";
import type { ProtectedJournalStorage } from "@aivo/stage-runtime/learner";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import type { useLessonSession } from "../useLessonSession";

const mock = vi.hoisted(() => ({ useLessonSession: vi.fn() }));
vi.mock("../useLessonSession", () => mock);
import { useLearnerStageSession } from "../useLearnerStageSession";

const step = NOVA_TEMPLATES[0].lesson.steps.find((entry) => entry.kind === "mcq")!;
let view: ReturnType<typeof useLearnerStageSession>;
let authority: ReturnType<typeof useLessonSession>;
let storage: ProtectedJournalStorage;
let records: Map<string, string>;
const commandId = vi.fn(() => "new-operation");
const installedStore = { read: vi.fn(() => null), write: vi.fn() };
function Harness({ account = "account" }: { account?: string }) {
  view = useLearnerStageSession({ learnerId: "learner", tutorSlug: "nova", engagementAccountId: account, engagementTenantId: "tenant", presentationEnabled: true, protectedJournalStorage: storage, pendingAttemptStore: installedStore, commandId });
  return null;
}
beforeEach(() => {
  vi.clearAllMocks();
  records = new Map();
  storage = { encrypted: true, getItem: async (key) => records.get(key) ?? null, setItem: async (key, value) => { records.set(key, value); }, removeItem: async (key) => { records.delete(key); }, withLock: async (_key, work) => work() };
  authority = { sessionId: "session", step, stepIndex: 2, planVersion: 0, learnerStageCapabilities: LEARNER_STAGE_CAPABILITIES, status: "inStep", onBreak: false, online: true, responseMethod: "tap", supports: null, revealedHints: [], pendingAttemptCommandId: vi.fn(async () => null), answer: vi.fn(async (_response, _mode, options) => ({ result: "correct", advance: true, receipt: { receiptId: "receipt", lessonSessionId: "session", stepId: step.id, attemptKey: options?.commandId } })) } as unknown as ReturnType<typeof useLessonSession>;
  mock.useLessonSession.mockImplementation(() => authority);
});
afterEach(cleanup);
async function ready() {
  const mounted = render(<Harness />);
  await waitFor(() => expect(view.stagePresentation?.state.snapshot).toBeTruthy());
  act(() => view.stagePresentation!.updateDraft({ kind: "selection", surfaceId: view.stagePresentation!.state.snapshot!.workspace.surfaceId, ids: ["option:0"] }));
  return mounted;
}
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
