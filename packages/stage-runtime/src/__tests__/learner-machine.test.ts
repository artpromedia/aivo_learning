import { afterEach, describe, expect, it, vi } from "vitest";
import { LEARNER_STAGE_PARITY_PATCH as patch, LEARNER_STAGE_PARITY_SNAPSHOT as snapshot } from "@aivo/tutor-surface-protocol";
import { createCommandJournal, createLearnerStageController, createStageEffects, initialLearnerStageState, journalScopeKey, JOURNAL_TTL_MS, reduceLearnerStage, stageReconnectDelayMs, type LearnerStageState, type ProtectedJournalStorage, type StageCommand, type StageEffectsPorts, type StageEvent, type StageReceipt } from "../learner/index.js";

const ref = snapshot.ref;
const evidence = { kind: "selection" as const, surfaceId: snapshot.workspace.surfaceId, ids: ["option:0"] };
const command: StageCommand = { commandId: "operation-1", ref, payload: { kind: "attempt", response: evidence } };
const scope = { accountId: "account-1", tenantId: "tenant-1", learnerId: "learner-1", sessionId: ref.sessionId };
const receipt: StageReceipt = { kind: "attempt", result: { ref, commandId: command.commandId, receiptId: "receipt-1", verdict: "correct", advance: true } };
const ready = () => reduceLearnerStage(initialLearnerStageState(), { type: "SNAPSHOT_RECEIVED", snapshot });
const edited = () => reduceLearnerStage(ready(), { type: "DRAFT_UPDATED", ref, draft: evidence });
const submitted = () => reduceLearnerStage(edited(), { type: "ATTEMPT_SUBMITTED", ref, commandId: command.commandId, evidence });
function protectedStorage() {
  const map = new Map<string, string>();
  const locks = new Map<string, Promise<unknown>>();
  const storage: ProtectedJournalStorage = { encrypted: true,
    getItem: async (key) => map.get(key) ?? null,
    setItem: async (key, value) => { map.set(key, value); },
    removeItem: async (key) => { map.delete(key); },
    withLock: (key, work) => { const next = (locks.get(key) ?? Promise.resolve()).catch(() => {}).then(work); locks.set(key, next); return next; },
  };
  return { map, storage };
}
function setup(execute: StageEffectsPorts["authority"]["execute"], storage = protectedStorage().storage) {
  const controller = createLearnerStageController();
  controller.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot });
  controller.dispatch({ type: "DRAFT_UPDATED", ref, draft: evidence });
  controller.dispatch({ type: "ATTEMPT_SUBMITTED", ref, commandId: command.commandId, evidence });
  const journal = createCommandJournal({ scope, now: Date.now, storage });
  let active = true;
  let online = true;
  const effects = createStageEffects({ journal, dispatch: controller.dispatch, authority: { execute }, online: () => online, isScopeActive: () => active,
    clock: { now: Date.now, random: () => .5, setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>) },
  });
  return { controller, journal, effects, offline: () => { online = false; }, deactivate: () => { active = false; } };
}
afterEach(() => vi.useRealTimers());

describe("learner presentation reducer", () => {
  it("starts empty and only accepts a validated snapshot", () => {
    expect(initialLearnerStageState().phase).toBe("loading");
    expect(ready().phase).toBe("prompting");
    expect(reduceLearnerStage(initialLearnerStageState(), { type: "DRAFT_UPDATED", ref, draft: evidence }).draft).toBeNull();
    expect(reduceLearnerStage(ready(), { type: "SNAPSHOT_RECEIVED", snapshot: { ...snapshot, version: 2 } as unknown as typeof snapshot }).phase).toBe("recovering");
  });
  it("keeps draft during checking, ignores repeat submits and stale verdicts", () => {
    const state = submitted();
    expect(state.phase).toBe("checking");
    expect(state.draft).toEqual(evidence);
    expect(reduceLearnerStage(state, { type: "ATTEMPT_SUBMITTED", ref, commandId: "another", evidence })).toBe(state);
    expect(reduceLearnerStage(state, { type: "VERDICT_RECEIVED", ref: { ...ref, revision: 1 }, commandId: command.commandId, verdict: "correct", receiptId: "wrong" })).toBe(state);
    expect(reduceLearnerStage(state, { type: "VERDICT_RECEIVED", ref, commandId: "other", verdict: "correct", receiptId: "wrong" })).toBe(state);
  });
  it.each(["correct", "retry", "accepted-unscored", "unreadable"] as const)("renders only authoritative %s, dedupes announcement, never computes mastery", (verdict) => {
    const event: StageEvent = { type: "VERDICT_RECEIVED", ref, commandId: command.commandId, verdict, receiptId: "r", advance: true };
    const result = reduceLearnerStage(submitted(), event);
    expect(result.outcome?.verdict).toBe(verdict);
    expect(result.outcome?.advance).toBe(verdict === "correct" || verdict === "accepted-unscored");
    expect(result.phase).toBe(verdict === "unreadable" ? "working" : "feedback");
    expect(reduceLearnerStage(result, event)).toBe(result);
    expect(result).not.toHaveProperty("mastery");
    expect(result).not.toHaveProperty("score");
    expect(result).not.toHaveProperty("rewards");
  });
  it("refuses mismatched response kinds, unknown choices and oversized drafts", () => {
    expect(reduceLearnerStage(ready(), { type: "ATTEMPT_SUBMITTED", ref, commandId: "c", evidence: { ...evidence, ids: ["unknown"] } }).pending).toBeNull();
    expect(reduceLearnerStage(ready(), { type: "ATTEMPT_SUBMITTED", ref, commandId: "c", evidence: { kind: "text", surfaceId: evidence.surfaceId, value: "injected" } }).pending).toBeNull();
    expect(reduceLearnerStage(ready(), { type: "DRAFT_UPDATED", ref, draft: { kind: "text", surfaceId: evidence.surfaceId, value: "x".repeat(9000) } }).draft).toBeNull();
  });
  it.each(["gesture", "composition"] as const)("queues advisory patches until %s settles", (kind) => {
    let state = reduceLearnerStage(edited(), { type: "INTERACTION_STARTED", ref, interactionId: "interaction", kind });
    state = reduceLearnerStage(state, { type: "PATCH_RECEIVED", patch });
    expect(state.snapshot?.ref.revision).toBe(0);
    state = reduceLearnerStage(state, kind === "gesture" ? { type: "GESTURE_SETTLED", ref, gestureId: "interaction", outcome: "cancelled" } : { type: "COMPOSITION_SETTLED", ref, interactionId: "interaction" });
    expect(state.snapshot?.ref.revision).toBe(1);
    expect(state.draft).toEqual(evidence);
  });
  it("queues while checking, refuses out-of-order/duplicate patches and preserves draft", () => {
    let state = reduceLearnerStage(submitted(), { type: "PATCH_RECEIVED", patch });
    expect(state.snapshot?.ref.revision).toBe(0);
    state = reduceLearnerStage(state, { type: "VERDICT_RECEIVED", ref, commandId: command.commandId, verdict: "retry", receiptId: "r" });
    expect(state.snapshot?.ref.revision).toBe(1);
    expect(state.draft).toEqual(evidence);
    expect(reduceLearnerStage(state, { type: "PATCH_RECEIVED", patch })).toBe(state);
    expect(reduceLearnerStage(edited(), { type: "PATCH_RECEIVED", patch: { ...patch, baseRevision: 1, revision: 2 } }).snapshot?.ref.revision).toBe(0);
  });
  it("requires learner acceptance before parking incompatible work", () => {
    let state = reduceLearnerStage(edited(), { type: "PATCH_RECEIVED", patch: { ...patch, draftPolicy: "park", workspace: { kind: "text", surfaceId: "alternate", maxLength: 500, purpose: "answer" } } });
    expect(state.draft).toEqual(evidence);
    expect(state.snapshot?.ref.revision).toBe(0);
    state = reduceLearnerStage(state, { type: "PATCH_ACCEPTED", patchId: patch.patchId });
    expect(state.snapshot?.ref.revision).toBe(1);
    expect(state.draft).toBeNull();
    expect(state.parkedDrafts).toEqual([{ ref, draft: evidence }]);
  });
  it("maps selected IDs only through an explicit complete mapping", () => {
    const mapped = reduceLearnerStage(edited(), { type: "PATCH_RECEIVED", patch: { ...patch, draftPolicy: "map", draftMap: [{ from: "option:0", to: "new:0" }], workspace: { kind: "choices", surfaceId: "new-surface", options: [{ id: "new:0", label: "Two" }, { id: "new:1", label: "Three" }] } } });
    expect(mapped.draft).toEqual({ kind: "selection", surfaceId: "new-surface", ids: ["new:0"] });
    expect(mapped.parkedDrafts).toEqual([]);
  });
  it("reconciles an old problem's receipt without showing it on the new problem", () => {
    let state = reduceLearnerStage(ready(), { type: "SNAPSHOT_RECEIVED", snapshot: { ...snapshot, position: 1, ref: { ...ref, problemId: "next-problem" } } });
    state = reduceLearnerStage(state, { type: "COMMAND_RESTORED", command, status: "receipt-uncertain" });
    expect(state.pending?.command.commandId).toBe(command.commandId);
    state = reduceLearnerStage(state, { type: "VERDICT_RECEIVED", ref, commandId: command.commandId, verdict: "correct", receiptId: "r", advance: true });
    expect(state.pending).toBeNull();
    expect(state.outcome).toBeNull();
    expect(state.snapshot?.ref.problemId).toBe("next-problem");
    expect(reduceLearnerStage(state, { type: "SNAPSHOT_RECEIVED", snapshot })).toBe(state);
  });
  it.each(["offline", "focus", "background", "auth", "conflict"] as const)("interrupts for %s without submitting or advancing", (reason) => {
    const state = reduceLearnerStage(edited(), { type: "INTERRUPTED", reason });
    expect(state.phase).toBe("paused"); expect(state.draft).toEqual(evidence); expect(state.pending).toBeNull();
    expect(reduceLearnerStage(state, { type: "ACCOUNT_CHANGED" })).toEqual(initialLearnerStageState());
  });
  it("completion requires a matching scoped durable receipt, not a click", () => {
    const checked = reduceLearnerStage(submitted(), { type: "VERDICT_RECEIVED", ref, commandId: command.commandId, verdict: "accepted-unscored", receiptId: "r", advance: true });
    const waiting = reduceLearnerStage(checked, { type: "COMPLETION_REQUESTED", ref, completionOpId: "complete-1" });
    expect(waiting.phase).toBe("completing");
    const completed = { completionId: "durable-completion", sessionId: ref.sessionId, completedAt: "2026-11-17T00:00:00Z", masteryStatus: "pending" as const };
    expect(reduceLearnerStage(waiting, { type: "COMPLETION_CONFIRMED", completionOpId: "other", receipt: completed })).toBe(waiting);
    expect(reduceLearnerStage(waiting, { type: "COMPLETION_CONFIRMED", completionOpId: "complete-1", receipt: { ...completed, sessionId: "other" } })).toBe(waiting);
    expect(reduceLearnerStage(waiting, { type: "COMPLETION_CONFIRMED", completionOpId: "complete-1", receipt: completed }).completionReceipt).toEqual(completed);
  });
});

describe("durable command journal and single effects owner", () => {
  it("appends before transport, locks 20 repeat taps, acknowledges once", async () => {
    const send = vi.fn(async () => receipt);
    const { journal, effects, controller } = setup(async (...args) => { expect((await journal.pending())[0].status).toBe("sending"); return send(...args); });
    const first = effects.run(command);
    const repeats = await Promise.all(Array.from({ length: 20 }, () => effects.run(command)));
    expect(repeats.every((result) => !result)).toBe(true);
    expect(await first).toBe(true); expect(send).toHaveBeenCalledTimes(1);
    expect(await journal.pending()).toEqual([]); expect(controller.getSnapshot().outcome?.receiptId).toBe("receipt-1");
    await effects.dispose();
  });
  it("a failed append cannot ship a write or report a saved verdict", async () => {
    const protectedStore = protectedStorage().storage;
    const send = vi.fn(async () => receipt);
    const test = setup(send, { ...protectedStore, setItem: async () => { throw new Error("blocked"); } });
    expect(await test.effects.run(command)).toBe(false); expect(send).not.toHaveBeenCalled();
    expect(test.controller.getSnapshot().outcome).toBeNull();
    await test.effects.dispose();
  });
  it("offers quiet checking at 500ms and recovery at 5s with work intact", async () => {
    vi.useFakeTimers();
    let resolve!: (receipt: StageReceipt) => void;
    const test = setup(() => new Promise((done) => { resolve = done; }));
    const pending = test.effects.run(command);
    await vi.advanceTimersByTimeAsync(499); expect(test.controller.getSnapshot().checkingVisible).toBe(false);
    await vi.advanceTimersByTimeAsync(1); expect(test.controller.getSnapshot().checkingVisible).toBe(true);
    await vi.advanceTimersByTimeAsync(4500); expect(test.controller.getSnapshot().recoveryAvailable).toBe(true);
    expect(test.controller.getSnapshot().draft).toEqual(evidence); expect(test.controller.getSnapshot().outcome).toBeNull();
    resolve(receipt); expect(await pending).toBe(true); await test.effects.dispose();
  });
  it("recovers the original command after commit-with-lost-ack and route kill", async () => {
    const storage = protectedStorage().storage;
    const commits = new Set<string>();
    const first = setup(async (operation) => { commits.add(operation.commandId); throw new Error("ack_lost"); }, storage);
    expect(await first.effects.run(command)).toBe(false); await first.effects.dispose();
    const second = setup(async (operation) => { commits.add(operation.commandId); return receipt; }, storage);
    await second.effects.recover(); expect(commits.size).toBe(1);
    expect(second.controller.getSnapshot().outcome?.receiptId).toBe("receipt-1"); expect(await second.journal.pending()).toEqual([]);
    await second.effects.dispose();
  });
  it("scopes storage by all owners, expires records and purges account work", async () => {
    const { storage, map } = protectedStorage(); let now = Date.parse("2026-11-17T00:00:00Z");
    const journal = createCommandJournal({ scope, now: () => now, storage });
    await journal.append(command);
    for (const field of ["accountId", "tenantId", "learnerId", "sessionId"] as const) {
      expect(await createCommandJournal({ scope: { ...scope, [field]: "other" }, now: () => now, storage }).pending()).toEqual([]);
    }
    now += JOURNAL_TTL_MS + 1; expect(await journal.pending()).toEqual([]);
    await journal.purge(); expect(map.has(journalScopeKey(scope))).toBe(false);
  });
  it("two tabs cannot append a competing operation or rebind an existing key", async () => {
    const { storage } = protectedStorage();
    const a = createCommandJournal({ scope, now: Date.now, storage });
    const b = createCommandJournal({ scope, now: Date.now, storage });
    await a.append(command);
    await expect(b.append({ ...command, commandId: "other" })).rejects.toThrow("command_outstanding");
    await expect(b.append({ ...command, payload: { kind: "attempt", response: { ...evidence, ids: ["option:1"] } } })).rejects.toThrow("command_id_collision");
    expect((await b.pending())[0].command.commandId).toBe(command.commandId);
  });
  it("leaves corrupt scoped data quarantined rather than inventing a new attempt", async () => {
    const { map, storage } = protectedStorage(); map.set(journalScopeKey(scope), "bad data");
    const journal = createCommandJournal({ scope, now: Date.now, storage });
    await expect(journal.append(command)).rejects.toThrow("journal_requires_reconciliation");
    expect(map.get(journalScopeKey(scope))).toBe("bad data");
  });
  it("offline is read-only and reconnect reuses the queued ID", async () => {
    const send = vi.fn(async () => receipt); const test = setup(send); test.offline();
    await test.effects.run(command); expect(send).not.toHaveBeenCalled();
    expect((await test.journal.pending())[0].command.commandId).toBe(command.commandId);
    expect(test.controller.getSnapshot().phase).toBe("paused"); await test.effects.dispose();
  });
  it("account changes discard late outcomes, invalid receipts cannot confirm correctness", async () => {
    let resolve!: (value: StageReceipt) => void;
    const test = setup(() => new Promise((done) => { resolve = done; }));
    const pending = test.effects.run(command);
    while (!resolve) await Promise.resolve();
    test.deactivate(); resolve(receipt); await pending;
    expect(test.controller.getSnapshot().outcome).toBeNull(); await test.effects.dispose(true);
    const wrong = setup(async () => ({ ...receipt, result: { ...(receipt as Extract<StageReceipt, { kind: "attempt" }>).result, ref: { ...ref, sessionId: "other" } } } as StageReceipt));
    await wrong.effects.run(command); expect(wrong.controller.getSnapshot().outcome).toBeNull(); await wrong.effects.dispose();
  });
  it("uses capped jittered exponential reconnect delays", () => {
    expect(stageReconnectDelayMs(0, 0)).toBe(375);
    expect(stageReconnectDelayMs(1, 1)).toBe(1000);
    expect(stageReconnectDelayMs(100, 1)).toBe(30000);
  });
});
