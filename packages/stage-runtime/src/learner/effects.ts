import { StageReceiptSchema } from "@aivo/tutor-surface-protocol";
import type { StageCommand, StageEvent, StageReceipt } from "./events.js";
import { initialLearnerStageState, reduceLearnerStage, sameLessonRef } from "./machine.js";
import type { StageEffectsPorts } from "./ports.js";
import type { SupportTiming } from "./support-timing.js";

export class StageAuthorityError extends Error {
  constructor(readonly reason: "offline" | "auth" | "conflict" | "unsupported" | "unavailable", readonly retryable: boolean) { super(reason); }
}
export function stageReconnectDelayMs(attempt: number, random: number): number {
  return Math.round(Math.min(30000, 500 * 2 ** Math.min(6, Math.max(0, attempt))) * (0.75 + 0.25 * Math.max(0, Math.min(1, random))));
}
export function createLearnerStageController(timing?: SupportTiming) {
  let state = initialLearnerStageState();
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => state,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    dispatch: (event: StageEvent) => {
      const receivedAt = timing?.timestamp();
      const next = reduceLearnerStage(state, event);
      if (next !== state) { timing?.observe(state, event, next, receivedAt); state = next; for (const listener of listeners) listener(); }
    },
  };
}
export function createStageEffects(ports: StageEffectsPorts) {
  let active = true;
  let inFlight = false;
  let autoRetries = 0;
  let retryTimer: unknown;
  let abort: AbortController | null = null;
  const timers = new Set<unknown>();
  const current = () => active && ports.isScopeActive(ports.journal.scope);
  const dispatch = (event: StageEvent) => { if (current()) ports.dispatch(event); };
  const timer = (callback: () => void, delay: number) => {
    const handle = ports.clock.setTimeout(() => { timers.delete(handle); if (current()) callback(); }, delay);
    timers.add(handle);
    return handle;
  };
  const clear = (handle: unknown) => { ports.clock.clearTimeout(handle); timers.delete(handle); };
  const scoped = (command: StageCommand, receipt: StageReceipt): boolean => {
    switch (receipt.kind) {
      case "attempt": return command.payload.kind === "attempt" && sameLessonRef(receipt.result.ref, command.ref) && receipt.result.commandId === command.commandId;
      case "completion": return command.payload.kind === "complete" && receipt.completionOpId === command.payload.completionOpId && receipt.receipt.sessionId === command.ref.sessionId;
      case "support": return command.payload.kind === "request-support" && receipt.commandId === command.commandId && receipt.patch.sessionId === command.ref.sessionId && receipt.patch.problemId === command.ref.problemId && receipt.patch.baseRevision === command.ref.revision;
      case "support-unavailable": return command.payload.kind === "request-support" && receipt.commandId === command.commandId && sameLessonRef(receipt.ref, command.ref);
    }
  };
  const run = async (command: StageCommand, reconcile = false): Promise<boolean> => {
    if (!current() || inFlight) return false;
    inFlight = true;
    let quiet: unknown;
    let recovery: unknown;
    let appended = false;
    try {
      const entry = await ports.journal.append(command);
      appended = true;
      if (!current() || entry.status === "acknowledged") return false;
      if (!ports.online()) { dispatch({ type: "INTERRUPTED", reason: "offline" }); return false; }
      await ports.journal.status(command.commandId, "sending");
      if (!current()) return false;
      dispatch({ type: "COMMAND_STATUS_CHANGED", commandId: command.commandId, status: "sending" });
      quiet = timer(() => dispatch({ type: "CHECKING_DELAY_ELAPSED", commandId: command.commandId }), 500);
      recovery = timer(() => dispatch({ type: "RECOVERY_TIMEOUT", commandId: command.commandId }), 5000);
      abort = new AbortController();
      const recovered = reconcile && ports.authority.reconcile ? await ports.authority.reconcile(command, abort.signal) : null;
      if (!current()) return false;
      const raw = recovered ?? await ports.authority.execute(command, abort.signal);
      if (!current()) return false;
      const result = StageReceiptSchema.safeParse(raw);
      if (!result.success || !scoped(command, result.data)) throw new StageAuthorityError("conflict", false);
      await ports.journal.status(command.commandId, "acknowledged");
      if (!current()) return false;
      autoRetries = 0;
      const receipt = result.data;
      switch (receipt.kind) {
        case "attempt": dispatch({ type: "VERDICT_RECEIVED", ...receipt.result }); break;
        case "completion": dispatch({ type: "COMPLETION_CONFIRMED", completionOpId: receipt.completionOpId, receipt: receipt.receipt }); break;
        case "support": dispatch({ type: "COMMAND_STATUS_CHANGED", commandId: command.commandId, status: "acknowledged" }); dispatch({ type: "PATCH_RECEIVED", patch: receipt.patch }); break;
        case "support-unavailable": dispatch({ type: "SUPPORT_UNAVAILABLE", ref: receipt.ref, commandId: receipt.commandId, reason: receipt.reason, practiceOnly: receipt.practiceOnly }); break;
      }
      return true;
    } catch (error) {
      if (!current()) return false;
      if (!appended) {
        dispatch({ type: "COMMAND_NOT_QUEUED", commandId: command.commandId });
        const existing = await ports.journal.pending().catch(() => []);
        if (existing[0]) dispatch({ type: "COMMAND_RESTORED", command: existing[0].command, status: existing[0].status });
        return false;
      }
      await ports.journal.status(command.commandId, "receipt-uncertain").catch(() => {});
      dispatch({ type: "COMMAND_STATUS_CHANGED", commandId: command.commandId, status: "receipt-uncertain" });
      dispatch({ type: "RECOVERY_TIMEOUT", commandId: command.commandId });
      if (error instanceof StageAuthorityError && !error.retryable) {
        dispatch({ type: "INTERRUPTED", reason: error.reason === "auth" ? "auth" : "conflict" });
      } else if (ports.online() && autoRetries < 6) {
        clear(retryTimer);
        retryTimer = timer(() => { void run(command, true); }, stageReconnectDelayMs(autoRetries++, ports.clock.random()));
      }
      return false;
    } finally {
      clear(quiet); clear(recovery); inFlight = false; abort = null;
    }
  };
  return {
    run,
    recover: async () => {
      if (!current() || inFlight) return;
      clear(retryTimer);
      const entries = await ports.journal.pending();
      if (!current()) return;
      for (const entry of entries) {
        dispatch({ type: "COMMAND_RESTORED", command: entry.command, status: entry.status });
        await run(entry.command, true);
      }
    },
    dispose: async (purge = false) => {
      active = false; abort?.abort(); for (const handle of timers) clear(handle);
      if (purge) await ports.journal.purge();
    },
  };
}
